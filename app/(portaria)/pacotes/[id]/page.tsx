'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { Card, Badge, Button } from '@/components/ui';

export default function PacoteDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const { data, isLoading } = useQuery({
    queryKey: ['package', id],
    queryFn: () =>
      apiFetch<{
        package: {
          _id: string;
          protocol: string;
          recipientName: string;
          apartmentSnapshot: { block?: string; number: string };
          status: string;
          photoIds: string[];
          storageLocationCodeSnapshot?: string;
          receivedByNameSnapshot: string;
          receivedAt: string;
          pickupId?: string;
        };
        notification: { status: string; lastErrorMessage?: string } | null;
      }>(`/api/packages/${id}`),
  });

  if (isLoading) return <p className="text-sm text-[var(--fg-muted)]">Carregando...</p>;
  if (!data?.package) return <p className="text-sm">Encomenda não encontrada.</p>;

  const pkg = data.package;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{pkg.protocol}</h1>
        <Badge variant={pkg.status === 'DELIVERED' ? 'success' : 'warning'}>{pkg.status}</Badge>
      </div>

      <Card className="space-y-2 text-sm">
        <p>
          <strong>Unidade:</strong> {pkg.apartmentSnapshot.block ? `${pkg.apartmentSnapshot.block} - ` : ''}
          {pkg.apartmentSnapshot.number}
        </p>
        <p>
          <strong>Destinatário:</strong> {pkg.recipientName}
        </p>
        <p>
          <strong>Local:</strong> {pkg.storageLocationCodeSnapshot ?? 'Não definido'}
        </p>
        <p>
          <strong>Recebido por:</strong> {pkg.receivedByNameSnapshot}
        </p>
      </Card>

      <Card className="space-y-2 text-sm">
        <p className="font-semibold">Notificação WhatsApp</p>
        <Badge variant="info">{data.notification?.status ?? 'Não elegível / Sem opt-in'}</Badge>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        {pkg.photoIds.map((pid) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={pid}
            src={`/api/media/${pid}`}
            alt="Foto da encomenda"
            className="rounded-xl border border-[var(--border)] w-full h-40 object-cover"
          />
        ))}
      </div>

      {pkg.status === 'AWAITING_PICKUP' && (
        <Link href={`/retirar?packageId=${pkg._id}`} className="block">
          <Button className="w-full" size="lg">
            Registrar retirada
          </Button>
        </Link>
      )}
      {pkg.pickupId && (
        <Link href={`/comprovantes/${pkg.pickupId}`} className="block">
          <Button variant="outline" className="w-full">
            Ver comprovante de retirada
          </Button>
        </Link>
      )}
    </div>
  );
}
