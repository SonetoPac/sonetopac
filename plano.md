# SonetoPac — Plano mestre de implementação para agente de IA

**Versão do plano:** 1.0 • **Idioma:** pt-BR • **Produto-alvo:** SonetoPac v1.0.0

**Natureza do documento:** especificação executável de engenharia de software. Este arquivo é a referência operacional do agente responsável por implementar o produto. Não é um relatório de funcionalidades já implementadas. Todos os gates e testes começam como pendentes até que haja evidência real de execução.

## 0. Instrução principal ao agente

Implemente o SonetoPac no repositório existente, seguindo as fases deste documento em ordem de dependência. O resultado deverá ser uma aplicação real, segura, auditável, testada e implantável na Vercel, destinada à portaria de um condomínio. Não entregue apenas protótipos, interfaces estáticas, scaffolding ou planos adicionais.

### 0.1 Estado inicial informado pelo solicitante

- Existe um projeto Next.js básico já inicializado, com React e TypeScript.
- Existe um arquivo `.env` contendo as credenciais iniciais do MongoDB e da API do WhatsApp.
- O projeto será hospedado na Vercel.
- Nenhuma outra funcionalidade ou infraestrutura é presumida como implementada ou homologada.
- O repositório e as credenciais ainda não foram inspecionados para elaborar este documento.

**Preserve o projeto existente.** Não execute `create-next-app` sobre ele, não apague arquivos indiscriminadamente, não substitua o `.env`, não exiba seus valores e não envie segredos a serviços externos não autorizados. Antes de qualquer alteração, inspecione o estado do Git e os arquivos existentes. Preserve modificações legítimas do usuário.

### 0.2 Ordem de execução obrigatória

1. Leia este documento integralmente e as instruções locais do repositório (`AGENTS.md`, README, convenções existentes e arquivos de configuração relevantes).
2. Inspecione o código, dependências, ambiente, estado do Git e recursos disponíveis; não presuma versões, nomes de variáveis ou funcionamento de integrações.
3. Crie os arquivos de controle de progresso e documentação descritos na seção 3. Não recomece fases já homologadas sem justificativa.
4. Selecione a primeira fase cujas dependências internas estejam aprovadas; implemente as tarefas numeradas na ordem necessária.
5. Escreva os testes juntamente com as funcionalidades. Execute os testes específicos e a regressão cumulativa.
6. Verifique a Definition of Done (DoD) global e a DoD específica. Registre evidências reais e o resultado do gate.
7. Registre a conclusão em commit próprio, quando houver autorização e acesso ao Git, sem publicar segredos nem fazer push/deploy não autorizado.
8. Avance à próxima fase somente conforme as regras de aprovação e dependências deste documento.
9. Em caso de interrupção, retome pelos registros persistidos, valide o estado real do repositório e continue do primeiro item não aprovado.
10. Ao terminar, entregue o produto, documentação, evidências, comandos de execução, lista de limitações e instruções de operação. Não declare produção homologada se houver pendências externas impeditivas.

### 0.3 Restrições inegociáveis

- Não invente resultados de testes, versões instaladas, URLs de deploy, entregas de WhatsApp, índices ou disponibilidade de infraestrutura.
- Não reduza requisitos, desative testes, afrouxe asserções ou ignore falhas para obter um gate verde.
- Não implemente autorização apenas no frontend, no layout ou no `proxy.ts`.
- Não utilize dados reais de moradores, fotografias ou assinaturas em fixtures, CI ou ambientes de teste.
- Não execute seed, limpeza, testes de carga, migrations destrutivas ou operações de teste contra banco de produção.
- Não dispare mensagens reais durante testes automatizados. Homologação real exige número de teste autorizado e confirmação do ambiente.
- Não faça chamadas destrutivas a serviços externos, contrate planos pagos ou publique em produção sem autorização para a operação correspondente.
- Não exponha tokens, URIs com senhas, assinaturas, fotos, dados pessoais ou conteúdo bruto de webhooks em logs, relatórios ou commits.
- Não implemente automação não oficial do WhatsApp Web.
- Não use armazenamento público para fotografias ou assinaturas.
- Não considere um registro definitivamente recebido ou entregue antes da confirmação do servidor.
- Não permita retirada duplicada, edição arbitrária de histórico ou alteração silenciosa de evidências.
- Não adote bibliotecas experimentais sem ADR, teste e autorização quando houver impacto relevante de risco/custo.
- Não acrescente funcionalidades fora do escopo obrigatório às custas de requisitos essenciais.

### 0.4 Definições de status e bloqueios

| Status de tarefa/fase | Significado |
|---|---|
| `PENDING` | Não iniciada |
| `IN_PROGRESS` | Implementação ou validação em curso |
| `PASSED` | Todos os critérios aplicáveis comprovados |
| `FAILED` | Há falha interna ou critério impeditivo reprovado |
| `BLOCKED` | Uma dependência externa impede validação ou implementação |
| `DEFERRED` | Recurso não obrigatório formalmente transferido ao backlog |

Um gate reprovado deve ser corrigido antes de avançar para atividades dependentes. Se credenciais, template Meta, domínio, conta Vercel ou acesso físico a dispositivos bloquearem uma homologação, registre o motivo, a evidência e a ação necessária. Implemente e teste contratos com simuladores/sandbox quando possível, mas mantenha o gate real `BLOCKED`. O agente pode continuar tarefas independentes e testes com adaptadores simulados sem marcar o gate como aprovado; não pode liberar produção nem considerar homologado um recurso dependente do gate bloqueado. Mudanças de escopo obrigatório requerem decisão explícita do responsável pelo produto.

### 0.5 Precedência

Requisitos de negócio e segurança deste plano têm prioridade sobre sugestões de implementação. As versões e APIs de terceiros devem ser conferidas na documentação oficial vigente antes do uso. Havendo incompatibilidade, escolha alternativa estável que preserve o contrato e registre um ADR. Não trate nomes sugeridos de bibliotecas, arquivos ou variáveis como justificativa para sobrescrever código funcional existente.

---

# 1. Produto, escopo e critérios de negócio

## 1.1 Objetivo

O SonetoPac digitaliza o recebimento, armazenamento físico, comunicação, retirada e rastreabilidade de encomendas condominiais. A portaria utiliza uma PWA mobile first instalável em Android e iOS. O administrador possui painel responsivo com consultas, registros históricos, auditoria e relatórios.

## 1.2 Perfis

| Perfil | Acesso | Responsabilidades |
|---|---|---|
| `CONCIERGE` | Conta individual | Recebimento, foto, busca, consulta operacional, retirada, assinatura e ocorrências autorizadas |
| `ADMIN` | Conta individual e MFA | Todas as operações permitidas ao porteiro, cadastros, permissões, auditoria, relatórios, integrações e gestão |
| Morador/recebedor | Sem conta no MVP | Recebe avisos WhatsApp se autorizado; assina no dispositivo da portaria |
| `SYSTEM` | Identidade de serviço, não login humano | Processamento de notificações, rotinas e webhooks autenticados |

O morador não precisa instalar o aplicativo. O uso de contas compartilhadas na portaria é proibido. O MVP atende um condomínio, com isolamento por `condominiumId` preparado para expansão futura; não inclui onboarding multi-condomínio comercial nem cobrança SaaS.

## 1.3 Requisitos funcionais rastreáveis

| ID | Requisito obrigatório | Fases principais |
|---|---|---|
| RF-01 | Login individual e autorização por perfil; revogação de acesso | 04 |
| RF-02 | Gestão de apartamentos, blocos, moradores e funcionários | 05 |
| RF-03 | Registro de autorização/revogação de WhatsApp e importação em massa | 05 |
| RF-04 | Receber encomenda com apartamento, destinatário, foto e protocolo | 06 |
| RF-05 | Destinatário cadastrado ou nome digitado sem cadastro | 05–06 |
| RF-06 | Captura de foto pela câmera, prévia, nova captura e anexos adicionais | 06 |
| RF-07 | Armazenamento privado e localização física auditável | 05–06, 11 |
| RF-08 | Notificação automática com foto e texto “Sua encomenda chegou!” | 07 |
| RF-09 | Histórico de notificações, webhooks, falhas e reenvio controlado | 07, 09 |
| RF-10 | Busca e lista de encomendas pendentes e histórico individual | 06, 09, 11 |
| RF-11 | Retirada individual e em lote com assinatura manuscrita | 08 |
| RF-12 | Identificação do recebedor e autorização de terceiro | 08 |
| RF-13 | Comprovante de recebimento com integridade verificável | 08–09 |
| RF-14 | Estados, devolução, cancelamento e ocorrências auditáveis | 03, 08–09 |
| RF-15 | Dashboard e indicadores administrativos | 09 |
| RF-16 | Filtros, paginação e relatórios CSV/XLSX/PDF | 09 |
| RF-17 | PWA instalável Android/iOS, atualização segura | 02, 10 |
| RF-18 | Rascunhos em conexão instável e sincronização idempotente | 10 |
| RF-19 | Leitura de código de barras com fallback manual e busca rápida | 11 |
| RF-20 | Tema claro/escuro, acessibilidade e experiência mobile first | 02, 10 |
| RF-21 | Segurança, LGPD, backup/restauração, observabilidade | 01–13 |
| RF-22 | Deploy Vercel e homologação em dispositivo físico | 13 |

Recursos de prioridade média, planejados para a Fase 11: lembretes configuráveis, comprovante via WhatsApp, QR Code interno e inventário físico. Podem ser formalmente deferidos se não comprometerem o MVP. OCR de etiquetas, portal do morador, autenticação própria do morador e operação de múltiplos condomínios são evolução pós-v1, não requisitos da primeira entrega.

## 1.4 Fluxo de recebimento

```mermaid
flowchart TD
    A[Encomenda chega à portaria] --> B[Porteiro autenticado seleciona apartamento]
    B --> C[Seleciona morador ou informa nome avulso]
    C --> D[Captura foto e informa localização e dados adicionais]
    D --> E[Upload privado e validação de mídia]
    E --> F[Transação: pacote, evidência, evento e outbox elegível]
    F --> G[Protocolo e encomenda aguardando retirada]
    F --> H{Destinatário ativo e autorizado?}
    H -->|Sim| I[Worker envia foto e template WhatsApp]
    H -->|Não| J[Sem notificação automática]
    I --> K[Webhooks atualizam status da notificação]
    I --> L[Falha registrada sem afetar a encomenda]
    G --> M[Busca e retirada]
    M --> N[Identifica recebedor e captura assinatura]
    N --> O[Transação de entrega e comprovante]
    O --> P[Histórico e painel administrativo]
```

Cadastro obrigatório: apartamento, destinatário (morador selecionado ou nome avulso), ao menos uma foto da encomenda, identificação do porteiro, protocolo, data/hora de servidor. Se houver bloco/torre, fazer parte da identificação da unidade. Campos opcionais: transportadora, rastreamento, tipo, condição/avaria, local de armazenamento, observações e fotos adicionais. O sistema deve incentivar o preenchimento de localização física quando configurada.

A falha do WhatsApp não afeta o cadastro. O porteiro deve ver a situação da notificação separada do status da encomenda. Nunca inferir retirada a partir de mensagem lida.

## 1.5 Fluxo de retirada

1. Localizar encomendas pendentes por apartamento, nome, protocolo, rastreamento ou QR Code (se implementado).
2. Selecionar uma encomenda ou várias da mesma unidade, validar a lista e identificar recebedor.
3. Se terceiro, aplicar a regra de autorização configurada pelo condomínio, registrar o tipo de recebedor e a evidência/declaração de autorização adequada, sem coletar documento desnecessário.
4. Exibir em modo restrito o termo de recebimento e os protocolos selecionados; ocultar outras encomendas e dados de terceiros.
5. Capturar assinatura por toque, permitir limpeza e recaptura; impedir confirmação vazia.
6. Armazenar assinatura privada e confirmar a retirada por operação transacional idempotente, com horário de servidor.
7. Gerar comprovante imutável em sua versão emitida; disponibilizar consulta autorizada e PDF.
8. Impedir nova retirada dos mesmos pacotes; tratar correções por eventos administrativos justificados.

A assinatura manuscrita é evidência eletrônica de recebimento, não assinatura digital ICP-Brasil por si só. A política de aceitação de terceiros e de retenção de evidências deve ser definida pelo condomínio. Não afirmar garantia jurídica absoluta.

## 1.6 Estados e transições

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> AWAITING_PICKUP: Disponibilizar
    RECEIVED --> INCIDENT: Registrar ocorrência
    AWAITING_PICKUP --> DELIVERED: Confirmar retirada com assinatura
    AWAITING_PICKUP --> INCIDENT: Registrar ocorrência
    AWAITING_PICKUP --> RETURNED: Devolver com justificativa
    AWAITING_PICKUP --> CANCELLED: Invalidar registro com justificativa
    INCIDENT --> AWAITING_PICKUP: Resolver ocorrência
    INCIDENT --> RETURNED: Devolver
    INCIDENT --> CANCELLED: Cancelar
