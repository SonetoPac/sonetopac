import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel, UserModel } from '@/modules/models';
import { hashPassword } from '@/lib/security/password';
import { AppError } from '@/lib/errors';

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  loginIdentifier: z.string().trim().min(3).max(120).toLowerCase(),
  password: z.string().min(8).max(200),
  role: z.enum(['ADMIN', 'CONCIERGE']),
});

export async function GET() {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const items = await UserModel.find({ condominiumId: auth.condominiumId })
      .select('-passwordHash -mfaSecretEncrypted -mfaRecoveryCodeHashes -passwordResetTokenHash')
      .sort({ name: 1 })
      .lean();
    return jsonSuccess({ items }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const body = createSchema.parse(await request.json());

    const exists = await UserModel.findOne({ loginIdentifier: body.loginIdentifier }).lean();
    if (exists) {
      throw new AppError('CONFLICT', 'Identificador de login já cadastrado.');
    }

    const passwordHash = await hashPassword(body.password);
    const created = await UserModel.create({
      condominiumId: auth.condominiumId,
      name: body.name,
      loginIdentifier: body.loginIdentifier,
      passwordHash,
      mustChangePassword: true,
      role: body.role,
      status: 'ACTIVE',
      sessionVersion: 1,
    });

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'USER_CREATED',
      resourceType: 'USER',
      resourceId: String(created._id),
      changes: { role: body.role },
      requestId,
    });

    return jsonSuccess(
      {
        _id: created._id,
        name: created.name,
        loginIdentifier: created.loginIdentifier,
        role: created.role,
        status: created.status,
      },
      201,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
