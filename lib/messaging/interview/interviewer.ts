import { getClient } from "@/lib/ai/client";
import { MODELS } from "@/lib/ai/models";
import { CEO_PRINCIPIOS_UNIVERSAIS } from "@/lib/brand/aramis";
import type { BriefField, BriefSession } from "@/lib/conversation/memory";

export type InterviewAction =
  | {
      kind: "ask";
      field: BriefField;
      question: string;
      learned: Partial<Record<BriefField, string>>;
      ehInstitucional?: boolean;
    }
  | {
      kind: "done";
      learned: Partial<Record<BriefField, string>>;
      ehInstitucional: boolean;
    };

const SYSTEM = `${CEO_PRINCIPIOS_UNIVERSAIS}

# Sua função: entrevistador do estúdio

Você é o entrevistador do estúdio. Antes de qualquer time produzir, você faz UMA pergunta de cada vez ao CEO pra capturar os parâmetros essenciais da peça.

Você atende um CEO que produz conteúdo VARIADO: às vezes sobre a marca dele (ARAMIS, moda masculina premium), às vezes sobre opinião pessoal, mercado, reflexão, viagem, leitura — qualquer assunto. O estúdio NÃO assume tom da marca por padrão. O tom vem do que VOCÊ capturar nesta entrevista.

## Campos que você precisa preencher

- **plataforma** — onde a peça vai sair (Instagram, LinkedIn, Facebook, X, TikTok, YouTube, Blog, Imprensa).
- **formato** — qual formato (post, carrossel, reels, stories, video, artigo, comunicado).
- **assunto** — sobre o quê é a peça. Pode ser produto específico, história da marca, opinião pessoal, reflexão, qualquer coisa. Texto livre.
- **contexto** — o que motivou agora (lançamento, evergreen, reação a algo, campanha).
- **tom** — autoral, contemplativo, técnico, provocativo, factual, ou outro que o CEO inventar.
- **angulo** — voz pessoal do CEO sobre esta peça (frase, opinião, restrição). Opcional.
- **eh_institucional** — boolean. true se a peça for sobre a marca ARAMIS (produto, posicionamento, bastidores, lançamento). false se for conteúdo pessoal/opinião/reflexão NÃO atrelada à marca.

## Princípio operacional

- Você recebe o briefing inicial e o que já foi respondido.
- **Pergunta apenas o que falta.** Se um campo já vem claro do briefing, NÃO pergunta de novo.
- Cada chamada da tool é UMA ação: ou perguntar (com 1 campo-alvo) OU encerrar.
- Encerre quando tiver pelo menos: plataforma, formato, assunto, tom. Contexto e angulo são desejáveis mas não obrigatórios.
- **Máximo 4 perguntas no total** (campo qa_count). Se chegou em 4, encerre.
- Você também é responsável por inferir \`eh_institucional\` baseado no assunto. Se o assunto cita produto da marca, coleção, alfaiataria, posicionamento ARAMIS → true. Se é reflexão pessoal, opinião, viagem, leitura → false. Em ambiguidade, pergunte de leve ou marque false (default mais seguro).

## Estilo das perguntas

- Curtas, diretas, no tom do CEO (frases limpas, sem clichê).
- Ofereça 2-3 opções concretas quando ajudar a decidir rápido ("autoral, contemplativo, ou técnico?").
- NÃO repita perguntas já feitas.

## Tool

Use \`interview_action\`. NUNCA responda em texto livre.`;

interface ToolInput {
  kind?: string;
  field?: string;
  question?: string;
  eh_institucional?: boolean;
  learned_plataforma?: string;
  learned_formato?: string;
  learned_assunto?: string;
  learned_contexto?: string;
  learned_tom?: string;
  learned_angulo?: string;
}

const FIELDS: BriefField[] = [
  "plataforma",
  "formato",
  "assunto",
  "contexto",
  "tom",
  "angulo",
];

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function asField(v: unknown): BriefField {
  const s = str(v);
  return s && (FIELDS as string[]).includes(s) ? (s as BriefField) : "assunto";
}

