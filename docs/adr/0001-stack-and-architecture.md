# ADR 0001 — Stack, Arquitetura Modular e Estratégia de Testes

- **Status:** Aceito
- **Data:** 2026-12-02

## Contexto
O SonetoPac é um sistema de portaria condominial (PWA mobile first + painel administrativo) implantável na Vercel com MongoDB Atlas, storage privado de mídia e integração oficial WhatsApp Cloud API.

## Decisões
1. **Monólito modular full-stack em Next.js 16.5.0 (App Router):**
   - `app/`: rotas, layouts, Server Components e Route Handlers.
   - `modules/`: domínio, schemas Zod, models Mongoose, repositories com escopo `condominiumId`, services transacionais.
   - `integrations/`: portas e adaptadores para Storage (`local` privado / `s3` / `memory`), WhatsApp (`cloud_api` / `simulator`) e Fila (`mongodb_outbox`).
   - `lib/`: `env`, `db`, `errors`, `http`, `logger`, `security`, `idempotency`, `protocol`, `receipt`, `offline`.
2. **Next.js 16 `proxy.ts`:** usado apenas para redirecionamento otimista de UX e headers de segurança; autorização real ocorre sempre nos Route Handlers e Services.
3. **Banco de testes isolado:** `MongoMemoryReplSet` (`mongodb-memory-server`) para validar transações ACID, índices únicos/compostos, concorrência e `explain()` sem risco ao banco real.
4. **Criptografia de senhas:** `crypto.scrypt` nativo do Node.js (N=16384, r=8, p=1, keylen=64) com salt aleatório de 16 bytes e comparação em tempo constante (`timingSafeEqual`), evitando falhas de compilação nativa C++ em Node 26 Windows mantendo alta resistência a força bruta.
