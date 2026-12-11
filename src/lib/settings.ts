import "server-only";
import { q } from "./db";

export async function getSetting(key: string): Promise<string | null> {
  const rows = await q<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string | null) {
  if (value === null) {
    await q("DELETE FROM settings WHERE key = $1", [key]);
    return;
  }
  await q(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [key, value],
  );
}

/** 시험 날짜 (YYYY-MM-DD). 교수 화면에서 정합니다. */
export const EXAM_DATE = "exam_date";
