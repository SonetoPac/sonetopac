import { Types } from 'mongoose';
import { z } from 'zod';
import { withTransaction } from '@/lib/db/transaction';
import { AppError } from '@/lib/errors';
import type { AuthContext } from '@/modules/auth/session';
import { ApartmentEmployeeModel, ApartmentModel, AuditLogModel, ResidentModel } from '@/modules/models';

export const apartmentEmployeeIdSchema = z.string().regex(/^[a-f0-9]{24}$/i);

const employeeSchema = z.object({
  apartmentId: apartmentEmployeeIdSchema,
  name: z.string().trim().min(2).max(120),
  phoneE164: z.string().trim().regex(/^(?:\+[1-9]\d{7,14})?$/).default(''),
  whatsappOptIn: z.boolean().default(false),
  notificationResidentIds: z.array(apartmentEmployeeIdSchema).default([]),
}).refine(
  (data) => !data.whatsappOptIn || Boolean(data.phoneE164 && data.notificationResidentIds.length),
  { message: 'Informe o telefone e selecione pelo menos um morador para ativar os avisos.' }
);

export async function saveApartmentEmployee(
  auth: AuthContext, raw: unknown, requestId: string, id?: string
) {
  const input = employeeSchema.parse(raw);
  const residentIds = Array.from(new Set(input.notificationResidentIds.map((id) => id.toLowerCase())));
  return withTransaction(async (session) => {
    const apartment = await ApartmentModel.exists({
      _id: input.apartmentId, condominiumId: auth.condominiumId, status: 'ACTIVE',
    }).session(session);
    if (!apartment) throw new AppError('NOT_FOUND', 'Apartamento não encontrado.');
    if (residentIds.length) {
      const count = await ResidentModel.countDocuments({
        _id: { $in: residentIds },
        condominiumId: auth.condominiumId,
        apartmentId: input.apartmentId,
        status: 'ACTIVE',
      }).session(session);
      if (count !== residentIds.length) {
        throw new AppError('VALIDATION_ERROR', 'Selecione somente moradores ativos do mesmo apartamento.');
      }
    }

    const employee = id
      ? await ApartmentEmployeeModel.findOne({
          _id: apartmentEmployeeIdSchema.parse(id), condominiumId: auth.condominiumId, status: 'ACTIVE',
        }).session(session)
      : new ApartmentEmployeeModel({ condominiumId: auth.condominiumId });
    if (!employee) throw new AppError('NOT_FOUND', 'Empregado não encontrado.');

    const phoneUnchanged = employee.phoneE164 === input.phoneE164;
    employee.set({
      apartmentId: new Types.ObjectId(input.apartmentId),
      name: input.name,
      phoneE164: input.phoneE164 || undefined,
      whatsappOptInAt: input.whatsappOptIn
        ? (phoneUnchanged && employee.whatsappOptInAt) || new Date()
        : undefined,
      notificationResidentIds: residentIds,
    });
    await employee.save({ session });
    await AuditLogModel.create([{
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: id ? 'APARTMENT_EMPLOYEE_UPDATED' : 'APARTMENT_EMPLOYEE_CREATED',
      resourceType: 'APARTMENT_EMPLOYEE',
      resourceId: String(employee._id),
      changes: { apartmentId: input.apartmentId, whatsappOptIn: input.whatsappOptIn, residentIds },
      requestId,
    }], { session });
    return employee;
  });
}

export async function removeApartmentEmployee(auth: AuthContext, id: string, requestId: string) {
  await withTransaction(async (session) => {
    const employee = await ApartmentEmployeeModel.findOneAndUpdate(
      { _id: apartmentEmployeeIdSchema.parse(id), condominiumId: auth.condominiumId, status: 'ACTIVE' },
      { $set: { status: 'INACTIVE', notificationResidentIds: [] }, $unset: { whatsappOptInAt: 1 } },
      { session }
    );
    if (!employee) throw new AppError('NOT_FOUND', 'Empregado não encontrado.');
    await AuditLogModel.create([{
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'APARTMENT_EMPLOYEE_REMOVED',
      resourceType: 'APARTMENT_EMPLOYEE',
      resourceId: id,
      requestId,
    }], { session });
  });
}
