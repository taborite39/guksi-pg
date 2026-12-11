import type { NextRequest } from "next/server";
import { getSession, json } from "@/lib/auth";
import { getStudent } from "@/lib/study";
import { q } from "@/lib/db";
import { validateSubjects } from "@/lib/subjects";

/** 내 정보 (로그인 상태 확인용) */
export async function GET(req: NextRequest) {
  const s = getSession(req);
  if (!s) return json({ role: null });
  if (s.role === "prof") return json({ role: "prof" });
  const st = await getStudent(s.code);
  if (!st) return json({ role: null });
  return json({ role: "student", code: st.code, name: st.name, cert: st.cert, subjects: st.subjects });
}

/** 자격 종류와 응시 과목 저장 */
export async function POST(req: NextRequest) {
  const s = getSession(req);
  if (!s || s.role !== "student") return json({ error: "로그인이 필요합니다." }, 401);
  const body = await req.json().catch(() => ({}));
  const err = validateSubjects(body.cert, body.subjects);
  if (err) return json({ error: err }, 400);
  await q("UPDATE students SET cert = $2, subjects = $3 WHERE code = $1", [
    s.code,
    body.cert,
    JSON.stringify(body.subjects),
  ]);
  // 과목을 바꾸면 오늘의 20문제를 새로 만듭니다.
  await q("DELETE FROM daily_sets WHERE code = $1", [s.code]);
  return json({ ok: true });
}
