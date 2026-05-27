// Script de teste do Nível 1 — chama o greeter direto, fora do Next.js,
// para validar credenciais Bedrock + modelo + BRAND_KIT.
//
// Uso: npx tsx --env-file=.env.local scripts/test-greeter.ts [mensagem]

import { generateGreeting } from "../lib/greeter/aramis-greeter";

async function main(): Promise<void> {
  const incoming = process.argv[2] ?? "oi";

  const ceoName = process.env.CEO_NAME ?? "(não informado)";
  const region = process.env.AWS_REGION ?? "(faltando)";
  const hasBearer = Boolean(process.env.AWS_BEARER_TOKEN_BEDROCK);
  const hasAccessKey = Boolean(process.env.AWS_ACCESS_KEY_ID);

  console.log("┌─ Config ──────────────────────────────");
  console.log(`│ AWS_REGION       : ${region}`);
  console.log(`│ Bearer token     : ${hasBearer ? "presente" : "AUSENTE"}`);
  console.log(`│ Access key       : ${hasAccessKey ? "presente" : "ausente"}`);
  console.log(`│ CEO_NAME         : ${ceoName}`);
  console.log(`│ Mensagem entrada : ${JSON.stringify(incoming)}`);
  console.log("└───────────────────────────────────────\n");

  console.log("→ chamando Claude Haiku 4.5 via Bedrock...\n");
  const t0 = Date.now();
  const greeting = await generateGreeting(incoming);
  const elapsed = Date.now() - t0;

  console.log("┌─ Saudação gerada ─────────────────────");
  for (const line of greeting.split("\n")) {
    console.log(`│ ${line}`);
  }
  console.log(`└─ ${elapsed} ms ───────────────────────────\n`);
}

main().catch((err: unknown) => {
  console.error("\n✗ FALHOU\n");
  if (err instanceof Error) {
    console.error("name   :", err.name);
    const status = (err as Error & { status?: unknown }).status;
    if (status !== undefined) console.error("status :", status);
    console.error("message:", err.message);
  } else {
    console.error(err);
  }
  process.exit(1);
});
