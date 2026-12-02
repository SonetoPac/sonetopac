import type {
  SendPackageNotificationInput,
  WhatsAppAdapter,
  WhatsAppSendOutcome,
} from '@/integrations/whatsapp/port';
import { getEnv } from '@/lib/env';

export class WhatsAppCloudApiAdapter implements WhatsAppAdapter {
  async sendPackageArrived(input: SendPackageNotificationInput): Promise<WhatsAppSendOutcome> {
    const env = getEnv();
    if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
      return {
        kind: 'PERMANENT_ERROR',
        code: 'MISSING_CREDENTIALS',
        message: 'Credenciais da API do WhatsApp não configuradas.',
      };
    }

    const baseUrl = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}`;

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
        headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` },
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
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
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
                  { type: 'text', text: input.recipientName },
                  { type: 'text', text: input.apartmentLabel },
                  { type: 'text', text: input.protocol },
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
