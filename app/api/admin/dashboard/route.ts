import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { NotificationModel, PackageModel } from '@/modules/models';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const days = Math.min(Math.max(Number(searchParams.get('days') ?? 30), 1), 365);
    const since = new Date(Date.now() - days * 86_400_000);

    // Current stock (independent of date range)
    const [awaitingCount, incidentCount] = await Promise.all([
      PackageModel.countDocuments({ condominiumId: auth.condominiumId, status: 'AWAITING_PICKUP' }),
      PackageModel.countDocuments({ condominiumId: auth.condominiumId, status: 'INCIDENT' }),
    ]);

    // Period movements
    const [receivedInPeriod, deliveredInPeriod, returnedInPeriod, whatsappFailed] =
      await Promise.all([
        PackageModel.countDocuments({
          condominiumId: auth.condominiumId,
          receivedAt: { $gte: since },
        }),
        PackageModel.countDocuments({
          condominiumId: auth.condominiumId,
          status: 'DELIVERED',
          deliveredAt: { $gte: since },
        }),
        PackageModel.countDocuments({
          condominiumId: auth.condominiumId,
          status: 'RETURNED',
          updatedAt: { $gte: since },
        }),
        NotificationModel.countDocuments({
          condominiumId: auth.condominiumId,
          status: { $in: ['FAILED', 'UNKNOWN'] },
          createdAt: { $gte: since },
        }),
      ]);

    return jsonSuccess(
      {
        stock: { awaitingPickup: awaitingCount, incident: incidentCount },
        period: {
          days,
          received: receivedInPeriod,
          delivered: deliveredInPeriod,
          returned: returnedInPeriod,
          whatsappFailed,
        },
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
