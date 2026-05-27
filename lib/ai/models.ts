import type { ModelKey } from "@/lib/agents/types";

// IDs dos modelos Claude no AWS Bedrock. Formato: anthropic.<modelo>-<versão>-v1:0
//
// ⚠️ ATENÇÃO: a disponibilidade varia por região e por conta. Verifique no
// console AWS Bedrock (Model access) quais estão habilitados. Para
// disponibilidade cross-region, use Inference Profile prefixando com "us." ou
// "eu." (ex: "us.anthropic.claude-sonnet-4-5-20250929-v1:0").
//
// Haiku $1/$5 · Sonnet $3/$15 · Opus $15/$75 (por 1M tokens, valores Bedrock).
export const MODELS: Record<ModelKey, string> = {
  haiku: "us.anthropic.claude-haiku-4-5-20251001-v1:0",
  sonnet: "us.anthropic.claude-sonnet-4-5-20250929-v1:0",
  opus: "us.anthropic.claude-opus-4-1-20250805-v1:0",
};
