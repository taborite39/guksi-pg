import "server-only";
import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export type Session = { role: "student"; code: string } | { role: "prof" };

const COOKIE = "sess";
const MAX_AGE = 60 * 60 * 24 * 30; // 30일

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET이 설정되지 않았습니다.");
  return "dev-only-secret-do-not-use-in-production";
}

function sign(data: string) {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function makeToken(s: Session): string {
  const body = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expect = sign(body);
  if (expect.length !== sig.length || !timingSafeEqual(Buffer.from(expect), Buffer.from(sig))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    if (typeof p.exp !== "number" || p.exp < Date.now()) return null;
    if (p.role === "student" && typeof p.code === "string") return { role: "student", code: p.code };
    if (p.role === "prof") return { role: "prof" };
  } catch {}
  return null;
}

export function getSession(req: NextRequest): Session | null {
  return readToken(req.cookies.get(COOKIE)?.value);
}

export function withSession(res: NextResponse, s: Session | null): NextResponse {
  if (s) {
    res.cookies.set(COOKIE, makeToken(s), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE,
    });
  } else {
    res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
  }
  return res;
}

export function checkProfPassword(pw: string): boolean {
  const real = process.env.PROFESSOR_PASSWORD;
  if (!real) return false;
  const a = createHash("sha256").update(pw).digest();
  const b = createHash("sha256").update(real).digest();
  return timingSafeEqual(a, b);
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** 학생 로그인이 필요한 API에서 사용 */
export function requireStudent(req: NextRequest): { code: string } | NextResponse {
  const s = getSession(req);
  if (!s || s.role !== "student") return json({ error: "로그인이 필요합니다." }, 401);
  return { code: s.code };
}

export function requireProf(req: NextRequest): true | NextResponse {
  const s = getSession(req);
  if (!s || s.role !== "prof") return json({ error: "교수 로그인이 필요합니다." }, 401);
  return true;
}
