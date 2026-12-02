'use client';

import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';
import { Button, Card, Badge } from '@/components/ui';

export default function PerfilPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['me'],
    queryFn: () =>
      apiFetch<{ name: string; loginIdentifier: string; role: string }>('/api/me'),
  });

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    qc.clear();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Meu Perfil</h1>
      <Card className="space-y-2">
        <p className="font-semibold text-base">{data?.name ?? 'Carregando...'}</p>
        <p className="text-sm text-[var(--fg-muted)]">{data?.loginIdentifier}</p>
        <Badge variant="info">{data?.role ?? '—'}</Badge>
      </Card>
      <Button variant="danger" onClick={handleLogout} className="w-full">
        Sair da conta
      </Button>
    </div>
  );
}
