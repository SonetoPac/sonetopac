import mongoose from 'mongoose';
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
    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000);
    const condoObjId = new mongoose.Types.ObjectId(auth.condominiumId);

    const [
      awaitingCount,
      incidentCount,
      receivedInPeriod,
      deliveredInPeriod,
      returnedInPeriod,
      whatsappFailed,
      avgAgg,
      byApartment,
      byConcierge,
      stalePending,
    ] = await Promise.all([
      PackageModel.countDocuments({ condominiumId: auth.condominiumId, status: 'AWAITING_PICKUP' }),
      PackageModel.countDocuments({ condominiumId: auth.condominiumId, status: 'INCIDENT' }),
      PackageModel.countDocuments({ condominiumId: auth.condominiumId, receivedAt: { $gte: since } }),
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
      PackageModel.aggregate([
        {
          $match: {
            condominiumId: condoObjId,
            status: 'DELIVERED',
            deliveredAt: { $gte: since },
          },
        },
        {
          $project: {
            diffHours: { $divide: [{ $subtract: ['$deliveredAt', '$receivedAt'] }, 3600000] },
          },
        },
        { $group: { _id: null, avgHours: { $avg: '$diffHours' } } },
      ]),
      PackageModel.aggregate([
        { $match: { condominiumId: condoObjId, receivedAt: { $gte: since } } },
        {
          $group: {
            _id: {
              block: '$apartmentSnapshot.block',
              number: '$apartmentSnapshot.number',
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      PackageModel.aggregate([
        { $match: { condominiumId: condoObjId, receivedAt: { $gte: since } } },
        { $group: { _id: '$receivedByNameSnapshot', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      PackageModel.find({
        condominiumId: auth.condominiumId,
        status: 'AWAITING_PICKUP',
        receivedAt: { $lte: threeDaysAgo },
      })
        .select('protocol recipientName apartmentSnapshot receivedAt')
        .sort({ receivedAt: 1 })
        .limit(10)
        .lean(),
    ]);

    const avgPickupHours = Number((avgAgg[0]?.avgHours ?? 0).toFixed(1));

    return jsonSuccess(
      {
        stock: { awaitingPickup: awaitingCount, incident: incidentCount },
        period: {
          days,
          received: receivedInPeriod,
          delivered: deliveredInPeriod,
          returned: returnedInPeriod,
          whatsappFailed,
          avgPickupHours,
        },
        byApartment: byApartment.map((a) => ({
          label: a._id.block ? `${a._id.block}-${a._id.number}` : a._id.number,
          count: a.count,
        })),
        byConcierge: byConcierge.map((c) => ({ name: c._id ?? '—', count: c.count })),
        stalePending,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
