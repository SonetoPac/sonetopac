import { NextResponse } from 'next/server';
import { requireAuth } from '@/modules/auth/session';
import { MediaAssetModel } from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';
import { jsonError } from '@/lib/http/response';
import { AppError } from '@/lib/errors';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;

    const asset = await MediaAssetModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    }).lean();

    if (!asset || asset.status === 'REJECTED' || asset.status === 'EXPIRED') {
      throw new AppError('NOT_FOUND', 'Mídia não encontrada.');
    }

    const storage = getStorageAdapter();
    const buffer = await storage.getObjectBuffer(asset.objectKey);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': asset.mimeType,
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
