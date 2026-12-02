import 'dotenv/config';
import mongoose from 'mongoose';
import { hashPassword } from '@/lib/security/password';
import {
  ApartmentModel,
  CondominiumModel,
  ResidentModel,
  SettingsModel,
  StorageLocationModel,
  UserModel,
} from '@/modules/models';

async function main() {
  const dbName = process.env.MONGODB_TEST_DATABASE ?? 'sonetopac_test';
  if (dbName.toLowerCase().includes('prod')) {
    console.error('Refusing to run test seed against a production database');
    process.exit(1);
  }
  const uri = process.env.MONGODB_TEST_URI ?? process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_TEST_URI or MONGODB_URI is required');
    process.exit(1);
  }

  await mongoose.connect(uri, { dbName });

  for (const condoName of ['Condomínio Teste A', 'Condomínio Teste B']) {
    const condo = await CondominiumModel.findOneAndUpdate(
      { name: condoName },
      { $setOnInsert: { name: condoName, timezone: 'America/Fortaleza' } },
      { upsert: true, returnDocument: 'after' }
    );
    await SettingsModel.findOneAndUpdate(
      { condominiumId: condo._id },
      { $setOnInsert: { condominiumId: condo._id, condominiumName: condoName } },
      { upsert: true, returnDocument: 'after' }
    );
    const prefix = condoName.endsWith('A') ? 'a' : 'b';
    await UserModel.findOneAndUpdate(
      { loginIdentifier: `admin.${prefix}` },
      {
        $setOnInsert: {
          condominiumId: condo._id,
          name: `Admin ${prefix.toUpperCase()}`,
          loginIdentifier: `admin.${prefix}`,
          passwordHash: await hashPassword('Teste1234!'),
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
    const apt = await ApartmentModel.findOneAndUpdate(
      { condominiumId: condo._id, block: 'A', number: '101' },
      { $setOnInsert: { condominiumId: condo._id, block: 'A', number: '101', status: 'ACTIVE' } },
      { upsert: true, returnDocument: 'after' }
    );
    await ResidentModel.findOneAndUpdate(
      { condominiumId: condo._id, apartmentId: apt._id, nameNormalized: `morador ${prefix}` },
      {
        $setOnInsert: {
          condominiumId: condo._id,
          apartmentId: apt._id,
          name: `Morador ${prefix.toUpperCase()}`,
          nameNormalized: `morador ${prefix}`,
          phoneE164: '+5585999990001',
          whatsappOptIn: { enabled: true, grantedAt: new Date(), origin: 'SEED', termVersion: 'v1' },
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
    await StorageLocationModel.findOneAndUpdate(
      { condominiumId: condo._id, code: 'PRAT-A1' },
      { $setOnInsert: { condominiumId: condo._id, code: 'PRAT-A1', status: 'ACTIVE' } },
      { upsert: true, returnDocument: 'after' }
    );
  }

  console.log('Test seed completed');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
