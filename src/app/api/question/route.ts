import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { BY_ID, publicQuestion } from "@/lib/questions";
import { isStarred } from "@/lib/stars";

/** 오답노트·★ 목록에서 특정 문제 하나 다시 풀기 */
export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const qq = BY_ID.get(req.nextUrl.searchParams.get("id") ?? "");
  if (!qq) return json({ done: true, message: "문제를 찾을 수 없어요." });
  return json({
    done: false,
    question: publicQuestion(qq),
    label: "다시 풀기",
    starred: await isStarred(who.code, qq.id),
  });
}
