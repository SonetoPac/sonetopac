'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import SignaturePad from 'signature_pad';
import { Eraser, CheckCircle2 } from 'lucide-react';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Select, OfflineBanner } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface PackageItem {
  _id: string;
  protocol: string;
  recipientName: string;
  apartmentId: string;
  apartmentSnapshot: { block?: string; number: string };
}

export default function RetirarPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [acceptedTerm, setAcceptedTerm] = useState(false);
  const [receiverName, setReceiverName] = useState('');
  const [receiverType, setReceiverType] = useState<'RECIPIENT' | 'RESIDENT' | 'AUTHORIZED_THIRD_PARTY'>('RECIPIENT');
  const [authorizationEvidence, setAuthorizationEvidence] = useState('');
  const [signatureMode, setSignatureMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<SignaturePad | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!signatureMode || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const resize = () => {
      const existingData = padRef.current?.toData();
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext('2d')?.scale(ratio, ratio);
      if (!padRef.current) {
        padRef.current = new SignaturePad(canvas, { backgroundColor: 'rgb(255,255,255)' });
      }
      if (existingData && existingData.length > 0) {
        padRef.current.fromData(existingData);
      }
    };
    resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      padRef.current?.off();
      padRef.current = null;
    };
  }, [signatureMode]);

  const { data } = useQuery({
    queryKey: ['packages', 'awaiting-pickup'],
    queryFn: () =>
      apiFetch<{ items: PackageItem[] }>('/api/packages?status=AWAITING_PICKUP&limit=50'),
  });

  function togglePackage(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleConfirmPickup() {
    if (isOffline) {
      toast({ variant: 'error', title: 'Retirada definitiva bloqueada sem internet.' });
      return;
    }
    if (!acceptedTerm) {
      toast({ variant: 'warning', title: 'Confirme o termo de recebimento antes de prosseguir.' });
      return;
    }
    if (!padRef.current || padRef.current.isEmpty()) {
      toast({ variant: 'warning', title: 'Assinatura obrigatória antes de confirmar.' });
      return;
    }

    setSubmitting(true);
    try {
      const dataUrl = padRef.current.toDataURL('image/png');
      const blob = await (await fetch(dataUrl)).blob();

      const auth = await apiFetch<{
        assetId: string;
        uploadUrl: string;
        headers: Record<string, string>;
      }>('/api/uploads/authorize', {
        method: 'POST',
        body: JSON.stringify({
          purpose: 'PICKUP_SIGNATURE',
          mimeType: 'image/png',
          bytes: blob.size,
        }),
      });

      const putRes = await fetch(auth.uploadUrl, {
        method: 'PUT',
        headers: auth.headers,
        body: blob,
      });
      if (!putRes.ok) throw new Error('Falha no upload da assinatura');

      await apiFetch('/api/uploads/complete', {
        method: 'POST',
        body: JSON.stringify({ assetId: auth.assetId }),
      });

      const pickup = await apiFetch<{ id: string; protocol: string }>('/api/pickups', {
        method: 'POST',
        idempotencyKey,
        body: JSON.stringify({
          packageIds: selectedIds,
          receiverName,
          receiverType,
          authorizationEvidence: authorizationEvidence || undefined,
          signatureAssetId: auth.assetId,
        }),
      });

      qc.invalidateQueries({ queryKey: ['packages'] });
      toast({ variant: 'success', title: `Retirada confirmada: ${pickup.protocol}` });
      router.push(`/comprovantes/${pickup.id}`);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao confirmar retirada',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (signatureMode) {
    const selectedPackages = (data?.items ?? []).filter((p) => selectedIds.includes(p._id));
    return (
      <div className="space-y-4">
        <OfflineBanner isOffline={isOffline} />
        <Card className="space-y-3">
          <h1 className="text-lg font-bold text-[var(--primary)]">Modo Assinatura</h1>
          <p className="text-xs text-[var(--fg-muted)]">
            Protocolos: {selectedPackages.map((p) => p.protocol).join(', ')}
          </p>
          <p className="text-xs">
            Declaro que recebi as encomendas acima listadas em perfeitas condições. Recebedor:{' '}
            <strong>{receiverName}</strong>
          </p>
          <label className="flex items-center gap-2 text-xs font-medium min-h-[36px]">
            <input
              type="checkbox"
              checked={acceptedTerm}
              onChange={(e) => setAcceptedTerm(e.target.checked)}
            />
            Li e concordo com o termo de recebimento acima
          </label>
          <canvas
            ref={canvasRef}
            className="w-full h-56 border-2 border-dashed border-[var(--border)] rounded-xl bg-white touch-none"
          />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => padRef.current?.clear()}>
              <Eraser className="h-4 w-4" />
              Limpar
            </Button>
            <Button variant="ghost" onClick={() => setSignatureMode(false)}>
              Voltar
            </Button>
            <Button
              className="flex-1"
              onClick={handleConfirmPickup}
              disabled={submitting || isOffline}
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Confirmando...' : 'Confirmar entrega'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <OfflineBanner isOffline={isOffline} />
      <h1 className="text-xl font-bold">Registrar Retirada</h1>

      <Card className="space-y-2">
        <p className="text-sm font-semibold">1. Selecione as encomendas (mesma unidade)</p>
        <Input
          placeholder="Filtrar por protocolo, unidade ou destinatário..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {(data?.items ?? [])
            .filter(
              (pkg) =>
                !search.trim() ||
                pkg.protocol.toLowerCase().includes(search.toLowerCase()) ||
                pkg.recipientName.toLowerCase().includes(search.toLowerCase()) ||
                pkg.apartmentSnapshot.number.toLowerCase().includes(search.toLowerCase())
            )
            .map((pkg) => (
            <label
              key={pkg._id}
              className="flex items-center gap-3 p-2 rounded-xl border border-[var(--border)] cursor-pointer min-h-[44px]"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(pkg._id)}
                onChange={() => togglePackage(pkg._id)}
              />
              <div className="text-sm">
                <p className="font-semibold">
                  {pkg.apartmentSnapshot.block ? `${pkg.apartmentSnapshot.block} - ` : ''}
                  {pkg.apartmentSnapshot.number} • {pkg.recipientName}
                </p>
                <p className="text-xs text-[var(--fg-muted)]">{pkg.protocol}</p>
              </div>
            </label>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <p className="text-sm font-semibold">2. Identificação do recebedor</p>
        <Input
          placeholder="Nome completo de quem está retirando *"
          value={receiverName}
          onChange={(e) => setReceiverName(e.target.value)}
        />
        <Select
          value={receiverType}
          onChange={(e) =>
            setReceiverType(
              e.target.value as 'RECIPIENT' | 'RESIDENT' | 'AUTHORIZED_THIRD_PARTY'
            )
          }
        >
          <option value="RECIPIENT">Próprio destinatário</option>
          <option value="RESIDENT">Outro morador da unidade</option>
          <option value="AUTHORIZED_THIRD_PARTY">Terceiro autorizado</option>
        </Select>
        {receiverType === 'AUTHORIZED_THIRD_PARTY' && (
          <Input
            placeholder="Evidência/autorização do morador *"
            value={authorizationEvidence}
            onChange={(e) => setAuthorizationEvidence(e.target.value)}
          />
        )}
      </Card>

      <Button
        size="lg"
        className="w-full"
        disabled={selectedIds.length === 0 || !receiverName || isOffline}
        onClick={() => setSignatureMode(true)}
      >
        Ir para assinatura
      </Button>
    </div>
  );
}
