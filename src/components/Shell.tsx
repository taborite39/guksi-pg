"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export const APP_TITLE = "스포츠지도사 필기 대비";

const TABS = [
  { href: "/home", label: "홈", icon: "⌂" },
  { href: "/exam", label: "모의고사", icon: "⏱" },
  { href: "/wrong", label: "오답노트", icon: "✎" },
  { href: "/me", label: "마이페이지", icon: "☺" },
];

/** 뒤로가기 버튼이 갈 곳 (null이면 버튼 없음) */
function backTarget(path: string): string | null {
  if (path === "/login" || path === "/") return null;
  if (path.startsWith("/exam/")) return "/exam";
  if (["/home", "/setup", "/prof", "/prof/login"].includes(path)) return "/login";
  return "/home";
}

/** 학생 화면 공통 틀: 맨 위 남색 제목줄 + 아래 탭 */
export default function Shell({
  sub,
  title,
  children,
  tabs = true,
}: {
  sub?: string;
  title?: string;
  children: ReactNode;
  tabs?: boolean;
}) {
  const path = usePathname();
  const back = backTarget(path);
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col bg-paper">
      <header className="flex items-center gap-2 bg-navy px-3 pb-4 pt-5 text-white">
        {back ? (
          <Link
            href={back}
            aria-label={back === "/login" ? "처음 화면으로" : "뒤로가기"}
            className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-3xl leading-none active:bg-white/15"
          >
            ‹
          </Link>
        ) : (
          <span className="w-2" />
        )}
        <div className="min-w-0">
          <p className="truncate text-sm text-white/70">{sub ?? "경북전문대학교 파크골프학과"}</p>
          <h1 className="mt-0.5 text-xl font-bold">{title ?? APP_TITLE}</h1>
        </div>
      </header>
      <main className={`flex-1 space-y-3 px-4 py-4 ${tabs ? "pb-24" : ""}`}>{children}</main>
      {tabs && (
        <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white">
          <div className="mx-auto flex max-w-md">
            {TABS.map((t) => {
              const on = path.startsWith(t.href);
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  className={`flex flex-1 flex-col items-center py-2.5 text-sm ${on ? "font-bold text-navy" : "text-muted"}`}
                >
                  <span className="text-xl leading-none">{t.icon}</span>
                  <span className="mt-1">{t.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-white p-4 shadow-sm ${className}`}>{children}</section>;
}

export function Button({
  children,
  onClick,
  disabled,
  variant = "primary",
  className = "",
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "outline" | "ghost";
  className?: string;
  type?: "button" | "submit";
}) {
  const base = "w-full rounded-xl px-4 py-3.5 text-base font-bold transition disabled:opacity-40";
  const styles = {
    primary: "bg-navy text-white active:bg-navy-dark",
    outline: "border-2 border-navy bg-white text-navy",
    ghost: "bg-paper text-ink",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${styles[variant]} ${className}`}>
      {children}
    </button>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg bg-bad-bg px-3 py-2 text-sm text-bad">{children}</p>;
}

export function Loading() {
  return <p className="py-10 text-center text-muted">불러오는 중…</p>;
}
