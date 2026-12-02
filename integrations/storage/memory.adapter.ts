import type {
  AuthorizeUploadInput,
  AuthorizeUploadResult,
  StorageAdapter,
} from '@/integrations/storage/port';

export class MemoryStorageAdapter implements StorageAdapter {
  private store = new Map<string, Buffer>();

  async authorizeUpload(input: AuthorizeUploadInput): Promise<AuthorizeUploadResult> {
    return {
      uploadUrl: `/api/uploads/local/${encodeURIComponent(input.objectKey)}`,
      method: 'PUT',
      headers: { 'Content-Type': input.mimeType },
    };
  }

  async putObjectBuffer(objectKey: string, buffer: Buffer): Promise<void> {
    this.store.set(objectKey, Buffer.from(buffer));
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    const buf = this.store.get(objectKey);
    if (!buf) throw new Error(`Object not found: ${objectKey}`);
    return buf;
  }

  async getSignedReadUrl(objectKey: string): Promise<string> {
    return `/api/media/by-key?key=${encodeURIComponent(objectKey)}`;
  }

  async deleteObject(objectKey: string): Promise<void> {
    this.store.delete(objectKey);
  }

  async exists(objectKey: string): Promise<boolean> {
    return this.store.has(objectKey);
  }
}
