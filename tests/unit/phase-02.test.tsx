import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button, Badge, EmptyState, ErrorState, OfflineBanner, ProgressBar, Spinner } from '@/components/ui';
import { getPackageStatusMeta, ROLE_LABELS } from '@/lib/utils/labels';

describe('Phase 02 — Design System & UI', () => {
  it('F02-T08: renders Button with minimum 44px touch target and loading state', () => {
    render(
      <Button loading loadingText="Salvando...">
        Receber
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Salvando...' });
    expect(btn.className).toContain('min-h-[44px]');
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('F02-T07: renders EmptyState, ErrorState, Badge, OfflineBanner, Spinner, and ProgressBar', () => {
    render(
      <div>
        <Spinner />
        <ProgressBar value={65} label="Enviando foto..." />
        <Badge variant="success">Entregue</Badge>
        <EmptyState title="Nenhuma encomenda" description="Tudo entregue" />
        <ErrorState title="Erro ao carregar" />
        <OfflineBanner isOffline={true} />
      </div>
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '65');
    expect(screen.getByText('Enviando foto...')).toBeInTheDocument();
    expect(screen.getByText('Entregue')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma encomenda')).toBeInTheDocument();
    expect(screen.getByText('Erro ao carregar')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão');
  });

  it('MU-1: translates technical enums to human pt-BR labels', () => {
    expect(getPackageStatusMeta('AWAITING_PICKUP').label).toBe('Aguardando retirada');
    expect(ROLE_LABELS.CONCIERGE).toBe('Porteiro');
  });
});
