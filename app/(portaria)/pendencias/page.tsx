'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { Card, Input, Badge, EmptyState } from '@/components/ui';

interface PackageItem {
  _id: string;
  protocol: string;
  recipientName: string;
  apartmentSnapshot: { block?: string; number: string };
  storageLocationCodeSnapshot?: string;
  status: string;
}

export default function PendenciasPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['packages', 'pending', search],
    queryFn: () =>
      apiFetch<{ items: PackageItem[] }>(
        `/api/packages?status=AWAITING_PICKUP&search=${encodeURIComponent(search)}`
      ),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Encomendas Pendentes</h1>
      <Input
        placeholder="Buscar por protocolo, apartamento ou destinatário..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {isLoading ? (
        <p className="text-sm text-[var(--fg-muted)]">Carregando...</p>
      ) : !data?.items.length ? (
        <EmptyState title="Nenhuma encomenda pendente" />
      ) : (
        <div className="space-y-2">
          {data.items.map((pkg) => (
            <Link key={pkg._id} href={`/pacotes/${pkg._id}`} className="block">
              <Card className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-sm">
                    {pkg.apartmentSnapshot.block ? `${pkg.apartmentSnapshot.block} - ` : ''}
                    {pkg.apartmentSnapshot.number} • {pkg.recipientName}
                  </p>
                  <p className="text-xs text-[var(--fg-muted)]">
                    {pkg.protocol}
                    {pkg.storageLocationCodeSnapshot ? ` • Local: ${pkg.storageLocationCodeSnapshot}` : ''}
                  </p>
                </div>
                <Badge variant="warning">Pendente</Badge>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
