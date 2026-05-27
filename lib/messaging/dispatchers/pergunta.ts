import { getClient } from "@/lib/ai/client";
import { MODELS } from "@/lib/ai/models";
import { BRAND_SYSTEM } from "@/lib/brand/aramis";
import { sendText } from "@/lib/whatsapp/baileys";

const SYSTEM = `${BRAND_SYSTEM}

# Pergunta rápida do CEO

Você está respondendo o CEO no WhatsApp pessoal dele.

Regras:
- Direto e conciso (máx ~3 parágrafos curtos).
- No tom ARAMIS — quiet luxury, sem clichês, sem caixa alta.
- Se a pergunta exige dado atual que você não tem certeza, diga "verificar antes de publicar" e siga.
- Sem aspas externas, sem assinatura.`;

export async function handlePergunta(to: string, text: string): Promise<void> {
  const res = await getClient().messages.create({
    model: MODELS.sonnet,
    max_tokens: 800,
    system: SYSTEM,
    messages: [{ role: "user", content: text }],
  });

  const answer = res.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("")
    .trim();

  await sendText(to, answer || "Não consegui formar uma resposta. Pode reformular?");
}
