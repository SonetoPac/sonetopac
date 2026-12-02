import { Suspense, type ReactNode } from 'react';
import { PortariaShell } from '@/components/layout/PortariaShell';

export default function PortariaLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="p-4 text-sm">Carregando...</div>}>
      <PortariaShell isAdmin={true}>{children}</PortariaShell>
    </Suspense>
  );
}
