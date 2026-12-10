import { after } from 'next/server';
import { dispatchPackageArrival } from '@/integrations/queue/whatsapp-arrival';
import { jsonError, jsonSuccess, requireIdempotencyKey } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { MediaAssetModel, PackageModel } from '@/modules/models';
import { receivePackage } from '@/modules/packages/service';

const INLINE_PREVIEW_LIMIT = 12;

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const apartmentId = searchParams.get('apartmentId');
    const search = searchParams.get('search')?.trim();
    const limit = Math.min(Number(searchParams.get('limit') ?? 50), 100);

    const query: Record<string, unknown> = { condominiumId: auth.condominiumId };
    if (status) query.status = status;
    if (apartmentId) query.apartmentId = apartmentId;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { protocol: { $regex: escaped, $options: 'i' } },
        { recipientName: { $regex: escaped, $options: 'i' } },
        { trackingCode: { $regex: escaped, $options: 'i' } },
        { 'apartmentSnapshot.number': { $regex: escaped, $options: 'i' } },
      ];
    }

    const packages = PackageModel.find(query).sort({ receivedAt: -1, _id: -1 }).limit(limit);
    const conciergeView = searchParams.get('view') === 'concierge';
    if (conciergeView) {
      packages.select('protocol recipientName residentId apartmentId apartmentSnapshot photoIds storageLocationCodeSnapshot receivedAt status');
    }
    const items = await packages.lean();
    if (conciergeView && searchParams.get('previews') === '1') {
      const ids = items.slice(0, INLINE_PREVIEW_LIMIT).flatMap((item) => item.photoIds?.slice(0, 1) ?? []);
      if (ids.length) {
        const photos = await MediaAssetModel.find({
          _id: { $in: ids },
          condominiumId: auth.condominiumId,
          purpose: 'PACKAGE_PHOTO',
          status: 'LINKED',
          previewJpeg: { $exists: true },
        }).select('previewJpeg');
        const previews = new Map(photos.flatMap((photo) => photo.previewJpeg
          ? [[String(photo._id), photo.previewJpeg.toString('base64')] as const]
          : []));
        return jsonSuccess({
          items: items.map((item) => ({
            ...item,
            previewJpeg: previews.get(String(item.photoIds?.[0])),
          })),
        }, 200, requestId);
      }
    }

    return jsonSuccess({ items }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const idempotencyKey = requireIdempotencyKey(request);
    const body = await request.json();
    const result = await receivePackage(auth, body, idempotencyKey, requestId);
    if (result.data.whatsappNotificationQueued !== false) {
      after(() => dispatchPackageArrival(result.data.id, requestId));
    }
    return jsonSuccess(result.data, result.statusCode, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
