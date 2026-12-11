import "server-only";
import { q } from "./db";
import { BY_ID, PLAYABLE, publicQuestion } from "./questions";
import { PASS_SUBJECT, PASS_TOTAL, SUBJECTS } from "./subjects";
import { addDays, REVIEW_OFFSETS, todayKST } from "./study";
import { starIds } from "./stars";

/** 모의고사: 과목마다 20문항, 기본 100분 (실제 시험과 같게) */
export const PER_SUBJECT = 20;
export const DEFAULT_MINUTES = 100;
const GRACE_MS = 30_000; // 시간이 끝난 뒤 마지막 답 저장을 30초까지 받아 줌

type ExamRow = {
  id: number;
  title: string;
  qids: string;
  minutes: number;
  start_at: string | null;
  end_at: string | null;
  status: string;
  created_at: string;
  owner: string | null;
};

type SessionRow = {
  exam_id: number;
  code: string;
  subjects: string;
  answers: string;
  started_at: string;
  deadline: string;
  submitted_at: string | null;
  result: string | null;
  imported: boolean;
};

export type ExamState = "ready" | "scheduled" | "open" | "closed";

export type SubjectScore = { name: string; correct: number; total: number; score: number; fail: boolean };
export type ExamResult = { total: number; pass: boolean; subjects: SubjectScore[]; answered: number };

const iso = (v: string | null) => (v ? new Date(v).toISOString() : null);

export function examState(e: ExamRow, now = Date.now()): ExamState {
  if (e.status === "closed") return "closed";
  if (e.end_at && now >= Date.parse(e.end_at)) return "closed";
  if (e.status === "open") return e.start_at && now < Date.parse(e.start_at) ? "scheduled" : "open";
  return "ready";
}

/** 혼자 보는 실전 연습은 제출하는 순간 바로 마감(=결과 공개) */
function stateFor(e: ExamRow, s: SessionRow | null): ExamState {
  if (e.owner && s?.submitted_at) return "closed";
  return examState(e);
}

function shuffle<T>(a: T[]): T[] {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 과목마다 여러 해 기출에서 골고루 20문항 뽑기 (번호 순서는 섞음) */
function pickQuestions(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const s of SUBJECTS) {
    const byYear = new Map<number, string[]>();
    for (const x of shuffle(PLAYABLE.filter((p) => p.subject === s))) {
      byYear.set(x.year, [...(byYear.get(x.year) ?? []), x.id]);
    }
    const picked: string[] = [];
    const lists = [...byYear.values()];
    // 해마다 돌아가며 한 문제씩
    for (let i = 0; picked.length < PER_SUBJECT && lists.some((l) => l.length > i); i++) {
      for (const l of lists) if (l[i] && picked.length < PER_SUBJECT) picked.push(l[i]);
    }
    out[s] = shuffle(picked);
  }
  return out;
}

async function getExam(id: number): Promise<ExamRow | null> {
  const rows = await q<ExamRow>("SELECT * FROM exams WHERE id = $1", [id]);
  return rows[0] ?? null;
}

async function getSession(id: number, code: string): Promise<SessionRow | null> {
  const rows = await q<SessionRow>("SELECT * FROM exam_sessions WHERE exam_id = $1 AND code = $2", [id, code]);
  return rows[0] ?? null;
}

/** 채점 */
export function score(qids: Record<string, string[]>, subjects: string[], answers: Record<string, number>): ExamResult {
  const list: SubjectScore[] = subjects.map((name) => {
    const ids = qids[name] ?? [];
    const correct = ids.filter((id) => BY_ID.get(id)?.answers.includes(answers[id])).length;
    const total = ids.length;
    const sc = total ? Math.round((correct / total) * 100) : 0;
    return { name, correct, total, score: sc, fail: sc < PASS_SUBJECT };
  });
  const total = list.length ? Math.round((list.reduce((a, b) => a + b.score, 0) / list.length) * 10) / 10 : 0;
  const answered = Object.keys(answers).length;
  return { total, pass: total >= PASS_TOTAL && list.every((x) => !x.fail), subjects: list, answered };
}

/** 시간이 지났는데 제출하지 않은 응시는 저장된 답으로 자동 제출 */
async function finalizeIfExpired(exam: ExamRow, s: SessionRow): Promise<SessionRow> {
  if (s.submitted_at || Date.now() < Date.parse(s.deadline) + GRACE_MS) return s;
  return finalize(exam, s, s.deadline);
}

