import "server-only";
import { q } from "./db";
import { BY_ID, PLAYABLE, publicQuestion, type Question } from "./questions";
import { SUBJECTS } from "./subjects";
import { EXAM_DATE, getSetting } from "./settings";
import { starIds } from "./stars";

/** 틀린 날로부터 다시 보여 줄 날짜: 1·2·4·7·15일 뒤 */
export const REVIEW_OFFSETS = [1, 2, 4, 7, 15];
export const DAILY_SIZE = 20;

export function todayKST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function shuffle<T>(a: T[]): T[] {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export type Student = {
  code: string; // 학번
  name: string;
  cert: "life2" | "senior" | null;
  subjects: string[];
};

export async function getStudent(code: string): Promise<Student | null> {
  const rows = await q<{ code: string; name: string; cert: string | null; subjects: string | null }>(
    "SELECT code, name, cert, subjects FROM students WHERE code = $1",
    [code],
  );
  if (!rows[0]) return null;
  return {
    code: rows[0].code,
    name: rows[0].name,
    cert: (rows[0].cert as Student["cert"]) ?? null,
    subjects: rows[0].subjects ? JSON.parse(rows[0].subjects) : [],
  };
}

export async function touch(code: string) {
  await q("UPDATE students SET last_seen = now() WHERE code = $1", [code]);
}

/** 과목별 정답률 */
export async function subjectStats(code: string) {
  const rows = await q<{ s: number; n: string | number; c: string | number }>(
    `SELECT split_part(qid, '-', 2)::int AS s, count(*) AS n,
            sum(CASE WHEN correct THEN 1 ELSE 0 END) AS c
       FROM attempts WHERE code = $1 GROUP BY 1`,
    [code],
  );
  const map = new Map<string, { solved: number; correct: number }>();
  for (const r of rows) {
    const name = SUBJECTS[Number(r.s) - 1];
    if (name) map.set(name, { solved: Number(r.n), correct: Number(r.c) });
  }
  return map;
}

async function attemptedSet(code: string): Promise<Set<string>> {
  const rows = await q<{ qid: string }>("SELECT DISTINCT qid FROM attempts WHERE code = $1", [code]);
  return new Set(rows.map((r) => r.qid));
}

type DailyItem = { qid: string; kind: "review" | "weak" | "new" };

/** 오늘의 20문제: 다시 풀 문제 + 약한 과목 + 새 문제 */
export async function getDailySet(st: Student): Promise<DailyItem[]> {
  const day = todayKST();
  const existing = await q<{ items: string }>("SELECT items FROM daily_sets WHERE code = $1 AND day = $2", [
    st.code,
    day,
  ]);
  if (existing[0]) return JSON.parse(existing[0].items);

  const items: DailyItem[] = [];
  const used = new Set<string>();

  const due = await q<{ qid: string }>(
    `SELECT qid FROM reviews WHERE code = $1 AND due_day IS NOT NULL AND due_day <= $2
      ORDER BY due_day, updated_at LIMIT 8`,
    [st.code, day],
  );
  for (const r of due) {
    if (BY_ID.has(r.qid) && !BY_ID.get(r.qid)!.needsFigure) {
      items.push({ qid: r.qid, kind: "review" });
      used.add(r.qid);
    }
  }

  const attempted = await attemptedSet(st.code);
  const stats = await subjectStats(st.code);
  const subjects = st.subjects.length ? st.subjects : [...SUBJECTS];
  const rate = (s: string) => {
    const x = stats.get(s);
    return x && x.solved >= 5 ? x.correct / x.solved : 0.5; // 기록이 적으면 중간값
  };
  const ordered = shuffle(subjects).sort((a, b) => rate(a) - rate(b));
  const weak = ordered.slice(0, 2);

  const pick = (subject: string | null, n: number, kind: DailyItem["kind"]) => {
    const pool = PLAYABLE.filter((x) => (subject ? x.subject === subject : subjects.includes(x.subject)) && !used.has(x.id));
    const fresh = shuffle(pool.filter((x) => !attempted.has(x.id)));
    const old = shuffle(pool.filter((x) => attempted.has(x.id)));
    for (const x of [...fresh, ...old].slice(0, n)) {
      items.push({ qid: x.id, kind });
      used.add(x.id);
    }
  };

  const left = DAILY_SIZE - items.length;
  const weakCount = Math.min(6, left);
  pick(weak[0] ?? null, Math.ceil(weakCount / 2), "weak");
  pick(weak[1] ?? null, Math.floor(weakCount / 2), "weak");
  pick(null, DAILY_SIZE - items.length, "new");

  const final = items.slice(0, DAILY_SIZE);
  await q("INSERT INTO daily_sets (code, day, items) VALUES ($1, $2, $3) ON CONFLICT (code, day) DO NOTHING", [
    st.code,
    day,
    JSON.stringify(final),
  ]);
  const again = await q<{ items: string }>("SELECT items FROM daily_sets WHERE code = $1 AND day = $2", [st.code, day]);
  return again[0] ? JSON.parse(again[0].items) : final;
}

export async function dailyDone(code: string): Promise<Set<string>> {
  const rows = await q<{ qid: string }>(
    "SELECT DISTINCT qid FROM attempts WHERE code = $1 AND day = $2 AND mode = 'today'",
    [code, todayKST()],
  );
  return new Set(rows.map((r) => r.qid));
}

export type NextResult =
  | { done: true; message: string }
  | {
      done: false;
      question: ReturnType<typeof publicQuestion>;
      label: string;
      progress?: { done: number; total: number };
      kind?: DailyItem["kind"];
    };

export async function nextQuestion(
  st: Student,
  mode: string,
  subjectIdx: number,
  skip: Set<string>,
): Promise<NextResult> {
  if (mode === "today") {
    const set = await getDailySet(st);
    const done = await dailyDone(st.code);
    const next = set.find((x) => !done.has(x.qid) && !skip.has(x.qid));
    const doneCount = set.filter((x) => done.has(x.qid)).length;
    if (!next) return { done: true, message: "오늘의 20문제를 모두 풀었어요!" };
    const qq = BY_ID.get(next.qid)!;
    return {
      done: false,
      question: publicQuestion(qq),
      label: "오늘의 20문제",
      progress: { done: doneCount, total: set.length },
      kind: next.kind,
    };
  }

  if (mode === "wrong") {
    const rows = await q<{ qid: string }>(
      "SELECT qid FROM reviews WHERE code = $1 AND conquered = false ORDER BY due_day NULLS LAST, updated_at",
      [st.code],
    );
    const list = rows.map((r) => r.qid).filter((id) => BY_ID.has(id));
    const remain = list.filter((id) => !skip.has(id));
    if (!remain.length) return { done: true, message: "다시 풀 오답이 없어요." };
    return {
      done: false,
      question: publicQuestion(BY_ID.get(remain[0])!),
      label: "오답 다시 풀기",
      progress: { done: list.length - remain.length, total: list.length },
    };
  }

  if (mode === "star") {
    const list = await starIds(st.code);
    const remain = list.filter((id) => !skip.has(id));
    if (!remain.length) return { done: true, message: list.length ? "★ 문제를 모두 다시 봤어요." : "★ 표시한 문제가 없어요." };
    return {
      done: false,
      question: publicQuestion(BY_ID.get(remain[0])!),
      label: "★ 다시 볼 문제",
      progress: { done: list.length - remain.length, total: list.length },
    };
  }

  // 과목별 풀기
  const subject = SUBJECTS[subjectIdx - 1];
  if (!subject) return { done: true, message: "과목을 다시 골라 주세요." };
  const pool = PLAYABLE.filter((x) => x.subject === subject);
  const attempted = await attemptedSet(st.code);
  const fresh = pool.filter((x) => !attempted.has(x.id) && !skip.has(x.id));
  const rest = pool.filter((x) => !skip.has(x.id));
  const cand = fresh.length ? fresh : rest;
  if (!cand.length) return { done: true, message: `${subject} 문제를 모두 풀었어요.` };
  const picked = cand[Math.floor(Math.random() * cand.length)];
  const solved = pool.filter((x) => attempted.has(x.id)).length;
  return {
    done: false,
    question: publicQuestion(picked),
    label: subject,
    progress: { done: solved, total: pool.length },
  };
}

export type Confidence = "확실" | "애매" | "모름";

export async function recordAnswer(code: string, qq: Question, chosen: number, confidence: Confidence, mode: string) {
  const day = todayKST();
  const correct = qq.answers.includes(chosen);
  await q(
    "INSERT INTO attempts (code, qid, chosen, correct, confidence, mode, day) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [code, qq.id, chosen, correct, confidence, mode, day],
  );

  const rows = await q<{ stage: number; wrong_day: string; due_day: string | null; conquered: boolean }>(
    "SELECT stage, wrong_day, due_day, conquered FROM reviews WHERE code = $1 AND qid = $2",
    [code, qq.id],
  );
  const row = rows[0];
  let note: "wrong" | "guess" | "conquered" | null = null;

  if (!correct) {
    await q(
      `INSERT INTO reviews (code, qid, stage, wrong_day, due_day, conquered, guessed, wrong_count, updated_at)
       VALUES ($1, $2, 0, $3, $4, false, false, 1, now())
       ON CONFLICT (code, qid) DO UPDATE SET stage = 0, wrong_day = $3, due_day = $4, conquered = false,
         guessed = false, wrong_count = reviews.wrong_count + 1, updated_at = now()`,
      [code, qq.id, day, addDays(day, REVIEW_OFFSETS[0])],
    );
    note = "wrong";
  } else if (!row) {
    if (confidence === "모름") {
      await q(
        `INSERT INTO reviews (code, qid, stage, wrong_day, due_day, conquered, guessed, wrong_count)
         VALUES ($1, $2, 0, $3, $4, false, true, 0)`,
        [code, qq.id, day, addDays(day, REVIEW_OFFSETS[0])],
      );
      note = "guess";
    }
  } else {
    const isDue = row.due_day !== null && row.due_day <= day;
    let stage = row.stage;
    let due = row.due_day;
    if (isDue && stage < REVIEW_OFFSETS.length) {
      stage += 1;
      if (stage < REVIEW_OFFSETS.length) {
        const planned = addDays(row.wrong_day, REVIEW_OFFSETS[stage]);
        const tomorrow = addDays(day, 1);
        due = planned > tomorrow ? planned : tomorrow;
      } else due = null;
    }
    const conquered = confidence === "모름" ? row.conquered : true;
    if (conquered && !row.conquered) note = "conquered";
    await q(
      "UPDATE reviews SET stage = $3, due_day = $4, conquered = $5, updated_at = now() WHERE code = $1 AND qid = $2",
      [code, qq.id, stage, due, conquered],
    );
  }
  await touch(code);
  return { correct, answers: qq.answers, allCorrect: qq.allCorrect, multi: qq.multi, note };
}

/** 두 날짜(YYYY-MM-DD) 사이 일수 */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/**
 * 연속 공부 일수: 하루에 한 문제라도 풀면 공부한 날.
 * 오늘 아직 안 풀었어도 어제까지 이어졌으면 연속 기록은 살아 있습니다.
 */
export function computeStreak(studyDays: string[], today: string) {
  const set = new Set(studyDays);
  const studiedToday = set.has(today);
  let current = 0;
  let d = studiedToday ? today : addDays(today, -1);
  while (set.has(d)) {
    current++;
    d = addDays(d, -1);
  }
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of [...set].sort()) {
    run = prev && daysBetween(prev, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  // 최근 7일 (오늘 포함, 오래된 날부터)
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    return { day, studied: set.has(day) };
  });
  return { current, best, studiedToday, total: set.size, week };
}

