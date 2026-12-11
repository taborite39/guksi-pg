import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { getStudent, homeSummary, touch } from "@/lib/study";
import { openExamForHome } from "@/lib/exam";

export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const st = await getStudent(who.code);
  if (!st) return json({ error: "로그인 정보를 찾을 수 없어요. 다시 로그인해 주세요." }, 401);
  if (!st.cert) return json({ needsSetup: true });
  await touch(st.code);
  const [summary, openExam] = await Promise.all([homeSummary(st), openExamForHome(st.code)]);
  return json({ ...summary, openExam });
}