```

- No caminho normal, o cadastro pode persistir diretamente `AWAITING_PICKUP` com evento `PACKAGE_RECEIVED` e `PACKAGE_AVAILABLE`, se não existir uma etapa operacional distinta de disponibilização.
- `DELIVERED`, `RETURNED` e `CANCELLED` são terminais para os fluxos ordinários. Correções exigem procedimento administrativo separado, motivo, preservação do comprovante e novo evento; não permitir edição direta de status.
- `INCIDENT` bloqueia retirada até resolução, conforme política definida. Uma avaria não necessariamente precisa bloquear se registrada como condição/observação sem alterar o estado.
- Definir claramente quais transições são de porteiro e quais são exclusivas do administrador. Mudanças críticas devem ser auditadas.

## 1.7 Requisitos não funcionais (metas propostas)

| ID | Requisito | Meta inicial |
|---|---|---|
| RNF-01 | Interface | A partir de 320 px, sem overflow horizontal; controles principais de toque ≥ 44 px |
| RNF-02 | Idioma e horário | pt-BR; UTC no banco, `America/Fortaleza` configurável na apresentação |
| RNF-03 | Acessibilidade | WCAG 2.2 AA como objetivo; validação automática e manual |
| RNF-04 | UX de recebimento | Até 20 s em cenário normal, medido com usuário e dispositivo |
| RNF-05 | Busca de apartamento | p95 ≤ 500 ms em ambiente de referência |
| RNF-06 | Cadastro após upload e confirmação de retirada | p95 ≤ 1,5 s cada, sem confundir latência de rede externa |
| RNF-07 | Core Web Vitals | LCP p75 ≤ 2,5 s, INP p75 ≤ 200 ms, CLS ≤ 0,1 |
| RNF-08 | WhatsApp | Primeiro envio em até 60 s em condições normais, sujeito à fila/provedor |
| RNF-09 | Carga | Testar 20 usuários simultâneos e conjunto de 100 mil encomendas fictícias |
| RNF-10 | Disponibilidade | Meta 99,9%, condicionada a planos, dependências e monitoramento |
| RNF-11 | Recuperação | Backup diário inicial, RPO ≤ 24h e RTO ≤ 4h, inclusive metadados e mídia |
| RNF-12 | Segurança | HTTPS, privilégios mínimos, sessões revogáveis, RBAC, MFA admin e auditoria |
| RNF-13 | Qualidade | Metas de cobertura e gates descritos na seção 6 |
| RNF-14 | Resiliência | Falha de WhatsApp não bloqueia recebimento; rascunhos recuperáveis; sem retirada definitiva offline |

Medir e documentar as metas nas condições especificadas. Metas não são garantias de desempenho antes dos testes. Não atribuir conformidade integral WCAG ou LGPD apenas a uma ferramenta automatizada.

---

# 2. Arquitetura e contratos técnicos

## 2.1 Stack

| Componente | Tecnologia / decisão |
|---|---|
| Framework | Next.js, última versão estável compatível; App Router |
| UI | React, TypeScript strict, Tailwind CSS, shadcn/ui, Lucide React |
| Estado remoto | TanStack Query v5, ou major estável compatível se houver mudança documentada |
| Formulários | React Hook Form + Zod |
| Persistência | MongoDB Atlas + Mongoose; Node.js runtime para operações que exigem driver/ODM |
| Autenticação | Auth.js se versão estável e adequada; alternativa consolidada justificada em ADR |
| Senhas | Argon2id, com parâmetros e runtime compatíveis e testados |
| Sessão | Cookie seguro e revogação server-side; MFA para administradores |
| Mídia | Object storage privado compatível com S3 (S3/R2 como candidatos) |
| Mensagens | API oficial Meta WhatsApp Cloud API, Graph API versionada |
| Assíncrono | Transactional Outbox MongoDB + fila/consumidor durável e reconciliador |
| Assinatura | Signature Pad ou biblioteca compatível de captura por canvas |
| PWA | Manifest, Service Worker versionado, IndexedDB para rascunhos temporários |
| Dashboard | Recharts |
| Exportação | Biblioteca CSV/XLSX e PDF estável, com geração protegida e limites de volume |
| Testes | Vitest, React Testing Library, Playwright, axe-core; k6 ou Artillery para carga |
| CI/CD | GitHub Actions + Vercel |
| Observabilidade | Logs estruturados, request/correlation IDs, métricas, monitoramento de erros |

Não fixe versões inventadas neste plano. Na Fase 00, consulte versões estáveis, requisitos de runtime e compatibilidade oficiais, escolha versões, registre em `docs/architecture/versions.md` e preserve o lockfile. Use a versão LTS de Node.js suportada pela Vercel e pelas dependências. Evite depender de APIs beta de hospedagem ou fila quando houver alternativa estável. Se a escolha exigir contratação, solicite autorização do responsável, registrando alternativa e custo operacional a confirmar.

## 2.2 Arquitetura proposta

Monólito modular full-stack. Não criar microsserviços desnecessários. O consumidor de tarefas pode ser um Route Handler invocado por fila externa autenticada, sem processo residente em memória.

```mermaid
flowchart TB
    UI[PWA Portaria e Admin] --> Q[TanStack Query / Server Components]
    Q --> API[Next.js Route Handlers / Server Services]
    API --> AUTH[Autenticação, RBAC, Zod]
    AUTH --> S[Services de domínio]
    S --> R[Repositories Mongoose]
    R --> DB[(MongoDB Atlas)]
    S --> ST[Storage privado]
    DB --> O[Outbox persistente]
    O --> W[Relay / fila durável / consumidor]
    W --> META[WhatsApp Cloud API]
    META --> WH[Webhook autenticado]
    WH --> S
    UI -->|Upload temporário autorizado| ST
```

### Fronteiras

- `app/`: rotas, layouts, Server Components, Route Handlers, carregamento, erros e fronteiras cliente/servidor.
- `modules/`: domínio, validação, casos de uso, repositories, DTOs e hooks específicos.
- `integrations/`: portas/adaptadores de WhatsApp, storage e fila; mocks exclusivos de teste.
- `lib/`: configuração tipada, banco, autenticação, erros, segurança, observabilidade e utilitários comuns.
- Não importar `mongoose`, segredos, SDKs privados ou serviços server-side em Client Components. Usar `server-only` onde apropriado.
- Route Handlers validam entrada, sessão e permissão; services preservam invariantes; repositories recebem o escopo de condomínio explícito.
- Server Components podem chamar serviços diretamente. Não realizar HTTP desnecessário contra a própria aplicação.
- Respostas autenticadas e dados pessoais não devem entrar em cache público ou compartilhado. Configurar explicitamente a política de cache, inclusive em CDN e Service Worker.
- Não persistir cache de TanStack Query com dados pessoais por padrão. Limpar caches em logout, troca de conta e mudança de condomínio.

## 2.3 Estrutura de diretórios sugerida

Adaptar ao layout existente sem criar estruturas duplicadas.

```text
sonetopac/
├── .github/workflows/ci.yml
├── docs/
│   ├── architecture/
│   ├── adr/
│   ├── api/
│   ├── phases/
│   ├── testing/
│   ├── operations/
│   └── progress.json
├── scripts/{seed,migrations,validation}/
├── public/{icons,sw.js}
├── src/
│   ├── app/
│   │   ├── (auth)/login/
│   │   ├── (portaria)/
│   │   ├── admin/
│   │   ├── api/
│   │   ├── manifest.ts
│   │   └── layout.tsx
│   ├── components/{ui,layout,shared}/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── residents/
│   │   ├── apartments/
│   │   ├── packages/
│   │   ├── pickups/
│   │   ├── notifications/
│   │   ├── storage/
│   │   ├── audit/
│   │   └── reports/
│   ├── integrations/{whatsapp,storage,queue}/
│   ├── providers/
│   ├── hooks/
│   ├── lib/{db,env,security,errors,logger}/
│   └── types/
├── tests/{unit,integration,e2e,fixtures,setup}/
├── .env.example
├── next.config.ts
├── playwright.config.ts
├── vitest.config.ts
└── package.json
```

Organizar módulos de forma coerente: `schemas`, `types`, `model`/`repository`, `service`, `queries`/`hooks`, componentes e testes. Implementar `proxy.ts` ou equivalente compatível com a versão do Next.js somente para verificações preliminares de navegação; nunca como barreira exclusiva.

## 2.4 Variáveis de ambiente

Os nomes abaixo são sugestão de contrato. Descobrir nomes existentes sem imprimir valores; mapear e preservar credenciais. `.env.example` conterá apenas chaves e placeholders seguros. Separar configuração pública não sensível de configuração exclusivamente server-side.

```dotenv
# Banco (já informado no .env)
MONGODB_URI=
MONGODB_DATABASE=
# Banco de testes isolado, somente no ambiente de testes
MONGODB_TEST_URI=
MONGODB_TEST_DATABASE=

# Aplicação / autenticação
APP_URL=
APP_TIMEZONE=America/Fortaleza
AUTH_SECRET=
RECEIPT_INTEGRITY_KEY=
# Rate limit distribuído, se necessário
RATE_LIMIT_PROVIDER=
RATE_LIMIT_SECRET=

# WhatsApp (credenciais iniciais já informadas no .env)
WHATSAPP_ENABLED=false
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_ACCOUNT_ID=
WHATSAPP_API_VERSION=
WHATSAPP_APP_SECRET=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=
WHATSAPP_TEMPLATE_NAME=sonetopac_encomenda_recebida
WHATSAPP_TEMPLATE_LANGUAGE=pt_BR
# Configuração de homologação somente; não habilitar em produção
WHATSAPP_TEST_RECIPIENT=

# Storage privado (nomes adequados ao provedor escolhido)
STORAGE_PROVIDER=
STORAGE_BUCKET=
STORAGE_REGION=
STORAGE_ENDPOINT=
STORAGE_ACCESS_KEY=
STORAGE_SECRET_KEY=

# Processamento assíncrono
QUEUE_PROVIDER=
QUEUE_SECRET=
CRON_SECRET=

