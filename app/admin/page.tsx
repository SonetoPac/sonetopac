'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '@/lib/http/client';
import { Card } from '@/components/ui';

export default function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () =>
      apiFetch<{
        stock: { awaitingPickup: number; incident: number };
        period: { days: number; received: number; delivered: number; returned: number; whatsappFailed: number };
      }>('/api/admin/dashboard?days=30'),
  });

  if (isLoading) return <p className="text-sm text-[var(--fg-muted)]">Carregando indicadores...</p>;

  const chartData = data
    ? [
        { name: 'Recebidas (30d)', total: data.period.received },
        { name: 'Entregues (30d)', total: data.period.delivered },
        { name: 'Aguardando (Atual)', total: data.stock.awaitingPickup },
        { name: 'Ocorrências (Atual)', total: data.stock.incident },
      ]
    : [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard Administrativo</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Aguardando retirada (atual)</p>
          <p className="text-2xl font-bold text-[var(--primary)]">{data?.stock.awaitingPickup ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Recebidas (30 dias)</p>
          <p className="text-2xl font-bold">{data?.period.received ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Entregues (30 dias)</p>
          <p className="text-2xl font-bold text-[var(--success)]">{data?.period.delivered ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Falhas WhatsApp (30d)</p>
          <p className="text-2xl font-bold text-[var(--error)]">{data?.period.whatsappFailed ?? 0}</p>
        </Card>
      </div>

      <Card className="h-72">
        <h2 className="font-semibold text-sm mb-3">Movimentação e Estoque</h2>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={chartData}>
            <XAxis dataKey="name" fontSize={12} />
            <YAxis allowDecimals={false} fontSize={12} />
            <Tooltip />
            <Bar dataKey="total" fill="#17365A" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}
