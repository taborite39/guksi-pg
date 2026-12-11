import type { NextRequest } from "next/server";
import { json, requireProf } from "@/lib/auth";
import { DEFAULT_MINUTES, createExam, deleteExam, nextExamTitle, profExams, setExamStatus } from "@/lib/exam";

/** 모의고사 회차 목록과 통계 */
export async function GET(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  return json({ exams: await profExams(), nextTitle: await nextExamTitle(), defaultMinutes: DEFAULT_MINUTES });
}

function toIso(v: unknown): string | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const t = Date.parse(String(v));
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

/**
 * action=create : { title, minutes, startAt?, endAt? }
 * action=open | close : { id }
 * action=delete : { id }
 */
export async function POST(req: NextRequest) {
  const ok = requireProf(req);
  if (ok !== true) return ok;
  const body = await req.json().catch(() => ({}));

  if (body.action === "create") {
    const title = String(body.title ?? "").trim() || (await nextExamTitle());
    const minutes = Math.floor(Number(body.minutes ?? DEFAULT_MINUTES));
    const startAt = toIso(body.startAt);
    const endAt = toIso(body.endAt);
    if (!(minutes >= 10 && minutes <= 300)) return json({ error: "제한 시간은 10~300분 사이로 넣어 주세요." }, 400);
    if (startAt === undefined || endAt === undefined) return json({ error: "날짜를 다시 골라 주세요." }, 400);
    if (startAt && endAt && endAt <= startAt) return json({ error: "마감은 시작보다 뒤여야 해요." }, 400);
    const id = await createExam({ title: title.slice(0, 40), minutes, startAt, endAt });
    return json({ ok: true, id });
  }

  const id = Number(body.id);
  if (!id) return json({ error: "회차를 골라 주세요." }, 400);
  if (body.action === "open") await setExamStatus(id, "open");
  else if (body.action === "close") await setExamStatus(id, "closed");
  else if (body.action === "delete") {
    const r = await deleteExam(id);
    if ("error" in r) return json(r, 400);
  } else return json({ error: "잘못된 요청입니다." }, 400);
  return json({ ok: true });
}
