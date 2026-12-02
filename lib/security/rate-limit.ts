import { AppError } from '@/lib/errors';
import { IpRateLimitModel } from '@/modules/models';

export const LOGIN_MAX_ATTEMPTS = 20;
export const LOGIN_WINDOW_MS = 10 * 60_000;
export const LOGIN_BLOCK_MS = 10 * 60_000;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function checkRateLimit(
  key: string,
  limit = 10,
  windowMs = 60_000
): void {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (current.count >= limit) {
    throw new AppError(
      'RATE_LIMITED',
      'Muitas tentativas em sequência. Aguarde alguns instantes.'
    );
  }
  current.count += 1;
}

export function resetRateLimits(): void {
  buckets.clear();
}

export async function assertIpNotBlocked(ip: string, now = new Date()): Promise<void> {
  const key = `login_ip:${ip}`;
  const record = await IpRateLimitModel.findOne({ key }).lean();
  if (!record?.blockedUntil) return;

  const blockedUntil = new Date(record.blockedUntil);
  if (blockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((blockedUntil.getTime() - now.getTime()) / 1000));
    throw new AppError(
      'RATE_LIMITED',
      'IP bloqueado temporariamente após exceder 20 tentativas em 10 minutos. Tente novamente após o bloqueio.',
      { retryAfterSeconds }
    );
  }

  // Block expired: automatically restore access
  await IpRateLimitModel.deleteOne({ key });
}

export async function recordFailedLoginAttempt(
  ip: string,
  now = new Date()
): Promise<{ attempts: number; blocked: boolean; retryAfterSeconds?: number }> {
  const key = `login_ip:${ip}`;
  const existing = await IpRateLimitModel.findOne({ key });

  if (!existing || now.getTime() - new Date(existing.windowStartedAt).getTime() > LOGIN_WINDOW_MS) {
    const expiresAt = new Date(now.getTime() + LOGIN_WINDOW_MS);
    await IpRateLimitModel.findOneAndUpdate(
      { key },
      {
        $set: {
          attempts: 1,
          windowStartedAt: now,
          expiresAt,
        },
        $unset: { blockedUntil: 1 },
      },
      { upsert: true, returnDocument: 'after' }
    );
    return { attempts: 1, blocked: false };
  }

  const nextAttempts = (existing.attempts ?? 0) + 1;
  if (nextAttempts > LOGIN_MAX_ATTEMPTS) {
    const blockedUntil = new Date(now.getTime() + LOGIN_BLOCK_MS);
    existing.attempts = nextAttempts;
    existing.blockedUntil = blockedUntil;
    existing.expiresAt = blockedUntil;
    await existing.save();
    return {
      attempts: nextAttempts,
      blocked: true,
      retryAfterSeconds: Math.ceil(LOGIN_BLOCK_MS / 1000),
    };
  }

  existing.attempts = nextAttempts;
  await existing.save();
  return { attempts: nextAttempts, blocked: false };
}

export async function clearIpLoginAttempts(ip: string): Promise<void> {
  await IpRateLimitModel.deleteOne({ key: `login_ip:${ip}` });
}
