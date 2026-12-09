'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  ImagePlus,
  RefreshCw,
  ScanLine,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Badge, Button, Card, ProgressBar, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/http/client';
import {
  applyTorch,
  attachKeyboardWedgeListener,
  captureFrameFromVideo,
  getTrackCapabilities,
  listVideoInputDevices,
  loadImageFileToCanvas,
  mapCameraError,
  startCameraStream,
  stopCameraStream,
} from '@/lib/smart-labels/camera';
import {
  buildScannedCode,
  decodeBarcodeFromCanvas,
  startContinuousVideoScan,
} from '@/lib/smart-labels/barcode';
import { runLocalOcr } from '@/lib/smart-labels/ocr';
import { interpretLabel } from '@/lib/smart-labels/interpreter';
import type {
  InterpretedLabel,
  OcrResult,
  ResidentMatchCandidate,
  ResidentMatchResponse,
  ScannedCode,
  SmartLabelUiState,
} from '@/lib/smart-labels/types';

export interface SmartLabelApplyPayload {
  trackingCode?: string;
  carrier?: string;
  recipientName?: string;
  apartmentId?: string;
  residentId?: string;
}

interface DuplicateCheckResponse {
  duplicate: boolean;
  existing: {
    id: string;
    protocol: string;
    status: string;
    recipientName: string;
    carrier?: string;
    trackingCode?: string;
  } | null;
}

interface SmartLabelScannerProps {
  onApply: (payload: SmartLabelApplyPayload) => void;
}

const STATE_LABELS: Record<SmartLabelUiState, string> = {
  idle: 'Aguardando captura',
  initializing_camera: 'Inicializando câmera...',
  scanning: 'Escaneando código...',
  processing_image: 'Processando imagem (OCR local)...',
  interpreting: 'Interpretando etiqueta...',
  matching_resident: 'Buscando destinatário no cadastro...',
  awaiting_confirmation: 'Dados prontos para revisão',
  registering: 'Registrando encomenda...',
  registered: 'Encomenda registrada',
  recoverable_error: 'Atenção — falha recuperável',
  notification_error: 'Falha de notificação',
};

