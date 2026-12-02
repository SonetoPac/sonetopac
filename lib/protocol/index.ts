import type { ClientSession } from 'mongoose';
import { CounterModel } from '@/modules/models';

export async function allocateProtocol(
  condominiumId: string,
  series: 'PACKAGE' | 'PICKUP',
  session?: ClientSession
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const key = `${series}:${year}`;
  const doc = await CounterModel.findOneAndUpdate(
    { condominiumId, key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session }
  );

  const prefix = series === 'PACKAGE' ? 'SP' : 'RT';
  const padded = String(doc.seq).padStart(6, '0');
  return `${prefix}-${year}-${padded}`;
}
