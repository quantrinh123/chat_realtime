import "./globals.css";
import type { ReactNode } from "react";
import { AuthProvider } from "./providers";
import { AppShell } from "./shell";

export const metadata = {
  title: "Chat Realtime",
  description: "Simple realtime-style chat UI wired to NestJS backend"
};

type RootLayoutProps = {
  children: ReactNode;
};

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body className="h-screen overflow-hidden bg-slate-950 text-slate-100 antialiased">
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}

