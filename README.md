# ARAMIS · WhatsApp gateway

Canal WhatsApp do Estúdio ARAMIS — gateway pessoal do CEO.

Não substitui o app web do estúdio (`social-ai`), que continua para
revisão e mockups visuais. Aqui o CEO fala como pensa, recebe a peça
direto no celular.

## Stack

- Next.js 14 (App Router, TypeScript strict)
- Claude via **AWS Bedrock** (`@anthropic-ai/bedrock-sdk`) — Haiku 4.5
  na Entrega 1. Credenciais por `AWS_BEARER_TOKEN_BEDROCK` (modo
  simplificado AWS 2025) ou por `AWS_ACCESS_KEY_ID` clássico.
- WhatsApp via **Baileys** (`@whiskeysockets/baileys`) embedded no
  mesmo processo Next.js. Sem Docker, sem Evolution, sem webhook HTTP.
  Sessão persistida em `./data/wa-session/`.
- Pareamento: **pairing code de 8 dígitos** (não QR), digitado uma vez
  em "WhatsApp → Aparelhos conectados → Vincular com número de telefone".

## Setup local

```bash
cp .env.local.example .env.local   # preencher
npm install
npm run dev
```

No primeiro start o Baileys imprime o pairing code no terminal. Você
digita esse código no app do WhatsApp do celular. Depois disso a sessão
fica salva e reconecta sozinha.

Detalhes do fluxo de pareamento: `docs/CONNECT-WHATSAPP.md`.
Detalhes do deploy: `docs/SETUP-VPS.md`.

## Scripts

| Comando             | O que faz                       |
| ------------------- | ------------------------------- |
| `npm run dev`       | Servidor de desenvolvimento     |
| `npm run typecheck` | TypeScript strict, sem emitir   |
| `npm run build`     | Build de produção               |
| `npm start`         | Servidor de produção            |
| `npm run lint`      | ESLint (config do Next)         |

## Endpoints

- `GET /api/health` → `{ ok: true }`
- `GET /api/whatsapp/status` → `{ state, pairingCode }` — confere se já
  pareou e mostra o código se ainda não.

## Fluxo de mensagens

Toda mensagem do CEO passa por um **roteador de intenções** (Haiku via
tool use) que classifica em uma das categorias:

| Intent | Dispatcher | O que faz |
| --- | --- | --- |
| `saudacao` | `saudacao.ts` | Cumprimenta com Haiku no tom CEO |
| `pergunta` | `pergunta.ts` | Resposta single-shot com Sonnet |
| `ideia` | `ideia.ts` → `interview.ts` | **Inicia entrevista** (até 4 perguntas) capturando plataforma, formato, assunto, contexto, tom, ângulo e se a peça é institucional ARAMIS. Quando completa → roda pipeline e salva delivery. |
| `refinar` | `refinar.ts` | Roda só o agente afetado (`hook`/`copy` → Marina; `visual` → Lucas; `tudo` → pipeline). Usa última delivery como contexto. |
| `backstage` | `backstage.ts` | Envia as entregas individuais (5 mensagens) da última peça |
| `preview` | — | Stub — chega na Entrega 3 (mockup Satori) |

Quando há **entrevista ativa**, a próxima mensagem do CEO é tratada
como resposta (bypassa o classificador de intent até a entrevista
encerrar).

## Voz e Brand Kit

O `lib/brand/aramis.ts` é dividido em dois blocos:

- **`CEO_PRINCIPIOS_UNIVERSAIS`** — sempre injetado. Princípios de
  estilo (frases limpas, sem clichê, hook forte). Soft default,
  overrideáveis se a entrevista pedir tom específico.
- **`BRAND_KIT_ARAMIS`** — injetado SÓ se a entrevista marcou
  `eh_institucional: true` (peça sobre produto/marca/posicionamento).
  Pra reflexões pessoais, opinião, conteúdo geral do CEO, este bloco
  fica fora e o tom vem 100% da entrevista.

Memória persistida em `./data/aramis.db` (SQLite). Schema:
`conversations`, `messages`, `deliveries`, `brief_sessions`.

## Status do projeto

- [x] **Entrega 1 — eco vivo:** saudação ARAMIS via Bedrock Haiku.
- [x] **Entrega 2 — memória + pipeline progressivo:** SQLite +
      roteador de intenções + os 5 especialistas (Helena, Rafael, Marina,
      Lucas, Editor). Refinamento cirúrgico e backstage funcionando.
- [x] **Entrega 2.5 — entrevista pré-pipeline:** o estúdio pergunta
      antes de produzir (até 4 perguntas adaptativas). Captura
      plataforma, formato, assunto, contexto, tom, ângulo. Decide se
      injeta o Brand Kit ARAMIS ou trata como conteúdo pessoal/geral
      do CEO. O tom da peça vem da entrevista, não da marca.
- [ ] Entrega 3 — mockups (Satori → PNG) e preview.
- [ ] Entrega 4 — áudio (Whisper).

## Segurança / privacidade

- Único número autorizado: `CEO_WHATSAPP_NUMBER` (E.164 sem `+`).
- Qualquer outro `from` é ignorado silenciosamente, sem chamar Claude,
  sem logar.
- Logs nunca contêm o conteúdo da mensagem. Só hash truncado do número,
  tamanho da mensagem e duração.
- Erros logam apenas `error.name` e status HTTP, nunca a mensagem crua
  do erro (pode vazar contexto).

## Risco do Baileys

Baileys é um cliente WhatsApp Web por engenharia reversa — não tem
suporte oficial. O WhatsApp **pode** banir números detectados como
automatizados. Mitigações aplicadas:

- Versão sempre alinhada com o protocolo atual via
  `fetchLatestBaileysVersion()`.
- `markOnlineOnConnect: false` (não fica fingindo online).
- Backoff exponencial limitado a 5 tentativas de reconexão.
- Uma resposta por mensagem recebida (sem broadcasts, sem rajadas).
- Sessão persistida — pareamento único, reconexão silenciosa.

Para uso pessoal de baixo volume o risco é baixo, mas não nulo.
