'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

export default function MfaPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/api/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      router.push('/admin');
      router.refresh();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Código inválido',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)]">
      <Card className="w-full max-w-sm space-y-4">
        <h1 className="text-xl font-bold text-[var(--primary)]">Verificação em duas etapas</h1>
        <p className="text-sm text-[var(--fg-muted)]">
          Informe o código de 6 dígitos do seu aplicativo autenticador ou um código de recuperação.
        </p>
        <form onSubmit={handleVerify} className="space-y-4">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="000000"
            inputMode="numeric"
            required
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Verificando...' : 'Confirmar'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
