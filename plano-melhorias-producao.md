# SonetoPac — Plano de Melhorias Pós-Testes em Produção

**Data:** 2026-12-02 • **Ambiente testado:** `https://sonetopac.vercel.app/`

## 1. Resultados Reais dos Testes Autenticados em Produção (`admin`)
- **Login (`POST /api/auth/login`):** `HTTP 200`, redirecionado para `/admin`, sem falso banner *"Sem conexão"*.
- **Admin CRUDs:**
  - `/admin` (Dashboard 7/30/90d): `HTTP 200` (`PASSED`).
  - `/admin/funcionarios` (criar `porteiro.teste`, editar, revogar sessões, excluir): `HTTP 201/200` (`PASSED`).
  - `/admin/apartamentos` (`T - 999`), `/admin/moradores` (`Morador Teste` com opt-in), `/admin/locais` (`TEST-01`), `/admin/configuracoes`, `/admin/notificacoes` (*Processar fila agora*), `/admin/relatorios`: `PASSED`.
- **Portaria:** `/`, `/pendencias`, `/retirar`, `/perfil`: `PASSED`.

## 2. Bugs Encontrados em Produção e Corrigidos
1. **`PUT /api/uploads/local/[token]` retornava `HTTP 500` na Vercel:** `LocalStorageAdapter` tentava gravar em `process.cwd()/.local-storage` (sistema de arquivos read-only na Vercel). Corrigido em [local.adapter.ts](file:///d:/Projetos/sonetopac/integrations/storage/local.adapter.ts) para usar `os.tmpdir()` quando `process.env.VERCEL` estiver ativo. *(Nota: `/tmp` na Vercel é efêmero entre invocações; para produção definitiva é obrigatório configurar S3/R2).*
2. **`/admin/auditoria` e `/admin/encomendas`:** exibiam área em branco quando sem registros. Adicionados `EmptyState` e estado de carregamento.

## 3. Plano de Melhorias Prioritárias (Próximas Sprints)
1. **Storage Privado Durável (`STORAGE_PROVIDER=s3`):** Provisionar bucket S3 ou Cloudflare R2 privado com CORS restrito para persistência definitiva de fotos e assinaturas.
2. **WhatsApp Cloud API (`WHATSAPP_ENABLED=true`):** Configurar credenciais Meta, aprovar template `sonetopac_encomenda_recebida` e homologar webhook HTTPS.
3. **Hardening & Testes:** Executar suite Playwright E2E completa (`tests/e2e/`) e testes físicos em Android/iOS (câmera, assinatura, instalação PWA).
