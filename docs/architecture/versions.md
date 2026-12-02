# Versões e Ambiente — SonetoPac

**Data de diagnóstico:** 2026-12-02
**Runtime:** Node.js v26.5.0 • npm 11.17.0 • Windows

## Dependências Principais
- **Next.js:** `16.5.0` (App Router, Turbopack, `proxy.ts`)
- **React / React DOM:** `19.3.1`
- **TypeScript:** `^5` (`strict: true`)
- **Tailwind CSS:** `4.3.3` (`@tailwindcss/turbopack`)
- **Mongoose:** instalado via npm (`package.json`)
- **Zod:** validação de schemas e env
- **TanStack Query:** `@tanstack/react-query` v5
- **React Hook Form:** `react-hook-form` + `@hookform/resolvers`
- **UI & Gráficos:** `lucide-react`, `recharts`, `clsx`, `tailwind-merge`, `class-variance-authority`
- **Mídia, PDF, Excel, QR, Assinatura:** `pdf-lib`, `exceljs`, `signature_pad`, `qrcode`, `idb`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`

## Ferramentas de Teste
- **Unitário / Integração / Componentes:** `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@vitest/coverage-v8`
- **Banco de Testes Isolado:** `mongodb-memory-server` (`MongoMemoryReplSet` com suporte a transações)
- **E2E / Acessibilidade:** `@playwright/test`, `@axe-core/playwright`
