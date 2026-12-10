import { NextRequest } from 'next/server';
import { expect, it } from 'vitest';
import { proxy } from '@/proxy';

const origin = 'https://sonetopac.example';
const token = `${'a'.repeat(24)}.${'b'.repeat(43)}`;

it.each(['/', '/retirar', '/acompanhar'])('routes a pickup token from %s before checking the session', (path) => {
  const response = proxy(new NextRequest(`${origin}${path}?token=${token}`));
  expect(response.headers.get('location')).toBe(`${origin}/retirada?token=${token}`);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
});

it('routes an old protocol-only link to the public unavailable page', () => {
  const response = proxy(new NextRequest(`${origin}/?protocolo=SP-2026-000001`));
  expect(response.headers.get('location')).toBe(`${origin}/retirada`);
});

it('allows the canonical public page and still requires a session on the concierge page', () => {
  const pickup = proxy(new NextRequest(`${origin}/retirada?token=${token}`));
  expect(pickup.headers.get('location')).toBeNull();
  expect(pickup.headers.get('cache-control')).toBe('private, no-store');

  const concierge = proxy(new NextRequest(`${origin}/retirar`));
  expect(concierge.headers.get('location')).toBe(`${origin}/login`);
});
