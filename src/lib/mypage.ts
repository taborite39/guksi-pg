import "server-only";
import { q } from "./db";
import { BY_ID } from "./questions";
import { CERTS, PASS_SUBJECT, PASS_TOTAL, type CertKey } from "./subjects";
import { addDays, computeStreak, examInfo, todayKST, type Student } from "./study";
import { studentExams } from "./exam";

const MIN_FOR_PREDICT = 5; // 과목마다 5문제 넘게 풀어야 합격 예측

/** 마이페이지: 내 학습 통계 한눈에 */
export async function myPage(st: Student) {
  const today = todayKST();
  const [attempts, reviews, exams, exam] = await Promise.all([
    q<{ qid: string; correct: boolean; confidence: string; day: string }>(
      "SELECT qid, correct, confidence, day FROM attempts WHERE code = $1 ORDER BY id",
      [st.code],
    ),
    q<{ qid: string; conquered: boolean }>("SELECT qid, conquered FROM reviews WHERE code = $1", [st.code]),
    studentExams(st.code),
    examInfo(today),
  ]);

  // 전체
  const solved = attempts.length;
  const correct = attempts.filter((a) => a.correct).length;
  const days = [...new Set(attempts.map((a) => a.day))];
  const streak = computeStreak(days, today);

  // 과목별 (내 시험 과목 기준) + 최근 20문제 정답률
  const subjects = st.subjects.map((name) => {
    const list = attempts.filter((a) => BY_ID.get(a.qid)?.subject === name);
    const ok = list.filter((a) => a.correct).length;
    const recent = list.slice(-20);
    return {
      name,
      solved: list.length,
      rate: list.length ? Math.round((ok / list.length) * 100) : null,
      recentRate: recent.length >= 10 ? Math.round((recent.filter((a) => a.correct).length / recent.length) * 100) : null,
      wrongOpen: reviews.filter((r) => !r.conquered && BY_ID.get(r.qid)?.subject === name).length,
    };
  });

  // 합격 예측: 모든 과목을 충분히 풀었을 때만
  const ready = subjects.length > 0 && subjects.every((s) => s.solved > MIN_FOR_PREDICT);
  const avg = ready ? Math.round(subjects.reduce((a, s) => a + (s.rate ?? 0), 0) / subjects.length) : null;
  const fails = subjects.filter((s) => s.rate !== null && s.solved > MIN_FOR_PREDICT && s.rate < PASS_SUBJECT);
  const prediction = {
    ready,
    avg,
    pass: ready && avg !== null && avg >= PASS_TOTAL && fails.length === 0,
    fails: fails.map((s) => s.name),
    needMore: subjects.filter((s) => s.solved <= MIN_FOR_PREDICT).map((s) => s.name),
  };

  // 확신도별 정답률
  const confidence = (["확실", "애매", "모름"] as const).map((c) => {
    const list = attempts.filter((a) => a.confidence === c);
    const ok = list.filter((a) => a.correct).length;
    return { label: c, n: list.length, rate: list.length ? Math.round((ok / list.length) * 100) : null };
  });
  const sureWrong = attempts.filter((a) => a.confidence === "확실" && !a.correct).length;

  // 최근 4주 (7일씩, 오래된 주부터)
  const weeks = Array.from({ length: 4 }, (_, i) => {
    const from = addDays(today, -27 + i * 7);
    const to = addDays(from, 6);
    const list = attempts.filter((a) => a.day >= from && a.day <= to);
    const ok = list.filter((a) => a.correct).length;
    return { from, to, n: list.length, rate: list.length ? Math.round((ok / list.length) * 100) : null };
  });

  // 이번 달 달력 (날짜별 푼 문제 수)
  const month = today.slice(0, 7);
  const perDay: Record<string, number> = {};
  for (const a of attempts) if (a.day.startsWith(month)) perDay[a.day] = (perDay[a.day] ?? 0) + 1;

  return {
    name: st.name,
    studentNo: st.code,
    cert: st.cert ? CERTS[st.cert as CertKey].label : null,
    certKey: st.cert,
    subjects: st.subjects,
    exam,
    total: { solved, correct, rate: solved ? Math.round((correct / solved) * 100) : null, days: days.length },
    streak: { current: streak.current, best: streak.best, studiedToday: streak.studiedToday },
    prediction,
    bySubject: subjects,
    confidence,
    sureWrong,
    weeks,
    calendar: { month, today, perDay },
    wrong: {
      open: reviews.filter((r) => !r.conquered).length,
      conquered: reviews.filter((r) => r.conquered).length,
    },
    exams: exams
      .filter((e) => e.my)
      .map((e) => ({ id: e.id, title: e.title, state: e.state, submitted: e.my!.submitted, total: e.my!.total, pass: e.my!.pass })),
  };
}
