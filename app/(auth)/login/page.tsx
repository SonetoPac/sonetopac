'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        user: { role: string; mfaRequired: boolean };
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ loginIdentifier, password }),
      });
      if (res.user.mfaRequired) {
        router.push('/mfa');
      } else {
        router.push(res.user.role === 'ADMIN' ? '/admin' : '/');
      }
      router.refresh();
    } catch (err) {
      const msg = err instanceof HttpClientError ? err.message : 'Verifique suas credenciais.';
      setErrorMsg(msg);
      toast({
        variant: 'error',
        title: 'Falha no login',
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)]">
      <Card className="w-full max-w-sm space-y-5">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-[var(--primary)]">SonetoPac</h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">Acesso individual da portaria e administração</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="loginIdentifier" className="text-sm font-medium">
              Usuário ou e-mail
            </label>
            <Input
              id="loginIdentifier"
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              autoComplete="username"
              required
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="password" className="text-sm font-medium">
              Senha
            </label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--error)] bg-red-50 dark:bg-red-950/40 p-3 text-xs text-[var(--error)] font-medium"
            >
              {errorMsg}
            </div>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>
        <div className="text-center">
          <Link href="/reset-password" className="text-xs text-[var(--primary)] underline">
            Esqueci minha senha
          </Link>
        </div>
      </Card>
    </div>
  );
}
