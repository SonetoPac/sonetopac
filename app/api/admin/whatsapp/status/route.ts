import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const result = await getWhatsAppCloudApi().verifyCredentials();
    return jsonSuccess(result, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
