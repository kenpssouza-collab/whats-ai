// Roda o pipeline completo (Helena → Rafael → Marina → Lucas → Editor)
// sem WhatsApp. Útil pra validar agentes/modelos/Brand Kit antes de
// expor pelo canal.
//
// Uso:
//   npx tsx --env-file=.env.local scripts/test-pipeline.ts "uma ideia"
//
// Custo aproximado: ~US$ 0,05–0,15 por execução (Sonnet + Opus).

import { runPipeline } from "../lib/agents/orchestrator";

async function main(): Promise<void> {
  const briefing = process.argv[2];
  if (!briefing) {
    console.error("Uso: npx tsx --env-file=.env.local scripts/test-pipeline.ts \"<briefing>\"");
    process.exit(1);
  }

  console.log("┌─ Briefing ────────────────────────────");
  console.log(`│ ${briefing}`);
  console.log("└───────────────────────────────────────\n");

  const collected: Record<string, string> = {};
  let finalText = "";
  const t0 = Date.now();
  let stageStart = t0;

  for await (const ev of runPipeline(briefing)) {
    if (ev.tipo === "status" && ev.status === "pensando") {
      stageStart = Date.now();
      console.log(`\n→ [${(Date.now() - t0) / 1000}s] ${ev.agente}: pensando...`);
    } else if (ev.tipo === "entrega") {
      const dt = ((Date.now() - stageStart) / 1000).toFixed(1);
      collected[ev.agente] = ev.conteudo;
      console.log(`✓ ${ev.agente} entregou em ${dt}s (${ev.conteudo.length} chars)`);
    } else if (ev.tipo === "erro") {
      console.error(`✗ ERRO em ${ev.agente}: ${ev.mensagem}`);
      process.exit(1);
    } else if (ev.tipo === "final-status" && ev.status === "produzindo") {
      stageStart = Date.now();
      console.log(`\n→ [${(Date.now() - t0) / 1000}s] editor: consolidando...`);
    } else if (ev.tipo === "final") {
      const dt = ((Date.now() - stageStart) / 1000).toFixed(1);
      finalText = ev.conteudo;
      console.log(`✓ editor entregou em ${dt}s (${ev.conteudo.length} chars)`);
    } else if (ev.tipo === "final-status" && ev.status === "erro") {
      console.error("✗ ERRO no Editor");
      process.exit(1);
    }
  }

  const total = ((Date.now() - t0) / 1000).toFixed(1);

  console.log(`\n┌─ Peça final — ${total}s ─────────────────`);
  for (const line of finalText.split("\n")) console.log(`│ ${line}`);
  console.log("└───────────────────────────────────────\n");

  console.log("┌─ Entregas individuais (resumo) ───────");
  for (const [agent, text] of Object.entries(collected)) {
    console.log(`│ ${agent}: ${text.length} chars`);
  }
  console.log("└───────────────────────────────────────");
}

main().catch((err: unknown) => {
  console.error("\n✗ FALHOU");
  if (err instanceof Error) {
    console.error("name:", err.name);
    console.error("message:", err.message);
  } else {
    console.error(err);
  }
  process.exit(1);
});
