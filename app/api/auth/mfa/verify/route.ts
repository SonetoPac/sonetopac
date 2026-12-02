import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { AppError } from '@/lib/errors';
import { getEnv } from '@/lib/env';
import { decryptSecret, sha256Hex } from '@/lib/security/crypto';
import { verifyTotpCode } from '@/lib/security/totp';
import { SessionModel, UserModel } from '@/modules/models';

const verifySchema = z.object({
  code: z.string().trim().min(6).max(20),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const body = verifySchema.parse(await request.json());

    const user = await UserModel.findById(auth.userId);
    if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new AppError('BAD_REQUEST', 'MFA não configurado para este usuário.');
    }

    const env = getEnv();
    const secret = decryptSecret(user.mfaSecretEncrypted, env.MFA_ENCRYPTION_KEY);
    const totpResult = verifyTotpCode({
      secret,
      code: body.code,
      lastUsedCounter: user.mfaLastUsedCounter,
    });

    if (totpResult.valid && totpResult.counter !== undefined) {
      user.mfaLastUsedCounter = totpResult.counter;
      await user.save();
    } else {
      const codeHash = sha256Hex(body.code.toUpperCase());
      const idx = (user.mfaRecoveryCodeHashes ?? []).indexOf(codeHash);
      if (idx === -1) {
        throw new AppError('UNAUTHORIZED', 'Código MFA inválido.');
      }
      user.mfaRecoveryCodeHashes.splice(idx, 1);
      await user.save();
    }

    await SessionModel.updateOne({ _id: auth.sessionId }, { $set: { mfaVerified: true } });

    return jsonSuccess({ mfaVerified: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
