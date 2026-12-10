import { z } from 'zod';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';
import { PACKAGE_ARRIVED_TEMPLATE } from '@/integrations/whatsapp/templates';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { assertSameOrigin } from '@/lib/security/csrf';

const phoneSchema = z.string().trim().regex(/^\+[1-9]\d{7,14}$/);
const parameterSchema = z.string().trim().min(1).max(120);
const testSendSchema = z.object({
  toPhoneE164: phoneSchema.optional(),
  templateName: z.string().min(1).max(120).default(PACKAGE_ARRIVED_TEMPLATE.name),
  templateLanguage: z.string().min(2).max(20).default(PACKAGE_ARRIVED_TEMPLATE.language),
  parameters: z.union([
    z.object({ nome: parameterSchema, codigo: parameterSchema }),
    z.array(z.string().max(120)).max(5),
  ]).optional(),
  imageUrl: z.string().url().optional(),
  caption: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const body = testSendSchema.parse(await request.json());
    const toPhoneE164 = phoneSchema.parse(body.toPhoneE164 ?? getEnv().WHATSAPP_TEST_RECIPIENT);
    const isArrival = body.templateName === PACKAGE_ARRIVED_TEMPLATE.name;
    let parameters = Array.isArray(body.parameters) ? body.parameters : undefined;
    if (isArrival) {
      if (body.templateLanguage !== PACKAGE_ARRIVED_TEMPLATE.language || body.imageUrl || body.caption) {
        throw new AppError('BAD_REQUEST', 'Use o idioma pt_BR e os parâmetros do modelo pacote.');
      }
      if (body.parameters && !Array.isArray(body.parameters)) {
        parameters = [body.parameters.nome, body.parameters.codigo];
      }
      if (parameters) parameters = z.tuple([parameterSchema, parameterSchema]).parse(parameters);
    } else if (body.parameters && !parameters) {
      throw new AppError('BAD_REQUEST', 'Informe os parâmetros posicionais do modelo.');
    }

    const result = await getWhatsAppCloudApi().sendTestTemplate({ ...body, toPhoneE164, parameters });
    if (!result.sent) {
      throw new AppError('BAD_REQUEST', result.details ?? 'Falha no envio de teste do WhatsApp.');
    }
    return jsonSuccess(result, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
