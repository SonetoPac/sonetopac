'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { formatDateBR, RECEIVER_TYPE_LABELS } from '@/lib/utils/labels';
import { Button, Card, CardListSkeleton, EmptyState, ErrorState, Input, Select } from '@/components/ui';

type Receipt = {
  _id: string;
  protocol: string;
  apartmentSnapshot: { block?: string; number: string };
  receiverName: string;
  receiverType: string;
  handedOverAt: string;
};

const months = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const textFilters = [
  { key: 'apartment', label: 'Apartamento', placeholder: 'Número ou bloco - número' },
  { key: 'recipient', label: 'Destinatário', placeholder: 'Nome do destinatário' },
  { key: 'receiver', label: 'Quem recebeu', placeholder: 'Nome de quem retirou na portaria' },
] as const;

const emptyFilters = { apartment: '', recipient: '', receiver: '' };

export default function ComprovantesPage() {
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');
  const [date, setDate] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const daysInMonth = month ? new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate() : 0;
  const params = new URLSearchParams({ page: String(page) });
  if (date) params.set('date', date);
  for (const { key } of textFilters) {
    const value = appliedFilters[key].trim();
    if (value) params.set(key, value);
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['pickups', params.toString()],
    queryFn: () => apiFetch<{ items: Receipt[]; hasMore: boolean }>(`/api/pickups?${params}`),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Histórico de comprovantes</h1>
      <Card>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            setDate([year, month, day].filter(Boolean).join('-'));
            setAppliedFilters(filters);
            setPage(1);
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1 text-sm font-medium">
              <span>Ano</span>
              <Input type="number" inputMode="numeric" min={1900} max={9999} placeholder="Todos"
                value={year} onChange={(event) => {
                  setYear(event.target.value);
                  setMonth('');
                  setDay('');
                }} />
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Mês</span>
              <Select value={month} disabled={year.length !== 4} onChange={(event) => {
                setMonth(event.target.value);
                setDay('');
              }}>
                <option value="">Todos</option>
                {months.map((name, index) => (
                  <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Dia</span>
              <Select value={day} disabled={!month} onChange={(event) => setDay(event.target.value)}>
                <option value="">Todos</option>
                {Array.from({ length: daysInMonth }, (_, index) => {
                  const value = String(index + 1).padStart(2, '0');
                  return <option key={value} value={value}>{value}</option>;
                })}
              </Select>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {textFilters.map(({ key, label, placeholder }) => (
              <label key={key} className="space-y-1 text-sm font-medium">
                <span>{label}</span>
                <Input value={filters[key]} placeholder={placeholder} maxLength={120}
                  onChange={(event) => setFilters({ ...filters, [key]: event.target.value })} />
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="submit">Filtrar</Button>
            <Button type="button" variant="outline" onClick={() => {
              setYear('');
              setMonth('');
              setDay('');
              setDate('');
              setFilters(emptyFilters);
              setAppliedFilters(emptyFilters);
              setPage(1);
            }}>
              Limpar filtros
            </Button>
          </div>
        </form>
      </Card>

      {isLoading ? <CardListSkeleton count={3} /> : isError ? <ErrorState onRetry={() => refetch()} />
        : !data?.items.length ? <EmptyState title="Nenhum comprovante encontrado" />
        : data.items.map((receipt) => (
          <Card key={receipt._id} className="flex flex-wrap justify-between gap-2 text-sm">
            <div>
              <Link href={`/comprovantes/${receipt._id}`} className="font-semibold text-[var(--primary)]">
                {receipt.protocol}
              </Link>
              <p>{[receipt.apartmentSnapshot.block, receipt.apartmentSnapshot.number].filter(Boolean).join(' - ')} · {receipt.receiverName}</p>
              <p className="text-xs text-[var(--fg-muted)]">
                {RECEIVER_TYPE_LABELS[receipt.receiverType] ?? receipt.receiverType} · {formatDateBR(receipt.handedOverAt)}
              </p>
            </div>
            <a href={`/api/pickups/${receipt._id}/receipt`} target="_blank" rel="noreferrer"
              aria-label={`Baixar PDF ${receipt.protocol}`}
              className="self-center rounded-lg border border-[var(--border)] px-3 py-2 font-semibold">
              Baixar PDF
            </a>
          </Card>
        ))}
      {(page > 1 || data?.hasMore) && (
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
          <span className="text-sm">Página {page}</span>
          <Button variant="outline" disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>Próxima</Button>
        </div>
      )}
    </div>
  );
}
