import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { IpRateLimitModel } from '@/modules/models';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const items = await IpRateLimitModel.find({ blockedUntil: { $gt: new Date() } })
      .sort({ blockedUntil: -1 })
      .limit(100)
      .lean();
    return jsonSuccess({ items }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function DELETE(request: Request) {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');
    if (key) {
      await IpRateLimitModel.deleteOne({ key });
    }
    return jsonSuccess({ unblocked: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
