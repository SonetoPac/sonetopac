# SonetoPac — Plano Completo de Pendências, Administração de Usuários e Melhorias

**Base:** consolidação das pendências de [plano.md](file:///d:/Projetos/sonetopac/plano.md) (piloto), [SonetoPac_Escopo_Completo.docx](file:///d:/Projetos/sonetopac/SonetoPac_Escopo_Completo.docx), requisitos de administração de usuários, bloqueio por IP e melhorias gerais de engenharia.

---

## 1. Implementado Nesta Entrega (Segurança de Login)
- **Bloqueio automático por IP (`> 20` tentativas em 10 minutos):**
  - Coleção persistente `ip_rate_limits` em [modules/models/index.ts](file:///d:/Projetos/sonetopac/modules/models/index.ts) com índice único em `key` e TTL automático.
  - Lógica em [lib/security/rate-limit.ts](file:///d:/Projetos/sonetopac/lib/security/rate-limit.ts) (`assertIpNotBlocked`, `recordFailedLoginAttempt`, `clearIpLoginAttempts`) integrada ao endpoint [app/api/auth/login/route.ts](file:///d:/Projetos/sonetopac/app/api/auth/login/route.ts).
  - Após mais de 20 tentativas falhas do mesmo IP dentro de 10 minutos, o IP é bloqueado por 10 minutos (HTTP `429` com cabeçalho `Retry-After` em [lib/http/response.ts](file:///d:/Projetos/sonetopac/lib/http/response.ts)) e restaurado automaticamente ao término da janela.

---

## 2. Administração Completa de Usuários e Provisionamento do `admin`

### 2.1 Funcionalidades Administrativas (`/admin/funcionarios` e `/api/users`)
- **Listagem e busca:** filtrar por nome, `loginIdentifier`, perfil (`ADMIN` | `CONCIERGE`) e status (`ACTIVE` | `INACTIVE`).
- **Cadastro:** criar usuário com validação de unicidade de `loginIdentifier`, senha inicial forte (hash `scrypt`) e flag `mustChangePassword: true`.
- **Edição (`PATCH /api/users/[id]`):** editar nome, `loginIdentifier` (verificando unicidade), perfil (`ADMIN` | `CONCIERGE`), status (`ACTIVE` | `INACTIVE`), redefinição administrativa de senha (revogando sessões) e reset de MFA.
- **Exclusão (`DELETE /api/users/[id]`):**
  - Bloquear exclusão/desativação do último `ADMIN` ativo e do próprio usuário logado.
  - Se o usuário **não** possuir vínculos históricos em `packages`, `pickups` ou `audit_logs`: permitir exclusão física com registro em `audit_logs`.
  - Se possuir vínculos históricos: executar exclusão lógica/anonimização controlada (`status: INACTIVE`, revogação de todas as sessões, preservação de snapshots históricos).
- **Gestão de sessões:** listar sessões ativas por usuário e permitir revogação individual ou total.

### 2.2 Provisionamento do Usuário `admin`
- Nunca gravar senha em claro no código-fonte ou no repositório Git.
- Provisionar o usuário `admin` via script controlado [scripts/seed/bootstrap-admin.ts](file:///d:/Projetos/sonetopac/scripts/seed/bootstrap-admin.ts) passando as variáveis de ambiente no momento da execução:
  ```powershell
  $env:BOOTSTRAP_ADMIN_LOGIN="admin"
  $env:BOOTSTRAP_ADMIN_PASSWORD="<senha-definida-pelo-responsavel>"
  npx tsx scripts/seed/bootstrap-admin.ts
  ```
- Configurar MFA TOTP obrigatório após o primeiro acesso em `/perfil` ou `/api/auth/mfa/setup`.

---

## 3. Pendências do `plano.md` (Piloto) e `SonetoPac_Escopo_Completo.docx`

| Área | Pendência / Lacuna | Referência |
|---|---|---|
| **WhatsApp Cloud API (G7)** | Configurar `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, aprovar template `sonetopac_encomenda_recebida` (`pt_BR`, Utility, cabeçalho `IMAGE`), homologar webhook HTTPS e executar `F07-T13` | `plano.md` F00-06, F07-01..10; Escopo §6 |
| **Cadastros Admin (F05)** | UI de importação em massa CSV/XLSX em `/admin/moradores` (prévia com tabela de erros + commit); botões de edição, inativação e toggle de opt-in nas telas `/admin/apartamentos`, `/admin/moradores`, `/admin/locais`; paginação por cursor | `plano.md` F05-01..08; Escopo §10–11 |
| **Recebimento & Mídia (F06)** | Compressão client-side antes do upload; remoção de EXIF no servidor; cron de limpeza de `media_assets` órfãos; bucket S3/R2 privado (`STORAGE_PROVIDER=s3`); integrar `BarcodeScanner`, `packageType` e `packageCondition` em `/receber`; edição de metadados e relocalização em `/pacotes/[id]`; teste físico de câmera (`F06-T10`) | `plano.md` F06-02..10; Escopo §5.2–5.4, §15 |
| **Retirada & Ciclo de Vida (F08)** | Busca/filtro rápido em `/retirar`; checkbox explícito de aceite do termo e preservação de traço no resize do `SignaturePad`; UI para abrir/resolver ocorrência (`INCIDENT`), devolver (`RETURNED`) e cancelar (`CANCELLED`) com motivo obrigatório; teste físico de assinatura (`F08-T10`) | `plano.md` F08-01..10; Escopo §7–8 |
| **Dashboards & Relatórios (F09)** | **Portaria (`/`):** contadores de recebidas hoje, entregues hoje, aguardando retirada, acumuladas `> 3` dias e falhas WhatsApp. **Admin (`/admin`):** tempo médio de retirada, encomendas por apartamento, por porteiro, horários de pico e tabela de pendências antigas. **Filtros/Timeline:** filtros combinados em `/admin/encomendas`, timeline visual em `/pacotes/[id]` (`/api/packages/[id]/events`) e relatórios segmentados em `/admin/relatorios` | `plano.md` F09-01..09; Escopo §5.1, §9.1–9.4 |
| **PWA & Offline (F10)** | `OfflineProvider` global registrando `/sw.js` com banner de atualização segura, prompt de instalação Android e guia manual iOS; integração de salvar/sincronizar rascunhos em `/receber` e `/rascunhos` com aviso no logout; testes físicos Android/iOS (`F10-T01`, `F10-T02`) | `plano.md` F10-03..09; Escopo §2, §17 |
| **Complementos (F11 / §18)** | QR Code interno opaco para etiquetas e leitura autenticada; código de retirada opcional; comprovante via WhatsApp e inventário físico (atualmente `DEFERRED`). Pós-v1: OCR de etiquetas, portal do morador e multi-condomínio | `plano.md` F11-01..08; Escopo §18 |
| **Hardening, Testes & Deploy (F12–F13)** | Suite Playwright E2E (`E2E-001`..`E2E-024`) + `axe-core`; limiares de cobertura em `vitest.config`; `scripts/seed/seed-test.ts`, `scripts/validation/load-test.k6.js`, `scripts/validation/backup-restore.ts`; `vercel.json`, `docs/api/openapi.yaml`, `docs/architecture/system.md`, `docs/operations/user-guide.md`; aprovação da política LGPD de retenção; deploy Vercel e homologação em produção | `plano.md` F12–F13; Escopo §19–24 |

---

## 4. Melhorias Gerais do Projeto
1. **Segurança:**
   - Validação explícita de `Origin`/`Referer` (proteção CSRF) em Route Handlers mutáveis.
   - `PortariaLayout` ler o perfil real do usuário via `/api/me` (remover `isAdmin={true}` fixo).
   - Fluxo obrigatório de troca de senha quando `mustChangePassword === true` e onboarding visual de QR Code MFA em `/perfil`.
2. **Qualidade & DX:**
   - Evitar logs de erro falsos de `AUTH_SECRET` durante `next build` verificando `NEXT_PHASE !== 'phase-production-build'`.
   - Renomear `vitest.config.ts` para `vitest.config.mts` para eliminar warning CJS/ESM do Vite.
   - Remover warning de variável não usada `_input` em [integrations/whatsapp/simulator.adapter.ts](file:///d:/Projetos/sonetopac/integrations/whatsapp/simulator.adapter.ts).
   - Formatação consistente de datas no fuso configurado (`America/Fortaleza`), skeletons de carregamento e `ConfirmDialog` em ações destrutivas.
