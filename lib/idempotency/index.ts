import crypto from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { IdempotencyKeyModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalize((value as Record<string, unknown>)[k])}`)
    .join(',')}}`;
}

export function computePayloadFingerprint(payload: unknown): string {
  return crypto.createHash('sha256').update(canonicalize(payload)).digest('hex');
}

export async function checkIdempotency<T>(params: {
  condominiumId: string;
  operation: string;
  actorId: string;
  key: string;
  payload: unknown;
}): Promise<{ hit: true; response: T; statusCode: number } | { hit: false; fingerprint: string }> {
  const fingerprint = computePayloadFingerprint(params.payload);
  const existing = await IdempotencyKeyModel.findOne({
    condominiumId: params.condominiumId,
    operation: params.operation,
    actorId: params.actorId,
    key: params.key,
  }).lean();

  if (!existing) {
    return { hit: false, fingerprint };
  }

  if (existing.fingerprint !== fingerprint) {
    throw new AppError(
      'IDEMPOTENCY_CONFLICT',
      'Chave de idempotência já utilizada com payload diferente.'
    );
  }

  return {
    hit: true,
    response: existing.responseBody as T,
    statusCode: existing.statusCode,
  };
}

export async function saveIdempotency(
  params: {
    condominiumId: string;
    operation: string;
    actorId: string;
    key: string;
    fingerprint: string;
    statusCode: number;
    responseBody: unknown;
    ttlHours?: number;
  },
  session?: ClientSession
): Promise<void> {
  const expiresAt = new Date(Date.now() + (params.ttlHours ?? 24) * 3600_000);
  await IdempotencyKeyModel.create(
    [
      {
        condominiumId: params.condominiumId,
        operation: params.operation,
        actorId: params.actorId,
        key: params.key,
        fingerprint: params.fingerprint,
        statusCode: params.statusCode,
        responseBody: params.responseBody,
        expiresAt,
      },
    ],
    { session }
  );
}
