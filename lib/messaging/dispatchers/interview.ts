import { traduzirErro } from "@/lib/agents/error-messages";
import {
  type BriefSession,
  type BriefUpdate,
  findLastDelivery,
  getOrCreateConversation,
  saveDelivery,
  updateBrief,
} from "@/lib/conversation/memory";
import { formatBriefForPipeline } from "@/lib/messaging/interview/format";
import { decideNextAction, type InterviewAction } from "@/lib/messaging/interview/interviewer";
import { runProgressivePipeline } from "@/lib/orchestrator/progressive";
import { sendText } from "@/lib/whatsapp/baileys";

const MAX_QUESTIONS = 4;

// Aplica os campos aprendidos ao patch (sem sobrescrever valores existentes).
function mergeLearned(brief: BriefSession, learned: InterviewAction["learned"]): BriefUpdate {
  const patch: BriefUpdate = {};
  if (learned.plataforma && !brief.plataforma) patch.plataforma = learned.plataforma;
  if (learned.formato && !brief.formato) patch.formato = learned.formato;
  if (learned.assunto && !brief.assunto) patch.assunto = learned.assunto;
  if (learned.contexto && !brief.contexto) patch.contexto = learned.contexto;
  if (learned.tom && !brief.tom) patch.tom = learned.tom;
  if (learned.angulo && !brief.angulo) patch.angulo = learned.angulo;
  return patch;
}

// Faz uma pergunta da entrevista (ou encerra → roda pipeline).
// Chamada quando uma entrevista é INICIADA (latestAnswer=null) ou
// quando o CEO acabou de responder (latestAnswer="texto da resposta").
export async function progressBrief(
  to: string,
  brief: BriefSession,
  latestAnswer: string | null,
): Promise<void> {
  let action: InterviewAction;
  try {
    action = await decideNextAction(brief, latestAnswer);
  } catch (err) {
    await sendText(to, traduzirErro(err));
    updateBrief(brief.id, { status: "abandoned" });
    return;
  }

  // Aplica learned em qualquer caso.
  const patch = mergeLearned(brief, action.learned);

  if (action.kind === "ask") {
    // Se atingimos o limite de perguntas, forçamos done.
    if (brief.qaCount >= MAX_QUESTIONS) {
      const ehInst =
        action.ehInstitucional ??
        brief.ehInstitucional ??
        false;
      const updated = updateBrief(brief.id, {
        ...patch,
        ehInstitucional: ehInst,
        status: "running",
      });
      await runPipelineFromBrief(to, updated);
      return;
    }

    const updated = updateBrief(brief.id, {
      ...patch,
      qaCount: brief.qaCount + 1,
      lastQuestion: action.question,
      lastQuestionField: action.field,
      ...(action.ehInstitucional !== undefined
        ? { ehInstitucional: action.ehInstitucional }
        : {}),
    });
    await sendText(to, action.question);
    void updated;
    return;
  }

  // kind === "done"
  const updated = updateBrief(brief.id, {
    ...patch,
    ehInstitucional: action.ehInstitucional,
    status: "running",
  });
  await runPipelineFromBrief(to, updated);
}

async function runPipelineFromBrief(to: string, brief: BriefSession): Promise<void> {
  await sendText(to, "Beleza, levando pro time agora.");

  const briefing = formatBriefForPipeline(brief);
  const useBrandKit = brief.ehInstitucional === true;

  const outcome = await runProgressivePipeline(
    briefing,
    brief.formato ?? undefined,
    (text) => sendText(to, text),
    { useBrandKit },
  );

  if (!outcome.ok) {
    updateBrief(brief.id, { status: "abandoned" });
    await sendText(to, traduzirErro(outcome.error.message));
    return;
  }

  await sendText(to, outcome.result.final);

  const convId = getOrCreateConversation(to);
  saveDelivery({
    conversationId: convId,
    briefing: brief.rawIdea,
    plataforma: brief.plataforma ?? undefined,
    formato: brief.formato ?? undefined,
    estrategia: outcome.result.estrategia,
    tendencias: outcome.result.tendencias,
    copy: outcome.result.copy,
    arte: outcome.result.arte,
    final: outcome.result.final,
  });
  updateBrief(brief.id, { status: "done" });
  // referência para evitar typecheck de variável não-usada
  void findLastDelivery;
}
