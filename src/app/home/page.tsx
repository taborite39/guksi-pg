"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell, { Card, ErrorText, Loading } from "@/components/Shell";
import { api } from "@/components/api";
import { fmtDateTime } from "@/components/format";

type Home = {
  needsSetup?: boolean;
  code: string;
  name: string;
  exam: { date: string; daysLeft: number } | null;
  streak: {
    current: number;
    best: number;
    studiedToday: boolean;
    total: number;
    week: { day: string; studied: boolean }[];
  };
  openExam: { id: number; title: string; endAt: string | null; started: boolean } | null;
  today: { solved: number; correct: number };
  daily: { done: number; total: number; kinds: { review: number; weak: number; new: number } };
  subjects: { name: string; idx: number; solved: number; rate: number | null; total: number }[];
  wrong: { open: number; conquered: number };
};

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

function weekday(day: string) {
  return WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()];
}

/** 시험까지 남은 날 */
function ExamBanner({ exam }: { exam: { date: string; daysLeft: number } }) {
  const [y, m, dd] = exam.date.split("-").map(Number);
  return (
    <div className="flex items-center justify-between rounded-2xl bg-navy px-5 py-4 text-white shadow-sm">
      <div>
        <p className="text-sm text-white/70">필기시험까지</p>
        <p className="text-sm text-white/70">
          {y}. {m}. {dd}. ({weekday(exam.date)})
        </p>
      </div>
      <p className="text-4xl font-extrabold tracking-tight">{exam.daysLeft === 0 ? "D-DAY" : `D-${exam.daysLeft}`}</p>
    </div>
  );
}

