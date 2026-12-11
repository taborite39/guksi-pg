import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { setStar, starList } from "@/lib/stars";

/** ★ 다시 볼 문제 목록 */
export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  return json({ items: await starList(who.code) });
}

/** ★ 켜기/끄기 { qid, on } */
export async function POST(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const body = await req.json().catch(() => ({}));
  const r = await setStar(who.code, String(body.qid ?? ""), !!body.on);
  return "error" in r ? json(r, 400) : json(r);
}
