'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { Button, Card, EmptyState } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

export default function AuditoriaPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          _id: string;
          action: string;
          resourceType: string;
          actorRole?: string;
          createdAt: string;
        }>;
      }>('/api/admin/audit'),
  });

  const blockedQuery = useQuery({
    queryKey: ['admin-blocked-ips'],
    queryFn: () =>
      apiFetch<{
        items: Array<{ _id: string; key: string; attempts: number; blockedUntil: string }>;
      }>('/api/admin/security/blocked-ips'),
  });

  const unblockMutation = useMutation({
    mutationFn: (key: string) =>
      apiFetch(`/api/admin/security/blocked-ips?key=${encodeURIComponent(key)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-blocked-ips'] });
      toast({ variant: 'success', title: 'IP desbloqueado' });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Auditoria e Segurança</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold text-sm">IPs Bloqueados (&gt; 20 tentativas em 10 min)</h2>
        {!blockedQuery.data?.items.length ? (
          <p className="text-xs text-[var(--fg-muted)]">Nenhum IP bloqueado no momento.</p>
        ) : (
          <div className="space-y-2">
            {blockedQuery.data.items.map((item) => (
              <div key={item._id} className="flex items-center justify-between text-xs border-b border-[var(--border)] pb-2 last:border-0">
                <div>
                  <p className="font-semibold">{item.key.replace('login_ip:', '')}</p>
                  <p className="text-[var(--fg-muted)]">
                    Tentativas: {item.attempts} • Até {new Date(item.blockedUntil).toLocaleTimeString('pt-BR')}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => unblockMutation.mutate(item.key)}>
                  Desbloquear
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {isLoading ? (
        <p className="text-sm text-[var(--fg-muted)]">Carregando...</p>
      ) : !data?.items.length ? (
        <EmptyState title="Nenhum registro de auditoria" />
      ) : (
        <div className="space-y-2">
          {data.items.map((log) => (
            <Card key={log._id} className="flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold">{log.action}</p>
                <p className="text-xs text-[var(--fg-muted)]">
                  {log.resourceType} • {log.actorRole ?? 'SYSTEM'}
                </p>
              </div>
              <span className="text-xs text-[var(--fg-muted)]">
                {new Date(log.createdAt).toLocaleString('pt-BR')}
              </span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
