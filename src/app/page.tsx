"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Loading } from "@/components/Shell";

/** 첫 화면: 로그인 상태에 따라 알맞은 화면으로 보냅니다. */
export default function Start() {
  const router = useRouter();
  useEffect(() => {
    api<{ role: string | null; cert?: string | null }>("/api/me")
      .then((me) => {
        if (me.role === "prof") router.replace("/prof");
        // 학생은 항상 로그인 화면부터 (로그인되어 있으면 '이어서 공부하기' 버튼이 보임)
        else router.replace("/login");
      })
      .catch(() => router.replace("/login"));
  }, [router]);
  return <Loading />;
}
