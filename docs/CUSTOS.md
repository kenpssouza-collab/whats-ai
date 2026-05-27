# CUSTOS — ARAMIS WhatsApp gateway

Este documento detalha o custo de cada interação no estúdio. Duas
componentes:

1. **LLM** — chamadas Claude via AWS Bedrock. Estimadas em token-count
   por modelo.
2. **Canal WhatsApp** — hoje Baileys (zero); na hipótese de migrar para
   Cloud API oficial da Meta, custo por categoria de mensagem.

> Câmbio referência neste doc: **US$ 1 ≈ R$ 5,00** (apenas para
> conversão visual). Os preços oficiais são em USD.

---

## 1. Preço unitário dos modelos (Bedrock, USD por 1M tokens)

Valores publicados pela AWS para Claude Bedrock (us-east-1/2, on-demand,
sem reserva de capacidade). Conferir em
<https://aws.amazon.com/bedrock/pricing/> antes de assinar contrato.

| Modelo | ID Bedrock | Input | Cached Read | Output |
|---|---|---:|---:|---:|
| **Haiku 4.5** | `us.anthropic.claude-haiku-4-5-20251001-v1:0` | US$ 1,00 | US$ 0,10 | US$ 5,00 |
| **Sonnet 4.5** | `us.anthropic.claude-sonnet-4-5-20250929-v1:0` | US$ 3,00 | US$ 0,30 | US$ 15,00 |
| **Opus 4.1** | `us.anthropic.claude-opus-4-1-20250805-v1:0` | US$ 15,00 | US$ 1,50 | US$ 75,00 |

**Prompt caching** está ativo no `lib/agents/runner.ts` para os blocos
`CEO_PRINCIPIOS_UNIVERSAIS` e `BRAND_KIT_ARAMIS` (TTL ~5 min). A partir
da 2ª chamada dentro do TTL, esses blocos contam como *cached read* (10%
do preço de input).

---

## 2. Tamanho médio dos prompts neste projeto

Medições aproximadas via contagem de caracteres / 4 (rule-of-thumb para
PT-BR; tokenizador real do Claude tende a 3.5–4.5 chars/token).

| Bloco | Tokens aprox. |
|---|---:|
| `CEO_PRINCIPIOS_UNIVERSAIS` (sempre) | ~250 |
| `BRAND_KIT_ARAMIS` (peça institucional) | ~400 |
| System prompt do roteador de intent | ~350 |
| System prompt do entrevistador | ~600 |
| System prompt da Helena (estratégia) | ~300 |
| System prompt do Rafael (tendências) | ~350 |
| System prompt da Marina (copy) | ~350 |
| System prompt do Lucas (visual) | ~450 |
| System prompt do Editor | ~700 |
| Briefing típico do CEO | ~50–150 |
| Handoff entre agentes (acumula) | +500–800 por estágio |

---

## 3. Custo por tipo de interação

### 3.1. Saudação (`oi`, `bom dia`)

Fluxo: classifyIntent (Haiku) → handleSaudacao → generateGreeting (Haiku).

| Etapa | Modelo | Input | Output | Custo |
|---|---|---:|---:|---:|
| Roteador | Haiku | ~450 | ~50 | $0.00068 |
| Greeter | Haiku | ~500 | ~30 | $0.00065 |

**Total: ~US$ 0,001 por saudação** (~R$ 0,007).
Com cache do Brand Kit: ~US$ 0,0008.

### 3.2. Pergunta avulsa (`qual hashtag pra LinkedIn?`)

Fluxo: classifyIntent (Haiku) → handlePergunta (Sonnet, ~3 parágrafos).

| Etapa | Modelo | Input | Output | Custo |
|---|---|---:|---:|---:|
| Roteador | Haiku | ~450 | ~50 | $0.00068 |
| Resposta | Sonnet | ~700 | ~300 | $0.00660 |

**Total: ~US$ 0,008 por pergunta** (~R$ 0,04).

### 3.3. Ideia → entrevista → peça final (caso mais caro)

Fluxo:
1. classifyIntent (Haiku) → 1× $0.0007
2. progressBrief — entrevistador (Sonnet com tool use), tipicamente 3–4
   chamadas → 4× ($0.005) = $0.020
3. runProgressivePipeline:

| Estágio | Modelo | Input | Output | Custo |
|---|---|---:|---:|---:|
| Estrategista (Helena) | Sonnet | ~1.300 | ~600 | $0.0129 |
| Tendências (Rafael) | Sonnet | ~1.900 | ~700 | $0.0162 |
| Copywriter (Marina) | **Opus** | ~2.600 | ~700 | **$0.0915** |
| Diretor de Arte (Lucas) | Sonnet | ~3.300 | ~700 | $0.0204 |
| Editor (final) | **Opus** | ~5.100 | ~800 | **$0.1365** |

