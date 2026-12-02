import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import { AppError } from '@/lib/errors';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { redactSensitive } from '@/lib/logger';
import { getEnv, resetEnvCache } from '@/lib/env';

describe('Phase 01 — Foundation', () => {
  beforeEach(() => {
    resetEnvCache();
  });

  it('F01-T01: validates Zod schemas and rejects invalid input', () => {
    const schema = z.object({ number: z.string().min(1) });
    expect(schema.safeParse({ number: '101' }).success).toBe(true);
    expect(schema.safeParse({ number: '' }).success).toBe(false);
  });

  it('F01-T02: formats AppError with standard contract and status', async () => {
    const res = jsonError(new AppError('FORBIDDEN', 'Acesso negado'), 'req-123');
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Acesso negado' },
      requestId: 'req-123',
    });
  });

  it('F01-T03: hides stack traces and secrets on unexpected errors', async () => {
    const res = jsonError(new Error('mongodb+srv://user:pass@cluster/db failed'), 'req-500');
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('pass@cluster');
    expect(JSON.stringify(body)).not.toContain('stack');
  });

  it('F01-T03b: redacts sensitive keys and URIs in logs', () => {
    const redacted = redactSensitive({
      password: 'secret-password',
      uri: 'mongodb+srv://admin:supersecret@cluster.mongodb.net/db',
      safe: 'ok',
    }) as Record<string, unknown>;
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.uri).toBe('mongodb+srv://***:***@cluster.mongodb.net/db');
    expect(redacted.safe).toBe('ok');
  });

  it('F00-T06: validates env profiles without exposing secrets', () => {
    const env = getEnv();
    expect(env.APP_TIMEZONE).toBe('America/Fortaleza');
  });

  it('F01-T04: jsonSuccess sets private no-store cache headers', async () => {
    const res = jsonSuccess({ ok: true }, 200, 'req-1');
    expect(res.headers.get('cache-control')).toContain('no-store');
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toEqual({ ok: true });
  });
});
