import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { getStudent } from "@/lib/study";
import { myPage } from "@/lib/mypage";

export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const st = await getStudent(who.code);
  if (!st) return json({ error: "로그인 정보를 찾을 수 없어요. 다시 로그인해 주세요." }, 401);
  return json(await myPage(st));
}