/** 최근 7일 공부한 날 */
function WeekDots({ week }: { week: { day: string; studied: boolean }[] }) {
  return (
    <div className="grid grid-cols-7 gap-1 text-center">
      {week.map((w, i) => {
        const today = i === week.length - 1;
        return (
          <div key={w.day} className="space-y-1">
            <p className={`text-xs ${today ? "font-bold text-navy" : "text-muted"}`}>{today ? "오늘" : weekday(w.day)}</p>
            <div
              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                w.studied ? "bg-orange-500 text-white" : today ? "border-2 border-dashed border-navy/40" : "bg-paper"
              }`}
            >
              {w.studied ? "✓" : ""}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [d, setD] = useState<Home | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<Home>("/api/home", undefined, { loginPath: "/login" })
      .then((x) => (x.needsSetup ? router.replace("/setup") : setD(x)))
      .catch((e) => setErr(e.message));
  }, [router]);

  if (err) return <Shell><ErrorText>{err}</ErrorText></Shell>;
  if (!d) return <Shell><Loading /></Shell>;

  const pct = d.daily.total ? Math.round((d.daily.done / d.daily.total) * 100) : 0;
  const finished = d.daily.total > 0 && d.daily.done >= d.daily.total;

  return (
    <Shell sub={`${d.name} 님, 오늘도 화이팅!`}>
      {d.exam && d.exam.daysLeft >= 0 && <ExamBanner exam={d.exam} />}

      {d.openExam && (
        <Link
          href={d.openExam.started ? `/exam/take?id=${d.openExam.id}` : "/exam"}
          className="flex items-center justify-between gap-3 rounded-2xl border-2 border-navy bg-white px-4 py-3.5 shadow-sm"
        >
          <div>
            <p className="font-bold">📝 {d.openExam.title} 진행 중</p>
            <p className="text-sm text-muted">
              {d.openExam.endAt ? `마감 ${fmtDateTime(d.openExam.endAt)}` : "교수님이 마감하기 전까지"}
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-navy px-3 py-2 text-sm font-bold text-white">
            {d.openExam.started ? "이어서 풀기" : "응시하기"}
          </span>
        </Link>
      )}

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-muted">오늘 푼 문제</p>
            <p className="mt-1 text-4xl font-extrabold text-navy">
              {d.today.solved}
              <span className="ml-1 text-lg font-bold text-muted">문제</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-muted">연속 공부</p>
            <p className={`mt-1 text-4xl font-extrabold ${d.streak.current ? "text-orange-500" : "text-line"}`}>
              {d.streak.current ? "🔥" : ""}
              {d.streak.current}
              <span className="ml-1 text-lg font-bold text-muted">일</span>
            </p>
          </div>
        </div>
        {d.today.solved > 0 && (
          <p className="text-sm text-muted">
            맞힌 문제 <b className="text-ok">{d.today.correct}</b> · 틀린 문제{" "}
            <b className="text-bad">{d.today.solved - d.today.correct}</b>
          </p>
        )}
        <WeekDots week={d.streak.week} />
        <p className="rounded-xl bg-paper px-3 py-2 text-center text-sm font-bold">
          {d.streak.studiedToday
            ? `오늘도 했어요! ${d.streak.current}일째 연속 공부 중`
            : d.streak.current
              ? `오늘 한 문제만 풀어도 ${d.streak.current + 1}일째 연속이에요`
              : "오늘 한 문제만 풀어도 연속 공부가 시작돼요"}
          {d.streak.best > d.streak.current && <span className="ml-1 font-normal text-muted">(최고 {d.streak.best}일)</span>}
        </p>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold">오늘의 20문제</h2>
          <span className="font-bold text-navy">
            {d.daily.done} / {d.daily.total}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-paper">
          <div className="h-full rounded-full bg-navy transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {d.daily.kinds.review > 0 && (
            <span className="rounded-full bg-bad-bg px-3 py-1 text-bad">다시 풀 문제 {d.daily.kinds.review}</span>
          )}
          {d.daily.kinds.weak > 0 && (
            <span className="rounded-full bg-warn-bg px-3 py-1">약한 과목 {d.daily.kinds.weak}</span>
          )}
          {d.daily.kinds.new > 0 && (
            <span className="rounded-full bg-navy/10 px-3 py-1 text-navy">새 문제 {d.daily.kinds.new}</span>
          )}
        </div>
        {finished ? (
          <p className="rounded-xl bg-ok-bg px-4 py-3 text-center font-bold text-ok">✓ 오늘의 20문제 완료! 내일 또 만나요</p>
        ) : (
          <Link
            href="/solve?mode=today"
            className="block w-full rounded-xl bg-navy px-4 py-3.5 text-center text-base font-bold text-white"
          >
            {d.daily.done ? "이어서 풀기" : "시작하기"}
          </Link>
        )}
      </Card>

      {d.wrong.open > 0 && (
        <Link href="/wrong" className="block">
          <Card className="flex items-center justify-between">
            <div>
              <p className="font-bold">오답노트</p>
              <p className="text-sm text-muted">
                다시 풀 문제 {d.wrong.open}개 · 정복 {d.wrong.conquered}개
              </p>
            </div>
            <span className="text-2xl text-navy">›</span>
          </Card>
        </Link>
      )}

      <Card className="space-y-2">
        <h2 className="text-lg font-bold">과목별 풀기</h2>
        {d.subjects.map((s) => (
          <Link
            key={s.name}
            href={`/solve?mode=subject&s=${s.idx}`}
            className="flex items-center justify-between rounded-xl border border-line px-4 py-3"
          >
            <div>
              <p className="font-bold">{s.name}</p>
              <p className="text-sm text-muted">
                {s.solved}번 풂 · 문제 {s.total}개
              </p>
            </div>
            <div className="text-right">
              {s.rate === null ? (
                <span className="text-sm text-muted">아직 기록 없음</span>
              ) : (
                <span className={`text-lg font-extrabold ${s.rate >= 60 ? "text-ok" : s.rate >= 40 ? "text-navy" : "text-bad"}`}>
                  {s.rate}%
                </span>
              )}
            </div>
          </Link>
        ))}
        <p className="pt-1 text-xs text-muted">합격선: 과목마다 40% 이상, 전체 평균 60% 이상</p>
      </Card>
    </Shell>
  );
}
