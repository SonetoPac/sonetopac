'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { getPackageStatusMeta } from '@/lib/utils/labels';
import { Card, Input, Select, Badge, EmptyState, CardListSkeleton, ErrorState } from '@/components/ui';

export default function AdminEncomendasPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-packages', status, search],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          _id: string;
          protocol: string;
          recipientName: string;
          apartmentSnapshot: { block?: string; number: string };
          status: string;
        }>;
      }>(`/api/packages?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Todas as Encomendas</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          placeholder="Buscar por protocolo, destinatário..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          <option value="AWAITING_PICKUP">Aguardando retirada</option>
          <option value="DELIVERED">Entregue</option>
          <option value="INCIDENT">Ocorrência</option>
          <option value="RETURNED">Devolvida</option>
          <option value="CANCELLED">Cancelada</option>
        </Select>
      </div>
      {isLoading ? (
        <CardListSkeleton count={5} />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.items.length ? (
        <EmptyState title="Nenhuma encomenda encontrada" />
      ) : (
        <div className="space-y-2">
          {data.items.map((p) => {
            const meta = getPackageStatusMeta(p.status);
            return (
              <Link key={p._id} href={`/pacotes/${p._id}`} className="block">
                <Card className="flex items-center justify-between hover:bg-[var(--surface-muted)]">
                  <div>
                    <p className="font-semibold text-sm">
                      {p.protocol} • {p.recipientName}
                    </p>
                    <p className="text-xs text-[var(--fg-muted)]">
                      Unidade {p.apartmentSnapshot.block ? `${p.apartmentSnapshot.block} - ` : ''}
                      {p.apartmentSnapshot.number}
                    </p>
                  </div>
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
