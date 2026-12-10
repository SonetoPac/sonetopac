import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { resetEnvCache } from '@/lib/env';
import { redactSensitive } from '@/lib/logger';
import { WhatsAppCloudApiAdapter } from '@/integrations/whatsapp/cloud-api.adapter';
import {
  PACKAGE_ARRIVED_EXAMPLE,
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
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer EAA-fake-test-key');
    expect(res.hasToken).toBe(true);
    expect(res.apiReachable).toBe(true);
    expect(res.details).toBe('SonetoPac App');
  });

  it('renders the approved named template with its example values', () => {
    expect(PACKAGE_ARRIVED_TEMPLATE).toMatchObject({
      name: 'pacote',
      language: 'pt_BR',
      category: 'UTILITY',
      parameter_format: 'NAMED',
    });
    expect(renderPackageArrivedPreview()).toBe(
      'Olá, Maria Silva. Informamos que uma nova encomenda em seu nome foi recebida e registrada pela portaria do condomínio sob o protocolo SP-2026-0001. A retirada já está disponível na portaria durante o horário de atendimento. Caso não reconheça esta entrega, entre em contato com a administração.'
    );
  });

  it('uses the same named body parameters for arrival notices and test messages', async () => {
    delete process.env.WHATSAPP_PACKAGE_HEADER_IMAGE_URL;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    process.env.WHATSAPP_KEY = 'EAA-fake-test-key';
    process.env.WHATSAPP_NUMBER = '123456';
    process.env.WHATSAPP_TEMPLATE_NAME = 'sonetopac_encomenda_recebida';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ messages: [{ id: 'wamid.test' }] })
    );
    const adapter = new WhatsAppCloudApiAdapter();
    const toPhoneE164 = '+5585999998888';

    const outcome = await adapter.sendPackageArrived({
      toPhoneE164,
      recipientName: PACKAGE_ARRIVED_EXAMPLE.nome,
      protocol: PACKAGE_ARRIVED_EXAMPLE.codigo,
    });
    const testResult = await adapter.sendTestTemplate({
      toPhoneE164,
      templateName: 'pacote',
      templateLanguage: 'pt_BR',
    });

    expect(outcome).toEqual({ kind: 'ACCEPTED', providerMessageId: 'wamid.test' });
    expect(testResult).toMatchObject({ sent: true, messageId: 'wamid.test' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url, request] of fetchMock.mock.calls) {
      expect(url).toMatch(/\/123456\/messages$/);
      expect(JSON.parse(String(request?.body))).toEqual({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: '5585999998888',
        type: 'template',
        template: {
          name: 'pacote',
          language: { code: 'pt_BR' },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', parameter_name: 'nome', text: 'Maria Silva' },
              { type: 'text', parameter_name: 'codigo', text: 'SP-2026-0001' },
            ],
          }],
        },
      });
    }
  });

  it('includes the configured public image as the header of the same template message', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
    const link = 'https://example.com/icons/icon-512.png';
    process.env.WHATSAPP_PACKAGE_HEADER_IMAGE_URL = link;
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ messages: [{ id: 'wamid.test' }] }));

    await new WhatsAppCloudApiAdapter().sendTestTemplate({
      toPhoneE164: '+5585999998888',
      templateName: 'pacote',
      templateLanguage: 'pt_BR',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, request] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(request?.body)).template.components).toEqual([
      { type: 'header', parameters: [{ type: 'image', image: { link } }] },
      {
        type: 'body',
        parameters: [
          { type: 'text', parameter_name: 'nome', text: 'Maria Silva' },
          { type: 'text', parameter_name: 'codigo', text: 'SP-2026-0001' },
        ],
      },
    ]);
  });

  it('falls back to the approved Portaria template when Meta rejects the image template', async () => {
    process.env.WHATSAPP_ARRIVAL_TEMPLATE_NAME = 'retirada_pacote';
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
    const link = 'https://example.com/logo.png';
    process.env.WHATSAPP_PACKAGE_HEADER_IMAGE_URL = link;
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ error: { code: 132001 } }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ messages: [{ id: 'wamid.fallback' }] }));

    const outcome = await new WhatsAppCloudApiAdapter().sendPackageArrived({
      toPhoneE164: '+5585999998888',
      recipientName: 'Maria Silva',
      protocol: 'SP-2026-0001',
      pickupToken: 'token-do-pacote',
    });

    expect(outcome).toEqual({ kind: 'ACCEPTED', providerMessageId: 'wamid.fallback', templateName: 'encomenda_entregue' });
    expect(fetchMock.mock.calls.map(([, request]) => JSON.parse(String(request?.body)).template)).toEqual([
      {
        name: 'retirada_pacote',
        language: { code: 'pt_BR' },
        components: [
          { type: 'header', parameters: [{ type: 'image', image: { link } }] },
          { type: 'body', parameters: [{ type: 'text', parameter_name: 'nome', text: 'Maria Silva' }] },
        ],
      },
      {
        name: 'encomenda_entregue',
        language: { code: 'pt_BR' },
        components: [
          { type: 'body', parameters: [
            { type: 'text', text: 'Maria Silva' },
            { type: 'text', text: 'SP-2026-0001' },
          ] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [
            { type: 'text', text: '?token=token-do-pacote' },
          ] },
        ],
      },
    ]);
  });

  it.each([
    ['an accepted message', { messages: [{ id: 'wamid.primary' }] }, 200, 'ACCEPTED'],
    ['an ambiguous success', {}, 200, 'INDETERMINATE'],
    ['an unregistered sender', { error: { code: 133010 } }, 400, 'PERMANENT_ERROR'],
  ])('does not fall back after %s', async (_label, body, status, kind) => {
    process.env.WHATSAPP_ARRIVAL_TEMPLATE_NAME = 'retirada_pacote';
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(body, { status }));

    const outcome = await new WhatsAppCloudApiAdapter().sendPackageArrived({
      toPhoneE164: '+5585999998888',
      recipientName: 'Maria Silva',
      protocol: 'SP-2026-0001',
    });

    expect(outcome.kind).toBe(kind);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to WHATSAPP_KEY when Meta rejects the primary token', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'expired-token';
    process.env.WHATSAPP_KEY = 'working-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ error: { code: 190 } }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ messages: [{ id: 'wamid.test' }] }));

    const outcome = await new WhatsAppCloudApiAdapter().sendPackageArrived({
      toPhoneE164: '+5585999998888',
      recipientName: 'Maria Silva',
      protocol: 'SP-2026-0001',
    });

    expect(outcome.kind).toBe('ACCEPTED');
    expect(fetchMock.mock.calls.map(([, request]) =>
      new Headers(request?.headers).get('Authorization')
    )).toEqual(['Bearer expired-token', 'Bearer working-token']);
  });
});
