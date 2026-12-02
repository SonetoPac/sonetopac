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
    const expired = await MediaAssetModel.find({
      status: { $in: ['PENDING_VERIFICATION', 'VERIFIED'] },
      expiresAt: { $lte: new Date() },
      linkedResourceId: { $exists: false },
    })
      .limit(100)
      .lean();

    const storage = getStorageAdapter();
    let cleaned = 0;
    for (const asset of expired) {
      await storage.deleteObject(asset.objectKey);
      await MediaAssetModel.updateOne({ _id: asset._id }, { $set: { status: 'EXPIRED' } });
      cleaned += 1;
    }

    return jsonSuccess({ cleaned }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
