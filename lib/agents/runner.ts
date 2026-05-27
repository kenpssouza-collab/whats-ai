import { getClient } from "@/lib/ai/client";
import { MODELS } from "@/lib/ai/models";
import { BRAND_KIT_ARAMIS, CEO_PRINCIPIOS_UNIVERSAIS } from "@/lib/brand/aramis";

import { AGENTS } from "./registry";
import type { AgentEvent, AgentId, AgentLike } from "./types";

export interface RunOptions {
  // Se true, injeta o BRAND_KIT_ARAMIS além dos princípios universais.
  // Default true (compatível com saudação/perguntas que sempre falam pela marca).
  // Pipeline passa explicitamente conforme o flag `eh_institucional`
  // capturado pela entrevista.
  useBrandKit?: boolean;
}

interface SystemBlock {
  type: "text";
  text: string;
  cache_control?: { type: "ephemeral" };
}

function buildSystem(def: AgentLike, useBrandKit: boolean): SystemBlock[] {
  const blocks: SystemBlock[] = [
    {
      type: "text",
      text: CEO_PRINCIPIOS_UNIVERSAIS,
      cache_control: { type: "ephemeral" },
    },
  ];
  if (useBrandKit) {
    blocks.push({
      type: "text",
      text: BRAND_KIT_ARAMIS,
      cache_control: { type: "ephemeral" },
    });
  }
  blocks.push({ type: "text", text: def.systemPrompt });
  return blocks;
}

// Baixo nível: streama a conclusão de um agente como deltas de texto.
// Reutilizado pelo modo individual (runAgent) e pelo pipeline (orchestrator).
// Os blocos de marca entram como system cacheável (prompt caching).
export async function* streamAgent(
  def: AgentLike,
  userContent: string,
  opts: RunOptions = {},
): AsyncGenerator<string> {
  const client = getClient();
  const useBrandKit = opts.useBrandKit ?? true;

  const stream = client.messages.stream({
    model: MODELS[def.model],
    max_tokens: 4000,
    system: buildSystem(def, useBrandKit),
    messages: [{ role: "user", content: userContent }],
  });
  for await (const ev of stream) {
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
      yield ev.delta.text;
    }
  }
  await stream.finalMessage();
}

export function briefingMessage(briefing: string, tipo?: string): string {
  const fmt = tipo ? `\nFormato desejado: ${tipo}.` : "";
  return `Briefing do CEO:\n\n"${briefing}"${fmt}\n\nProduza sua entrega seguindo exatamente o formato definido.`;
}

// Modo individual: roda UM agente.
export async function* runAgent(
  agentId: AgentId,
  briefing: string,
  opts: RunOptions = {},
): AsyncGenerator<AgentEvent> {
  const agent = AGENTS[agentId];
  if (!agent.implementado) {
    yield {
      tipo: "erro",
      agente: agentId,
      mensagem: `O agente "${agent.nome}" ainda não está disponível.`,
    };
    return;
  }

  yield { tipo: "status", agente: agentId, status: "pensando" };
  try {
    let full = "";
    let primeiro = true;
    for await (const delta of streamAgent(agent, briefingMessage(briefing), opts)) {
      if (primeiro) {
        primeiro = false;
        yield { tipo: "status", agente: agentId, status: "produzindo" };
      }
      full += delta;
      yield { tipo: "delta", agente: agentId, texto: delta };
    }
    yield { tipo: "entrega", agente: agentId, conteudo: full };
    yield { tipo: "status", agente: agentId, status: "entregou" };
  } catch (err) {
    const mensagem =
      err instanceof Error ? err.message : "Erro desconhecido ao chamar a IA.";
    yield { tipo: "status", agente: agentId, status: "erro" };
    yield { tipo: "erro", agente: agentId, mensagem };
  }
}
