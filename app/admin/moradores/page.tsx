'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Select, Badge, EmptyState } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Resident {
  _id: string;
  apartmentId: string;
  name: string;
  phoneE164?: string;
  status: string;
  whatsappOptIn?: { enabled: boolean };
}

interface Apartment {
  _id: string;
  block: string;
  number: string;
}

export default function MoradoresPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [apartmentId, setApartmentId] = useState('');
  const [name, setName] = useState('');
  const [phoneE164, setPhoneE164] = useState('');
  const [optIn, setOptIn] = useState(false);

  const aptsQuery = useQuery({
    queryKey: ['apartments', 'all'],
    queryFn: () => apiFetch<{ items: Apartment[] }>('/api/apartments'),
  });

  const residentsQuery = useQuery({
    queryKey: ['residents', 'all'],
    queryFn: () => apiFetch<{ items: Resident[] }>('/api/residents'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/residents', {
        method: 'POST',
        body: JSON.stringify({
          apartmentId,
          name,
          phoneE164,
          whatsappOptIn: { enabled: optIn, origin: 'ADMIN_UI', termVersion: 'v1' },
        }),
      }),
    onSuccess: () => {
      setName('');
      setPhoneE164('');
      setOptIn(false);
      qc.invalidateQueries({ queryKey: ['residents'] });
      toast({ variant: 'success', title: 'Morador cadastrado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao cadastrar',
        description: err instanceof HttpClientError ? err.message : 'Verifique os dados.',
      });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Moradores e Opt-in WhatsApp</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">Novo morador</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Select value={apartmentId} onChange={(e) => setApartmentId(e.target.value)}>
            <option value="">Selecione o apartamento</option>
            {aptsQuery.data?.items.map((a) => (
              <option key={a._id} value={a._id}>
                {a.block ? `${a.block} - ` : ''}
                {a.number}
              </option>
            ))}
          </Select>
          <Input placeholder="Nome completo" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="Telefone E.164 (+5585999999999)"
            value={phoneE164}
            onChange={(e) => setPhoneE164(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm min-h-[44px]">
            <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
            Autoriza WhatsApp
          </label>
        </div>
        <Button
          onClick={() => createMutation.mutate()}
          disabled={!apartmentId || !name || createMutation.isPending}
        >
          Cadastrar morador
        </Button>
      </Card>

      {!residentsQuery.data?.items.length ? (
        <EmptyState title="Nenhum morador cadastrado" />
      ) : (
        <div className="space-y-2">
          {residentsQuery.data.items.map((r) => (
            <Card key={r._id} className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{r.name}</p>
                <p className="text-xs text-[var(--fg-muted)]">{r.phoneE164 ?? 'Sem telefone'}</p>
              </div>
              <Badge variant={r.whatsappOptIn?.enabled ? 'success' : 'neutral'}>
                {r.whatsappOptIn?.enabled ? 'WhatsApp Ativo' : 'Sem Opt-in'}
              </Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
