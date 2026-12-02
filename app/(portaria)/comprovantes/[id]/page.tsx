'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown } from 'lucide-react';
import { apiFetch } from '@/lib/http/client';
import { Button, Card, Badge } from '@/components/ui';

export default function ComprovantePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data, isLoading } = useQuery({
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

  if (isLoading) return <p className="text-sm text-[var(--fg-muted)]">Carregando...</p>;
  if (!data) return <p className="text-sm">Comprovante não encontrado.</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Comprovante {data.protocol}</h1>
        <Badge variant="success">Entregue</Badge>
      </div>
      <Card className="space-y-2 text-sm">
        <p>
          <strong>Recebedor:</strong> {data.receiverName} ({data.receiverType})
        </p>
        <p>
          <strong>Porteiro:</strong> {data.handedOverByNameSnapshot}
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
