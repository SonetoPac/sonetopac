import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  AuthorizeUploadInput,
  AuthorizeUploadResult,
  StorageAdapter,
} from '@/integrations/storage/port';

const BASE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'sonetopac-storage')
  : path.resolve(process.cwd(), '.local-storage');

export class LocalStorageAdapter implements StorageAdapter {
  private resolvePath(objectKey: string): string {
    const safeKey = objectKey.replace(/[^a-zA-Z0-9/_\-.]/g, '_');
    const full = path.resolve(BASE_DIR, safeKey);
    if (!full.startsWith(BASE_DIR)) {
      throw new Error('Invalid object key path');
    }
    return full;
  }

  async authorizeUpload(input: AuthorizeUploadInput): Promise<AuthorizeUploadResult> {
    const token = Buffer.from(
      JSON.stringify({
        key: input.objectKey,
        exp: Date.now() + input.expiresInSeconds * 1000,
      })
    ).toString('base64url');
    return {
      uploadUrl: `/api/uploads/local/${token}`,
      method: 'PUT',
      headers: { 'Content-Type': input.mimeType },
    };
  }

  async putObjectBuffer(objectKey: string, buffer: Buffer): Promise<void> {
    const filePath = this.resolvePath(objectKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    const filePath = this.resolvePath(objectKey);
    return fs.readFile(filePath);
  }

  async getSignedReadUrl(objectKey: string): Promise<string> {
    return `/api/media/by-key?key=${encodeURIComponent(objectKey)}`;
  }

  async deleteObject(objectKey: string): Promise<void> {
    const filePath = this.resolvePath(objectKey);
    await fs.rm(filePath, { force: true });
  }

  async exists(objectKey: string): Promise<boolean> {
    try {
      await fs.access(this.resolvePath(objectKey));
      return true;
    } catch {
      return false;
    }
  }
}
