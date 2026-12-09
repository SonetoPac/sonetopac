# SonetoPac — Leitura Inteligente de Encomendas (Guia Técnico e Operacional)

## 1. Arquitetura

```
Câmera / Imagem / Leitor USB
  ├─► lib/smart-labels/camera.ts      (MediaStream, lanterna, frame 1600px, keyboard-wedge)
  ├─► lib/smart-labels/barcode.ts     (@zxing/browser lazy-loaded, deduplicação, classificação)
  └─► lib/smart-labels/ocr.ts         (tesseract.js 7.0.0 lazy-loaded em Web Worker, por+eng)
            │
            ▼
  lib/smart-labels/interpreter.ts     (Extração estruturada, remetente vs destinatário, origem)
            │
            ├──► POST /api/residents/match         (Correspondência server-side por condominiumId)
            └──► GET  /api/packages/check-duplicate (Verificação de duplicidade por trackingCode)
            │
            ▼
  app/(portaria)/receber/page.tsx     (Revisão obrigatória pelo operador — nunca auto-registra)
            │
            ▼
  POST /api/packages (Idempotency-Key) ──► Outbox ──► WhatsAppCloudApiAdapter existente
```

## 2. Dependências Adicionadas

- `@zxing/browser` e `@zxing/library`: leitura local de códigos de barras (Code 128, Code 39, EAN-13/8, ITF) e 2D (QR Code, Data Matrix, PDF417), carregadas sob demanda via `import()`.
- `tesseract.js` (`7.0.0`): OCR local em Web Worker (`por+eng`), carregado sob demanda apenas quando o operador inicia a leitura.

## 3. Segurança, Privacidade e LGPD

- **Minimização de dados:** imagens de etiquetas usadas para OCR e texto bruto do OCR são processados exclusivamente no navegador e **não são persistidos** no MongoDB nem enviados a APIs externas de OCR.
- **Conteúdo não confiável:** URLs em QR Codes são classificadas como `url_qr` e ignoradas (nunca abertas); tags HTML e caracteres de controle são removidos por `stripHtmlAndControl`.
- **Autorização e isolamento:** `POST /api/residents/match` e `GET /api/packages/check-duplicate` exigem sessão autenticada (`requireAuth()`) e filtram estritamente por `condominiumId`.
- **Confirmação humana obrigatória:** nenhum código ou correspondência forte registra a encomenda ou dispara WhatsApp automaticamente.

## 4. Feature Flag e Estratégia de Rollback

- **Desativação imediata (sem rollback de código):** definir `NEXT_PUBLIC_SMART_LABELS_ENABLED=false` nas variáveis de ambiente da Vercel e fazer redeploy. O cadastro manual em `/receber` permanece 100% operacional.
- **Rollback de código:** nenhuma migration destrutiva foi introduzida; `git revert` para `5c65317` restaura integralmente o estado anterior sem impacto em dados.

## 5. Guia Rápido para Operadores da Portaria

1. Acesse **Receber Encomenda** (`/receber`).
2. Clique em **Iniciar Leitura** (ou preencha manualmente como antes).
3. Aponte a câmera para o código de barras/QR ou clique em **Fotografar e ler texto (OCR)** / **Selecionar imagem**.
4. Revise os campos preenchidos automaticamente e selecione o morador caso haja ambiguidade.
5. Anexe a foto da encomenda e clique em **Registrar encomenda**.

## 6. Roteiro de Piloto Operacional (M13 — Pendente de Campo)

Para homologação operacional completa, testar **100 etiquetas reais** (Correios, Mercado Livre, Shopee, Amazon, Jadlog, Loggi, Total Express, J&T) em desktop + Android + iOS registrando de forma anonimizada: transportadora, acertos de rastreio/destinatário, ambiguidades, correções manuais e tempo total por encomenda.
