import "server-only";
import { q } from "./db";
import { BY_ID } from "./questions";
import { CERTS, PASS_SUBJECT, PASS_TOTAL, SUBJECTS, type CertKey } from "./subjects";

/** 주의 학생 기준 */
export const ALERT_RULES = {
  absentDays: 7, // 7일 넘게 안 들어옴
  minSubjectSolved: 5, // 과목 정답률은 5문제 넘게 푼 뒤부터 판단
  minTotalSolved: 20, // 전체 정답률은 20문제 넘게 푼 뒤부터 판단
};

type Row = {
  code: string;
  name: string;
  cert: string | null;
  subjects: string | null;
  last_seen: string | null;
  solved: string | number;
  correct: string | number;
  week: string | number;
  wrong_open: string | number;
};

/** 교수 화면: 문제를 한 문제 이상 푼 학생만 (주의 학생이 위로) */
export async function listStudents() {
  const [rows, bySubject] = await Promise.all([
    q<Row>(
      `SELECT s.code, s.name, s.cert, s.subjects, s.last_seen,
              a.solved, a.correct, a.week,
              (SELECT count(*) FROM reviews r WHERE r.code = s.code AND r.conquered = false) AS wrong_open
         FROM students s
         JOIN (SELECT code, count(*) AS solved,
                      sum(CASE WHEN correct THEN 1 ELSE 0 END) AS correct,
                      sum(CASE WHEN created_at > now() - interval '7 days' THEN 1 ELSE 0 END) AS week
                 FROM attempts GROUP BY code) a ON a.code = s.code
        ORDER BY s.last_seen DESC NULLS LAST`,
    ),
    q<{ code: string; s: number; n: string | number; c: string | number }>(
      `SELECT code, split_part(qid, '-', 2)::int AS s, count(*) AS n,
              sum(CASE WHEN correct THEN 1 ELSE 0 END) AS c
         FROM attempts GROUP BY 1, 2`,
    ),
  ]);

  const subjMap = new Map<string, { name: string; solved: number; rate: number }[]>();
  for (const r of bySubject) {
    const name = SUBJECTS[Number(r.s) - 1];
    if (!name) continue;
    const n = Number(r.n);
    const list = subjMap.get(r.code) ?? [];
    list.push({ name, solved: n, rate: Math.round((Number(r.c) / n) * 100) });
    subjMap.set(r.code, list);
  }

  const now = Date.now();
  const list = rows.map((r) => {
    const solved = Number(r.solved);
    const rate = solved ? Math.round((Number(r.correct) / solved) * 100) : 0;
    const chosen: string[] = r.subjects ? JSON.parse(r.subjects) : [];
    const subjects = (subjMap.get(r.code) ?? []).filter((x) => !chosen.length || chosen.includes(x.name));

    const alerts: string[] = [];
    const lastSeen = r.last_seen ? new Date(r.last_seen) : null;
    const absent = lastSeen ? Math.floor((now - lastSeen.getTime()) / 86400000) : null;
    if (absent !== null && absent > ALERT_RULES.absentDays) alerts.push(`${absent}일째 미접속`);
    const failing = subjects.filter((x) => x.solved > ALERT_RULES.minSubjectSolved && x.rate < PASS_SUBJECT);
    if (failing.length) alerts.push(`과락 위험: ${failing.map((x) => `${x.name} ${x.rate}%`).join(", ")}`);
    if (solved > ALERT_RULES.minTotalSolved && rate < PASS_TOTAL) alerts.push(`전체 정답률 ${rate}%`);

    return {
      studentNo: r.code,
      name: r.name,
      cert: r.cert ? (CERTS[r.cert as CertKey]?.label ?? r.cert) : null,
      lastSeen: lastSeen ? lastSeen.toISOString() : null,
      solved,
      rate,
      week: Number(r.week),
      wrongOpen: Number(r.wrong_open),
      alerts,
    };
  });
  // 주의 학생을 위로, 그 안에서는 최근 접속 순
  return [...list.filter((x) => x.alerts.length), ...list.filter((x) => !x.alerts.length)];
}

const MARK = ["①", "②", "③", "④"];

/** 신고함: 처리하지 않은 신고를 문제별로 묶어 많은 순으로 */
export async function listFlags() {
  const rows = await q<{
    qid: string;
    kind: string;
    note: string | null;
    created_at: string;
    name: string | null;
  }>(
    `SELECT f.qid, f.kind, f.note, f.created_at, s.name
       FROM flags f LEFT JOIN students s ON s.code = f.code
      WHERE f.resolved = false
      ORDER BY f.created_at DESC`,
  );
  const map = new Map<
    string,
    { error: number; confused: number; notes: { text: string; name: string; at: string }[]; last: string }
  >();
  for (const r of rows) {
    const g = map.get(r.qid) ?? { error: 0, confused: 0, notes: [], last: new Date(r.created_at).toISOString() };
    if (r.kind === "error") g.error++;
    else g.confused++;
    if (r.note) g.notes.push({ text: r.note, name: r.name ?? "-", at: new Date(r.created_at).toISOString() });
    map.set(r.qid, g);
  }
  return [...map.entries()]
    .map(([qid, g]) => {
      const x = BY_ID.get(qid);
      return {
        qid,
        subject: x?.subject ?? "",
        year: x?.year ?? 0,
        no: x?.no ?? 0,
        text: x?.text ?? qid,
        box: x?.box ?? "",
        options: x?.options ?? [],
        answer: x ? (x.allCorrect ? "전체 정답" : x.answers.map((a) => MARK[a - 1]).join(", ")) : "",
        ...g,
      };
    })
    .sort((a, b) => b.error * 2 + b.confused - (a.error * 2 + a.confused) || b.last.localeCompare(a.last));
}

export async function resolveFlags(qid: string) {
  await q("UPDATE flags SET resolved = true WHERE qid = $1 AND resolved = false", [qid]);
}
