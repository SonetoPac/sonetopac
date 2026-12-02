# SonetoPac — Plano Completo de Usabilidade, Feedback Visual e Experiência Mobile-First

**Versão:** 1.0 • **Idioma:** pt-BR • **Referências:** 10 Heurísticas de Nielsen, WCAG 2.2 AA, Meta Operacional `< 20s` por recebimento.

---

## 1. Definition of Done Global (Aplicar a Todos os Marcos)
- [ ] Zero textos crus `"Carregando..."` sem skeleton ou spinner visual.
- [ ] 100% das queries (`useQuery`) tratam `isError` com `<ErrorState onRetry={refetch} />`.
- [ ] 100% das mutations/submissões usam `Button` com estado `loading` (spinner + prevenção de duplo clique).
- [ ] Zero enums técnicos crus na interface (`AWAITING_PICKUP`, `CONCIERGE`, `PACKAGE_RECEIVED`, etc.) — tudo traduzido via `lib/utils/labels.ts` com ícone + texto + cor.
- [ ] Atributos de acessibilidade (`role="progressbar"`, `aria-valuenow`, `aria-busy`, `aria-live="polite"`, `aria-invalid`, alvos de toque `>= 44px`) validados.
- [ ] `npm run typecheck`, `npm run lint`, `npm run test:unit` e `npm run build` aprovados sem erros.

---

## 2. Os 5 Pilares de Usabilidade

### Pilar 1 — Sistema Completo de Feedback Visual & Visibilidade de Estado
- **Componentes globais em `components/ui/index.tsx`:**
  - `Spinner` (tamanhos `sm`, `md`, `lg`).
  - `ProgressBar` (`value` 0–100 determinado ou indeterminado, `role="progressbar"`, `aria-valuenow`, label de etapa).
  - `Button` com props `loading?: boolean` e `loadingText?: string` (exibe `Spinner`, mantém largura estável, bloqueia cliques repetidos).
  - `TopProgressBar` no `PortariaShell` e `AdminShell` para transições de rota.
  - Skeletons específicos: `CardListSkeleton`, `DashboardSkeleton`, `DetailSkeleton`.
- **Upload com Progresso Real (`/receber` e `/retirar`):**
  - Substituir `fetch` do `PUT` por `XMLHttpRequest` com `xhr.upload.onprogress` para progresso real em bytes.
  - Etapas visíveis com `Spinner` + `ProgressBar`:
    1. `Comprimindo imagem... (15%)`
    2. `Autorizando envio... (30%)`
    3. `Enviando foto... (30–85%)`
    4. `Verificando integridade... (95%)`
    5. `Foto pronta (100%)`
  - Overlay na miniatura durante upload + botão de tentar novamente em caso de falha.

#### Cobertura Tela a Tela (18 Rotas)
| Rota | Carregamento | Ação / Progresso | Vazio / Erro |
|---|---|---|---|
| `/login`, `/mfa`, `/reset-password` | Botão `loading` | `Entrando...`, `Verificando...`, `Enviando...` | Alerta inline `role="alert"` + toast |
| `/` (Portaria) | `DashboardSkeleton` + `CardListSkeleton` | Contadores + atalhos com ripple/loading | `EmptyState` + `ErrorState` com retry |
| `/receber` | Skeleton de selects | **Spinner + ProgressBar (15→100%)** na foto + botão `Registrando...` | Validação inline + `ErrorState` |
| `/pendencias` | `CardListSkeleton` | Spinner no filtro/busca com debounce | `EmptyState` + `ErrorState` |
| `/pacotes/[id]` | `DetailSkeleton` | Botões `loading` em realocar/ocorrência/devolver/cancelar | `ErrorState` + Timeline humanizada |
| `/retirar` | `CardListSkeleton` | **Spinner + ProgressBar** no envio da assinatura + `Confirmando...` | Trava de unidade + `ErrorState` |
| `/comprovantes/[id]` | `DetailSkeleton` | Feedback ao abrir/baixar PDF | `ErrorState` |
| `/rascunhos`, `/perfil` | `CardListSkeleton` | Botões `loading` em senha/MFA/logout | `EmptyState` + `ConfirmDialog` |
| `/admin` | `DashboardSkeleton` | Spinner ao trocar período (`7`/`30`/`90d`) | `ErrorState` |
| `/admin/encomendas`, `/admin/auditoria` | `CardListSkeleton` | Filtro com contador + botão desbloquear `loading` | `EmptyState` + `ErrorState` |
| `/admin/apartamentos`, `/moradores`, `/funcionarios`, `/locais` | `CardListSkeleton` | Botões `loading` em CRUD + progresso na importação CSV | `EmptyState` + `ErrorState` + `ConfirmDialog` |
| `/admin/notificacoes`, `/relatorios`, `/configuracoes` | `CardListSkeleton` | Botão `Processando fila...`, download feedback, `Salvando...` | `EmptyState` + `ErrorState` |

### Pilar 2 — Linguagem Humana & Consistência Visual
- Criar `lib/utils/labels.ts` com mapeamentos pt-BR para `PackageStatus`, `NotificationStatus`, `PackageEventType`, `ReceiverType` e `Role` (ex.: `AWAITING_PICKUP` → `"Aguardando retirada"`).
- Formatação consistente de datas em `America/Fortaleza` + tempo relativo (`"Há 2 horas"`, `"Há 4 dias"`).
- Exibir identificação do apartamento em cada card de morador em `/admin/moradores`.

### Pilar 3 — Prevenção de Erros & Validação Proativa
- Em `/retirar`: ao selecionar a 1ª encomenda, desabilitar automaticamente encomendas de outros apartamentos com aviso claro (*"Retirada em lote permitida apenas para a mesma unidade"*).
- Em `/receber`: explicação clara abaixo do botão quando desabilitado (*"Selecione o apartamento, informe o destinatário e anexe ao menos 1 foto"*).
- `ConfirmDialog` obrigatório em todas as ações destrutivas (cancelar, devolver, excluir, inativar, desbloquear IP).