export async function examInfo(today = todayKST()) {
  const date = await getSetting(EXAM_DATE);
  if (!date) return null;
  return { date, daysLeft: daysBetween(today, date) };
}

export async function homeSummary(st: Student) {
  const day = todayKST();
  const [todayRows, set, done, stats, wrongRows, dayRows, exam] = await Promise.all([
    q<{ n: string | number; c: string | number }>(
      "SELECT count(*) AS n, sum(CASE WHEN correct THEN 1 ELSE 0 END) AS c FROM attempts WHERE code = $1 AND day = $2",
      [st.code, day],
    ),
    getDailySet(st),
    dailyDone(st.code),
    subjectStats(st.code),
    q<{ conquered: boolean; n: string | number }>(
      "SELECT conquered, count(*) AS n FROM reviews WHERE code = $1 GROUP BY conquered",
      [st.code],
    ),
    q<{ day: string }>("SELECT DISTINCT day FROM attempts WHERE code = $1", [st.code]),
    examInfo(day),
  ]);
  const kinds = { review: 0, weak: 0, new: 0 };
  for (const it of set) kinds[it.kind]++;
  return {
    code: st.code,
    name: st.name,
    cert: st.cert,
    exam,
    streak: computeStreak(
      dayRows.map((r) => r.day),
      day,
    ),
    today: { solved: Number(todayRows[0]?.n ?? 0), correct: Number(todayRows[0]?.c ?? 0) },
    daily: { done: set.filter((x) => done.has(x.qid)).length, total: set.length, kinds },
    subjects: st.subjects.map((name) => {
      const x = stats.get(name);
      return {
        name,
        idx: (SUBJECTS as readonly string[]).indexOf(name) + 1,
        solved: x?.solved ?? 0,
        rate: x && x.solved ? Math.round((x.correct / x.solved) * 100) : null,
        total: PLAYABLE.filter((p) => p.subject === name).length,
      };
    }),
    wrong: {
      open: Number(wrongRows.find((r) => !r.conquered)?.n ?? 0),
      conquered: Number(wrongRows.find((r) => r.conquered)?.n ?? 0),
    },
  };
}

export async function wrongList(code: string) {
  const rows = await q<{
    qid: string;
    stage: number;
    due_day: string | null;
    conquered: boolean;
    guessed: boolean;
    wrong_count: number;
    source: string | null;
  }>(
    "SELECT qid, stage, due_day, conquered, guessed, wrong_count, source FROM reviews WHERE code = $1 ORDER BY conquered, due_day NULLS LAST, updated_at DESC",
    [code],
  );
  return rows
    .filter((r) => BY_ID.has(r.qid))
    .map((r) => {
      const x = BY_ID.get(r.qid)!;
      return {
        qid: r.qid,
        subject: x.subject,
        year: x.year,
        no: x.no,
        text: x.text,
        conquered: r.conquered,
        guessed: r.guessed,
        wrongCount: Number(r.wrong_count),
        stage: Number(r.stage),
        dueDay: r.due_day,
        fromExam: r.source === "exam",
      };
    });
}
