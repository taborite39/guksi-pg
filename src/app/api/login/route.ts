import type { NextRequest } from "next/server";
import { q } from "@/lib/db";
import { json, withSession } from "@/lib/auth";

/** 이름에서 공백을 없애 비교합니다. (예: "홍 길동" = "홍길동") */
function normName(v: unknown) {
  return String(v ?? "").replace(/\s+/g, "").trim();
}

/**
 * 학생 로그인: 이름 + 학번
 * - 처음 들어온 학번이면 새로 등록
 * - 이미 있는 학번이면 이름이 같아야 들어갈 수 있음
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = normName(body.name);
  const no = String(body.studentNo ?? "").replace(/\s+/g, "");

  if (name.length < 2 || name.length > 20) return json({ error: "이름을 정확히 입력해 주세요." }, 400);
  if (!/^\d{4,12}$/.test(no)) return json({ error: "학번은 숫자로만 입력해 주세요." }, 400);

  const rows = await q<{ name: string; cert: string | null }>("SELECT name, cert FROM students WHERE code = $1", [no]);
  const st = rows[0];
  if (st && st.name !== name) {
    return json({ error: "이 학번으로 이미 다른 이름이 등록되어 있어요. 이름과 학번을 확인하고, 계속 안 되면 교수님께 말씀해 주세요." }, 409);
  }
  if (!st) {
    await q("INSERT INTO students (code, name, last_seen) VALUES ($1, $2, now()) ON CONFLICT (code) DO NOTHING", [no, name]);
  } else {
    await q("UPDATE students SET last_seen = now() WHERE code = $1", [no]);
  }
  return withSession(json({ ok: true, needsSetup: !st?.cert }), { role: "student", code: no });
}
