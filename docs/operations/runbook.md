# Runbook Operacional — SonetoPac

## 1. Inicialização Local
1. Copie `.env.example` para `.env` e preencha `MONGODB_URI`, `AUTH_SECRET`, `RECEIPT_INTEGRITY_KEY`, `MFA_ENCRYPTION_KEY`.
2. Execute `npm ci` e `npm run env:check` para validar a conexão MongoDB.
3. Execute `npm run db:migrate` para garantir os índices.
4. Execute `BOOTSTRAP_ADMIN_LOGIN=admin@condo.local BOOTSTRAP_ADMIN_PASSWORD=... npx tsx scripts/seed/bootstrap-admin.ts`.
5. Inicie com `npm run dev`.

## 2. Suites de Verificação
- `npm run check` (`typecheck` + `lint` + `test:unit`)
- `npm run test:integration` (usa `MongoMemoryReplSet` isolado)
- `npm run test:coverage`
- `npm run build`
