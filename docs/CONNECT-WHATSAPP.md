# CONNECT-WHATSAPP — parear o número do CEO

Pareamento usa o **pairing code de 8 dígitos** — o CEO digita um código
no app do celular, dispensa câmera e QR. Funciona igual ao QR mas
operacionalmente parece menos com automação.

## Dev local (Codespace ou laptop)

### 1. Preencher `.env.local`

```bash
cp .env.local.example .env.local
```

Editar:

```env
AWS_BEARER_TOKEN_BEDROCK=ABSK...      # chave do social-ai
CEO_WHATSAPP_NUMBER=5511999999999     # E.164 sem o `+`
CEO_PHONE_FOR_PAIRING=5511999999999   # geralmente igual ao de cima
CEO_NAME=Ken                          # opcional
```

### 2. Subir o servidor

```bash
npm install        # se ainda não rodou
npm run dev
```

No log do terminal você verá em sequência:

```
{"ts":...,"kind":"wa","event":"starting","waWebVersion":"2.3000.x"}
{"ts":...,"kind":"wa","event":"pairing_code_ready","code":"ABCD-1234"}
```

(Se você prefere QR em vez de pairing code, deixe `CEO_PHONE_FOR_PAIRING`
vazio. O QR ASCII aparece no terminal quando Baileys emitir o evento.)

### 3. Inserir o código no celular

No celular do CEO:

1. Abrir **WhatsApp** → ⋮ → **Aparelhos conectados**.
2. Tocar em **Vincular um aparelho**.
3. Tocar em **Vincular com número de telefone** (link no rodapé).
4. Digitar o código de 8 caracteres mostrado no terminal.

Você terá ~60s antes do código expirar. Se expirar, reinicie o servidor
(`Ctrl+C` e `npm run dev` de novo) — um código novo é emitido.

### 4. Confirmar conexão

No log você verá:

```
{"ts":...,"kind":"wa","event":"connection","status":"open"}
```

Ou via HTTP:

```bash
curl http://localhost:3000/api/whatsapp/status
# {"state":"open","pairingCode":null}
```

### 5. Testar

De qualquer celular **diferente** do que está pareado (o WhatsApp não
deixa enviar mensagem pra si mesmo), mande "oi" para o número pareado.
Em 1-3s a saudação ARAMIS chega de volta.

Se quiser testar de você mesmo, **mude temporariamente** `CEO_WHATSAPP_NUMBER`
para outro número de teste e mande de lá para o pareado. Lembrando que o
filtro de autorização (`CEO_WHATSAPP_NUMBER`) decide quem pode disparar
o estúdio — não tem relação com o número pareado em si.

## Sessão persistida

A sessão WhatsApp fica em `./data/wa-session/`. Esse diretório é
gitignored (não vai pro repo).

- **Não apagar** entre execuções — você teria que parear de novo.
- Em deploy, montar volume persistente nesse caminho (ver `SETUP-VPS.md`).
- Se o WhatsApp invalidar a sessão (raro, mas acontece se ficar offline
  por dias), o Baileys vai logar `logged_out_permanent` e parar de
  tentar. Apague `./data/wa-session/` e refaça o pareamento.

## Reconexão automática

Se o socket cair (rede instável, etc), Baileys reconecta com backoff
exponencial: 2s, 4s, 8s, 16s, 30s. Máx 5 tentativas — depois para. Você
verá no log `max_reconnect_reached` e precisa reiniciar.

## Stop limpo

Para encerrar:

```bash
Ctrl+C   # mata o npm run dev
```

A sessão fica salva. Quando subir de novo, reconecta silenciosamente
sem precisar parear.

## Desparear (remover sessão)

Se quiser desconectar permanentemente:

1. No celular: WhatsApp → Aparelhos conectados → tocar no item
   "Evolution API,Chrome,..." → **Sair**.
2. Apagar `./data/wa-session/` no servidor.

Pronto. Sem sessão pendurada, sem risco de reconectar mais tarde.
