"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, Loading } from "./Shell";
import { api } from "./api";
import { fmtDateTime } from "./format";

type Exam = {
  id: number;
  title: string;
  minutes: number;
  state: "ready" | "scheduled" | "open" | "closed";
  startAt: string | null;
  endAt: string | null;
  started: number;
  submitted: number;
  avg: number | null;
  passCount: number;
  bins: { label: string; n: number }[];
  subjects: { name: string; n: number; avg: number; fails: number }[];
  hardest: {
    qid: string;
    subject: string;
    year: number;
    no: number;
    text: string;
    options: string[];
    answer: string;
    n: number;
    rate: number;
    topWrong: { choice: string; n: number } | null;
    blank: number;
  }[];
  students: { name: string; studentNo: string; total: number; pass: boolean; fails: string[] }[];
};

const LOGIN = { loginPath: "/prof/login" };
const STATE = {
  ready: ["준비 중 (학생에게 안 보임)", "bg-paper text-muted"],
  scheduled: ["열릴 예정", "bg-warn-bg text-ink"],
  open: ["진행 중", "bg-ok-bg text-ok"],
  closed: ["마감", "bg-navy text-white"],
} as const;

/** datetime-local 입력값(내 컴퓨터 시간) → ISO */
const toIso = (v: string) => (v ? new Date(v).toISOString() : "");

export default function ProfExams() {
  const [exams, setExams] = useState<Exam[] | null>(null);
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState("100");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ exams: Exam[]; nextTitle: string }>("/api/prof/exams", undefined, LOGIN);
    setExams(r.exams);
    setTitle((t) => t || r.nextTitle);
  }, []);

  useEffect(() => {
    // state는 서버 응답을 받은 뒤에만 바뀝니다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((e) => setErr(e.message));
  }, [load]);

  async function act(body: object, done: string) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      await api("/api/prof/exams", { body }, LOGIN);
      setMsg(done);
      setTitle("");
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">새 회차 만들기</h2>
        <p className="text-sm text-muted">
          8과목 모두 과목마다 20문항을 여러 해 기출에서 골고루 자동으로 뽑아요. 학생은 자기가 고른 5과목(100문항)만 풀어요.
        </p>
        <label className="block">
          <span className="text-sm text-muted">이름</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-xl border-2 border-line px-3 py-2.5 outline-none focus:border-navy"
          />
        </label>
        <label className="block">
          <span className="text-sm text-muted">제한 시간 (분)</span>
          <input
            value={minutes}
            onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 3))}
            inputMode="numeric"
            className="mt-1 w-full rounded-xl border-2 border-line px-3 py-2.5 outline-none focus:border-navy"
          />
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-muted">응시 시작 (비우면 열 때 바로)</span>
            <input
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="mt-1 w-full rounded-xl border-2 border-line px-3 py-2 outline-none focus:border-navy"
            />
          </label>
          <label className="block">
            <span className="text-sm text-muted">마감 (비우면 직접 마감)</span>
            <input
              type="datetime-local"
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="mt-1 w-full rounded-xl border-2 border-line px-3 py-2 outline-none focus:border-navy"
            />
          </label>
        </div>
        <Button
          disabled={busy || !minutes}
          onClick={() =>
            act(
              { action: "create", title, minutes: Number(minutes), startAt: toIso(startAt), endAt: toIso(endAt) },
              "회차를 만들었어요. 준비가 되면 아래에서 [열기]를 눌러 주세요.",
            )
          }
        >
          만들기
        </Button>
        {msg && <p className="rounded-lg bg-ok-bg px-3 py-2 text-sm text-ok">{msg}</p>}
        <ErrorText>{err}</ErrorText>
      </Card>

      {!exams && !err && <Loading />}
      {exams?.map((e) => {
        const [label, cls] = STATE[e.state];
        const showStats = openId === e.id;
        return (
          <Card key={e.id} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold">{e.title}</h3>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${cls}`}>{label}</span>
            </div>
            <p className="text-sm text-muted">
              {e.minutes}분{e.startAt && ` · 시작 ${fmtDateTime(e.startAt)}`}
              {e.endAt && ` · 마감 ${fmtDateTime(e.endAt)}`}
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="응시" value={`${e.started}명`} />
              <Stat label="제출" value={`${e.submitted}명`} />
              <Stat label="반 평균" value={e.avg === null ? "-" : `${e.avg}점`} />
            </div>

            <div className="flex flex-wrap gap-2">
              {(e.state === "ready" || e.state === "closed") && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      e.state === "closed" &&
                      !confirm(
                        `${e.title}을(를) 다시 열까요?\n이미 결과(정답)를 본 학생이 있을 수 있어요. 다시 열면 결과는 다음 마감 때까지 숨겨지고, 아직 안 푼 학생이 새로 응시할 수 있어요.`,
                      )
                    )
                      return;
                    act({ action: "open", id: e.id }, `${e.title}을(를) 열었어요.`);
                  }}
                  className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white"
                >
                  {e.state === "closed" ? "다시 열기" : "열기"}
                </button>
              )}
              {(e.state === "open" || e.state === "scheduled") && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (confirm(`${e.title}을(를) 마감할까요?\n풀고 있던 학생은 그때까지 저장된 답으로 제출되고, 학생에게 결과가 공개돼요.`))
                      act({ action: "close", id: e.id }, `${e.title}을(를) 마감했어요. 학생들이 결과를 볼 수 있어요.`);
                  }}
                  className="rounded-lg bg-bad px-4 py-2 text-sm font-bold text-white"
                >
                  마감하기
                </button>
              )}
              {e.started === 0 && (
                <button
                  disabled={busy}
                  onClick={() => confirm(`${e.title}을(를) 지울까요?`) && act({ action: "delete", id: e.id }, "회차를 지웠어요.")}
                  className="rounded-lg border border-line px-4 py-2 text-sm text-muted"
                >
                  지우기
                </button>
              )}
              {e.submitted > 0 && (
                <button
                  onClick={() => setOpenId(showStats ? null : e.id)}
                  className="ml-auto rounded-lg border-2 border-navy px-4 py-2 text-sm font-bold text-navy"
                >
                  {showStats ? "결과 닫기" : "결과 보기"}
                </button>
              )}
            </div>
            {e.state !== "closed" && e.submitted > 0 && (
              <p className="text-xs text-muted">학생에게는 마감한 뒤에 점수와 정답이 공개돼요.</p>
            )}

            {showStats && <ExamStats e={e} />}
          </Card>
        );
      })}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-extrabold text-navy">{value}</p>
    </div>
  );
}

