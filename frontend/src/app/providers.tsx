"use client";

import type { ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { ApiError, authApi, type AuthUser } from "../lib/api-client";
import { useRouter, usePathname } from "next/navigation";

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  login: (input: { username: string; password: string }) => Promise<void>;
  register: (input: {
    username: string;
    password: string;
    displayName?: string;
  }) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  // Initial bootstrap: if token exists, try load "me"
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setLoading(true);
      try {
        const token =
          typeof window !== "undefined"
            ? window.localStorage.getItem("accessToken")
            : null;

        if (!token) {
          setUser(null);
          return;
        }

        const me = await authApi.me();

        setUser({
          id: me.userId,
          username: me.username
        });
      } catch (e) {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (input: { username: string; password: string }) => {
      setError(null);
      setLoading(true);
      try {
        const res = await authApi.login(input);
        setUser(res.user);
        router.push("/chat");
      } catch (e) {
        const err = e as unknown;
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Đăng nhập thất bại. Vui lòng thử lại.");
        }
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  const register = useCallback(
    async (input: {
      username: string;
      password: string;
      displayName?: string;
    }) => {
      setError(null);
      setLoading(true);
      try {
        const res = await authApi.register(input);
        setUser(res.user);
        router.push("/chat");
      } catch (e) {
        const err = e as unknown;
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Đăng ký thất bại. Vui lòng thử lại.");
        }
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  const logout = useCallback(() => {
    authApi.logout();
    setUser(null);
    if (pathname !== "/login") {
      router.push("/login");
    }
  }, [pathname, router]);

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      login,
      register,
      logout
    }),
    [user, loading, error, login, register, logout]
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

