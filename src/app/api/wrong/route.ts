import type { NextRequest } from "next/server";
import { json, requireStudent } from "@/lib/auth";
import { wrongList, todayKST } from "@/lib/study";

export async function GET(req: NextRequest) {
  const who = requireStudent(req);
  if (!("code" in who)) return who;
  return json({ today: todayKST(), items: await wrongList(who.code) });
}
