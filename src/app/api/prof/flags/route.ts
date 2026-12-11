import type { NextRequest } from "next/server";
import { json, requireProf } from "@/lib/auth";
import { listFlags, resolveFlags } from "@/lib/prof";

/** 신고함 목록 */
export async function GET(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  return json({ flags: await listFlags() });
}

/** 처리 완료: { qid } */
export async function POST(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  const body = await req.json().catch(() => ({}));
  const qid = String(body.qid ?? "");
  if (!qid) return json({ error: "문제를 골라 주세요." }, 400);
  await resolveFlags(qid);
  return json({ ok: true });
}
