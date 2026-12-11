import type { NextRequest } from "next/server";
import { json, requireProf } from "@/lib/auth";
import { listStudents } from "@/lib/prof";

/** 문제를 푼 학생 목록 */
export async function GET(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  return json({ students: await listStudents() });
}
