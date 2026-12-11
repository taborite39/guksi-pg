import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { BY_ID } from "@/lib/questions";
import { recordAnswer, type Confidence } from "@/lib/study";

const CONF: Confidence[] = ["확실", "애매", "모름"];
const MODES = ["today", "wrong", "star", "subject"];

export async function POST(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  const body = await req.json().catch(() => ({}));
  const qq = BY_ID.get(String(body.qid));
  const chosen = Number(body.chosen);
  if (!qq) return json({ error: "문제를 찾을 수 없어요." }, 400);
  if (![1, 2, 3, 4].includes(chosen)) return json({ error: "보기를 골라 주세요." }, 400);
  if (!CONF.includes(body.confidence)) return json({ error: "확실/애매/모름을 골라 주세요." }, 400);
  const mode = MODES.includes(body.mode) ? body.mode : "subject";
  return json(await recordAnswer(who.code, qq, chosen, body.confidence, mode));
}
