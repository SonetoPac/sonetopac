import { z } from 'zod';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifyPassword } from '@/lib/security/password';
import { AppError } from '@/lib/errors';
import { AuditLogModel, UserModel } from '@/modules/models';
import { createSession, setSessionCookie } from '@/modules/auth/session';

const loginSchema = z.object({
  loginIdentifier: z.string().trim().min(2).max(120).toLowerCase(),
  password: z.string().min(6).max(200),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    checkRateLimit(`login:${ip}`, 10, 60_000);

    const body = loginSchema.parse(await request.json());
    await connectDB();

    const user = await UserModel.findOne({ loginIdentifier: body.loginIdentifier });
    const valid = user ? await verifyPassword(body.password, user.passwordHash) : false;

    if (!user || !valid || user.status !== 'ACTIVE') {
      throw new AppError('UNAUTHORIZED', 'Credenciais inválidas.');
    }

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
