import { z } from 'zod';
import { withTransaction } from '@/lib/db/transaction';
import { allocateProtocol } from '@/lib/protocol';
import { checkIdempotency, saveIdempotency } from '@/lib/idempotency';
import { computeReceiptIntegrity } from '@/lib/receipt';
import { AppError } from '@/lib/errors';
import {
  ApartmentEmployeeModel,
  AuditLogModel,
  MediaAssetModel,
  OutboxEventModel,
  PackageEventModel,
  PackageModel,
  PickupModel,
  ResidentModel,
  SettingsModel,
} from '@/modules/models';
import type { AuthContext } from '@/modules/auth/session';

export const CONFIRMATION_TEXT_V1 =
  'Declaro que recebi as encomendas acima listadas em perfeitas condições.';

export const createPickupSchema = z.object({
  packageIds: z.array(z.string().min(1)).min(1).max(30),
  receiverName: z.string().trim().min(2).max(120),
  receiverResidentId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  receiverEmployeeId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  receiverType: z.enum(['RECIPIENT', 'RESIDENT', 'EMPLOYEE', 'AUTHORIZED_THIRD_PARTY']),
  authorizationEvidence: z.string().trim().max(300).optional(),
  signatureAssetId: z.string().min(1),
});

export async function confirmPickup(
  auth: AuthContext,
  rawInput: unknown,
  idempotencyKey: string,
  requestId: string
) {
  const input = createPickupSchema.parse(rawInput);

  if (new Set(input.packageIds).size !== input.packageIds.length) {
    throw new AppError('VALIDATION_ERROR', 'Lista de encomendas contém IDs duplicados.');
  }

  const idem = await checkIdempotency({
    condominiumId: auth.condominiumId,
    operation: 'CREATE_PICKUP',
    actorId: auth.userId,
    key: idempotencyKey,
    payload: input,
  });
  if (idem.hit) {
    return { statusCode: idem.statusCode, data: idem.response };
  }

  const result = await withTransaction(async (session) => {
    const settings = await SettingsModel.findOne({ condominiumId: auth.condominiumId }).session(
      session
    );

    if (input.receiverType === 'AUTHORIZED_THIRD_PARTY') {
      if (settings && !settings.allowThirdPartyPickup) {
        throw new AppError('FORBIDDEN', 'Retirada por terceiros desabilitada pelo condomínio.');
      }
      if (
        (!settings || settings.requireThirdPartyEvidence) &&
        !input.authorizationEvidence?.trim()
      ) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Evidência/justificativa de autorização de terceiro é obrigatória.'
        );
      }
    }

    const signatureAsset = await MediaAssetModel.findOne({
      _id: input.signatureAssetId,
      condominiumId: auth.condominiumId,
      uploadedBy: auth.userId,
      purpose: 'PICKUP_SIGNATURE',
      status: 'VERIFIED',
    }).session(session);

    if (!signatureAsset || !signatureAsset.sha256) {
      throw new AppError('VALIDATION_ERROR', 'Assinatura não verificada ou inválida.');
    }

    const packages = await PackageModel.find({
      _id: { $in: input.packageIds },
      condominiumId: auth.condominiumId,
    }).session(session);

    if (packages.length !== input.packageIds.length) {
      throw new AppError('NOT_FOUND', 'Uma ou mais encomendas não foram encontradas.');
    }

    const firstAptId = String(packages[0].apartmentId);
    for (const pkg of packages) {
      if (String(pkg.apartmentId) !== firstAptId) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Todas as encomendas da retirada em lote devem pertencer ao mesmo apartamento.'
        );
      }
      if (pkg.status !== 'AWAITING_PICKUP') {
        throw new AppError(
          'CONFLICT',
          `Encomenda ${pkg.protocol} não está disponível para retirada (status: ${pkg.status}).`
        );
      }
    }

    const receiverScope = {
      condominiumId: auth.condominiumId,
      apartmentId: firstAptId,
      status: 'ACTIVE',
    };
    let receiverName = input.receiverName;
    let receiverResidentId: string | undefined;
    let receiverEmployeeId: string | undefined;
    if (input.receiverType === 'RECIPIENT') {
      const first = packages[0];
      const normalized = first.recipientName.trim().toLocaleLowerCase('pt-BR');
      const recipientIds = new Set(packages.flatMap((pkg) => pkg.residentId ? [String(pkg.residentId)] : []));
      if (recipientIds.size > 1 || packages.some(
        (pkg) => pkg.recipientName.trim().toLocaleLowerCase('pt-BR') !== normalized
      )) {
        throw new AppError('VALIDATION_ERROR', 'Selecione um recebedor para as encomendas de destinatários diferentes.');
      }
      receiverName = first.recipientName;
      receiverResidentId = recipientIds.values().next().value;
    } else if (input.receiverType === 'RESIDENT') {
      const resident = input.receiverResidentId && await ResidentModel.findOne({
        ...receiverScope, _id: input.receiverResidentId,
      }).select('name').session(session);
      if (!resident) throw new AppError('VALIDATION_ERROR', 'Selecione um morador ativo da unidade.');
      receiverName = resident.name;
      receiverResidentId = String(resident._id);
    } else if (input.receiverType === 'EMPLOYEE') {
      const employee = input.receiverEmployeeId && await ApartmentEmployeeModel.findOne({
        ...receiverScope, _id: input.receiverEmployeeId,
      }).select('name').session(session);
      if (!employee) throw new AppError('VALIDATION_ERROR', 'Selecione um empregado ativo da unidade.');
      receiverName = employee.name;
      receiverEmployeeId = String(employee._id);
    }

    const protocol = await allocateProtocol(auth.condominiumId, 'PICKUP', session);
    const now = new Date();
    const aptSnap = packages[0].apartmentSnapshot;
    const apartmentLabel = aptSnap.block ? `${aptSnap.block} - ${aptSnap.number}` : aptSnap.number;
    const packageProtocols = packages.map((p) => p.protocol).sort();

    const integrity = computeReceiptIntegrity({
      protocol,
      condominiumId: auth.condominiumId,
      apartmentLabel,
      packageProtocols,
      receiverName,
      receiverType: input.receiverType,
      handedOverByName: auth.name,
      handedOverAtIso: now.toISOString(),
      signatureHash: signatureAsset.sha256,
      confirmationTextVersion: 'v1',
    });

    const [pickup] = await PickupModel.create(
      [
        {
          condominiumId: auth.condominiumId,
          protocol,
          packageIds: packages.map((p) => p._id),
          packageProtocolsSnapshot: packageProtocols,
          apartmentId: packages[0].apartmentId,
          apartmentSnapshot: aptSnap,
          receiverName,
          receiverResidentId,
          receiverEmployeeId,
          receiverType: input.receiverType,
          authorizationEvidence: input.authorizationEvidence,
          signatureAssetId: signatureAsset._id,
          signatureHash: signatureAsset.sha256,
          ...integrity,
          confirmationText: CONFIRMATION_TEXT_V1,
          confirmationTextVersion: 'v1',
          handedOverBy: auth.userId,
          handedOverByNameSnapshot: auth.name,
          handedOverAt: now,
        },
      ],
      { session, ordered: true }
    );

    // Conditional update per package with state & version predicate
    for (const pkg of packages) {
      const upd = await PackageModel.updateOne(
        {
          _id: pkg._id,
          condominiumId: auth.condominiumId,
          status: 'AWAITING_PICKUP',
          version: pkg.version,
        },
        {
          $set: {
            status: 'DELIVERED',
            pickupId: pickup._id,
            deliveredAt: now,
          },
          $inc: { version: 1 },
        },
        { session }
      );
      if (upd.modifiedCount !== 1) {
        throw new AppError(
          'CONFLICT',
          `Conflito de concorrência ao entregar encomenda ${pkg.protocol}.`
        );
      }
    }

    await MediaAssetModel.updateOne(
      { _id: signatureAsset._id },
      {
        $set: {
          status: 'LINKED',
          linkedResourceType: 'PICKUP',
          linkedResourceId: pickup._id,
        },
        $unset: { expiresAt: 1 },
      },
      { session }
    );

    await PackageEventModel.create(
      packages.map((pkg) => ({
        condominiumId: auth.condominiumId,
        packageId: pkg._id,
        eventType: 'PACKAGE_DELIVERED',
        performedBy: auth.userId,
        source: 'USER',
        previousState: { status: 'AWAITING_PICKUP' },
        newState: { status: 'DELIVERED', pickupProtocol: protocol },
        correlationId: requestId,
      })),
      { session, ordered: true }
    );

    await AuditLogModel.create(
      [
        {
          condominiumId: auth.condominiumId,
          actorId: auth.userId,
          actorRole: auth.role,
          action: 'PICKUP_CONFIRMED',
          resourceType: 'PICKUP',
          resourceId: String(pickup._id),
          changes: { protocol, packageCount: packages.length },
          requestId,
        },
      ],
      { session, ordered: true }
    );

    // Cancel pending reminder outbox tasks for delivered packages
    await OutboxEventModel.updateMany(
      {
        condominiumId: auth.condominiumId,
        eventType: 'SEND_PICKUP_REMINDER',
        referenceId: { $in: packages.map((p) => p._id) },
        status: 'PENDING',
      },
      { $set: { status: 'CANCELLED', lastError: 'Package delivered' } },
      { session }
    );

    const responseBody = {
      id: String(pickup._id),
      protocol: pickup.protocol,
      packageProtocols,
      handedOverAt: pickup.handedOverAt,
    };

    await saveIdempotency(
      {
        condominiumId: auth.condominiumId,
        operation: 'CREATE_PICKUP',
        actorId: auth.userId,
        key: idempotencyKey,
        fingerprint: idem.fingerprint,
        statusCode: 201,
        responseBody,
      },
      session
    );

    return responseBody;
  });

  return { statusCode: 201, data: result };
}
