import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import {
  PRACTICE_YEARS,
  quitPractice,
  saveAnswers,
  startOrResume,
  startPractice,
  studentExams,
  studentResult,
  submit,
} from "@/lib/exam";
import { getStudent } from "@/lib/study";

/** 내 모의고사 목록, 또는 ?result=회차 결과 */
export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const rid = req.nextUrl.searchParams.get("result");
  if (rid) {
    const r = await studentResult(Number(rid), who.code);
    return "error" in r ? json(r, 400) : json(r);
  }
  return json({ exams: await studentExams(who.code), years: PRACTICE_YEARS });
}

/**
 * action=practice : 혼자 보는 실전 연습 만들기 { source: "mix" | "2025" ... }
 * action=quit     : 풀다 만 실전 연습 지우기 { id }
 * action=start    : 응시 시작/이어서 풀기 { id }
 * action=save     : 답 저장 { id, answers: {문제 id: 번호} }
 * action=submit   : 제출 { id, answers? }
 */
export async function POST(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const body = await req.json().catch(() => ({}));

  if (body.action === "practice") {
    const st = await getStudent(who.code);
    const r = await startPractice(who.code, st?.subjects ?? [], String(body.source ?? "mix"));
    return "error" in r ? json(r, 400) : json(r);
  }

  const id = Number(body.id);
  if (!id) return json({ error: "모의고사를 골라 주세요." }, 400);
  const answers = body.answers && typeof body.answers === "object" ? (body.answers as Record<string, number>) : {};

  let r: object;
  if (body.action === "start") {
    const st = await getStudent(who.code);
    r = await startOrResume(id, who.code, st?.subjects ?? []);
  } else if (body.action === "save") {
    r = await saveAnswers(id, who.code, answers);
  } else if (body.action === "submit") {
    r = await submit(id, who.code, answers);
  } else if (body.action === "quit") {
    r = await quitPractice(id, who.code);
  } else {
    return json({ error: "잘못된 요청입니다." }, 400);
  }
  return "error" in r ? json(r, 400) : json(r);
}
