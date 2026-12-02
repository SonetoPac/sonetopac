'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Package,
  Building2,
  Users,
  UserCog,
  MapPin,
  Bell,
  FileText,
  ShieldCheck,
  Settings,
  Menu,
  X,
  ArrowLeft,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const ADMIN_LINKS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/encomendas', label: 'Encomendas', icon: Package },
  { href: '/admin/apartamentos', label: 'Apartamentos', icon: Building2 },
  { href: '/admin/moradores', label: 'Moradores', icon: Users },
  { href: '/admin/funcionarios', label: 'Funcionários', icon: UserCog },
  { href: '/admin/locais', label: 'Locais físicos', icon: MapPin },
  { href: '/admin/notificacoes', label: 'Notificações', icon: Bell },
  { href: '/admin/relatorios', label: 'Relatórios', icon: FileText },
  { href: '/admin/auditoria', label: 'Auditoria', icon: ShieldCheck },
  { href: '/admin/configuracoes', label: 'Configurações', icon: Settings },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between mb-6">
          <span className="font-bold text-lg text-[var(--primary)]">SonetoPac Admin</span>
        </div>
        <nav className="flex-1 space-y-1">
          {ADMIN_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'min-h-[44px] flex items-center gap-3 rounded-xl px-3 text-sm font-medium',
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--fg)] hover:bg-[var(--surface-muted)]'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <Link
          href="/"
          className="min-h-[44px] flex items-center gap-2 rounded-xl px-3 text-sm font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] mt-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar à Portaria
        </Link>
      </aside>

      {/* Mobile Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="relative z-10 w-72 bg-[var(--surface)] p-4 flex flex-col h-full overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <span className="font-bold text-lg text-[var(--primary)]">SonetoPac Admin</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {ADMIN_LINKS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'min-h-[44px] flex items-center gap-3 rounded-xl px-3 text-sm font-medium',
                      active
                        ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                        : 'text-[var(--fg)] hover:bg-[var(--surface-muted)]'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Abrir menu administrativo"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-bold text-[var(--primary)]">Administração</span>
          <Link href="/" className="text-xs font-semibold text-[var(--primary)]">
            Portaria
          </Link>
        </header>
        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
