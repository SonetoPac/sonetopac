'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { getNotificationStatusMeta } from '@/lib/utils/labels';
import { Button, Card, Badge, EmptyState, CardListSkeleton, ErrorState } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface NotificationItem {
  _id: string;
  purpose: string;
  status: string;
  lastErrorMessage?: string;
  createdAt: string;
}

export default function NotificacoesAdminPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ items: NotificationItem[] }>('/api/notifications'),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/notifications/${id}/retry`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast({ variant: 'success', title: 'Reenvio enfileirado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Não foi possível reenviar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const processMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ claimed: number; completed: number; failed: number }>('/api/notifications/process', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast({
        variant: 'success',
        title: `Fila processada: ${res.completed} enviadas, ${res.failed} falhas`,
      });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Notificações WhatsApp</h1>
        <Button size="sm" onClick={() => processMutation.mutate()} disabled={processMutation.isPending}>
          {processMutation.isPending ? 'Processando...' : 'Processar fila agora'}
        </Button>
      </div>
      {isLoading ? (
        <CardListSkeleton count={4} />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.items.length ? (
        <EmptyState title="Nenhuma notificação registrada" />
      ) : (
        <div className="space-y-2">
          {data.items.map((n) => {
            const meta = getNotificationStatusMeta(n.status);
            return (
              <Card key={n._id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{n.purpose}</p>
                  {n.lastErrorMessage && (
                    <p className="text-xs text-[var(--error)]">{n.lastErrorMessage}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                  {n.status === 'FAILED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={retryMutation.isPending}
                      onClick={() => retryMutation.mutate(n._id)}
                    >
                      Reenviar
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
