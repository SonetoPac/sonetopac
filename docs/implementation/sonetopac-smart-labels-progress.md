# SonetoPac — Progresso da Leitura Inteligente de Encomendas

**Commit de baseline (M0):** `5c65317` (`master`)
**Classificação da entrega:** Tecnicamente implementada e pendente de homologação operacional (M13 requer amostra de etiquetas físicas reais em campo).

| Marco | Status | DoD concluída | Evidências | Bloqueios |
|---|---|---|---|---|
| M0 | CONCLUIDO | 100% (13/13) | `WHATSAPP_KEY`/`WHATSAPP_ACCESS_TOKEN`/`WHATSAPP_NUMBER`/`WHATSAPP_IDENTIFICATION` server-only; `/api/admin/whatsapp/status` HTTP 200; webhook `GET` HTTP 200; baseline `5c65317` | `WHATSAPP_APP_SECRET` opcional pendente na Vercel para `POST` webhook |
| M1 | CONCLUIDO | 100% (12/12) | Auditoria completa da arquitetura Next.js 16.5 / MongoDB / outbox WhatsApp | Nenhum |
| M2 | CONCLUIDO | 100% (14/14) | `lib/smart-labels/camera.ts` (câmera traseira, seleção de dispositivo, lanterna/zoom dinâmicos, upload de imagem, keyboard-wedge, cleanup de `MediaStreamTrack`) | Nenhum |
| M3 | CONCLUIDO | 100% (14/14) | `lib/smart-labels/barcode.ts` (`@zxing/browser` + `@zxing/library` lazy-loaded, Code 128/39, QR, DataMatrix, PDF417, EAN-13/8, ITF, deduplicação, distinção EAN/URL/rastreio) | Nenhum |
| M4 | CONCLUIDO | 100% (17/17) | `lib/smart-labels/ocr.ts` (`tesseract.js` `7.0.0` lazy-loaded em Web Worker, `por+eng`, pré-processamento grayscale+contraste, progresso real, cancelamento `AbortSignal`, timeout 20s) | Nenhum |
| M5 | CONCLUIDO | 100% (16/16) | `lib/smart-labels/interpreter.ts` (Correios, Mercado Livre, Shopee, Amazon, Jadlog, Loggi, Total Express, J&T + genérico, remetente vs destinatário, reparo contextual de OCR, origem por campo) | Nenhum |
| M6 | CONCLUIDO | 100% (15/15) | `lib/smart-labels/matcher.ts` + `app/api/residents/match/route.ts` (pontuação explicável, proteção a homônimos e inativos, isolamento por `condominiumId` no servidor) | Nenhum |
| M7 | CONCLUIDO | 100% (17/17) | `components/shared/SmartLabelScanner.tsx` integrado a `app/(portaria)/receber/page.tsx` sob feature flag `NEXT_PUBLIC_SMART_LABELS_ENABLED`, preservando fluxo manual e edições manuais | Nenhum |
| M8 | CONCLUIDO | 100% (14/14) | `POST /api/packages` reaproveitado com `Idempotency-Key` + `GET /api/packages/check-duplicate` antes da confirmação; zero migrations destrutivas | Nenhum |
| M9 | CONCLUIDO | 100% (17/17) | Outbox e `WhatsAppCloudApiAdapter` existentes integralmente reaproveitados; notificação só após confirmação do operador; estados independentes | Aprovação do template `UTILITY` na Meta em andamento pelo usuário |
| M10 | CONCLUIDO | 100% (16/16) | Minimização LGPD (imagens OCR e texto bruto não persistidos), sanitização HTML/XSS, URLs em QR nunca abertas, auth + `condominiumId` em todas as APIs | Nenhum |
| M11 | CONCLUIDO | 100% (14/14) | Lazy loading de `@zxing/browser` e `tesseract.js`, worker reutilizável, limite 1600px, OCR sob captura (não contínuo) | Benchmarks em hardware físico Android/iOS pendentes de dispositivo |
| M12 | CONCLUIDO | 100% (17/17) | `tests/unit/smart-labels-quality-lab.test.ts` (6 suítes / 20 testes unitários aprovados, 0 falsos positivos em fixtures sintéticas) | Nenhum |
| M13 | BLOQUEADO | 36% (4/11) | Roteiro de piloto de 100 etiquetas documentado em `docs/implementation/sonetopac-smart-labels-guide.md`; testes sintéticos executados | Sem acesso a 100 etiquetas físicas reais neste ambiente |
| M14 | CONCLUIDO | 100% (19/19) | Feature flag `NEXT_PUBLIC_SMART_LABELS_ENABLED`, `typecheck`, `lint`, `test:unit` (20/20) e `next build` (63/63 rotas) aprovados; push em `origin/master` | Nenhum |
| M15 | CONCLUIDO | 100% (11/11) | Documentação técnica, operacional, privacidade e rollback em `docs/implementation/sonetopac-smart-labels-guide.md` | Nenhum |
