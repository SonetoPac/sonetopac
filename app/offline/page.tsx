import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { Card } from '@/components/ui';

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)]">
      <Card className="max-w-sm w-full text-center space-y-4">
        <WifiOff className="h-10 w-10 text-[var(--warning)] mx-auto" />
        <h1 className="text-xl font-bold">Você está sem conexão</h1>
        <p className="text-sm text-[var(--fg-muted)]">
          Verifique a internet da portaria. Rascunhos de recebimento salvos podem ser enviados ao reconectar; retiradas exigem conexão ativa.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-medium"
        >
          Tentar novamente
        </Link>
      </Card>
    </div>
  );
}
