import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';
import { getEnv } from '@/lib/env';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const result = await getWhatsAppCloudApi().verifyCredentials();
    return jsonSuccess({ ...result, arrivalTemplate: getEnv().WHATSAPP_ARRIVAL_TEMPLATE_NAME }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
