import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { getWhatsAppCloudApi } from '@/integrations/whatsapp';
import { AppError } from '@/lib/errors';
import { assertSameOrigin } from '@/lib/security/csrf';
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
        preview: renderPackageArrivedPreview(),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const result = await getWhatsAppCloudApi().createPackageArrivedTemplate();
    if (!result.submitted) {
      throw new AppError('BAD_REQUEST', result.details ?? 'A Meta recusou o modelo.');
    }
    return jsonSuccess(result, 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
