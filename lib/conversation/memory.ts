import { db } from "./db";

// ─── Deliveries (peças finalizadas) ────────────────────────────────────

export interface DeliveryRecord {
  id: string;
  conversationId: string;
  briefing: string;
  plataforma: string | null;
  formato: string | null;
  estrategia: string;
  tendencias: string;
  copy: string;
  arte: string;
  final: string;
  createdAt: number;
}

interface DeliveryRow {
  id: string;
  conversation_id: string;
  briefing: string;
  plataforma: string | null;
  formato: string | null;
  estrategia: string;
  tendencias: string;
  copy: string;
  arte: string;
  final: string;
  created_at: number;
}

function deliveryRowToRecord(r: DeliveryRow): DeliveryRecord {
  return {
    id: r.id,
    conversationId: r.conversation_id,
    briefing: r.briefing,
    plataforma: r.plataforma,
    formato: r.formato,
    estrategia: r.estrategia,
    tendencias: r.tendencias,
    copy: r.copy,
    arte: r.arte,
    final: r.final,
    createdAt: r.created_at,
  };
}

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getOrCreateConversation(ceoNumber: string): string {
  const d = db();
  const existing = d
    .prepare(`SELECT id FROM conversations WHERE id = ?`)
    .get(ceoNumber) as { id: string } | undefined;
  if (existing) return existing.id;
  d.prepare(`INSERT INTO conversations (id, started_at) VALUES (?, ?)`).run(
    ceoNumber,
    Date.now(),
  );
  return ceoNumber;
}

export interface AppendMessageInput {
  conversationId: string;
  role: "ceo" | "studio";
  content: string;
}

