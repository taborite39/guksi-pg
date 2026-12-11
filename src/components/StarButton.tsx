"use client";

import { useState } from "react";
import { api } from "./api";

/** ★ 다시 볼 문제 켜기/끄기 */
export default function StarButton({
  qid,
  initial = false,
  compact = false,
}: {
  qid: string;
  initial?: boolean;
  compact?: boolean;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      await api("/api/star", { body: { qid, on: next } }, { loginPath: "/login" });
    } catch {
      setOn(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? "다시 볼 문제에서 빼기" : "다시 볼 문제에 넣기"}
      className={`shrink-0 whitespace-nowrap rounded-full border font-bold ${compact ? "px-2.5 py-0.5 text-lg" : "px-3 py-1 text-sm"} ${
        on ? "border-amber-400 bg-amber-50 text-amber-500" : "border-line bg-white text-muted"
      }`}
    >
      {compact ? (on ? "★" : "☆") : on ? "★ 다시 볼 문제" : "☆ 다시 볼래요"}
    </button>
  );
}
