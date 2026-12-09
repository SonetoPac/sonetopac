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
  const statusQuery = useQuery({
    queryKey: ['whatsapp-status'],
    queryFn: () =>
      apiFetch<{
        configured: boolean;
        hasToken: boolean;
        hasPhoneNumberId: boolean;
        hasWebhookSecret: boolean;
        apiReachable: boolean;
        status?: number;
        details?: string;
      }>('/api/admin/whatsapp/status'),
  });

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

  const templateMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ submitted: boolean; details?: string }>('/api/admin/whatsapp/template', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      toast({
        variant: res.submitted ? 'success' : 'warning',
        title: res.submitted ? 'Modelo submetido na Meta' : 'Atenção',
        description: res.details,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao submeter modelo',
        description: err instanceof HttpClientError ? err.message : 'Verifique WHATSAPP_BUSINESS_ACCOUNT_ID.',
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
      <Card className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold text-sm">Status da Integração WhatsApp Cloud API</p>
          <Button
            size="sm"
            variant="outline"
            loading={statusQuery.isFetching}
            onClick={() => statusQuery.refetch()}
          >
            Testar conexão
          </Button>
        </div>
        {statusQuery.data && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={statusQuery.data.hasToken ? 'success' : 'error'}>
              {statusQuery.data.hasToken ? 'Chave configurada' : 'Chave ausente'}
            </Badge>
            <Badge variant={statusQuery.data.hasPhoneNumberId ? 'success' : 'warning'}>
              {statusQuery.data.hasPhoneNumberId ? 'Phone Number ID OK' : 'Phone Number ID pendente'}
            </Badge>
            <Badge variant={statusQuery.data.apiReachable ? 'success' : 'error'}>
              {statusQuery.data.apiReachable ? 'Graph API conectada' : 'Graph API indisponível'}
            </Badge>
            {statusQuery.data.details && (
              <span className="text-[var(--fg-muted)]">{statusQuery.data.details}</span>
            )}
          </div>
        )}
      </Card>

      <Card className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-sm">Modelo de Mensagem WhatsApp</p>
            <p className="text-xs text-[var(--fg-muted)] font-mono mt-1">
              Sua encomenda chegou!{'{{nome}}'}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            loading={templateMutation.isPending}
            onClick={() => templateMutation.mutate()}
          >
            Submeter na Meta
          </Button>
        </div>
      </Card>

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
