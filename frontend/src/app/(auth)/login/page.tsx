 "use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useAuth } from "../../providers";

export default function LoginPage() {
  const { login, loading, error } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username || !password) return;
    await login({ username, password });
  }

  return (
    <div className="flex h-full items-center justify-center">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-800/80 bg-slate-950/80 p-6 shadow-xl shadow-slate-900/70">
        <header>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            Đăng nhập
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Sử dụng tài khoản đã đăng ký trên API NestJS để vào phòng chat.
          </p>
        </header>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label className="text-sm text-slate-200" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40"
              placeholder="vd: admin"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm text-slate-200" htmlFor="password">
              Mật khẩu
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40"
              placeholder="Nhập mật khẩu"
            />
          </div>
          {error && (
            <p className="text-sm text-red-400">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center rounded-lg bg-gradient-to-r from-sky-500 to-cyan-500 px-3 py-2.5 text-sm font-medium text-white shadow-sm transition hover:from-sky-400 hover:to-cyan-400 disabled:opacity-60"
          >
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
        <p className="text-center text-sm text-slate-400">
          Chưa có tài khoản?{" "}
          <Link
            href="/register"
            className="font-medium text-sky-400 underline-offset-2 hover:text-sky-300 hover:underline"
          >
            Đăng ký
          </Link>
        </p>
      </div>
    </div>
  );
}

