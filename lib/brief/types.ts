import type { ContentType } from "@/lib/agents/types";

// Canais onde o CEO pode publicar. Inclui redes sociais + Blog (artigo) +
// Imprensa (press release) — o estúdio cobre ideação, criação e distribuição
// em toda a stack de comunicação da marca.
export const PLATAFORMAS = [
  "Instagram",
  "LinkedIn",
  "Facebook",
  "X",
  "TikTok",
  "YouTube",
  "Blog",
  "Imprensa",
] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

// Formato por plataforma. Tabela explícita = honestidade da UI: só mostra ao
// CEO o que faz sentido em cada canal.
export const FORMATOS_POR_PLATAFORMA: Record<Plataforma, ContentType[]> = {
  Instagram: ["post", "carrossel", "reels", "stories"],
  LinkedIn: ["post", "carrossel"],
  Facebook: ["post", "video"],
  X: ["post"],
  TikTok: ["video"],
  YouTube: ["video"],
  Blog: ["artigo"],
  Imprensa: ["comunicado"],
};

export interface InterviewExtra {
  question: string;
  answer: string;
}

export interface BriefState {
  rawIdea: string;
  platform?: Plataforma;
  format?: ContentType;
  extras: InterviewExtra[];
}
