'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { Card, EmptyState } from '@/components/ui';

export default function AuditoriaPage() {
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

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Auditoria (Append-Only)</h1>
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
