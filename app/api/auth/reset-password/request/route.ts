import { z } from 'zod';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { generateOpaqueToken, sha256Hex } from '@/lib/security/crypto';
import { UserModel } from '@/modules/models';

const requestSchema = z.object({
  loginIdentifier: z.string().trim().min(2).toLowerCase(),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const body = requestSchema.parse(await request.json());
    await connectDB();

    const user = await UserModel.findOne({ loginIdentifier: body.loginIdentifier, status: 'ACTIVE' });
    if (user) {
      const token = generateOpaqueToken(24);
      user.passwordResetTokenHash = sha256Hex(token);
      user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60_000);
      await user.save();
    }

    // Generic response to prevent user enumeration
    return jsonSuccess(
      { message: 'Se o usuário existir, as instruções de redefinição foram registradas.' },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
