import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import { CondominiumModel, UserModel } from '@/modules/models';
import { hashPassword, verifyPassword } from '@/lib/security/password';
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from '@/lib/security/totp';
import { createSession, revokeAllUserSessions, validateSessionToken } from '@/modules/auth/session';
import { checkRateLimit, resetRateLimits } from '@/lib/security/rate-limit';
import { AppError } from '@/lib/errors';

describe('Phase 04 — Auth, Sessions, MFA & Rate Limiting', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    resetRateLimits();
  });

  it('F04-T01/T02: hashes and verifies passwords with scrypt', async () => {
    const hash = await hashPassword('SenhaForte123!');
    expect(await verifyPassword('SenhaForte123!', hash)).toBe(true);
    expect(await verifyPassword('SenhaErrada', hash)).toBe(false);
  });

  it('F04-T03: enforces rate limiting after repeated attempts', () => {
    for (let i = 0; i < 3; i++) {
      checkRateLimit('login:1.2.3.4', 3, 60_000);
    }
    expect(() => checkRateLimit('login:1.2.3.4', 3, 60_000)).toThrow(AppError);
  });

  it('F04-T06/T07/T09: validates session and revokes immediately on deactivation or logout', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo Auth' });
    const user = await UserModel.create({
      condominiumId: condo._id,
      name: 'Porteiro 1',
      loginIdentifier: 'porteiro1',
      passwordHash: await hashPassword('12345678'),
      role: 'CONCIERGE',
      status: 'ACTIVE',
      sessionVersion: 1,
    });

    const { token } = await createSession({
      userId: String(user._id),
      condominiumId: String(condo._id),
      sessionVersion: 1,
      mfaVerified: true,
    });

    const ctx = await validateSessionToken(token);
    expect(ctx.loginIdentifier).toBe('porteiro1');

    // Tampered token fails
    await expect(validateSessionToken(token + 'tampered')).rejects.toThrow(AppError);

    // Revoke all sessions
    await revokeAllUserSessions(String(user._id));
    await expect(validateSessionToken(token)).rejects.toThrow(AppError);
  });

  it('F04-T10: validates TOTP MFA and blocks replay of same counter', () => {
    const secret = generateTotpSecret();
    const nowMs = Date.now();
    const counter = Math.floor(nowMs / 1000 / 30);
    const code = generateTotpCode(secret, counter);

    const first = verifyTotpCode({ secret, code, nowMs });
    expect(first.valid).toBe(true);

    const replay = verifyTotpCode({
      secret,
      code,
      lastUsedCounter: first.counter,
      nowMs,
    });
    expect(replay.valid).toBe(false);
  });
});