export function appendMessage(input: AppendMessageInput): void {
  db().prepare(
    `INSERT INTO messages (id, conversation_id, role, content, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(uid(), input.conversationId, input.role, input.content, Date.now());
}

export interface SaveDeliveryInput {
  conversationId: string;
  briefing: string;
  plataforma?: string;
  formato?: string;
  estrategia: string;
  tendencias: string;
  copy: string;
  arte: string;
  final: string;
}

export function saveDelivery(input: SaveDeliveryInput): DeliveryRecord {
  const id = uid();
  const now = Date.now();
  db().prepare(
    `INSERT INTO deliveries
     (id, conversation_id, briefing, plataforma, formato,
      estrategia, tendencias, copy, arte, final, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.conversationId,
    input.briefing,
    input.plataforma ?? null,
    input.formato ?? null,
    input.estrategia,
    input.tendencias,
    input.copy,
    input.arte,
    input.final,
    now,
  );
  return {
    id,
    conversationId: input.conversationId,
    briefing: input.briefing,
    plataforma: input.plataforma ?? null,
    formato: input.formato ?? null,
    estrategia: input.estrategia,
    tendencias: input.tendencias,
    copy: input.copy,
    arte: input.arte,
    final: input.final,
    createdAt: now,
  };
}

export function findLastDelivery(conversationId: string): DeliveryRecord | null {
  const row = db().prepare(
    `SELECT * FROM deliveries
     WHERE conversation_id = ?
     ORDER BY created_at DESC LIMIT 1`,
  ).get(conversationId) as DeliveryRow | undefined;
  return row ? deliveryRowToRecord(row) : null;
}

export function findDeliveryByHint(
  conversationId: string,
  hint: string,
): DeliveryRecord | null {
  const row = db().prepare(
    `SELECT * FROM deliveries
     WHERE conversation_id = ? AND briefing LIKE ?
     ORDER BY created_at DESC LIMIT 1`,
  ).get(conversationId, `%${hint}%`) as DeliveryRow | undefined;
  return row ? deliveryRowToRecord(row) : null;
}

// ─── Brief sessions (entrevista em curso) ─────────────────────────────

export type BriefField =
  | "plataforma"
  | "formato"
  | "assunto"
  | "contexto"
  | "tom"
  | "angulo";

export type BriefStatus = "interviewing" | "running" | "done" | "abandoned";

export interface BriefSession {
  id: string;
  conversationId: string;
  rawIdea: string;
  plataforma: string | null;
  formato: string | null;
  assunto: string | null;
  contexto: string | null;
  tom: string | null;
  angulo: string | null;
  ehInstitucional: boolean | null;
  qaCount: number;
  lastQuestion: string | null;
  lastQuestionField: BriefField | null;
  status: BriefStatus;
  createdAt: number;
  updatedAt: number;
}

interface BriefRow {
  id: string;
  conversation_id: string;
  raw_idea: string;
  plataforma: string | null;
  formato: string | null;
  assunto: string | null;
  contexto: string | null;
  tom: string | null;
  angulo: string | null;
  eh_institucional: number | null;
  qa_count: number;
  last_question: string | null;
  last_question_field: string | null;
  status: string;
  created_at: number;
  updated_at: number;
}

function briefRowToSession(r: BriefRow): BriefSession {
  return {
    id: r.id,
    conversationId: r.conversation_id,
    rawIdea: r.raw_idea,
    plataforma: r.plataforma,
    formato: r.formato,
    assunto: r.assunto,
    contexto: r.contexto,
    tom: r.tom,
    angulo: r.angulo,
    ehInstitucional: r.eh_institucional === null ? null : r.eh_institucional === 1,
    qaCount: r.qa_count,
    lastQuestion: r.last_question,
    lastQuestionField: (r.last_question_field as BriefField | null) ?? null,
    status: r.status as BriefStatus,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export interface StartBriefInput {
  conversationId: string;
  rawIdea: string;
  plataforma?: string;
  formato?: string;
}

export function startBrief(input: StartBriefInput): BriefSession {
  const id = uid();
  const now = Date.now();
  db().prepare(
    `INSERT INTO brief_sessions
     (id, conversation_id, raw_idea, plataforma, formato,
      qa_count, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 'interviewing', ?, ?)`,
  ).run(
    id,
    input.conversationId,
    input.rawIdea,
    input.plataforma ?? null,
    input.formato ?? null,
    now,
    now,
  );
  const row = db().prepare(`SELECT * FROM brief_sessions WHERE id = ?`).get(id) as BriefRow;
  return briefRowToSession(row);
}

export function findActiveBrief(conversationId: string): BriefSession | null {
  const row = db().prepare(
    `SELECT * FROM brief_sessions
     WHERE conversation_id = ? AND status = 'interviewing'
     ORDER BY created_at DESC LIMIT 1`,
  ).get(conversationId) as BriefRow | undefined;
  return row ? briefRowToSession(row) : null;
}

export interface BriefUpdate {
  plataforma?: string;
  formato?: string;
  assunto?: string;
  contexto?: string;
  tom?: string;
  angulo?: string;
  ehInstitucional?: boolean;
  qaCount?: number;
  lastQuestion?: string | null;
  lastQuestionField?: BriefField | null;
  status?: BriefStatus;
}

export function updateBrief(id: string, patch: BriefUpdate): BriefSession {
  const sets: string[] = ["updated_at = ?"];
  const values: (string | number | null)[] = [Date.now()];
  if (patch.plataforma !== undefined) {
    sets.push("plataforma = ?");
    values.push(patch.plataforma);
  }
  if (patch.formato !== undefined) {
    sets.push("formato = ?");
    values.push(patch.formato);
  }
  if (patch.assunto !== undefined) {
    sets.push("assunto = ?");
    values.push(patch.assunto);
  }
  if (patch.contexto !== undefined) {
    sets.push("contexto = ?");
    values.push(patch.contexto);
  }
  if (patch.tom !== undefined) {
    sets.push("tom = ?");
    values.push(patch.tom);
  }
  if (patch.angulo !== undefined) {
    sets.push("angulo = ?");
    values.push(patch.angulo);
  }
  if (patch.ehInstitucional !== undefined) {
    sets.push("eh_institucional = ?");
    values.push(patch.ehInstitucional ? 1 : 0);
  }
  if (patch.qaCount !== undefined) {
    sets.push("qa_count = ?");
    values.push(patch.qaCount);
  }
  if (patch.lastQuestion !== undefined) {
    sets.push("last_question = ?");
    values.push(patch.lastQuestion);
  }
  if (patch.lastQuestionField !== undefined) {
    sets.push("last_question_field = ?");
    values.push(patch.lastQuestionField);
  }
  if (patch.status !== undefined) {
    sets.push("status = ?");
    values.push(patch.status);
  }
  values.push(id);
  db().prepare(`UPDATE brief_sessions SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  const row = db().prepare(`SELECT * FROM brief_sessions WHERE id = ?`).get(id) as BriefRow;
  return briefRowToSession(row);
}