async function finalize(exam: ExamRow, s: SessionRow, at?: string): Promise<SessionRow> {
  const result = score(JSON.parse(exam.qids), JSON.parse(s.subjects), JSON.parse(s.answers));
  const rows = await q<SessionRow>(
    `UPDATE exam_sessions SET submitted_at = COALESCE(submitted_at, $3::timestamptz), result = $4
      WHERE exam_id = $1 AND code = $2 RETURNING *`,
    [exam.id, s.code, at ?? new Date().toISOString(), JSON.stringify(result)],
  );
  if (exam.owner) await q("UPDATE exams SET status = 'closed' WHERE id = $1", [exam.id]);
  return rows[0];
}

/** 마감된 모의고사에서 틀리거나 안 푼 문제를 오답노트로 (한 번만) */
async function importWrongs(exam: ExamRow, s: SessionRow) {
  if (s.imported || !s.submitted_at) return;
  const claim = await q(
    "UPDATE exam_sessions SET imported = true WHERE exam_id = $1 AND code = $2 AND imported = false RETURNING 1",
    [exam.id, s.code],
  );
  if (!claim.length) return; // 다른 요청이 이미 옮김
  const qids: Record<string, string[]> = JSON.parse(exam.qids);
  const answers: Record<string, number> = JSON.parse(s.answers);
  // 한 문제도 안 풀고 끝난 응시는 100문제가 한꺼번에 쏟아지지 않게 넣지 않음
  if (Object.keys(answers).length === 0) return;
  const day = todayKST();
  for (const sub of JSON.parse(s.subjects) as string[]) {
    for (const qid of qids[sub] ?? []) {
      if (BY_ID.get(qid)?.answers.includes(answers[qid])) continue;
      await q(
        `INSERT INTO reviews (code, qid, stage, wrong_day, due_day, conquered, guessed, wrong_count, source, updated_at)
         VALUES ($1, $2, 0, $3, $4, false, false, 1, 'exam', now())
         ON CONFLICT (code, qid) DO UPDATE SET stage = 0, wrong_day = $3, due_day = $4, conquered = false,
           guessed = false, wrong_count = reviews.wrong_count + 1, source = 'exam', updated_at = now()`,
        [s.code, qid, day, addDays(day, REVIEW_OFFSETS[0])],
      );
    }
  }
}

// ───────────── 학생 ─────────────

/** 학생이 볼 수 있는 모의고사 목록 */
export async function studentExams(code: string) {
  const [exams, sessions] = await Promise.all([
    q<ExamRow>("SELECT * FROM exams WHERE status <> 'ready' AND (owner IS NULL OR owner = $1) ORDER BY id DESC", [code]),
    q<SessionRow>("SELECT * FROM exam_sessions WHERE code = $1", [code]),
  ]);
  const out = [];
  for (const e of exams) {
    let s = sessions.find((x) => x.exam_id === e.id) ?? null;
    if (s) s = await finalizeIfExpired(e, s);
    const state = stateFor(e, s);
    if (state === "closed" && !s) continue; // 응시하지 않고 끝난 회차는 숨김
    if (state === "closed" && s) await importWrongs(e, s);
    if (state === "scheduled" || state === "open" || s) {
      const result: ExamResult | null = s?.result ? JSON.parse(s.result) : null;
      out.push({
        id: e.id,
        title: e.title,
        minutes: e.minutes,
        state,
        personal: !!e.owner,
        startAt: iso(e.start_at),
        endAt: iso(e.end_at),
        my: s
          ? {
              submitted: !!s.submitted_at,
              deadline: iso(s.deadline),
              answered: Object.keys(JSON.parse(s.answers)).length,
              // 점수는 마감 뒤에만
              total: state === "closed" && result ? result.total : null,
              pass: state === "closed" && result ? result.pass : null,
            }
          : null,
      });
    }
  }
  return out;
}

