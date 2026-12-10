import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { NotificationModel, PackageModel } from '@/modules/models';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const pendingQuery = { condominiumId: auth.condominiumId, status: 'AWAITING_PICKUP' };
    if (new URL(request.url).searchParams.get('view') === 'pending') {
      const awaitingPickup = await PackageModel.countDocuments(pendingQuery);
      return jsonSuccess({ awaitingPickup }, 200, requestId);
    }
    const now = new Date();
    const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const threeDaysAgo = new Date(now.getTime() - 3 * 86_400_000);

    const [receivedToday, deliveredToday, awaitingPickup, staleOver3Days, whatsappFailed] =
      await Promise.all([
        PackageModel.countDocuments({
          condominiumId: auth.condominiumId,
          receivedAt: { $gte: startOfDay },
        }),
        PackageModel.countDocuments({
          condominiumId: auth.condominiumId,
          status: 'DELIVERED',
          deliveredAt: { $gte: startOfDay },
        }),
        PackageModel.countDocuments(pendingQuery),
        PackageModel.countDocuments({
          condominiumId: auth.condominiumId,
          status: 'AWAITING_PICKUP',
          receivedAt: { $lte: threeDaysAgo },
        }),
        NotificationModel.countDocuments({
          condominiumId: auth.condominiumId,
          status: { $in: ['FAILED', 'UNKNOWN'] },
        }),
      ]);

    return jsonSuccess(
      { receivedToday, deliveredToday, awaitingPickup, staleOver3Days, whatsappFailed },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
