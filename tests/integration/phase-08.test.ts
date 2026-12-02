import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import {
  ApartmentModel,
  CondominiumModel,
  MediaAssetModel,
  PackageModel,
  UserModel,
} from '@/modules/models';
import { receivePackage } from '@/modules/packages/service';
import { confirmPickup } from '@/modules/pickups/service';
import { computeReceiptIntegrity, verifyReceiptIntegrity, generateReceiptPdf } from '@/lib/receipt';
import { sha256Hex } from '@/lib/security/crypto';

describe('Phase 08 — Pickups, Concurrency & Receipt Integrity', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
  });

  async function setupPackages(count: number) {
    const condo = await CondominiumModel.create({ name: 'Condo 08' });
    const user = await UserModel.create({
      condominiumId: condo._id,
      name: 'Porteiro 08',
      loginIdentifier: 'porteiro08',
      passwordHash: 'hash',
      role: 'CONCIERGE',
    });
    const apt = await ApartmentModel.create({ condominiumId: condo._id, block: 'A', number: '101' });

    const auth = {
      userId: String(user._id),
      condominiumId: String(condo._id),
      name: user.name,
      loginIdentifier: user.loginIdentifier,
      role: 'CONCIERGE' as const,
      mfaEnabled: false,
      mfaVerified: true,
      sessionId: 's8',
    };

    const pkgIds: string[] = [];
    for (let i = 0; i < count; i++) {
      const photo = await MediaAssetModel.create({
        condominiumId: condo._id,
        uploadedBy: user._id,
        purpose: 'PACKAGE_PHOTO',
        objectKey: `p08-${i}.jpg`,
        mimeType: 'image/jpeg',
        status: 'VERIFIED',
      });
      const res = await receivePackage(
        auth,
        {
          apartmentId: String(apt._id),
          recipientName: 'Morador 08',
          photoIds: [String(photo._id)],
        },
        `idem-p08-${i}`,
        `req-p08-${i}`
      );
      pkgIds.push((res.data as { id: string }).id);
    }

    const sig = await MediaAssetModel.create({
      condominiumId: condo._id,
      uploadedBy: user._id,
      purpose: 'PICKUP_SIGNATURE',
      objectKey: 'sig08.png',
      mimeType: 'image/png',
      sha256: sha256Hex('fake-png-bytes'),
      status: 'VERIFIED',
    });

    return { auth, pkgIds, sigId: String(sig._id) };
  }

  it('F08-T02: confirms batch pickup atomically', async () => {
    const { auth, pkgIds, sigId } = await setupPackages(2);
    const res = await confirmPickup(
      auth,
      {
        packageIds: pkgIds,
        receiverName: 'Morador 08',
        receiverType: 'RECIPIENT',
        signatureAssetId: sigId,
      },
      'idem-pickup-batch',
      'req-pickup-1'
    );
    expect(res.statusCode).toBe(201);
    const delivered = await PackageModel.countDocuments({ status: 'DELIVERED' });
    expect(delivered).toBe(2);
  });

  it('F08-T06: prevents concurrent double-pickup of the same package', async () => {
    const { auth, pkgIds, sigId } = await setupPackages(1);
    const sig2 = await MediaAssetModel.create({
      condominiumId: auth.condominiumId,
      uploadedBy: auth.userId,
      purpose: 'PICKUP_SIGNATURE',
      objectKey: 'sig08-2.png',
      mimeType: 'image/png',
      sha256: sha256Hex('fake-png-bytes-2'),
      status: 'VERIFIED',
    });

    const results = await Promise.allSettled([
      confirmPickup(
        auth,
        {
          packageIds: pkgIds,
          receiverName: 'Porteiro A',
          receiverType: 'RECIPIENT',
          signatureAssetId: sigId,
        },
        'idem-race-1',
        'req-race-1'
      ),
      confirmPickup(
        auth,
        {
          packageIds: pkgIds,
          receiverName: 'Porteiro B',
          receiverType: 'RECIPIENT',
          signatureAssetId: String(sig2._id),
        },
        'idem-race-2',
        'req-race-2'
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });

  it('F08-T08/T10: verifies receipt HMAC integrity and generates PDF', async () => {
    const data = {
      protocol: 'RT-2026-000001',
      condominiumId: 'condo1',
      apartmentLabel: 'A - 101',
      packageProtocols: ['SP-2026-000001'],
      receiverName: 'João',
      receiverType: 'RECIPIENT',
      handedOverByName: 'Porteiro',
      handedOverAtIso: new Date().toISOString(),
      signatureHash: 'abc',
      confirmationTextVersion: 'v1',
    };
    const integrity = computeReceiptIntegrity(data);
    expect(verifyReceiptIntegrity(data, integrity.receiptHash, integrity.receiptIntegrityTag)).toBe(true);
    expect(
      verifyReceiptIntegrity(
        { ...data, receiverName: 'Adulterado' },
        integrity.receiptHash,
        integrity.receiptIntegrityTag
      )
    ).toBe(false);

    const pdf = await generateReceiptPdf({
      ...data,
      condominiumName: 'Condomínio Soneto',
      confirmationText: 'Declaro que recebi.',
      receiptHash: integrity.receiptHash,
      signaturePngBuffer: Buffer.alloc(0),
    });
    expect(pdf.length).toBeGreaterThan(500);
  });
});
