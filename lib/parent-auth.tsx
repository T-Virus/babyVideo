"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface ParentAuthValue {
  authenticated: boolean;
  loading: boolean;
  login: (key: string) => Promise<string | null>;
  logout: () => Promise<void>;
}

const ParentAuthContext = createContext<ParentAuthValue | null>(null);

export function ParentAuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ok?: boolean; data?: { authenticated?: boolean } }) => {
        if (alive) setAuthenticated(Boolean(j.data?.authenticated));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const login = useCallback(async (value: string): Promise<string | null> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: value }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        return json.error || "验证失败";
      }
      setAuthenticated(true);
      return null;
    } catch {
      return "无法连接服务端，请稍后重试";
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* 忽略网络异常 */
    }
    setAuthenticated(false);
  }, []);

  return (
    <ParentAuthContext.Provider value={{ authenticated, loading, login, logout }}>
      {children}
    </ParentAuthContext.Provider>
  );
}

export function useParentAuth(): ParentAuthValue {
  const ctx = useContext(ParentAuthContext);
  if (!ctx) throw new Error("useParentAuth 必须在 ParentAuthProvider 内使用");
  return ctx;
}
