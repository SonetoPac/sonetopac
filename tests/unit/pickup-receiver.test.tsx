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
      apartmentId: 'unit-1', apartmentSnapshot: { number: '101' }, photoIds: ['photo-1', 'photo-2'],
    }] };
  });
  const user = userEvent.setup();
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    } },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RetirarPage /></QueryClientProvider>);

  const photo = await screen.findByRole('button', { name: /Ampliar foto da encomenda SP-2026-0001/ });
  expect(photo.querySelector('img')).toHaveAttribute('src', '/api/media/photo-1?size=preview');
  const packageCheckbox = screen.getByRole('checkbox', { name: /Destinatária Cadastrada/ });
  await user.click(photo);
  expect(screen.getByRole('dialog')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Foto 2' }));
  expect(screen.getByRole('img', { name: 'Foto 2 da encomenda SP-2026-0001' }))
    .toHaveAttribute('src', '/api/media/photo-2');
  await user.click(screen.getByRole('button', { name: 'Fechar fotos' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(packageCheckbox).not.toBeChecked();
  await user.click(packageCheckbox);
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
