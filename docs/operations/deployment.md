# Guia de Implantação (Vercel + Atlas + Meta) — SonetoPac

1. **Banco de dados:** Configure MongoDB Atlas (M10+ ou replica set) com IP allowlist / PrivateLink e usuário com privilégios mínimos.
2. **Variáveis na Vercel:** Configure todas as chaves de `.env.example` para `Production` e `Preview` separados.
3. **Storage Privado:** Configure bucket S3/R2 privado (`STORAGE_PROVIDER=s3`) com CORS restrito.
4. **WhatsApp Cloud API:** Após obter a chave da Meta:
   - Defina `WHATSAPP_ENABLED=true`, `WHATSAPP_ADAPTER=cloud_api`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
   - Cadastre o webhook `https://<seu-dominio>/api/webhooks/whatsapp` na Meta.
   - Homologue o template `sonetopac_encomenda_recebida` (`pt_BR`, categoria Utility, cabeçalho `IMAGE`).
5. **Bootstrap & Índices:** Execute `npm run db:migrate` e `bootstrap-admin.ts` antes de liberar o acesso.
