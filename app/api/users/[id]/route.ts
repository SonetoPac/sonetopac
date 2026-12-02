import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin, revokeAllUserSessions } from '@/modules/auth/session';
import {
  AuditLogModel,
  PackageModel,
  PickupModel,
  SessionModel,
  UserModel,
} from '@/modules/models';
import { hashPassword } from '@/lib/security/password';
import { assertSameOrigin } from '@/lib/security/csrf';
import { AppError } from '@/lib/errors';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  loginIdentifier: z.string().trim().min(3).max(120).toLowerCase().optional(),
  role: z.enum(['ADMIN', 'CONCIERGE']).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  newPassword: z.string().min(8).max(200).optional(),
  resetMfa: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());

    const user = await UserModel.findOne({ _id: id, condominiumId: auth.condominiumId });
    if (!user) throw new AppError('NOT_FOUND', 'Usuário não encontrado.');

    if (
      (body.status === 'INACTIVE' || body.role === 'CONCIERGE') &&
      user.role === 'ADMIN' &&
      user.status === 'ACTIVE'
    ) {
      const activeAdmins = await UserModel.countDocuments({
        condominiumId: auth.condominiumId,
        role: 'ADMIN',
        status: 'ACTIVE',
      });
      if (activeAdmins <= 1) {
        throw new AppError(
          'CONFLICT',
          'Não é possível rebaixar ou inativar o último administrador ativo.'
        );
      }
    }

    if (body.loginIdentifier !== undefined && body.loginIdentifier !== user.loginIdentifier) {
      const dup = await UserModel.findOne({ loginIdentifier: body.loginIdentifier }).lean();
      if (dup) throw new AppError('CONFLICT', 'Identificador de login já está em uso.');
      user.loginIdentifier = body.loginIdentifier;
    }

    if (body.name !== undefined) user.name = body.name;
    if (body.role !== undefined) user.role = body.role;
    if (body.status !== undefined) user.status = body.status;
    if (body.newPassword !== undefined) {
      user.passwordHash = await hashPassword(body.newPassword);
      user.mustChangePassword = true;
    }
    if (body.resetMfa) {
      user.mfaEnabled = false;
      user.mfaSecretEncrypted = undefined;
      user.mfaRecoveryCodeHashes = [];
      user.mfaLastUsedCounter = undefined;
    }

    await user.save();

    if (body.status === 'INACTIVE' || body.newPassword !== undefined || body.resetMfa) {
      await revokeAllUserSessions(String(user._id));
    }

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'USER_UPDATED',
      resourceType: 'USER',
      resourceId: String(user._id),
      changes: {
        name: body.name,
        loginIdentifier: body.loginIdentifier,
        role: body.role,
        status: body.status,
        passwordReset: Boolean(body.newPassword),
        resetMfa: Boolean(body.resetMfa),
      },
      requestId,
    });

    return jsonSuccess(
      {
        _id: user._id,
        name: user.name,
        loginIdentifier: user.loginIdentifier,
        role: user.role,
        status: user.status,
        mfaEnabled: Boolean(user.mfaEnabled),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await context.params;

    if (id === auth.userId) {
      throw new AppError('CONFLICT', 'Você não pode excluir sua própria conta.');
    }

    const user = await UserModel.findOne({ _id: id, condominiumId: auth.condominiumId });
    if (!user) throw new AppError('NOT_FOUND', 'Usuário não encontrado.');

    if (user.role === 'ADMIN' && user.status === 'ACTIVE') {
      const activeAdmins = await UserModel.countDocuments({
        condominiumId: auth.condominiumId,
        role: 'ADMIN',
        status: 'ACTIVE',
      });
      if (activeAdmins <= 1) {
        throw new AppError('CONFLICT', 'Não é possível excluir o último administrador ativo.');
      }
    }

    const [pkgRefs, pickupRefs, auditRefs] = await Promise.all([
      PackageModel.countDocuments({ receivedBy: user._id }),
      PickupModel.countDocuments({ handedOverBy: user._id }),
      AuditLogModel.countDocuments({ actorId: user._id }),
    ]);

    if (pkgRefs === 0 && pickupRefs === 0 && auditRefs === 0) {
      await SessionModel.deleteMany({ userId: user._id });
      await UserModel.deleteOne({ _id: user._id });
      await AuditLogModel.create({
        condominiumId: auth.condominiumId,
        actorId: auth.userId,
        actorRole: auth.role,
        action: 'USER_DELETED',
        resourceType: 'USER',
        resourceId: String(user._id),
        requestId,
      });
      return jsonSuccess({ mode: 'deleted' }, 200, requestId);
    }

    // Preserve historical integrity: soft-delete & revoke sessions
    user.status = 'INACTIVE';
    await user.save();
    await revokeAllUserSessions(String(user._id));

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'USER_SOFT_DELETED',
      resourceType: 'USER',
      resourceId: String(user._id),
      reason: 'Preservação de histórico operacional',
      requestId,
    });

    return jsonSuccess({ mode: 'deactivated' }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
