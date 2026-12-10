import type {
  SendPackageNotificationInput,
  SendPickupReminderInput,
  WhatsAppAdapter,
  WhatsAppSendOutcome,
} from '@/integrations/whatsapp/port';
import { getEnv } from '@/lib/env';
import {
  PACKAGE_ARRIVED_EXAMPLE,
  PACKAGE_ARRIVED_TEMPLATE,
} from '@/integrations/whatsapp/templates';

type TemplateParameter = { type: 'text'; text: string; parameter_name?: 'nome' | 'codigo' };

const ARRIVAL_FALLBACK_ERRORS = new Set([
  'META_132000', 'META_132001', 'META_132012', 'META_132015', 'META_132016',
]);

async function fetchGraph(url: string, options: RequestInit, accessToken: string): Promise<Response> {
  const request = (token: string) => {
    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(url, { ...options, headers });
  };

  const response = await request(accessToken);
  const fallback = getEnv().WHATSAPP_KEY;
  if (!fallback || fallback === accessToken || response.ok) return response;

  if (response.status === 401) return request(fallback);
  if (response.status === 400) {
    const data = (await response.clone().json().catch(() => null)) as {
      error?: { code?: number };
    } | null;
    if (data?.error?.code === 190) return request(fallback);
  }
  return response;
}

