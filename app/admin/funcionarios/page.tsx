'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Select, Badge } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Staff {
  _id: string;
  name: string;
  loginIdentifier: string;
  role: 'ADMIN' | 'CONCIERGE';
  status: 'ACTIVE' | 'INACTIVE';
}

export default function FuncionariosPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CONCIERGE' | 'ADMIN'>('CONCIERGE');

  const { data } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<{ items: Staff[] }>('/api/users'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({ name, loginIdentifier, password, role }),
      }),
    onSuccess: () => {
      setName('');
      setLoginIdentifier('');
      setPassword('');
      qc.invalidateQueries({ queryKey: ['users'] });
      toast({ variant: 'success', title: 'Funcionário cadastrado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/users/${id}/deactivate`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      toast({ variant: 'success', title: 'Acesso revogado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao desativar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Funcionários e Permissões</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">Novo funcionário</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="Login (ex: porteiro.joao)"
            value={loginIdentifier}
            onChange={(e) => setLoginIdentifier(e.target.value)}
          />
          <Input
            type="password"
            placeholder="Senha inicial (min 8)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Select value={role} onChange={(e) => setRole(e.target.value as 'CONCIERGE' | 'ADMIN')}>
            <option value="CONCIERGE">Porteiro (CONCIERGE)</option>
            <option value="ADMIN">Administrador (ADMIN)</option>
          </Select>
        </div>
        <Button
          onClick={() => createMutation.mutate()}
          disabled={!name || !loginIdentifier || password.length < 8}
        >
          Cadastrar funcionário
        </Button>
      </Card>

      <div className="space-y-2">
        {data?.items.map((u) => (
          <Card key={u._id} className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{u.name}</p>
              <p className="text-xs text-[var(--fg-muted)]">
                {u.loginIdentifier} • {u.role}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={u.status === 'ACTIVE' ? 'success' : 'neutral'}>{u.status}</Badge>
              {u.status === 'ACTIVE' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => deactivateMutation.mutate(u._id)}
                >
                  Desativar
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
