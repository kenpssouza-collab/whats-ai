import { getClient } from "@/lib/ai/client";
import { MODELS } from "@/lib/ai/models";
import type { ContentType } from "@/lib/agents/types";
import { PLATAFORMAS, type Plataforma } from "@/lib/brief/types";

export type Intent =
  | { kind: "ideia"; texto: string; plataforma?: Plataforma; formato?: ContentType }
  | { kind: "refinar"; alvo: "hook" | "copy" | "visual" | "tudo"; direcao: string }
  | { kind: "preview"; sobre: string }
  | { kind: "backstage"; sobre: string }
  | { kind: "pergunta"; texto: string }
  | { kind: "saudacao"; texto: string };

const CONTENT_TYPES: ContentType[] = [
  "post",
  "reels",
  "stories",
  "carrossel",
  "video",
  "artigo",
  "comunicado",
];

const SYSTEM = `Você é o roteador de intenções do Estúdio ARAMIS no WhatsApp. Sua função é classificar mensagens do CEO em UMA destas categorias:

- "saudacao": Cumprimento, conversa fiada, "oi", "bom dia". Sem pedido concreto.
- "pergunta": Pergunta rápida do CEO que não exige produzir uma peça (ex: "qual a hashtag pra LinkedIn?", "Loro Piana vendeu pra LVMH?").
- "ideia": CEO trouxe uma ideia de publicação. Quer que o time produza algo (post, reels, artigo, etc).
- "refinar": Ajuste em algo já produzido ("muda o hook", "deixa o visual mais escuro", "refaz a copy"). Identifique o alvo.
- "preview": CEO pede pra ver o mockup visual ("manda o mockup", "como ficou na imagem").
- "backstage": CEO quer ver as entregas individuais dos especialistas ("manda o bastidor", "o que a Marina escreveu").

Quando for "ideia", tente extrair plataforma e formato se mencionados.
Quando for "refinar", classifique o alvo: "hook"/"copy" (Marina), "visual" (Lucas), "tudo" (pipeline inteiro).

SEMPRE chame a tool classify_intent com a classificação. Não responda em texto livre.`;

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function asPlataforma(v: unknown): Plataforma | undefined {
  const s = str(v);
  if (!s) return undefined;
  return (PLATAFORMAS as readonly string[]).includes(s) ? (s as Plataforma) : undefined;
}

function asFormato(v: unknown): ContentType | undefined {
  const s = str(v);
  if (!s) return undefined;
  return (CONTENT_TYPES as string[]).includes(s) ? (s as ContentType) : undefined;
}

function asAlvo(v: unknown): "hook" | "copy" | "visual" | "tudo" {
  const s = str(v);
  if (s === "hook" || s === "copy" || s === "visual" || s === "tudo") return s;
  return "tudo";
}

export async function classifyIntent(text: string): Promise<Intent> {
  const res = await getClient().messages.create({
    model: MODELS.haiku,
    max_tokens: 400,
    system: SYSTEM,
    tools: [
      {
        name: "classify_intent",
        description: "Classifica a intenção da mensagem do CEO no estúdio.",
        input_schema: {
          type: "object",
          properties: {
            kind: {
              type: "string",
              enum: ["ideia", "refinar", "preview", "backstage", "pergunta", "saudacao"],
            },
            texto: { type: "string", description: "Texto principal extraído da mensagem (para ideia/pergunta/saudação)." },
            plataforma: { type: "string", enum: [...PLATAFORMAS], description: "Plataforma mencionada (se for ideia)." },
            formato: { type: "string", enum: CONTENT_TYPES, description: "Formato mencionado (se for ideia)." },
            alvo: { type: "string", enum: ["hook", "copy", "visual", "tudo"], description: "Alvo do refinamento (se for refinar)." },
            direcao: { type: "string", description: "Direção do refinamento dada pelo CEO." },
            sobre: { type: "string", description: "Sobre qual peça (se for preview/backstage), texto livre." },
          },
          required: ["kind"],
        },
      },
    ],
    tool_choice: { type: "tool", name: "classify_intent" },
    messages: [{ role: "user", content: text }],
  });

  const block = res.content.find((b) => b.type === "tool_use");
  const input: Record<string, unknown> =
    block && block.type === "tool_use"
      ? ((block.input ?? {}) as Record<string, unknown>)
      : {};
  const kind = str(input["kind"]);

  switch (kind) {
    case "ideia":
      return {
        kind: "ideia",
        texto: str(input["texto"]) ?? text,
        plataforma: asPlataforma(input["plataforma"]),
        formato: asFormato(input["formato"]),
      };
    case "refinar":
      return {
        kind: "refinar",
        alvo: asAlvo(input["alvo"]),
        direcao: str(input["direcao"]) ?? text,
      };
    case "preview":
      return { kind: "preview", sobre: str(input["sobre"]) ?? text };
    case "backstage":
      return { kind: "backstage", sobre: str(input["sobre"]) ?? text };
    case "pergunta":
      return { kind: "pergunta", texto: str(input["texto"]) ?? text };
    case "saudacao":
    default:
      return { kind: "saudacao", texto: str(input["texto"]) ?? text };
  }
}
