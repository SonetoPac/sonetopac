import { unstable_rethrow } from 'next/navigation';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError, isAppError } from '@/lib/errors';
import { createCorrelationId, logEvent } from '@/lib/logger';

export interface ApiSuccess<T> {
  success: true;
  data: T;
  requestId: string;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
}

export interface Paginated<T> {
  items: T[];
  nextCursor?: string;
  total?: number;
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
};

export function jsonSuccess<T>(
  data: T,
  status = 200,
  requestId = createCorrelationId()
): NextResponse<ApiSuccess<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      requestId,
    },
    { status, headers: NO_STORE_HEADERS }
  );
}

export function jsonError(
  err: unknown,
  requestId = createCorrelationId()
): NextResponse<ApiErrorBody> {
  unstable_rethrow(err);

  if (isAppError(err)) {
    const headers: Record<string, string> = { ...NO_STORE_HEADERS };
    if (
      err.code === 'RATE_LIMITED' &&
      err.details &&
      typeof err.details === 'object' &&
      'retryAfterSeconds' in err.details
    ) {
      headers['Retry-After'] = String((err.details as { retryAfterSeconds: number }).retryAfterSeconds);
    }
    return NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
        requestId,
      },
      { status: err.statusCode, headers }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dados inválidos na requisição.',
          details: err.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
        requestId,
      },
      { status: 422, headers: NO_STORE_HEADERS }
    );
  }

  logEvent('error', 'Unhandled API error', {
    requestId,
    errorName: err instanceof Error ? err.name : 'UnknownError',
    errorMessage: err instanceof Error ? err.message : String(err),
  });

  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Erro interno inesperado. Tente novamente.',
      },
      requestId,
    },
    { status: 500, headers: NO_STORE_HEADERS }
  );
}

export function requireIdempotencyKey(request: Request): string {
  const key = request.headers.get('Idempotency-Key')?.trim();
  if (!key || key.length < 8 || key.length > 128) {
    throw new AppError(
      'BAD_REQUEST',
      'Cabeçalho Idempotency-Key obrigatório (8 a 128 caracteres).'
    );
  }
  return key;
}
