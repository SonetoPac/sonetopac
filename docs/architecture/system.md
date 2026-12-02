# Arquitetura do Sistema — SonetoPac

Monólito modular full-stack em Next.js 16.5.0 (App Router, Turbopack) + MongoDB Atlas + Mongoose.

## Camadas
- `app/`: rotas PWA Portaria (`(portaria)`), Painel Admin (`admin`), Autenticação (`(auth)`), e Route Handlers (`api/`).
- `modules/`: modelos Mongoose, máquina de estados (`packages/state-machine.ts`), services transacionais (`packages/service.ts`, `pickups/service.ts`), worker de outbox (`notifications/worker.ts`) e sessões (`auth/session.ts`).
- `integrations/`: adaptadores desacoplados para Storage (`s3`, `gridfs`, `local`, `memory`) e WhatsApp (`cloud_api`, `simulator`).
- `lib/`: configuração Zod (`env`), conexão/transações (`db`), segurança (`security`), protocolos (`protocol`), idempotência (`idempotency`), comprovantes PDF/HMAC (`receipt`) e exportação (`csv`).
