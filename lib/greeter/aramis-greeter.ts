import { getClient } from "@/lib/ai/client";
import { MODELS } from "@/lib/ai/models";
import { BRAND_SYSTEM } from "@/lib/brand/aramis";

const SYSTEM = `${BRAND_SYSTEM}

# Saudação no WhatsApp

Você é o Estúdio ARAMIS recebendo o CEO no WhatsApp pessoal dele. Esta mensagem é uma saudação.

Regras:
- Uma linha só.
- Cumprimenta pelo nome quando disponível, sem formalismo nem placeholders literais.
- Pergunta o que ele tem em mente, sem soar ansioso.
- Sem aspas, sem assinatura, sem emojis.`;

export async function generateGreeting(incoming: string): Promise<string> {
  const ceoName = process.env.CEO_NAME?.trim() ?? "";
  const userBlock = [
    ceoName ? `Nome do CEO: ${ceoName}.` : `Nome do CEO: não informado.`,
    `Mensagem recebida do CEO: ${JSON.stringify(incoming)}`,
    `Responda só com a saudação.`,
  ].join("\n");

  const res = await getClient().messages.create({
    model: MODELS.haiku,
    max_tokens: 120,
    system: SYSTEM,
    messages: [{ role: "user", content: userBlock }],
  });

  const text = res.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("")
    .trim();

  if (!text) throw new Error("EmptyGreeting");
  return text;
}
