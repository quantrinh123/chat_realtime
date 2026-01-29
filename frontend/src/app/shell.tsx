"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./providers";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const isAuthRoute =
    pathname?.startsWith("/login") || pathname?.startsWith("/register");

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <aside className="flex w-72 flex-col border-r border-slate-800/60 bg-slate-900/70 px-5 py-6 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/90 text-sm font-semibold text-white shadow-sm">
            CR
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-tight">
              Chat Realtime
            </h1>
            <p className="text-xs text-slate-400">
              NestJS + Next.js demo chat
            </p>
          </div>
        </div>

        <nav className="mt-8 space-y-1 text-sm">
          <Link
            href="/"
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-slate-300 transition hover:bg-slate-800/70 ${
              pathname === "/" ? "bg-slate-800/80 text-sky-100" : ""
            }`}
          >
            Trang chủ
          </Link>
          <Link
            href="/chat"
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-slate-300 transition hover:bg-slate-800/70 ${
              pathname?.startsWith("/chat") ? "bg-slate-800/80 text-sky-100" : ""
            }`}
          >
            Chat
          </Link>
        </nav>

        <div className="mt-auto border-t border-slate-800/70 pt-4 text-sm">
          {user ? (
            <div className="space-y-2">
              <div className="text-slate-300">
                Đang đăng nhập:{" "}
                <span className="font-medium text-sky-400">
                  {user.username}
                </span>
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center rounded-lg border border-slate-700/70 px-3 py-1.5 text-xs font-medium text-slate-100 shadow-sm transition hover:bg-slate-800/80"
              >
                Đăng xuất
              </button>
            </div>
          ) : (
            !isAuthRoute && (
              <div className="space-y-2">
                <p className="text-slate-400">Chưa đăng nhập.</p>
                <Link
                  href="/login"
                  className="inline-flex items-center rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-sky-400"
                >
                  Đăng nhập
                </Link>
              </div>
            )
          )}
        </div>
      </aside>
      <main className="flex-1 min-h-0 px-6 py-8">
        <div className="mx-auto flex h-full min-h-0 max-w-6xl flex-col">
          <div className="relative flex h-full min-h-0 flex-1 rounded-3xl border border-slate-800/60 bg-slate-900/70 shadow-2xl shadow-slate-900/60 backdrop-blur-xl overflow-hidden">
            <div className="pointer-events-none absolute inset-0 rounded-3xl border border-slate-700/40 mix-blend-overlay" />
            <div className="relative flex h-full min-h-0 w-full flex-col p-4 sm:p-6 overflow-hidden">
              {children}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

