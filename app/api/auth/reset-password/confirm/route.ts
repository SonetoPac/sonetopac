import { z } from 'zod';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { sha256Hex } from '@/lib/security/crypto';
import { hashPassword } from '@/lib/security/password';
import { AppError } from '@/lib/errors';
import { UserModel } from '@/modules/models';
import { revokeAllUserSessions } from '@/modules/auth/session';

const confirmSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const body = confirmSchema.parse(await request.json());
    await connectDB();

    const tokenHash = sha256Hex(body.token);
    const user = await UserModel.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      status: 'ACTIVE',
    });

    if (!user) {
      throw new AppError('BAD_REQUEST', 'Token de redefinição inválido ou expirado.');
    }

    user.passwordHash = await hashPassword(body.newPassword);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.mustChangePassword = false;
    await user.save();

    await revokeAllUserSessions(String(user._id));

    return jsonSuccess({ passwordUpdated: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
