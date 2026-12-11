"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Shell, { Button, Card, ErrorText, Loading } from "@/components/Shell";
import { api } from "@/components/api";

type Q = { id: string; year: number; subject: string; no: number; text: string; box: string; options: string[] };
type Started =
  | { submitted: true; id: number }
  | {
      submitted: false;
      id: number;
      title: string;
      deadline: string;
      now: string;
      answers: Record<string, number>;
      sections: { subject: string; questions: Q[] }[];
    };

const MARK = ["①", "②", "③", "④"];
const LOGIN = { loginPath: "/login" };

function mmss(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s).padStart(2, "0")}`;
}

export default function Taker() {
  const router = useRouter();
  const id = Number(useSearchParams().get("id"));
  const [exam, setExam] = useState<Extract<Started, { submitted: false }> | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [sec, setSec] = useState(0);
  const [idx, setIdx] = useState(0);
  const [showGrid, setShowGrid] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "failed">("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef<Record<string, number>>({});
  const skew = useRef(0); // 서버 시계 - 내 시계
  const submittedRef = useRef(false);

  useEffect(() => {
    api<Started>("/api/exam", { body: { action: "start", id } }, LOGIN)
      .then((r) => {
        if (r.submitted) {
          router.replace(`/exam/result?id=${id}`);
          return;
        }
        skew.current = Date.parse(r.now) - Date.now();
        setAnswers(r.answers);
        setExam(r);
        setLeft(Date.parse(r.deadline) - (Date.now() + skew.current));
      })
      .catch((e) => setErr(e.message));
  }, [id, router]);

  const flush = useCallback(async () => {
    const patch = pending.current;
    if (!Object.keys(patch).length) return;
    pending.current = {};
    setSaveState("saving");
    try {
      await api("/api/exam", { body: { action: "save", id, answers: patch } }, LOGIN);
      setSaveState("saved");
    } catch (e) {
      pending.current = { ...patch, ...pending.current };
      setSaveState("failed");
      if ((e as Error).message.includes("자동으로 제출")) router.replace(`/exam/result?id=${id}`);
    }
  }, [id, router]);

  const doSubmit = useCallback(
    async (auto: boolean) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        await api("/api/exam", { body: { action: "submit", id, answers: { ...answers, ...pending.current } } }, LOGIN);
        pending.current = {};
        if (auto) alert("시간이 끝나 자동으로 제출했어요.");
        // 실전 연습은 바로 결과, 교수님 모의고사는 '마감 뒤 공개' 안내가 나옴
        router.replace(`/exam/result?id=${id}`);
      } catch (e) {
        submittedRef.current = false;
        setSubmitting(false);
        setErr((e as Error).message);
      }
    },
    [answers, id, router],
  );

  // 남은 시간 1초마다
  useEffect(() => {
    if (!exam) return;
    const t = setInterval(() => {
      const ms = Date.parse(exam.deadline) - (Date.now() + skew.current);
      setLeft(ms);
      if (ms <= 0) doSubmit(true);
    }, 1000);
    return () => clearInterval(t);
  }, [exam, doSubmit]);

  // 저장 못 한 답은 5초마다 다시 보냄
  useEffect(() => {
    const t = setInterval(flush, 5000);
    return () => clearInterval(t);
  }, [flush]);

  if (err && !exam) return <Shell tabs={false}><ErrorText>{err}</ErrorText><Link href="/exam" className="block text-center text-navy underline">모의고사 목록으로</Link></Shell>;
  if (!exam) return <Shell tabs={false}><Loading /></Shell>;

  const section = exam.sections[sec];
  const q = section.questions[idx];
  const total = exam.sections.reduce((a, s) => a + s.questions.length, 0);
  const answered = Object.keys(answers).length;
  const lowTime = left !== null && left < 5 * 60_000;

  function choose(c: number) {
    const v = answers[q.id] === c ? 0 : c; // 같은 보기를 다시 누르면 선택 취소
    setAnswers((a) => {
      const n = { ...a };
      if (v) n[q.id] = v;
      else delete n[q.id];
      return n;
    });
    pending.current[q.id] = v;
    flush();
  }

  function go(d: number) {
    let s = sec;
    let i = idx + d;
    if (i < 0 && s > 0) {
      s -= 1;
      i = exam!.sections[s].questions.length - 1;
    } else if (i >= section.questions.length && s < exam!.sections.length - 1) {
      s += 1;
      i = 0;
    }
    if (i < 0 || i >= exam!.sections[s].questions.length) return;
    setSec(s);
    setIdx(i);
    window.scrollTo({ top: 0 });
  }

  function confirmSubmit() {
    const blank = total - answered;
    const msg = blank
      ? `아직 안 푼 문제가 ${blank}개 있어요.\n그래도 제출할까요? 제출하면 다시 풀 수 없어요.`
      : "제출할까요? 제출하면 다시 풀 수 없어요.";
    if (confirm(msg)) doSubmit(false);
  }

  const isLast = sec === exam.sections.length - 1 && idx === section.questions.length - 1;

  return (
    <Shell tabs={false} sub={exam.title} title={`${section.subject} ${idx + 1}번`}>
      {/* 남은 시간 · 진행 */}
      <div className="sticky top-0 z-10 -mx-4 -mt-4 flex items-center justify-between border-b border-line bg-white px-4 py-2.5 shadow-sm">
        <span className={`text-2xl font-extrabold tabular-nums ${lowTime ? "text-bad" : "text-navy"}`}>
          ⏱ {left === null ? "--:--" : mmss(left)}
        </span>
        <span className="text-sm text-muted">
          {answered}/{total} 풂
          <span className="ml-2 text-xs">
            {saveState === "saving" ? "저장 중…" : saveState === "failed" ? "⚠ 저장 실패, 다시 시도 중" : saveState === "saved" ? "저장됨" : ""}
          </span>
        </span>
      </div>

      {/* 과목 고르기 */}
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {exam.sections.map((s, i) => {
          const done = s.questions.filter((x) => answers[x.id]).length;
          return (
            <button
              key={s.subject}
              onClick={() => {
                setSec(i);
                setIdx(0);
              }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${i === sec ? "bg-navy text-white" : "bg-white text-ink"}`}
            >
              {s.subject} <span className={i === sec ? "text-white/70" : "text-muted"}>{done}/{s.questions.length}</span>
            </button>
          );
        })}
      </div>

      <button onClick={() => setShowGrid((v) => !v)} className="text-sm font-bold text-navy">
        {showGrid ? "번호판 닫기 ▲" : "번호판 열기 ▼"}
      </button>
      {showGrid && (
        <Card className="grid grid-cols-5 gap-1.5">
          {section.questions.map((x, i) => (
            <button
              key={x.id}
              onClick={() => {
                setIdx(i);
                setShowGrid(false);
              }}
              className={`rounded-lg py-2 text-sm font-bold ${
                i === idx ? "ring-2 ring-navy" : ""
              } ${answers[x.id] ? "bg-navy text-white" : "bg-paper text-muted"}`}
            >
              {i + 1}
            </button>
          ))}
        </Card>
      )}

      <Card className="space-y-3">
        <p className="whitespace-pre-line text-lg font-bold leading-relaxed">
          {idx + 1}. {q.text}
        </p>
        {q.box && <div className="whitespace-pre-line rounded-xl border border-line bg-paper px-4 py-3 leading-relaxed">{q.box}</div>}
      </Card>

      <div className="space-y-2">
        {q.options.map((opt, i) => {
          const on = answers[q.id] === i + 1;
          return (
            <button
              key={i}
              onClick={() => choose(i + 1)}
              className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-base leading-relaxed ${
                on ? "border-navy bg-navy/5 ring-2 ring-navy" : "border-line bg-white"
              }`}
            >
              <span className={`font-bold ${on ? "text-white bg-navy rounded-full px-1" : "text-navy"}`}>{MARK[i]}</span>
              <span className="flex-1 whitespace-pre-line">{opt}</span>
            </button>
          );
        })}
      </div>
      <p className="text-center text-xs text-muted">정답은 마감 뒤에 공개돼요. 고른 보기를 한 번 더 누르면 선택이 취소돼요.</p>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => go(-1)} disabled={sec === 0 && idx === 0}>
          ‹ 이전
        </Button>
        {isLast ? (
          <Button onClick={confirmSubmit} disabled={submitting}>
            제출하기
          </Button>
        ) : (
          <Button onClick={() => go(1)}>다음 ›</Button>
        )}
      </div>
      <ErrorText>{err}</ErrorText>

      <div className="flex items-center justify-between pt-2 text-sm">
        <Link href="/exam" onClick={() => flush()} className="text-muted underline">
          잠시 나가기 (시간은 계속 흘러요)
        </Link>
        {!isLast && (
          <button onClick={confirmSubmit} disabled={submitting} className="font-bold text-navy underline">
            지금 제출하기
          </button>
        )}
      </div>
    </Shell>
  );
}