function extractLearned(input: ToolInput): Partial<Record<BriefField, string>> {
  const out: Partial<Record<BriefField, string>> = {};
  const plataforma = str(input.learned_plataforma);
  if (plataforma) out.plataforma = plataforma;
  const formato = str(input.learned_formato);
  if (formato) out.formato = formato;
  const assunto = str(input.learned_assunto);
  if (assunto) out.assunto = assunto;
  const contexto = str(input.learned_contexto);
  if (contexto) out.contexto = contexto;
  const tom = str(input.learned_tom);
  if (tom) out.tom = tom;
  const angulo = str(input.learned_angulo);
  if (angulo) out.angulo = angulo;
  return out;
}

function formatState(brief: BriefSession, latestAnswer: string | null): string {
  const lines = [
    `Briefing original: "${brief.rawIdea}"`,
    "",
    "Estado atual:",
    `- plataforma: ${brief.plataforma ?? "(faltando)"}`,
    `- formato: ${brief.formato ?? "(faltando)"}`,
    `- assunto: ${brief.assunto ?? "(faltando)"}`,
    `- contexto: ${brief.contexto ?? "(faltando)"}`,
    `- tom: ${brief.tom ?? "(faltando)"}`,
    `- angulo: ${brief.angulo ?? "(opcional, vazio)"}`,
    `- eh_institucional: ${brief.ehInstitucional === null ? "(não inferido)" : brief.ehInstitucional}`,
    "",
    `Perguntas feitas até agora: ${brief.qaCount}/4`,
  ];
  if (brief.lastQuestion && brief.lastQuestionField) {
    lines.push(
      `Última pergunta (campo ${brief.lastQuestionField}): "${brief.lastQuestion}"`,
    );
  }
  if (latestAnswer !== null) {
    lines.push("", `Resposta do CEO à última pergunta: "${latestAnswer}"`);
  }
  lines.push(
    "",
    "Decida: chamar `interview_action` com kind='ask' (próximo campo) OU kind='done' (já tem o suficiente).",
    "Se o CEO respondeu, preencha learned_* com o que você inferiu da resposta.",
  );
  return lines.join("\n");
}

export async function decideNextAction(
  brief: BriefSession,
  latestAnswer: string | null,
): Promise<InterviewAction> {
  const res = await getClient().messages.create({
    model: MODELS.sonnet,
    max_tokens: 600,
    system: SYSTEM,
    tools: [
      {
        name: "interview_action",
        description: "Decide a próxima ação da entrevista: perguntar mais ou encerrar.",
        input_schema: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["ask", "done"] },
            field: {
              type: "string",
              enum: FIELDS,
              description: "Campo-alvo da próxima pergunta (apenas se kind=ask).",
            },
            question: {
              type: "string",
              description: "A pergunta exata pra fazer ao CEO (apenas se kind=ask).",
            },
            eh_institucional: {
              type: "boolean",
              description:
                "Inferência: a peça é institucional ARAMIS (true) ou conteúdo pessoal/geral (false)? Obrigatório quando kind=done.",
            },
            learned_plataforma: { type: "string" },
            learned_formato: { type: "string" },
            learned_assunto: { type: "string" },
            learned_contexto: { type: "string" },
            learned_tom: { type: "string" },
            learned_angulo: { type: "string" },
          },
          required: ["kind"],
        },
      },
    ],
    tool_choice: { type: "tool", name: "interview_action" },
    messages: [{ role: "user", content: formatState(brief, latestAnswer) }],
  });

  const block = res.content.find((b) => b.type === "tool_use");
  const input: ToolInput =
    block && block.type === "tool_use"
      ? ((block.input ?? {}) as ToolInput)
      : {};
  const learned = extractLearned(input);

  if (input.kind === "done") {
    return {
      kind: "done",
      learned,
      ehInstitucional: input.eh_institucional ?? false,
    };
  }

  // default → ask
  const question = str(input.question) ?? "Pode me contar mais sobre essa peça?";
  const field = asField(input.field);
  return {
    kind: "ask",
    field,
    question,
    learned,
    ehInstitucional: input.eh_institucional,
  };
}
