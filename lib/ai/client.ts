import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";

let cached: AnthropicBedrock | null = null;

export function getClient(): AnthropicBedrock {
  if (!cached) {
    const awsRegion = process.env.AWS_REGION;
    if (!awsRegion) throw new Error("AwsRegionMissing");
    // Credenciais (AWS_BEARER_TOKEN_BEDROCK OU AWS_ACCESS_KEY_ID +
    // AWS_SECRET_ACCESS_KEY) são resolvidas automaticamente pelo
    // AWS SDK v3 a partir das variáveis de ambiente.
    cached = new AnthropicBedrock({ awsRegion });
  }
  return cached;
}
