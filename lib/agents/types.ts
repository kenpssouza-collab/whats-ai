// Tipos compartilhados do time de agentes.
//
// Espelha `social-ai/lib/agents/types.ts` MENOS os tipos UI-only (BriefMessage,
// BriefField, BriefMessageRole) que não fazem sentido no canal WhatsApp.

export type AgentId =
  | "estrategista"
  | "tendencias"
  | "copywriter"
  | "diretor-arte";

export type AgentStatus = "ocioso" | "pensando" | "produzindo" | "entregou" | "erro";

// Formato de conteúdo que o CEO quer publicar.
export type ContentType =
  | "post"
  | "reels"
  | "stories"
  | "carrossel"
  | "video"
  | "artigo"
  | "comunicado";

// Escolha de modelo por agente (custo/benefício). Mapeado para o ID real em lib/ai/models.
export type ModelKey = "haiku" | "sonnet" | "opus";

// Forma mínima para chamar um modelo (agente da cena ou o Editor do pipeline).
export interface AgentLike {
  model: ModelKey;
  systemPrompt: string;
  // Se true, habilita a busca na web (server-side) para este agente.
  webSearch?: boolean;
}

export interface AgentDefinition extends AgentLike {
  id: AgentId;
  // Nome exibido nos cards de entrega.
  nome: string;
  // Função curta.
  funcao: string;
  // Se o agente já produz de verdade (permite agentes "em breve" no futuro).
  implementado: boolean;
}

// Eventos emitidos pelo orquestrador. No social-ai alimentam SSE; aqui
// são consumidos in-process pelo wrapper progressivo do WhatsApp.
export type AgentEvent =
  | { tipo: "status"; agente: AgentId; status: AgentStatus }
  | { tipo: "delta"; agente: AgentId; texto: string }
  | { tipo: "entrega"; agente: AgentId; conteudo: string }
  | { tipo: "erro"; agente: AgentId; mensagem: string }
  // Entrega final consolidada (Editor/Guardião da Marca) no pipeline.
  | { tipo: "final-status"; status: "produzindo" | "pronto" | "erro" }
  | { tipo: "final-delta"; texto: string }
  | { tipo: "final"; conteudo: string }
  | { tipo: "fim" };
