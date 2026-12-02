'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Badge, EmptyState } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Apartment {
  _id: string;
  block: string;
  number: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export default function ApartamentosPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [block, setBlock] = useState('');
  const [number, setNumber] = useState('');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['apartments', search],
    queryFn: () =>
      apiFetch<{ items: Apartment[] }>(
        `/api/apartments?search=${encodeURIComponent(search)}`
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/apartments', {
        method: 'POST',
        body: JSON.stringify({ block, number }),
      }),
    onSuccess: () => {
      setBlock('');
      setNumber('');
      qc.invalidateQueries({ queryKey: ['apartments'] });
      toast({ variant: 'success', title: 'Apartamento cadastrado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao cadastrar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Apartamentos e Blocos</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">Novo apartamento</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Bloco (opcional)" value={block} onChange={(e) => setBlock(e.target.value)} />
          <Input placeholder="Número (ex: 101)" value={number} onChange={(e) => setNumber(e.target.value)} />
          <Button onClick={() => createMutation.mutate()} disabled={!number || createMutation.isPending}>
            Cadastrar
          </Button>
        </div>
      </Card>

      <Input
        placeholder="Buscar por bloco ou número..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <p className="text-sm text-[var(--fg-muted)]">Carregando...</p>
      ) : !data?.items.length ? (
        <EmptyState title="Nenhum apartamento encontrado" />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {data.items.map((apt) => (
            <Card key={apt._id} className="flex items-center justify-between">
              <div>
                <p className="font-bold">
                  {apt.block ? `${apt.block} - ` : ''}
                  {apt.number}
                </p>
              </div>
              <Badge variant={apt.status === 'ACTIVE' ? 'success' : 'neutral'}>{apt.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
