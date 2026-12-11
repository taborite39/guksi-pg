"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Shell, { Button, Card, ErrorText, Loading } from "@/components/Shell";
import { api } from "@/components/api";
import StarButton from "@/components/StarButton";

type Q = { id: string; year: number; subject: string; no: number; text: string; box: string; options: string[] };
type Next =
  | { done: true; message: string }
  | {
      done: false;
      question: Q;
      label: string;
      progress?: { done: number; total: number };
      kind?: string;
      starred?: boolean;
    };
type Result = {
  correct: boolean;
  answers: number[];
  allCorrect: boolean;
  multi: boolean;
  note: "wrong" | "guess" | "conquered" | null;
};

const MARK = ["①", "②", "③", "④"];
const CONF = ["확실", "애매", "모름"] as const;
const KIND_LABEL: Record<string, string> = { review: "다시 풀 문제", weak: "약한 과목", new: "새 문제" };

export default function Solver() {
  const sp = useSearchParams();
  const mode = sp.get("mode") ?? "today";
  const s = sp.get("s") ?? "";
  const one = sp.get("q"); // 오답노트에서 한 문제만 풀 때

  const [cur, setCur] = useState<Next | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [flagMsg, setFlagMsg] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportText, setReportText] = useState("");
  const [count, setCount] = useState({ n: 0, ok: 0 });
  const seen = useRef<string[]>([]);
  const top = useRef<HTMLDivElement>(null);

  const fetchNext = useCallback(async () => {
    try {
      let n: Next;
      if (one && seen.current.length === 0) {
        n = await api<Next>(`/api/question?id=${encodeURIComponent(one)}`, undefined, { loginPath: "/login" });
      } else if (one) {
        n = await Promise.resolve<Next>({ done: true, message: "다 풀었어요. 오답노트로 돌아가요." });
      } else {
        const qs = new URLSearchParams({ mode, s, skip: seen.current.join(",") });
        n = await api<Next>(`/api/next?${qs}`, undefined, { loginPath: "/login" });
      }
      setErr("");
      setChosen(null);
      setResult(null);
      setFlagMsg("");
      setReporting(false);
      setReportText("");
      setCur(n);
      top.current?.scrollIntoView({ block: "start" });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [mode, s, one]);

  useEffect(() => {
    // 첫 문제 불러오기 (state는 응답을 받은 뒤에만 바뀝니다)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchNext();
  }, [fetchNext]);

  async function answer(confidence: (typeof CONF)[number]) {
    if (!cur || cur.done || chosen === null) return;
    setBusy(true);
    try {
      const r = await api<Result>(
        "/api/answer",
        { body: { qid: cur.question.id, chosen, confidence, mode } },
        { loginPath: "/login" },
      );
      setResult(r);
      setCount((c) => ({ n: c.n + 1, ok: c.ok + (r.correct ? 1 : 0) }));
      seen.current.push(cur.question.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function flag(kind: "confused" | "error") {
    if (!cur || cur.done) return;
    try {
      await api("/api/flag", { body: { qid: cur.question.id, kind, note: reportText } }, { loginPath: "/login" });
      setFlagMsg(kind === "error" ? "오류 신고를 보냈어요. 고마워요!" : "교수님께 '이해 안 됨'을 알렸어요.");
      setReporting(false);
      setReportText("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const backHref = mode === "star" ? "/wrong?tab=star" : mode === "wrong" ? "/wrong" : "/home";

  if (err && !cur) return <Shell><ErrorText>{err}</ErrorText></Shell>;
  if (!cur) return <Shell><Loading /></Shell>;

  if (cur.done) {
    return (
      <Shell>
        <Card className="space-y-4 py-8 text-center">
          <p className="text-5xl text-ok">✓</p>
          <p className="text-lg font-bold">{cur.message}</p>
          {count.n > 0 && (
            <p className="text-muted">
              이번에 {count.n}문제 중 <b className="text-ok">{count.ok}문제</b> 맞혔어요.
            </p>
          )}
          <Link href={backHref} className="block rounded-xl bg-navy px-4 py-3.5 font-bold text-white">
            돌아가기
          </Link>
        </Card>
      </Shell>
    );
  }

  const q = cur.question;
  const isAnswer = (i: number) => result?.answers.includes(i + 1);

  return (
    <Shell sub={cur.label} title={`${q.subject}`}>
      <div ref={top} />
      <div className="flex items-center justify-between px-1 text-sm text-muted">
        <Link href={backHref} className="font-bold text-navy">
          ‹ 그만 풀기
        </Link>
        <span>
          {cur.kind && <span className="mr-2 rounded-full bg-navy/10 px-2 py-0.5 text-navy">{KIND_LABEL[cur.kind]}</span>}
          {cur.progress && `${Math.min(cur.progress.done + (result ? 1 : 0), cur.progress.total)} / ${cur.progress.total}`}
        </span>
      </div>

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted">
            {q.year}년 기출 · {q.no}번
          </p>
          <StarButton key={q.id} qid={q.id} initial={!!cur.starred} />
        </div>
        <p className="whitespace-pre-line text-lg font-bold leading-relaxed">{q.text}</p>
        {q.box && (
          <div className="whitespace-pre-line rounded-xl border border-line bg-paper px-4 py-3 leading-relaxed">{q.box}</div>
        )}
      </Card>

      <div className="space-y-2">
        {q.options.map((opt, i) => {
          let cls = "border-line bg-white";
          let mark = "";
          if (result) {
            if (isAnswer(i)) {
              cls = "border-ok bg-ok-bg";
              mark = "✓";
            } else if (chosen === i + 1) {
              cls = "border-bad bg-bad-bg";
              mark = "✕";
            } else cls = "border-line bg-white opacity-60";
          } else if (chosen === i + 1) cls = "border-navy bg-navy/5 ring-2 ring-navy";
          return (
            <button
              key={i}
              disabled={!!result}
              onClick={() => setChosen(i + 1)}
              className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-base leading-relaxed ${cls}`}
            >
              <span className="font-bold text-navy">{MARK[i]}</span>
              <span className="flex-1 whitespace-pre-line">{opt}</span>
              {mark && (
                <span className={`text-xl font-extrabold ${mark === "✓" ? "text-ok" : "text-bad"}`}>{mark}</span>
              )}
            </button>
          );
        })}
      </div>

      {!result && (
        <Card className="space-y-2">
          <p className="text-center font-bold">{chosen ? "얼마나 자신 있나요?" : "답을 먼저 골라 주세요"}</p>
          <div className="grid grid-cols-3 gap-2">
            {CONF.map((c) => (
              <button
                key={c}
                disabled={chosen === null || busy}
                onClick={() => answer(c)}
                className="rounded-xl bg-navy py-3.5 text-base font-bold text-white disabled:opacity-30"
              >
                {c}
              </button>
            ))}
          </div>
        </Card>
      )}

      {result && (
        <Card className={`space-y-2 border-2 ${result.correct ? "border-ok" : "border-bad"}`}>
          <p className={`text-2xl font-extrabold ${result.correct ? "text-ok" : "text-bad"}`}>
            {result.correct ? "✓ 정답!" : "✕ 틀렸어요"}
          </p>
          <p>
            정답: <b>{result.allCorrect ? "모든 보기 정답 처리" : result.answers.map((a) => MARK[a - 1]).join(", ")}</b>
            {result.multi && !result.allCorrect && <span className="text-sm text-muted"> (복수 정답)</span>}
          </p>
          {result.note === "wrong" && <p className="text-sm text-muted">오답노트에 넣었어요. 내일부터 다시 보여 드릴게요.</p>}
          {result.note === "guess" && (
            <p className="text-sm text-muted">맞혔지만 &lsquo;모름&rsquo;이라서 오답노트에 넣어 한 번 더 볼게요.</p>
          )}
          {result.note === "conquered" && <p className="font-bold text-ok">🏆 정복! 이 문제는 이제 알아요.</p>}
          <div className="rounded-xl bg-paper px-4 py-3 text-sm text-muted">해설 준비 중</div>
        </Card>
      )}

      {result && <Button onClick={fetchNext}>다음 문제 ›</Button>}

      <div className="flex gap-2">
        <button
          onClick={() => flag("confused")}
          className="flex-1 rounded-xl border border-line bg-white py-2.5 text-sm text-muted"
        >
          🤔 이해 안 됨
        </button>
        <button
          onClick={() => setReporting((v) => !v)}
          className="flex-1 rounded-xl border border-line bg-white py-2.5 text-sm text-muted"
        >
          ⚠ 오류 신고
        </button>
      </div>
      {reporting && (
        <Card className="space-y-2">
          <textarea
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            rows={3}
            placeholder="어디가 이상한지 적어 주세요 (예: 정답이 틀린 것 같아요, 글자가 깨졌어요)"
            className="w-full rounded-xl border-2 border-line px-3 py-2 outline-none focus:border-navy"
          />
          <Button onClick={() => flag("error")}>신고 보내기</Button>
        </Card>
      )}
      {flagMsg && <p className="text-center text-sm text-navy">{flagMsg}</p>}
      <ErrorText>{err}</ErrorText>

    </Shell>
  );
}
