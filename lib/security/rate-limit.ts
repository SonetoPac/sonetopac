import { AppError } from '@/lib/errors';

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
