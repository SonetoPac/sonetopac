import { getStorageAdapter } from '@/integrations/storage';
import { MediaAssetModel } from '@/modules/models';
import { findPublicPickupPackage } from '@/modules/packages/pickup-link';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const { id } = await params;
  const token = new URL(request.url).searchParams.get('token');
  const pkg = token && await findPublicPickupPackage(token);
  if (!pkg || !pkg.photoIds.some((photoId) => String(photoId) === id)) {
    return new Response(null, { status: 404, headers });
  }

  const photo = await MediaAssetModel.findOne({
    _id: id,
    condominiumId: pkg.condominiumId,
    purpose: 'PACKAGE_PHOTO',
    status: 'LINKED',
    mimeType: { $in: ['image/jpeg', 'image/png', 'image/webp'] },
  }).lean();
  if (!photo) return new Response(null, { status: 404, headers });

  const buffer = await getStorageAdapter().getObjectBuffer(photo.objectKey);
  return new Response(new Uint8Array(buffer), {
    headers: { ...headers, 'Content-Type': photo.mimeType },
  });
}
