'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '@/lib/http/client';
import { Card, Select, Badge, DashboardSkeleton, ErrorState } from '@/components/ui';

export default function AdminDashboardPage() {
  const [days, setDays] = useState('30');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-dashboard', days],
    queryFn: () =>
      apiFetch<{
        stock: { awaitingPickup: number; incident: number };
        period: {
          days: number;
          received: number;
          delivered: number;
          returned: number;
          whatsappFailed: number;
          avgPickupHours: number;
        };
        byApartment: Array<{ label: string; count: number }>;
        byConcierge: Array<{ name: string; count: number }>;
        stalePending: Array<{
          _id: string;
          protocol: string;
          recipientName: string;
          apartmentSnapshot: { block?: string; number: string };
          receivedAt: string;
        }>;
      }>(`/api/admin/dashboard?days=${days}`),
  });

  if (isLoading) return <DashboardSkeleton />;
  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const chartData = data
    ? [
        { name: 'Recebidas', total: data.period.received },
        { name: 'Entregues', total: data.period.delivered },
        { name: 'Aguardando', total: data.stock.awaitingPickup },
        { name: 'Ocorrências', total: data.stock.incident },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Dashboard Administrativo</h1>
        <div className="w-36">
          <Select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Aguardando (atual)</p>
          <p className="text-2xl font-bold text-[var(--primary)]">{data?.stock.awaitingPickup ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Recebidas ({days}d)</p>
          <p className="text-2xl font-bold">{data?.period.received ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Entregues ({days}d)</p>
          <p className="text-2xl font-bold text-[var(--success)]">{data?.period.delivered ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Tempo médio retirada</p>
          <p className="text-2xl font-bold">{data?.period.avgPickupHours ?? 0}h</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--fg-muted)]">Falhas WhatsApp</p>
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

      {data?.stalePending?.length ? (
        <Card className="space-y-3">
          <h2 className="font-semibold text-sm">Pendências antigas (&gt; 3 dias)</h2>
          <div className="space-y-2">
            {data.stalePending.map((p) => (
              <div key={p._id} className="flex items-center justify-between text-sm border-b border-[var(--border)] pb-2 last:border-0">
                <div>
                  <p className="font-semibold">
                    {p.apartmentSnapshot.block ? `${p.apartmentSnapshot.block} - ` : ''}
                    {p.apartmentSnapshot.number} • {p.recipientName}
                  </p>
                  <p className="text-xs text-[var(--fg-muted)]">{p.protocol}</p>
                </div>
                <Badge variant="warning">
                  {new Date(p.receivedAt).toLocaleDateString('pt-BR')}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
