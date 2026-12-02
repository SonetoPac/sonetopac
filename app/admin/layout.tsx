import { Suspense, type ReactNode } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="p-4 text-sm">Carregando...</div>}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
