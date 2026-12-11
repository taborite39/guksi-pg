"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Shell, { Button, Card, ErrorText, Loading } from "@/components/Shell";
import { api } from "@/components/api";
import ProfExams from "@/components/ProfExams";

type Student = {
  studentNo: string;
  name: string;
  cert: string | null;
  lastSeen: string | null;
  solved: number;
  rate: number;
  week: number;
  wrongOpen: number;
  alerts: string[];
};

type Flag = {
  qid: string;
  subject: string;
  year: number;
  no: number;
  text: string;
  box: string;
  options: string[];
  answer: string;
  error: number;
  confused: number;
  notes: { text: string; name: string; at: string }[];
  last: string;
};

const MARK = ["①", "②", "③", "④"];
const LOGIN = { loginPath: "/prof/login" };

function daysAgo(iso: string | null) {
  if (!iso) return "-";
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? "오늘" : `${d}일 전`;
}

export default function ProfPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"students" | "exams" | "flags">("students");
  const [students, setStudents] = useState<Student[] | null>(null);
  const [flags, setFlags] = useState<Flag[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [examDate, setExamDate] = useState("");
  const [savedExam, setSavedExam] = useState<string | null>(null);
  const [examMsg, setExamMsg] = useState("");

  useEffect(() => {
    api<{ examDate: string | null }>("/api/prof/settings", undefined, LOGIN)
      .then((r) => {
        setSavedExam(r.examDate);
        setExamDate(r.examDate ?? "");
      })
      .catch((e) => setErr(e.message));
    api<{ students: Student[] }>("/api/prof/codes", undefined, LOGIN)
      .then((r) => setStudents(r.students))
      .catch((e) => setErr(e.message));
    api<{ flags: Flag[] }>("/api/prof/flags", undefined, LOGIN)
      .then((r) => setFlags(r.flags))
      .catch((e) => setErr(e.message));
  }, []);

  async function resolve(qid: string) {
    try {
      await api("/api/prof/flags", { body: { qid } }, LOGIN);
      setFlags((f) => f?.filter((x) => x.qid !== qid) ?? null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function saveExam(value: string) {
    setExamMsg("");
    try {
      const r = await api<{ examDate: string | null }>("/api/prof/settings", { body: { examDate: value } }, LOGIN);
      setSavedExam(r.examDate);
      setExamDate(r.examDate ?? "");
      setExamMsg(r.examDate ? "저장했어요. 학생 홈에 D-day가 보여요." : "시험 날짜를 지웠어요.");
    } catch (e) {
      setExamMsg((e as Error).message);
    }
  }

  async function logout() {
    await api("/api/logout", { method: "POST" });
    router.replace("/prof/login");
  }

  const alertCount = students?.filter((s) => s.alerts.length).length ?? 0;

  return (
    <Shell tabs={false} sub="교수용" title={tab === "students" ? "학생 진행 현황" : tab === "exams" ? "모의고사 관리" : "신고함"}>
      <Card className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">시험 날짜</h2>
          {savedExam && (
            <span className="text-sm text-muted">
              지금: {new Date(`${savedExam}T00:00:00`).toLocaleDateString("ko-KR")}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border-2 border-line px-3 py-2 text-base outline-none focus:border-navy"
          />
          <button
            onClick={() => saveExam(examDate)}
            disabled={!examDate || examDate === savedExam}
            className="rounded-xl bg-navy px-4 font-bold text-white disabled:opacity-30"
          >
            저장
          </button>
          {savedExam && (
            <button onClick={() => saveExam("")} className="rounded-xl border border-line px-3 text-sm text-muted">
              지우기
            </button>
          )}
        </div>
        <p className="text-xs text-muted">
          {examMsg || "필기시험 날짜를 넣으면 학생 홈 맨 위에 'D-123'처럼 남은 날이 보여요. 비워 두면 보이지 않아요."}
        </p>
      </Card>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 shadow-sm">
        <button
          onClick={() => setTab("students")}
          className={`rounded-lg py-2.5 font-bold ${tab === "students" ? "bg-navy text-white" : "text-muted"}`}
        >
          학생 현황
          {alertCount > 0 && (
            <span className={`ml-1 ${tab === "students" ? "text-red-200" : "text-bad"}`}>· {alertCount}</span>
          )}
        </button>
        <button
          onClick={() => setTab("exams")}
          className={`rounded-lg py-2.5 font-bold ${tab === "exams" ? "bg-navy text-white" : "text-muted"}`}
        >
          모의고사
        </button>
        <button
          onClick={() => setTab("flags")}
          className={`rounded-lg py-2.5 font-bold ${tab === "flags" ? "bg-navy text-white" : "text-muted"}`}
        >
          신고함
          {flags && flags.length > 0 && (
            <span className={`ml-1 ${tab === "flags" ? "text-red-200" : "text-bad"}`}>· {flags.length}</span>
          )}
        </button>
      </div>
      <ErrorText>{err}</ErrorText>

      {tab === "exams" && <ProfExams />}

      {tab === "students" && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">공부한 학생 {students ? `${students.length}명` : ""}</h2>
            {students && students.length > 0 && (
              <a href="/api/prof/codes/xlsx" className="rounded-lg bg-ok px-3 py-2 text-sm font-bold text-white">
                엑셀로 받기
              </a>
            )}
          </div>
          <p className="text-sm text-muted">
            문제를 한 문제 이상 푼 학생만 보여요. <b className="text-bad">주의 학생</b>이 맨 위에 와요.
          </p>
          <details className="rounded-lg bg-paper px-3 py-2 text-sm text-muted">
            <summary className="cursor-pointer font-bold">주의 학생 기준</summary>
            <ul className="mt-1 list-disc pl-5">
              <li>7일 넘게 들어오지 않음</li>
              <li>시험 과목 중 정답률 40% 미만 과목이 있음 (그 과목을 5문제 넘게 푼 뒤부터)</li>
              <li>전체 정답률 60% 미만 (20문제 넘게 푼 뒤부터)</li>
            </ul>
          </details>
          {!students ? (
            !err && <Loading />
          ) : students.length === 0 ? (
            <p className="py-6 text-center text-muted">아직 문제를 푼 학생이 없어요.</p>
          ) : (
            <div className="divide-y divide-line">
              {students.map((s) => (
                <div key={s.studentNo} className={`py-3 ${s.alerts.length ? "-mx-2 rounded-lg bg-bad-bg/60 px-2" : ""}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p>
                      {s.alerts.length > 0 && <span className="mr-1 font-bold text-bad">!</span>}
                      <span className="text-lg font-bold">{s.name}</span>
                      <span className="ml-2 text-sm text-muted">{s.studentNo}</span>
                    </p>
                    <span
                      className={`text-lg font-extrabold ${s.rate >= 60 ? "text-ok" : s.rate >= 40 ? "text-navy" : "text-bad"}`}
                    >
                      {s.rate}%
                    </span>
                  </div>
                  <p className="text-sm text-muted">
                    {s.cert ?? "자격 미선택"} · 푼 문제 {s.solved} · 최근 7일 {s.week} · 남은 오답 {s.wrongOpen} · 접속{" "}
                    {daysAgo(s.lastSeen)}
                  </p>
                  {s.alerts.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {s.alerts.map((a) => (
                        <span key={a} className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-bad">
                          {a}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "flags" && (
        <>
          <p className="px-1 text-sm text-muted">
            학생이 문제 풀이 중 누른 <b>⚠ 오류 신고</b>와 <b>🤔 이해 안 됨</b>을 문제별로 모았어요. 많이 누른 문제가 위에 와요.
            확인한 문제는 &lsquo;처리 완료&rsquo;를 누르면 목록에서 빠져요.
          </p>
          {!flags ? (
            !err && <Loading />
          ) : flags.length === 0 ? (
            <Card className="py-8 text-center text-muted">새 신고가 없어요.</Card>
          ) : (
            flags.map((f) => {
              const isOpen = open === f.qid;
              return (
                <Card key={f.qid} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-bold text-navy">{f.subject}</span>
                    <span className="text-muted">
                      {f.year}년 {f.no}번
                    </span>
                    <span className="ml-auto flex gap-1">
                      {f.error > 0 && (
                        <span className="rounded-full bg-bad-bg px-2 py-0.5 font-bold text-bad">⚠ 오류 {f.error}</span>
                      )}
                      {f.confused > 0 && (
                        <span className="rounded-full bg-warn-bg px-2 py-0.5 font-bold">🤔 이해 안 됨 {f.confused}</span>
                      )}
                    </span>
                  </div>
                  <button onClick={() => setOpen(isOpen ? null : f.qid)} className="block w-full text-left">
                    <p className={isOpen ? "whitespace-pre-line font-bold" : "line-clamp-2 font-bold"}>{f.text}</p>
                    {!isOpen && <span className="text-sm text-navy">문제 전체 보기 ›</span>}
                  </button>
                  {isOpen && (
                    <div className="space-y-1.5">
                      {f.box && (
                        <div className="whitespace-pre-line rounded-lg border border-line bg-paper px-3 py-2 text-sm">
                          {f.box}
                        </div>
                      )}
                      {f.options.map((o, i) => (
                        <p key={i} className="text-sm">
                          <b className="text-navy">{MARK[i]}</b> {o}
                        </p>
                      ))}
                      <p className="text-sm">
                        정답: <b className="text-ok">{f.answer}</b>
                      </p>
                    </div>
                  )}
                  {f.notes.length > 0 && (
                    <div className="space-y-1 rounded-lg bg-paper px-3 py-2">
                      <p className="text-xs font-bold text-muted">학생이 적은 내용</p>
                      {f.notes.map((n, i) => (
                        <p key={i} className="text-sm">
                          &ldquo;{n.text}&rdquo; <span className="text-xs text-muted">— {n.name}, {daysAgo(n.at)}</span>
                        </p>
                      ))}
                    </div>
                  )}
                  <Button variant="outline" onClick={() => resolve(f.qid)} className="py-2.5">
                    처리 완료
                  </Button>
                </Card>
              );
            })
          )}
        </>
      )}

      <Button variant="ghost" onClick={logout}>
        로그아웃
      </Button>
    </Shell>
  );
}
