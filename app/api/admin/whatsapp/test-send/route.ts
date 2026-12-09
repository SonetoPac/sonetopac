import { z } from 'zod';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';

const testSendSchema = z.object({
  toPhoneE164: z.string().regex(/^\+[1-9]\d{7,14}$/),
  templateName: z.string().min(1).max(120).default('hello_world'),
  templateLanguage: z.string().min(2).max(20).default('en_US'),
  recipientName: z.string().max(120).optional(),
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
