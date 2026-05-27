# ARAMIS · WhatsApp gateway

Canal WhatsApp pessoal do CEO da ARAMIS. O CEO manda uma ideia
("um post pro Instagram sobre quiet luxury") e o estúdio responde com
a peça pronta — estratégia, copy, conceito visual e versão final
editada. Sem app, sem dashboard: só conversa.

Complementa (não substitui) o app web `social-ai`, que continua para
revisão e mockups visuais.

---

## Sumário

1. [Stack](#stack)
2. [Mapa do código](#mapa-do-código)
3. [Fluxo end-to-end de uma mensagem](#fluxo-end-to-end-de-uma-mensagem)
4. [Conexão WhatsApp — como ESTÁ hoje](#conexão-whatsapp--como-está-hoje-baileys)
5. [Conexão WhatsApp — como SERIA o ideal](#conexão-whatsapp--como-seria-o-ideal-cloud-api-oficial)
6. [Setup local](#setup-local)
7. [Como testar pelo celular](#como-testar-pelo-celular)
8. [Como testar pelo terminal (sem WhatsApp)](#como-testar-pelo-terminal-sem-whatsapp)
9. [Endpoints HTTP](#endpoints-http)
10. [Segurança e privacidade](#segurança-e-privacidade)
11. [Custos](#custos) → detalhe em [`docs/CUSTOS.md`](docs/CUSTOS.md)
12. [Status do projeto](#status-do-projeto)

---

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Runtime | Next.js 14 App Router · TypeScript strict | Edge moderno, deploy fácil, tipagem séria |
| LLM | Claude (Haiku 4.5 · Sonnet 4.5 · Opus 4.1) via **AWS Bedrock** | Credenciais já da empresa, modelos por nível de tarefa |
| SDK Claude | `@anthropic-ai/bedrock-sdk` | Cliente oficial, prompt caching nativo |
| WhatsApp | `@whiskeysockets/baileys` 7.0 embedded | Sem servidor extra, sem webhook, pareamento por código |
| Persistência | SQLite via `better-sqlite3` em `./data/aramis.db` | Single-file, zero ops |
| Logs | `pino` (warn) + `console.log` JSON line | Linha JSON por evento, sem PII |

Sessão WhatsApp persistida em `./data/wa-session/`. Banco em `./data/aramis.db`.

---

## Mapa do código

```
app/
  layout.tsx                        Shell HTML mínimo
  page.tsx                          "Serviço ativo" (sem dashboard)
  api/health/route.ts               GET → { ok: true }
  api/whatsapp/status/route.ts      GET → { state, pairingCode } (boota Baileys lazy)

lib/
  ai/
    client.ts                       AnthropicBedrock singleton (lazy)
    models.ts                       IDs dos 3 modelos (Inference Profile us.*)
  brand/
    aramis.ts                       CEO_PRINCIPIOS_UNIVERSAIS (sempre)
                                    + BRAND_KIT_ARAMIS (só se peça institucional)
  whatsapp/
    baileys.ts                      Socket Baileys + handlers + pairing code
                                    singleton via globalThis (sobrevive a HMR)
  messaging/
    handle-incoming.ts              Filtro de autorização + roteamento
    interview/
      interviewer.ts                Entrevistador (Sonnet + tool use)
      format.ts                     BriefSession → string pro pipeline
    dispatchers/
      saudacao.ts                   → greeter Haiku, 1 linha
      pergunta.ts                   → resposta Sonnet single-shot
      ideia.ts                      → abre entrevista (BriefSession)
      interview.ts                  → conduz entrevista até completar / 4 perguntas
                                      e depois dispara o pipeline
      refinar.ts                    → re-roda 1 agente (Marina/Lucas) ou tudo
      backstage.ts                  → lê e re-envia 4 entregas individuais
  router/
    intent.ts                       Classificador de intent (Haiku + tool use)
  agents/
    types.ts                        AgentId, ContentType, ModelKey, AgentEvent
    registry.ts                     Mapa AGENTS = { estrategista, tendencias, copywriter, diretor-arte }
    runner.ts                       streamAgent + runAgent (single-shot)
    orchestrator.ts                 runPipeline = handoff em cadeia → Editor
    editor.ts                       Editor-chefe (Opus) que consolida tudo
    error-messages.ts               Traduz erro técnico → texto pro CEO
    specialists/
      estrategista.ts               Helena (Sonnet) — ângulo + pontos-chave
      tendencias.ts                 Rafael  (Sonnet) — referências + hashtags
      copywriter.ts                 Marina  (Opus)   — legenda final
      diretor-arte.ts               Lucas   (Sonnet) — conceito + prompt de imagem
  orchestrator/
    progressive.ts                  Wrapper que consome o gerador do pipeline
                                    e emite status labels via sendText
  conversation/
    db.ts                           SQLite + migrate (4 tabelas)
    memory.ts                       CRUD: conversations, deliveries, brief_sessions
  greeter/
    aramis-greeter.ts               Saudação Haiku, 1 linha
  brief/
    types.ts                        PLATAFORMAS + formatos válidos por canal
    serialize.ts                    (helper legado do social-ai)

scripts/
  test-greeter.ts                   Testa Haiku via Bedrock sem WhatsApp
  test-pipeline.ts                  Roda pipeline inteiro sem WhatsApp

docs/
  CONNECT-WHATSAPP.md               Passo-a-passo do pairing code
  SETUP-VPS.md                      Deploy Railway / Fly / VPS
  CUSTOS.md                         Matemática por interação + WhatsApp oficial
```

---

## Fluxo end-to-end de uma mensagem

```
CEO no celular
    │
    │ "manda um post pro Instagram sobre quiet luxury"
    ▼
Baileys (WebSocket WA Web) ── messages.upsert ──▶ handleMessage()
    │
    ▼
handleIncoming()  lib/messaging/handle-incoming.ts
    │
    ├─ 1) Filtro de autorização
    │     msg.from === process.env.CEO_WHATSAPP_NUMBER ? ok : ignora silenciosamente
    │
    ├─ 2) Tem entrevista ativa? (SQLite brief_sessions, status="interviewing")
    │     ├─ SIM → progressBrief() → Sonnet decide próxima ação (ask/done)
    │     │         ├─ ask  → sendText(pergunta) e atualiza brief
    │     │         └─ done → runProgressivePipeline()
    │     │
    │     └─ NÃO → classifyIntent()   lib/router/intent.ts
    │                                 (Haiku 4.5 com tool_choice forçado)
    │                                 retorna { kind, ...payload }
    │
    ▼
Switch (intent.kind)
    │
    ├─ "saudacao"  → handleSaudacao  → generateGreeting (Haiku, ~30 tok out)
    ├─ "pergunta"  → handlePergunta  → Sonnet single-shot, ~3 parágrafos
    ├─ "ideia"     → handleIdeia     → startBrief + progressBrief
    │                  (entrevista até 4 perguntas, depois dispara pipeline)
    ├─ "refinar"   → handleRefinar   → runAgent (Marina/Lucas) ou pipeline tudo
    ├─ "backstage" → handleBackstage → 4 sendText com as entregas salvas
    └─ "preview"   → stub (Entrega 3)

PIPELINE (quando ideia ou "refinar tudo")
    │
    ▼ runProgressivePipeline → runPipeline (orchestrator.ts)
    │
    ├─ sendText("Helena pensando no ângulo…")
    │  Helena (Sonnet) → estratégia em Markdown
    │
    ├─ sendText("Rafael conferindo tendências…")
    │  Rafael (Sonnet) → tendências + hashtags (recebe estratégia em handoff)
    │
    ├─ sendText("Marina escrevendo a copy…")
    │  Marina (Opus) → 2 opções de legenda (recebe estratégia + tendências)
    │
    ├─ sendText("Lucas pensando no visual…")
    │  Lucas (Sonnet) → conceito + paleta + prompt MJ (recebe estratégia + copy)
    │
    ├─ sendText("Editor consolidando a peça…")
    │  Editor (Opus) → PEÇA FINAL pronta pra publicar
    │
    ▼ sendText(final) — única mensagem de conteúdo que o CEO vê
       saveDelivery(...) — guarda 5 partes pra backstage/refinar
```

**Detalhes que importam:**

- **Prompt caching ativo.** `CEO_PRINCIPIOS_UNIVERSAIS` e `BRAND_KIT_ARAMIS`
  são marcados com `cache_control: ephemeral` (5 min TTL). A partir da 2ª
  chamada em ~5 min, o input desses blocos custa 10% do preço normal.
- **Modelos por nível.** Haiku decide intents (barato e rápido), Sonnet
  faz pensamento estruturado, Opus faz a copy final e a edição (qualidade
  de voz importa).
- **Brand Kit condicional.** O entrevistador infere `eh_institucional`.
  Se a peça é sobre produto/marca → injeta Brand Kit nos especialistas.
  Se é opinião pessoal/leitura/viagem → fica fora, voz vem da entrevista.
- **Apenas a PEÇA FINAL vai pro CEO.** As entregas individuais ficam
  no SQLite e podem ser pedidas com "manda o bastidor".

---

## Conexão WhatsApp — como ESTÁ hoje (Baileys)

```
┌─────────────────────┐   WebSocket    ┌─────────────────────────┐
│  WhatsApp do CEO    │ ◄────────────► │  Servidor WhatsApp      │
│  (celular)          │                │  (web.whatsapp.com)     │
└─────────────────────┘                └─────────────────────────┘
                                                  ▲
                                                  │ WebSocket
                                                  │ (mesmo canal
                                                  │  do WhatsApp Web)
                                                  ▼
                                       ┌─────────────────────────┐
                                       │  Baileys                │
                                       │  (Next.js / lib)        │
                                       │  ./data/wa-session/     │
                                       │  ./data/aramis.db       │
                                       └─────────────────────────┘
```

**Mecânica.** Baileys é um cliente WhatsApp Web por engenharia reversa.
Abre um WebSocket contra os servidores da Meta usando o **mesmo protocolo
do app WhatsApp Web** do navegador. O pareamento é feito uma vez via
**pairing code de 8 dígitos** (`requestPairingCode(phone)`), digitado no
celular em *Aparelhos conectados → Vincular com número de telefone*.
A sessão (chaves Noise + Signal) fica em `./data/wa-session/` e é
reusada em todos os restarts.

**Vantagens.**
- Zero infra extra: sem webhook, sem reverse proxy, sem Docker, sem BSP.
- Funciona com qualquer número do WhatsApp normal (não precisa de número
  comercial, não precisa aprovação da Meta).
- Custo zero pelo canal (só paga o LLM).
- Setup em 5 minutos.

**Desvantagens / riscos.**
- **Não é oficial.** Termos de serviço da Meta proíbem clientes
  não-autorizados. Risco real de ban se a Meta detectar comportamento
  automatizado — agressivo, alto volume, broadcasts.
- **Vai cair eventualmente.** A Meta atualiza o protocolo do WhatsApp Web
  e o Baileys precisa correr atrás. Mitigado por `fetchLatestBaileysVersion()`.
- **Não escala.** Single-user (1 número pareado por instância). Suporte
  multi-tenant exige cluster de processos com isolamento de sessão.
- **Sem garantia de entrega.** Se a conexão cair entre o Baileys e a Meta,
  mensagens podem se perder; reconexão tem backoff exponencial limitado
  a 5 tentativas, depois para e exige restart manual.
- **Depende de processo de longa duração.** Não roda em Vercel/Cloudflare
  Workers — precisa de Railway/Fly/VPS com `npm start` rodando 24/7.

**Mitigações já aplicadas no código.**
- `markOnlineOnConnect: false` — não fica fingindo presença.
- `syncFullHistory: false` — não baixa histórico antigo (parecido com 1º login real).
- `generateHighQualityLinkPreview: false` — menos chamada extra à API.
- 1 resposta por mensagem recebida (sem rajadas, sem broadcast).
- Versão alinhada via `fetchLatestBaileysVersion()` no boot.
- Backoff exponencial: 2s → 4s → 8s → 16s → 30s, máximo 5 tentativas.
- Filtro estrito por `CEO_WHATSAPP_NUMBER` (qualquer outro número é
  ignorado sem nem logar conteúdo).

> Para uso pessoal e baixo volume (1 conversa, dezenas de mensagens/dia)
> o risco prático é baixo, mas **não é zero**. Quem usar Baileys em
> produção comercial, principalmente com múltiplos clientes ou volume
> alto, deve migrar para a Cloud API oficial.

---

## Conexão WhatsApp — como SERIA o ideal (Cloud API oficial)

O ideal técnico — e o caminho obrigatório se a ARAMIS for usar isso
comercialmente ou conectar outros números — é a **WhatsApp Business
Cloud API** hospedada pela Meta.

```
┌─────────────────────┐                  ┌─────────────────────────┐
│  WhatsApp do CEO    │ ◄──────────────► │  Meta Cloud API         │
│  (celular)          │                  │  (graph.facebook.com)   │
└─────────────────────┘                  └─────────────────────────┘
                                                  ▲   │
                                          HTTPS   │   │ Webhook
                                          (send)  │   │ (receive)
                                                  │   ▼
                                       ┌─────────────────────────┐
                                       │  Next.js                │
                                       │  POST /api/wa/webhook   │
                                       │  POST /api/wa/send      │
                                       └─────────────────────────┘
```

**O que muda na prática.**

| Aspecto | Baileys (hoje) | Cloud API oficial |
|---|---|---|
| Conexão | WebSocket persistente | Webhook HTTP entrada + HTTPS POST saída |
| Identidade | Número pessoal do CEO | Número comercial dedicado (não pode ter WhatsApp normal nele) |
| Aprovação | Nenhuma | Conta Meta Business + verificação de display name |
| Hosting | Precisa processo 24/7 | Pode rodar serverless (Vercel/Lambda funcionam) |
| Resposta passiva | Livre | **Free** dentro de "service window" (24h após msg do usuário) |
| Iniciar conversa | Livre | Só via **template aprovado pela Meta** (paga por categoria) |
| Risco de ban | Médio (não-oficial) | Zero (é o canal oficial) |
| SLA / multi-instância | Não tem | Garantido pela Meta |
| Custo do canal | $0 | $0 dentro de service window; ~US$ 0.006–0.0625 por mensagem de template |

**Caminho técnico para migrar.**

1. **Criar conta no Meta for Developers** → criar app → adicionar produto
   *WhatsApp Business Platform*.
2. **Conta Meta Business verificada** (CNPJ + comprovante endereço; ~3–10 dias).
3. **Cadastrar um número novo** (não pode estar em uso no app normal).
   Existe modo *embedded signup* via BSP (Twilio, 360dialog, Gupshup, Zenvia)
   que evita parte da burocracia em troca de markup no preço.
4. **Substituir `lib/whatsapp/baileys.ts` por dois endpoints HTTP:**
   - `app/api/wa/webhook/route.ts` → recebe POST da Meta com mensagens,
     chama `handleIncoming()` (o resto do código fica idêntico).
   - `lib/whatsapp/cloud-api.ts` → função `sendText(to, text)` faz
     `POST https://graph.facebook.com/v21.0/{PHONE_ID}/messages` com
     bearer token permanente do app.
5. **Templates aprovados** para qualquer mensagem que o estúdio **iniciar**
   (raro neste projeto — o CEO sempre fala primeiro, então quase tudo cai
   em service window gratuito).

A camada de IA (`lib/ai`, `lib/agents`, `lib/orchestrator`, `lib/router`,
`lib/conversation`, dispatchers) **não muda nada** — só troca o transporte.

Veja [`docs/CUSTOS.md`](docs/CUSTOS.md#whatsapp-cloud-api-oficial-meta)
para a tabela de preços da Cloud API (Brasil, modelo *per-message* que
entrou em vigor em julho/2025).

---

## Setup local

```bash
cp .env.local.example .env.local
# editar — preencher AWS_BEARER_TOKEN_BEDROCK e CEO_WHATSAPP_NUMBER
npm install
npm run dev
```

Variáveis obrigatórias:

| Variável | Exemplo | Para que serve |
|---|---|---|
| `AWS_REGION` | `us-east-2` | Região AWS Bedrock (já no .example) |
| `AWS_BEARER_TOKEN_BEDROCK` | `ABSK...` | API key Bedrock (modo simplificado AWS 2025) |
| `CEO_WHATSAPP_NUMBER` | `5511999999999` | E.164 sem `+` — único número autorizado |
| `CEO_PHONE_FOR_PAIRING` | `5511999999999` | Número que vai receber o pairing code (1ª vez) |
| `CEO_NAME` | `Ken` | (opcional) usado pelo greeter |

Scripts disponíveis:

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (HMR) |
| `npm run build` | Build de produção |
| `npm start` | Servidor de produção |
| `npm run typecheck` | TypeScript strict, sem emitir |
| `npm run lint` | ESLint (config do Next) |

Para teste fora do WhatsApp, ver [Como testar pelo terminal](#como-testar-pelo-terminal-sem-whatsapp).

---

## Como testar pelo celular

### 1. Parear (1ª vez apenas)

`npm run dev` no Codespace ou laptop. No terminal vai aparecer:

```
{"ts":...,"kind":"wa","event":"starting","waWebVersion":"2.3000.x"}
{"ts":...,"kind":"wa","event":"pairing_code_ready","code":"ABCD-1234"}
```

No celular do CEO:
1. **WhatsApp** → ⋮ → **Aparelhos conectados** → **Vincular um aparelho**.
2. Tocar em **Vincular com número de telefone** (link no rodapé).
3. Digitar o código de 8 caracteres do terminal.

> O pairing code expira em ~60s. Se perder, `Ctrl+C` e `npm run dev` de
> novo emite um código novo.

Confirme a conexão:

```bash
curl http://localhost:3000/api/whatsapp/status
# {"state":"open","pairingCode":null}
```

### 2. Testar uma saudação

⚠️ **WhatsApp não deixa você mandar mensagem pra você mesmo.** Para testar
sem outro celular:

- **Opção A — outro celular**: peça pra alguém mandar "oi" para o número
  pareado e **mude temporariamente** `CEO_WHATSAPP_NUMBER` no `.env.local`
  para o número de quem mandou. Reinicie `npm run dev`.
- **Opção B — segunda conta WhatsApp Business** no seu próprio celular,
  com outro número. Mesma lógica acima.
- **Opção C — terminal**: ver seção abaixo, dispensa o WhatsApp inteiro.

Em 1–3s a saudação ARAMIS chega de volta no celular que mandou.

### 3. Testar o fluxo completo (entrevista → peça)

Manda do celular autorizado:

```
quero um post pro Instagram sobre quiet luxury
```

O estúdio vai:
1. Identificar como `ideia` (intent).
2. Abrir entrevista — vai perguntar até 4 coisas: tom desejado, ângulo
   pessoal, contexto (lançamento ou evergreen?), e se é institucional ou
   reflexão. Responde no celular como em conversa normal.
3. Mandar `"Beleza, levando pro time agora."`
4. Mandar status labels: `"Helena pensando no ângulo…"`, `"Rafael
   conferindo tendências…"`, etc (5 mensagens).
5. Entregar a **peça final** pronta — legenda + hashtags + conceito
   visual + prompt MJ + dica de engajamento.

Depois experimenta:

```
manda o bastidor          → recebe 4 mensagens com cada entrega individual
muda o hook               → Marina refaz só a copy
deixa o visual mais escuro→ Lucas refaz só o conceito visual
refaz tudo                → pipeline inteiro com a nova direção
qual hashtag pra LinkedIn?→ pergunta avulsa (Sonnet single-shot)
oi                        → saudação Haiku, 1 linha
```

### 4. Diagnóstico se nada chegar

```bash
# Status do socket Baileys
curl http://localhost:3000/api/whatsapp/status

# Status HTTP do app
curl http://localhost:3000/api/health
```

Logs estruturados no terminal:
- `wa.event=connection,status=open` → pareado e pronto.
- `msg_received` → mensagem chegou e passou o filtro.
- (sem `msg_received`) → mensagem chegou mas não é do `CEO_WHATSAPP_NUMBER`.
- `intent` → roteador classificou.
- `msg_replied,durMs=...` → resposta enviada.
- `msg_error` → erro no pipeline (verifica `errorName` + `status`).

---

## Como testar pelo terminal (sem WhatsApp)

Os dois scripts em `scripts/` rodam o pipeline IA sem precisar do
WhatsApp pareado — útil pra validar credenciais Bedrock, ajustar
prompts, ou iterar nos especialistas sem queimar pairing code.

### Saudação isolada (Haiku)

```bash
npx tsx --env-file=.env.local scripts/test-greeter.ts "oi, bom dia"
```

Saída:
```
┌─ Config ──────────────────────────────
│ AWS_REGION       : us-east-2
│ Bearer token     : presente
│ ...
└───────────────────────────────────────

→ chamando Claude Haiku 4.5 via Bedrock...

┌─ Saudação gerada ─────────────────────
│ Bom dia, Ken. O que você está pensando hoje?
└─ 612 ms ───────────────────────────────
```

Custo: ~US$ 0.0006 por execução. Ótimo pra smoke test de credenciais.

### Pipeline inteiro (Sonnet + Opus)

```bash
npx tsx --env-file=.env.local scripts/test-pipeline.ts \
  "um post pro Instagram sobre quiet luxury e por que homens premium estão abandonando logos"
```

Saída (cerca de 40–80s):
```
┌─ Briefing ────────────────────────────
│ um post pro Instagram sobre quiet luxury ...
└───────────────────────────────────────

→ [0s] estrategista: pensando...
✓ estrategista entregou em 12.3s (847 chars)

→ [12.4s] tendencias: pensando...
✓ tendencias entregou em 18.1s (1204 chars)

→ [30.5s] copywriter: pensando...
✓ copywriter entregou em 22.4s (998 chars)
...
┌─ Peça final — 72.8s ─────────────────
│ **Legenda:** O homem que largou os logos não ...
│ **Hashtags:** #quietluxury #alfaiataria ...
│ ...
└───────────────────────────────────────
```

Custo: ~US$ 0.20–0.30 por execução. Reproduz exatamente o pipeline que
roda quando o CEO manda uma ideia pelo WhatsApp.

### Roteador / dispatcher isolados (one-liner)

Não há script pronto, mas dá pra rodar inline:

```bash
npx tsx --env-file=.env.local -e \
  'import("./lib/router/intent").then(m => m.classifyIntent("manda o bastidor")).then(console.log)'
# → { kind: 'backstage', sobre: '...' }
```

### Inspecionar o SQLite

```bash
sqlite3 ./data/aramis.db
> .tables
conversations  messages  deliveries  brief_sessions
> SELECT id, briefing, formato FROM deliveries ORDER BY created_at DESC LIMIT 3;
> SELECT id, status, qa_count, plataforma, formato FROM brief_sessions ORDER BY created_at DESC LIMIT 5;
```

Para resetar memória sem perder o pareamento:
```bash
rm ./data/aramis.db ./data/aramis.db-wal ./data/aramis.db-shm
# próxima execução roda migrate() automaticamente
```

Para desparear e começar do zero (perdendo a sessão WA):
```bash
rm -rf ./data/wa-session/
```

---

## Endpoints HTTP

- `GET /api/health` → `{ ok: true }` — healthcheck simples.
- `GET /api/whatsapp/status` → `{ state, pairingCode }` — também
  **boota o Baileys lazy** na 1ª chamada. Espera até 8s pelo
  pairing code se ainda não pareado.

Não há webhook entrante (Baileys é WebSocket) nem rota pra enviar
mensagem (é interno via `sendText` dos dispatchers).

---

## Segurança e privacidade

- **Único número autorizado**: `CEO_WHATSAPP_NUMBER` (E.164 sem `+`).
  Qualquer outro `from` é ignorado silenciosamente, sem chamar Claude,
  sem logar conteúdo.
- **Logs nunca contêm a mensagem.** Só hash truncado (12 chars) do
  número de origem, tamanho da mensagem em chars e duração em ms.
- **Erros logam só** `error.name` e status HTTP, nunca a mensagem crua
  do erro (pode vazar contexto).
- **Sessão WhatsApp** (`./data/wa-session/`) e **banco** (`./data/aramis.db`)
  são gitignored. Para deploy, ponto de mount de volume persistente.
- **Credenciais Bedrock** vivem só em `.env.local` (gitignored). Em
  produção, secrets manager do host (Railway env vars, etc).
- Em caso de troca de número do CEO ou comprometimento da sessão:
  apagar `./data/wa-session/`, ajustar `CEO_WHATSAPP_NUMBER`, e reparear.

---

## Custos

Resumo (detalhe completo em [`docs/CUSTOS.md`](docs/CUSTOS.md)):

| Interação | Modelos chamados | Custo aproximado |
|---|---|---|
| Saudação ("oi") | Roteador (Haiku) + Greeter (Haiku) | **~US$ 0.001** |
| Pergunta avulsa | Roteador (Haiku) + Sonnet single-shot | **~US$ 0.008** |
| Backstage | nenhum (só lê do SQLite) | **US$ 0.00** |
| Ideia → peça final | Roteador + Entrevista (Sonnet ×4) + Pipeline (Sonnet ×3 + Opus ×2) | **~US$ 0.25–0.35** |
| Refinar hook/copy (Marina) | Roteador + Marina (Opus) | **~US$ 0.08–0.10** |
| Refinar visual (Lucas) | Roteador + Lucas (Sonnet) | **~US$ 0.02–0.03** |
| Refinar tudo | Pipeline inteiro de novo | **~US$ 0.25–0.35** |

WhatsApp via **Baileys (atual)**: **custo zero pelo canal** (não é um
serviço pago, é o protocolo do WhatsApp Web).

WhatsApp via **Cloud API oficial (ideal)**: enquanto o CEO inicia toda
conversa e o estúdio responde dentro da **janela de serviço de 24h**, o
custo do canal continua **zero** desde nov/2024. Templates iniciados
pelo estúdio custam US$ 0.006–0.0625 por mensagem (Brasil). Detalhe em
`docs/CUSTOS.md`.

**Hosting**: Railway free tier (US$ 5 de crédito/mês) cabe em single-user.
VPS DigitalOcean US$ 6/mês ou Hetzner ~€ 4/mês como alternativa.

**Estimativa de uso médio (single-user, ~10 peças/dia + 30 perguntas)**:
- LLM: ~US$ 4–6/mês
- Hosting: ~US$ 0–6/mês
- **Total: ~US$ 5–12/mês** com Baileys; mesmo valor com Cloud API se for
  só resposta em janela de serviço.

---

## Status do projeto

- [x] **Entrega 1** — eco vivo: saudação ARAMIS via Bedrock Haiku.
- [x] **Entrega 2** — memória + pipeline progressivo: SQLite + roteador
      de intenções + os 5 especialistas (Helena, Rafael, Marina, Lucas,
      Editor). Refinamento cirúrgico e backstage funcionando.
- [x] **Entrega 2.5** — entrevista pré-pipeline: o estúdio pergunta
      antes de produzir (até 4 perguntas adaptativas). Captura
      plataforma, formato, assunto, contexto, tom, ângulo. Decide se
      injeta o Brand Kit ARAMIS ou trata como conteúdo pessoal/geral.
- [ ] **Entrega 3** — mockups (Satori → PNG) e preview no chat.
- [ ] **Entrega 4** — áudio entrante (Whisper) → CEO manda áudio em vez
      de texto.
- [ ] **Entrega 5 (eventual)** — migração para Cloud API oficial se
      virar produto multi-tenant.

---

## Documentação detalhada

- [`docs/CONNECT-WHATSAPP.md`](docs/CONNECT-WHATSAPP.md) — passo-a-passo
  do pairing code (dev e prod).
- [`docs/SETUP-VPS.md`](docs/SETUP-VPS.md) — deploy em Railway, Fly,
  VPS.
- [`docs/CUSTOS.md`](docs/CUSTOS.md) — matemática completa por
  interação + tabela WhatsApp Cloud API oficial.
