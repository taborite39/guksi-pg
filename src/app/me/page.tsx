"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell, { Button, Card, ErrorText, Loading } from "@/components/Shell";
import SubjectPicker from "@/components/SubjectPicker";
import { api } from "@/components/api";
import type { CertKey } from "@/lib/subjects";

type My = {
  name: string;
  studentNo: string;
  cert: string | null;
  certKey: CertKey | null;
  subjects: string[];
  exam: { date: string; daysLeft: number } | null;
  total: { solved: number; correct: number; rate: number | null; days: number };
  streak: { current: number; best: number; studiedToday: boolean };
  prediction: { ready: boolean; avg: number | null; pass: boolean; fails: string[]; needMore: string[] };
  bySubject: { name: string; solved: number; rate: number | null; recentRate: number | null; wrongOpen: number }[];
  confidence: { label: string; n: number; rate: number | null }[];
  sureWrong: number;
  weeks: { from: string; to: string; n: number; rate: number | null }[];
  calendar: { month: string; today: string; perDay: Record<string, number> };
  wrong: { open: number; conquered: number };
  exams: { id: number; title: string; state: string; submitted: boolean; total: number | null; pass: boolean | null }[];
};

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const rateColor = (r: number | null) => (r === null ? "text-muted" : r < 40 ? "text-bad" : r >= 60 ? "text-ok" : "text-navy");

