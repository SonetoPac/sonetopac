# Relatório da Fase 08 — Retiradas, Assinaturas e Comprovantes

## Objetivo e escopo executado
Retirada individual e em lote transacional com predicado de estado/versão, `Idempotency-Key`, integridade de comprovante via SHA-256 + HMAC-SHA256, geração de PDF (`pdf-lib`), endpoints de ciclo de vida (`incidents`, `resolve`, `return`, `cancel`) e UI mobile com `signature_pad` e bloqueio offline.

## Testes e Gate G8
- `npm run test:integration`: PASSED (`tests/integration/phase-08.test.ts` — lote, corrida concorrente com 1 vencedor, integridade HMAC e PDF).
- `F08-T10` (assinatura em dispositivo físico Android/iOS): `BLOCKED` (sem dispositivo físico).

## Gate: PARCIALMENTE APROVADO (G8 automatizado OK; F08-T10 físico BLOCKED)
