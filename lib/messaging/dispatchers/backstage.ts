import {
  findLastDelivery,
  getOrCreateConversation,
} from "@/lib/conversation/memory";
import { sendText } from "@/lib/whatsapp/baileys";

export async function handleBackstage(to: string): Promise<void> {
  const convId = getOrCreateConversation(to);
  const last = findLastDelivery(convId);
  if (!last) {
    await sendText(
      to,
      "Sem trabalho recente pra mostrar bastidor. Manda a ideia primeiro.",
    );
    return;
  }

  await sendText(to, "Bastidor da última peça:");
  await sendText(to, `*Helena (estratégia)*\n\n${last.estrategia}`);
  await sendText(to, `*Rafael (tendências)*\n\n${last.tendencias}`);
  await sendText(to, `*Marina (copy)*\n\n${last.copy}`);
  await sendText(to, `*Lucas (visual)*\n\n${last.arte}`);
}
