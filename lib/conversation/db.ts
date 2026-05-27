import Database from "better-sqlite3";

let cached: Database.Database | null = null;

const DB_PATH = "./data/aramis.db";

function migrate(d: Database.Database): void {
  d.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      started_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_conv
      ON messages (conversation_id, created_at);

    CREATE TABLE IF NOT EXISTS deliveries (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      briefing TEXT NOT NULL,
      plataforma TEXT,
      formato TEXT,
      estrategia TEXT NOT NULL,
      tendencias TEXT NOT NULL,
      copy TEXT NOT NULL,
      arte TEXT NOT NULL,
      final TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_deliveries_conv
      ON deliveries (conversation_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS brief_sessions (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      raw_idea TEXT NOT NULL,
      plataforma TEXT,
      formato TEXT,
      assunto TEXT,
      contexto TEXT,
      tom TEXT,
      angulo TEXT,
      eh_institucional INTEGER,
      qa_count INTEGER NOT NULL DEFAULT 0,
      last_question TEXT,
      last_question_field TEXT,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_brief_sessions_active
      ON brief_sessions (conversation_id, status);
  `);
}

export function db(): Database.Database {
  if (!cached) {
    // Assumimos que ./data/ existe (Baileys cria via useMultiFileAuthState
    // ao iniciar; em prod, é o ponto de mount do volume Railway).
    cached = new Database(DB_PATH);
    cached.pragma("journal_mode = WAL");
    migrate(cached);
  }
  return cached;
}
