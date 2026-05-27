import type { BriefSession } from "@/lib/conversation/memory";

// Converte uma BriefSession finalizada em uma string que será o primeiro
// `userContent` injetado nos especialistas (via briefingMessage do runner).
// Substitui o uso direto do `rawIdea` — o pipeline passa a receber
// parâmetros estruturados + voz do CEO.

export function formatBriefForPipeline(brief: BriefSession): string {
  const lines: string[] = [`"${brief.rawIdea}"`];

  const params: string[] = [];
  if (brief.plataforma) params.push(`- Plataforma: ${brief.plataforma}`);
  if (brief.formato) params.push(`- Formato: ${brief.formato}`);
  if (brief.assunto) params.push(`- Assunto: ${brief.assunto}`);
  if (brief.contexto) params.push(`- Contexto: ${brief.contexto}`);
  if (brief.tom) params.push(`- Tom desejado: ${brief.tom}`);
  if (brief.ehInstitucional !== null) {
    params.push(
      `- Peça institucional ARAMIS: ${brief.ehInstitucional ? "sim" : "não (conteúdo pessoal/geral do CEO)"}`,
    );
  }
  if (params.length > 0) {
    lines.push("", "Parâmetros desta peça (capturados na entrevista):", ...params);
  }

  if (brief.angulo) {
    lines.push("", "Voz do CEO pra esta peça:", `- ${brief.angulo}`);
  }

  return lines.join("\n");
}
