'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { listUserDrafts, type PackageDraft } from '@/lib/offline/drafts';
import { Card, Badge, EmptyState } from '@/components/ui';

export default function RascunhosPage() {
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<{ userId: string; condominiumId: string }>('/api/me'),
  });
  const [drafts, setDrafts] = useState<PackageDraft[]>([]);

  useEffect(() => {
    if (!me) return;
    listUserDrafts(me.userId, me.condominiumId).then(setDrafts);
  }, [me]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Rascunhos Offline</h1>
      {drafts.length === 0 ? (
        <EmptyState
          title="Nenhum rascunho pendente"
          description="Rascunhos salvos sem conexão aparecerão aqui para sincronização idempotente."
        />
      ) : (
        <div className="space-y-2">
          {drafts.map((d) => (
            <Card key={d.id} className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm">{d.recipientName}</p>
                <p className="text-xs text-[var(--fg-muted)]">
                  Salvo em {new Date(d.createdAt).toLocaleString('pt-BR')}
                </p>
              </div>
              <Badge variant="warning">Rascunho não sincronizado</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
