'use client';

import type { FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { getNotificationErrorMessage, getNotificationStatusMeta } from '@/lib/utils/labels';
import { Button, Card, Badge, EmptyState, CardListSkeleton, ErrorState, Input } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';
import {
  PACKAGE_ARRIVED_EXAMPLE,
  PACKAGE_ARRIVED_TEMPLATE,
  renderPackageArrivedPreview,
} from '@/integrations/whatsapp/templates';

interface NotificationItem {
  _id: string;
  purpose: string;
  status: string;
  lastErrorMessage?: string;
  lastErrorCode?: string;
  apartmentEmployeeId?: string;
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
        arrivalTemplate: 'pacote' | 'retirada_pacote' | 'encomenda_entregue';
        sendAvailability?: 'AVAILABLE' | 'LIMITED' | 'BLOCKED';
        businessVerificationRequired?: boolean;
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

  const testMutation = useMutation({
    mutationFn: (form: FormData) =>
      apiFetch<{ messageId: string }>('/api/admin/whatsapp/test-send', {
        method: 'POST',
        body: JSON.stringify({
          toPhoneE164: form.get('phone'),
          parameters: { nome: form.get('nome'), codigo: form.get('codigo') },
        }),
      }),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Mensagem de teste aceita pelo WhatsApp',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Falha no envio de teste',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const templateMutation = useMutation({
    mutationFn: () => apiFetch('/api/admin/whatsapp/template', { method: 'POST' }),
    onSuccess: () => toast({ variant: 'success', title: 'Modelo enviado para análise da Meta' }),
    onError: (err) => toast({
      variant: 'error',
      title: 'Falha na submissão do modelo',
      description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
    }),
  });

  function handleTestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    testMutation.mutate(new FormData(event.currentTarget));
  }

  const arrivalTemplate = statusQuery.data?.arrivalTemplate;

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
            <Badge variant={statusQuery.data.hasWebhookSecret ? 'success' : 'warning'}>
              {statusQuery.data.hasWebhookSecret ? 'Chave do webhook configurada' : 'Chave do webhook ausente'}
            </Badge>
            {statusQuery.data.sendAvailability === 'LIMITED' && <Badge variant="warning">Envio limitado pela Meta</Badge>}
            {statusQuery.data.sendAvailability === 'BLOCKED' && <Badge variant="error">Envio bloqueado pela Meta</Badge>}
            {statusQuery.data.businessVerificationRequired && (
              <p className="basis-full text-[var(--fg-muted)]">
                A Meta exige concluir a verificação comercial do portfólio.
              </p>
            )}
            {statusQuery.data.details && (
              <span className="text-[var(--fg-muted)]">{statusQuery.data.details}</span>
            )}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-sm">
            Modelo {arrivalTemplate ?? 'de recebimento'} · {PACKAGE_ARRIVED_TEMPLATE.language}
          </p>
          {arrivalTemplate === PACKAGE_ARRIVED_TEMPLATE.name && <Button
            size="sm"
            variant="outline"
            loading={templateMutation.isPending}
            onClick={() => templateMutation.mutate()}
          >
            Enviar modelo para análise
          </Button>}
        </div>
        {arrivalTemplate && (
          <p className="text-sm text-[var(--fg-muted)]">
            {arrivalTemplate === 'retirada_pacote'
              ? 'Aviso de retirada com imagem. Modelo alternativo: encomenda_entregue.'
              : arrivalTemplate === 'encomenda_entregue'
                ? 'Aviso de chegada com link para os dados e fotos da encomenda.'
              : renderPackageArrivedPreview()}
          </p>
        )}
        <form className="space-y-3" onSubmit={handleTestSubmit}>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span>Número com DDI</span>
              <Input name="phone" type="tel" placeholder="+5584999999999" required />
            </label>
            <label className="space-y-1 text-sm">
              <span>Nome de teste</span>
              <Input name="nome" defaultValue={PACKAGE_ARRIVED_EXAMPLE.nome} maxLength={120} required />
            </label>
            <label className="space-y-1 text-sm">
              <span>Protocolo de teste</span>
              <Input name="codigo" defaultValue={PACKAGE_ARRIVED_EXAMPLE.codigo} maxLength={120} required />
            </label>
          </div>
          <Button size="sm" variant="outline" type="submit" loading={testMutation.isPending}>
            Enviar mensagem de teste
          </Button>
          {testMutation.data?.messageId && (
            <p className="break-all text-xs text-[var(--fg-muted)]" role="status">
              ID da mensagem {testMutation.data.messageId}
            </p>
          )}
        </form>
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
            const detail = getNotificationErrorMessage(n.lastErrorCode, n.lastErrorMessage);
            return (
              <Card key={n._id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">
                    {n.purpose === 'PACKAGE_ARRIVED' ? 'Chegada de encomenda' : n.purpose}
                    {n.apartmentEmployeeId && ' · Empregado da unidade'}
                  </p>
                  {detail && (
                    <p className="text-xs text-[var(--error)]">{detail}</p>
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