/** 응시 시작 또는 이어서 풀기 */
export async function startOrResume(id: number, code: string, subjects: string[]) {
  const exam = await getExam(id);
  if (!exam || (exam.owner && exam.owner !== code)) return { error: "모의고사를 찾을 수 없어요." };
  const state = examState(exam);
  let s = await getSession(id, code);
  if (!s) {
    if (state !== "open") return { error: state === "closed" ? "이미 마감된 모의고사예요." : "아직 열리지 않은 모의고사예요." };
    if (subjects.length === 0) return { error: "먼저 [내 정보]에서 시험 과목을 골라 주세요." };
    let deadline = Date.now() + exam.minutes * 60_000;
    if (exam.end_at) deadline = Math.min(deadline, Date.parse(exam.end_at));
    await q(
      `INSERT INTO exam_sessions (exam_id, code, subjects, deadline) VALUES ($1, $2, $3, $4)
       ON CONFLICT (exam_id, code) DO NOTHING`,
      [id, code, JSON.stringify(subjects), new Date(deadline).toISOString()],
    );
    s = (await getSession(id, code))!;
  }
  s = await finalizeIfExpired(exam, s);
  if (s.submitted_at) return { submitted: true as const, id };

  const qids: Record<string, string[]> = JSON.parse(exam.qids);
  const mySubjects: string[] = JSON.parse(s.subjects);
  return {
    submitted: false as const,
    id,
    title: exam.title,
    deadline: iso(s.deadline)!,
    now: new Date().toISOString(),
    answers: JSON.parse(s.answers) as Record<string, number>,
    sections: mySubjects.map((name) => ({
      subject: name,
      questions: (qids[name] ?? []).map((qid) => publicQuestion(BY_ID.get(qid)!)),
    })),
  };
}

/** 답 저장 (여러 개를 한꺼번에 보내도 됨). choice 0 = 답 지우기 */
export async function saveAnswers(id: number, code: string, patch: Record<string, number>) {
  const exam = await getExam(id);
  const s = await getSession(id, code);
  if (!exam || !s) return { error: "응시 기록이 없어요." };
  if (s.submitted_at) return { error: "이미 제출했어요." };
  if (Date.now() > Date.parse(s.deadline) + GRACE_MS) {
    await finalize(exam, s, s.deadline);
    return { error: "시간이 끝나 자동으로 제출됐어요." };
  }
  const allowed = new Set<string>();
  const qids: Record<string, string[]> = JSON.parse(exam.qids);
  for (const sub of JSON.parse(s.subjects) as string[]) for (const x of qids[sub] ?? []) allowed.add(x);
  const answers: Record<string, number> = JSON.parse(s.answers);
  for (const [qid, v] of Object.entries(patch)) {
    if (!allowed.has(qid)) continue;
    const c = Number(v);
    if (c === 0) delete answers[qid];
    else if ([1, 2, 3, 4].includes(c)) answers[qid] = c;
  }
  await q("UPDATE exam_sessions SET answers = $3 WHERE exam_id = $1 AND code = $2", [id, code, JSON.stringify(answers)]);
  return { ok: true, answered: Object.keys(answers).length };
}

export async function submit(id: number, code: string, patch?: Record<string, number>) {
  if (patch && Object.keys(patch).length) {
    const r = await saveAnswers(id, code, patch);
    if ("error" in r && r.error !== "시간이 끝나 자동으로 제출됐어요.") return r;
  }
  const exam = await getExam(id);
  const s = await getSession(id, code);
  if (!exam || !s) return { error: "응시 기록이 없어요." };
  if (!s.submitted_at) await finalize(exam, s);
  return { ok: true };
}

const MARK = ["①", "②", "③", "④"];

/** 결과 (마감 뒤에만) */
export async function studentResult(id: number, code: string) {
  const exam = await getExam(id);
  if (!exam) return { error: "모의고사를 찾을 수 없어요." };
  let s = await getSession(id, code);
  if (!s) return { error: "이 모의고사에 응시하지 않았어요." };
  s = await finalizeIfExpired(exam, s);
  if (stateFor(exam, s) !== "closed") {
    return { waiting: true as const, title: exam.title, endAt: iso(exam.end_at), submitted: !!s.submitted_at };
  }
  if (!s.submitted_at) s = await finalize(exam, s, s.deadline);
  await importWrongs(exam, s);
  const result: ExamResult = JSON.parse(s.result!);
  const answers: Record<string, number> = JSON.parse(s.answers);
  const qids: Record<string, string[]> = JSON.parse(exam.qids);
  const stars = new Set(await starIds(code));
  return {
    waiting: false as const,
    title: exam.title,
    personal: !!exam.owner,
    result,
    review: result.subjects.map((sub) => ({
      subject: sub.name,
      items: (qids[sub.name] ?? []).map((qid, i) => {
        const x = BY_ID.get(qid)!;
        const mine = answers[qid] ?? 0;
        return {
          n: i + 1,
          qid,
          ...publicQuestion(x),
          mine,
          correct: x.answers.includes(mine),
          answer: x.allCorrect ? "전체 정답" : x.answers.map((a) => MARK[a - 1]).join(", "),
          answers: x.answers,
          starred: stars.has(qid),
        };
      }),
    })),
  };
}

