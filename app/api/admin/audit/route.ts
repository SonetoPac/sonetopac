import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel } from '@/modules/models';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get('limit') ?? 50), 200);

    const items = await AuditLogModel.find({ condominiumId: auth.condominiumId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    return jsonSuccess({ items }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
