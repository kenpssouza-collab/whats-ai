import type { BriefState } from "./types";

// Converte o BriefState num briefing-string que o pipeline (Estrategista,
// Tendências, Copy, Direção de Arte, Editor) entende. O `tipo` vai separado
// no payload — aqui só consolidamos o texto.
export function serializeBrief(state: BriefState): string {
  const linhas: string[] = [state.rawIdea.trim()];
  if (state.platform) linhas.push(`Plataforma: ${state.platform}.`);
  if (state.extras && state.extras.length > 0) {
    const detalhes = state.extras
      .filter((e) => e.answer.trim().length > 0)
      .map((e) => `- ${e.question} → ${e.answer.trim()}`)
      .join("\n");
    if (detalhes) linhas.push(`Detalhes adicionais:\n${detalhes}`);
  }
  return linhas.filter(Boolean).join("\n\n");
}

// Resumo curto para identificar um briefing depois (ex: para `aquele do casaco`).
export function briefSummary(state: BriefState): string {
  const partes: string[] = [];
  if (state.format) partes.push(state.format);
  if (state.platform) partes.push(state.platform);
  const ideia = state.rawIdea.trim().slice(0, 48);
  if (ideia) partes.push(`"${ideia}${state.rawIdea.length > 48 ? "…" : ""}"`);
  return partes.join(" · ");
}
