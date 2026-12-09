import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { resetEnvCache } from '@/lib/env';
import { redactSensitive } from '@/lib/logger';
import { WhatsAppCloudApiAdapter } from '@/integrations/whatsapp/cloud-api.adapter';
import {
  PACKAGE_ARRIVED_TEMPLATE,
  renderPackageArrivedPreview,
} from '@/integrations/whatsapp/templates';

describe('Phase 07 — WHATSAPP_KEY support & credential verification', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetEnvCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetEnvCache();
  });

  it('redacts WHATSAPP_KEY in logs', () => {
    const out = redactSensitive({ WHATSAPP_KEY: 'EAA-secret-token', ok: true }) as Record<
      string,
      unknown
    >;
    expect(out.WHATSAPP_KEY).toBe('[REDACTED]');
    expect(out.ok).toBe(true);
  });

  it('uses WHATSAPP_KEY in verifyCredentials() when WHATSAPP_ACCESS_TOKEN is unset', async () => {
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    process.env.WHATSAPP_KEY = 'EAA-fake-test-key';
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    resetEnvCache();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ id: '123', name: 'SonetoPac App' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const adapter = new WhatsAppCloudApiAdapter();
    const res = await adapter.verifyCredentials();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer EAA-fake-test-key');
    expect(res.hasToken).toBe(true);
    expect(res.apiReachable).toBe(true);
    expect(res.details).toBe('SonetoPac App');
  });

  it('defines PACKAGE_ARRIVED_TEMPLATE with Sua encomenda chegou!{{nome}}', () => {
    expect(PACKAGE_ARRIVED_TEMPLATE.components[0].text).toContain('Sua encomenda chegou na portaria');
    expect(renderPackageArrivedPreview('Maria', '101', 'SP-2026-0001')).toContain('Olá, Maria!');
  });
});
