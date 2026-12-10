import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import RetirarPage from '@/app/(portaria)/retirar/page';
import { apiFetch } from '@/lib/http/client';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/providers/ToastProvider', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/providers/OfflineProvider', () => ({ useConnectivity: () => ({ isOffline: false }) }));
vi.mock('@/lib/http/client', () => ({ apiFetch: vi.fn() }));

it('fills the package recipient and shows the selected apartment’s residents and employees', async () => {
  const api = vi.mocked(apiFetch);
  api.mockImplementation(async (path) => {
    if (path === '/api/residents?apartmentId=unit-1') {
      return { items: [{ _id: 'resident-1', name: 'Outro Morador' }] };
    }
    if (path === '/api/apartment-employees?apartmentId=unit-1') {
      return { items: [{ _id: 'employee-1', name: 'Empregada da Unidade' }] };
    }
    return { items: [{
      _id: 'package-1', protocol: 'SP-2026-0001', recipientName: 'Destinatária Cadastrada',
      apartmentId: 'unit-1', apartmentSnapshot: { number: '101' },
    }] };
  });
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RetirarPage /></QueryClientProvider>);

  await user.click(await screen.findByRole('checkbox', { name: /Destinatária Cadastrada/ }));
  expect(screen.getByRole('textbox', { name: 'Nome do destinatário' })).toHaveValue('Destinatária Cadastrada');
  expect(screen.getByRole('button', { name: 'Ir para assinatura' })).toBeEnabled();

  const receiverType = screen.getByRole('combobox', { name: 'Quem está retirando' });
  await user.selectOptions(receiverType, 'RESIDENT');
  expect(await screen.findByRole('option', { name: 'Outro Morador' })).toBeVisible();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Morador da unidade' }), 'resident-1');
  expect(screen.getByRole('button', { name: 'Ir para assinatura' })).toBeEnabled();

  await user.selectOptions(receiverType, 'EMPLOYEE');
  expect(await screen.findByRole('option', { name: 'Empregada da Unidade' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Ir para assinatura' })).toBeDisabled();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Empregado da unidade' }), 'employee-1');
  expect(screen.getByRole('button', { name: 'Ir para assinatura' })).toBeEnabled();
});
