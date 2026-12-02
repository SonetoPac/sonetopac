import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import { ApartmentModel, CondominiumModel, ResidentModel, StorageLocationModel } from '@/modules/models';

describe('Phase 05 — Administrative Registrations & Opt-in', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
  });

  it('F05-T01/T02/T04: manages multiple residents per unit and opt-in revocation', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo 05' });
    const apt = await ApartmentModel.create({ condominiumId: condo._id, block: 'A', number: '101' });

    const r1 = await ResidentModel.create({
      condominiumId: condo._id,
      apartmentId: apt._id,
      name: 'Maria Silva',
      nameNormalized: 'maria silva',
      phoneE164: '+5585999991111',
      whatsappOptIn: { enabled: true, grantedAt: new Date(), origin: 'ADMIN_UI', termVersion: 'v1' },
    });

    const r2 = await ResidentModel.create({
      condominiumId: condo._id,
      apartmentId: apt._id,
      name: 'João Silva',
      nameNormalized: 'joao silva',
      whatsappOptIn: { enabled: false },
    });

    expect(r1.whatsappOptIn?.enabled).toBe(true);
    expect(r2.whatsappOptIn?.enabled).toBe(false);

    // Revoke opt-in
    r1.whatsappOptIn = { ...r1.whatsappOptIn, enabled: false, revokedAt: new Date() };
    await r1.save();

    const updated = await ResidentModel.findById(r1._id).lean();
    expect(updated?.whatsappOptIn?.enabled).toBe(false);
    expect(updated?.whatsappOptIn?.revokedAt).toBeDefined();
  });

  it('F05-T05: enforces unique storage location codes per condominium', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo Loc' });
    await StorageLocationModel.create({ condominiumId: condo._id, code: 'PRAT-01' });
    await expect(
      StorageLocationModel.create({ condominiumId: condo._id, code: 'PRAT-01' })
    ).rejects.toThrow();
  });
});
