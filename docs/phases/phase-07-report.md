# Relatório da Fase 07 — Integração Oficial com WhatsApp

## Objetivo e escopo executado
Adaptador oficial Meta Graph API (`cloud-api.adapter.ts`), simulador para dev/CI (`simulator.adapter.ts`), worker/reconciliador de outbox com lease atômico, backoff e estado `UNKNOWN`, webhook `GET/POST` com verificação HMAC-SHA256 e deduplicação, além de tela administrativa de notificações.

## Testes e Gate G7
- `npm run test:integration`: PASSED (`tests/integration/phase-07.test.ts`).
- `F07-T13` (envio real Meta) e homologação real de template/webhook: `BLOCKED` (chave de API do WhatsApp ausente).

## Gate: BLOQUEADO PARA HOMOLOGAÇÃO REAL (G7 automatizado com simulador OK; Meta real BLOCKED)
