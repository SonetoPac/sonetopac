import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button, Badge, EmptyState, ErrorState, OfflineBanner } from '@/components/ui';

describe('Phase 02 — Design System & UI', () => {
  it('F02-T08: renders Button with minimum 44px touch target class', () => {
    render(<Button>Receber</Button>);
    const btn = screen.getByRole('button', { name: 'Receber' });
    expect(btn.className).toContain('min-h-[44px]');
  });

  it('F02-T07: renders EmptyState, ErrorState, Badge, and OfflineBanner', () => {
    render(
      <div>
        <Badge variant="success">Entregue</Badge>
        <EmptyState title="Nenhuma encomenda" description="Tudo entregue" />
        <ErrorState title="Erro ao carregar" />
        <OfflineBanner isOffline={true} />
      </div>
    );
    expect(screen.getByText('Entregue')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma encomenda')).toBeInTheDocument();
    expect(screen.getByText('Erro ao carregar')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão');
  });
});
