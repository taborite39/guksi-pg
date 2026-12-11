"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell, { Button, Card, ErrorText, Loading } from "@/components/Shell";
import { api } from "@/components/api";
import { fmtDateTime } from "@/components/format";

type Exam = {
  id: number;
  title: string;
  minutes: number;
  state: "scheduled" | "open" | "closed";
  personal: boolean;
  startAt: string | null;
  endAt: string | null;
  my: { submitted: boolean; deadline: string | null; answered: number; total: number | null; pass: boolean | null } | null;
};

const fmt = fmtDateTime;

export default function ExamListPage() {
  const router = useRouter();
  const [list, setList] = useState<Exam[] | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [source, setSource] = useState("mix");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(
    () =>
      api<{ exams: Exam[]; years: number[] }>("/api/exam", undefined, { loginPath: "/login" })
        .then((r) => {
          setList(r.exams);
          setYears(r.years);
        })
        .catch((e) => setErr(e.message)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function startPractice() {
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ id: number }>("/api/exam", { body: { action: "practice", source } }, { loginPath: "/login" });
      router.push(`/exam/take?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function quit(id: number) {
    if (!confirm("풀던 실전 연습을 그만둘까요? 지금까지 고른 답은 지워져요.")) return;
    try {
      await api("/api/exam", { body: { action: "quit", id } }, { loginPath: "/login" });
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const official = list?.filter((e) => !e.personal) ?? [];
  const practice = list?.filter((e) => e.personal) ?? [];
  const going = practice.find((e) => e.state === "open" && !e.my?.submitted);
  const pastPractice = practice.filter((e) => e !== going);

  return (
    <Shell title="모의고사" sub="실제 시험처럼 내 5과목 100문항">
      <ErrorText>{err}</ErrorText>
      {!list && !err && <Loading />}

      {list && (
        <>
          {/* 교수님 모의고사 */}
          <h2 className="px-1 pt-1 text-lg font-bold">교수님 모의고사</h2>
          {official.length === 0 && (
            <Card className="py-6 text-center text-sm text-muted">
              지금 열린 모의고사가 없어요. 교수님이 회차를 열면 여기에 보여요.
            </Card>
          )}
          {official.map((e) => (
            <OfficialCard key={e.id} e={e} />
          ))}

          {/* 혼자 보는 실전 연습 */}
          <h2 className="px-1 pt-4 text-lg font-bold">혼자 보는 실전 연습</h2>
          {going ? (
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold">{going.title}</h3>
                <span className="shrink-0 rounded-full bg-ok-bg px-3 py-1 text-sm font-bold text-ok">푸는 중</span>
              </div>
              <Link href={`/exam/take?id=${going.id}`} className="block rounded-xl bg-navy px-4 py-3.5 text-center font-bold text-white">
                이어서 풀기 ({going.my?.answered ?? 0}문항 풀었음)
              </Link>
              <button onClick={() => quit(going.id)} className="w-full py-1 text-sm text-muted underline">
                그만두고 지우기
              </button>
            </Card>
          ) : (
            <Card className="space-y-3">
              <p className="text-sm text-muted">
                언제든 혼자 시간을 재며 풀고, <b className="text-ink">제출하면 바로 채점</b>돼요. 교수님께 점수가 보이지 않아요.
              </p>
              <div className="flex flex-wrap gap-2">
                {["mix", ...years.map(String)].map((v) => (
                  <button
                    key={v}
                    onClick={() => setSource(v)}
                    className={`rounded-full border-2 px-3 py-1.5 text-sm font-bold ${
                      source === v ? "border-navy bg-navy text-white" : "border-line bg-white text-muted"
                    }`}
                  >
                    {v === "mix" ? "여러 해 섞어서" : `${v}년 기출`}
                  </button>
                ))}
              </div>
              <p className="rounded-xl bg-warn-bg px-4 py-3 text-sm">
                {source === "mix"
                  ? "4개 연도 기출에서 과목마다 20문항을 골고루 뽑아요."
                  : `${source}년 실제 시험 문제를 번호 순서 그대로 풀어요. (그림이 필요한 문제는 빠져요)`}
                <br />
                시작하면 <b>100분</b> 타이머가 돌아가요.
              </p>
              <Button onClick={startPractice} disabled={busy}>
                실전 연습 시작하기
              </Button>
            </Card>
          )}

          {pastPractice.length > 0 && (
            <Card className="space-y-1">
              <h3 className="text-sm font-bold text-muted">지난 실전 연습</h3>
              <div className="divide-y divide-line">
                {pastPractice.map((e) => (
                  <Link key={e.id} href={`/exam/result?id=${e.id}`} className="flex items-center justify-between py-2.5">
                    <span className="text-sm">{e.title.replace("실전 연습 · ", "")}</span>
                    <span className="text-sm">
                      <b className={e.my?.pass ? "text-ok" : "text-bad"}>{e.my?.total ?? "-"}점</b>
                      <span className="ml-2 text-navy">결과 ›</span>
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </Shell>
  );
}

function OfficialCard({ e }: { e: Exam }) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{e.title}</h3>
        <StateChip e={e} />
      </div>
      <p className="text-sm text-muted">
        제한 시간 {e.minutes}분
        {e.startAt && ` · 시작 ${fmt(e.startAt)}`}
        {e.endAt && ` · 마감 ${fmt(e.endAt)}`}
      </p>

      {e.state === "scheduled" && <p className="rounded-xl bg-paper px-4 py-3 text-center">{fmt(e.startAt)}에 열려요</p>}

      {e.state === "open" && !e.my && (
        <>
          <p className="rounded-xl bg-warn-bg px-4 py-3 text-sm">
            시작하면 <b>{e.minutes}분</b> 타이머가 바로 돌아가요. 중간에 나가도 시간은 계속 흐르니, 시간을 넉넉히 잡고 시작하세요.
          </p>
          <Link href={`/exam/take?id=${e.id}`} className="block rounded-xl bg-navy px-4 py-3.5 text-center font-bold text-white">
            응시하기
          </Link>
        </>
      )}

      {e.state === "open" && e.my && !e.my.submitted && (
        <Link href={`/exam/take?id=${e.id}`} className="block rounded-xl bg-navy px-4 py-3.5 text-center font-bold text-white">
          이어서 풀기 ({e.my.answered}문항 풀었음)
        </Link>
      )}

      {e.my?.submitted && e.state !== "closed" && (
        <p className="rounded-xl bg-ok-bg px-4 py-3 text-center font-bold text-ok">✓ 제출 완료 · 결과는 마감 뒤에 볼 수 있어요</p>
      )}

      {e.state === "closed" && e.my && (
        <Link
          href={`/exam/result?id=${e.id}`}
          className="flex items-center justify-between rounded-xl border-2 border-navy px-4 py-3 font-bold text-navy"
        >
          <span>
            {e.my.total !== null && `${e.my.total}점 · `}
            {e.my.pass ? <span className="text-ok">합격권</span> : <span className="text-bad">불합격권</span>}
          </span>
          <span>결과 보기 ›</span>
        </Link>
      )}
    </Card>
  );
}

function StateChip({ e }: { e: Exam }) {
  const map = {
    scheduled: ["열릴 예정", "bg-paper text-muted"],
    open: ["진행 중", "bg-ok-bg text-ok"],
    closed: ["마감", "bg-paper text-muted"],
  } as const;
  const [label, cls] = map[e.state];
  return <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${cls}`}>{label}</span>;
}