### Pilar 4 — Reconhecimento, Velocidade & Eficiência Operacional
- Chips de seleção rápida de moradores cadastrados ao selecionar o apartamento em `/receber`.
- Miniatura da foto + badge de localização (`PRAT-A1`) + tempo de espera nos cards de `/pendencias` e `/retirar`.
- Tela de sucesso pós-recebimento com protocolo em destaque e ações rápidas (*"Nova encomenda"* em 1 toque, *"Ver detalhes / Imprimir QR"*).
- Buscas com debounce de 300ms, botão limpar (`X`) e contador de resultados.

### Pilar 5 — Recuperação de Erros, Controle & Acessibilidade WCAG 2.2 AA
- Botão **Voltar** consistente em páginas de detalhe (`/pacotes/[id]`, `/comprovantes/[id]`).
- Modais com fechamento via `Escape` e gerenciamento de foco.
- Badge com contagem de pendências/rascunhos na barra de navegação inferior do `PortariaShell`.

---

## 3. Marcos de Execução e Definitions of Done (MU-1 a MU-5)

### Marco MU-1 — Fundação de Feedback Visual (`Spinner`, `ProgressBar`, `Button` loading, Skeletons)
- **Tarefas:**
  - `U1-01`: Criar `Spinner`, `ProgressBar`, `CardListSkeleton`, `DashboardSkeleton`, `DetailSkeleton` e `Button` com `loading`/`loadingText` em `components/ui/index.tsx`.
  - `U1-02`: Criar `TopProgressBar` nos shells (`PortariaShell.tsx`, `AdminShell.tsx`).
  - `U1-03`: Criar `lib/utils/labels.ts` com traduções pt-BR e formatação relativa de datas.
- **DoD Específica (MU-1 / Gate GU-1):**
  - Todos os novos componentes renderizam com `aria-busy`/`role="progressbar"` e alvos `>= 44px`.
  - Testes unitários em `tests/unit/phase-02.test.tsx` cobrindo `Spinner`, `ProgressBar` e `Button` `loading`.
  - `npm run typecheck`, `npm run lint` e `npm run test:unit` aprovados.

### Marco MU-2 — Fluxo de Foto, Upload com Progresso Real & Assinatura (`/receber` e `/retirar`)
- **Tarefas:**
  - `U2-01`: Implementar upload via `XMLHttpRequest` com `upload.onprogress` em `/receber` exibindo `Spinner` + `ProgressBar` por etapa (15% → 30% → 30–85% → 95% → 100%).
  - `U2-02`: Adicionar chips de moradores rápidos, explicação de botão desabilitado e tela de confirmação pós-recebimento em `/receber`.
  - `U2-03`: Implementar `ProgressBar` no envio da assinatura e trava automática de encomendas de outras unidades em `/retirar`.
- **DoD Específica (MU-2 / Gate GU-2):**
  - Upload de foto exibe progresso contínuo e permite retry individual se falhar.
  - Impossível selecionar encomendas de apartamentos diferentes em `/retirar`.
  - `npm run typecheck`, `npm run lint` e `npm run build` aprovados.

### Marco MU-3 — Portaria Completa & Linguagem Humana (`/`, `/pendencias`, `/pacotes/[id]`, `/comprovantes/[id]`, `/rascunhos`, `/perfil`)
- **Tarefas:**
  - `U3-01`: Substituir todos os `"Carregando..."` por skeletons e adicionar `<ErrorState onRetry={refetch} />` em todas as telas da portaria.
  - `U3-02`: Exibir miniatura, local físico e tempo de espera nos cards de `/pendencias` e traduzir timeline/status via `lib/utils/labels.ts` em `/pacotes/[id]`.
  - `U3-03`: Adicionar botão Voltar nos detalhes, `ConfirmDialog` em ações críticas e badge de pendências na barra inferior.
- **DoD Específica (MU-3 / Gate GU-3):**
  - Zero enums técnicos crus ou textos `"Carregando..."` nas rotas `(portaria)`.
  - `npm run typecheck`, `npm run lint` e `npm run build` aprovados.

### Marco MU-4 — Painel Administrativo & Feedbacks (`/admin/*`)
- **Tarefas:**
  - `U4-01`: Aplicar skeletons, `ErrorState` com retry, `Button` `loading` e labels humanizados em `/admin`, `/admin/encomendas`, `/admin/auditoria`, `/admin/notificacoes`, `/admin/relatorios`, `/admin/configuracoes`.
  - `U4-02`: Aplicar busca com debounce, botão limpar, exibição de apartamento nos moradores e `ConfirmDialog` em `/admin/apartamentos`, `/admin/moradores`, `/admin/funcionarios`, `/admin/locais`.
- **DoD Específica (MU-4 / Gate GU-4):**
  - 100% das telas `/admin/*` possuem skeleton, `ErrorState`, `EmptyState` e feedback de loading em todas as ações.
  - `npm run typecheck`, `npm run lint` e `npm run build` aprovados.

### Marco MU-5 — Acessibilidade WCAG 2.2 AA, Regressão & Publicação
- **Tarefas:**
  - `U5-01`: Garantir `Escape` e foco em modais, `aria-live="polite"` e revisão de contraste/touch targets.
  - `U5-02`: Executar suíte completa (`typecheck`, `lint`, `test:unit`, `test:integration`, `build`), commit e push para `origin/master`.
- **DoD Específica (MU-5 / Gate GU-5):**
  - Todos os gates `GU-1` a `GU-5` aprovados com 0 erros e 0 warnings.
