export default function HomePage() {
  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">
          Chat Realtime demo
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Demo UI chat sử dụng Next.js 14 kết nối NestJS backend bạn đã xây dựng.
        </p>
      </header>

      <section className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-lg font-medium">Backend API</h3>
        <p className="mt-1 text-sm text-slate-400">
          Backend NestJS được mong đợi chạy tại{" "}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs">
            http://localhost:3001/api
          </code>
        </p>
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-lg font-medium">Hướng dẫn nhanh</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-300">
          <li>Vào trang <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs">/register</code> để tạo user.</li>
          <li>Đăng nhập tại <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs">/login</code>.</li>
          <li>Mở trang <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs">/chat</code> để tạo DM, group và nhắn tin.</li>
        </ol>
      </section>
    </div>
  );
}
