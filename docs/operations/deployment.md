# Guia de Implantação (Vercel + Atlas + Meta) — SonetoPac

1. **Banco de dados:** Configure MongoDB Atlas (M10+ ou replica set) com IP allowlist / PrivateLink e usuário com privilégios mínimos.
2. **Variáveis na Vercel:** Configure todas as chaves de `.env.example` para `Production` e `Preview` separados.
3. **Storage Privado:** Configure bucket S3/R2 privado (`STORAGE_PROVIDER=s3`) com CORS restrito.
4. **WhatsApp Cloud API:** Após obter a chave da Meta:
   - Defina `WHATSAPP_ENABLED=true`, `WHATSAPP_ADAPTER=cloud_api`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
   - Cadastre o webhook `https://<seu-dominio>/api/webhooks/whatsapp` na Meta.
   - Os avisos de chegada e os testes administrativos usam o modelo `pacote` em `pt_BR`, com os parâmetros nomeados `nome` e `codigo`. O teste fica em **Admin → Notificações WhatsApp** e exibe o ID retornado pela Meta ao aceitar a mensagem.
   - Para a versão aprovada com cabeçalho de imagem, configure `WHATSAPP_PACKAGE_HEADER_IMAGE_URL` com a URL HTTPS pública do ícone do SonetoPac. Deixe a variável em branco para um modelo somente de texto.
   - Ao registrar a encomenda, a portaria pode selecionar o morador ou informar o nome completo. O SonetoPac vincula o nome digitado quando encontra um único morador ativo na unidade. Com opt-in e telefone cadastrados, a fila de produção da Vercel dispara o aviso após salvar a encomenda e retenta falhas temporárias.
   - Para acompanhar entrega e leitura, configure `WHATSAPP_APP_SECRET` com o segredo do app da Meta e assine o campo `messages` do webhook. `WHATSAPP_NUMBER` e `WHATSAPP_IDENTIFICATION` são os aliases aceitos para os IDs do número e da conta comercial.
   - Homologue o template `sonetopac_encomenda_recebida` (`pt_BR`, categoria Utility, cabeçalho `IMAGE`).
5. **Bootstrap & Índices:** Execute `npm run db:migrate` e `bootstrap-admin.ts` antes de liberar o acesso.
