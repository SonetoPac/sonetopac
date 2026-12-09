import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { connectDB } from '@/lib/db/connection';
import { PackageModel } from '@/modules/models';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { searchParams } = new URL(request.url);
    const trackingCode = searchParams.get('trackingCode')?.trim().toUpperCase();

    if (!trackingCode || trackingCode.length < 6 || trackingCode.length > 64) {
      return jsonSuccess({ duplicate: false, existing: null }, 200, requestId);
    }

    await connectDB();
    const existing = await PackageModel.findOne({
      condominiumId: auth.condominiumId,
      trackingCode: { $regex: `^${trackingCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      status: { $ne: 'CANCELLED' },
    })
      .select('_id protocol status recipientName carrier trackingCode receivedAt')
      .sort({ receivedAt: -1 })
      .lean();

    return jsonSuccess(
      {
        duplicate: Boolean(existing),
        existing: existing
          ? {
              id: String(existing._id),
              protocol: existing.protocol,
              status: existing.status,
              recipientName: existing.recipientName,
              carrier: existing.carrier,
              trackingCode: existing.trackingCode,
              receivedAt: existing.receivedAt,
            }
          : null,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
