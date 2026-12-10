import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { MediaAssetModel } from '@/modules/models';
import { detectImageMimeFromMagicBytes, getStorageAdapter } from '@/integrations/storage';
import { sha256Hex } from '@/lib/security/crypto';
import { AppError } from '@/lib/errors';
import { PACKAGE_PREVIEW_MAX_BYTES } from '@/lib/media/package-preview';

const completeSchema = z.object({
  assetId: z.string().min(1),
  previewJpeg: z.base64().max(4 * Math.ceil(PACKAGE_PREVIEW_MAX_BYTES / 3)).optional(),
});

function completedUpload(asset: {
  _id: unknown;
  mimeType: string;
  bytes: number;
  sha256: string;
  status: string;
}, requestId: string) {
  return jsonSuccess({
    assetId: String(asset._id),
    mimeType: asset.mimeType,
    bytes: asset.bytes,
    sha256: asset.sha256,
    status: asset.status,
  }, 200, requestId);
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const body = completeSchema.parse(await request.json());

    const asset = await MediaAssetModel.findOne({
      _id: body.assetId,
      condominiumId: auth.condominiumId,
      uploadedBy: auth.userId,
    });
    if (!asset || asset.status === 'EXPIRED' || asset.status === 'REJECTED') {
      throw new AppError('NOT_FOUND', 'Mídia não encontrada.');
    }
    if (asset.status === 'LINKED') return completedUpload(asset, requestId);
    const unlinkedAsset = { _id: asset._id, status: { $in: ['PENDING_VERIFICATION', 'VERIFIED'] } };

    const storage = getStorageAdapter();
    const exists = await storage.exists(asset.objectKey);
    if (!exists) {
      throw new AppError('BAD_REQUEST', 'Arquivo ainda não enviado.');
    }

    const buffer = await storage.getObjectBuffer(asset.objectKey);
    const detectedMime = detectImageMimeFromMagicBytes(buffer);
    if (!detectedMime) {
      const rejected = await MediaAssetModel.updateOne(unlinkedAsset, { $set: { status: 'REJECTED' } });
      if (rejected.modifiedCount) await storage.deleteObject(asset.objectKey);
      throw new AppError('VALIDATION_ERROR', 'Conteúdo de imagem inválido ou não suportado.');
    }

    const metadata = {
      mimeType: detectedMime,
      bytes: buffer.length,
      sha256: sha256Hex(buffer),
      status: 'VERIFIED',
    };
    let previewJpeg: Buffer | undefined;
    if (asset.purpose === 'PACKAGE_PHOTO' && body.previewJpeg) {
      const preview = Buffer.from(body.previewJpeg, 'base64');
      if (preview.length <= PACKAGE_PREVIEW_MAX_BYTES && detectImageMimeFromMagicBytes(preview) === 'image/jpeg') {
        previewJpeg = preview;
      }
    }
    const result = await MediaAssetModel.updateOne(
      unlinkedAsset,
      { $set: { ...metadata, ...(previewJpeg && { previewJpeg }) } },
    );
    if (!result.matchedCount) throw new AppError('CONFLICT', 'A mídia já foi vinculada ou expirou.');
    return completedUpload({ _id: asset._id, ...metadata }, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
