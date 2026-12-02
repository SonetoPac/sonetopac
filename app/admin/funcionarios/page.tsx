'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Select, Badge, ConfirmDialog } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Staff {
  _id: string;
  name: string;
  loginIdentifier: string;
  role: 'ADMIN' | 'CONCIERGE';
  status: 'ACTIVE' | 'INACTIVE';
  mfaEnabled?: boolean;
}

export default function FuncionariosPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CONCIERGE' | 'ADMIN'>('CONCIERGE');
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState<Staff | null>(null);
  const [editName, setEditName] = useState('');
  const [editLogin, setEditLogin] = useState('');
  const [editRole, setEditRole] = useState<'CONCIERGE' | 'ADMIN'>('CONCIERGE');
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [editPassword, setEditPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Staff | null>(null);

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
      toast({ variant: 'success', title: 'Usuário cadastrado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao cadastrar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch(`/api/users/${editing?._id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setEditing(null);
      setEditPassword('');
      qc.invalidateQueries({ queryKey: ['users'] });
      toast({ variant: 'success', title: 'Usuário atualizado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao atualizar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ mode: string }>(`/api/users/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['users'] });
      toast({
        variant: 'success',
        title: res.mode === 'deleted' ? 'Usuário excluído' : 'Usuário inativado (histórico preservado)',
      });
    },
    onError: (err) => {
      setDeleteTarget(null);
      toast({
        variant: 'error',
        title: 'Não foi possível excluir',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/users/${id}/sessions`, { method: 'DELETE' }),
    onSuccess: () => toast({ variant: 'success', title: 'Sessões revogadas' }),
  });

  const filtered = (data?.items ?? []).filter(
    (u) =>
      !search.trim() ||
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.loginIdentifier.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Usuários e Funcionários</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">Novo usuário</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="Login (ex: admin, porteiro.joao)"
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
          Cadastrar usuário
        </Button>
      </Card>

      <Input
        placeholder="Buscar por nome ou login..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {editing && (
        <Card className="space-y-3 border-[var(--primary)]">
          <h2 className="font-semibold">Editar: {editing.loginIdentifier}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Nome" />
            <Input
              value={editLogin}
              onChange={(e) => setEditLogin(e.target.value)}
              placeholder="Login"
            />
            <Select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as 'CONCIERGE' | 'ADMIN')}
            >
              <option value="CONCIERGE">Porteiro (CONCIERGE)</option>
              <option value="ADMIN">Administrador (ADMIN)</option>
            </Select>
            <Select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
            >
              <option value="ACTIVE">Ativo</option>
              <option value="INACTIVE">Inativo</option>
            </Select>
            <Input
              type="password"
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="Nova senha (opcional, min 8)"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                updateMutation.mutate({
                  name: editName,
                  loginIdentifier: editLogin,
                  role: editRole,
                  status: editStatus,
                  ...(editPassword.length >= 8 ? { newPassword: editPassword } : {}),
                })
              }
            >
              Salvar alterações
            </Button>
            <Button
              variant="outline"
              onClick={() => updateMutation.mutate({ resetMfa: true })}
            >
              Resetar MFA
            </Button>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
          </div>
        </Card>
      )}

      <div className="space-y-2">
        {filtered.map((u) => (
          <Card key={u._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{u.name}</p>
              <p className="text-xs text-[var(--fg-muted)]">
                {u.loginIdentifier} • {u.role} {u.mfaEnabled ? '• MFA Ativo' : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={u.status === 'ACTIVE' ? 'success' : 'neutral'}>{u.status}</Badge>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditing(u);
                  setEditName(u.name);
                  setEditLogin(u.loginIdentifier);
                  setEditRole(u.role);
                  setEditStatus(u.status);
                  setEditPassword('');
                }}
              >
                Editar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => revokeSessionsMutation.mutate(u._id)}
              >
                Revogar sessões
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteTarget(u)}>
                Excluir
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir usuário"
        description={`Deseja excluir ou inativar "${deleteTarget?.name}" (${deleteTarget?.loginIdentifier})?`}
        confirmLabel="Confirmar"
        variant="danger"
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
