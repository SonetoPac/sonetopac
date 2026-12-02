# Plano de Rollback — SonetoPac

1. **Aplicação (Vercel):** Promova o deployment anterior estável no painel da Vercel (Instant Rollback).
2. **Banco de Dados:** As migrations de índices são forward-compatible. Não execute drop destrutivo de coleções. Em caso de incidente crítico, restaure o snapshot do MongoDB Atlas mantendo consistência com o bucket de mídia.
3. **WhatsApp:** Em caso de erro de template ou credencial, defina `WHATSAPP_ENABLED=false` na Vercel para suspender disparos sem afetar o recebimento na portaria.
