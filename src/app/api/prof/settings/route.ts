import type { NextRequest } from "next/server";
import { json, requireProf } from "@/lib/auth";
import { EXAM_DATE, getSetting, setSetting } from "@/lib/settings";

/** 교수 설정 보기 */
export async function GET(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  return json({ examDate: await getSetting(EXAM_DATE) });
}

/** 시험 날짜 저장 { examDate: "YYYY-MM-DD" | "" } (빈 값이면 지움) */
export async function POST(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  const body = await req.json().catch(() => ({}));
  const v = String(body.examDate ?? "").trim();
  if (v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) {
    return json({ error: "날짜를 다시 골라 주세요." }, 400);
  }
  await setSetting(EXAM_DATE, v || null);
  return json({ ok: true, examDate: v || null });
}
