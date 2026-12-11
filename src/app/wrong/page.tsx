"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Shell, { Card, ErrorText, Loading } from "@/components/Shell";
import StarButton from "@/components/StarButton";
import { api } from "@/components/api";

type Item = {
  qid: string;
  subject: string;
  year: number;
  no: number;
  text: string;
  conquered: boolean;
  guessed: boolean;
  wrongCount: number;
  stage: number;
  dueDay: string | null;
  fromExam: boolean;
};
type Star = { qid: string; subject: string; year: number; no: number; text: string };
type Tab = "open" | "done" | "star";

function dueLabel(due: string | null, today: string) {
  if (!due) return "복습 끝";
  if (due <= today) return "오늘 복습";
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86400000);
  return `${days}일 뒤 복습`;
}

export default function WrongPage() {
  const [data, setData] = useState<{ today: string; items: Item[] } | null>(null);
  const [stars, setStars] = useState<Star[] | null>(null);
  const [tab, setTab] = useState<Tab>("open");
  const [err, setErr] = useState("");

  useEffect(() => {
    // ?tab=star 로 들어오면 ★ 탭부터
    if (new URLSearchParams(location.search).get("tab") === "star") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab("star");
    }
    Promise.all([
      api<{ today: string; items: Item[] }>("/api/wrong", undefined, { loginPath: "/login" }),
      api<{ items: Star[] }>("/api/star", undefined, { loginPath: "/login" }),
    ])
      .then(([w, s]) => {
        setData(w);
        setStars(s.items);
      })
      .catch((e) => setErr(e.message));
  }, []);

  if (err) return <Shell title="오답노트"><ErrorText>{err}</ErrorText></Shell>;
  if (!data || !stars) return <Shell title="오답노트"><Loading /></Shell>;

  const open = data.items.filter((x) => !x.conquered);
  const done = data.items.filter((x) => x.conquered);
  const list = tab === "open" ? open : done;
  const label: Record<Tab, string> = { open: `다시 풀 ${open.length}`, done: `정복 ${done.length}`, star: `★ ${stars.length}` };

  return (
    <Shell title="오답노트" sub="틀린 문제는 1·2·4·7·15일 뒤에 다시 나와요">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 shadow-sm">
        {(["open", "done", "star"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg py-2.5 font-bold ${tab === t ? "bg-navy text-white" : "text-muted"}`}
          >
            {label[t]}
          </button>
        ))}
      </div>

      {tab === "star" ? (
        <>
          <p className="px-1 text-sm text-muted">
            맞혔어도 헷갈리거나 외워야 할 문제에 <b>☆ 다시 볼래요</b>를 누르면 여기에 모여요.
          </p>
          {stars.length > 0 && (
            <Link href="/solve?mode=star" className="block rounded-xl bg-navy px-4 py-3.5 text-center font-bold text-white">
              ★ {stars.length}문제 한꺼번에 다시 풀기
            </Link>
          )}
          {stars.length === 0 && <Card className="py-8 text-center text-muted">아직 ★ 표시한 문제가 없어요.</Card>}
          {stars.map((x) => (
            <Link key={x.qid} href={`/solve?mode=star&q=${x.qid}`} className="block">
              <Card className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-navy">{x.subject}</span>
                  <span className="text-muted">
                    {x.year}년 {x.no}번
                  </span>
                  <span className="ml-auto">
                    <StarButton qid={x.qid} initial compact />
                  </span>
                </div>
                <p className="line-clamp-2">{x.text}</p>
              </Card>
            </Link>
          ))}
        </>
      ) : (
        <>
          {tab === "open" && open.length > 0 && (
            <Link href="/solve?mode=wrong" className="block rounded-xl bg-navy px-4 py-3.5 text-center font-bold text-white">
              오답 {open.length}문제 한꺼번에 다시 풀기
            </Link>
          )}

          {list.length === 0 && (
            <Card className="py-8 text-center text-muted">
              {tab === "open" ? "다시 풀 문제가 없어요. 잘하고 있어요!" : "아직 정복한 문제가 없어요."}
            </Card>
          )}

          {list.map((x) => (
            <Link key={x.qid} href={`/solve?mode=wrong&q=${x.qid}`} className="block">
              <Card className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-bold text-navy">{x.subject}</span>
                  <span className="text-muted">
                    {x.year}년 {x.no}번
                  </span>
                  {x.fromExam && <span className="rounded-full bg-navy/10 px-2 py-0.5 text-xs text-navy">모의고사</span>}
                  {x.conquered ? (
                    <span className="ml-auto rounded-full bg-ok-bg px-2 py-0.5 font-bold text-ok">✓ 정복</span>
                  ) : (
                    <span className="ml-auto rounded-full bg-bad-bg px-2 py-0.5 text-bad">
                      {x.guessed ? "찍어서 맞힘" : `✕ ${x.wrongCount}번 틀림`}
                    </span>
                  )}
                </div>
                <p className="line-clamp-2">{x.text}</p>
                <p className="text-xs text-muted">{dueLabel(x.dueDay, data.today)}</p>
              </Card>
            </Link>
          ))}
        </>
      )}
    </Shell>
  );
}
