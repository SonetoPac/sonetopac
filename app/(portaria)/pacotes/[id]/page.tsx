'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { ArrowLeft } from 'lucide-react';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import {
  EVENT_TYPE_LABELS,
  formatDateBR,
  getNotificationErrorMessage,
  getNotificationStatusMeta,
  getPackageStatusMeta,
} from '@/lib/utils/labels';
import {
  Card,
  Badge,
  Button,
  Select,
  Input,
  DetailSkeleton,
  ErrorState,
  ConfirmDialog,
} from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

export default function PacoteDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [newLocationId, setNewLocationId] = useState('');
  const [reason, setReason] = useState('');
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'return' | 'cancel' | null>(null);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['package', id],
    queryFn: () =>
      apiFetch<{
        package: {
          _id: string;
          protocol: string;
          recipientName: string;
          apartmentSnapshot: { block?: string; number: string };
          status: string;
          photoIds: string[];
          storageLocationCodeSnapshot?: string;
          receivedByNameSnapshot: string;
          receivedAt: string;
          pickupId?: string;
          qrToken?: string;
        };
        notifications: Array<{
          _id: string;
          status: string;
          purpose: string;
          updatedAt: string;
          apartmentEmployeeId?: string;
          lastErrorCode?: string;
          lastErrorMessage?: string;
        }>;
      }>(`/api/packages/${id}`),
    refetchInterval: (query) => {
      const now = Date.now();
      const notifications = query.state.data?.notifications ?? [];
      const canRefresh = (status: string, interval: number) => notifications.some(
        (item) => item.status === status && now - Date.parse(item.updatedAt) + interval < 120_000
      );

      if (canRefresh('PENDING', 10_000) || canRefresh('PROCESSING', 10_000)) return 10_000;
      if (canRefresh('ACCEPTED', 20_000) || canRefresh('SENT', 20_000)) return 20_000;
      return false;
    },
  });

  const eventsQuery = useQuery({
    queryKey: ['package-events', id],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          _id: string;
          eventType: string;
          source: string;
          reason?: string;
          createdAt: string;
        }>;
      }>(`/api/packages/${id}/events`),
  });

  const locationsQuery = useQuery({
    queryKey: ['storage-locations'],
    queryFn: () =>
      apiFetch<{ items: Array<{ _id: string; code: string }> }>('/api/storage-locations'),
  });

  useEffect(() => {
    const token = data?.package?.qrToken;
    if (!token) return;
    QRCode.toDataURL(`sonetopac:pkg:${token}`).then(setQrUrl).catch(() => {});
  }, [data?.package?.qrToken]);

  const relocateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/packages/${id}/relocate`, {
        method: 'POST',
        body: JSON.stringify({ storageLocationId: newLocationId }),
      }),
    onSuccess: () => {
      setNewLocationId('');
      qc.invalidateQueries({ queryKey: ['package', id] });
      qc.invalidateQueries({ queryKey: ['package-events', id] });
      toast({ variant: 'success', title: 'Encomenda realocada' });
    },
  });

  const lifecycleMutation = useMutation({
    mutationFn: (action: 'incidents' | 'incidents/resolve' | 'return' | 'cancel') =>
      apiFetch(`/api/packages/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      setReason('');
      setConfirmAction(null);
      qc.invalidateQueries({ queryKey: ['package', id] });
      qc.invalidateQueries({ queryKey: ['package-events', id] });
      toast({ variant: 'success', title: 'Status atualizado' });
    },
    onError: (err) => {
      setConfirmAction(null);
      toast({
        variant: 'error',
        title: 'Erro na operação',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  if (isLoading) return <DetailSkeleton />;
  if (isError) return <ErrorState onRetry={() => refetch()} />;
  if (!data?.package) return <ErrorState title="Encomenda não encontrada" />;

  const pkg = data.package;
  const statusMeta = getPackageStatusMeta(pkg.status);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => router.back()} aria-label="Voltar">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-xl font-bold">{pkg.protocol}</h1>
        </div>
        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
      </div>

      <Card className="space-y-2 text-sm">
        <p>
          <strong>Unidade:</strong> {pkg.apartmentSnapshot.block ? `${pkg.apartmentSnapshot.block} - ` : ''}
          {pkg.apartmentSnapshot.number}
        </p>
        <p>
          <strong>Destinatário:</strong> {pkg.recipientName}
        </p>
        <p>
          <strong>Local:</strong> {pkg.storageLocationCodeSnapshot ?? 'Não definido'}
        </p>
        <p>
          <strong>Recebido por:</strong> {pkg.receivedByNameSnapshot} em {formatDateBR(pkg.receivedAt)}
        </p>
        {qrUrl && (
          <div className="pt-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrUrl} alt="QR Code interno" className="w-24 h-24 rounded-lg border" />
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              Imprimir etiqueta QR
            </Button>
          </div>
        )}
      </Card>

      <Card className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">Avisos por WhatsApp</p>
          {data.notifications.length > 0 && (
            <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
              Atualizar avisos
            </Button>
          )}
        </div>
        {data.notifications.length ? data.notifications.map((notification) => {
          const { variant, label } = getNotificationStatusMeta(notification.status);
          const detail = getNotificationErrorMessage(notification.lastErrorCode, notification.lastErrorMessage);
          const recipient = notification.apartmentEmployeeId ? 'Empregado da unidade' : 'Destinatário';
          return (
            <div key={notification._id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span>{notification.purpose === 'PICKUP_REMINDER' ? 'Lembrete ao destinatário' : recipient}</span>
                <Badge variant={variant}>{label}</Badge>
              </div>
              {detail && <p className="text-xs text-[var(--fg-muted)]">{detail}</p>}
            </div>
          );
        }) : (
          <Badge variant="neutral">Não elegível / Sem opt-in</Badge>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-2">
        {pkg.photoIds.map((pid) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={pid}
            src={`/api/media/${pid}`}
            alt="Foto da encomenda"
            loading="lazy"
            className="rounded-xl border border-[var(--border)] w-full h-40 object-cover"
          />
        ))}
      </div>

      {pkg.status === 'AWAITING_PICKUP' && (
        <>
          <Card className="space-y-2">
            <p className="text-sm font-semibold">Realocar posição física</p>
            <div className="flex gap-2">
              <Select value={newLocationId} onChange={(e) => setNewLocationId(e.target.value)}>
                <option value="">Selecione novo local</option>
                {locationsQuery.data?.items.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.code}
                  </option>
                ))}
              </Select>
              <Button
                variant="outline"
                loading={relocateMutation.isPending}
                disabled={!newLocationId}
                onClick={() => relocateMutation.mutate()}
              >
                Realocar
              </Button>
            </div>
          </Card>

          <Link href={`/retirar?packageId=${pkg._id}`} className="block">
            <Button className="w-full" size="lg">
              Registrar retirada
            </Button>
          </Link>
        </>
      )}

      {pkg.status !== 'DELIVERED' && pkg.status !== 'RETURNED' && pkg.status !== 'CANCELLED' && (
        <Card className="space-y-3">
          <p className="text-sm font-semibold">Ocorrências, Devolução ou Cancelamento</p>
          <Input
            placeholder="Motivo obrigatório (mín. 3 caracteres)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {pkg.status !== 'INCIDENT' ? (
              <Button
                size="sm"
                variant="outline"
                loading={lifecycleMutation.isPending}
                disabled={reason.trim().length < 3}
                onClick={() => lifecycleMutation.mutate('incidents')}
              >
                Registrar ocorrência
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                loading={lifecycleMutation.isPending}
                disabled={reason.trim().length < 3}
                onClick={() => lifecycleMutation.mutate('incidents/resolve')}
              >
                Resolver ocorrência
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={reason.trim().length < 3}
              onClick={() => setConfirmAction('return')}
            >
              Devolver
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={reason.trim().length < 3}
              onClick={() => setConfirmAction('cancel')}
            >
              Cancelar (Admin)
            </Button>
          </div>
        </Card>
      )}

      {pkg.pickupId && (
        <Link href={`/comprovantes/${pkg.pickupId}`} className="block">
          <Button variant="outline" className="w-full">
            Ver comprovante de retirada
          </Button>
        </Link>
      )}

      <Card className="space-y-2">
        <p className="text-sm font-semibold">Linha do Tempo</p>
        <div className="space-y-2">
          {eventsQuery.data?.items.map((ev) => (
            <div key={ev._id} className="text-xs border-l-2 border-[var(--primary)] pl-3 py-1">
              <p className="font-semibold">{EVENT_TYPE_LABELS[ev.eventType] ?? ev.eventType}</p>
              {ev.reason && <p className="text-[var(--fg-muted)]">Motivo: {ev.reason}</p>}
              <p className="text-[var(--fg-muted)]">{formatDateBR(ev.createdAt)}</p>
            </div>
          ))}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction === 'cancel' ? 'Cancelar encomenda' : 'Devolver encomenda'}
        description={`Confirma ${confirmAction === 'cancel' ? 'o cancelamento' : 'a devolução'} de ${pkg.protocol}? Esta ação não pode ser desfeita.`}
        variant={confirmAction === 'cancel' ? 'danger' : 'primary'}
        loading={lifecycleMutation.isPending}
        onConfirm={() => confirmAction && lifecycleMutation.mutate(confirmAction)}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