/** 홈 화면용: 지금 풀 수 있는 모의고사 하나 */
export async function openExamForHome(code: string) {
  const list = await studentExams(code);
  const e = list.find((x) => x.state === "open" && !x.personal && !x.my?.submitted);
  return e ? { id: e.id, title: e.title, endAt: e.endAt, started: !!e.my } : null;
}

// ───────────── 혼자 보는 실전 연습 ─────────────

/** 실전 연습에 고를 수 있는 연도 (문제가 있는 해) */
export const PRACTICE_YEARS = [...new Set(PLAYABLE.map((x) => x.year))].sort((a, b) => b - a);

/**
 * 혼자 보는 실전 연습 만들기.
 * source = "mix"(여러 해 섞어서) 또는 연도("2025" 등: 그해 기출을 번호 순서 그대로)
 * 풀고 있는 연습이 있으면 새로 만들지 않고 그것을 돌려줌.
 */
export async function startPractice(code: string, subjects: string[], source: string) {
  if (subjects.length === 0) return { error: "먼저 [마이페이지]에서 시험 과목을 골라 주세요." };
  const going = await q<{ id: number }>(
    `SELECT e.id FROM exams e LEFT JOIN exam_sessions s ON s.exam_id = e.id AND s.code = e.owner
      WHERE e.owner = $1 AND e.status = 'open' AND s.submitted_at IS NULL LIMIT 1`,
    [code],
  );
  if (going[0]) return { id: going[0].id, resumed: true };

  let qids: Record<string, string[]>;
  let title: string;
  if (source === "mix") {
    const all = pickQuestions();
    qids = Object.fromEntries(subjects.map((s) => [s, all[s] ?? []]));
    title = "실전 연습 · 여러 해 섞어서";
  } else {
    const year = Number(source);
    if (!PRACTICE_YEARS.includes(year)) return { error: "연도를 다시 골라 주세요." };
    qids = Object.fromEntries(
      subjects.map((s) => [
        s,
        PLAYABLE.filter((x) => x.subject === s && x.year === year)
          .sort((a, b) => a.no - b.no)
          .map((x) => x.id),
      ]),
    );
    title = `실전 연습 · ${year}년 기출`;
  }
  const rows = await q<{ id: number }>(
    "INSERT INTO exams (title, qids, minutes, status, owner) VALUES ($1, $2, $3, 'open', $4) RETURNING id",
    [title, JSON.stringify(qids), DEFAULT_MINUTES, code],
  );
  return { id: rows[0].id, resumed: false };
}

/** 풀다 만 실전 연습 그만두기 (기록 삭제) */
export async function quitPractice(id: number, code: string) {
  const e = await getExam(id);
  if (!e || e.owner !== code) return { error: "연습을 찾을 수 없어요." };
  const s = await getSession(id, code);
  if (s?.submitted_at) return { error: "이미 제출한 연습은 지울 수 없어요." };
  await q("DELETE FROM exam_sessions WHERE exam_id = $1", [id]);
  await q("DELETE FROM exams WHERE id = $1", [id]);
  return { ok: true };
}

// ───────────── 교수 ─────────────

export async function createExam(input: { title: string; minutes: number; startAt: string | null; endAt: string | null }) {
  const rows = await q<{ id: number }>(
    "INSERT INTO exams (title, qids, minutes, start_at, end_at) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [input.title, JSON.stringify(pickQuestions()), input.minutes, input.startAt, input.endAt],
  );
  return rows[0].id;
}

export async function setExamStatus(id: number, status: "open" | "closed" | "ready") {
  // 마감한 회차를 다시 열 때 지난 마감일이 있으면 지움
  if (status === "open") {
    await q("UPDATE exams SET status = 'open', end_at = CASE WHEN end_at <= now() THEN NULL ELSE end_at END WHERE id = $1", [id]);
  } else {
    await q("UPDATE exams SET status = $2 WHERE id = $1", [id, status]);
  }
}

export async function deleteExam(id: number) {
  const n = await q("SELECT 1 FROM exam_sessions WHERE exam_id = $1 LIMIT 1", [id]);
  if (n.length) return { error: "응시한 학생이 있는 회차는 지울 수 없어요. 대신 마감해 주세요." };
  await q("DELETE FROM exams WHERE id = $1", [id]);
  return { ok: true };
}

