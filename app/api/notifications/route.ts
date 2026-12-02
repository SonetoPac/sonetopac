import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { NotificationModel } from '@/modules/models';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const items = await NotificationModel.find({ condominiumId: auth.condominiumId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return jsonSuccess({ items }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
