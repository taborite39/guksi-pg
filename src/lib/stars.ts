import "server-only";
import { q } from "./db";
import { BY_ID } from "./questions";

/** ★ 다시 볼 문제: 맞혔어도 헷갈리거나 외울 문제를 학생이 직접 모아 둠 */

export async function setStar(code: string, qid: string, on: boolean) {
  if (!BY_ID.has(qid)) return { error: "문제를 찾을 수 없어요." };
  if (on) await q("INSERT INTO stars (code, qid) VALUES ($1, $2) ON CONFLICT DO NOTHING", [code, qid]);
  else await q("DELETE FROM stars WHERE code = $1 AND qid = $2", [code, qid]);
  return { ok: true, starred: on };
}

export async function isStarred(code: string, qid: string) {
  const r = await q("SELECT 1 FROM stars WHERE code = $1 AND qid = $2", [code, qid]);
  return r.length > 0;
}

export async function starIds(code: string): Promise<string[]> {
  const rows = await q<{ qid: string }>("SELECT qid FROM stars WHERE code = $1 ORDER BY created_at DESC", [code]);
  return rows.map((r) => r.qid).filter((id) => BY_ID.has(id));
}

export async function starList(code: string) {
  return (await starIds(code)).map((qid) => {
    const x = BY_ID.get(qid)!;
    return { qid, subject: x.subject, year: x.year, no: x.no, text: x.text };
  });
}
