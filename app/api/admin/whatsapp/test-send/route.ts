import { z } from 'zod';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';

const testSendSchema = z.object({
  toPhoneE164: z.string().regex(/^\+[1-9]\d{7,14}$/),
  templateName: z.string().min(1).max(120).default('sonetopac_encomenda_recebida'),
  templateLanguage: z.string().min(2).max(20).default('pt_BR'),
  parameters: z.array(z.string().max(120)).max(5).optional(),
  imageUrl: z.string().url().optional(),
  caption: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const body = testSendSchema.parse(await request.json());
    const result = await getWhatsAppCloudApi().sendTestTemplate(body);
    return jsonSuccess(result, result.sent ? 200 : 400, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
