import type {
  SendPackageNotificationInput,
  WhatsAppAdapter,
  WhatsAppSendOutcome,
} from '@/integrations/whatsapp/port';
import { getEnv } from '@/lib/env';
import { PACKAGE_ARRIVED_TEMPLATE } from '@/integrations/whatsapp/templates';

export class WhatsAppCloudApiAdapter implements WhatsAppAdapter {
  async verifyCredentials(): Promise<{
    configured: boolean;
    hasToken: boolean;
    hasPhoneNumberId: boolean;
    hasBusinessAccountId: boolean;
    hasWebhookSecret: boolean;
    apiReachable: boolean;
    status?: number;
    details?: string;
  }> {
    const env = getEnv();
    const accessToken = env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_KEY;
    const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_NUMBER;
    const businessAccountId = env.WHATSAPP_BUSINESS_ACCOUNT_ID || env.WHATSAPP_IDENTIFICATION;
    const hasToken = Boolean(accessToken);
    const hasPhoneNumberId = Boolean(phoneNumberId);
    const hasBusinessAccountId = Boolean(businessAccountId);
    const hasWebhookSecret = Boolean(env.WHATSAPP_APP_SECRET);

    if (!accessToken) {
      return {
        configured: false,
        hasToken,
        hasPhoneNumberId,
        hasBusinessAccountId,
        hasWebhookSecret,
        apiReachable: false,
        details: 'WHATSAPP_KEY / WHATSAPP_ACCESS_TOKEN não configurada.',
      };
    }

    const endpoint = hasPhoneNumberId
      ? `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`
      : `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/me?fields=id,name`;

    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        return {
          configured: hasToken && hasPhoneNumberId,
          hasToken,
          hasPhoneNumberId,
          hasBusinessAccountId,
          hasWebhookSecret,
          apiReachable: false,
          status: res.status,
          details: `Graph API retornou HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        display_phone_number?: string;
        verified_name?: string;
        name?: string;
      };
      return {
        configured: hasToken && hasPhoneNumberId,
        hasToken,
        hasPhoneNumberId,
        hasBusinessAccountId,
        hasWebhookSecret,
        apiReachable: true,
        status: res.status,
        details: data.verified_name || data.display_phone_number || data.name || 'Token válido',
      };
    } catch {
      return {
        configured: hasToken && hasPhoneNumberId,
        hasToken,
        hasPhoneNumberId,
        hasBusinessAccountId,
        hasWebhookSecret,
        apiReachable: false,
        details: 'Erro de rede ou timeout ao contatar a Graph API.',
      };
    }
  }

  async createPackageArrivedTemplate(): Promise<{
    submitted: boolean;
    status?: number;
    templateId?: string;
    details?: string;
  }> {
    const env = getEnv();
    const accessToken = env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_KEY;
    const businessAccountId = env.WHATSAPP_BUSINESS_ACCOUNT_ID || env.WHATSAPP_IDENTIFICATION;
    if (!accessToken || !businessAccountId) {
      return {
        submitted: false,
        details:
          'Configure WHATSAPP_ACCESS_TOKEN/WHATSAPP_KEY e WHATSAPP_BUSINESS_ACCOUNT_ID/WHATSAPP_IDENTIFICATION para submeter o template na Meta.',
      };
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${businessAccountId}/message_templates`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ...PACKAGE_ARRIVED_TEMPLATE,
            name: env.WHATSAPP_TEMPLATE_NAME,
            language: env.WHATSAPP_TEMPLATE_LANGUAGE,
          }),
          signal: AbortSignal.timeout(15_000),
        }
      );
      const data = (await res.json()) as { id?: string; error?: { message?: string } };
      if (!res.ok) {
        return {
          submitted: false,
          status: res.status,
          details: data.error?.message ?? `Graph API retornou HTTP ${res.status}`,
        };
      }
      return {
        submitted: true,
        status: res.status,
        templateId: data.id,
        details: 'Template submetido para aprovação na Meta.',
      };
    } catch {
      return {
        submitted: false,
        details: 'Erro de rede ou timeout ao submeter template na Meta.',
      };
    }
  }

  async sendPackageArrived(input: SendPackageNotificationInput): Promise<WhatsAppSendOutcome> {
    const env = getEnv();
    const accessToken = env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_KEY;
    const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_NUMBER;
    if (!accessToken || !phoneNumberId) {
      return {
        kind: 'PERMANENT_ERROR',
        code: 'MISSING_CREDENTIALS',
        message: 'Credenciais da API do WhatsApp não configuradas.',
      };
    }

    const baseUrl = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${phoneNumberId}`;

    try {
      // 1. Upload media to Meta Graph API
      const form = new FormData();
      form.append('messaging_product', 'whatsapp');
      form.append(
        'file',
        new Blob([new Uint8Array(input.photoBuffer)], { type: input.photoMimeType }),
        `package.${input.photoMimeType === 'image/png' ? 'png' : 'jpg'}`
      );

      const mediaRes = await fetch(`${baseUrl}/media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });

      if (mediaRes.status === 429 || mediaRes.status >= 500) {
        const retryAfter = Number(mediaRes.headers.get('retry-after') ?? 0) || undefined;
        return {
          kind: 'RETRYABLE_ERROR',
          code: `MEDIA_HTTP_${mediaRes.status}`,
          message: 'Falha temporária no upload de mídia.',
          retryAfterSeconds: retryAfter,
        };
      }

      if (!mediaRes.ok) {
        return {
          kind: 'PERMANENT_ERROR',
          code: `MEDIA_HTTP_${mediaRes.status}`,
          message: 'Erro permanente no upload de mídia.',
        };
      }

      const mediaJson = (await mediaRes.json()) as { id?: string };
      if (!mediaJson.id) {
        return {
          kind: 'PERMANENT_ERROR',
          code: 'MEDIA_NO_ID',
          message: 'Meta não retornou ID da mídia.',
        };
      }

      // 2. Send template message
      const msgRes = await fetch(`${baseUrl}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: input.toPhoneE164.replace('+', ''),
          type: 'template',
          template: {
            name: input.templateName,
            language: { code: input.templateLanguage },
            components: [
              {
                type: 'header',
                parameters: [{ type: 'image', image: { id: mediaJson.id } }],
              },
              {
                type: 'body',
                parameters: [
                  { type: 'text', parameter_name: 'nome', text: input.recipientName },
                ],
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (msgRes.status === 429 || msgRes.status >= 500) {
        const retryAfter = Number(msgRes.headers.get('retry-after') ?? 0) || undefined;
        return {
          kind: 'RETRYABLE_ERROR',
          code: `MSG_HTTP_${msgRes.status}`,
          message: 'Falha temporária ao enviar template.',
          retryAfterSeconds: retryAfter,
        };
      }

      if (!msgRes.ok) {
        return {
          kind: 'PERMANENT_ERROR',
          code: `MSG_HTTP_${msgRes.status}`,
          message: 'Erro permanente ao enviar template.',
        };
      }

      const msgJson = (await msgRes.json()) as { messages?: Array<{ id?: string }> };
      const providerMessageId = msgJson.messages?.[0]?.id;
      if (!providerMessageId) {
        return {
          kind: 'INDETERMINATE',
          reason: 'Resposta 2xx sem identificador de mensagem.',
        };
      }

      return { kind: 'ACCEPTED', providerMessageId };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      if (isTimeout) {
        return {
          kind: 'INDETERMINATE',
          reason: 'Timeout na comunicação com a Graph API.',
        };
      }
      return {
        kind: 'RETRYABLE_ERROR',
        code: 'NETWORK_ERROR',
        message: 'Erro de rede ao contatar Graph API.',
      };
    }
  }
}
