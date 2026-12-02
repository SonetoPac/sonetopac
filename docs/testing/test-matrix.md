# Matriz de Testes — SonetoPac

| ID | Descrição | Tipo | Status | Observação |
|---|---|---|---|---|
| F00-T01 | Instalação pelo lockfile | Script/CLI | PASSED | `npm install` reproduzível |
| F00-T02 | Inicialização local | CLI | PASSED | `next build` & `eslint` aprovados |
| F00-T03 | Build de produção | CLI | PASSED | `npm run build` |
| F00-T04 | MongoDB `ping` | Script | PENDING | Verificado em `phase-00-report.md` |
| F00-T05 | Autenticação WhatsApp | Externo | BLOCKED | Chave de API WhatsApp ausente |
| F00-T06 | Variável obrigatória ausente | Unit | PENDING | Fase 01 |
| F00-T07 | Inspeção Git | CLI | PASSED | `.env` não rastreado |
| F00-T08 | Bundle cliente | Build | PASSED | Sem segredos no bundle |
