import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { getStudent, nextQuestion } from "@/lib/study";
import { isStarred } from "@/lib/stars";

/** 다음 문제 가져오기: ?mode=today | wrong | star | subject&s=과목번호 &skip=이미 본 문제 */
export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const st = await getStudent(who.code);
  if (!st) return json({ error: "학습 코드를 찾을 수 없어요." }, 401);
  const p = req.nextUrl.searchParams;
  const mode = p.get("mode") ?? "today";
  const s = Number(p.get("s") ?? 0);
  const skip = new Set((p.get("skip") ?? "").split(",").filter(Boolean));
  const r = await nextQuestion(st, mode, s, skip);
  return json(r.done ? r : { ...r, starred: await isStarred(st.code, r.question.id) });
}