export async function nextExamTitle() {
  const r = await q<{ n: string | number }>("SELECT count(*) AS n FROM exams WHERE owner IS NULL");
  return `${Number(r[0].n) + 1}회 모의고사`;
}

/** 교수용 목록 + 통계 */
export async function profExams() {
  const [exams, sessions] = await Promise.all([
    q<ExamRow>("SELECT * FROM exams WHERE owner IS NULL ORDER BY id DESC"),
    q<SessionRow & { name: string }>(
      "SELECT es.*, s.name FROM exam_sessions es LEFT JOIN students s ON s.code = es.code",
    ),
  ]);
  const out = [];
  for (const e of exams) {
    const mine = [];
    for (const s of sessions.filter((x) => x.exam_id === e.id)) mine.push({ ...(await finalizeIfExpired(e, s)), name: s.name });
    out.push(examStats(e, mine));
  }
  return out;
}

function examStats(e: ExamRow, sessions: (SessionRow & { name: string })[]) {
  const done = sessions.filter((s) => s.submitted_at && s.result);
  const results = done.map((s) => ({ s, r: JSON.parse(s.result!) as ExamResult }));
  const totals = results.map((x) => x.r.total);
  const avg = totals.length ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10 : null;
  const bins = [
    { label: "40점 미만", min: 0, max: 40 },
    { label: "40~59점", min: 40, max: 60 },
    { label: "60~79점", min: 60, max: 80 },
    { label: "80점 이상", min: 80, max: 101 },
  ].map((b) => ({ label: b.label, n: totals.filter((t) => t >= b.min && t < b.max).length }));

  // 과목별 평균
  const subj = new Map<string, number[]>();
  for (const { r } of results) for (const x of r.subjects) subj.set(x.name, [...(subj.get(x.name) ?? []), x.score]);
  const subjects = [...subj.entries()]
    .map(([name, arr]) => ({
      name,
      n: arr.length,
      avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
      fails: arr.filter((v) => v < PASS_SUBJECT).length,
    }))
    .sort((a, b) => SUBJECTS.indexOf(a.name as never) - SUBJECTS.indexOf(b.name as never));

  // 많이 틀린 문제
  const qstat = new Map<string, { n: number; ok: number; picks: number[] }>();
  for (const { s } of results) {
    const answers: Record<string, number> = JSON.parse(s.answers);
    const qids: Record<string, string[]> = JSON.parse(e.qids);
    for (const sub of JSON.parse(s.subjects) as string[]) {
      for (const qid of qids[sub] ?? []) {
        const st = qstat.get(qid) ?? { n: 0, ok: 0, picks: [0, 0, 0, 0, 0] };
        const c = answers[qid] ?? 0;
        st.n++;
        st.picks[c]++;
        if (BY_ID.get(qid)?.answers.includes(c)) st.ok++;
        qstat.set(qid, st);
      }
    }
  }
  const hardest = [...qstat.entries()]
    .filter(([, v]) => v.n >= 1)
    .map(([qid, v]) => {
      const x = BY_ID.get(qid)!;
      let topWrong = 0;
      for (let c = 1; c <= 4; c++) if (!x.answers.includes(c) && v.picks[c] > (v.picks[topWrong] ?? 0)) topWrong = c;
      return {
        qid,
        subject: x.subject,
        year: x.year,
        no: x.no,
        text: x.text,
        options: x.options,
        answer: x.allCorrect ? "전체 정답" : x.answers.map((a) => MARK[a - 1]).join(", "),
        n: v.n,
        rate: Math.round((v.ok / v.n) * 100),
        topWrong: topWrong ? { choice: MARK[topWrong - 1], n: v.picks[topWrong] } : null,
        blank: v.picks[0],
      };
    })
    .sort((a, b) => a.rate - b.rate || b.n - a.n)
    .slice(0, 10);

  return {
    id: e.id,
    title: e.title,
    minutes: e.minutes,
    state: examState(e),
    startAt: iso(e.start_at),
    endAt: iso(e.end_at),
    started: sessions.length,
    submitted: done.length,
    avg,
    passCount: results.filter((x) => x.r.pass).length,
    bins,
    subjects,
    hardest,
    students: results
      .map(({ s, r }) => ({ name: s.name ?? "-", studentNo: s.code, total: r.total, pass: r.pass, fails: r.subjects.filter((x) => x.fail).map((x) => x.name) }))
      .sort((a, b) => b.total - a.total),
  };
}
