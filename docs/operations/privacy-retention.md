# Privacidade, LGPD e Retenção — SonetoPac

- **Minimização:** Coleta apenas dados necessários (nome, unidade, telefone E.164 quando autorizado para WhatsApp, foto da encomenda e assinatura no ato da retirada). Não coleta CPF ou biometria adicional.
- **Armazenamento Privado:** Fotos e assinaturas ficam em storage privado, servidas apenas via `/api/media/[id]` autenticado com `Cache-Control: private, no-store`.
- **Opt-in WhatsApp:** Rastreável com data, origem e versão do termo; revogável a qualquer momento.
- **Retenção:** Prazos de retenção devem ser formalmente aprovados pela administração do condomínio antes da entrada em produção.
