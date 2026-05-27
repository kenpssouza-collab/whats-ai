import { NextResponse } from "next/server";

import { start, status } from "@/lib/whatsapp/baileys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  // Boot lazy do Baileys — `start()` é idempotente (sai cedo se já
  // estiver conectando ou aberto). Disparado fire-and-forget para
  // não bloquear a resposta caso seja a primeira chamada.
  void start();

  // Pequena janela de espera para o pairing code aparecer logo na
  // primeira chamada. Se não aparecer aqui, o usuário pode chamar de
  // novo após alguns segundos.
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const s = status();
    if (s.pairingCode || s.state === "open" || s.state === "close") break;
    await new Promise((r) => setTimeout(r, 400));
  }

  return NextResponse.json(status());
}
