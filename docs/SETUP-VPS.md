# SETUP — deploy do gateway

Sem Docker, sem Evolution, sem reverse proxy. Apenas Next.js + Baileys
num host que aceite Node.js de longa duração.

## Por que **não** Vercel

Vercel é serverless: cada request roda numa função efêmera. Baileys
mantém um WebSocket persistente com o WhatsApp e precisa de filesystem
para a sessão. Incompatível.

## Host recomendado: Railway

- Free tier US$ 5 de crédito/mês — sobra pra single-user.
- Suporta processos longos (`npm start`).
- Volumes persistentes nativos.

### Passo a passo

1. **Conectar repo no Railway** (railway.app → "New Project" → "Deploy
   from GitHub repo").
2. **Variáveis de ambiente** (mesmas chaves do `.env.local.example`):
   - `AWS_REGION`
   - `AWS_BEARER_TOKEN_BEDROCK`
   - `CEO_WHATSAPP_NUMBER`
   - `CEO_PHONE_FOR_PAIRING`
   - `CEO_NAME` (opcional)
3. **Volume persistente** apontando para `/app/data` — guarda
   `wa-session/` (sessão WhatsApp) e, na Entrega 2, o SQLite.
4. **Start command**: `npm start` (o `npm run build` roda automático).
5. Após primeiro deploy, abrir os logs em tempo real e procurar pela
   linha `pairing_code_ready` com o código de 8 caracteres.
6. Digitar o código no WhatsApp do celular (passo a passo em
   `CONNECT-WHATSAPP.md`).

## Alternativas

- **Fly.io** — também aceita Baileys. Free tier limitado, mas roda.
  Precisa criar volume Fly e montar em `/app/data`.
- **VPS próprio** (DigitalOcean US$ 6, Hetzner ~€ 4) — Ubuntu + nvm +
  systemd. `pm2` para gerenciar o processo. Mais setup, mais controle.
- **Tunnel a partir do seu laptop** — `ngrok http 3000` ou Cloudflare
  Tunnel apontando pra `npm run dev`. **Só pra teste**: laptop dormiu,
  WhatsApp para de receber.

## Custos

| Item | Custo |
|---|---|
| Railway | US$ 0–5/mês (single-user cabe no free tier) |
| Bedrock (Claude Haiku) | US$ 1 / 1M tokens input · US$ 5 / 1M output. Saudação ≈ 200 tokens → US$ 0.001 por mensagem. |
| Total esperado | **US$ 0–10/mês** dependendo do volume. |

## Backup da sessão

A sessão WhatsApp em `wa-session/` é um conjunto de arquivos pequenos
(chaves, contadores). Se o volume Railway cair:

- Você terá que reparear (5 minutos).
- Não há perda de dados de conversa — toda a memória vai pro SQLite na
  Entrega 2, em outra parte do volume.

Para paranoia: snapshot manual do diretório via Railway CLI uma vez por
semana é suficiente.

## Monitoramento mínimo

Logs estruturados em JSON line via `console.log`. No Railway, basta
deixar a aba "Deployments → Logs" aberta. Eventos relevantes:

- `wa.event=starting` — boot do Baileys.
- `wa.event=connection,status=open` — pareado e pronto.
- `wa.event=logged_out_permanent` — sessão invalidada (raro, exige
  reparear).
- `msg_received` / `msg_replied` / `msg_error` — pipeline da mensagem.
