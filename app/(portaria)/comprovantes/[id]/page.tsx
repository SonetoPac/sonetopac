'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileDown } from 'lucide-react';
import { apiFetch } from '@/lib/http/client';
import { formatDateBR, RECEIVER_TYPE_LABELS } from '@/lib/utils/labels';
import { Button, Card, Badge, DetailSkeleton, ErrorState } from '@/components/ui';

export default function ComprovantePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['pickup', id],
    queryFn: () =>
      apiFetch<{
        _id: string;
        protocol: string;
        receiverName: string;
        receiverType: string;
        packageProtocolsSnapshot: string[];
        handedOverByNameSnapshot: string;
        handedOverAt: string;
        receiptHash: string;
      }>(`/api/pickups/${id}`),
  });

  if (isLoading) return <DetailSkeleton />;
  if (isError) return <ErrorState onRetry={() => refetch()} />;
  if (!data) return <ErrorState title="Comprovante não encontrado" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => router.back()} aria-label="Voltar">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-xl font-bold">Comprovante {data.protocol}</h1>
        </div>
        <Badge variant="success">Entregue</Badge>
      </div>
      <Card className="space-y-2 text-sm">
        <p>
          <strong>Recebedor:</strong> {data.receiverName} (
          {RECEIVER_TYPE_LABELS[data.receiverType] ?? data.receiverType})
        </p>
        <p>
          <strong>Porteiro:</strong> {data.handedOverByNameSnapshot}
        </p>
        <p>
          <strong>Data/Hora:</strong> {formatDateBR(data.handedOverAt)}
        </p>
        <p>
          <strong>Encomendas:</strong> {data.packageProtocolsSnapshot.join(', ')}
        </p>
        <p className="text-xs text-[var(--fg-muted)] break-all">
          <strong>Hash de integridade:</strong> {data.receiptHash}
        </p>
      </Card>
      <a href={`/api/pickups/${data._id}/receipt`} target="_blank" rel="noreferrer">
        <Button className="w-full" size="lg">
          <FileDown className="h-4 w-4" />
          Baixar Comprovante PDF
        </Button>
      </a>
    </div>
  );
}
