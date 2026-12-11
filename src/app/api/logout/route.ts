import { json, withSession } from "@/lib/auth";

export async function POST() {
  return withSession(json({ ok: true }), null);
}