function ExamStats({ e }: { e: Exam }) {
  const maxBin = Math.max(1, ...e.bins.map((b) => b.n));
  return (
    <div className="space-y-4 border-t border-line pt-3">
      <p className="font-bold">
        합격권 {e.passCount}명 / 제출 {e.submitted}명
      </p>

      <div>
        <h4 className="mb-1 text-sm font-bold text-muted">점수 분포 (평균 점수)</h4>
        <div className="space-y-1">
          {e.bins.map((b) => (
            <div key={b.label} className="flex items-center gap-2 text-sm">
              <span className="w-20 shrink-0 text-muted">{b.label}</span>
              <div className="h-5 flex-1 rounded bg-paper">
                <div className="h-full rounded bg-navy" style={{ width: `${(b.n / maxBin) * 100}%` }} />
              </div>
              <span className="w-8 text-right font-bold">{b.n}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="mb-1 text-sm font-bold text-muted">과목별 평균</h4>
        <div className="divide-y divide-line text-sm">
          {e.subjects.map((s) => (
            <div key={s.name} className="flex justify-between py-1.5">
              <span>
                {s.name} <span className="text-xs text-muted">({s.n}명)</span>
              </span>
              <span>
                <b className={s.avg < 40 ? "text-bad" : s.avg >= 60 ? "text-ok" : "text-navy"}>{s.avg}점</b>
                {s.fails > 0 && <span className="ml-2 text-xs text-bad">과락 {s.fails}명</span>}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="mb-1 text-sm font-bold text-muted">많이 틀린 문제 TOP 10</h4>
        <div className="space-y-2">
          {e.hardest.map((h, i) => (
            <div key={h.qid} className="rounded-lg bg-paper px-3 py-2 text-sm">
              <p>
                <b className="text-navy">{i + 1}.</b> <b>{h.subject}</b>{" "}
                <span className="text-muted">
                  {h.year}년 {h.no}번
                </span>
                <span className="float-right font-bold text-bad">정답률 {h.rate}%</span>
              </p>
              <p className="line-clamp-2">{h.text}</p>
              <p className="text-xs text-muted">
                정답 {h.answer}
                {h.topWrong && ` · 가장 많이 고른 오답 ${h.topWrong.choice} (${h.topWrong.n}명)`}
                {h.blank > 0 && ` · 안 푼 학생 ${h.blank}명`}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="mb-1 text-sm font-bold text-muted">학생별 점수 (교수님만 보여요)</h4>
        <div className="divide-y divide-line text-sm">
          {e.students.map((s) => (
            <div key={s.studentNo} className="flex items-center justify-between py-1.5">
              <span>
                {s.name} <span className="text-xs text-muted">{s.studentNo}</span>
              </span>
              <span>
                <b className={s.pass ? "text-ok" : "text-bad"}>{s.total}점</b>
                {s.fails.length > 0 && <span className="ml-2 text-xs text-bad">과락: {s.fails.join(", ")}</span>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