export default function MyPage() {
  const router = useRouter();
  const [d, setD] = useState<My | null>(null);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(
    () =>
      api<My>("/api/mypage", undefined, { loginPath: "/login" })
        .then(setD)
        .catch((e) => setErr(e.message)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function logout() {
    await api("/api/logout", { method: "POST" });
    router.replace("/login");
  }

  if (err) return <Shell title="마이페이지"><ErrorText>{err}</ErrorText></Shell>;
  if (!d) return <Shell title="마이페이지"><Loading /></Shell>;

  return (
    <Shell title="마이페이지" sub={`${d.name} · ${d.studentNo}`}>
      {/* 요약 */}
      <Card className="space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xl font-extrabold">{d.name}</p>
            <p className="text-sm text-muted">{d.cert ?? "자격 미선택"}</p>
          </div>
          {d.exam && d.exam.daysLeft >= 0 && (
            <span className="rounded-full bg-navy px-3 py-1 text-sm font-bold text-white">
              {d.exam.daysLeft === 0 ? "D-DAY" : `D-${d.exam.daysLeft}`}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          <Mini label="푼 문제" value={d.total.solved} />
          <Mini label="정답률" value={d.total.rate === null ? "-" : `${d.total.rate}%`} cls={rateColor(d.total.rate)} />
          <Mini label="공부한 날" value={`${d.total.days}일`} />
          <Mini label="연속" value={`${d.streak.current}일`} sub={d.streak.best > d.streak.current ? `최고 ${d.streak.best}` : undefined} />
        </div>
      </Card>

      {/* 합격 예측 */}
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">합격 예측</h2>
        {d.prediction.ready ? (
          <>
            <p
              className={`rounded-xl px-4 py-3 text-center font-bold ${d.prediction.pass ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad"}`}
            >
              {d.prediction.pass ? "✓ 지금 실력이면 합격권이에요" : "✕ 아직 불합격권이에요"}
              <span className="block text-sm font-normal">
                과목 평균 {d.prediction.avg}점
                {d.prediction.fails.length > 0 && ` · 과락 위험: ${d.prediction.fails.join(", ")}`}
              </span>
            </p>
            <p className="text-xs text-muted">연습 문제 정답률로 계산한 예상이에요. 모의고사로 실제 실력을 확인해 보세요.</p>
          </>
        ) : (
          <p className="rounded-xl bg-paper px-4 py-3 text-sm text-muted">
            과목마다 5문제 넘게 풀면 합격 예측이 나와요.
            <br />더 풀어야 하는 과목: <b className="text-ink">{d.prediction.needMore.join(", ")}</b>
          </p>
        )}
      </Card>

      {/* 과목별 */}
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">과목별 정답률</h2>
        {d.bySubject.map((s) => (
          <div key={s.name}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-bold">{s.name}</span>
              <span className="text-sm">
                <b className={rateColor(s.rate)}>{s.rate === null ? "기록 없음" : `${s.rate}%`}</b>
                <span className="ml-1 text-xs text-muted">({s.solved}문제)</span>
              </span>
            </div>
            <div className="relative mt-1 h-2.5 rounded-full bg-paper">
              <div
                className={`h-full rounded-full ${s.rate === null ? "" : s.rate < 40 ? "bg-bad" : s.rate >= 60 ? "bg-ok" : "bg-navy"}`}
                style={{ width: `${s.rate ?? 0}%` }}
              />
              <div className="absolute inset-y-[-2px] left-[40%] w-0.5 bg-bad/50" />
              <div className="absolute inset-y-[-2px] left-[60%] w-0.5 bg-ok/50" />
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {s.recentRate !== null && (
                <>
                  최근 20문제 {s.recentRate}%{" "}
                  {s.rate !== null && s.recentRate > s.rate ? "▲ 오르는 중" : s.rate !== null && s.recentRate < s.rate ? "▼ 내려가는 중" : ""}
                  {" · "}
                </>
              )}
              남은 오답 {s.wrongOpen}개
              <Link href={`/solve?mode=subject&s=${subjectIdx(s.name)}`} className="float-right font-bold text-navy">
                풀기 ›
              </Link>
            </p>
          </div>
        ))}
        <p className="text-xs text-muted">빨간 줄 40%(과락선) · 초록 줄 60%(합격선)</p>
      </Card>

      {/* 오답노트 */}
      <Link href="/wrong" className="block">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-lg font-bold">오답노트</p>
            <p className="text-sm text-muted">
              다시 풀 문제 <b className="text-bad">{d.wrong.open}</b>개 · 정복 <b className="text-ok">{d.wrong.conquered}</b>개
            </p>
          </div>
          <span className="text-2xl text-navy">›</span>
        </Card>
      </Link>

      {/* 공부 달력 + 주간 */}
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">공부 달력</h2>
        <MonthCalendar {...d.calendar} />
        <h3 className="pt-2 text-sm font-bold text-muted">최근 4주</h3>
        <WeekBars weeks={d.weeks} />
      </Card>

      {/* 확신도 */}
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">내 확신은 얼마나 맞았을까?</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          {d.confidence.map((c) => (
            <div key={c.label} className="rounded-xl bg-paper py-2">
              <p className="text-sm font-bold">{c.label}</p>
              <p className={`text-xl font-extrabold ${rateColor(c.rate)}`}>{c.rate === null ? "-" : `${c.rate}%`}</p>
              <p className="text-xs text-muted">{c.n}문제</p>
            </div>
          ))}
        </div>
        {d.sureWrong > 0 && (
          <p className="rounded-xl bg-warn-bg px-3 py-2 text-sm">
            <b>&lsquo;확실&rsquo;이라고 했는데 틀린 문제가 {d.sureWrong}개</b> 있어요. 잘못 알고 있는 개념일 수 있으니 오답노트에서 꼭 다시 보세요.
          </p>
        )}
      </Card>

      {/* 모의고사 기록 */}
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">모의고사 기록</h2>
        {d.exams.length === 0 ? (
          <p className="text-sm text-muted">아직 본 모의고사가 없어요.</p>
        ) : (
          <div className="divide-y divide-line">
            {d.exams.map((e) => (
              <Link
                key={e.id}
                href={e.state === "closed" ? `/exam/result?id=${e.id}` : "/exam"}
                className="flex items-center justify-between py-2.5"
              >
                <span className="font-bold">{e.title}</span>
                <span className="text-sm">
                  {e.state !== "closed" ? (
                    <span className="text-muted">{e.submitted ? "제출 완료 · 결과 대기" : "응시 중"}</span>
                  ) : (
                    <>
                      <b className={e.pass ? "text-ok" : "text-bad"}>{e.total}점</b>
                      <span className="ml-2 text-navy">결과 ›</span>
                    </>
                  )}
                </span>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {/* 설정 */}
      <Card className="space-y-2">
        <h2 className="text-lg font-bold">설정</h2>
        <p className="text-sm text-muted">시험 과목: {d.subjects.join(", ")}</p>
        {msg && <p className="rounded-lg bg-ok-bg px-3 py-2 text-sm text-ok">{msg}</p>}
        {!editing && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            자격·과목 바꾸기
          </Button>
        )}
      </Card>
      {editing && (
        <SubjectPicker
          initialCert={d.certKey}
          initialSubjects={d.subjects}
          onSaved={() => {
            setEditing(false);
            setMsg("과목을 바꿨어요. 오늘의 20문제도 새로 만들었어요.");
            load();
          }}
        />
      )}
      <Button variant="ghost" onClick={logout}>
        로그아웃
      </Button>
      <Link href="/prof/login" className="block py-2 text-center text-sm text-muted underline">
        교수용 화면으로 전환
      </Link>
      <p className="px-2 text-sm text-muted">다른 휴대폰이나 컴퓨터에서도 같은 이름과 학번으로 로그인하면 기록이 그대로 이어져요.</p>
    </Shell>
  );
}

const SUBJECT_ORDER = ["스포츠사회학", "스포츠교육학", "스포츠심리학", "한국체육사", "운동생리학", "운동역학", "스포츠윤리", "노인체육론"];
const subjectIdx = (name: string) => SUBJECT_ORDER.indexOf(name) + 1;

function Mini({ label, value, sub, cls = "text-navy" }: { label: string; value: string | number; sub?: string; cls?: string }) {
  return (
    <div className="rounded-xl bg-paper px-1 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className={`text-lg font-extrabold ${cls}`}>{value}</p>
      {sub && <p className="text-[10px] text-muted">{sub}</p>}
    </div>
  );
}

function MonthCalendar({ month, today, perDay }: { month: string; today: string; perDay: Record<string, number> }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)];
  const shade = (n: number) => (n >= 30 ? "bg-orange-600 text-white" : n >= 15 ? "bg-orange-400 text-white" : n > 0 ? "bg-orange-200" : "bg-paper");
  return (
    <div>
      <p className="mb-1 text-center font-bold">
        {y}년 {m}월
      </p>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {["일", "월", "화", "수", "목", "금", "토"].map((w) => (
          <span key={w} className="text-muted">
            {w}
          </span>
        ))}
        {cells.map((day, i) => {
          if (!day) return <span key={i} />;
          const key = `${month}-${String(day).padStart(2, "0")}`;
          const n = perDay[key] ?? 0;
          return (
            <span
              key={i}
              title={n ? `${n}문제` : ""}
              className={`flex aspect-square items-center justify-center rounded-md ${shade(n)} ${key === today ? "ring-2 ring-navy" : ""} ${key > today ? "opacity-40" : ""}`}
            >
              {day}
            </span>
          );
        })}
      </div>
      <p className="mt-1 text-right text-[10px] text-muted">
        색이 진할수록 많이 푼 날 (연한 주황 1~14 · 주황 15~29 · 진한 주황 30문제 이상)
      </p>
    </div>
  );
}

function WeekBars({ weeks }: { weeks: { from: string; to: string; n: number; rate: number | null }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.n));
  return (
    <div className="flex h-32 items-end gap-2">
      {weeks.map((w, i) => (
        <div key={w.from} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="text-xs font-bold">{w.n}</span>
          <div className={`w-full rounded-t ${i === weeks.length - 1 ? "bg-navy" : "bg-navy/40"}`} style={{ height: `${(w.n / max) * 70}%`, minHeight: 2 }} />
          <span className="text-[10px] text-muted">
            {md(w.from)}~{md(w.to)}
          </span>
          <span className={`text-[10px] ${rateColor(w.rate)}`}>{w.rate === null ? "" : `${w.rate}%`}</span>
        </div>
      ))}
    </div>
  );
}
