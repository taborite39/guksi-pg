import "server-only";

/**
 * 데이터베이스 연결
 * - 배포(Vercel): DATABASE_URL(Neon Postgres)이 있으면 그것을 사용
 * - 내 컴퓨터: 없으면 프로젝트 폴더의 .data/pglite 에 저장 (설치 필요 없음)
 */

type Row = Record<string, unknown>;
type Db = { query: (text: string, params?: unknown[]) => Promise<Row[]> };

const MIGRATIONS = [
  // code = 학번
  `CREATE TABLE IF NOT EXISTS students (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    cert TEXT,
    subjects TEXT,
    last_seen TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS attempts (
    id BIGSERIAL PRIMARY KEY,
    code TEXT NOT NULL,
    qid TEXT NOT NULL,
    chosen INT NOT NULL,
    correct BOOLEAN NOT NULL,
    confidence TEXT NOT NULL,
    mode TEXT NOT NULL,
    day TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS attempts_code_day ON attempts (code, day)`,
  `CREATE TABLE IF NOT EXISTS reviews (
    code TEXT NOT NULL,
    qid TEXT NOT NULL,
    stage INT NOT NULL DEFAULT 0,
    wrong_day TEXT NOT NULL,
    due_day TEXT,
    conquered BOOLEAN NOT NULL DEFAULT false,
    guessed BOOLEAN NOT NULL DEFAULT false,
    wrong_count INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (code, qid)
  )`,
  `CREATE TABLE IF NOT EXISTS daily_sets (
    code TEXT NOT NULL,
    day TEXT NOT NULL,
    items TEXT NOT NULL,
    PRIMARY KEY (code, day)
  )`,
  // 모의고사 회차: qids = {과목: [문제 id 20개]}, status = ready | open | closed
  `CREATE TABLE IF NOT EXISTS exams (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    qids TEXT NOT NULL,
    minutes INT NOT NULL DEFAULT 100,
    start_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'ready',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // 학생 한 명의 모의고사 응시 기록 (answers = {문제 id: 고른 번호})
  `CREATE TABLE IF NOT EXISTS exam_sessions (
    exam_id INT NOT NULL,
    code TEXT NOT NULL,
    subjects TEXT NOT NULL,
    answers TEXT NOT NULL DEFAULT '{}',
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deadline TIMESTAMPTZ NOT NULL,
    submitted_at TIMESTAMPTZ,
    result TEXT,
    PRIMARY KEY (exam_id, code)
  )`,
  // 교수가 정하는 설정 (예: 시험 날짜)
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS flags (
    id BIGSERIAL PRIMARY KEY,
    code TEXT NOT NULL,
    qid TEXT NOT NULL,
    kind TEXT NOT NULL,
    note TEXT,
    resolved BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // owner = 학번이면 학생이 혼자 보는 실전 연습 (교수 회차는 NULL)
  `ALTER TABLE exams ADD COLUMN IF NOT EXISTS owner TEXT`,
  // 마감 뒤 틀린 문제를 오답노트로 옮겼는지
  `ALTER TABLE exam_sessions ADD COLUMN IF NOT EXISTS imported BOOLEAN NOT NULL DEFAULT false`,
  // 오답노트에 들어온 곳 (NULL = 연습 문제, 'exam' = 모의고사)
  `ALTER TABLE reviews ADD COLUMN IF NOT EXISTS source TEXT`,
  // ★ 다시 볼 문제
  `CREATE TABLE IF NOT EXISTS stars (
    code TEXT NOT NULL,
    qid TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (code, qid)
  )`,
];

const g = globalThis as unknown as { __db?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let db: Db;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    db = { query: async (t, p = []) => (await sql.query(t, p as unknown[])) as Row[] };
  } else {
    if (process.env.VERCEL) {
      throw new Error("배포 환경에 DATABASE_URL이 없습니다. Vercel에서 데이터베이스를 연결해 주세요.");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = join(process.cwd(), ".data");
    mkdirSync(dir, { recursive: true });
    const pg = await PGlite.create(join(dir, "pglite"));
    db = { query: async (t, p = []) => (await pg.query<Row>(t, p as unknown[])).rows };
  }
  for (const m of MIGRATIONS) await db.query(m);
  return db;
}

export function getDb(): Promise<Db> {
  if (!g.__db) {
    g.__db = connect().catch((e) => {
      g.__db = undefined;
      throw e;
    });
  }
  return g.__db;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  return (await db.query(text, params)) as T[];
}
