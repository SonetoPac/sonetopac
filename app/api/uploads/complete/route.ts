import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { MediaAssetModel } from '@/modules/models';
import { detectImageMimeFromMagicBytes, getStorageAdapter } from '@/integrations/storage';
import { sha256Hex } from '@/lib/security/crypto';
import { AppError } from '@/lib/errors';

const completeSchema = z.object({
  assetId: z.string().min(1),
});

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
    if (!asset) {
      throw new AppError('NOT_FOUND', 'Mídia não encontrada.');
    }

    const storage = getStorageAdapter();
    const exists = await storage.exists(asset.objectKey);
    if (!exists) {
      throw new AppError('BAD_REQUEST', 'Arquivo ainda não enviado.');
    }

    const buffer = await storage.getObjectBuffer(asset.objectKey);
    const detectedMime = detectImageMimeFromMagicBytes(buffer);
    if (!detectedMime) {
      asset.status = 'REJECTED';
      await asset.save();
      await storage.deleteObject(asset.objectKey);
      throw new AppError('VALIDATION_ERROR', 'Conteúdo de imagem inválido ou não suportado.');
    }

    asset.mimeType = detectedMime;
    asset.bytes = buffer.length;
    asset.sha256 = sha256Hex(buffer);
    asset.status = 'VERIFIED';
    await asset.save();

    return jsonSuccess(
      {
        assetId: String(asset._id),
        mimeType: asset.mimeType,
        bytes: asset.bytes,
        sha256: asset.sha256,
        status: asset.status,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
