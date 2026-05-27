// Traduz mensagens técnicas do Anthropic / rede / servidor em texto amigável
// para o CEO. Usado antes de enviar via WhatsApp em caso de erro.

export function traduzirErro(raw: string | unknown): string {
  const texto = typeof raw === "string" ? raw : String(raw);
  const lower = texto.toLowerCase();

  // Tenta extrair "message" embutida (Anthropic devolve JSON em alguns erros).
  const m = texto.match(/"message"\s*:\s*"([^"]+)"/);
  const inner = m && m[1] ? m[1].toLowerCase() : "";
  const alvo = inner || lower;

  if (alvo.includes("accessdenied") || alvo.includes("access denied") || texto.includes("AccessDenied")) {
    return "Acesso negado no AWS Bedrock. Peça ao time de TI pra liberar bedrock:InvokeModel pro modelo configurado.";
  }
  if (alvo.includes("modelnotreadyexception") || alvo.includes("model not")) {
    return "Modelo não habilitado nesta região. Verifique em Bedrock Console → Model access.";
  }
  if (alvo.includes("on-demand throughput isn") || alvo.includes("inference profile")) {
    return "Modelo precisa de Inference Profile. Use o ID com prefixo regional (ex: us.anthropic.claude-...) em lib/ai/models.ts.";
  }
  if (alvo.includes("rate limit") || alvo.includes("rate_limit") || alvo.includes("throttlingexception")) {
    return "Limite de uso atingido. Aguarde alguns segundos e tente de novo.";
  }
  if (alvo.includes("overloaded") || alvo.includes("servicequotaexceeded") || texto.includes("529")) {
    return "Servidor Bedrock sobrecarregado ou cota excedida. Tente em alguns minutos.";
  }
  if (
    alvo.includes("invalidsignature") ||
    alvo.includes("expiredtoken") ||
    alvo.includes("invalidtoken") ||
    alvo.includes("unrecognizedclientexception") ||
    texto.includes("401") ||
    texto.includes("403")
  ) {
    return "Credenciais AWS inválidas ou expiradas. Verifique AWS_BEARER_TOKEN_BEDROCK (ou AWS_ACCESS_KEY_ID/SECRET) no .env.local.";
  }
  if (alvo.includes("timeout") || alvo.includes("timed out")) {
    return "Tempo esgotado. Tente convocar o time novamente.";
  }
  if (
    lower.includes("network") ||
    lower.includes("fetch failed") ||
    lower.includes("econnrefused") ||
    lower.includes("failed to fetch")
  ) {
    return "Sem conexão com o servidor. Verifique sua rede.";
  }
  if (alvo.includes("descrição muito curta") || alvo.includes("muito curta")) {
    return "Descrição muito curta. Conte mais sobre o que quer publicar.";
  }

  // Fallback: extrai message se houver, senão devolve texto cru.
  if (m && m[1]) return `Erro do estúdio: ${m[1]}`;
  return `Erro inesperado: ${texto.slice(0, 200)}`;
}
