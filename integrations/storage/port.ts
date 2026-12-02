export type MediaPurpose = 'PACKAGE_PHOTO' | 'PICKUP_SIGNATURE';

export interface AuthorizeUploadInput {
  objectKey: string;
  mimeType: string;
  maxBytes: number;
  expiresInSeconds: number;
}

export interface AuthorizeUploadResult {
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
}

export interface StorageAdapter {
  authorizeUpload(input: AuthorizeUploadInput): Promise<AuthorizeUploadResult>;
  getObjectBuffer(objectKey: string): Promise<Buffer>;
  putObjectBuffer(objectKey: string, buffer: Buffer, mimeType: string): Promise<void>;
  getSignedReadUrl(objectKey: string, expiresInSeconds: number): Promise<string>;
  deleteObject(objectKey: string): Promise<void>;
  exists(objectKey: string): Promise<boolean>;
}
