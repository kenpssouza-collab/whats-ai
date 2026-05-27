import type { ContentType } from "@/lib/agents/types";
import type { Plataforma } from "@/lib/brief/types";
import {
  findActiveBrief,
  getOrCreateConversation,
  startBrief,
  updateBrief,
} from "@/lib/conversation/memory";

import { progressBrief } from "./interview";

export interface IdeiaIntent {
  texto: string;
  plataforma?: Plataforma;
  formato?: ContentType;
}

// Inicia uma nova entrevista para o briefing. Se já houver uma entrevista
// ativa, ela é abandonada (CEO mudou de ideia / quer começar outra peça).
export async function handleIdeia(to: string, intent: IdeiaIntent): Promise<void> {
  const convId = getOrCreateConversation(to);

  // Abandona entrevista anterior em curso (se houver).
  const existing = findActiveBrief(convId);
  if (existing) {
    updateBrief(existing.id, { status: "abandoned" });
  }

  const brief = startBrief({
    conversationId: convId,
    rawIdea: intent.texto,
    plataforma: intent.plataforma,
    formato: intent.formato,
  });

  // Primeira chamada da entrevista — sem resposta ainda.
  await progressBrief(to, brief, null);
}
