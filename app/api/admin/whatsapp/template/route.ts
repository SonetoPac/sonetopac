import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';
import {
  PACKAGE_ARRIVED_TEMPLATE,
  renderPackageArrivedPreview,
} from '@/integrations/whatsapp/templates';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    return jsonSuccess(
      {
        template: PACKAGE_ARRIVED_TEMPLATE,
        preview: renderPackageArrivedPreview('Maria'),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const result = await getWhatsAppCloudApi().createPackageArrivedTemplate();
    return jsonSuccess(result, result.submitted ? 201 : 400, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
