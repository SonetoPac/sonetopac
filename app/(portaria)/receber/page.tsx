'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, ImagePlus, Trash2 } from 'lucide-react';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { uploadWithProgress } from '@/lib/http/upload';
import { PACKAGE_PREVIEW_MAX_BYTES } from '@/lib/media/package-preview';
import {
  Button,
  Card,
  ErrorState,
  Input,
  ProgressBar,
  Select,
  Textarea,
} from '@/components/ui';
import { BarcodeScanner } from '@/components/shared/BarcodeScanner';
import { SmartLabelScanner, type SmartLabelApplyPayload } from '@/components/shared/SmartLabelScanner';
import { SMART_LABELS_ENABLED } from '@/lib/smart-labels/types';
import { saveDraft } from '@/lib/offline/drafts';
import { useToast } from '@/providers/ToastProvider';

interface Apartment {
  _id: string;
  block: string;
  number: string;
}

interface Resident {
  _id: string;
  name: string;
}

interface StorageLocation {
  _id: string;
  code: string;
}

interface CreatedPackage {
  id: string;
  protocol: string;
  whatsappNotificationQueued?: boolean;
}

export default function ReceberPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [aptSearch, setAptSearch] = useState('');
  const [apartmentId, setApartmentId] = useState('');
  const [residentId, setResidentId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [storageLocationId, setStorageLocationId] = useState('');
  const [carrier, setCarrier] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [packageType, setPackageType] = useState('Caixa');
  const [packageCondition, setPackageCondition] = useState('Íntegra');
  const [notes, setNotes] = useState('');
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [uploadStage, setUploadStage] = useState<{ percent: number; label: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdPkg, setCreatedPkg] = useState<CreatedPackage | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [manualEdits, setManualEdits] = useState<Set<string>>(() => new Set());

  function markManual(field: string) {
    setManualEdits((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  }

  function handleSmartApply(payload: SmartLabelApplyPayload) {
    if (payload.trackingCode && !manualEdits.has('trackingCode')) {
      setTrackingCode(payload.trackingCode);
    }
    if (payload.carrier && !manualEdits.has('carrier')) {
      setCarrier(payload.carrier);
    }
    if (manualEdits.has('recipientName')) return;
    if (manualEdits.has('apartmentId') && payload.apartmentId && payload.apartmentId !== apartmentId) {
      return;
    }
    if (payload.recipientName) {
      setRecipientName(payload.recipientName);
      setResidentId(payload.residentId ?? '');
    }
    if (payload.apartmentId && !manualEdits.has('apartmentId')) {
      setApartmentId(payload.apartmentId);
      if (payload.apartmentId !== apartmentId && !payload.recipientName) {
        setRecipientName('');
        setResidentId('');
      }
    }
  }

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<{ userId: string; condominiumId: string }>('/api/me'),
  });

  const apts = useQuery({
    queryKey: ['apartments'],
    queryFn: () => apiFetch<{ items: Apartment[] }>('/api/apartments'),
  });

  const residents = useQuery({
    queryKey: ['residents', apartmentId],
    enabled: Boolean(apartmentId),
    queryFn: () =>
      apiFetch<{ items: Resident[] }>(`/api/residents?apartmentId=${encodeURIComponent(apartmentId)}`),
  });

  const locations = useQuery({
    queryKey: ['storage-locations'],
    queryFn: () => apiFetch<{ items: StorageLocation[] }>('/api/storage-locations'),
  });

  function detectCarrier(code: string): string {
    const upper = code.toUpperCase();
    if (/^[A-Z]{2}\d{9}BR$/.test(upper)) return 'Correios';
    if (upper.startsWith('TBA')) return 'Amazon';
    if (upper.startsWith('MLB') || upper.startsWith('MELI')) return 'Mercado Livre';
    if (upper.startsWith('BR') && upper.length >= 12) return 'Shopee';
    if (/^\d{14}$/.test(upper)) return 'Jadlog';
    return '';
  }

  async function compressImage(file: File): Promise<{ photo: Blob; previewJpeg?: string }> {
    if (!file.type.startsWith('image/')) return { photo: file };
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    try {
      if (!ctx) return { photo: file };
      const draw = (maxSide: number) => {
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      };

      draw(1600);
      const photo = await new Promise<Blob>((resolve) =>
        canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.8)
      );
      draw(240);
      const previewJpeg = canvas.toDataURL('image/jpeg', 0.65).split(',')[1];
      return {
        photo,
        previewJpeg: previewJpeg && previewJpeg.length <= 4 * Math.floor(PACKAGE_PREVIEW_MAX_BYTES / 3)
          ? previewJpeg
          : undefined,
      };
    } finally {
      bitmap.close();
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStage({ percent: 15, label: 'Comprimindo imagem...' });
    try {
      const { photo: compressed, previewJpeg } = await compressImage(file);
      setUploadStage({ percent: 30, label: 'Autorizando envio...' });

      const auth = await apiFetch<{
        assetId: string;
        uploadUrl: string;
        headers: Record<string, string>;
      }>('/api/uploads/authorize', {
        method: 'POST',
        body: JSON.stringify({
          purpose: 'PACKAGE_PHOTO',
          mimeType: 'image/jpeg',
          bytes: compressed.size,
        }),
      });

      await uploadWithProgress(auth.uploadUrl, compressed, auth.headers, (pct) => {
        const mapped = 30 + Math.round(pct * 0.55);
        setUploadStage({ percent: mapped, label: 'Enviando foto...' });
      });

      setUploadStage({ percent: 95, label: 'Verificando integridade...' });
      await apiFetch('/api/uploads/complete', {
        method: 'POST',
        body: JSON.stringify({ assetId: auth.assetId, previewJpeg }),
      });

      setUploadStage({ percent: 100, label: 'Foto pronta!' });
      setPhotoIds((prev) => [...prev, auth.assetId]);
      setPreviews((prev) => [...prev, URL.createObjectURL(compressed)]);
      toast({ variant: 'success', title: 'Foto verificada e anexada' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro na foto',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setTimeout(() => setUploadStage(null), 600);
    }
  }

  async function handleSaveDraft() {
    if (!me || !apartmentId || !recipientName) {
      toast({ variant: 'warning', title: 'Informe apartamento e destinatário para salvar rascunho.' });
      return;
    }
    await saveDraft({
      id: idempotencyKey,
      userId: me.userId,
      condominiumId: me.condominiumId,
      idempotencyKey,
      apartmentId,
      recipientName,
      notes: notes || undefined,
    });
    toast({ variant: 'info', title: 'Rascunho salvo localmente' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!apartmentId || !recipientName || photoIds.length === 0) {
      toast({ variant: 'warning', title: 'Preencha apartamento, destinatário e ao menos 1 foto.' });
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiFetch<CreatedPackage>('/api/packages', {
        method: 'POST',
        idempotencyKey,
        body: JSON.stringify({
          apartmentId,
          residentId: residentId || undefined,
          recipientName,
          photoIds,
          storageLocationId: storageLocationId || undefined,
          carrier: carrier || undefined,
          trackingCode: trackingCode || undefined,
          packageType,
          packageCondition,
          notes: notes || undefined,
        }),
      });
      qc.invalidateQueries({ queryKey: ['packages'] });
      qc.invalidateQueries({ queryKey: ['portaria', 'summary'] });
      toast({ variant: 'success', title: `Encomenda registrada: ${created.protocol}` });
      setCreatedPkg(created);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao registrar encomenda',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setCreatedPkg(null);
    setApartmentId('');
    setResidentId('');
    setRecipientName('');
    setStorageLocationId('');
    setCarrier('');
    setTrackingCode('');
    setNotes('');
    setPhotoIds([]);
    setPreviews([]);
    setIdempotencyKey(crypto.randomUUID());
    setManualEdits(new Set());
  }

  if (createdPkg) {
    return (
      <Card className="text-center space-y-4 py-8">
        <CheckCircle2 className="h-12 w-12 text-[var(--success)] mx-auto" />
        <div>
          <p className="text-xs text-[var(--fg-muted)]">Encomenda registrada com sucesso</p>
          <h1 className="text-2xl font-bold text-[var(--primary)] mt-1">{createdPkg.protocol}</h1>
          {createdPkg.whatsappNotificationQueued && (
            <p className="mt-2 text-sm text-[var(--fg-muted)]">Aviso de WhatsApp em processamento.</p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
          <Button size="lg" onClick={resetForm}>
            Registrar outra encomenda
          </Button>
          <Link href={`/pacotes/${createdPkg.id}`}>
            <Button size="lg" variant="outline" className="w-full">
              Ver detalhes / Imprimir QR
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  const missingHints: string[] = [];
  if (!apartmentId) missingHints.push('apartamento');
  if (!recipientName.trim()) missingHints.push('destinatário');
  if (photoIds.length === 0) missingHints.push('ao menos 1 foto');

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Nova Encomenda</h1>
      {SMART_LABELS_ENABLED && <SmartLabelScanner onApply={handleSmartApply} />}
      {apts.isError ? (
        <ErrorState title="Erro ao carregar apartamentos" onRetry={() => apts.refetch()} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Card className="space-y-3">
            <div className="space-y-1">
              <label className="text-sm font-medium">Apartamento *</label>
              <Input
                placeholder="Filtrar número..."
                value={aptSearch}
                onChange={(e) => setAptSearch(e.target.value)}
              />
              <Select
                value={apartmentId}
                onChange={(e) => {
                  markManual('apartmentId');
                  setApartmentId(e.target.value);
                  setResidentId('');
                }}
                required
              >
                <option value="">Selecione o apartamento</option>
                {(apts.data?.items ?? [])
                  .filter(
                    (a) =>
                      !aptSearch.trim() ||
                      `${a.block} ${a.number}`.toLowerCase().includes(aptSearch.toLowerCase())
                  )
                  .map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.block ? `${a.block} - ` : ''}
                      {a.number}
                    </option>
                  ))}
              </Select>
            </div>

            {apartmentId && residents.data?.items.length ? (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Moradores da unidade (toque rápido)</label>
                <div className="flex flex-wrap gap-2">
                  {residents.data.items.map((r) => (
                    <button
                      key={r._id}
                      type="button"
                      onClick={() => {
                        markManual('recipientName');
                        setResidentId(r._id);
                        setRecipientName(r.name);
                      }}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border transition-colors ${
                        residentId === r._id
                          ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                          : 'bg-[var(--surface-muted)] text-[var(--fg)] border-[var(--border)]'
                      }`}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-1">
              <label className="text-sm font-medium">Nome do destinatário *</label>
              <Input
                value={recipientName}
                onChange={(e) => {
                  markManual('recipientName');
                  setRecipientName(e.target.value);
                  if (residentId) setResidentId('');
                }}
                placeholder="Nome na etiqueta"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Local físico de armazenamento</label>
              <Select
                value={storageLocationId}
                onChange={(e) => setStorageLocationId(e.target.value)}
              >
                <option value="">Sem localização definida</option>
                {locations.data?.items.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.code}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card className="space-y-3">
            <p className="text-sm font-semibold">Foto da encomenda *</p>
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[44px] px-4 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <Camera className="h-4 w-4" />
                {uploadStage ? 'Processando...' : 'Câmera'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={Boolean(uploadStage)}
                />
              </label>
              <label className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <ImagePlus className="h-4 w-4" />
                Galeria
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={Boolean(uploadStage)}
                />
              </label>
            </div>

            {uploadStage && (
              <ProgressBar value={uploadStage.percent} label={uploadStage.label} />
            )}

            {previews.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {previews.map((src, i) => (
                  <div key={i} className="relative rounded-xl overflow-hidden border border-[var(--border)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`Prévia ${i + 1}`} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      aria-label="Remover foto"
                      onClick={() => {
                        setPreviews((p) => p.filter((_, idx) => idx !== i));
                        setPhotoIds((p) => p.filter((_, idx) => idx !== i));
                      }}
                      className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-1"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <BarcodeScanner
              onDetected={(code) => {
                setTrackingCode(code);
                const detected = detectCarrier(code);
                if (detected && !carrier) setCarrier(detected);
                toast({ variant: 'info', title: `Código lido: ${code}` });
              }}
            />
            <Input
              placeholder="Transportadora (opcional)"
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
            />
            <Input
              placeholder="Código de rastreamento (opcional)"
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <Select value={packageType} onChange={(e) => setPackageType(e.target.value)}>
                <option value="Caixa">Caixa</option>
                <option value="Envelope">Envelope</option>
                <option value="Mercado">Mercado</option>
                <option value="Outro">Outro</option>
              </Select>
              <Select value={packageCondition} onChange={(e) => setPackageCondition(e.target.value)}>
                <option value="Íntegra">Íntegra</option>
                <option value="Amassada">Amassada</option>
                <option value="Violada">Violada</option>
                <option value="Molhada">Molhada</option>
              </Select>
            </div>
            <Textarea
              placeholder="Observações ou avaria (opcional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Card>

          <div className="space-y-2">
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={handleSaveDraft}>
                Salvar rascunho
              </Button>
              <Button
                type="submit"
                size="lg"
                className="flex-1"
                loading={submitting}
                loadingText="Registrando..."
                disabled={Boolean(uploadStage) || missingHints.length > 0}
              >
                Confirmar recebimento
              </Button>
            </div>
            {missingHints.length > 0 && (
              <p className="text-xs text-[var(--fg-muted)] text-center">
                Falta informar: {missingHints.join(', ')}.
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
