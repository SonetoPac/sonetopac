# ADR 0002 — Autenticação, Sessões Server-Side, MFA e RBAC

- **Status:** Aceito
- **Data:** 2026-12-02

## Decisão
- Sessões opacas armazenadas com hash SHA-256 na coleção `sessions` do MongoDB, trafegadas em cookie `sonetopac_session` (`HttpOnly`, `SameSite=Lax`, `Secure` em produção).
- Cada requisição autenticada valida: existência da sessão, não expiração, `revokedAt === null`, `user.status === 'ACTIVE'` e `session.sessionVersion === user.sessionVersion`, garantindo revogação imediata em logout, desativação ou reset de senha.
- Administradores (`ADMIN`) possuem suporte obrigatório a MFA TOTP (RFC 6238) com segredo criptografado em AES-256-GCM e códigos de recuperação com hash SHA-256.
- `proxy.ts` realiza apenas redirecionamento otimista de UX e aplica headers de segurança; toda autorização real é executada no servidor (`requireAuth`, `requireAdmin`).