# Observabilidade (opcional conforme provedor)
MONITORING_DSN=
```

Valide variáveis com Zod, considerando perfis (`development`, `test`, `preview`, `production`) e recursos habilitados. Não obrigar segredos de produção para lint/typecheck/testes com mocks. Em produção, impedir startup/ativação de integração sem configuração exigida. Não exportar variáveis secretas com prefixo `NEXT_PUBLIC_`. Redigir URIs e tokens em mensagens de erro. Credenciais ausentes bloqueiam a homologação correspondente, não autorizam geração de chaves falsas apresentadas como reais.

## 2.5 Contrato de API

```ts
interface ApiSuccess<T> {
  success: true;
  data: T;
  requestId: string;
}
interface ApiError {
  success: false;
  error: { code: string; message: string; details?: unknown };
  requestId: string;
}
interface Paginated<T> {
  items: T[];
  nextCursor?: string;
  total?: number;
}
```

Usar 200/201 para sucesso, 400 para requisição malformada, 401 sem sessão, 403 sem permissão, 404 recurso inexistente ou inacessível quando apropriado, 409 conflito, 422 regra de validação, 429 rate limiting, 500 erro inesperado, 503 indisponibilidade. Arquivos, endpoints de autenticação de framework, health check e webhooks podem usar formatos próprios documentados. Não incluir stack traces ou detalhes sensíveis na resposta.

Paginação no servidor com limites máximos e ordenação determinística (`receivedAt`, `_id`, por exemplo); preferir cursor para grandes volumes. Aceitar apenas filtros e campos de ordenação permitidos; nunca passar objetos de query fornecidos pelo cliente diretamente ao MongoDB.

### Endpoints consolidados

| Método | Endpoint | Permissão / contrato |
|---|---|---|
| GET/POST | `/api/auth/*` | Conforme biblioteca e operação |
| GET | `/api/me` | Autenticado, DTO mínimo |
| GET/POST | `/api/users` | Admin |
| PATCH | `/api/users/:id` | Admin |
| POST | `/api/users/:id/deactivate` | Admin, revogação de sessão |
| GET | `/api/apartments` | Autenticado |
| POST/PATCH | `/api/apartments` / `:id` | Admin |
| GET | `/api/residents` | Autenticado, campos limitados por perfil |
| POST/PATCH | `/api/residents` / `:id` | Admin |
| POST | `/api/residents/import` | Admin; prévia e confirmação |
| GET | `/api/storage-locations` | Autenticado |
| POST/PATCH | `/api/storage-locations` / `:id` | Admin |
| GET/POST | `/api/packages` | Autenticado; POST idempotente |
| GET | `/api/packages/:id` | Autenticado autorizado |
| PATCH | `/api/packages/:id` | Campos permitidos, controle de versão, auditado |
| GET | `/api/packages/:id/events` | Autenticado, escopo operacional ou admin |
| POST | `/api/packages/:id/cancel` | Admin, motivo obrigatório |
| POST | `/api/packages/:id/return` | Conforme permissão; motivo obrigatório |
| POST | `/api/packages/:id/incidents` | Autenticado autorizado |
| POST | `/api/packages/:id/incidents/resolve` | Conforme permissão; auditado |
| POST | `/api/packages/:id/relocate` | Autenticado autorizado |
| POST | `/api/pickups` | Autenticado; idempotente e transacional |
| GET | `/api/pickups/:id` | Autenticado autorizado |
| GET | `/api/pickups/:id/receipt` | Autenticado autorizado, PDF |
| POST | `/api/uploads/authorize` | Autenticado; finalidade, tipo e tamanho |
| POST | `/api/uploads/complete` | Autenticado; confirma e verifica upload |
| GET | `/api/media/:id` | Autenticado autorizado; leitura temporária |
| GET | `/api/notifications` | Admin |
| POST | `/api/notifications/:id/retry` | Admin; valida elegibilidade e evita reenvio incerto |
| GET | `/api/webhooks/whatsapp` | Verificação Meta |
| POST | `/api/webhooks/whatsapp` | Assinatura HMAC válida; deduplicação |
| POST | `/api/internal/outbox/process` | Identidade de serviço autenticada |
| GET | `/api/internal/cron/reconcile` | Rotina autenticada, protegida |
| GET | `/api/internal/cron/reminders` | Rotina autenticada, se habilitada |
| GET | `/api/admin/dashboard` | Admin |
| GET | `/api/admin/audit` | Admin |
| GET | `/api/admin/reports` | Admin; filtros/limites |
| GET/PATCH | `/api/admin/settings` | Admin |
| GET | `/api/health` | Status mínimo, sem segredos ou dados pessoais |

Operações de recuperação de senha, MFA, reativação, importação de apartamentos e detalhes de configuração poderão acrescentar endpoints documentados. Definir contratos OpenAPI (ou equivalente gerado de schemas) em `docs/api/`. Todo identificador e tenant deve ser validado pelo servidor; não confiar no `condominiumId` enviado pelo navegador.

## 2.6 TanStack Query

Implementar `QueryClientProvider`, cliente HTTP tipado, normalização de erros, fábrica de chaves por recurso, invalidação após mutation e paginação. Incluir contexto de escopo/usuário nas chaves quando necessário; jamais reutilizar dados de outro usuário.

```ts
const packageKeys = {
  all: (scope: string) => ['packages', scope] as const,
  lists: (scope: string) => [...packageKeys.all(scope), 'list'] as const,
  list: (scope: string, filters: PackageFilters) =>
    [...packageKeys.lists(scope), filters] as const,
  detail: (scope: string, id: string) =>
    [...packageKeys.all(scope), 'detail', id] as const,
};
```

- `staleTime`, refetch e retries definidos conforme recurso; não repetir 401/403/422 indefinidamente.
- Mutations críticas sem sucesso otimista; preservar chave de idempotência nas tentativas.
- Invalidar pacotes, dashboard e histórico relacionados após recebimento/retirada.
- Remover dados sensíveis no logout e tratar expiração de sessão.
- Utilizar hidratação/prefetch em Server Components somente quando útil, sem vazar dados entre usuários.
- Estado local React para UI e React Hook Form para formulários; não introduzir Redux sem necessidade comprovada.

## 2.7 Modelo de dados MongoDB

Usar ObjectId no banco quando apropriado e DTOs serializados como strings. Datas persistidas como BSON Date em UTC. Definir validações, índices, campos imutáveis e migrações. Não armazenar bytes de fotos ou assinaturas em Base64 em documentos de domínio. Referências abaixo são conceituais e devem virar schemas Mongoose e schemas Zod de entrada/saída.

| Coleção | Campos essenciais e invariantes |
|---|---|
| `condominiums` | `name`, `timezone`, status, configurações de identificação e políticas |
| `users` | `condominiumId`, nome, identificador de login normalizado, `passwordHash`, role, status, `sessionVersion`, MFA seguro, timestamps |
| `sessions` | usuário, condomínio, identificador/token protegido, expiração, revogação, criação/última atividade; TTL somente onde apropriado |
| `apartments` | condomínio, bloco normalizado, número normalizado, status; combinação única |
| `residents` | condomínio, `apartmentId`, nome, telefone E.164, e-mail opcional, tipo, status, registro de opt-in (data, origem, revogação, versão do termo) |
| `packages` | condomínio, protocolo único, apartamento e snapshots, destinatário, fotos, localização, status, porteiro e datas, versão, retirada |
| `pickups` | condomínio, protocolo, lista de pacotes, recebedor, assinatura, hashes, versão do termo, horário/porteiro, evidência de autorização se aplicável |
| `media_assets` | condomínio, uploader, finalidade, object key opaca, MIME verificado, bytes, hash, estado, vínculos, timestamps, expiração de uploads não vinculados |
| `storage_locations` | condomínio, código único, descrição, status, identificação física |
| `notifications` | condomínio, pacote, destinatário, finalidade, template/versão, status lógico, dedupe key, datas e referências de tentativa |
| `notification_attempts` | notificação, identificador de tentativa, `providerMessageId` opcional, resposta sanitizada, estado, horário, erro classificável |
| `package_events` | condomínio, pacote, evento, ator/origem, estados anterior/novo sanitizados, motivo, correlationId, ordem/datas |
| `audit_logs` | ator, ação, recurso, mudanças permitidas, motivo, requestId, data; escrita controlada, sem segredos |
| `outbox_events` | evento durável, referência lógica, estado, `nextAttemptAt`, tentativas, lease/claim, erros sanitizados, datas |
| `webhook_events` | provedor, dedupe key determinística, identificador de mensagem, tipo/status, datas, processamento; minimizar payload |
| `idempotency_keys` | escopo, operação, ator/chave, fingerprint do pedido, referência de resultado, estado e expiração quando segura |
| `counters` | condomínio e série de protocolo; incremento atômico |
| `settings` | configurações por condomínio, versão e auditoria; sem tokens de provedor em claro |

```mermaid
erDiagram
    CONDOMINIUMS ||--o{ USERS : possui
    CONDOMINIUMS ||--o{ APARTMENTS : possui
    APARTMENTS ||--o{ RESIDENTS : vincula
    APARTMENTS ||--o{ PACKAGES : recebe
    RESIDENTS o|--o{ PACKAGES : destinatario
    USERS ||--o{ PACKAGES : registra
    STORAGE_LOCATIONS o|--o{ PACKAGES : armazena
    PACKAGES ||--o{ PACKAGE_EVENTS : historico
    PACKAGES ||--o{ NOTIFICATIONS : comunica
    NOTIFICATIONS ||--o{ NOTIFICATION_ATTEMPTS : tenta
    PICKUPS o|--|{ PACKAGES : confirma
    USERS ||--o{ PICKUPS : entrega
    PACKAGES ||--o{ MEDIA_ASSETS : fotos
    PICKUPS ||--|| MEDIA_ASSETS : assinatura
```

### Entidades centrais

```ts
type Role = 'ADMIN' | 'CONCIERGE';
type PackageStatus = 'RECEIVED' | 'AWAITING_PICKUP' | 'DELIVERED' |
  'INCIDENT' | 'RETURNED' | 'CANCELLED';

type NotificationStatus = 'PENDING' | 'PROCESSING' | 'ACCEPTED' | 'SENT' |
  'DELIVERED' | 'READ' | 'FAILED' | 'UNKNOWN' | 'SKIPPED' | 'CANCELLED';

interface Package {
  _id: string;
  condominiumId: string;
  protocol: string;
  apartmentId: string;
  residentId?: string;
  recipientName: string;
  apartmentSnapshot: { number: string; block?: string };
  photoIds: string[];
  carrier?: string;
  trackingCode?: string;
  packageType?: string;
  packageCondition?: string;
  storageLocationId?: string;
  notes?: string;
  status: PackageStatus;
  receivedBy: string;
  receivedAt: Date;
  pickupId?: string;
  deliveredAt?: Date;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

interface Pickup {
  _id: string;
  condominiumId: string;
  protocol: string;
  packageIds: string[];
  apartmentId: string;
  receiverName: string;
  receiverResidentId?: string;
  receiverType: 'RECIPIENT' | 'RESIDENT' | 'AUTHORIZED_THIRD_PARTY';
  authorizationEvidence?: string;
  signatureAssetId: string;
  signatureHash: string;
  receiptHash: string;
  receiptIntegrityTag: string;
  integrityKeyVersion: string;
  confirmationText: string;
  confirmationTextVersion: string;
  handedOverBy: string;
  handedOverAt: Date;
  createdAt: Date;
}

interface PackageEvent {
  _id: string;
  condominiumId: string;
  packageId: string;
  eventType: string;
  performedBy?: string;
  source: 'USER' | 'SYSTEM' | 'WEBHOOK';
  previousState?: Record<string, unknown>;
  newState?: Record<string, unknown>;
  reason?: string;
  correlationId: string;
  sequence?: number;
  createdAt: Date;
}
```

Snapshots do destinatário/unidade, do termo, dos protocolos e dos identificadores relevantes devem preservar a história mesmo após alterações cadastrais. Um comprovante não pode depender exclusivamente dos valores atuais dos cadastros.

### Índices mínimos

| Coleção | Índice sugerido |
|---|---|
| `packages` | `{condominiumId:1, protocol:1}` único |
| `packages` | `{condominiumId:1, status:1, receivedAt:-1, _id:-1}` |
| `packages` | `{condominiumId:1, apartmentId:1, status:1, receivedAt:-1}` |
| `packages` | `{condominiumId:1, residentId:1, receivedAt:-1}` |
| `packages` | `{condominiumId:1, trackingCode:1}` conforme consultas |
| `apartments` | `{condominiumId:1, block:1, number:1}` único (normalização consistente) |
| `users` | identificador de login único no escopo escolhido e documentado |
| `residents` | `{condominiumId:1, apartmentId:1, status:1}` e índice de busca normalizada adequado |
| `storage_locations` | `{condominiumId:1, code:1}` único |
| `pickups` | `{condominiumId:1, protocol:1}` único |
| `package_events` | `{condominiumId:1, packageId:1, createdAt:1, _id:1}` |
| `audit_logs` | `{condominiumId:1, createdAt:-1, _id:-1}` e índices para ator/recurso conforme uso |
| `notifications` | `{condominiumId:1, dedupeKey:1}` único |
| `notification_attempts` | `providerMessageId` único parcial, conforme escopo/provedor |
| `outbox_events` | `{status:1, nextAttemptAt:1, leaseUntil:1}` e dedupe de evento |
| `webhook_events` | `{provider:1, dedupeKey:1}` único |
| `idempotency_keys` | `{condominiumId:1, operation:1, actorId:1, key:1}` único |
| `sessions` | índices de lookup, revogação e TTL de expiração apropriados |

Validar índices com consultas reais e `explain`, evitar índices redundantes e busca por regex irrestrita. Identificadores opcionais exigem índices parciais quando necessário. Em produção, criar/alterar índices por scripts versionados, não por inicialização concorrente do ODM. Testar transações em replica set; reusar conexões/pools por instância serverless, com limites adequados ao Atlas.

## 2.8 Invariantes transacionais e idempotência

- Operações de recebimento e retirada aceitam `Idempotency-Key` com escopo de ator/condomínio/operação e fingerprint canônico da entrada. Repetição da mesma chave e payload retorna o mesmo recurso; chave reutilizada com payload diferente resulta em 409. Definir prazo de retenção compatível com reconexão/retry, preservando restrições permanentes de entrega.
- Recebimento: validar unidade/destinatário/mídia, gerar protocolo atômico, persistir pacote, vínculo de mídia, histórico, notificação elegível e outbox na mesma transação.
- Retirada: validar todos os pacotes e recebedor, comprovar que aguardam retirada, criar `Pickup`, atualizar todos os pacotes com predicado de estado/versão, criar eventos e auditoria, cancelar lembretes elegíveis, em uma transação. Qualquer conflito aborta o lote inteiro. Não fazer chamadas HTTP externas dentro de callback transacional que possa sofrer retry.
- Gerar IDs/termos/dados estáveis antes de retries quando necessário. Tratar `TransientTransactionError` e resultado de commit desconhecido conforme driver, usando chave de idempotência para reconciliação.
- A mídia está fora da transação MongoDB: usar reserva/upload verificado, vínculo transacional, estados de asset e reconciliador de órfãos. Não apagar objetos referenciados.
- Estado da notificação é independente do pacote. Não permitir mudança de status do pacote por webhook de WhatsApp.
- Histórico é append-only para operações normais. Correções criam novos eventos e auditoria. Implementar controles de acesso e retenção legal; não prometer imutabilidade absoluta contra administrador da infraestrutura.

## 2.9 Contratos de integração

### Storage

Definir interface do adaptador para autorização de upload, leitura temporária, verificação de metadados/conteúdo, remoção e acesso server-side. Usar bucket privado, object keys não previsíveis, URLs assinadas curtas e limitadas por finalidade. Vincular cada autorização a usuário, condomínio e tipo (`PACKAGE_PHOTO` ou `PICKUP_SIGNATURE`). Validar tamanho, conteúdo real/MIME, limites de dimensões e arquivos malformados; aceitar formatos compatíveis com WhatsApp e interface (por exemplo JPEG/PNG). Tratar HEIC na captura/conversão ou informar claramente a incompatibilidade. Remover EXIF desnecessário. Evitar SVG arbitrário e conteúdo ativo. A leitura da assinatura e da foto exige autorização ao recurso correspondente.

Implementar upload direto para evitar payload excessivo em funções Vercel. Se o provedor não permitir validação de conteúdo no PUT, manter a mídia em estado `PENDING_VERIFICATION` e impedir uso até validação server-side. Política de CORS restrita, expiração de autorização e reconciliação de objetos órfãos.

### WhatsApp

- Usar Graph API oficial em versão suportada e explicitamente configurada.
- Template sugerido `sonetopac_encomenda_recebida`, idioma `pt_BR`, categoria Utility sujeita à classificação/aprovação Meta, cabeçalho `IMAGE`.
- Corpo sugerido: `📦 Sua encomenda chegou! Olá, {{1}}. Recebemos uma encomenda destinada ao apartamento {{2}}. Protocolo: {{3}}. Sua encomenda está disponível para retirada na portaria. Condomínio Soneto.` Personalizar somente dados necessários.
- Enviar mídia privada via upload de mídia da API oficial e referência por ID quando suportado, evitando URL pública permanente. Se link for necessário, usar mecanismo temporário de menor exposição e documentar implicações.
- Enviar apenas a destinatário ativo, vinculado à unidade, telefone normalizado, opt-in válido; revalidar antes da execução. Não enviar automaticamente a todos os moradores do apartamento.
- Fora da janela de atendimento, usar template aprovado conforme políticas vigentes. Registrar origem, data e revogação de autorização. Homologação real em número de teste autorizado.
- `ACCEPTED` = requisição aceita pelo provedor; `SENT`, `DELIVERED`, `READ` dependem de eventos disponíveis. Não exigir webhook de leitura como garantia, pois pode não ser reportado.
- Diferenciar falha temporária comprovada, falha permanente e resultado indeterminado. Timeout após possível aceitação deve resultar em `UNKNOWN` e reconciliação, não retry cego. Não prometer exactly-once de provedor externo.
- `GET` webhook: validar verify token e responder challenge. `POST`: validar `X-Hub-Signature-256` (ou mecanismo vigente), HMAC sobre corpo original, comparação em tempo constante, limite de corpo, deduplicação e tratamento de eventos fora de ordem. Não registrar corpo bruto sensível.

### Outbox, fila e reconciliação

```mermaid
sequenceDiagram
    participant P as Portaria
    participant S as Service
    participant M as MongoDB
    participant Q as Relay/fila durável
    participant W as Worker
    participant A as Meta
    P->>S: POST /packages + idempotency key
    S->>M: Transação (package + event + notification + outbox)
    M-->>S: Commit
    S-->>P: Protocolo e status pendente
    Q->>M: Busca / claim atômico de tarefa
    Q->>W: Entrega durável autenticada
    W->>M: Valida estado, opt-in, lease e dedupe
    W->>A: Upload de mídia + template
    A-->>W: Aceitação / erro / resultado incerto
    W->>M: Persiste tentativa e status
    A->>S: Webhook autenticado
    S->>M: Evento deduplicado e status reconciliado
```

- Selecionar provedor estável e compatível com Vercel, limites de duração, plano e frequência de rotinas; não depender de `setTimeout`, worker residente ou execução sem garantia após resposta HTTP.
- Outbox é fonte persistente; relay/reconciliador recupera falhas entre commit e publicação. Idempotência no consumidor, claims atômicos com lease expirável, token de claim e proteção contra conclusão por worker obsoleto.
- Retry com backoff exponencial, jitter, teto de tentativas e estado terminal/inspeção manual. Respeitar `Retry-After` quando disponível.
- Registrar tentativa e timestamps sem dados secretos. Alertar backlog antigo, falhas permanentes e estado desconhecido.
- Revalidar opt-in, pacote elegível e configuração antes de envio; cancelar lembretes de pacote retirado. Uma notificação já aceita externamente pode não ser recuperável/cancelável, documentar essa limitação.

## 2.10 Segurança e privacidade por desenho

| Controle | Requisito |
|---|---|
| Identidade | Conta individual, senhas protegidas, MFA administrativo, recuperação segura |
| Sessão | Cookies HttpOnly/Secure/SameSite adequados, expiração, revogação server-side e logout |
| RBAC | Validar no servidor em todas as operações e consultas por recurso/condomínio |
| Abuso | Rate limit distribuído quando necessário, proteção de login, upload e ações críticas |
| Validação | Zod, allowlists, proteção contra NoSQL injection, XSS, CSRF e mass assignment |
| Headers | CSP adequada, frame-ancestors, política de referência, HSTS conforme ambiente |
| Storage | Privado; acesso temporário, verificação de vínculo, sem cache público |
| Credenciais | `.env` ignorado pelo Git, secrets na Vercel, rotação, privilégios mínimos |
| Logs | Redação de dados sensíveis, correlação, retenção definida |
| Webhooks/fila | Autenticidade, replay/dedupe, credenciais separadas e autorização de serviço |
| Evidência | SHA-256 calculado no servidor, HMAC/autenticação adicional com chave protegida/versionada, auditoria |
| LGPD | Minimização, finalidade, política de privacidade e retenção, atendimento a titulares e incidentes |
| Backups | Banco e mídias, restauração testada, acesso restrito e retenção definida |

O condomínio deve definir base legal, responsabilidades, retenção de fotos/assinaturas, procedimentos de correção e política de terceiros. Não confundir autorização de WhatsApp (opt-in) com única base legal para todo tratamento. Evitar capturar CPF, documentos e etiquetas com dados excessivos; não coletar biometria adicional. Restringir assinaturas ao comprovante. Garantir que o modo assinatura não permita acesso normal à navegação operacional sem encerrar o fluxo/autenticar conforme necessidade; não alegar que uma PWA controla todo o sistema operacional do dispositivo.

---

# 3. Processo de trabalho, qualidade e recuperação de contexto

## 3.1 Definition of Ready (DoR)

Para cada fase: dependências internas aprovadas ou isolamento explicitamente documentado; requisitos e testes identificados; dados fictícios disponíveis; riscos e recursos externos mapeados; estado do Git conhecido; nenhuma operação destrutiva implícita. Quando bloqueada por dependência externa, distinguir implementação técnica de homologação real.

## 3.2 Definition of Done global (aplicar a todas as fases)

- [ ] Tarefas obrigatórias da fase concluídas e requisitos rastreados.
- [ ] TypeScript strict e `typecheck` aprovados.
- [ ] Lint aprovado, executado separadamente do build.
- [ ] Build de produção aprovado.
- [ ] Testes unitários e integração aplicáveis aprovados.
- [ ] E2E aplicáveis e regressão acumulada aprovados.
- [ ] Cobertura atende limiares cumulativos definidos; nenhum teste crítico desabilitado.
- [ ] Nenhuma vulnerabilidade alta/crítica aplicável sem correção ou disposição formal de falso positivo comprovado.
- [ ] Validações, autorização, concorrência e idempotência aplicáveis implementadas no backend.
- [ ] Loading, erro, estado vazio, confirmação e sucesso tratados na UI.
- [ ] Mobile e acessibilidade testados conforme fase.
- [ ] Nenhum segredo/dado pessoal indevidamente exposto; dados de teste fictícios.
- [ ] Documentação, contratos, migrations e ADRs atualizados.
- [ ] Evidências reais de execução registradas.
- [ ] Relatório da fase e commit de marco registrados, quando Git disponível/autorizado.

Fase 00 pode usar um gate de diagnóstico mínimo se os scripts ainda não existirem; criar a infraestrutura completa na Fase 01. A partir de G1, a regressão automatizada deve se acumular. Itens não aplicáveis precisam de justificativa objetiva, não simplesmente marcação como concluído.

## 3.3 Scripts de desenvolvimento e CI

Adaptar ao gerenciador de pacotes existente; abaixo, exemplos de nomes e comandos com npm.

```bash
npm ci                   # ou instalação congelada equivalente
npm run dev
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:coverage
npm run build
npm run check
```

Criar scripts específicos para seed/testes, migrations/índices, verificação de ambiente sem vazamento e smoke tests. `check` agrega verificações fundamentais; CI executa explicitamente as suites necessárias, incluindo build e lint. Testes de integração em replica set isolado, com nomes de banco protegidos e limpeza restrita ao ambiente de teste. Playwright inicia build/servidor de teste e utiliza adaptadores mockados para serviços externos. Testes reais de integração ficam em suite separada de homologação, desabilitada por padrão e protegida por allowlist.

## 3.4 Artefatos persistentes do agente

Criar e manter:

```text
docs/progress.json
docs/architecture/versions.md
docs/architecture/system.md
docs/adr/0001-*.md
docs/api/openapi.yaml             # ou equivalente
docs/phases/phase-00-report.md ... phase-13-report.md
docs/testing/test-matrix.md
docs/testing/evidence/             # relatórios sanitizados; sem mídia real
docs/operations/runbook.md
docs/operations/deployment.md
docs/operations/rollback.md
docs/operations/privacy-retention.md
docs/operations/user-guide.md
```

`progress.json` deve registrar a realidade, não estimativas fictícias. Exemplo inicial:

```json
{
  "planVersion": "1.0",
  "product": "SonetoPac",
  "currentPhase": "00",
  "lastVerifiedCommit": null,
  "updatedAt": null,
  "phases": [
    {
      "id": "00",
      "gate": "G0",
      "status": "PENDING",
      "tasks": [],
      "tests": [],
      "evidence": [],
      "blockers": [],
      "commit": null
    }
  ]
}
```

Inicializar entradas para as 14 fases e todos os IDs de tarefas/testes deste plano, mantendo status pendente até execução. Para cada teste, registrar comando, ambiente, timestamp, resultado, referência de relatório sanitizado e falhas. Para cada fase, registrar versão/commit e dependências. Pesos de progresso são apenas acompanhamento, não medida de qualidade.

### Relatório de fase

```markdown
# Relatório da fase XX — [nome]

## Objetivo e escopo executado
## Requisitos e tarefas (IDs, status)
## Arquivos alterados
## Dependências e versões
## ADRs e migrations
## Testes novos e regressão
| ID | Comando / ambiente | Resultado | Evidência |
|---|---|---|---|
## Lint, typecheck, build e cobertura reais
## Definition of Done global e específica
## Segurança, privacidade e riscos
## Pendências externas e limitações
## Commit / versão / procedimento de retomada
## Gate: APROVADO / REPROVADO / BLOQUEADO
```

Não escrever `APROVADO` se houver item obrigatório sem evidência. Testes físicos podem ter registro manual assinado pelo responsável, com modelo/versão do dispositivo, navegador, data e resultado, sem dados pessoais.

## 3.5 Git e versionamento

Respeitar convenções existentes; sugerir branches `feat/phase-00-diagnostics` até `feat/phase-13-production`, PRs com CI e `main` protegida. Não apagar modificações do usuário nem forçar rebase/reset. Se não houver acesso ao remoto ou autorização para push, manter commits locais e documentar.

| Versão sugerida | Marco |
|---|---|
| `v0.1.0` | M1 — Fundação e design system |
| `v0.2.0` | M2 — Persistência e autenticação |
| `v0.3.0` | M3 — Cadastros |
| `v0.4.0` | M4 — Recebimento |
| `v0.5.0` | M5 — WhatsApp |
| `v0.6.0` | M6 — Retirada e assinatura |
| `v0.7.0` | M7 — Administração e auditoria |
| `v0.8.0` | PWA (G10) |
| `v0.9.0` | M8 — Operação consolidada |
| `v1.0.0-rc.1` | M9 — Release candidate |
| `v1.0.0` | M10 — Produção homologada |

---

# 4. Roadmap e dependências

| Fase | Objetivo | Gate | Marco | Peso relativo sugerido |
|---|---|---|---|---:|
| 00 | Diagnóstico inicial | G0 | M0 | 5 |
| 01 | Fundação arquitetural | G1 | — | 7 |
| 02 | Design system mobile | G2 | M1 | 5 |
| 03 | Persistência e domínio | G3 | — | 8 |
| 04 | Autenticação e autorização | G4 | M2 | 8 |
| 05 | Cadastros administrativos | G5 | M3 | 7 |
| 06 | Recebimento, câmera e mídia | G6 | M4 | 10 |
| 07 | WhatsApp | G7 | M5 | 12 |
| 08 | Retirada e assinatura | G8 | M6 | 12 |
| 09 | Administração e auditoria | G9 | M7 | 9 |
| 10 | PWA e conexão instável | G10 | — | 6 |
| 11 | Complementos operacionais | G11 | M8 | 4 |
| 12 | Hardening e homologação técnica | G12 | M9 | 5 |
| 13 | Deploy e homologação operacional | G13 | M10 | 2 |

Os pesos somam 100 e são estimativas de complexidade relativa, não cronograma, percentual já executado ou prazo contratado. O progresso homologado é a soma dos pesos dos gates aprovados.

Dependências ordinárias: G0 → G1 → G2 → G3 → G4 → G5 → G6 → G7 → G8 → G9 → G10 → G11 → G12 → G13. A preparação de template Meta, avaliação de storage/fila e agendamento de testes físicos devem começar na Fase 00. A base de acessibilidade, auditoria, segurança e PWA deve ser considerada desde as fases iniciais; a homologação específica ocorre nas fases correspondentes. Aplicar a regra de bloqueios da seção 0.4 para tarefas independentes.

---

# 5. Fases executáveis

## Fase 00 — Diagnóstico e validação inicial

**Dependência:** projeto existente informado. **Gate:** G0. **Marco:** M0. **Objetivo:** tornar a base conhecida, reproduzível e segura sem reinicializar o projeto.

### Tarefas

- [ ] F00-01 — Inspecionar árvore do repositório, `git status`, instruções locais, package manager, `package.json`, lockfile, `tsconfig`, App Router, ESLint e configuração existente.
- [ ] F00-02 — Verificar versões estáveis e compatibilidade em fontes oficiais; registrar versões atuais/alvo, Node.js LTS, motivos de atualizações e limitações. Atualizar somente com segurança, preservando lockfile.
- [ ] F00-03 — Verificar `.gitignore`, arquivos rastreados, histórico de exposição e configuração de secrets sem imprimir valores. Se houver vazamento, interromper ações externas, registrar e solicitar rotação; não reescrever histórico sem autorização.
- [ ] F00-04 — Mapear nomes de variáveis existentes; criar `.env.example` e validação Zod server-only com perfis. Preservar `.env` e distinguir teste/produção.
- [ ] F00-05 — Validar conexão MongoDB com `ping` não destrutivo, configuração de rede, banco alvo, privilégios e suporte a replica set/transações. Não criar/alterar dados reais durante diagnóstico.
- [ ] F00-06 — Validar credenciais/identificadores WhatsApp por chamadas de leitura autorizadas à API oficial; verificar número, WABA, permissões, versão Graph, situação de template e webhook. Não disparar mensagem para moradores. Preparar/submeter template somente se autorizado.
- [ ] F00-07 — Avaliar storage privado, fila durável, rotinas Vercel, plano de hospedagem/Atlas, região, backups e limites. Registrar ADRs com escolhas provisórias e dependências de contratação.
- [ ] F00-08 — Validar instalação congelada, inicialização, build e tratamento de configuração ausente. Registrar diagnóstico inicial.
- [ ] F00-09 — Inicializar controle de progresso, matriz de testes e relatório da fase. Definir ambientes fictícios isolados para as fases seguintes.

### Testes e gate G0

| ID | Teste | Resultado esperado |
|---|---|---|
| F00-T01 | Instalação pelo lockfile | Instalação reproduzível |
| F00-T02 | Inicialização local | Aplicação disponível |
| F00-T03 | Build de produção | Compila sem erro |
| F00-T04 | MongoDB `ping` | Conexão válida, sem escrita real |
| F00-T05 | Autenticação WhatsApp | Credenciais e identificadores confirmados sem envio real |
| F00-T06 | Variável obrigatória ausente | Erro controlado, sem valor de segredo |
| F00-T07 | Inspeção Git | Nenhuma credencial rastreada indevidamente |
| F00-T08 | Bundle cliente | Nenhum segredo exposto |

### DoD específica

- [ ] Estado real, versões e configuração documentados.
- [ ] Build funcional e ambiente reproduzível.
- [ ] MongoDB e WhatsApp validados ou bloqueios externos registrados sem alegar sucesso.
- [ ] `.env` preservado e `.env.example` seguro.
- [ ] Provedores/planos candidatos e decisões pendentes mapeados.
- [ ] Template iniciado quando autorizado; nenhum disparo real indevido.

**M0:** ambiente existente validado. G0 somente aprovado integralmente com validações exigidas; se dependência externa impedir, aplicar seção 0.4.

---

## Fase 01 — Fundação arquitetural e infraestrutura de qualidade

**Dependência:** G0, ressalvadas atividades independentes documentadas. **Gate:** G1.

### Tarefas

- [ ] F01-01 — Ajustar TypeScript strict, imports, alias e convenções; configurar Tailwind, shadcn/ui e dependências estáveis necessárias.
- [ ] F01-02 — Estabelecer estrutura modular, fronteiras cliente/servidor e camadas de services/repositories.
- [ ] F01-03 — Implementar erros de domínio, respostas API, validação Zod, logging estruturado e correlation/request IDs. Redigir dados sensíveis.
- [ ] F01-04 — Implementar cliente HTTP tipado, TanStack Query provider, chaves e políticas de cache/invalidação; exemplos reais de consulta de teste.
- [ ] F01-05 — Configurar Vitest, React Testing Library, Playwright, axe-core e fixtures. Criar scripts de qualidade e relatórios de cobertura.
- [ ] F01-06 — Criar pipeline CI: instalação congelada, lint, typecheck, testes, cobertura, build e relatórios; não usar segredos de produção.
- [ ] F01-07 — Preparar adaptadores/contratos de armazenamento, fila e WhatsApp com simuladores exclusivos de teste; abstrair relógio/IDs quando útil para determinismo.
- [ ] F01-08 — Criar documentação de arquitetura, ADRs, contrato API, health check mínimo e política de segurança inicial.

### Testes e gate G1

| ID | Teste | Resultado esperado |
|---|---|---|
| F01-T01 | Schema Zod válido/inválido | Rejeição correta de dados inválidos |
| F01-T02 | Erro de API | Contrato e status padronizados |
| F01-T03 | Erro inesperado | Sem stack trace/segredo em resposta |
| F01-T04 | TanStack Query | Cache, chaves e invalidação funcionais |
| F01-T05 | Pipeline CI | Verificações executadas e falhas detectáveis |
| F01-T06 | Vitest | Suite descoberta e executada |
| F01-T07 | Playwright | Navegador abre aplicação de teste |
| F01-T08 | Lint/typecheck/build | Aprovação independente |

### DoD específica

- [ ] Arquitetura modular, API e erros padronizados.
- [ ] TanStack Query e ferramentas de testes operacionais.
- [ ] CI reproduzível, sem segredos reais.
- [ ] Logs sanitizados e documentação inicial.
- [ ] Testes G0 aplicáveis e G1 aprovados.

---

## Fase 02 — Design system e experiência mobile first

**Dependência:** G1. **Gate:** G2. **Marco:** M1.

### Tarefas

- [ ] F02-01 — Definir tokens de tipografia, cores, contraste, espaçamentos, raios, foco e estados semânticos; identidade sugerida azul-marinho `#17365A`, sucesso `#16A34A`, atenção `#D97706`, erro `#DC2626` com contraste verificado.
- [ ] F02-02 — Implementar tema claro/escuro, preferência local não sensível e respeito à preferência do sistema.
- [ ] F02-03 — Criar shell da portaria mobile first, navegação inferior, safe-area, header, ações principais “Receber encomenda” e “Registrar retirada”.
- [ ] F02-04 — Criar shell administrativo responsivo com sidebar/menu adaptativo e área para tabelas e indicadores.
- [ ] F02-05 — Implementar componentes compartilhados: botões, inputs, autocomplete, cards, badges semânticos, drawers, diálogos, skeletons, tabelas responsivas, formulários e toasts.
- [ ] F02-06 — Implementar estados vazio, carregando, erro recuperável, offline e confirmação de operação crítica; não usar apenas cor como indicador.
- [ ] F02-07 — Criar layout de login, tela de erro e navegação com teclado/leitores de tela. Protótipos de dados fictícios devem estar restritos a desenvolvimento/testes e ser removidos das rotas operacionais antes de homologação.
- [ ] F02-08 — Testar telas em 320/390 px, tablet, desktop, orientação, teclado virtual, foco e áreas de toque.

### Testes e gate G2

| ID | Teste | Resultado esperado |
|---|---|---|
| F02-T01 | Viewport 320 px | Sem overflow horizontal |
| F02-T02 | Viewport 390 px | Navegação mobile funcional |
| F02-T03 | Tablet | Layout adaptado |
| F02-T04 | Desktop | Layout administrativo adaptado |
| F02-T05 | Tema escuro | Contraste e legibilidade |
| F02-T06 | Teclado e foco | Navegação acessível |
| F02-T07 | Loading/erro/vazio | Renderização correta |
| F02-T08 | Áreas de toque | Controles principais ≥44 px |

### DoD específica

- [ ] Layout da portaria e administrador disponíveis.
- [ ] Design system reutilizável e temas funcionais.
- [ ] Navegação e acessibilidade básica aprovadas.
- [ ] Sem mock operacional apresentado como implementação real.
- [ ] G1 e G2 aprovados.

**M1:** fundação técnica e visual. Versão sugerida `v0.1.0`.

---

## Fase 03 — MongoDB e modelagem do domínio

**Dependência:** G2. **Gate:** G3.

### Tarefas

- [ ] F03-01 — Implementar módulo de conexão MongoDB/Mongoose reutilizável, com pooling e comportamento seguro em serverless/HMR. Evitar conexão nova a cada request.
- [ ] F03-02 — Implementar schemas e DTOs das coleções da seção 2.7, validações, timestamps UTC e snapshots históricos.
- [ ] F03-03 — Implementar repositories com escopo obrigatório de condomínio, filtros permitidos e consultas paginadas.
- [ ] F03-04 — Implementar índices compostos/únicos/parciais e scripts versionados de criação/migration; não usar migrations destrutivas no startup.
- [ ] F03-05 — Implementar geração atômica de protocolos (`SP-AAAA-NNNNNN` sugerido; definir escopo anual/condomínio e comportamento de lacunas), versionamento de registros e idempotência reutilizável.
- [ ] F03-06 — Implementar máquina de estados e contratos de eventos/auditoria append-only; definir transições autorizadas.
- [ ] F03-07 — Implementar utilitários de transação e tratamento de erros/retry; testar replica set real de testes.
- [ ] F03-08 — Criar fixtures/seed repetível e proteção contra execução em produção. Preparar segunda unidade condominial fictícia para isolamento.
- [ ] F03-09 — Validar consultas com `explain`, revisar limites de pool/índices e atualizar diagrama de entidades.

### Testes e gate G3

| ID | Teste | Resultado esperado |
|---|---|---|
| F03-T01 | Inserção válida | Documento persistido |
| F03-T02 | Protocolo duplicado | Índice único impede |
| F03-T03 | Unidade duplicada | Operação rejeitada |
| F03-T04 | Transação interrompida | Rollback integral |
| F03-T05 | Consultas simultâneas | Pool/reutilização funcionais |
| F03-T06 | Isolamento por condomínio | Sem acesso cruzado |
| F03-T07 | Migration repetida | Sem corrupção/duplicidade |
| F03-T08 | Índices/`explain` | Consultas principais eficientes |
| F03-T09 | Seed repetido | Sem duplicidades |
| F03-T10 | Idempotência e fingerprint | Mesmo resultado; payload conflitante retorna 409 |

### DoD específica

- [ ] Schemas, repositories, índices e migrations implementados.
- [ ] Transações em replica set verificadas.
- [ ] Banco de testes comprovadamente isolado.
- [ ] Invariantes do domínio e histórico definidas/testadas.
- [ ] Regressão G0–G3 aplicável aprovada.

---

## Fase 04 — Autenticação, sessões e autorização

**Dependência:** G3. **Gate:** G4. **Marco:** M2.

### Tarefas

- [ ] F04-01 — Escolher solução de autenticação estável após diagnóstico. Implementar Auth.js ou alternativa documentada, sem autenticação improvisada vulnerável. Se Credentials/JWT for usado, incluir verificação server-side de sessão/status/versão para revogação imediata.
- [ ] F04-02 — Implementar login por identificador/e-mail e senha, hash Argon2id com parâmetros validados, senha inicial temporária e fluxo de redefinição seguro. Não criar senha admin padrão no código.
- [ ] F04-03 — Implementar sessões expiradas/revogadas, logout, bloqueio por inatividade configurável e verificação server-side de usuário ativo.
- [ ] F04-04 — Implementar roles `ADMIN`, `CONCIERGE`; guardas de rotas, permissões por ação/campo e escopo de condomínio em services/repositories. `proxy.ts` apenas UX/precheck.
- [ ] F04-05 — Implementar MFA administrativo (por exemplo TOTP com segredo protegido, códigos de recuperação com hash e prevenção de replay conforme solução). Definir onboarding e recuperação segura.
- [ ] F04-06 — Implementar rate limiting de login, erros genéricos contra enumeração, proteção CSRF, cookies, headers e registro sanitizado de acessos.
- [ ] F04-07 — Implementar bootstrap admin por procedimento controlado e revogação ao desativar funcionário; evitar remover/inativar o último administrador sem caminho seguro de recuperação.
- [ ] F04-08 — Implementar login, redirecionamento por perfil e UI de sessão expirada; limpar cache cliente e rascunhos no logout conforme política.

### Matriz de autorização

| Operação | CONCIERGE | ADMIN |
|---|:---:|:---:|
| Registrar/consultar encomendas do próprio condomínio | Sim | Sim |
| Consultar morador necessário à entrega | Sim, campos mínimos | Sim |
| Retirar e registrar ocorrências autorizadas | Sim | Sim |
| Relocalizar encomenda | Sim | Sim |
| Cancelar registro | Não | Sim |
| Alterar moradores/apartamentos/funcionários | Não | Sim |
| Consultar logs administrativos e exportar em massa | Não | Sim |
| Configurar integrações, reenvio controlado | Não | Sim |
| Acessar mídia/comprovante | Sim, se autorizado ao recurso | Sim, se autorizado ao recurso |

### Testes e gate G4

| ID | Teste | Resultado esperado |
|---|---|---|
| F04-T01 | Login válido | Sessão estabelecida |
| F04-T02 | Senha incorreta | Acesso negado |
| F04-T03 | Tentativas repetidas | Rate limiting aplicado |
| F04-T04 | Porteiro navega para admin | Acesso negado |
| F04-T05 | Porteiro chama API admin | 403 |
| F04-T06 | Desativação com sessão ativa | Acesso revogado |
| F04-T07 | Logout | Sessão invalidada |
| F04-T08 | Sessão expirada | Nova autenticação exigida |
| F04-T09 | Token adulterado | Negado |
| F04-T10 | MFA admin | Segundo fator obrigatório e validado |
| F04-T11 | ID de outro condomínio | Nenhum recurso ou dado exposto |
| F04-T12 | Reset de senha | Token expira/uso único e revoga sessão conforme política |

### DoD específica

- [ ] Contas individuais, autenticação, MFA, revogação e RBAC funcionais.
- [ ] Senhas e segredos de MFA protegidos.
- [ ] Sem conta coletiva, senha padrão ou bypass de admin.
- [ ] APIs protegidas independentemente da UI.
- [ ] Regressão G0–G4 aprovada.

**M2:** persistência e controle de acesso. Versão `v0.2.0` sugerida.

---

## Fase 05 — Cadastros administrativos

**Dependência:** G4. **Gate:** G5. **Marco:** M3.

### Tarefas

- [ ] F05-01 — Implementar CRUD de apartamentos/blocos, unicidade, busca, paginação, edição e inativação.
- [ ] F05-02 — Implementar moradores: nome, unidade, tipo, telefone E.164, e-mail opcional, status e relacionamento; vários moradores por unidade.
- [ ] F05-03 — Implementar registro do opt-in de WhatsApp (origem, data, versão do termo, revogação), sem presumir autorização apenas por telefone cadastrado.
- [ ] F05-04 — Implementar funcionários: cadastro, perfil, status, senha inicial segura, recuperação/reset e revogação.
- [ ] F05-05 — Implementar cadastro de prateleiras, armários e posições com código único; impedir inativação silenciosa de posição usada sem política de resolução.
- [ ] F05-06 — Implementar configurações condominiais: nome, fuso, políticas operacionais, opções de terceiros e notificação. Segredos permanecem em environment, não editáveis em claro pela UI.
- [ ] F05-07 — Implementar importação CSV/XLSX de moradores e apartamentos com limites, prévia, validação de linhas, deduplicação, confirmação e relatório de resultado. Sem escrita durante prévia.
- [ ] F05-08 — Implementar telas e APIs com filtros/paginação; DTO mínimo para porteiro (não expor todos os contatos quando não necessários).
- [ ] F05-09 — Auditar operações administrativas, preservar histórico ao inativar usuários/moradores e tratar alterações de unidade/telefone com revalidação de opt-in conforme política.

### Testes e gate G5

| ID | Teste | Resultado esperado |
|---|---|---|
| F05-T01 | Cadastro de apartamento | Unidade disponível |
| F05-T02 | Vários moradores na unidade | Vínculos corretos |
| F05-T03 | Telefone inválido | Rejeitado |
| F05-T04 | Revogação de opt-in | Envio posterior inelegível |
| F05-T05 | Inativação | Histórico preservado |
| F05-T06 | Busca de moradores por unidade | Apenas elegíveis conforme filtro |
| F05-T07 | Importação válida | Registros consistentes |
| F05-T08 | Importação inválida | Erros na prévia, sem escrita indevida |
| F05-T09 | Porteiro tenta editar cadastro | Negado |
| F05-T10 | Mudança de unidade | Vínculo e histórico preservados |

### DoD específica

- [ ] Cadastros e importações funcionais.
- [ ] Opt-in rastreável e revogável.
- [ ] DTOs limitados por perfil, filtros e paginação server-side.
- [ ] Inativação não corrompe registros históricos.
- [ ] Regressão G0–G5 aprovada.

**M3:** cadastros administrativos. Versão `v0.3.0` sugerida.

---

## Fase 06 — Recebimento, câmera e armazenamento de mídia

**Dependência:** G5. **Gate:** G6. **Marco:** M4.

### Tarefas

- [ ] F06-01 — Criar tela “Nova encomenda” mobile: autocomplete de apartamento, lista de moradores ativos, destinatário avulso, dados opcionais, localização e validação.
- [ ] F06-02 — Implementar captura de foto pela câmera traseira (`capture`/API de câmera quando apropriado), fallback galeria, prévia, recaptura, múltiplas fotos e indicação de avaria. Tratar permissão negada e formatos incompatíveis.
- [ ] F06-03 — Implementar compressão/dimensionamento, remoção de EXIF desnecessário e acessibilidade. Definir limites por arquivo e por pacote, verificando compatibilidade com storage/Meta.
- [ ] F06-04 — Implementar adaptador real de storage privado e endpoints de autorização/completar upload; credenciais exclusivamente server-side. Autorizações temporárias, CORS, metadados, tamanho e conteúdo verificados.
- [ ] F06-05 — Implementar acesso privado a mídias vinculadas, rejeição de vínculo alheio, estados de asset, expiração de uploads não vinculados e rotina de limpeza segura.
- [ ] F06-06 — Implementar service de recebimento transacional com protocolo, fotografia, snapshots, evento, auditoria, notificação pendente e outbox quando elegível. Não chamar WhatsApp dentro da transação.
- [ ] F06-07 — Implementar idempotência com fingerprint e persistência do resultado. Desabilitar clique repetido na UI sem depender disso para integridade.
- [ ] F06-08 — Implementar lista de pendências, detalhe da encomenda, busca básica e histórico operacional, filtros e paginação. Mostrar status da notificação separadamente.
- [ ] F06-09 — Implementar edição restrita de campos permitidos, sem alteração direta de status/evidências. Registrar alterações relevantes em histórico e auditoria.
- [ ] F06-10 — Testar recebimento em dispositivo físico e medir tempo de cadastro; integração de notificação pode permanecer desabilitada nesta fase, mas tarefas elegíveis devem estar persistidas sem provocar avalanche indevida ao habilitar produção.

### Contrato do caso de uso

```text
authorize/complete media -> validate ownership/content
POST /api/packages + Idempotency-Key
  -> authenticate + authorize + validate DTO
  -> transaction:
       validate apartment/resident/media scope and status
       allocate protocol atomically
       insert package (AWAITING_PICKUP)
       link verified media assets
       append receipt/availability events and audit
       create notification + outbox if eligible
       persist idempotency result
  -> commit -> 201 (or replay same resource)
```

### Testes e gate G6

| ID | Teste | Resultado esperado |
|---|---|---|
| F06-T01 | Morador cadastrado | Pacote vinculado |
| F06-T02 | Destinatário avulso | Cadastro permitido |
| F06-T03 | Sem foto | Rejeitado |
| F06-T04 | Upload inválido | Rejeitado/quarentena |
| F06-T05 | Clique/requisição duplicada | Uma encomenda |
| F06-T06 | Timeout após commit | Repetição recupera resultado |
| F06-T07 | Falha ao criar evento | Rollback |
| F06-T08 | Leitura de foto não autorizada | Negada |
| F06-T09 | Protocolos simultâneos | Únicos |
| F06-T10 | Câmera em celular real | Captura e prévia funcionais |
| F06-T11 | Asset de outro usuário/condomínio | Vínculo bloqueado |
| F06-T12 | Permissão de câmera negada | Fallback utilizável |
| F06-T13 | Upload órfão | Limpeza sem remover mídia vinculada |

### DoD específica

- [ ] Cadastro completo pelo celular com foto real privada.
- [ ] Protocolo, porteiro, horário e histórico gerados.
- [ ] Destinatário cadastrado e avulso funcionais.
- [ ] Pendências, busca, detalhe e localização disponíveis.
- [ ] Idempotência, transação e acesso à mídia comprovados.
- [ ] Regressão G0–G6 aprovada.

**M4:** portaria registra encomendas. Versão `v0.4.0` sugerida.

---

## Fase 07 — Integração oficial com WhatsApp

**Dependência:** G6. **Gate:** G7. **Marco:** M5.

### Tarefas

- [ ] F07-01 — Confirmar credenciais, Graph API, número institucional, WABA, permissões, template `pt_BR` com imagem e situação de aprovação. Nunca imprimir token.
- [ ] F07-02 — Implementar adaptador de envio oficial, upload/ID de mídia, montagem do template com nome/unidade/protocolo e tratamento sanitizado de resposta.
- [ ] F07-03 — Implementar relay, consumidor durável e rotina de reconciliação de outbox, claims com lease e idempotência interna; respeitar duração e limites da Vercel.
- [ ] F07-04 — Implementar verificação final de morador ativo, vínculo, telefone, opt-in e estado da encomenda. Cancelar envio inelegível e registrar motivo.
- [ ] F07-05 — Implementar estados de notificação e tentativas, backoff/jitter, limites, erro permanente e `UNKNOWN` para resultado indeterminado. Nunca realizar retry cego de resultado incerto.
- [ ] F07-06 — Implementar webhook GET de challenge e POST autenticado por HMAC sobre raw body, dedupe persistente, reconhecimento de estados, processamento fora de ordem e reconciliação de eventos precoces.
- [ ] F07-07 — Implementar consulta de notificações, falhas e retry administrativo controlado. Exibir estado na encomenda sem confundir com retirada.
- [ ] F07-08 — Implementar métricas: backlog, latência, falhas, tentativas e alertas de credencial/template inválido; sem log de número/foto/token em excesso.
- [ ] F07-09 — Construir simulador de API/webhook para CI e teste de falhas; habilitar envio real somente em ambiente autorizado com allowlist de número de teste.
- [ ] F07-10 — Homologar envio real da imagem e texto, recepção e webhooks disponíveis. Registrar identificador sanitizado, evidência e custos/limites confirmados sem divulgar dados de moradores.

### Política de falhas

| Condição | Ação |
|---|---|
| Token inválido/expirado | Suspender integração e alertar admin |
| Template não aprovado/inválido | Bloquear template e registrar bloqueio |
| Destinatário inválido | Falha permanente |
| Revogação de opt-in / inativação / vínculo inválido | Cancelar/ignorar |
| Pacote já retirado | Não enviar aviso de chegada/lembrete pendente |
| 429 ou falha temporária confirmada | Retry limitado com backoff e jitter |
| Timeout ou resposta incerta após possível aceitação | `UNKNOWN`; reconciliar, evitar reenvio automático |
| Lease expirada/worker interrompido | Recuperar com dedupe e análise do estado da tentativa |

### Testes e gate G7

| ID | Teste | Resultado esperado |
|---|---|---|
| F07-T01 | Morador autorizado | Foto + template corretos |
| F07-T02 | Destinatário avulso | Nenhum envio |
| F07-T03 | Morador sem opt-in | Ignorado |
| F07-T04 | Provedor indisponível | Pacote preservado |
| F07-T05 | 429 | Retry controlado |
| F07-T06 | Timeout indeterminado | `UNKNOWN`, sem retry cego |
| F07-T07 | Webhook válido | Estado atualizado |
| F07-T08 | Assinatura inválida | Rejeitada |
| F07-T09 | Webhook duplicado | Sem efeito duplicado |
| F07-T10 | Eventos fora de ordem | Sem regressão indevida de status |
| F07-T11 | Worker interrompido | Recuperação da tarefa |
| F07-T12 | Workers simultâneos | Claim concorrente protegido |
| F07-T13 | Envio real autorizado | Número de teste recebe foto e mensagem |
| F07-T14 | Revogação após enfileiramento | Envio bloqueado antes do dispatch |
| F07-T15 | Falha entre commit e publicação | Reconciliação recupera outbox |

### DoD específica

- [ ] Template Meta aprovado e envio real de imagem homologado.
- [ ] Outbox e fila duráveis, webhooks autenticados e deduplicados.
- [ ] Notificações condicionadas a opt-in e vínculo correto.
- [ ] Falhas não bloqueiam recebimento; retries controlados.
- [ ] CI sem disparos reais; homologação com número autorizado.
- [ ] Regressão G0–G7 aprovada. Template/conta externa pendente implica G7 `BLOCKED`, não aprovação simulada.

**M5:** WhatsApp operacional. Versão `v0.5.0` sugerida.

---

## Fase 08 — Retiradas, assinaturas e comprovantes

**Dependência:** G6 e contratos de notificação definidos; G7 para homologação integrada real. **Gate:** G8. **Marco:** M6.

### Tarefas

- [ ] F08-01 — Implementar busca/seleção de pacotes pendentes e retirada individual ou em lote na mesma unidade, incluindo verificação server-side de elegibilidade.
- [ ] F08-02 — Implementar formulário de recebedor com nome, tipo, vínculo e evidência/justificativa de autorização de terceiro conforme política.
- [ ] F08-03 — Implementar modo de assinatura restrito com protocolos selecionados, termo claro/versionado, Signature Pad, toque, limpar/refazer, orientação paisagem e proteção contra assinatura vazia. Tratar resize sem perder traços inadvertidamente.
- [ ] F08-04 — Persistir assinatura como asset privado verificado, sem dados em cache persistente. Validar conteúdo no servidor e confirmar que pertence à operação.
- [ ] F08-05 — Implementar `POST /api/pickups` transacional e idempotente: todos os pacotes válidos ou nenhum entregue; predicados de estado/versão; criação de comprovante, eventos e auditoria; cancelamento de lembretes pendentes.
- [ ] F08-06 — Implementar integridade do comprovante: conteúdo canônico determinístico, SHA-256 da mídia e dos dados, HMAC/autenticação adicional com chave protegida/versionada, verificação e política de rotação. Não confundir hash simples com prova contra adulteração privilegiada.
- [ ] F08-07 — Implementar detalhe de retirada e comprovante PDF com protocolo, destinatário/unidade, recebedor, lista de pacotes, horário/porteiro, termo e assinatura. Preservar versão emitida e acesso autorizado.
- [ ] F08-08 — Implementar transições de ocorrência, resolução, cancelamento/devolução com motivo, permissão e auditoria; bloquear edição arbitrária de `DELIVERED`.
- [ ] F08-09 — Implementar mensagens claras de conflito/duplicidade, retry idempotente e bloqueio de retirada definitiva sem conexão. Não apresentar sucesso otimista.
- [ ] F08-10 — Homologar assinatura e retirada real simulada com dados fictícios em Android e iOS, incluindo toque, rotação e retorno ao fluxo autenticado.

### Contrato transacional

```text
POST /api/pickups + Idempotency-Key
  -> validate receiver, signature and selected package IDs (unique)
  -> transaction:
       assert all packages in same authorized apartment and AWAITING_PICKUP
       create receipt with immutable snapshots + integrity metadata
       conditional update each package by state/version
       assert updated count == requested count
       append PACKAGE_DELIVERED events and audit
       cancel eligible pending reminders
       persist idempotency result
  -> commit -> confirmed receipt
```

### Testes e gate G8

| ID | Teste | Resultado esperado |
|---|---|---|
| F08-T01 | Retirada individual | Entrega confirmada |
| F08-T02 | Retirada em lote | Todos entregues |
| F08-T03 | Assinatura vazia | Bloqueada |
| F08-T04 | Terceiro autorizado | Nome/tipo/autorização preservados |
| F08-T05 | Pacote já entregue | 409 |
| F08-T06 | Dois porteiros, mesmo pacote | Apenas um confirma |
| F08-T07 | Falha no lote | Rollback integral |
| F08-T08 | Assinatura/comprovante adulterado | Integridade falha |
| F08-T09 | Offline | Entrega definitiva bloqueada |
| F08-T10 | PDF/comprovante | Dados e assinatura corretos |
| F08-T11 | Modo assinatura | Outros dados não expostos |
| F08-T12 | Repetição da requisição | Mesmo comprovante |
| F08-T13 | Lote com unidades diferentes/ID duplicado | Rejeitado |
| F08-T14 | Cancelamento/devolução/ocorrência | Transições válidas e auditadas |

### DoD específica

- [ ] Retirada individual/em lote e assinatura física homologadas.
- [ ] Comprovante íntegro, privado e rastreável.
- [ ] Nenhuma possibilidade conhecida de entrega duplicada/partial commit.
- [ ] Transições críticas auditadas e modo assinatura restrito.
- [ ] Regressão G0–G8 aplicável aprovada; M6 integrado depende de G7 real.

**M6:** ciclo operacional completo. Versão `v0.6.0` sugerida.

---

## Fase 09 — Administração, auditoria e relatórios

**Dependência:** G8 e contratos de G7. **Gate:** G9. **Marco:** M7.

### Tarefas

- [ ] F09-01 — Implementar dashboard administrativo com Recharts, dados reais e filtros: recebidas, entregues, pendentes, incidentes, devoluções, tempo médio, idade de estoque, movimentação por funcionário/unidade e falhas WhatsApp.
- [ ] F09-02 — Implementar aggregations MongoDB e cálculo de métricas com fuso configurado. Distinguir estoque atual de movimentação no período; não inferir estoque simplesmente por recebidas menos entregues no intervalo.
- [ ] F09-03 — Implementar listagem de encomendas com filtros combináveis: período, status, unidade, bloco, destinatário, porteiro, transportadora, localização, status da notificação e idade.
- [ ] F09-04 — Implementar linha do tempo individual com ordem determinística, eventos de recebimento, mídia, localização, notificações, ocorrência e retirada; exibir evidências apenas a perfil autorizado.
- [ ] F09-05 — Implementar auditoria administrativa append-only para mudanças de dados e configurações, autenticação e ações críticas, com DTOs sanitizados e consultas paginadas.
- [ ] F09-06 — Implementar relatórios CSV/XLSX: recebimentos, entregas, pendências, unidade, ocorrências e notificações. Proteger células contra injeção de fórmulas e impor limites de volume.
- [ ] F09-07 — Integrar PDF de comprovante da Fase 08 e, se necessário, processamento assíncrono de exportações grandes com armazenamento privado e expiração.
- [ ] F09-08 — Implementar telas de gestão de falhas, ocorrências, devoluções e cancelamentos com permissões, motivo obrigatório e histórico preservado.
- [ ] F09-09 — Validar consistência de indicadores com fixtures conhecidas, paginação, consultas por índice, acessibilidade e experiência desktop/mobile.

### Testes e gate G9

| ID | Teste | Resultado esperado |
|---|---|---|
| F09-T01 | Indicadores | Valores reconciliados com banco |
| F09-T02 | Filtro de datas/fuso | Intervalo correto, inclusive limites |
| F09-T03 | Filtros combinados | Resultados corretos |
| F09-T04 | Linha do tempo | Ordem determinística |
| F09-T05 | CSV | Conteúdo e proteção contra fórmulas |
| F09-T06 | XLSX | Abre corretamente, sem injeção |
| F09-T07 | PDF | Dados e assinatura corretos |
| F09-T08 | Alteração de auditoria pela UI/API | Bloqueada |
| F09-T09 | Exportação por porteiro | Negada |
| F09-T10 | Grande volume | Paginação/limites funcionais |
| F09-T11 | Acesso cruzado a relatório | Negado |

### DoD específica

- [ ] Dashboard com dados persistidos e métricas definidas.
- [ ] Filtros, paginação e linha do tempo.
- [ ] Auditoria, ocorrências e exportações protegidas.
- [ ] Nenhuma exportação irrestrita de dados pessoais.
- [ ] Regressão G0–G9 aplicável aprovada.

**M7:** administração e rastreabilidade. Versão `v0.7.0` sugerida.

---

## Fase 10 — PWA, instalação e resiliência

**Dependência:** G9. **Gate:** G10.

### Tarefas

- [ ] F10-01 — Criar manifest no App Router com `name: SonetoPac`, `short_name`, `lang: pt-BR`, `start_url`, `scope`, `display: standalone`, cores, ícones 192/512 e maskable. Configurar metadados e ícone para iOS conforme documentação vigente.
- [ ] F10-02 — Criar Service Worker versionado por estratégia compatível com Next.js estável. Cachear apenas assets públicos seguros e fallback offline, evitando cache de APIs autenticadas, RSC personalizado, mídia e assinaturas.
- [ ] F10-03 — Implementar registro/atualização do SW, remoção de caches obsoletos e aviso de atualização sem interromper formulário/assinatura em andamento.
- [ ] F10-04 — Implementar UX de instalação: prompt quando suportado em Android; instruções manuais de adicionar à tela de início no iOS. Não presumir `beforeinstallprompt` universal.
- [ ] F10-05 — Implementar IndexedDB para rascunhos de recebimento e foto temporária, isolados por usuário/condomínio, TTL/limites e indicação de dados não sincronizados. Evitar armazenar assinatura ou sessão/token em claro na persistência local.
- [ ] F10-06 — Implementar detecção de indisponibilidade e sincronização/retry com a mesma chave idempotente após reconexão, incluindo fallback manual; não depender exclusivamente de Background Sync.
- [ ] F10-07 — Implementar limpeza de dados locais no logout/troca de usuário, com aviso sobre rascunhos não enviados; proteção contra visualização por próximo usuário e expiração de rascunhos.
- [ ] F10-08 — Bloquear confirmação definitiva de cadastro/retirada enquanto o servidor não confirmar. Exibir rascunho como rascunho, sem protocolo definitivo até commit.
- [ ] F10-09 — Validar standalone, ícones, safe-area, teclado, câmera, assinatura, rede instável e atualização em Android/iOS físicos, além de navegadores desktop.

### Política de cache

| Recurso | Estratégia |
|---|---|
| JS/CSS/ícones/fontes públicos versionados | Cache controlado e limpeza por versão |
| Fallback offline genérico | Cache controlado |
| APIs autenticadas e HTML/RSC personalizado | Rede, sem cache persistente indiscriminado |
| Fotos/assinaturas | Rede autorizada, sem cache persistente padrão |
| Rascunhos | IndexedDB, expiração, escopo e limpeza |

### Testes e gate G10

| ID | Teste | Resultado esperado |
|---|---|---|
| F10-T01 | Instalação Android | Ícone e abertura standalone |
| F10-T02 | Instalação iOS | Adição à tela de início |
| F10-T03 | Standalone | Interface utilizável sem barra comum |
| F10-T04 | Atualização SW | Atualiza sem perda indevida de operação |
| F10-T05 | Perda de rede | Indicação correta |
| F10-T06 | Cadastro interrompido | Rascunho recuperável |
| F10-T07 | Reconexão | Sincronização idempotente |
| F10-T08 | Retirada offline | Bloqueada |
| F10-T09 | Logout/troca de usuário | Dados anteriores inacessíveis |
| F10-T10 | Inspeção de caches | Nenhum dado sensível indevido |
| F10-T11 | Expiração de rascunho | Limpeza conforme política |

### DoD específica

- [ ] PWA instalada em Android e iOS físicos (ou gate bloqueado até teste real).
- [ ] Manifest, SW, atualização e fallback offline funcionais.
- [ ] Rascunhos preservados e sincronizados sem duplicidade.
- [ ] Cache privado e limpeza por sessão comprovados.
- [ ] Regressão G0–G10 aplicável aprovada.

Versão `v0.8.0` sugerida.

---

## Fase 11 — Recursos operacionais complementares

**Dependência:** G10. **Gate:** G11. **Marco:** M8.

### Tarefas obrigatórias (alta prioridade)

- [ ] F11-01 — Implementar leitor de código de barras pela câmera com biblioteca estável e fallback manual quando API nativa não suportada. Validar entrada e limitar frequência de leitura.
- [ ] F11-02 — Consolidar busca rápida por unidade, bloco, destinatário, protocolo e rastreamento, com debounce, limites e índices adequados.
- [ ] F11-03 — Consolidar locais físicos de armazenamento, relocalização autorizada e evento anterior/novo com ator e horário.

### Tarefas de prioridade média (implementar ou deferir formalmente)

- [ ] F11-04 — Lembretes de retirada configuráveis (por exemplo 1, 3, 7, 15 dias); respeitar template aprovado, opt-in, elegibilidade, idempotência por pacote/tipo/intervalo e custo.
- [ ] F11-05 — Comprovante por WhatsApp via template autorizado, sem link público permanente; consentimento/política apropriados e mídia protegida. Não enviar assinatura a terceiro não autorizado.
- [ ] F11-06 — QR Code interno contendo identificador opaco, sem dados pessoais; leitura requer autenticação e autorização.
- [ ] F11-07 — Inventário físico: comparação entre estoque registrado e encontrado; divergências geram ocorrência/auditoria, não entrega automática.
- [ ] F11-08 — Documentar decisão de implementar/deferir cada recurso médio, critérios de aceitação e efeitos nos custos. Não deferir recursos altos silenciosamente.

### Testes e gate G11

| ID | Teste | Resultado esperado |
|---|---|---|
| F11-T01 | Código de barras válido | Identificado |
| F11-T02 | Câmera indisponível | Entrada manual funcional |
| F11-T03 | Relocalização | Evento preserva origem/destino |
| F11-T04 | Lembrete elegível, se incluído | Tarefa criada |
| F11-T05 | Pacote retirado, se lembretes incluídos | Lembrete não enviado |
| F11-T06 | Rotina repetida, se incluída | Sem duplicidade |
| F11-T07 | QR Code, se incluído | Busca autenticada |
| F11-T08 | Revogação de opt-in | Bloqueia lembretes/avisos futuros |
| F11-T09 | Busca por protocolo/unidade | Resultados corretos |
| F11-T10 | Inventário/comprovante, se incluídos | Fluxo autorizado e auditado |

### DoD específica

- [ ] Recursos de prioridade alta completos.
- [ ] Prioridade média implementada e testada ou formalmente deferida.
- [ ] Nenhuma regressão no recebimento, retirada ou segurança.
- [ ] Regressão G0–G11 aplicável aprovada.

**M8:** PWA e complementos operacionais consolidados. Versão `v0.9.0` sugerida.

---

## Fase 12 — Hardening, desempenho e homologação técnica

**Dependência:** G11 e gates internos anteriores. **Gate:** G12. **Marco:** M9.

### Tarefas

- [ ] F12-01 — Executar suite completa unitária, integração, componentes, E2E, acessibilidade e build. Revisar cobertura por módulo e branches; adicionar cenários faltantes, não alterar critérios para aprovar.
- [ ] F12-02 — Realizar threat model e revisão de segurança: autenticação, RBAC, IDOR, NoSQL injection, XSS, CSRF, uploads, abuso, webhooks/replay, fila, cache, logs, secrets e dependências.
- [ ] F12-03 — Testar concorrência e idempotência sob carga, inclusive dois porteiros tentando retirar o mesmo pacote, lote parcialmente conflitante, retries de transação e workers simultâneos.
- [ ] F12-04 — Executar testes de carga em ambiente isolado com 20 usuários simultâneos e 100 mil encomendas fictícias. Registrar ambiente e percentis; analisar índices e pool. Nunca testar carga em produção sem autorização específica.
- [ ] F12-05 — Medir Core Web Vitals em ambiente representativo e tempo operacional com dispositivo real. Tratar resultados insuficientes e documentar condições/limites.
- [ ] F12-06 — Validar retenção, minimização, exportação e atendimento a solicitações dos titulares conforme política do condomínio; definir procedimentos de exclusão legal e preservação de auditoria adequada. Política não definida é bloqueio para produção.
- [ ] F12-07 — Testar backup e restauração em ambiente isolado, incluindo objetos de mídia e consistência de referências/hashes. Medir RPO/RTO possíveis e documentar plano.
- [ ] F12-08 — Testar falhas de rede, storage, MongoDB, fila e Meta; avaliar alertas de outbox atrasada e resultado incerto.
- [ ] F12-09 — Revisar dependências, aplicar correções, executar secret scanning e verificar bundles/headers/caches. Documentar falso positivo comprovado, não ignorar vulnerabilidades.
- [ ] F12-10 — Gerar relatório de qualidade, matriz RF/RNF/testes, runbook inicial e release candidate. Garantir que todos os gates obrigatórios estejam aprovados ou que o release candidate não seja apresentado como apto enquanto bloqueado.

### Metas de cobertura propostas

| Escopo | Meta mínima |
|---|---:|
| Regras de negócio críticas | 95% linhas e branches relevantes, com cenários críticos completos |
| Services | 90% |
| Autenticação/autorização | 90% |
| Repositories | 85% |
| Global (linhas) | 85% |
| Global (branches) | 80% |
| Cenários críticos de aceitação | 100% dos cenários aplicáveis aprovados |

Definir a métrica exata de cobertura por módulo em `vitest.config` e documentação; não excluir código de negócio para melhorar percentuais. Cobertura não substitui qualidade das asserções ou testes de segurança/concorrência.

### Testes e gate G12

| ID | Teste | Resultado esperado |
|---|---|---|
| F12-T01 | Suite unitária completa | Todos aprovados |
| F12-T02 | Integração completa | Todos aprovados |
| F12-T03 | E2E | Cenários obrigatórios aprovados |
| F12-T04 | Cobertura | Metas atingidas |
| F12-T05 | Dependências | Sem vulnerabilidades altas/críticas aplicáveis pendentes |
| F12-T06 | Secret scanning | Sem exposição |
| F12-T07 | Concorrência | Sem retirada duplicada |
| F12-T08 | Carga/desempenho | Metas verificadas ou reprovação documentada |
| F12-T09 | Restore | Banco/mídia recuperados e consistentes |
| F12-T10 | Acessibilidade | Sem violações críticas e revisão manual |
| F12-T11 | Conectividade/resiliência | Sem corrupção de dados |
| F12-T12 | Logs/caches | Sem exposição indevida |
| F12-T13 | Retenção/privacidade | Política aprovada e mecanismos testados |

### DoD específica

- [ ] Todos os gates obrigatórios anteriores aprovados.
- [ ] Regressão completa e metas de cobertura satisfeitas.
- [ ] Segurança, concorrência, acessibilidade e desempenho validados.
- [ ] Restore comprovado; política de retenção definida e implementada.
- [ ] Release candidate documentado e nenhuma pendência impeditiva.

**M9:** release candidate tecnicamente apto. Versão `v1.0.0-rc.1` sugerida.

---

## Fase 13 — Vercel, homologação operacional e produção

**Dependência:** G12. **Gate:** G13. **Marco:** M10.

### Tarefas

- [ ] F13-01 — Confirmar autorização de publicação, plano Vercel/Atlas/storage/fila e domínio, custos e responsabilidades. Verificar termos do plano de hospedagem para uso institucional; não assumir que Hobby é adequado.
- [ ] F13-02 — Configurar GitHub/Vercel com ambientes Development, Preview e Production isolados, bancos/buckets separados, segredos próprios e privilégios mínimos. Preview não acessa moradores reais.
- [ ] F13-03 — Configurar região próxima ao MongoDB, acesso de rede seguro e limites de conexão. Não abrir acesso irrestrito sem análise de risco/alternativas e autorização.
- [ ] F13-04 — Configurar domínio HTTPS, variáveis na Vercel, storage privado, fila, rotinas de reconciliação, rate limiter e monitoramento. Validar limites de runtime, cron e payload conforme plano.
- [ ] F13-05 — Publicar webhook HTTPS estável, cadastrar verificação na Meta e homologar challenge/assinatura/eventos. Habilitar template e número institucional somente após confirmação.
- [ ] F13-06 — Executar migration/índices versionados em produção após backup e autorização; bootstrap de administrador com credencial segura e MFA. Não importar dados de teste.
- [ ] F13-07 — Executar pipeline preview, smoke tests e homologação com dados fictícios/números autorizados. Validar fluxo inteiro em dispositivos Android e iOS físicos.
- [ ] F13-08 — Configurar backups, monitoramento, alertas de indisponibilidade, falhas WhatsApp, backlog, erros e métricas. Documentar responsável por incidentes e rotação de credenciais.
- [ ] F13-09 — Testar plano de rollback de aplicação, compatibilidade de migrations e recuperação; evitar depender de rollback destrutivo de banco.
- [ ] F13-10 — Realizar homologação operacional com responsável pelo condomínio, orientar instalação PWA, treinar porteiros e administradores e fornecer manual.
- [ ] F13-11 — Liberar produção apenas com autorização e gates aprovados; registrar URL real, versão/commit, ambiente, resultados de smoke tests e pendências residuais não impeditivas. Caso falte acesso, documentar comandos/procedimento e manter `BLOCKED`.

### Ambientes e publicação

| Ambiente | Banco/storage | WhatsApp |
|---|---|---|
| Development | Isolado, dados fictícios | Simulador por padrão |
| CI | Efêmero/isolado, fixtures | Simulador obrigatório |
| Preview/homologação | Separado da produção | Número autorizado de teste |
| Production | Recursos reais, privilégios mínimos | Número institucional e templates aprovados |

```mermaid
flowchart TD
    A[Branch de feature] --> B[PR + CI]
    B --> C[Deploy Preview]
    C --> D[Smoke tests e homologação]
    D --> E{Gates e autorização aprovados?}
    E -->|Não| F[Corrigir ou registrar bloqueio]
    E -->|Sim| G[Merge e deploy Production]
    G --> H[Smoke tests controlados e monitoramento]
    H --> I[Homologação final e tag v1.0.0]
```

### Testes e gate G13

| ID | Teste | Resultado esperado |
|---|---|---|
| F13-T01 | Deploy Preview | Aplicação funcional |
| F13-T02 | Isolamento de ambientes | Banco e storage corretos |
| F13-T03 | Migrations/índices | Estrutura disponível |
| F13-T04 | Upload real autorizado | Arquivo privado armazenado |
| F13-T05 | WhatsApp real | Envio a número autorizado |
| F13-T06 | Webhook público | Eventos válidos processados |
| F13-T07 | Login admin | Acesso seguro e MFA |
| F13-T08 | PWA em domínio final | Instalação física funcional |
| F13-T09 | Receber e retirar | Fluxo ponta a ponta |
| F13-T10 | Monitoramento | Erro de teste controlado detectado |
| F13-T11 | Rollback/restore | Procedimento comprovado sem destruição |
| F13-T12 | Rotinas assíncronas | Backlog processado/reconciliado |
| F13-T13 | Homologação operacional | Aprovação registrada pelo responsável |

### DoD específica

- [ ] Produção HTTPS disponível e autorizada.
- [ ] Ambientes separados; segredos configurados sem exposição.
- [ ] MongoDB, storage, fila e WhatsApp institucional funcionais.
- [ ] PWA instalada nos dispositivos reais da portaria.
- [ ] Backups, alertas, manual, rollback e runbook entregues.
- [ ] Fluxo completo homologado, todos os gates obrigatórios aprovados.

**M10:** SonetoPac v1.0.0 em produção. Não marcar concluído apenas por build local, preview ou simulação de Meta.

---

# 6. Estratégia de testes e matriz cumulativa

## 6.1 Regras

Em cada gate, executar testes novos da fase e testes de regressão de todas as fases anteriores aplicáveis. Os testes reais que dependem de serviços/dispositivos externos devem ser repetidos conforme impacto da mudança e sempre na homologação final. Não confundir teste simulado com real; a suite automatizada pode usar mocks, mas as validações de produção e dispositivos físicos permanecem obrigatórias.

| Gate | Novos testes | Regressão mínima |
|---|---|---|
| G0 | F00 | Base inicial |
| G1 | F01 | F00 aplicável |
| G2 | F02 | F00–F01 |
| G3 | F03 | F00–F02 |
| G4 | F04 | F00–F03 |
| G5 | F05 | F00–F04 |
| G6 | F06 | F00–F05 |
| G7 | F07 | F00–F06 |
| G8 | F08 | F00–F07 |
| G9 | F09 | F00–F08 |
| G10 | F10 | F00–F09 |
| G11 | F11 | F00–F10 |
| G12 | F12 | F00–F11 e E2E completo |
| G13 | F13 | F00–F12 e smoke/homologação final |

## 6.2 Testes por camada

| Camada | Ferramenta | Cobertura |
|---|---|---|
| Schemas/domínio | Vitest + Zod | Limites, estados, regras, falhas |
| Services | Vitest | Casos de uso, idempotência e erros |
| Repositories | Vitest + MongoDB replica set isolado | Índices, transações, isolamento, concorrência |
| UI | React Testing Library | Interações, estados e validação |
| API | Testes HTTP/integração | Contratos, RBAC, autenticação, status |
| WhatsApp/storage/fila | Mocks HTTP, sandbox, homologação real separada | Falhas, retries, autenticidade, mídia |
| Navegador | Playwright | Fluxos completos, Chromium e WebKit; dispositivos reais complementam emulação |
| Acessibilidade | axe-core e revisão manual | Contraste, foco, teclado, leitor de tela, toque |
| Carga | k6/Artillery | Percentis, erros, concorrência e pool |
| Segurança | SAST/dependências/secret scan e casos próprios | Vulnerabilidades, isolamento e exposição |

## 6.3 Dados fictícios

Seed de integração: 2 condomínios, 2 admins, 4 porteiros, 100 apartamentos, 250 moradores, 1.000 encomendas, 30 posições, 500 registros de retirada e 800 notificações (ajustar distribuição para preservar invariantes). O segundo condomínio valida isolamento. Criar seed separado de 100 mil encomendas para carga. Nunca reutilizar mídia/telefone reais; gerar imagens sintéticas e assinaturas fictícias. Usar adaptador WhatsApp fake por padrão, independentemente dos números fictícios.

## 6.4 Cenários E2E obrigatórios

| ID | Cenário | Resultado esperado |
|---|---|---|
| E2E-001 | Admin cadastra apartamento e morador | Registros válidos e auditados |
| E2E-002 | Porteiro registra encomenda com foto | Protocolo, evidência e estado pendente |
| E2E-003 | Morador autorizado recebe aviso | Foto e template corretos; homologação real autorizada |
| E2E-004 | Destinatário não cadastrado | Pacote registrado sem envio automático |
| E2E-005 | Falha WhatsApp | Pacote preservado e falha rastreável |
| E2E-006 | Busca por apartamento | Pacote localizado |
| E2E-007 | Assinatura no celular | Retirada e comprovante íntegros |
| E2E-008 | Terceiro autorizado retira | Recebedor e autorização preservados |
| E2E-009 | Retirada em lote | Todos os pacotes confirmados com um comprovante |
| E2E-010 | Dois porteiros retiram mesmo pacote | Apenas uma entrega |
| E2E-011 | Admin consulta linha do tempo | Histórico completo e ordenado |
| E2E-012 | Admin exporta relatório/comprovante | Arquivos corretos e protegidos |
| E2E-013 | Porteiro tenta acessar admin | Negado na UI e API |
| E2E-014 | Funcionário desativado | Sessão perde acesso |
| E2E-015 | Perda de internet no recebimento | Rascunho recuperável |
| E2E-016 | Reconexão | Cadastro sem duplicidade |
| E2E-017 | PWA Android física | Instala e opera |
| E2E-018 | PWA iOS física | Instala e opera |
| E2E-019 | Webhook repetido/fora de ordem | Histórico e status consistentes |
| E2E-020 | Revogação opt-in | Avisos futuros não enviados |
| E2E-021 | Acesso indevido a foto/assinatura | Bloqueado |
| E2E-022 | Cancelamento | Registro e motivo rastreáveis |
| E2E-023 | Atualização PWA | Fluxos preservados e cache seguro |
| E2E-024 | Restauração de backup | Dados, mídia e comprovantes íntegros |

## 6.5 Cenários impeditivos adicionais

- Acesso por ID de outro condomínio, inclusive exportações e mídia.
- Repetição da chave de idempotência com payload diferente.
- Falha de commit ou de criação de evento sem inconsistência de pacote.
- Foto com extensão válida e conteúdo inválido; asset de outro usuário.
- Timeout WhatsApp após possível aceitação e webhook anterior à persistência da resposta.
- Worker obsoleto após lease, callback de transação repetido e concorrência de lote parcialmente sobreposto.
- Sessão admin sem MFA, sessão revogada, logout com cache local.
- Retirada offline e tentativa de `PATCH` direto de status terminal.
- Assinatura vazia/adulterada e comprovante sem vínculo correto.
- Exportação com texto iniciado por caracteres de fórmula.
- Backup de banco sem objetos correspondentes deve ser identificado como incompleto.

## 6.6 Evidências e critérios de aprovação

Relatórios devem incluir ID de teste, requisito RF/RNF, comando, ambiente, versão/commit, saída resumida real, status e caminho de evidência sanitizada. Para testes de dispositivos, registrar hardware, sistema, navegador, modo instalado e caso. Para desempenho, registrar região, plano, rede, dataset, percentis, erro e concorrência. Um teste não executado é `PENDING`/`BLOCKED`, nunca `PASSED`.

---

# 7. Mapa de telas e experiência de uso

| Área | Tela | Fase |
|---|---|---|
| Autenticação | Login, MFA, troca/reset, sessão expirada | 04 |
| Portaria | Dashboard, ações principais e contadores | 02, 06, 09 |
| Portaria | Nova encomenda, câmera, prévia/upload | 06 |
| Portaria | Pendências, busca, detalhes, linha do tempo | 06, 09, 11 |
| Portaria | Retirada individual/lote | 08 |
| Portaria | Modo assinatura, confirmação e comprovante | 08 |
| Portaria | Ocorrências e relocalização | 08, 11 |
| Portaria | Rascunhos, offline e instalação | 10 |
| Portaria | Meu perfil, logout | 04 |
| Administração | Dashboard e indicadores | 09 |
| Administração | Moradores, apartamentos e importação | 05 |
| Administração | Funcionários e permissões | 05 |
| Administração | Locais de armazenamento | 05, 11 |
| Administração | Todas as encomendas, retiradas, ocorrências | 08–09 |
| Administração | Notificações, tentativas e falhas | 07, 09 |
| Administração | Auditoria, relatórios, configurações | 05, 09 |

### Prioridades de UX

- Portaria: interface com ações principais visíveis, pesquisa rápida, preenchimento mínimo, botões de toque confortáveis, autocomplete de unidade, captura traseira, progresso de upload e confirmação com protocolo.
- Assinatura: termo, pacotes, área ampla de canvas, botão limpar, confirmar somente com assinatura e validação; orientação horizontal quando disponível; sem exposição de outros moradores.
- Administração: tabelas e filtros em desktop, cards/listas compactas no mobile, gráficos acessíveis, datas e status legíveis, exportações controladas.
- Estados: loading, vazio, erro, conflito, acesso negado, offline, integração indisponível e rascunho. Cada estado deve comunicar ação possível sem enganar sobre persistência.

---

# 8. Operação, implantação e manutenção

## 8.1 Runbook mínimo

Documentar procedimentos para iniciar aplicação local, preparar banco de testes, executar migrations e seeds, rodar suites, configurar Vercel, instalar PWA, provisionar admin, cadastrar moradores, aprovar templates, configurar webhook, monitorar fila, diagnosticar falhas, recuperar backup e reverter deploy.

## 8.2 Monitoramento e alarmes

| Sinal | Ação esperada |
|---|---|
| Aumento de erros 5xx | Investigar aplicação e dependências |
| Falhas de login/abuso | Rate limit e análise de segurança |
| Backlog de outbox acima do limite configurado | Alertar e reconciliar |
| Notificação `UNKNOWN` antiga | Análise manual, sem retry indiscriminado |
| Token/template inválido | Suspender envios afetados e notificar administrador |
| Uso de storage/banco elevado | Revisar retenção, limites e capacidade |
| Backup falhou | Alertar, corrigir e validar recuperação |
| Erro de integridade | Preservar evidência e investigar acesso/auditoria |

Definir limites e responsáveis com dados reais na homologação. Não registrar números de telefone completos, conteúdo de assinaturas ou tokens em métricas/alertas. Manter requestId/correlationId e referências internas suficientes para investigar.

## 8.3 Backup, retenção e rollback

- Backups do banco e estratégia de proteção de objetos de mídia com consistência entre referências, versionamento/manifest quando adequado e criptografia/acesso privado.
- Teste periódico de restauração em ambiente isolado; medir RPO/RTO e registrar resultado.
- Migrations forward-compatible quando possível; snapshot antes de alterações sensíveis, rollback de código sem destruir dados produzidos por versão nova.
- Retenção por categoria (cadastro, eventos, imagens, assinatura, logs, tentativas, backups), definida pelo condomínio. Não estabelecer prazo legal inventado. Aplicar exclusão/anônimização autorizada e preservação de trilha necessária.
- Manual de incidentes: identificar, conter, preservar evidências, avaliar impacto, acionar responsável e seguir obrigações legais aplicáveis.

## 8.4 Referências técnicas a conferir durante a implementação

Usar documentação oficial vigente; não fixar versões ou limites de serviços sem verificação. Links de referência:

- Next.js: <https://nextjs.org/docs>
- Next.js PWA: <https://nextjs.org/docs/app/guides/progressive-web-apps>
- React: <https://react.dev/reference/react>
- TypeScript: <https://www.typescriptlang.org/docs/>
- TanStack Query: <https://tanstack.com/query/latest/docs/framework/react/overview>
- MongoDB: <https://www.mongodb.com/docs/>
- Mongoose: <https://mongoosejs.com/docs/>
- Auth.js: <https://authjs.dev/>
- WhatsApp Cloud API: <https://developers.facebook.com/docs/whatsapp/cloud-api/>
- Vercel: <https://vercel.com/docs>
- Playwright: <https://playwright.dev/docs/intro>
- Vitest: <https://vitest.dev/guide/>
- WCAG 2.2: <https://www.w3.org/TR/WCAG22/>
- LGPD (Lei 13.709/2018): <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>

---

# 9. Registro de riscos e decisões pendentes

| Risco | Impacto | Mitigação / responsável |
|---|---|---|
| Credencial Mongo/WhatsApp inválida | Alto | Validar F00, corrigir com responsável, sem sobrescrever segredo |
| Template Meta não aprovado | Alto | Preparar cedo, sandbox e gate bloqueado até homologação |
| Falha/timeout do provedor | Alto | Outbox durável, classificação e reconciliação |
| Entrega duplicada | Crítico | Transação, predicado de estado, idempotência e concorrência |
| Envio à pessoa errada | Crítico | Vínculo, opt-in e validação imediatamente antes do envio |
| Vazamento de foto/assinatura | Crítico | Storage privado, DTOs, cache restrito, autorização por recurso |
| Credencial exposta no Git/log | Crítico | Scan, redação e rotação autorizada |
| Conexão instável | Alto | Rascunhos com expiração, reconexão idempotente, retirada online |
| Limites Vercel/fila/cron | Alto | Confirmar plano e runtime; upload direto, fila durável |
| Excesso de conexões Atlas | Alto | Pool reutilizado, dimensionamento e testes |
| Incompatibilidade iOS | Alto | Testar cedo câmera/assinatura, depois instalação física |
| Conta compartilhada | Alto | Conta individual e revogação |
| Perda ou alteração de evidências | Crítico | Backup/restore, hashes/HMAC e trilha auditável |
| Retenção/base legal indefinida | Alto | Política aprovada antes de produção |
| Biblioteca experimental | Médio/alto | Versões estáveis e ADR |
| Dependências pagas não contratadas | Alto | Estimar custos e solicitar autorização |

### Decisões de implementação propostas, ainda sujeitas à validação

| Decisão | Proposta/default | Momento de confirmação |
|---|---|---|
| Escopo | Um condomínio, `condominiumId` em dados e permissões | F00–F03 |
| Provedores de mídia/fila | S3 compatível privado; fila durável estável compatível com Vercel | F00–F06 |
| Autenticação | Auth.js estável ou equivalente documentado; MFA admin | F00–F04 |
| Assinatura | Manuscrita por toque e comprovante protegido por hash/HMAC | F08 |
| Terceiros | Permitidos somente conforme política explícita do condomínio | F05–F08 |
| Offline | Rascunho de recebimento; não confirmar retirada offline | F10 |
| Exclusão operacional | Cancelamento auditável; retenção/exclusão legal separada | F03, F12 |
| Cobertura/metas de carga | Limiares das seções 1 e 5 | F01, F12 |
| Retenção/base legal | Não definida pelo solicitante; validar com responsável | Antes de G12 |
| Conta/WhatsApp real | Número, template, versão, aprovação e permissões a confirmar | F00, F07 |
| Infraestrutura/planos/domínio | A confirmar e contratar apenas com autorização | F00, F13 |
| Complementos médios | Implementar ou deferir com registro; OCR/portal fora do MVP | F11 |

---

# 10. Checklist final de entrega

## 10.1 Produto v1.0

- [ ] PWA instalada em Android e iOS, mobile first, tema claro/escuro.
- [ ] Login individual, sessões revogáveis, RBAC e MFA administrativo.
- [ ] Cadastros de apartamentos, moradores, funcionários e posições; importação.
- [ ] Recebimento com foto privada, destinatário, unidade, protocolo e porteiro.
- [ ] Envio automático oficial WhatsApp com imagem e “Sua encomenda chegou!”, somente com autorização.
- [ ] Outbox, retries, webhooks e tratamento de falhas sem bloquear recebimento.
- [ ] Consulta de pendências, busca, código de barras e localização física.
- [ ] Retirada individual/em lote, identificação do recebedor e assinatura no celular.
- [ ] Comprovante íntegro, histórico e auditoria.
- [ ] Dashboard e relatórios CSV/XLSX/PDF protegidos.
- [ ] Ocorrências, devolução, cancelamento e relocalização auditáveis.
- [ ] Rascunhos em conexão instável e sincronização idempotente.
- [ ] Segurança, LGPD, backups, restauração, observabilidade e documentação.
- [ ] Deploy Vercel autorizado e homologação operacional comprovada.

## 10.2 Critério de aceitação definitivo

Em dispositivo físico, utilizando ambiente final e dados de homologação autorizados, executar integralmente: instalar a PWA → login individual do porteiro → selecionar apartamento/morador → fotografar pacote → registrar recebimento e obter protocolo → enviar foto e mensagem via WhatsApp ao número autorizado → consultar localização → localizar pacote para retirada → identificar recebedor → assinar na tela → confirmar entrega sem duplicidade → visualizar comprovante e timeline no painel → consultar/exportar/auditar registros autorizados. Aprovação exige todos os gates obrigatórios e os 24 cenários E2E, incluindo os testes reais que não podem ser substituídos por mocks.

## 10.3 Entregáveis finais do agente

- [ ] Código fonte funcional e lockfile reproduzível.
- [ ] Scripts de desenvolvimento, teste, CI, seed fictício e migrations.
- [ ] `.env.example` sem valores sensíveis e guia de configuração.
- [ ] Contratos API, diagrama/arquitetura, modelagem e ADRs.
- [ ] `docs/progress.json` e relatórios das 14 fases com evidências reais.
- [ ] Matriz RF/RNF ↔ testes, relatório de cobertura, segurança, carga e dispositivos.
- [ ] Runbook, política de privacidade/retenção aprovada, manual e rollback.
- [ ] Versão/commit/release e URL de produção verificadas, se implantado.
- [ ] Lista de bloqueios, decisões e funcionalidades médias deferidas, se houver.

## 10.4 Instrução de encerramento

O agente deve responder ao responsável com: funcionalidades efetivamente concluídas, gates aprovados/reprovados/bloqueados, resultados reais dos testes, versão e commit, localização dos relatórios, limitações e próximos passos dependentes de autorização. Não ocultar falhas e não afirmar que o SonetoPac está pronto para produção enquanto houver requisito obrigatório não comprovado.

**Princípio central:** toda encomenda deve permitir determinar quem recebeu, quando chegou, onde foi armazenada, quem foi notificado, quem a retirou e qual evidência comprova a entrega.
