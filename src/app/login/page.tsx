"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell, { Button, Card, ErrorText } from "@/components/Shell";
import { api } from "@/components/api";

type Me = { role: string | null; name?: string; code?: string; cert?: string | null };

export default function LoginPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [studentNo, setStudentNo] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [me, setMe] = useState<Me | null>(null);

  // 뒤로가기로 이 화면에 돌아올 때마다 로그인 상태를 다시 확인합니다.
  useEffect(() => {
    api<Me>("/api/me")
      .then((m) => {
        setMe(m.role === "student" ? m : null);
        setBusy(false);
      })
      .catch(() => setMe(null));
  }, []);

  const ready = name.trim().length >= 2 && studentNo.length >= 4;

  async function login() {
    if (!ready || busy) return;
    setErr("");
    setBusy(true);
    try {
      const r = await api<{ needsSetup: boolean }>("/api/login", { body: { name, studentNo } });
      router.push(r.needsSetup ? "/setup" : "/home");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const input = "mt-1 w-full rounded-xl border-2 border-line px-4 py-3 text-xl outline-none focus:border-navy";

  return (
    <Shell tabs={false}>
      {me && (
        <Card className="space-y-3">
          <p>
            <b className="text-navy">{me.name}</b> 님 ({me.code})으로 로그인되어 있어요.
          </p>
          <Button onClick={() => router.push(me.cert ? "/home" : "/setup")}>이어서 공부하기</Button>
          <p className="text-sm text-muted">다른 사람이면 아래에 이름과 학번을 넣어 주세요.</p>
        </Card>
      )}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold">로그인</h2>
        <label className="block">
          <span className="text-sm font-bold text-muted">이름</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            placeholder="예: 홍길동"
            className={input}
          />
        </label>
        <label className="block">
          <span className="text-sm font-bold text-muted">학번</span>
          <input
            value={studentNo}
            onChange={(e) => setStudentNo(e.target.value.replace(/\D/g, "").slice(0, 12))}
            onKeyDown={(e) => e.key === "Enter" && login()}
            inputMode="numeric"
            autoComplete="off"
            placeholder="숫자만 입력"
            className={input}
          />
        </label>
        <Button onClick={login} disabled={!ready || busy}>
          시작하기
        </Button>
        <ErrorText>{err}</ErrorText>
      </Card>
      <p className="px-2 text-sm text-muted">
        처음이면 이름과 학번을 넣고 바로 시작하면 돼요. 다음부터 같은 이름과 학번으로 들어오면 기록이 이어져요.
      </p>
      <Link
        href="/prof/login"
        className="mt-4 block rounded-xl border border-line bg-white py-3 text-center text-sm font-bold text-muted"
      >
        교수용 화면으로 →
      </Link>
    </Shell>
  );
}