export class WhatsAppCloudApiAdapter implements WhatsAppAdapter {
  async verifyCredentials(): Promise<{
    configured: boolean;
    hasToken: boolean;
    hasPhoneNumberId: boolean;
    hasBusinessAccountId: boolean;
    hasWebhookSecret: boolean;
    apiReachable: boolean;
    sendAvailability?: 'AVAILABLE' | 'LIMITED' | 'BLOCKED';
    businessVerificationRequired?: boolean;
    isOnBusinessApp?: boolean;
    platformType?: string;
    metaErrorCodes?: number[];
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
      ? `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${phoneNumberId}?fields=display_phone_number,verified_name,health_status,is_on_biz_app,platform_type`
      : `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/me?fields=id,name`;

    try {
      const res = await fetchGraph(endpoint, {
        method: 'GET',
        signal: AbortSignal.timeout(10_000),
      }, accessToken);
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { code?: number } } | null;
        return {
          configured: hasToken && hasPhoneNumberId,
          hasToken,
          hasPhoneNumberId,
          hasBusinessAccountId,
          hasWebhookSecret,
          apiReachable: false,
          status: res.status,
          metaErrorCodes: data?.error?.code ? [data.error.code] : undefined,
          details: `Graph API retornou HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        display_phone_number?: string;
        verified_name?: string;
        name?: string;
        is_on_biz_app?: boolean;
        platform_type?: string;
        health_status?: {
          can_send_message?: 'AVAILABLE' | 'LIMITED' | 'BLOCKED';
          entities?: Array<{ errors?: Array<{ error_code?: number }> }>;
        };
      };
      const metaErrorCodes = data.health_status?.entities?.flatMap(
        (entity) => entity.errors?.flatMap((error) => error.error_code === undefined ? [] : [error.error_code]) ?? []
      );
      return {
        configured: hasToken && hasPhoneNumberId,
        hasToken,
        hasPhoneNumberId,
        hasBusinessAccountId,
        hasWebhookSecret,
        apiReachable: true,
        sendAvailability: data.health_status?.can_send_message,
        businessVerificationRequired: metaErrorCodes?.includes(141010),
        isOnBusinessApp: data.is_on_biz_app,
        platformType: data.platform_type,
        metaErrorCodes,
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
      const res = await fetchGraph(
        `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${businessAccountId}/message_templates`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(PACKAGE_ARRIVED_TEMPLATE),
          signal: AbortSignal.timeout(15_000),
        },
        accessToken
      );
      const data = (await res.json().catch(() => null)) as {
        id?: string;
        error?: {
          message?: string;
          error_user_msg?: string;
          error_data?: { details?: string };
        };
      } | null;
      if (!res.ok) {
        return {
          submitted: false,
          status: res.status,
          details: data?.error?.error_user_msg ?? data?.error?.error_data?.details ??
            data?.error?.message ?? `Graph API retornou HTTP ${res.status}`,
        };
      }
      return {
        submitted: true,
        status: res.status,
        templateId: data?.id,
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
    const nameParameter = { type: 'text', parameter_name: 'nome', text: input.recipientName } as const;
    if (env.WHATSAPP_ARRIVAL_TEMPLATE_NAME === 'retirada_pacote') {
      const primary = await this.sendTemplate(
        input.toPhoneE164,
        'retirada_pacote',
        PACKAGE_ARRIVED_TEMPLATE.language,
        [nameParameter],
        env.WHATSAPP_PACKAGE_HEADER_IMAGE_URL
      );
      if (primary.kind !== 'PERMANENT_ERROR' || !ARRIVAL_FALLBACK_ERRORS.has(primary.code)) {
        return primary;
      }

    }

    if (env.WHATSAPP_ARRIVAL_TEMPLATE_NAME !== 'pacote') {
      if (!input.pickupToken) {
        return { kind: 'PERMANENT_ERROR', code: 'MISSING_PICKUP_TOKEN', message: 'Link de retirada indisponível.' };
      }
      const outcome = await this.sendTemplate(
        input.toPhoneE164,
        'encomenda_entregue',
        PACKAGE_ARRIVED_TEMPLATE.language,
        [
          { type: 'text', text: input.recipientName },
          { type: 'text', text: input.protocol },
        ],
        undefined,
        `?token=${encodeURIComponent(input.pickupToken)}`
      );
      return outcome.kind === 'ACCEPTED' ? { ...outcome, templateName: 'encomenda_entregue' } : outcome;
    }

    return this.sendTemplate(
      input.toPhoneE164,
      PACKAGE_ARRIVED_TEMPLATE.name,
      PACKAGE_ARRIVED_TEMPLATE.language,
      [
        nameParameter,
        { type: 'text', parameter_name: 'codigo', text: input.protocol },
      ],
      env.WHATSAPP_PACKAGE_HEADER_IMAGE_URL
    );
  }

  async sendPickupReminder(input: SendPickupReminderInput): Promise<WhatsAppSendOutcome> {
    return this.sendTemplate(
      input.toPhoneE164,
      input.templateName,
      input.templateLanguage,
      [input.recipientName, input.apartmentLabel, input.protocol].map((text) => ({
        type: 'text',
        text,
      }))
    );
  }

  private async sendTemplate(
    toPhoneE164: string,
    templateName: string,
    templateLanguage: string,
    parameters: TemplateParameter[],
    headerImageUrl?: string,
    buttonUrlSuffix?: string
  ): Promise<WhatsAppSendOutcome> {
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
    const components = [];
    if (headerImageUrl) {
      components.push({
        type: 'header',
        parameters: [{ type: 'image', image: { link: headerImageUrl } }],
      });
    }
    if (parameters.length) components.push({ type: 'body', parameters });
    if (buttonUrlSuffix) {
      components.push({
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: buttonUrlSuffix }],
      });
    }

    try {
      const msgRes = await fetchGraph(`${baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toPhoneE164.replace(/^\+/, ''),
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLanguage },
            ...(components.length ? { components } : {}),
          },
        }),
        signal: AbortSignal.timeout(15_000),
      }, accessToken);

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
        const data = (await msgRes.json().catch(() => null)) as {
          error?: { code?: number; message?: string; error_data?: { details?: string } };
        } | null;
        const error = data?.error;
        return {
          kind: 'PERMANENT_ERROR',
          code: error?.code ? `META_${error.code}` : `MSG_HTTP_${msgRes.status}`,
          message: error?.error_data?.details ?? error?.message ?? 'Erro permanente ao enviar template.',
        };
      }

      const msgJson = (await msgRes.json().catch(() => null)) as {
        messages?: Array<{ id?: string }>;
      } | null;
      const providerMessageId = msgJson?.messages?.[0]?.id;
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

  async sendTestTemplate(input: {
    toPhoneE164: string;
    templateName: string;
    templateLanguage: string;
    parameters?: string[];
    imageUrl?: string;
    caption?: string;
  }): Promise<{
    sent: boolean;
    status?: number;
    messageId?: string;
    imageMessageId?: string;
    details?: string;
  }> {
    if (input.templateName === PACKAGE_ARRIVED_TEMPLATE.name) {
      const [recipientName, protocol] = input.parameters ?? [
        PACKAGE_ARRIVED_EXAMPLE.nome,
        PACKAGE_ARRIVED_EXAMPLE.codigo,
      ];
      const outcome = await this.sendPackageArrived({
        toPhoneE164: input.toPhoneE164,
        recipientName,
        protocol,
        pickupToken: 'exemplo',
      });
      if (outcome.kind === 'ACCEPTED') {
        return { sent: true, status: 200, messageId: outcome.providerMessageId, details: outcome.templateName };
      }
      if (outcome.kind === 'INDETERMINATE') {
        return { sent: false, details: outcome.reason };
      }
      return { sent: false, details: `${outcome.code}: ${outcome.message}` };
    }

    const env = getEnv();
    const accessToken = env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_KEY;
    const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_NUMBER;
    if (!accessToken || !phoneNumberId) {
      return { sent: false, details: 'Credenciais do WhatsApp não configuradas.' };
    }

    const to = input.toPhoneE164.replace('+', '');
    const baseUrl = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${phoneNumberId}/messages`;

    const templateObj: Record<string, unknown> = {
      name: input.templateName,
      language: { code: input.templateLanguage },
    };
    if (input.parameters && input.parameters.length > 0) {
      templateObj.components = [
        {
          type: 'body',
          parameters: input.parameters.map((text) => ({ type: 'text', text })),
        },
      ];
    }

    try {
      const res = await fetchGraph(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: templateObj,
        }),
        signal: AbortSignal.timeout(15_000),
      }, accessToken);
      const data = (await res.json()) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          sent: false,
          status: res.status,
          details: data.error?.message ?? `Graph API retornou HTTP ${res.status}`,
        };
      }

      let imageMessageId: string | undefined;
      if (input.imageUrl) {
        const imgRes = await fetchGraph(baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'image',
            image: {
              link: input.imageUrl,
              ...(input.caption ? { caption: input.caption } : {}),
            },
          }),
          signal: AbortSignal.timeout(15_000),
        }, accessToken);
        if (imgRes.ok) {
          const imgData = (await imgRes.json()) as { messages?: Array<{ id?: string }> };
          imageMessageId = imgData.messages?.[0]?.id;
        }
      }

      return {
        sent: true,
        status: res.status,
        messageId: data.messages?.[0]?.id,
        imageMessageId,
      };
    } catch {
      return { sent: false, details: 'Erro de rede ou timeout ao enviar mensagem.' };
    }
  }
}