Subtotal pipeline: **~$0,277**.

**Total geral: ~US$ 0,30 por peça completa** (~R$ 1,50).

Variação:
- Sem Brand Kit (peça não-institucional): ~7% mais barato.
- Com cache quente (várias peças em sequência <5 min): ~15% mais barato.
- Brief curto sem entrevista (rara): ~$0,26.

### 3.4. Refinar componente único

#### `muda o hook` / `refaz a copy` (Marina, Opus)

| Etapa | Modelo | Input | Output | Custo |
|---|---|---:|---:|---:|
| Roteador | Haiku | ~450 | ~50 | $0.00068 |
| Marina | Opus | ~2.200 | ~700 | $0.0855 |

**Total: ~US$ 0,09 por refinamento de copy** (~R$ 0,45).

#### `deixa o visual mais escuro` (Lucas, Sonnet)

| Etapa | Modelo | Input | Output | Custo |
|---|---|---:|---:|---:|
| Roteador | Haiku | ~450 | ~50 | $0.00068 |
| Lucas | Sonnet | ~2.200 | ~700 | $0.0171 |

**Total: ~US$ 0,02 por refinamento de visual** (~R$ 0,10).

#### `refaz tudo` (pipeline inteiro de novo)

Idêntico a 3.3 sem a parte da entrevista: **~US$ 0,28** (~R$ 1,40).

### 3.5. Backstage (`manda o bastidor`)

Apenas lê do SQLite e envia 4 mensagens fixas pelo WhatsApp.

**Custo LLM: US$ 0,00.** **Custo canal: 0** (Baileys) ou ainda dentro da
*service window* se Cloud API (ver §5).

---

## 4. Estimativa de uso mensal

Cenário "single-user, CEO em ritmo intenso":

| Interação | Vol./dia | Vol./mês | Custo/un. | Total/mês |
|---|---:|---:|---:|---:|
| Saudação | 5 | 150 | $0.001 | $0.15 |
| Pergunta avulsa | 30 | 900 | $0.008 | $7.20 |
| Ideia completa | 8 | 240 | $0.30 | $72.00 |
| Refinar Marina | 6 | 180 | $0.09 | $16.20 |
| Refinar Lucas | 4 | 120 | $0.02 | $2.40 |
| Refinar tudo | 1 | 30 | $0.28 | $8.40 |
| Backstage | 5 | 150 | $0 | $0 |
| **Total LLM** | | | | **~$106/mês** |

Cenário "single-user moderado" (3 peças/dia, 10 perguntas):

| Interação | Vol./dia | Vol./mês | Total/mês |
|---|---:|---:|---:|
| Saudação | 3 | 90 | $0.09 |
| Pergunta | 10 | 300 | $2.40 |
| Ideia completa | 3 | 90 | $27.00 |
| Refinar Marina | 2 | 60 | $5.40 |
| Refinar Lucas | 2 | 60 | $1.20 |
| **Total LLM** | | | **~$36/mês** |

Cenário "single-user enxuto" (1 peça/dia, 5 perguntas):

| Interação | Vol./mês | Total/mês |
|---|---:|---:|
| Pergunta + saudação | 180 | $1.50 |
| Ideia completa | 30 | $9.00 |
| Refinar (médio) | 30 | $1.70 |
| **Total LLM** | | **~$12/mês** |

---

## 5. WhatsApp Cloud API oficial (Meta)

A partir de **1 de julho de 2025**, a Meta abandonou o modelo de cobrança
por *conversa* (24h) e passou para cobrança **por mensagem de template**,
por categoria. Mensagens de **serviço** (resposta dentro da janela de 24h
aberta por uma mensagem do usuário) são **gratuitas** desde nov/2024.

### Preço por mensagem (Brasil, em USD)

| Categoria | Quando se aplica | Preço (Brasil) |
|---|---|---:|
| **Service** | Resposta do estúdio dentro de 24h após msg do CEO | **US$ 0,00** |
| **Utility** | Notificação transacional iniciada pelo estúdio (ex: "sua peça ficou pronta") | ~US$ 0,008 |
| **Marketing** | Promoção, anúncio iniciado pelo estúdio | ~US$ 0,0625 |
| **Authentication** | OTP / código de verificação | ~US$ 0,006 |
| **Authentication-International** | OTP entre países | ~US$ 0,0315 |

Fonte: <https://developers.facebook.com/docs/whatsapp/pricing/> (verificar
no console *Business Manager → WhatsApp Manager → Insights → Pricing*
antes de orçar — Meta atualiza periodicamente por região).

### Aplicação ao nosso caso

No design atual, **o CEO sempre fala primeiro**. Toda resposta do estúdio
cai na *service window* gratuita. Logo:

