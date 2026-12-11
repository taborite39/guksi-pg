"use client";

import { useState } from "react";
import { Button, Card, ErrorText } from "./Shell";
import { api } from "./api";
import { CERTS, COMMON_SUBJECTS, validateSubjects, type CertKey } from "@/lib/subjects";

/** 자격 종류와 응시 과목 고르기 (처음 로그인, 내 정보에서 사용) */
export default function SubjectPicker({
  initialCert,
  initialSubjects,
  onSaved,
  saveLabel = "저장하기",
}: {
  initialCert?: CertKey | null;
  initialSubjects?: string[];
  onSaved: () => void;
  saveLabel?: string;
}) {
  const [cert, setCert] = useState<CertKey | null>(initialCert ?? null);
  const [picked, setPicked] = useState<string[]>(
    (initialSubjects ?? []).filter((s) => (COMMON_SUBJECTS as readonly string[]).includes(s)),
  );
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const need = cert ? CERTS[cert].pick : 5;
  const toggle = (s: string) =>
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : p.length >= need ? p : [...p, s]));

  async function save() {
    if (!cert) return setErr("자격 종류를 골라 주세요.");
    const subjects = [...CERTS[cert].required, ...picked];
    const e = validateSubjects(cert, subjects);
    if (e) return setErr(e);
    setBusy(true);
    setErr("");
    try {
      await api("/api/me", { body: { cert, subjects } }, { loginPath: "/login" });
      onSaved();
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="space-y-3">
        <h2 className="text-lg font-bold">① 어떤 자격을 준비하나요?</h2>
        {(Object.keys(CERTS) as CertKey[]).map((k) => (
          <button
            key={k}
            onClick={() => {
              setCert(k);
              setPicked((p) => p.slice(0, CERTS[k].pick));
            }}
            className={`w-full rounded-xl border-2 px-4 py-3 text-left ${cert === k ? "border-navy bg-navy/5" : "border-line"}`}
          >
            <p className="font-bold">{CERTS[k].label}</p>
            <p className="text-sm text-muted">
              {k === "life2" ? "선택과목 7개 중 5개" : "노인체육론(필수) + 선택과목 4개"}
            </p>
          </button>
        ))}
      </Card>

      {cert && (
        <Card className="space-y-3">
          <h2 className="text-lg font-bold">② 시험 볼 과목을 골라 주세요</h2>
          <p className="text-sm text-muted">
            선택과목 {need}개를 고르세요. ({picked.length}/{need})
          </p>
          {cert === "senior" && (
            <div className="flex items-center justify-between rounded-xl border-2 border-navy bg-navy/5 px-4 py-3">
              <span className="font-bold">노인체육론</span>
              <span className="text-sm text-navy">필수</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {COMMON_SUBJECTS.map((s) => {
              const on = picked.includes(s);
              return (
                <button
                  key={s}
                  onClick={() => toggle(s)}
                  className={`rounded-xl border-2 px-3 py-3 text-left font-bold ${on ? "border-navy bg-navy text-white" : "border-line bg-white"}`}
                >
                  {on ? "✓ " : ""}
                  {s}
                </button>
              );
            })}
          </div>
        </Card>
      )}
      <ErrorText>{err}</ErrorText>
      <Button onClick={save} disabled={!cert || picked.length !== need || busy}>
        {saveLabel}
      </Button>
    </>
  );
}
