'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PackagePlus, PackageCheck, Clock, ReceiptText, User, Moon, Sun, Shield } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTheme } from '@/providers/ThemeProvider';
import { cn } from '@/lib/utils/cn';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http/client';

const NAV_ITEMS = [
  { href: '/', label: 'Início', icon: Clock },
  { href: '/receber', label: 'Receber', icon: PackagePlus },
  { href: '/retirar', label: 'Retirar', icon: PackageCheck },
  { href: '/pendencias', label: 'Pendentes', icon: Clock },
  { href: '/comprovantes', label: 'Recibos', icon: ReceiptText },
  { href: '/perfil', label: 'Perfil', icon: User },
];

export function PortariaShell({
  children,
  isAdmin: isAdminProp,
}: {
  children: ReactNode;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<{ role: string }>('/api/me'),
    retry: false,
  });
  const isHome = pathname === '/';
  const { data: homeSummary } = useQuery({
    queryKey: ['portaria', 'summary'],
    queryFn: () => apiFetch<{ awaitingPickup: number }>('/api/portaria/summary'),
    enabled: false,
  });
  const { data: pendingSummary } = useQuery({
    queryKey: ['portaria', 'summary', 'pending'],
    queryFn: () => apiFetch<{ awaitingPickup: number }>('/api/portaria/summary?view=pending'),
    enabled: !isHome,
    retry: false,
  });
  const isAdmin = isAdminProp ?? me?.role === 'ADMIN';
  const pendingCount = (isHome ? homeSummary : pendingSummary ?? homeSummary)?.awaitingPickup ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] safe-pt">
        <div className="mx-auto max-w-3xl px-4 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="font-bold text-lg tracking-tight text-[var(--primary)]">
            SonetoPac
          </Link>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] flex items-center gap-1.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
              >
                <Shield className="h-4 w-4" />
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Alternar tema"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-muted)]"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-4 pb-24">{children}</main>

      <nav
        aria-label="Navegação da portaria"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] safe-pb"
      >
        <div className="mx-auto max-w-3xl grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'relative min-h-[56px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                  active ? 'text-[var(--primary)] font-bold' : 'text-[var(--fg-muted)]'
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {item.href === '/pendencias' && pendingCount > 0 && (
                  <span className="absolute top-1.5 right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--warning)] text-white text-[10px] font-bold flex items-center justify-center">
                    {pendingCount > 99 ? '99+' : pendingCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
