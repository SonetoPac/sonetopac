import { connectDB } from '@/lib/db/connection';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { timingSafeEqualStrings } from '@/lib/security/crypto';
import { MediaAssetModel } from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const env = getEnv();
    const authHeader = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!authHeader || !timingSafeEqualStrings(authHeader, env.CRON_SECRET)) {
      throw new AppError('UNAUTHORIZED', 'Credencial de cron inválida.');
    }

    await connectDB();
    const eligible = {
      status: { $in: ['PENDING_VERIFICATION', 'VERIFIED', 'EXPIRED'] },
      expiresAt: { $lte: new Date() },
      linkedResourceId: { $exists: false },
    };
    const candidates = await MediaAssetModel.find(eligible)
      .select('_id')
      .limit(100)
      .lean();
    if (!candidates.length) return jsonSuccess({ cleaned: 0 }, 200, requestId);

    const ids = { $in: candidates.map((asset) => asset._id) };
    await MediaAssetModel.updateMany({ ...eligible, _id: ids }, { $set: { status: 'EXPIRED' } });
    const expired = await MediaAssetModel.find({ ...eligible, _id: ids, status: 'EXPIRED' })
      .select('objectKey').lean();
    const storage = getStorageAdapter();
    const cleanedIds = [];
    try {
      for (const asset of expired) {
        await storage.deleteObject(asset.objectKey);
        cleanedIds.push(asset._id);
      }
    } finally {
      if (cleanedIds.length) {
        await MediaAssetModel.updateMany(
          { _id: { $in: cleanedIds }, status: 'EXPIRED' },
          { $unset: { expiresAt: 1, previewJpeg: 1 } },
        );
      }
    }

    return jsonSuccess({ cleaned: cleanedIds.length }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
