'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { clearUserDrafts, listUserDrafts } from '@/lib/offline/drafts';
import { Button, Card, Badge, Input, ConfirmDialog } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

export default function PerfilPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data } = useQuery({
    queryKey: ['me'],
    queryFn: () =>
      apiFetch<{
        userId: string;
        condominiumId: string;
        name: string;
        loginIdentifier: string;
        role: string;
        mfaEnabled: boolean;
      }>('/api/me'),
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [mfaQr, setMfaQr] = useState<string | null>(null);
  const [mfaRecovery, setMfaRecovery] = useState<string[]>([]);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [unsentCount, setUnsentCount] = useState(0);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast({ variant: 'success', title: 'Senha alterada com sucesso' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao alterar senha',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    }
  }

  async function handleSetupMfa() {
    try {
      const res = await apiFetch<{ otpauthUrl: string; recoveryCodes: string[] }>(
        '/api/auth/mfa/setup',
        { method: 'POST' }
      );
      const qr = await QRCode.toDataURL(res.otpauthUrl);
      setMfaQr(qr);
      setMfaRecovery(res.recoveryCodes);
      toast({ variant: 'success', title: 'MFA configurado! Salve os códigos de recuperação.' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao configurar MFA',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    }
  }

  async function requestLogout() {
    if (data) {
      const drafts = await listUserDrafts(data.userId, data.condominiumId);
      if (drafts.length > 0) {
        setUnsentCount(drafts.length);
        setLogoutConfirmOpen(true);
        return;
      }
    }
    await performLogout();
  }

  async function performLogout() {
    if (data) await clearUserDrafts(data.userId);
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

      <Card className="space-y-3">
        <h2 className="font-semibold text-sm">Alterar senha</h2>
        <form onSubmit={handleChangePassword} className="space-y-3">
          <Input
            type="password"
            placeholder="Senha atual"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Nova senha (mín. 8 caracteres)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />
          <Button type="submit" variant="outline" className="w-full">
            Atualizar senha
          </Button>
        </form>
      </Card>

      {data?.role === 'ADMIN' && (
        <Card className="space-y-3">
          <h2 className="font-semibold text-sm">Autenticação em duas etapas (MFA)</h2>
          <Button variant="outline" onClick={handleSetupMfa} className="w-full">
            {data.mfaEnabled ? 'Reconfigurar MFA TOTP' : 'Ativar MFA TOTP'}
          </Button>
          {mfaQr && (
            <div className="space-y-2 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mfaQr} alt="QR Code MFA" className="mx-auto w-44 h-44 rounded-xl border" />
              <p className="text-xs font-semibold">Códigos de recuperação (guarde em local seguro):</p>
              <p className="text-xs font-mono bg-[var(--surface-muted)] p-2 rounded-lg">
                {mfaRecovery.join(' • ')}
              </p>
            </div>
          )}
        </Card>
      )}

      <Button variant="danger" onClick={requestLogout} className="w-full">
        Sair da conta
      </Button>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Rascunhos não sincronizados"
        description={`Você possui ${unsentCount} rascunho(s) offline não enviados. Ao sair, eles serão removidos deste dispositivo.`}
        confirmLabel="Sair mesmo assim"
        variant="danger"
        onConfirm={performLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
}
