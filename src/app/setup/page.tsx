"use client";

import { useRouter } from "next/navigation";
import Shell from "@/components/Shell";
import SubjectPicker from "@/components/SubjectPicker";

export default function SetupPage() {
  const router = useRouter();
  return (
    <Shell tabs={false} title="처음 설정">
      <p className="px-1 text-muted">시험 볼 과목을 정하면 그 과목 위주로 문제를 내 드려요. 나중에 [내 정보]에서 바꿀 수 있어요.</p>
      <SubjectPicker onSaved={() => router.replace("/home")} saveLabel="공부 시작하기" />
    </Shell>
  );
}
