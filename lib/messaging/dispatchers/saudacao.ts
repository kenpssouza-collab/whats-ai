import { generateGreeting } from "@/lib/greeter/aramis-greeter";
import { sendText } from "@/lib/whatsapp/baileys";

export async function handleSaudacao(to: string, text: string): Promise<void> {
  const greeting = await generateGreeting(text);
  await sendText(to, greeting);
}
