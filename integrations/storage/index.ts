import { getEnv } from '@/lib/env';
import type { StorageAdapter } from '@/integrations/storage/port';
import { LocalStorageAdapter } from '@/integrations/storage/local.adapter';
import { GridFSStorageAdapter } from '@/integrations/storage/gridfs.adapter';
import { MemoryStorageAdapter } from '@/integrations/storage/memory.adapter';
import { S3StorageAdapter } from '@/integrations/storage/s3.adapter';

let memoryInstance: MemoryStorageAdapter | null = null;
let localInstance: LocalStorageAdapter | null = null;
let gridfsInstance: GridFSStorageAdapter | null = null;
let s3Instance: S3StorageAdapter | null = null;

export function getStorageAdapter(): StorageAdapter {
  const env = getEnv();
  if (env.STORAGE_PROVIDER === 'memory' || env.NODE_ENV === 'test') {
    if (!memoryInstance) memoryInstance = new MemoryStorageAdapter();
    return memoryInstance;
  }
  if (env.STORAGE_PROVIDER === 's3') {
    if (!s3Instance) s3Instance = new S3StorageAdapter();
    return s3Instance;
  }
  if (env.STORAGE_PROVIDER === 'gridfs' || (Boolean(process.env.VERCEL) && env.STORAGE_PROVIDER === 'local')) {
    if (!gridfsInstance) gridfsInstance = new GridFSStorageAdapter();
    return gridfsInstance;
  }
  if (!localInstance) localInstance = new LocalStorageAdapter();
  return localInstance;
}

export function detectImageMimeFromMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}
