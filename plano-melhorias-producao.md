# SonetoPac — Plano de Melhorias Pós-Testes em Produção

**Data:** 2026-12-02 • **Ambiente testado:** `https://sonetopac.vercel.app/`

## 1. Resultados Reais dos Testes em Produção
- **`/` → `/login` (`HTTP 200`):** Redirecionamento funcionando e **falso banner "Sem conexão" corrigido** (0 erros de console).
- **`POST /api/auth/login` (`HTTP 503`):** Retornou `"Banco de dados indisponível. Verifique MONGODB_URI e acesso de rede no Atlas."`.
  - **Causa externa:** Na Vercel (Production), `MONGODB_URI` não está configurada ou o **Network Access** do MongoDB Atlas está bloqueando os IPs da Vercel (necessário liberar `0.0.0.0/0` ou configurar PrivateLink).
- **Glitch de UI corrigido:** Na tela `/login`, erros `503` não exibiam alerta inline visível; adicionado bloco `role="alert"` em [app/(auth)/login/page.tsx](file:///d:/Projetos/sonetopac/app/(auth)/login/page.tsx).

## 2. Ações Imediatas para Liberar Produção (Infraestrutura)
1. **Vercel → Settings → Environment Variables (Production):**
   - Configurar `MONGODB_URI`, `MONGODB_DATABASE=sonetopac_dev`, `AUTH_SECRET`, `RECEIPT_INTEGRITY_KEY`, `MFA_ENCRYPTION_KEY`, `QUEUE_SECRET`, `CRON_SECRET`.
2. **MongoDB Atlas → Network Access:**
   - Adicionar `0.0.0.0/0` (ou IPs da Vercel) para permitir conexão das Serverless Functions.
3. **Redeploy na Vercel** e repetir o teste de login com `admin` / `s0n3t0n4t41`.

## 3. Roadmap de Melhorias Contínuas (v2.1+)
- **Storage Durável (S3/R2):** Substituir `STORAGE_PROVIDER=local` por bucket privado S3/Cloudflare R2 (`STORAGE_PROVIDER=s3`) antes de operar fotos/assinaturas reais na Vercel.
- **WhatsApp Cloud API:** Configurar credenciais Meta (`WHATSAPP_ENABLED=true`, `WHATSAPP_ADAPTER=cloud_api`), aprovar template `sonetopac_encomenda_recebida` e homologar webhook HTTPS.
- **Testes E2E & Dispositivos Físicos:** Executar suite Playwright (`tests/e2e/`) e validar câmera, assinatura e instalação PWA em Android e iOS físicos.
