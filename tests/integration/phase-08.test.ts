import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import {
  ApartmentModel,
  ApartmentEmployeeModel,
  CondominiumModel,
  MediaAssetModel,
  PackageModel,
  PickupModel,
  UserModel,
} from '@/modules/models';
import { receivePackage } from '@/modules/packages/service';
import { confirmPickup } from '@/modules/pickups/service';
import { computeReceiptIntegrity, verifyReceiptIntegrity, generateReceiptPdf } from '@/lib/receipt';
import { sha256Hex } from '@/lib/security/crypto';
import { GET as getPickupHistory } from '@/app/api/pickups/route';
import { requireAuth } from '@/modules/auth/session';
import { removeApartmentEmployee } from '@/modules/apartment-employees/service';
import { createPickupToken, findPublicPickupPackage } from '@/modules/packages/pickup-link';
import { GET as getPublicPhoto } from '@/app/api/public/retirada/[id]/route';

vi.mock('@/modules/auth/session', () => ({ requireAuth: vi.fn() }));
vi.mock('@/lib/db/connection', () => ({ connectDB: vi.fn() }));
vi.mock('@/integrations/storage', () => ({
  getStorageAdapter: () => ({ getObjectBuffer: async () => Buffer.from([1, 2, 3]) }),
}));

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

    return { auth, apt, pkgIds, sigId: String(sig._id) };
  }

  it('F08-T02: confirms batch pickup atomically', async () => {
    const { auth, pkgIds, sigId } = await setupPackages(2);
    const token = createPickupToken(pkgIds[0]);
    const publicPackage = await findPublicPickupPackage(token);
    expect(publicPackage).toMatchObject({ recipientName: 'Morador 08' });
    expect(publicPackage?.photoIds).toHaveLength(1);
    const photoId = String(publicPackage?.photoIds[0]);
    const photoRequest = new Request(`http://localhost/api/public/retirada/${photoId}?token=${token}`);
    const availablePhoto = await getPublicPhoto(photoRequest, { params: Promise.resolve({ id: photoId }) });
    expect(availablePhoto.status).toBe(200);
    expect(availablePhoto.headers.get('content-type')).toBe('image/jpeg');
    expect([...new Uint8Array(await availablePhoto.arrayBuffer())]).toEqual([1, 2, 3]);
    expect((await getPublicPhoto(photoRequest, { params: Promise.resolve({ id: sigId }) })).status).toBe(404);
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
    expect(await findPublicPickupPackage(token)).toBeNull();
    const photoResponse = await getPublicPhoto(photoRequest, { params: Promise.resolve({ id: photoId }) });
    expect(photoResponse.status).toBe(404);
    expect(photoResponse.headers.get('cache-control')).toBe('no-store');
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

  it('confirms a pickup with a registered employee in the same apartment and preserves its receipt', async () => {
    const { auth, apt, pkgIds, sigId } = await setupPackages(1);
    const other = await ApartmentModel.create({ condominiumId: auth.condominiumId, number: '102' });
    const employee = await ApartmentEmployeeModel.create({
      condominiumId: auth.condominiumId, apartmentId: apt._id, name: 'Empregada cadastrada',
    });
    const neighbor = await ApartmentEmployeeModel.create({
      condominiumId: auth.condominiumId, apartmentId: other._id, name: 'Empregado vizinho',
    });
    const input = {
      packageIds: pkgIds, receiverName: 'Nome enviado pelo cliente', receiverType: 'EMPLOYEE',
      signatureAssetId: sigId,
    };
    await expect(confirmPickup(auth, {
      ...input, receiverEmployeeId: String(neighbor._id),
    }, 'pickup-other-employee', 'pickup-other-employee')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const { data } = await confirmPickup(auth, {
      ...input, receiverEmployeeId: String(employee._id),
    }, 'pickup-employee', 'pickup-employee');
    await removeApartmentEmployee({ ...auth, role: 'ADMIN' }, String(employee._id), 'remove-employee');
    expect(await PickupModel.findById((data as { id: string }).id).lean()).toMatchObject({
      receiverName: employee.name, receiverEmployeeId: employee._id, receiverType: 'EMPLOYEE',
    });
    vi.mocked(requireAuth).mockResolvedValue(auth);
    const history = async (filters: Record<string, string>) => {
      const request = new Request(`http://localhost/api/pickups?${new URLSearchParams(filters)}`);
      return (await (await getPickupHistory(request)).json()).data.items;
    };
    expect(await history({ apartment: 'A - 101', recipient: 'morador', receiver: 'cadastrada' }))
      .toMatchObject([{ _id: (data as { id: string }).id }]);
    expect(await history({ apartment: 'B - 101' })).toEqual([]);
    expect(await history({ recipient: employee.name })).toEqual([]);
    expect(await history({ receiver: 'Morador 08' })).toEqual([]);
    expect(await history({ recipient: '.*' })).toEqual([]);
  });

  it('lists the concierge receipts by Fortaleza day, month or year and scopes the condominium', async () => {
    const { auth, pkgIds, sigId } = await setupPackages(1);
    const { data } = await confirmPickup(auth, {
      packageIds: pkgIds, receiverName: 'Morador 08', receiverType: 'RECIPIENT', signatureAssetId: sigId,
    }, 'history', 'history');
    const id = (data as { id: string }).id;
    await PickupModel.updateOne({ _id: id }, { $set: { handedOverAt: new Date('2026-12-01T02:59:59Z') } });
    vi.mocked(requireAuth).mockResolvedValue(auth);
    const request = async (date: string) =>
      (await (await getPickupHistory(new Request(`http://localhost/api/pickups?date=${date}`))).json()).data;

    expect((await request('2026-11-30')).items).toMatchObject([{ _id: id }]);
    expect((await request('2026-11')).items).toMatchObject([{ _id: id }]);
    expect((await request('2026')).items).toMatchObject([{ _id: id }]);
    expect((await request('2026-12-01')).items).toEqual([]);
    vi.mocked(requireAuth).mockResolvedValue({
      ...auth, condominiumId: String((await CondominiumModel.create({ name: 'Other' }))._id),
    });
    expect((await request('2026')).items).toEqual([]);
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
