import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import {
  CondominiumModel,
  ApartmentModel,
  PackageModel,
  UserModel,
  MediaAssetModel,
} from '@/modules/models';
import { withTransaction } from '@/lib/db/transaction';
import { allocateProtocol } from '@/lib/protocol';
import { checkIdempotency, saveIdempotency } from '@/lib/idempotency';
import { AppError } from '@/lib/errors';

describe('Phase 03 — MongoDB Domain, Transactions & Idempotency', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
  });

  it('F03-T01/T03: persists apartment and rejects duplicate block+number in same condominium', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo A' });
    await ApartmentModel.create({ condominiumId: condo._id, block: 'A', number: '101' });

    await expect(
      ApartmentModel.create({ condominiumId: condo._id, block: 'A', number: '101' })
    ).rejects.toThrow();
  });

  it('F03-T02/T06: enforces unique protocol per condominium and isolates tenants', async () => {
    const condoA = await CondominiumModel.create({ name: 'Condo A' });
    const condoB = await CondominiumModel.create({ name: 'Condo B' });
    const userA = await UserModel.create({
      condominiumId: condoA._id,
      name: 'Porteiro A',
      loginIdentifier: 'porteiro.a',
      passwordHash: 'hash',
      role: 'CONCIERGE',
    });
    const aptA = await ApartmentModel.create({ condominiumId: condoA._id, block: 'A', number: '101' });
    const aptB = await ApartmentModel.create({ condominiumId: condoB._id, block: 'A', number: '101' });
    const mediaA = await MediaAssetModel.create({
      condominiumId: condoA._id,
      uploadedBy: userA._id,
      purpose: 'PACKAGE_PHOTO',
      objectKey: 'k1',
      mimeType: 'image/jpeg',
    });

    await PackageModel.create({
      condominiumId: condoA._id,
      protocol: 'SP-2026-000001',
      apartmentId: aptA._id,
      recipientName: 'João',
      apartmentSnapshot: { number: '101', block: 'A' },
      photoIds: [mediaA._id],
      receivedBy: userA._id,
      receivedByNameSnapshot: 'Porteiro A',
    });

    // Same protocol in same condo fails
    await expect(
      PackageModel.create({
        condominiumId: condoA._id,
        protocol: 'SP-2026-000001',
        apartmentId: aptA._id,
        recipientName: 'Maria',
        apartmentSnapshot: { number: '101', block: 'A' },
        photoIds: [mediaA._id],
        receivedBy: userA._id,
        receivedByNameSnapshot: 'Porteiro A',
      })
    ).rejects.toThrow();

    // Same protocol in condoB is isolated and allowed
    const pkgB = await PackageModel.create({
      condominiumId: condoB._id,
      protocol: 'SP-2026-000001',
      apartmentId: aptB._id,
      recipientName: 'Carlos',
      apartmentSnapshot: { number: '101', block: 'A' },
      photoIds: [mediaA._id],
      receivedBy: userA._id,
      receivedByNameSnapshot: 'Porteiro A',
    });
    expect(pkgB.protocol).toBe('SP-2026-000001');
  });

  it('F03-T04: rolls back entire transaction on error', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo Rollback' });

    await expect(
      withTransaction(async (session) => {
        await ApartmentModel.create([{ condominiumId: condo._id, block: 'B', number: '202' }], {
          session,
        });
        throw new Error('Simulated failure');
      })
    ).rejects.toThrow('Simulated failure');

    const count = await ApartmentModel.countDocuments({ condominiumId: condo._id });
    expect(count).toBe(0);
  });

  it('F03-T05: allocates unique sequential protocols atomically', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo Seq' });
    const protocols = await Promise.all([
      allocateProtocol(String(condo._id), 'PACKAGE'),
      allocateProtocol(String(condo._id), 'PACKAGE'),
      allocateProtocol(String(condo._id), 'PACKAGE'),
    ]);
    expect(new Set(protocols).size).toBe(3);
  });

  it('F03-T10: idempotency returns same result for identical payload and 409 for different payload', async () => {
    const condoId = new mongoose.Types.ObjectId().toString();
    const actorId = new mongoose.Types.ObjectId().toString();
    const key = 'idem-key-12345';

    const first = await checkIdempotency({
      condominiumId: condoId,
      operation: 'CREATE_PACKAGE',
      actorId,
      key,
      payload: { apartmentId: 'apt1', recipientName: 'Ana' },
    });
    expect(first.hit).toBe(false);
    if (!first.hit) {
      await saveIdempotency({
        condominiumId: condoId,
        operation: 'CREATE_PACKAGE',
        actorId,
        key,
        fingerprint: first.fingerprint,
        statusCode: 201,
        responseBody: { protocol: 'SP-2026-000001' },
      });
    }

    const replay = await checkIdempotency<{ protocol: string }>({
      condominiumId: condoId,
      operation: 'CREATE_PACKAGE',
      actorId,
      key,
      payload: { recipientName: 'Ana', apartmentId: 'apt1' }, // different key order, same canonical payload
    });
    expect(replay.hit).toBe(true);
    if (replay.hit) {
      expect(replay.response.protocol).toBe('SP-2026-000001');
    }

    await expect(
      checkIdempotency({
        condominiumId: condoId,
        operation: 'CREATE_PACKAGE',
        actorId,
        key,
        payload: { apartmentId: 'apt1', recipientName: 'Outro Nome' },
      })
    ).rejects.toBeInstanceOf(AppError);
  });
});
