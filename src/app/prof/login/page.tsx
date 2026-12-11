"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Shell, { Button, Card, ErrorText } from "@/components/Shell";
import { api } from "@/components/api";

export default function ProfLogin() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function login() {
    setBusy(true);
    setErr("");
    try {
      await api("/api/prof/login", { body: { password: pw } });
      router.push("/prof");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Shell tabs={false} sub="교수용">
      <Card className="space-y-4">
        <h2 className="text-lg font-bold">교수 로그인</h2>
        <input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && login()}
          inputMode="numeric"
          autoFocus
          placeholder="비밀번호"
          className="w-full rounded-xl border-2 border-line px-4 py-3 text-center text-2xl tracking-[0.5em] outline-none focus:border-navy"
        />
        <Button onClick={login} disabled={!pw || busy}>
          로그인
        </Button>
        <ErrorText>{err}</ErrorText>
      </Card>
      <p className="text-center text-sm">
        <Link href="/login" className="text-muted underline">
          학생 로그인으로
        </Link>
      </p>
    </Shell>
  );
}
