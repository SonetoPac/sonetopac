'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Badge, EmptyState } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface StorageLocation {
  _id: string;
  code: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export default function LocaisPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');

  const { data } = useQuery({
    queryKey: ['storage-locations'],
    queryFn: () => apiFetch<{ items: StorageLocation[] }>('/api/storage-locations'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/storage-locations', {
        method: 'POST',
        body: JSON.stringify({ code, description }),
      }),
    onSuccess: () => {
      setCode('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['storage-locations'] });
      toast({ variant: 'success', title: 'Local cadastrado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (l: StorageLocation) =>
      apiFetch(`/api/storage-locations/${l._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: l.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['storage-locations'] });
      toast({ variant: 'success', title: 'Local atualizado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Não foi possível atualizar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Locais Físicos de Armazenamento</h1>

      <Card className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Código (ex: PRAT-A1)" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input placeholder="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} />
          <Button onClick={() => createMutation.mutate()} disabled={!code}>
            Adicionar local
          </Button>
        </div>
      </Card>

      {!data?.items.length ? (
        <EmptyState title="Nenhum local cadastrado" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {data.items.map((l) => (
            <Card key={l._id} className="flex items-center justify-between gap-2">
              <div>
                <p className="font-bold">{l.code}</p>
                {l.description && <p className="text-xs text-[var(--fg-muted)]">{l.description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="success">{l.status}</Badge>
                <Button size="sm" variant="outline" onClick={() => toggleMutation.mutate(l)}>
                  {l.status === 'ACTIVE' ? 'Inativar' : 'Ativar'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
