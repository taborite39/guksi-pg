"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Shell, { Card, ErrorText, Loading } from "@/components/Shell";
import { api } from "@/components/api";
import StarButton from "@/components/StarButton";

type Item = {
  n: number;
  qid: string;
  text: string;
  box: string;
  options: string[];
  year: number;
  no: number;
  mine: number;
  correct: boolean;
  answer: string;
  answers: number[];
  starred: boolean;
};
type Data =
  | { waiting: true; title: string; endAt: string | null; submitted: boolean }
  | {
      waiting: false;
      title: string;
      personal: boolean;
      result: {
        total: number;
        pass: boolean;
        answered: number;
        subjects: { name: string; correct: number; total: number; score: number; fail: boolean }[];
      };
      review: { subject: string; items: Item[] }[];
    };

const MARK = ["①", "②", "③", "④"];

export default function Result() {
  const id = useSearchParams().get("id");
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [onlyWrong, setOnlyWrong] = useState(true);

  useEffect(() => {
    api<Data>(`/api/exam?result=${id}`, undefined, { loginPath: "/login" })
      .then(setD)
      .catch((e) => setErr(e.message));
  }, [id]);

  if (err) return <Shell title="모의고사 결과"><ErrorText>{err}</ErrorText></Shell>;
  if (!d) return <Shell title="모의고사 결과"><Loading /></Shell>;

  if (d.waiting) {
    return (
      <Shell title={d.title}>
        <Card className="space-y-3 py-8 text-center">
          <p className="text-4xl">⏳</p>
          <p className="font-bold">{d.submitted ? "제출 완료!" : "아직 응시 중이에요"}</p>
          <p className="text-muted">결과와 정답은 모의고사가 마감된 뒤에 공개돼요.</p>
          <Link href="/exam" className="block rounded-xl bg-navy px-4 py-3 font-bold text-white">
            모의고사 목록으로
          </Link>
        </Card>
      </Shell>
    );
  }

  const r = d.result;
  return (
    <Shell title={`${d.title} 결과`}>
      <Card className="space-y-2 text-center">
        <p className="text-sm font-bold text-muted">평균 점수</p>
        <p className="text-5xl font-extrabold text-navy">
          {r.total}
          <span className="text-xl text-muted">점</span>
        </p>
        <p
          className={`mx-auto inline-block rounded-full px-4 py-1.5 font-bold ${r.pass ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad"}`}
        >
          {r.pass ? "✓ 합격권이에요" : "✕ 아직 불합격권이에요"}
        </p>
        <p className="text-xs text-muted">합격 기준: 과목마다 40점 이상, 평균 60점 이상</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">과목별 점수</h2>
        {r.subjects.map((s) => (
          <div key={s.name}>
            <div className="flex items-baseline justify-between">
              <span className="font-bold">
                {s.name}
                {s.fail && <span className="ml-2 rounded-full bg-bad-bg px-2 py-0.5 text-xs text-bad">과락</span>}
              </span>
              <span className={`font-extrabold ${s.fail ? "text-bad" : s.score >= 60 ? "text-ok" : "text-navy"}`}>
                {s.score}점 <span className="text-xs font-normal text-muted">({s.correct}/{s.total})</span>
              </span>
            </div>
            <div className="relative mt-1 h-3 rounded-full bg-paper">
              <div
                className={`h-full rounded-full ${s.fail ? "bg-bad" : s.score >= 60 ? "bg-ok" : "bg-navy"}`}
                style={{ width: `${s.score}%` }}
              />
              <div className="absolute inset-y-[-3px] left-[40%] w-0.5 bg-bad/60" title="과락선 40점" />
            </div>
          </div>
        ))}
        <p className="text-xs text-muted">빨간 세로줄 = 과락선(40점)</p>
      </Card>

      {d.result.answered > 0 && d.review.some((sec) => sec.items.some((x) => !x.correct)) && (
        <Link href="/wrong" className="flex items-center justify-between rounded-xl bg-warn-bg px-4 py-3 text-sm">
          <span>
            틀리거나 안 푼 <b>{d.review.reduce((a, sec) => a + sec.items.filter((x) => !x.correct).length, 0)}문제</b>를 오답노트에 넣었어요.
            내일부터 다시 나와요.
          </span>
          <span className="shrink-0 font-bold text-navy">오답노트 ›</span>
        </Link>
      )}
      {d.personal && (
        <Link href="/exam" className="block rounded-xl border-2 border-navy bg-white px-4 py-3 text-center font-bold text-navy">
          실전 연습 한 번 더 하기
        </Link>
      )}

      <div className="flex items-center justify-between px-1">
        <h2 className="text-lg font-bold">문제 다시 보기</h2>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} />
          틀린 문제만
        </label>
      </div>

      {d.review.map((sec) => {
        const items = onlyWrong ? sec.items.filter((x) => !x.correct) : sec.items;
        return (
          <Card key={sec.subject} className="space-y-2">
            <h3 className="font-bold text-navy">
              {sec.subject} <span className="text-sm font-normal text-muted">틀린 문제 {sec.items.filter((x) => !x.correct).length}개</span>
            </h3>
            {items.length === 0 && <p className="text-sm text-muted">모두 맞혔어요! 🎉</p>}
            {items.map((x) => {
              const isOpen = open === x.qid;
              return (
                <div key={x.qid} className="border-t border-line pt-2">
                  <button onClick={() => setOpen(isOpen ? null : x.qid)} className="flex w-full items-start gap-2 text-left">
                    <span className={`w-6 shrink-0 text-lg font-extrabold ${x.correct ? "text-ok" : "text-bad"}`}>
                      {x.correct ? "✓" : "✕"}
                    </span>
                    <span className="flex-1">
                      <span className={isOpen ? "font-bold" : "line-clamp-1"}>
                        {x.n}. {x.text}
                      </span>
                      <span className="block text-xs text-muted">
                        내 답 {x.mine ? MARK[x.mine - 1] : "안 풂"} · 정답 {x.answer}
                      </span>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="mt-2 space-y-1.5 pl-8">
                      {x.box && <div className="whitespace-pre-line rounded-lg bg-paper px-3 py-2 text-sm">{x.box}</div>}
                      {x.options.map((o, i) => {
                        const ans = x.answers.includes(i + 1);
                        const mine = x.mine === i + 1;
                        return (
                          <p
                            key={i}
                            className={`rounded-lg px-2 py-1 text-sm ${ans ? "bg-ok-bg font-bold text-ok" : mine ? "bg-bad-bg text-bad" : ""}`}
                          >
                            {MARK[i]} {o} {ans ? "✓" : mine ? "✕" : ""}
                          </p>
                        );
                      })}
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-xs text-muted">
                        <span>
                          {x.year}년 기출 {x.no}번 · 해설 준비 중
                        </span>
                        <StarButton key={x.qid} qid={x.qid} initial={x.starred} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        );
      })}
    </Shell>
  );
}
