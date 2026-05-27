import {
  findActiveBrief,
  getOrCreateConversation,
} from "@/lib/conversation/memory";
import { classifyIntent } from "@/lib/router/intent";
import { sendText } from "@/lib/whatsapp/baileys";

import { handleBackstage } from "./dispatchers/backstage";
import { handleIdeia } from "./dispatchers/ideia";
import { progressBrief } from "./dispatchers/interview";
import { handlePergunta } from "./dispatchers/pergunta";
import { handleRefinar } from "./dispatchers/refinar";
import { handleSaudacao } from "./dispatchers/saudacao";

export interface IncomingMessage {
  from: string;
  text: string;
  fromMe: boolean;
}

async function hashFrom(from: string): Promise<string> {
  const buf = new TextEncoder().encode(from);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buf);
  const bytes = new Uint8Array(digest);
  let out = "";
  for (let i = 0; i < 6; i++) {
    const b = bytes[i];
    if (b === undefined) break;
    out += b.toString(16).padStart(2, "0");
  }
  return out;
}

function log(event: Record<string, unknown>): void {
  console.log(JSON.stringify({ ts: Date.now(), ...event }));
}

function errorInfo(err: unknown): { errorName: string; status: number | null } {
  if (err instanceof Error) {
    const status = (err as Error & { status?: unknown }).status;
    return {
      errorName: err.name,
      status: typeof status === "number" ? status : null,
    };
  }
  return { errorName: "Unknown", status: null };
}

export async function handleIncoming(msg: IncomingMessage): Promise<void> {
  if (msg.fromMe) return;

  const ceo = process.env.CEO_WHATSAPP_NUMBER ?? "";
  if (!ceo || msg.from !== ceo) {
    return;
  }

  const startedAt = Date.now();
  const fromHash = await hashFrom(msg.from);
  log({ kind: "msg_received", from: fromHash, size: msg.text.length });

  try {
    // 1) Se há entrevista em curso, a mensagem é uma resposta — não passa
    // pelo classificador de intenção.
    const convId = getOrCreateConversation(msg.from);
    const activeBrief = findActiveBrief(convId);
    if (activeBrief) {
      log({ kind: "interview_answer", from: fromHash, briefId: activeBrief.id });
      await progressBrief(msg.from, activeBrief, msg.text);
      log({
        kind: "msg_replied",
        from: fromHash,
        intent: "interview",
        durMs: Date.now() - startedAt,
      });
      return;
    }

    // 2) Sem entrevista ativa → classifica intent.
    const intent = await classifyIntent(msg.text);
    log({ kind: "intent", from: fromHash, intent: intent.kind });

    switch (intent.kind) {
      case "saudacao":
        await handleSaudacao(msg.from, intent.texto);
        break;
      case "pergunta":
        await handlePergunta(msg.from, intent.texto);
        break;
      case "ideia":
        await handleIdeia(msg.from, {
          texto: intent.texto,
          plataforma: intent.plataforma,
          formato: intent.formato,
        });
        break;
      case "refinar":
        await handleRefinar(msg.from, {
          alvo: intent.alvo,
          direcao: intent.direcao,
        });
        break;
      case "backstage":
        await handleBackstage(msg.from);
        break;
      case "preview":
        await sendText(
          msg.from,
          "Mockup ainda não está disponível — chega na próxima entrega.",
        );
        break;
    }

    log({
      kind: "msg_replied",
      from: fromHash,
      intent: intent.kind,
      durMs: Date.now() - startedAt,
    });
  } catch (err) {
    log({
      kind: "msg_error",
      from: fromHash,
      ...errorInfo(err),
      durMs: Date.now() - startedAt,
    });
    try {
      await sendText(
        msg.from,
        "Algo deu errado por aqui. Tenta de novo em alguns segundos.",
      );
    } catch {
      // ignora — se o sendText falhar, não há canal pra avisar
    }
  }
}
