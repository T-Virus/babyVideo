"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

interface ParentAuthValue {
  authenticated: boolean;
  loading: boolean;
  login: (pin: string) => Promise<string | null>;
  logout: () => Promise<void>;
  requireAuth: () => Promise<boolean>;
}

const ParentAuthContext = createContext<ParentAuthValue | null>(null);

export function ParentAuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pendingRef = useRef<((ok: boolean) => void)[]>([]);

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

  const settle = useCallback((ok: boolean) => {
    const list = pendingRef.current;
    pendingRef.current = [];
    list.forEach((fn) => fn(ok));
  }, []);

  const login = useCallback(
    async (value: string): Promise<string | null> => {
      setBusy(true);
      setError("");
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: value }),
        });
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          const msg = json.error || "验证失败";
          setError(msg);
          return msg;
        }
        setAuthenticated(true);
        setOpen(false);
        setPin("");
        settle(true);
        return null;
      } catch {
        const msg = "无法连接服务端，请稍后重试";
        setError(msg);
        return msg;
      } finally {
        setBusy(false);
      }
    },
    [settle]
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* 忽略网络异常 */
    }
    setAuthenticated(false);
  }, []);

  const requireAuth = useCallback((): Promise<boolean> => {
    if (authenticated) return Promise.resolve(true);
    setError("");
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      pendingRef.current.push(resolve);
    });
  }, [authenticated]);

  const cancel = useCallback(() => {
    setOpen(false);
    setPin("");
    setError("");
    settle(false);
  }, [settle]);

  return (
    <ParentAuthContext.Provider
      value={{ authenticated, loading, login, logout, requireAuth }}
    >
      {children}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="家长验证"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-extrabold text-slate-800">🔒 家长验证</h2>
            <p className="mt-1 text-sm text-slate-500">
              修改生日、观看时长与内容需要输入家长 PIN
            </p>
            <form
              className="mt-5"
              onSubmit={(e) => {
                e.preventDefault();
                void login(pin);
              }}
            >
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="请输入家长 PIN"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-lg tracking-widest font-bold outline-none focus:border-orange-400"
              />
              {error && (
                <p className="mt-2 text-sm font-bold text-rose-500">{error}</p>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={cancel}
                  className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-500"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy || !pin.trim()}
                  className="flex-1 rounded-xl bg-orange-400 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  {busy ? "验证中…" : "确认"}
                </button>
              </div>
            </form>
            <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
              首次启动可在服务端 data/admin-pin.txt 查看自动生成的 PIN，
              或设置环境变量 BABY_ADMIN_PIN 指定。
            </p>
          </div>
        </div>
      )}
    </ParentAuthContext.Provider>
  );
}

export function useParentAuth(): ParentAuthValue {
  const ctx = useContext(ParentAuthContext);
  if (!ctx) throw new Error("useParentAuth 必须在 ParentAuthProvider 内使用");
  return ctx;
}
