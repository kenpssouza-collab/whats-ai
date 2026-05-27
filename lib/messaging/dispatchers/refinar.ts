import { traduzirErro } from "@/lib/agents/error-messages";
import { runAgent } from "@/lib/agents/runner";
import type { AgentId } from "@/lib/agents/types";
import {
  findLastDelivery,
  getOrCreateConversation,
  saveDelivery,
} from "@/lib/conversation/memory";
import { runProgressivePipeline } from "@/lib/orchestrator/progressive";
import { sendText } from "@/lib/whatsapp/baileys";

export interface RefinarIntent {
  alvo: "hook" | "copy" | "visual" | "tudo";
  direcao: string;
}

const ALVO_TO_AGENT: Record<"hook" | "copy" | "visual", AgentId> = {
  hook: "copywriter",
  copy: "copywriter",
  visual: "diretor-arte",
};

const ALVO_LABEL: Record<"hook" | "copy" | "visual", string> = {
  hook: "Marina refinando o hook…",
  copy: "Marina refinando a copy…",
  visual: "Lucas refinando o visual…",
};

export async function handleRefinar(to: string, intent: RefinarIntent): Promise<void> {
  const convId = getOrCreateConversation(to);
  const last = findLastDelivery(convId);
  if (!last) {
    await sendText(
      to,
      "Não achei trabalho recente pra refinar. Manda a ideia que eu começo do zero.",
    );
    return;
  }

  if (intent.alvo === "tudo") {
    await sendText(to, "Refazendo com a nova direção. Levando pro time.");
    const briefing = `${last.briefing}\n\nAjuste solicitado: ${intent.direcao}`;
    const outcome = await runProgressivePipeline(
      briefing,
      last.formato ?? undefined,
      (text) => sendText(to, text),
    );
    if (!outcome.ok) {
      await sendText(to, traduzirErro(outcome.error.message));
      return;
    }
    await sendText(to, outcome.result.final);
    saveDelivery({
      conversationId: convId,
      briefing: last.briefing,
      plataforma: last.plataforma ?? undefined,
      formato: last.formato ?? undefined,
      estrategia: outcome.result.estrategia,
      tendencias: outcome.result.tendencias,
      copy: outcome.result.copy,
      arte: outcome.result.arte,
      final: outcome.result.final,
    });
    return;
  }

  const agentId = ALVO_TO_AGENT[intent.alvo];
  await sendText(to, ALVO_LABEL[intent.alvo]);

  const referenciaAnterior =
    agentId === "copywriter"
      ? `Copy anterior:\n${last.copy}`
      : `Conceito visual anterior:\n${last.arte}`;

  const context = [
    `Briefing original: ${last.briefing}`,
    last.plataforma ? `Plataforma: ${last.plataforma}.` : "",
    last.formato ? `Formato: ${last.formato}.` : "",
    "",
    `Estratégia já definida:\n${last.estrategia}`,
    "",
    referenciaAnterior,
    "",
    `Ajuste pedido pelo CEO: ${intent.direcao}`,
    "",
    "Produza uma nova versão respeitando o ajuste. Mantenha o formato esperado da sua entrega.",
  ]
    .filter(Boolean)
    .join("\n");

  let newOutput = "";
  let errored = false;
  for await (const ev of runAgent(agentId, context)) {
    if (ev.tipo === "entrega") newOutput = ev.conteudo;
    else if (ev.tipo === "erro") {
      await sendText(to, traduzirErro(ev.mensagem));
      errored = true;
      break;
    }
  }
  if (errored) return;

  await sendText(to, newOutput);

  // Atualiza a delivery com o componente refinado; final fica inalterado
  // (CEO pode pedir "refazer tudo" se quiser nova consolidação do Editor).
  saveDelivery({
    conversationId: convId,
    briefing: last.briefing,
    plataforma: last.plataforma ?? undefined,
    formato: last.formato ?? undefined,
    estrategia: last.estrategia,
    tendencias: last.tendencias,
    copy: agentId === "copywriter" ? newOutput : last.copy,
    arte: agentId === "diretor-arte" ? newOutput : last.arte,
    final: last.final,
  });
}
