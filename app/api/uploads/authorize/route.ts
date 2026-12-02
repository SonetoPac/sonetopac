import crypto from 'node:crypto';
import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { MediaAssetModel } from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';
import { AppError } from '@/lib/errors';

const authorizeSchema = z.object({
  purpose: z.enum(['PACKAGE_PHOTO', 'PICKUP_SIGNATURE']),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  bytes: z.number().int().min(10).max(5 * 1024 * 1024),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const body = authorizeSchema.parse(await request.json());

    if (body.purpose === 'PICKUP_SIGNATURE' && body.mimeType !== 'image/png') {
      throw new AppError('VALIDATION_ERROR', 'Assinatura deve ser image/png.');
    }

    const ext =
      body.mimeType === 'image/png' ? 'png' : body.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const objectKey = `${auth.condominiumId}/${body.purpose.toLowerCase()}/${crypto.randomUUID()}.${ext}`;
    const expiresAt = new Date(Date.now() + 15 * 60_000);

    const asset = await MediaAssetModel.create({
      condominiumId: auth.condominiumId,
      uploadedBy: auth.userId,
      purpose: body.purpose,
      objectKey,
      mimeType: body.mimeType,
      bytes: body.bytes,
      status: 'PENDING_VERIFICATION',
      expiresAt,
    });

    const storage = getStorageAdapter();
    const authResult = await storage.authorizeUpload({
      objectKey,
      mimeType: body.mimeType,
      maxBytes: 5 * 1024 * 1024,
      expiresInSeconds: 900,
    });

    return jsonSuccess(
      {
        assetId: String(asset._id),
        ...authResult,
      },
      201,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
