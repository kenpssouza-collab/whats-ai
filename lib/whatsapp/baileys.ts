import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type ConnectionState,
  type WAMessage,
  type WASocket,
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";

import { handleIncoming } from "@/lib/messaging/handle-incoming";

const SESSION_DIR = "./data/wa-session";
const MAX_RECONNECT = 5;

interface BaileysState {
  sock: WASocket | null;
  status: "idle" | "connecting" | "open" | "close";
  reconnectAttempts: number;
  pairingCode: string | null;
}

// Singleton via globalThis para sobreviver ao HMR do Next dev server.
const g = globalThis as unknown as { __aramisBaileys?: BaileysState };
if (!g.__aramisBaileys) {
  g.__aramisBaileys = {
    sock: null,
    status: "idle",
    reconnectAttempts: 0,
    pairingCode: null,
  };
}
const state: BaileysState = g.__aramisBaileys;

function log(event: Record<string, unknown>): void {
  console.log(JSON.stringify({ ts: Date.now(), kind: "wa", ...event }));
}

export async function start(): Promise<void> {
  if (state.status === "connecting" || state.status === "open") {
    log({ event: "start_skipped", status: state.status });
    return;
  }
  state.status = "connecting";

  // `useMultiFileAuthState` cria o diretório recursivamente se não existir.
  const { state: authState, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
  const { version } = await fetchLatestBaileysVersion();
  log({ event: "starting", waWebVersion: version.join(".") });

  const sock = makeWASocket({
    auth: authState,
    version,
    logger: pino({ level: "warn" }),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
  });
  state.sock = sock;

  sock.ev.on("creds.update", saveCreds);
  sock.ev.on("connection.update", handleConnectionUpdate);
  sock.ev.on("messages.upsert", ({ messages, type }) => {
    if (type !== "notify") return;
    for (const m of messages) {
      void handleMessage(m);
    }
  });

  // Primeira execução: solicitar pairing code se o CEO informou o número.
  if (!sock.authState.creds.registered) {
    const phone = process.env.CEO_PHONE_FOR_PAIRING?.trim() ?? "";
    if (phone) {
      try {
        // Pequeno delay para Baileys terminar o handshake inicial.
        await new Promise((r) => setTimeout(r, 4000));
        const code = await sock.requestPairingCode(phone);
        state.pairingCode = code;
        log({ event: "pairing_code_ready", code });
      } catch (err: unknown) {
        log({
          event: "pairing_code_failed",
          errorName: err instanceof Error ? err.name : "Unknown",
        });
      }
    } else {
      log({ event: "awaiting_qr_scan" });
    }
  }
}

function handleConnectionUpdate(update: Partial<ConnectionState>): void {
  const { connection, lastDisconnect, qr } = update;

  if (qr) {
    log({ event: "qr_emitted" });
    qrcode.generate(qr, { small: true });
  }

  if (connection) {
    state.status = connection;
    log({ event: "connection", status: connection });
  }

  if (connection === "open") {
    state.reconnectAttempts = 0;
    state.pairingCode = null;
  }

  if (connection === "close") {
    const errCode = readDisconnectStatus(lastDisconnect?.error);
    const loggedOut = errCode === DisconnectReason.loggedOut;
    if (loggedOut) {
      log({ event: "logged_out_permanent" });
      return;
    }
    if (state.reconnectAttempts >= MAX_RECONNECT) {
      log({ event: "max_reconnect_reached", attempts: state.reconnectAttempts });
      return;
    }
    state.reconnectAttempts++;
    const delay = Math.min(30_000, 1000 * 2 ** state.reconnectAttempts);
    log({
      event: "reconnect_scheduled",
      attempts: state.reconnectAttempts,
      delayMs: delay,
    });
    setTimeout(() => {
      state.status = "idle";
      void start();
    }, delay);
  }
}

function readDisconnectStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const output = (err as { output?: unknown }).output;
  if (!output || typeof output !== "object") return undefined;
  const code = (output as { statusCode?: unknown }).statusCode;
  return typeof code === "number" ? code : undefined;
}

async function handleMessage(m: WAMessage): Promise<void> {
  const remoteJid = m.key.remoteJid;
  if (!remoteJid) return;
  const from = remoteJid.split("@")[0];
  if (!from) return;
  const text =
    m.message?.conversation ??
    m.message?.extendedTextMessage?.text ??
    null;
  if (!text) return;
  await handleIncoming({
    from,
    text,
    fromMe: Boolean(m.key.fromMe),
  });
}

export async function sendText(to: string, text: string): Promise<void> {
  const sock = state.sock;
  if (!sock || state.status !== "open") {
    throw new Error("BaileysNotConnected");
  }
  const jid = to.includes("@") ? to : `${to}@s.whatsapp.net`;
  await sock.sendMessage(jid, { text });
}

export function status(): { state: BaileysState["status"]; pairingCode: string | null } {
  return { state: state.status, pairingCode: state.pairingCode };
}
