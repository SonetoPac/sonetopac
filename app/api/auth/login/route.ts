import { z } from 'zod';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import {
  assertIpNotBlocked,
  clearIpLoginAttempts,
  recordFailedLoginAttempt,
} from '@/lib/security/rate-limit';
import { verifyPassword } from '@/lib/security/password';
import { AppError } from '@/lib/errors';
import { AuditLogModel, UserModel } from '@/modules/models';
import { createSession, setSessionCookie } from '@/modules/auth/session';

const loginSchema = z.object({
  loginIdentifier: z.string().trim().min(2).max(120).toLowerCase(),
  password: z.string().min(6).max(200),
});

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const ip = extractClientIp(request);
    await connectDB();
    await assertIpNotBlocked(ip);

    const body = loginSchema.parse(await request.json());

    const user = await UserModel.findOne({ loginIdentifier: body.loginIdentifier });
    const valid = user ? await verifyPassword(body.password, user.passwordHash) : false;

    if (!user || !valid || user.status !== 'ACTIVE') {
      const state = await recordFailedLoginAttempt(ip);
      if (state.blocked) {
        throw new AppError(
          'RATE_LIMITED',
          'IP bloqueado temporariamente após exceder 20 tentativas em 10 minutos. Tente novamente após o bloqueio.',
          { retryAfterSeconds: state.retryAfterSeconds }
        );
      }
      throw new AppError('UNAUTHORIZED', 'Credenciais inválidas.');
    }

    await clearIpLoginAttempts(ip);

    const mfaRequired = user.role === 'ADMIN' && Boolean(user.mfaEnabled);
    const { token, expiresAt } = await createSession({
      userId: String(user._id),
      condominiumId: String(user.condominiumId),
      sessionVersion: user.sessionVersion,
      mfaVerified: !mfaRequired,
    });

    await setSessionCookie(token, expiresAt);

    await AuditLogModel.create({
      condominiumId: user.condominiumId,
      actorId: user._id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      resourceType: 'USER',
      resourceId: String(user._id),
      requestId,
    });

    return jsonSuccess(
      {
        user: {
          id: String(user._id),
          name: user.name,
          role: user.role,
          condominiumId: String(user.condominiumId),
          mfaRequired,
          mustChangePassword: Boolean(user.mustChangePassword),
        },
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
