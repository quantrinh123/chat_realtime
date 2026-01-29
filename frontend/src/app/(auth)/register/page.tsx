"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useAuth } from "../../providers";

export default function RegisterPage() {
  const { register, loading, error } = useAuth();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username || !password) return;
    await register({
      username,
      password,
      displayName: displayName || undefined
    });
  }

  return (
    <div className="flex h-full items-center justify-center">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-800/80 bg-slate-950/80 p-6 shadow-xl shadow-slate-900/70">
        <header>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
            Đăng ký
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Tạo tài khoản mới để bắt đầu trò chuyện realtime.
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
            <label className="text-sm text-slate-200" htmlFor="displayName">
              Tên hiển thị (tuỳ chọn)
            </label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40"
              placeholder="Tên hiển thị trong phòng chat"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm text-slate-200" htmlFor="password">
              Mật khẩu
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40"
              placeholder="Tối thiểu 6 ký tự"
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
            {loading ? "Đang đăng ký..." : "Đăng ký"}
          </button>
        </form>
        <p className="text-center text-sm text-slate-400">
          Đã có tài khoản?{" "}
          <Link
            href="/login"
            className="font-medium text-sky-400 underline-offset-2 hover:text-sky-300 hover:underline"
          >
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}