| Cenário | Mensagens pagas/mês | Custo canal/mês |
|---|---:|---:|
| Operação atual (CEO inicia tudo) | 0 | **US$ 0,00** |
| Estúdio começa a notificar proativamente (ex: "gerei 1 peça que talvez te interesse") | 30 utility/mês | ~US$ 0,24 |
| Estúdio manda lembretes diários de produção | 30 marketing/mês | ~US$ 1,88 |

**Conclusão:** mesmo migrando para Cloud API oficial, o custo do canal
permanece próximo de zero enquanto o estúdio responder e não iniciar
conversas.

### Custos fixos da Cloud API (Brasil)

- **Conta Meta Business + verificação**: gratuita (entrega CNPJ + comprovante).
- **Número de telefone WhatsApp Business** (você precisa de um número
  dedicado que NÃO esteja em uso no app pessoal):
  - Linha móvel comum (chip): R$ 30–100 setup + R$ 20–50/mês.
  - Número virtual via BSP (Twilio, 360dialog, Gupshup, Zenvia): a partir
    de **US$ 1–5/mês** por número.
- **Hosting do webhook**: pode ser serverless (Vercel free tier, AWS
  Lambda free tier) — efetivamente **US$ 0/mês** em baixo volume.
- **BSP markup** (se usar provedor em vez de integração direta com Meta):
  Twilio cobra US$ 0,005 fixo por mensagem além do preço da Meta;
  360dialog cobra apenas mensalidade plana de ~US$ 49/mês com mensagens
  no preço de custo da Meta; Gupshup tem free tier de 1.000
  mensagens/mês para devs.

### Comparação custo total — Baileys vs Cloud API

Cenário: 3 peças + 10 perguntas + saudação/dia.

| Item | Baileys (hoje) | Cloud API direto (Meta) | Cloud API via Twilio |
|---|---:|---:|---:|
| Canal WhatsApp | $0 | $0 (service window) | $0 + $0.005/msg = ~$1/mês |
| Conta / número | $0 | ~$5/mês (BSP virtual) ou $30/mês (chip) | já incluso no plano |
| Hosting | $0–5 (Railway) | $0 (serverless ok) | $0 |
| LLM | $36 | $36 | $36 |
| **Total** | **~$36–41/mês** | **~$41–66/mês** | **~$37/mês** |

> **Recomendação operacional.** Para uso pessoal do CEO com 1 número,
> **Baileys é financeiramente igual e operacionalmente mais simples**.
> Migrar para Cloud API faz sentido quando: (a) aparecer risco
> regulatório/contratual de usar cliente não-oficial; (b) virar produto
> multi-tenant; (c) precisar iniciar conversas via template; (d) houver
> exigência de SLA da Meta.

---

## 6. Como medir o custo real

Bedrock entrega métricas de uso por modelo em **CloudWatch → Metrics →
Bedrock**. Ative *Model Invocation Logging* (Bedrock Console →
Settings) para gravar request/response em S3 e poder somar tokens reais
por interação.

Sugestão de instrumentação local (não implementada hoje):
- Capturar `usage.input_tokens`, `usage.cache_read_input_tokens`,
  `usage.output_tokens` retornados pelo SDK em cada chamada.
- Salvar numa tabela `usage` no SQLite (`agente`, `modelo`,
  `input_tokens`, `cached`, `output_tokens`, `delivery_id`).
- Consulta diária: custo por peça, por agente, por dia.

Stub de cálculo, para referência (USD por chamada):

```ts
const PRICE = {
  haiku:  { in: 1,  cached: 0.10, out: 5  },
  sonnet: { in: 3,  cached: 0.30, out: 15 },
  opus:   { in: 15, cached: 1.50, out: 75 },
} as const;

function cost(model: keyof typeof PRICE, u: { in: number; cached: number; out: number }) {
  const p = PRICE[model];
  return ((u.in - u.cached) * p.in + u.cached * p.cached + u.out * p.out) / 1_000_000;
}
```

---

## 7. Resumo executivo

- **Hoje (Baileys + Bedrock)**: ~US$ 12–106/mês dependendo do volume,
  praticamente tudo é LLM. Canal é zero.
- **Migrando para Cloud API oficial**: o custo varia ~US$ 0–25 a mais
  por mês (custo do número + markup do BSP). LLM idêntico.
- **Custo por peça final entregue ao CEO: ~US$ 0,30** (~R$ 1,50). É 1–2
  ordens de grandeza menor do que pagar um humano produzindo o mesmo
  briefing, e o tempo cai de horas para ~1 minuto.

Para qualquer decisão de orçamento ou contrato, **reconferir preços
oficiais** em:
- AWS Bedrock: <https://aws.amazon.com/bedrock/pricing/>
- WhatsApp Cloud API: <https://developers.facebook.com/docs/whatsapp/pricing/>
