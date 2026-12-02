import 'dotenv/config';
import mongoose from 'mongoose';
import { hashPassword } from '@/lib/security/password';
import { CondominiumModel, SettingsModel, UserModel } from '@/modules/models';

async function main() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE ?? 'sonetopac_dev';
  const adminLogin = process.env.BOOTSTRAP_ADMIN_LOGIN;
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const condoName = process.env.BOOTSTRAP_CONDO_NAME ?? 'Condomínio Soneto';

  if (!uri || !adminLogin || !adminPassword) {
    console.error('Set MONGODB_URI, BOOTSTRAP_ADMIN_LOGIN, and BOOTSTRAP_ADMIN_PASSWORD');
    process.exit(1);
  }

  await mongoose.connect(uri, { dbName });

  let condo = await CondominiumModel.findOne({ name: condoName });
  if (!condo) {
    condo = await CondominiumModel.create({ name: condoName, timezone: 'America/Fortaleza' });
    await SettingsModel.create({ condominiumId: condo._id, condominiumName: condoName });
  }

  const existing = await UserModel.findOne({ loginIdentifier: adminLogin.toLowerCase() });
  if (!existing) {
    const passwordHash = await hashPassword(adminPassword);
    await UserModel.create({
      condominiumId: condo._id,
      name: 'Administrador',
      loginIdentifier: adminLogin.toLowerCase(),
      passwordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
    });
    console.log('Admin bootstrapped successfully');
  } else {
    console.log('Admin already exists');
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
