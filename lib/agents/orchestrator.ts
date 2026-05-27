import { EDITOR } from "./editor";
import { AGENTS } from "./registry";
import { briefingMessage, streamAgent, type RunOptions } from "./runner";
import type { AgentEvent, AgentId } from "./types";

// Pipeline do "Studio": o time trabalha em cadeia (handoff), cada um
// recebendo o que o anterior produziu, e o Editor consolida a ENTREGA FINAL.

interface Sink {
  text: string;
  failed: boolean;
}

function ctxBlock(titulo: string, texto: string): string {
  return `\n\n---\n## ${titulo} (produzido pelo time)\n${texto}`;
}

async function* stage(
  agentId: AgentId,
  content: string,
  sink: Sink,
  opts: RunOptions,
): AsyncGenerator<AgentEvent> {
  const agent = AGENTS[agentId];
  yield { tipo: "status", agente: agentId, status: "pensando" };
  try {
    let full = "";
    let primeiro = true;
    for await (const delta of streamAgent(agent, content, opts)) {
      if (primeiro) {
        primeiro = false;
        yield { tipo: "status", agente: agentId, status: "produzindo" };
      }
      full += delta;
      yield { tipo: "delta", agente: agentId, texto: delta };
    }
    yield { tipo: "entrega", agente: agentId, conteudo: full };
    yield { tipo: "status", agente: agentId, status: "entregou" };
    sink.text = full;
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : "Erro ao chamar a IA.";
    yield { tipo: "status", agente: agentId, status: "erro" };
    yield { tipo: "erro", agente: agentId, mensagem };
    sink.failed = true;
  }
}

export async function* runPipeline(
  briefing: string,
  tipo?: string,
  opts: RunOptions = {},
): AsyncGenerator<AgentEvent> {
  const brief = briefingMessage(briefing, tipo);

  const estrategia: Sink = { text: "", failed: false };
  yield* stage("estrategista", brief, estrategia, opts);
  if (estrategia.failed) return;

  const tendencias: Sink = { text: "", failed: false };
  yield* stage(
    "tendencias",
    brief + ctxBlock("Estratégia", estrategia.text),
    tendencias,
    opts,
  );
  if (tendencias.failed) return;

  const copy: Sink = { text: "", failed: false };
  yield* stage(
    "copywriter",
    brief + ctxBlock("Estratégia", estrategia.text) + ctxBlock("Tendências", tendencias.text),
    copy,
    opts,
  );
  if (copy.failed) return;

  const arte: Sink = { text: "", failed: false };
  yield* stage(
    "diretor-arte",
    brief + ctxBlock("Estratégia", estrategia.text) + ctxBlock("Copy", copy.text),
    arte,
    opts,
  );
  if (arte.failed) return;

  // Editor consolida tudo → ENTREGA FINAL.
  yield { tipo: "final-status", status: "produzindo" };
  try {
    const conteudoEditor =
      brief +
      ctxBlock("Estratégia", estrategia.text) +
      ctxBlock("Tendências", tendencias.text) +
      ctxBlock("Copy", copy.text) +
      ctxBlock("Conceito Visual", arte.text);

    let finalText = "";
    for await (const delta of streamAgent(EDITOR, conteudoEditor, opts)) {
      finalText += delta;
      yield { tipo: "final-delta", texto: delta };
    }
    yield { tipo: "final", conteudo: finalText };
    yield { tipo: "final-status", status: "pronto" };
  } catch {
    yield { tipo: "final-status", status: "erro" };
  }
}
