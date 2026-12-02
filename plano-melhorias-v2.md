# SonetoPac — Plano Completo de Melhorias v2.0

**Objetivo:** Elevar o SonetoPac da base v1.0 para um produto resiliente, rápido, observável e pronto para operação contínua em portaria real, corrigindo imediatamente o falso alerta de *"Sem conexão"* e estruturando 6 pilares estratégicos de evolução.

---

## 1. Diagnóstico Técnico Atual & Correção Prioritária (Falso Banner "Sem conexão")

### 1.1 Causa Raiz Identificada
1. **Confiabilidade limitada de `navigator.onLine`:** Em `providers/OfflineProvider.tsx` e `app/(portaria)/retirar/page.tsx`, o estado inicial e os eventos dependem exclusivamente de `navigator.onLine`, que em navegadores desktop/mobile, WebViews, VPNs e ambientes corporativos frequentemente retorna `false` (falso negativo) ou dispara transições inconsistentes.
2. **Duplicação de banner:** `OfflineProvider` já renderiza `<OfflineBanner />` globalmente no `app/layout.tsx`, enquanto `app/(portaria)/retirar/page.tsx` também instancia seu próprio `<OfflineBanner />` local.
3. **Ausência de sonda ativa (Active Health Probe):** Não há verificação real contra `/api/health` antes de exibir o alerta ao usuário.

### 1.2 Arquitetura Alvo
- **Único `ConnectivityContext`** em `providers/OfflineProvider.tsx` com 3 estados:
  - `ONLINE`: `navigator.onLine === true` e última sonda `/api/health` bem-sucedida.
  - `DEGRADED`: `navigator.onLine === true`, mas `/api/health` falhou/expirou (4s timeout) — exibe aviso discreto de instabilidade sem bloquear a UI.
  - `OFFLINE`: confirmado por `offline` event + falha na sonda `/api/health` (`cache: 'no-store'`, `AbortSignal.timeout(4000)`).
- **Inicialização segura SSR/Hidratação:** iniciar estado como `'ONLINE'` no SSR e validar de forma assíncrona no `useEffect` via `probeHealth()` antes de exibir qualquer banner.
- **Remoção do banner duplicado** em `app/(portaria)/retirar/page.tsx`, consumindo `useConnectivity()` do `OfflineProvider`.

---

## 2. Os 6 Pilares Estratégicos de Melhoria (v2.0)

### Pilar 1 — Conectividade Real, PWA & Resiliência Offline
- **Rascunhos com foto real em IndexedDB (`lib/offline/drafts.ts`):** armazenar `Blob` comprimido da foto junto ao rascunho (escopo `userId` + `condominiumId`, TTL 24h, `idempotencyKey` estável).
- **Sincronização automática + manual:** ao retornar ao estado `ONLINE`, sincronizar rascunhos pendentes em `/receber` e `/rascunhos` executando `authorize -> PUT -> complete -> POST /api/packages` com a mesma `Idempotency-Key`.
- **Atualização segura do Service Worker (`public/sw.js`):** detectar nova versão e exibir banner de atualização apenas quando não houver formulário ou assinatura em andamento.
- **UX de Instalação PWA:** capturar `beforeinstallprompt` no Android e exibir guia passo a passo para Safari no iOS.

### Pilar 2 — Estabilidade Vercel Hobby/Pro, MongoDB & DX
- **Health Check Profundo (`/api/health/deep`):** protegido por `ADMIN`/`CRON_SECRET`, validando `ping` no MongoDB e disponibilidade do Storage.
- **Compatibilidade com Vercel Hobby (Crons Diários):** como o plano Hobby limita crons a 1x/dia, adicionar botão administrativo *"Processar fila agora"* em `/admin/notificacoes` (`POST /api/internal/outbox/process` via proxy autenticado para Admin) e suporte opcional a webhook/cron externo.
- **Eliminação de ruído no `next build`:** remover logs de erro espúrios durante prerender de rotas dinâmicas (`cookies()`/`headers()`).
- **Higiene de código:** renomear `vitest.config.ts` → `vitest.config.mts` (eliminar warning CJS/ESM) e zerar warnings do ESLint.

### Pilar 3 — Segurança Avançada, Anti-Abuso & LGPD
- **Wrapper `withApiHandler`:** centralizar `requestId`, `assertSameOrigin` (CSRF), tratamento de erros e `Cache-Control: private, no-store`.
- **Rate Limiting Persistente Expandido:** estender `ip_rate_limits` para `/api/auth/reset-password/request`, `/api/auth/mfa/verify` e `/api/uploads/authorize`, além de painel admin para visualizar e desbloquear IPs.
- **Gestão de Sessões:** registrar IP sanitizado e User-Agent nas sessões em `/admin/funcionarios` e `/perfil`.
- **MFA Obrigatório para `ADMIN`:** fluxo guiado de ativação no primeiro acesso antes de liberar rotas `/admin/*`.
- **LGPD & Mídia:**
  - Compressão client-side (máx. 1600px, JPEG 0.8) antes do upload e remoção de metadados EXIF no servidor.
  - Endpoints administrativos de exportação e anonimização de titular (morador) preservando integridade de comprovantes.
  - Limpeza automática de mídias antigas conforme política de retenção configurável em `/admin/configuracoes`.

