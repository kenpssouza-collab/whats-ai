import { runPipeline } from "@/lib/agents/orchestrator";
import type { RunOptions } from "@/lib/agents/runner";
import type { AgentId } from "@/lib/agents/types";

const STATUS_LABELS: Record<AgentId, string> = {
  estrategista: "Helena pensando no ângulo…",
  tendencias: "Rafael conferindo tendências…",
  copywriter: "Marina escrevendo a copy…",
  "diretor-arte": "Lucas pensando no visual…",
};

const EDITOR_LABEL = "Editor consolidando a peça…";

export interface ProgressiveResult {
  estrategia: string;
  tendencias: string;
  copy: string;
  arte: string;
  final: string;
}

export interface ProgressiveError {
  agent?: AgentId | "editor";
  message: string;
}

export type ProgressiveOutcome =
  | { ok: true; result: ProgressiveResult }
  | { ok: false; error: ProgressiveError };

// Wrapper sobre `runPipeline`. Consome o AsyncGenerator in-process e dispara
// `emit(text)` a cada transição. Mensagens intermediárias dos especialistas
// NÃO vão pro CEO — apenas os labels de status e a peça final.
export async function runProgressivePipeline(
  briefing: string,
  tipo: string | undefined,
  emit: (text: string) => Promise<void>,
  opts: RunOptions = {},
): Promise<ProgressiveOutcome> {
  const collected: Record<AgentId, string> = {
    estrategista: "",
    tendencias: "",
    copywriter: "",
    "diretor-arte": "",
  };
  let finalText = "";
  let error: ProgressiveError | null = null;

  for await (const ev of runPipeline(briefing, tipo, opts)) {
    if (error) continue;

    if (ev.tipo === "status" && ev.status === "pensando") {
      await emit(STATUS_LABELS[ev.agente]);
    } else if (ev.tipo === "entrega") {
      collected[ev.agente] = ev.conteudo;
    } else if (ev.tipo === "erro") {
      error = { agent: ev.agente, message: ev.mensagem };
    } else if (ev.tipo === "final-status" && ev.status === "produzindo") {
      await emit(EDITOR_LABEL);
    } else if (ev.tipo === "final") {
      finalText = ev.conteudo;
    } else if (ev.tipo === "final-status" && ev.status === "erro") {
      error = { agent: "editor", message: "Editor falhou ao consolidar" };
    }
  }

  if (error) return { ok: false, error };
  if (!finalText) {
    return { ok: false, error: { agent: "editor", message: "Peça final vazia" } };
  }

  return {
    ok: true,
    result: {
      estrategia: collected.estrategista,
      tendencias: collected.tendencias,
      copy: collected.copywriter,
      arte: collected["diretor-arte"],
      final: finalText,
    },
  };
}
