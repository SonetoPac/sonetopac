import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Types } from 'mongoose';
import { connectDB } from '@/lib/db/connection';
import { getEnv } from '@/lib/env';
import { PackageModel } from '@/modules/models';

type PublicPickupPackage = {
  condominiumId: Types.ObjectId;
  protocol: string;
  recipientName: string;
  apartmentSnapshot?: { block?: string; number: string };
  carrier?: string;
  trackingCode?: string;
  packageType?: string;
  packageCondition?: string;
  storageLocationCodeSnapshot?: string;
  notes?: string;
  receivedByNameSnapshot: string;
  receivedAt: Date;
  photoIds: Types.ObjectId[];
};

function sign(packageId: string) {
  return createHmac('sha256', getEnv().AUTH_SECRET)
    .update(`public-pickup:${packageId}`)
    .digest('base64url');
}

export function createPickupToken(packageId: string) {
  return `${packageId}.${sign(packageId)}`;
}

export async function findPublicPickupPackage(token: string) {
  if (!/^[a-f0-9]{24}\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [packageId, signature] = token.split('.');
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(packageId)))) return null;

  await connectDB();
  return PackageModel.findOne({ _id: packageId, status: 'AWAITING_PICKUP' })
    .select('condominiumId protocol recipientName apartmentSnapshot carrier trackingCode packageType packageCondition storageLocationCodeSnapshot notes receivedByNameSnapshot receivedAt photoIds')
    .lean<PublicPickupPackage>();
}