export function SmartLabelScanner({ onApply }: SmartLabelScannerProps) {
  const [open, setOpen] = useState(false);
  const [uiState, setUiState] = useState<SmartLabelUiState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ocrProgress, setOcrProgress] = useState<{ status: string; percent: number } | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(undefined);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [codes, setCodes] = useState<ScannedCode[]>([]);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [interpreted, setInterpreted] = useState<InterpretedLabel | null>(null);
  const [matchResult, setMatchResult] = useState<ResidentMatchResponse | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<DuplicateCheckResponse['existing']>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanControlRef = useRef<{ stop: () => void } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopCamera = useCallback(() => {
    scanControlRef.current?.stop();
    scanControlRef.current = null;
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const runInterpretationAndMatch = useCallback(
    async (nextCodes: ScannedCode[], nextOcr: OcrResult | null) => {
      setUiState('interpreting');
      const result = interpretLabel({ codes: nextCodes, ocr: nextOcr });
      setInterpreted(result);

      setUiState('matching_resident');
      try {
        const [matchRes, dupRes] = await Promise.all([
          result.recipientName?.value || result.apartment?.value
            ? apiFetch<ResidentMatchResponse>('/api/residents/match', {
                method: 'POST',
                body: JSON.stringify({
                  recipientName: result.recipientName?.value,
                  apartment: result.apartment?.value,
                }),
              })
            : Promise.resolve<ResidentMatchResponse>({ classification: 'none', candidates: [] }),
          result.trackingCode?.value
            ? apiFetch<DuplicateCheckResponse>(
                `/api/packages/check-duplicate?trackingCode=${encodeURIComponent(result.trackingCode.value)}`
              )
            : Promise.resolve<DuplicateCheckResponse>({ duplicate: false, existing: null }),
        ]);

        setMatchResult(matchRes);
        setDuplicateInfo(dupRes.duplicate ? dupRes.existing : null);
        setUiState('awaiting_confirmation');

        onApply({
          trackingCode: result.trackingCode?.value,
          carrier: result.carrier?.value,
          recipientName:
            matchRes.classification === 'strong' && matchRes.candidates[0]
              ? matchRes.candidates[0].name
              : result.recipientName?.value,
          apartmentId: matchRes.preselectedApartmentId,
          residentId: matchRes.preselectedResidentId,
        });
      } catch {
        setUiState('awaiting_confirmation');
        onApply({
          trackingCode: result.trackingCode?.value,
          carrier: result.carrier?.value,
          recipientName: result.recipientName?.value,
        });
      }
    },
    [onApply]
  );

  // Keyboard-wedge physical scanner support while panel is open
  useEffect(() => {
    if (!open) return;
    return attachKeyboardWedgeListener((rawCode) => {
      const scanned = buildScannedCode(rawCode, 'KEYBOARD_WEDGE', 'keyboard_wedge');
      setCodes((prev) => {
        const next = [scanned, ...prev.filter((c) => c.rawValue !== scanned.rawValue)];
        void runInterpretationAndMatch(next, ocrResult);
        return next;
      });
    });
  }, [open, ocrResult, runInterpretationAndMatch]);

  // Always release camera & cancel OCR on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopCamera();
    };
  }, [stopCamera]);

  async function handleStartCamera(deviceId?: string) {
    setErrorMsg(null);
    setUiState('initializing_camera');
    stopCamera();

    try {
      const stream = await startCameraStream(deviceId);
      streamRef.current = stream;

      const videoDevices = await listVideoInputDevices();
      setDevices(videoDevices);
      const caps = getTrackCapabilities(stream);
      setTorchSupported(caps.torch);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        setUiState('scanning');
        scanControlRef.current = await startContinuousVideoScan(
          videoRef.current,
          deviceId,
          (scanned) => {
            setCodes((prev) => {
              const next = [scanned, ...prev.filter((c) => c.rawValue !== scanned.rawValue)];
              void runInterpretationAndMatch(next, ocrResult);
              return next;
            });
          }
        );
      }
    } catch (err) {
      stopCamera();
      const mapped = mapCameraError(err);
      setErrorMsg(mapped.message);
      setUiState('recoverable_error');
    }
  }

  async function processCanvas(canvas: HTMLCanvasElement) {
    setErrorMsg(null);
    setUiState('processing_image');
    setOcrProgress({ status: 'Lendo código e texto...', percent: 10 });

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const [barcode, ocr] = await Promise.all([
        decodeBarcodeFromCanvas(canvas),
        runLocalOcr(canvas, {
          language: 'por+eng',
          timeoutMs: 20_000,
          signal: controller.signal,
          onProgress: (p) => setOcrProgress(p),
        }),
      ]);

      setOcrProgress(null);
      setOcrResult(ocr);

      const nextCodes = barcode
        ? [barcode, ...codes.filter((c) => c.rawValue !== barcode.rawValue)]
        : codes;
      if (barcode) setCodes(nextCodes);

      if (ocr.status === 'error' && nextCodes.length === 0) {
        setErrorMsg(ocr.errorMessage ?? 'Não foi possível ler a etiqueta. Tente outra foto ou preencha manualmente.');
        setUiState('recoverable_error');
        return;
      }

      await runInterpretationAndMatch(nextCodes, ocr);
    } catch (err) {
      setOcrProgress(null);
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar etiqueta.');
      setUiState('recoverable_error');
    }
  }

  async function handleCapturePhoto() {
    if (!videoRef.current) return;
    const canvas = captureFrameFromVideo(videoRef.current, 1600);
    stopCamera();
    await processCanvas(canvas);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopCamera();
    try {
      const canvas = await loadImageFileToCanvas(file, 1600);
      await processCanvas(canvas);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Arquivo inválido.');
      setUiState('recoverable_error');
    }
  }

  async function handleToggleTorch() {
    const next = !torchOn;
    const ok = await applyTorch(streamRef.current, next);
    if (ok) setTorchOn(next);
  }

  function handleSelectCandidate(candidate: ResidentMatchCandidate) {
    onApply({
      recipientName: candidate.name,
      apartmentId: candidate.apartmentId,
      residentId: candidate.residentId,
    });
  }

  function handleCancelProcessing() {
    abortRef.current?.abort();
    stopCamera();
    setOcrProgress(null);
    setUiState('idle');
  }

  function handleClose() {
    handleCancelProcessing();
    setOpen(false);
  }

  if (!open) {
    return (
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-[var(--primary)]/30 bg-[var(--primary)]/5">
        <div className="flex items-start gap-2.5">
          <Sparkles className="h-5 w-5 text-[var(--primary)] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">Leitura Inteligente de Etiqueta</p>
            <p className="text-xs text-[var(--fg-muted)]">
              Escaneie código de barras, QR Code ou fotografe a etiqueta para preencher automaticamente. O cadastro manual continua disponível abaixo.
            </p>
          </div>
        </div>
        <Button type="button" size="sm" onClick={() => setOpen(true)}>
          <ScanLine className="h-4 w-4 mr-1.5" />
          Iniciar Leitura
        </Button>
      </Card>
    );
  }

  return (
    <Card className="space-y-4 border-[var(--primary)]/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[var(--primary)]" />
          <h2 className="text-sm font-semibold">Leitura Inteligente de Etiqueta</h2>
          <Badge variant={uiState === 'recoverable_error' ? 'error' : 'info'}>
            {STATE_LABELS[uiState]}
          </Badge>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={handleClose} aria-label="Fechar leitura inteligente">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={uiState === 'scanning' ? 'outline' : 'primary'}
          onClick={() => void handleStartCamera(selectedDeviceId)}
        >
          <Camera className="h-4 w-4 mr-1.5" />
          {uiState === 'scanning' ? 'Reiniciar câmera' : 'Abrir câmera'}
        </Button>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-xs font-medium cursor-pointer hover:bg-[var(--bg-muted)]">
          <ImagePlus className="h-4 w-4" />
          Selecionar imagem
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleFileSelect}
          />
        </label>

        {devices.length > 1 && (
          <select
            aria-label="Selecionar câmera"
            className="text-xs rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1"
            value={selectedDeviceId ?? ''}
            onChange={(e) => {
              const id = e.target.value || undefined;
              setSelectedDeviceId(id);
              if (streamRef.current) void handleStartCamera(id);
            }}
          >
            <option value="">Câmera padrão (traseira)</option>
            {devices.map((d, idx) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Câmera ${idx + 1}`}
              </option>
            ))}
          </select>
        )}

        {torchSupported && (
          <Button type="button" size="sm" variant="outline" onClick={() => void handleToggleTorch()}>
            <Flashlight className="h-4 w-4 mr-1" />
            {torchOn ? 'Desligar lanterna' : 'Lanterna'}
          </Button>
        )}

        {(uiState === 'processing_image' || uiState === 'scanning') && (
          <Button type="button" size="sm" variant="ghost" onClick={handleCancelProcessing}>
            Cancelar
          </Button>
        )}
      </div>

      {/* Live Video Preview */}
      <div className={uiState === 'scanning' || uiState === 'initializing_camera' ? 'relative rounded-lg overflow-hidden bg-black' : 'hidden'}>
        <video
          ref={videoRef}
          className="w-full max-h-64 object-cover"
          playsInline
          muted
        />
        <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-white/70 rounded-lg flex items-end justify-center pb-2">
          <span className="text-[11px] bg-black/60 text-white px-2 py-0.5 rounded">
            Posicione a etiqueta dentro da moldura
          </span>
        </div>
        {uiState === 'scanning' && (
          <div className="p-2 bg-black/80 flex justify-center">
            <Button type="button" size="sm" onClick={() => void handleCapturePhoto()}>
              <Camera className="h-4 w-4 mr-1.5" />
              Fotografar e ler texto (OCR)
            </Button>
          </div>
        )}
      </div>

      {/* OCR Progress */}
      {ocrProgress && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
            <Spinner size="sm" />
            <span>{ocrProgress.status}</span>
          </div>
          <ProgressBar value={ocrProgress.percent} />
        </div>
      )}

      {/* Recoverable error */}
      {errorMsg && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger)] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Duplicate package warning */}
      {duplicateInfo && (
        <div className="rounded-lg border border-[var(--warning)]/50 bg-[var(--warning)]/10 p-3 text-xs space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
            Possível duplicidade detectada
          </p>
          <p>
            Já existe uma encomenda registrada com este código de rastreamento: protocolo{' '}
            <strong>{duplicateInfo.protocol}</strong> ({duplicateInfo.status}) para{' '}
            <strong>{duplicateInfo.recipientName}</strong>.
          </p>
        </div>
      )}

      {/* Interpreted fields summary */}
      {interpreted && (
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-3 bg-[var(--bg-muted)]/40 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
              Dados identificados (revise no formulário abaixo antes de confirmar)
            </p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setCodes([]);
                setOcrResult(null);
                setInterpreted(null);
                setMatchResult(null);
                setDuplicateInfo(null);
                setUiState('idle');
              }}
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1" />
              Nova leitura
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {interpreted.trackingCode && (
              <div>
                <span className="text-[var(--fg-muted)]">Rastreio: </span>
                <strong>{interpreted.trackingCode.value}</strong>{' '}
                <Badge variant="neutral">{interpreted.trackingCode.origin}</Badge>
              </div>
            )}
            {interpreted.carrier && (
              <div>
                <span className="text-[var(--fg-muted)]">Transportadora: </span>
                <strong>{interpreted.carrier.value}</strong>{' '}
                <Badge variant="neutral">{interpreted.carrier.origin}</Badge>
              </div>
            )}
            {interpreted.recipientName && (
              <div>
                <span className="text-[var(--fg-muted)]">Destinatário: </span>
                <strong>{interpreted.recipientName.value}</strong>{' '}
                <Badge variant={interpreted.recipientName.needsReview ? 'warning' : 'neutral'}>
                  {interpreted.recipientName.origin}
                </Badge>
              </div>
            )}
            {interpreted.apartment && (
              <div>
                <span className="text-[var(--fg-muted)]">Apartamento: </span>
                <strong>{interpreted.apartment.value}</strong>
              </div>
            )}
          </div>

          {interpreted.warnings.map((w, i) => (
            <p key={i} className="text-[var(--warning)]">
              • {w}
            </p>
          ))}
        </div>
      )}

      {/* Resident match candidates */}
      {matchResult && matchResult.candidates.length > 0 && (
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-3 text-xs">
          <p className="font-semibold flex items-center gap-1.5">
            <UserCheck className="h-4 w-4 text-[var(--primary)]" />
            {matchResult.classification === 'strong'
              ? 'Destinatário identificado (pré-selecionado — confirme abaixo)'
              : matchResult.classification === 'ambiguous'
                ? 'Correspondência ambígua — selecione o morador correto'
                : 'Possíveis moradores encontrados'}
          </p>
          <div className="space-y-1.5">
            {matchResult.candidates.map((c) => (
              <div
                key={c.residentId}
                className="flex items-center justify-between gap-2 p-2 rounded border border-[var(--border)] bg-[var(--bg-surface)]"
              >
                <div>
                  <p className="font-medium">
                    {c.name} — Apto {c.apartmentNumber}
                  </p>
                  <p className="text-[11px] text-[var(--fg-muted)]">
                    {c.reasons.join(' · ')} (score {c.score})
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSelectCandidate(c)}
                >
                  Selecionar
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Secondary diagnostics */}
      {(codes.length > 0 || ocrResult) && (
        <div className="text-xs">
          <button
            type="button"
            className="text-[var(--fg-muted)] underline"
            onClick={() => setShowDiagnostics((v) => !v)}
          >
            {showDiagnostics ? 'Ocultar diagnóstico técnico' : 'Ver diagnóstico técnico'}
          </button>
          {showDiagnostics && (
            <div className="mt-2 p-2 rounded bg-[var(--bg-muted)] space-y-1 text-[11px] font-mono">
              <p>Códigos lidos: {codes.length}</p>
              {codes.map((c, idx) => (
                <p key={idx}>
                  [{c.format} / {c.kind}] {c.rawValue}
                </p>
              ))}
              {ocrResult && (
                <p>
                  OCR: status={ocrResult.status}, confiança={ocrResult.confidence}%, tempo=
                  {ocrResult.durationMs}ms
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
