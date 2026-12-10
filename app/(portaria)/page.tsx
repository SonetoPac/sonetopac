'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PackagePlus, PackageCheck, Clock } from 'lucide-react';
import { apiFetch } from '@/lib/http/client';
import { getPackageStatusMeta } from '@/lib/utils/labels';
import { Card, Badge, CardListSkeleton, DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui';

export default function PortariaHomePage() {
  const summary = useQuery({
    queryKey: ['portaria', 'summary'],
    queryFn: () =>
      apiFetch<{
        receivedToday: number;
        deliveredToday: number;
        awaitingPickup: number;
        staleOver3Days: number;
        whatsappFailed: number;
      }>('/api/portaria/summary'),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['packages', 'awaiting'],
    queryFn: () =>
      apiFetch<{
        items: Array<{
          _id: string;
          protocol: string;
          recipientName: string;
          status: string;
          apartmentSnapshot: { block?: string; number: string };
        }>;
      }>('/api/packages?view=concierge&status=AWAITING_PICKUP&limit=5'),
  });

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link
          href="/receber"
          className="min-h-[72px] rounded-2xl bg-[var(--primary)] text-[var(--primary-fg)] p-4 flex items-center gap-3 shadow-sm hover:opacity-95"
        >
          <PackagePlus className="h-7 w-7 shrink-0" />
          <div>
            <p className="font-bold text-base">Receber encomenda</p>
            <p className="text-xs opacity-85">Registrar foto, unidade e protocolo</p>
          </div>
        </Link>

        <Link
          href="/retirar"
          className="min-h-[72px] rounded-2xl border-2 border-[var(--primary)] bg-[var(--surface)] text-[var(--primary)] p-4 flex items-center gap-3 shadow-sm hover:bg-[var(--surface-muted)]"
        >
          <PackageCheck className="h-7 w-7 shrink-0" />
          <div>
            <p className="font-bold text-base">Registrar retirada</p>
            <p className="text-xs text-[var(--fg-muted)]">Assinatura e comprovante</p>
          </div>
        </Link>
      </section>

      {summary.isLoading ? (
        <DashboardSkeleton />
      ) : summary.isError ? (
        <ErrorState title="Erro ao carregar resumo" onRetry={() => summary.refetch()} />
      ) : (
        <section className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <Card className="p-3">
            <p className="text-[11px] text-[var(--fg-muted)]">Recebidas hoje</p>
            <p className="text-lg font-bold">{summary.data?.receivedToday ?? 0}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[11px] text-[var(--fg-muted)]">Entregues hoje</p>
            <p className="text-lg font-bold text-[var(--success)]">{summary.data?.deliveredToday ?? 0}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[11px] text-[var(--fg-muted)]">Aguardando</p>
            <p className="text-lg font-bold text-[var(--primary)]">{summary.data?.awaitingPickup ?? 0}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[11px] text-[var(--fg-muted)]">Acima de 3 dias</p>
            <p className="text-lg font-bold text-[var(--warning)]">{summary.data?.staleOver3Days ?? 0}</p>
          </Card>
          <Card className="p-3 col-span-2 sm:col-span-1">
            <p className="text-[11px] text-[var(--fg-muted)]">Falhas WhatsApp</p>
            <p className="text-lg font-bold text-[var(--error)]">{summary.data?.whatsappFailed ?? 0}</p>
          </Card>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--primary)]" />
            Últimas aguardando retirada
          </h2>
          <Link href="/pendencias" className="text-xs font-semibold text-[var(--primary)] underline">
            Ver todas
          </Link>
        </div>

        {isLoading ? (
          <CardListSkeleton count={3} />
        ) : isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !data?.items.length ? (
          <EmptyState title="Nenhuma encomenda aguardando retirada" />
        ) : (
          <div className="space-y-2">
            {data.items.map((pkg) => {
              const meta = getPackageStatusMeta(pkg.status);
              return (
                <Link key={pkg._id} href={`/pacotes/${pkg._id}`} className="block">
                  <Card className="flex items-center justify-between gap-3 hover:bg-[var(--surface-muted)]">
                    <div>
                      <p className="font-bold text-sm">
                        {pkg.apartmentSnapshot.block ? `${pkg.apartmentSnapshot.block} - ` : ''}
                        {pkg.apartmentSnapshot.number} • {pkg.recipientName}
                      </p>
                      <p className="text-xs text-[var(--fg-muted)]">{pkg.protocol}</p>
                    </div>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