### Pilar 4 — Experiência Operacional da Portaria (< 20s por recebimento)
- **Combobox buscável de apartamento** em `/receber` (digitar bloco/número com filtro instantâneo).
- **Leitura de código de barras integrada:** conectar `BarcodeScanner` (com `BarcodeDetector` nativo + fallback manual) ao campo `trackingCode` em `/receber`, com autodetecção de transportadora.
- **Campos operacionais completos:** adicionar `packageType` (Caixa, Envelope, Mercado, Outro) e `packageCondition` (Íntegra, Amassada, Violada, Molhada) em `/receber`.
- **Etiqueta QR Code imprimível:** botão *"Imprimir etiqueta"* em `/pacotes/[id]` com QR Code opaco (`sonetopac:pkg:<qrToken>`).
- **Busca unificada e paginação por cursor:** em `/pendencias` e `/admin/encomendas`.
- **Modo Assinatura em Tela Cheia:** travar navegação acidental durante a coleta da assinatura em `/retirar`.

### Pilar 5 — Inteligência Administrativa & Relatórios
- **Dashboard Admin (`/admin`):**
  - Tempo médio de retirada (horas).
  - Ranking de encomendas por apartamento e movimentação por porteiro.
  - Gráfico de horários de pico de recebimento.
  - Tabela de pendências antigas (`> 3 dias` e `> 7 dias`) com ação rápida de lembrete.
- **Filtros combinados em `/admin/encomendas`:** período (`from`/`to`), status, apartamento, porteiro, transportadora, local físico e status da notificação.
- **Relatórios segmentados (`/admin/relatorios`):** tipos `packages`, `pending`, `incidents`, `notifications` com filtro de data e sanitização CSV/XLSX.
- **Importação direta de arquivo `.csv`/`.xlsx`** em `/admin/moradores` com download de modelo padrão.

### Pilar 6 — Arquitetura, Observabilidade, Testes & Pós-v2
- **Tipagem e Repositories:** interfaces TypeScript dedicadas para os 19 models Mongoose e camada `modules/*/repository.ts` isolando queries com `condominiumId` obrigatório.
- **Observabilidade:** integração opcional com Sentry (`MONITORING_DSN`) e métricas de latência por rota.
- **Cobertura e E2E:**
  - Suite Playwright (`tests/e2e/`) cobrindo login, recebimento, retirada, RBAC e acessibilidade (`@axe-core/playwright`, meta WCAG 2.2 AA).
  - Limiares de cobertura configurados em `vitest.config.mts`.
  - Scripts `scripts/validation/load-test.k6.js` e `scripts/validation/backup-restore.ts`.
- **Documentação:** `docs/api/openapi.yaml`, `docs/architecture/system.md` e `docs/operations/user-guide.md`.
- **Roadmap Pós-v2:** inventário físico da portaria, comprovante via WhatsApp, código PIN de retirada, OCR de etiquetas e portal do morador.

---

## 3. Roadmap de Execução em 6 Marcos

| Marco | Foco | Arquivos / Áreas Principais | Gate de Verificação |
|---|---|---|---|
| **M1** | Correção do falso banner offline + PWA install/update | `OfflineProvider.tsx`, `retirar/page.tsx`, `sw.js`, `drafts.ts` | `typecheck`, `lint`, `test:unit`, `build` |
| **M2** | Estabilidade Vercel Hobby, DX & Segurança (`withApiHandler`, rate limit, MFA) | `lib/http/`, `lib/security/`, `vitest.config.mts`, `/api/health/deep` | `typecheck`, `lint`, `test:integration` |
| **M3** | UX Portaria (< 20s): combobox, scanner, tipo/avaria, compressão/EXIF, etiqueta QR | `receber/page.tsx`, `pacotes/[id]/page.tsx`, `retirar/page.tsx` | `test:unit`, `test:integration`, `build` |
| **M4** | Inteligência Admin: métricas, filtros combinados, relatórios, upload `.xlsx` | `/api/admin/*`, `app/admin/*` | `test:unit`, `test:integration`, `build` |
| **M5** | Repositories tipados, LGPD, E2E Playwright + `axe-core`, k6 & backup/restore | `modules/*/repository.ts`, `tests/e2e/*`, `scripts/validation/*` | `test:e2e`, `test:coverage`, `build` |
| **M6** | Documentação final (`openapi.yaml`, `system.md`, `user-guide.md`) & homologação | `docs/*` | Todos os gates verdes |

---

## 4. Checklist de Priorização

- [ ] **Crítico (Imediato):** Corrigir falso banner *"Sem conexão"* com sonda ativa `/api/health` e remover duplicação em `/retirar`.
- [ ] **Alto:** Sincronização real de rascunhos offline com foto, compressão/EXIF, `withApiHandler` + CSRF, combobox + `BarcodeScanner` + tipo/avaria em `/receber`, métricas e filtros no `/admin`.
- [ ] **Médio:** Painel de desbloqueio de IP, upload direto `.xlsx` em moradores, etiqueta QR imprimível, Playwright E2E + `axe-core`, OpenAPI e manual do usuário.
- [ ] **Futuro (Pós-v2):** Inventário físico, comprovante via WhatsApp, PIN de retirada, OCR de etiquetas e portal do morador.
