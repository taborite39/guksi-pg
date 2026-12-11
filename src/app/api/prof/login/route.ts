import type { NextRequest } from "next/server";
import { checkProfPassword, json, withSession } from "@/lib/auth";

// 비밀번호가 4자리라서, 연달아 틀리면 잠시 막습니다.
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60 * 1000;
const g = globalThis as unknown as { __profFails?: { n: number; until: number } };

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  if (!process.env.PROFESSOR_PASSWORD) {
    return json({ error: "교수용 비밀번호(PROFESSOR_PASSWORD)가 설정되지 않았습니다." }, 500);
  }
  const f = (g.__profFails ??= { n: 0, until: 0 });
  if (f.until > Date.now()) return json({ error: "비밀번호를 여러 번 틀렸어요. 5분 뒤에 다시 해 주세요." }, 423);

  if (!checkProfPassword(String(body.password ?? ""))) {
    f.n += 1;
    if (f.n >= MAX_FAILS) {
      f.n = 0;
      f.until = Date.now() + LOCK_MS;
    }
    return json({ error: "비밀번호가 맞지 않습니다." }, 401);
  }
  f.n = 0;
  return withSession(json({ ok: true }), { role: "prof" });
}
