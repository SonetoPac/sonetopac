import mongoose from 'mongoose';
import { connectDB } from '@/lib/db/connection';
import type {
  AuthorizeUploadInput,
  AuthorizeUploadResult,
  StorageAdapter,
} from '@/integrations/storage/port';

export class GridFSStorageAdapter implements StorageAdapter {
  private async getBucket(): Promise<mongoose.mongo.GridFSBucket> {
    await connectDB();
    const db = mongoose.connection.db;
    if (!db) throw new Error('MongoDB connection not ready for GridFS');
    return new mongoose.mongo.GridFSBucket(db, { bucketName: 'media_blobs' });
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

  async putObjectBuffer(objectKey: string, buffer: Buffer, mimeType: string): Promise<void> {
    const bucket = await this.getBucket();
    const existing = await bucket.find({ filename: objectKey }).toArray();
    for (const file of existing) {
      await bucket.delete(file._id);
    }

    await new Promise<void>((resolve, reject) => {
      const stream = bucket.openUploadStream(objectKey, {
        metadata: { mimeType },
      });
      stream.on('error', reject);
      stream.on('finish', () => resolve());
      stream.end(buffer);
    });
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    const bucket = await this.getBucket();
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const stream = bucket.openDownloadStreamByName(objectKey);
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve());
    });
    return Buffer.concat(chunks);
  }

  async getSignedReadUrl(objectKey: string): Promise<string> {
    return `/api/media/by-key?key=${encodeURIComponent(objectKey)}`;
  }

  async deleteObject(objectKey: string): Promise<void> {
    const bucket = await this.getBucket();
    const files = await bucket.find({ filename: objectKey }).toArray();
    for (const file of files) {
      await bucket.delete(file._id);
    }
  }

  async exists(objectKey: string): Promise<boolean> {
    const bucket = await this.getBucket();
    const files = await bucket.find({ filename: objectKey }).limit(1).toArray();
    return files.length > 0;
  }
}
