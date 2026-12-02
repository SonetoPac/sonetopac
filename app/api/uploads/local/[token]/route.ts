import { NextResponse } from 'next/server';
import { requireAuth } from '@/modules/auth/session';
import { getStorageAdapter } from '@/integrations/storage';
import { jsonError } from '@/lib/http/response';
import { AppError } from '@/lib/errors';

export async function PUT(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await requireAuth();
    const { token } = await context.params;
    let objectKey = decodeURIComponent(token);

    try {
      const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as {
        key: string;
        exp: number;
      };
      if (decoded.key && decoded.exp) {
        if (decoded.exp < Date.now()) {
          throw new AppError('BAD_REQUEST', 'Token de upload expirado.');
        }
        objectKey = decoded.key;
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }

    const arrayBuffer = await request.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      throw new AppError('VALIDATION_ERROR', 'Tamanho de arquivo inválido.');
    }

    const storage = getStorageAdapter();
    await storage.putObjectBuffer(
      objectKey,
      buffer,
      request.headers.get('content-type') ?? 'application/octet-stream'
    );

    return new NextResponse(null, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
