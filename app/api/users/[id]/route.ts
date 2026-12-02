import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel, UserModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['ADMIN', 'CONCIERGE']).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());

    const user = await UserModel.findOne({ _id: id, condominiumId: auth.condominiumId });
    if (!user) throw new AppError('NOT_FOUND', 'Funcionário não encontrado.');

    if (body.name !== undefined) user.name = body.name;
    if (body.role !== undefined) user.role = body.role;
    await user.save();

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'USER_UPDATED',
      resourceType: 'USER',
      resourceId: String(user._id),
      changes: body,
      requestId,
    });

    return jsonSuccess(
      { _id: user._id, name: user.name, role: user.role, status: user.status },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
