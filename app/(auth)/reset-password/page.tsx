'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

export default function ResetPasswordPage() {
  const { toast } = useToast();
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/reset-password/request', {
        method: 'POST',
        body: JSON.stringify({ loginIdentifier }),
      });
      setSent(true);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)]">
      <Card className="w-full max-w-sm space-y-4">
        <h1 className="text-xl font-bold text-[var(--primary)]">Redefinir senha</h1>
        {sent ? (
          <p className="text-sm text-[var(--fg-muted)]">
            Se o usuário existir, as instruções foram registradas. Contate o administrador caso precise de assistência.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              placeholder="Seu usuário ou e-mail"
              required
            />
            <Button type="submit" className="w-full">
              Solicitar redefinição
            </Button>
          </form>
        )}
        <Link href="/login" className="block text-center text-xs text-[var(--primary)] underline">
          Voltar ao login
        </Link>
      </Card>
    </div>
  );
}
