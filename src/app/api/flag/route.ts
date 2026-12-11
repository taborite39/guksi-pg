import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { q } from "@/lib/db";
import { BY_ID } from "@/lib/questions";

/** 문제마다 "이해 안 됨" / "오류 신고" */
export async function POST(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const body = await req.json().catch(() => ({}));
  const qid = String(body.qid ?? "");
  const kind = body.kind === "error" ? "error" : body.kind === "confused" ? "confused" : null;
  if (!BY_ID.has(qid) || !kind) return json({ error: "잘못된 요청입니다." }, 400);
  const note = String(body.note ?? "").slice(0, 500);
  if (kind === "confused") {
    const dup = await q("SELECT 1 FROM flags WHERE code = $1 AND qid = $2 AND kind = 'confused' AND resolved = false", [
      who.code,
      qid,
    ]);
    if (dup.length) return json({ ok: true, already: true });
  }
  await q("INSERT INTO flags (code, qid, kind, note) VALUES ($1, $2, $3, $4)", [who.code, qid, kind, note || null]);
  return json({ ok: true });
}
