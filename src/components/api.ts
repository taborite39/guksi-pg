"use client";

/** 서버 API 호출. 로그인이 풀렸으면 로그인 화면으로 보냅니다. */
export async function api<T = unknown>(
  url: string,
  init?: { method?: string; body?: unknown },
  opts?: { loginPath?: string },
): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && opts?.loginPath !== undefined) {
    window.location.href = opts.loginPath;
    throw new Error("로그인이 필요합니다.");
  }
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "문제가 생겼어요. 잠시 뒤 다시 해 주세요.");
  return data as T;
}
