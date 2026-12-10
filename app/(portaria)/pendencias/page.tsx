'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { apiFetch } from '@/lib/http/client';
import { formatRelativeTimeBR, getPackageStatusMeta } from '@/lib/utils/labels';
import { Card, Input, Badge, EmptyState, CardListSkeleton, ErrorState } from '@/components/ui';

interface PackageItem {
  _id: string;
  protocol: string;
  recipientName: string;
  apartmentSnapshot: { block?: string; number: string };
  storageLocationCodeSnapshot?: string;
  photoIds?: string[];
  previewJpeg?: string;
  receivedAt: string;
  status: string;
}

export default function PendenciasPage() {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const trimmedSearch = search.trim();

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(trimmedSearch), 300);
    return () => window.clearTimeout(timer);
  }, [trimmedSearch]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['packages', 'pending', appliedSearch],
    queryFn: ({ signal }) =>
      apiFetch<{ items: PackageItem[] }>(
        `/api/packages?view=concierge&previews=1&status=AWAITING_PICKUP&search=${encodeURIComponent(appliedSearch)}`,
        { signal }
      ),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Encomendas Pendentes</h1>
        {data && (
          <span className="text-xs text-[var(--fg-muted)]">
            {data.items.length} resultado{data.items.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <div className="relative">
        <Input
          placeholder="Buscar por protocolo, apartamento ou destinatário..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button
            type="button"
            aria-label="Limpar busca"
            onClick={() => {
              setSearch('');
              setAppliedSearch('');
            }}
            className="absolute right-2 top-2 min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {isLoading ? (
        <CardListSkeleton count={4} />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.items.length ? (
        <EmptyState title="Nenhuma encomenda pendente" />
      ) : (
        <div className="space-y-2">
          {data.items.map((pkg) => {
            const meta = getPackageStatusMeta(pkg.status);
            return (
              <Link key={pkg._id} href={`/pacotes/${pkg._id}`} prefetch={false} className="block">
                <Card className="flex items-center justify-between gap-3 hover:bg-[var(--surface-muted)]">
                  <div className="flex items-center gap-3 min-w-0">
                    {pkg.photoIds?.[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pkg.previewJpeg ? `data:image/jpeg;base64,${pkg.previewJpeg}` : `/api/media/${pkg.photoIds[0]}?size=preview`}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 rounded-lg object-cover border border-[var(--border)] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">
                        {pkg.apartmentSnapshot.block ? `${pkg.apartmentSnapshot.block} - ` : ''}
                        {pkg.apartmentSnapshot.number} • {pkg.recipientName}
                      </p>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {pkg.protocol} • {formatRelativeTimeBR(pkg.receivedAt)}
                        {pkg.storageLocationCodeSnapshot ? ` • Local: ${pkg.storageLocationCodeSnapshot}` : ''}
                      </p>
                    </div>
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
