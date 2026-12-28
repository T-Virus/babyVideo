"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

interface AuthState {
  configured: boolean;
  authenticated: boolean;
  lockedSec: number;
}

async function parentAuth(action: string, body: Record<string, unknown> = {}) {
  const res = await fetch("/api/parent-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    data?: { authenticated?: boolean; configured?: boolean };
    error?: string;
  };
  return { ok: res.ok && Boolean(json.ok), err: json.error || "操作失败" };
}

// 家长中心门禁：未解锁时只允许设置/核验家长密码，解锁后才渲染设置项
export function ParentPinGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState | null>(null);
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [adminKey, setAdminKey] = useState("");
  const [showReset, setShowReset] = useState(false);
  const [showChange, setShowChange] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/parent-auth", { cache: "no-store" });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: AuthState;
      };
      if (json.ok && json.data) setState(json.data);
    } catch {
      setState({ configured: true, authenticated: false, lockedSec: 0 });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (fn: () => Promise<{ ok: boolean; err: string }>, onOk: () => void) => {
    if (busy) return;
    setBusy(true);
    setErr("");
    const res = await fn();
    setBusy(false);
    if (!res.ok) {
      setErr(res.err);
      await reload();
      return;
    }
    onOk();
    await reload();
  };

  const setup = () => {
    if (newPin !== confirmPin) {
      setErr("两次输入的密码不一致");
      return;
    }
    void run(
      () => parentAuth("setup", { adminKey, pin: newPin }),
      () => {
        setPin("");
        setNewPin("");
        setConfirmPin("");
        setAdminKey("");
        setShowReset(false);
      }
    );
  };

  const verify = () => {
    void run(
      () => parentAuth("verify", { pin }),
      () => setPin("")
    );
  };

  const change = () => {
    if (newPin !== confirmPin) {
      setErr("两次输入的新密码不一致");
      return;
    }
    void run(
      () => parentAuth("change", { pin, newPin }),
      () => {
        setPin("");
        setNewPin("");
        setConfirmPin("");
        setShowChange(false);
      }
    );
  };

  const lock = () => {
    void run(() => parentAuth("logout"), () => setErr(""));
  };

  if (!state) {
    return (
      <div className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center">
        <span className="k-spinner" style={{ borderTopColor: "#4DA8FF" }} />
      </div>
    );
  }

  if (!state.authenticated) {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] text-[#263238] flex items-center justify-center p-5 sm:p-6">
        <div className="kid-card kid-card-lg w-full max-w-md px-6 py-8 sm:px-9 sm:py-10 animate-pop">
          <div className="flex flex-col items-center text-center">
            <span className="w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[36px]">
              🔒
            </span>
            <h1 className="mt-4 text-[24px] sm:text-[26px] font-bold">
              {state.configured ? "请输入家长密码" : "设置家长密码"}
            </h1>
            <p className="mt-2 text-[15px] font-semibold text-[#5B6470] leading-relaxed">
              {state.configured
                ? "家长中心仅限大人操作，输入密码后才能修改设置"
                : "请先用后台授权密钥验证身份，再设置 6~32 位家长密码"}
            </p>
          </div>

          {err && (
            <p className="mt-5 flex items-start gap-2 rounded-[16px] bg-[#FFF0F0] px-4 py-3 text-[14px] font-semibold text-[#C94A4A]">
              <span aria-hidden>⚠️</span>
              <span>{err}</span>
            </p>
          )}

          {state.configured && !showReset ? (
            <div className="mt-6">
              <label className="block text-[14px] font-semibold text-[#5B6470] mb-2">
                家长密码
              </label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && verify()}
                placeholder="请输入密码"
                autoComplete="current-password"
                autoFocus
                className="k-field w-full"
              />
              <button
                onClick={verify}
                disabled={busy || state.lockedSec > 0 || !pin}
                className="k-btn k-btn-primary k-btn-lg k-btn-block mt-4"
              >
                {state.lockedSec > 0
                  ? `已锁定 ${state.lockedSec} 秒`
                  : busy
                  ? "正在验证…"
                  : "解锁家长中心"}
              </button>
              <button
                onClick={() => {
                  setShowReset(true);
                  setErr("");
                }}
                className="mt-4 w-full text-center text-[14px] font-semibold text-[#5B6470] hover:text-[#2F80ED]"
              >
                忘记密码？用后台授权密钥重设
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              <div>
                <label className="block text-[14px] font-semibold text-[#5B6470] mb-2">
                  后台授权密钥（见服务端 data/admin-key.txt）
                </label>
                <textarea
                  rows={2}
                  value={adminKey}
                  onChange={(e) => setAdminKey(e.target.value)}
                  placeholder="粘贴超长后台授权密钥"
                  spellCheck={false}
                  autoComplete="off"
                  className="k-field w-full !min-h-[64px] font-mono text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#5B6470] mb-2">
                  新家长密码（6~32 位）
                </label>
                <input
                  type="password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="至少 6 位，不要用生日等易猜数字"
                  autoComplete="new-password"
                  className="k-field w-full"
                />
              </div>
              <div>
                <label className="block text-[14px] font-semibold text-[#5B6470] mb-2">
                  确认新密码
                </label>
                <input
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="再次输入"
                  autoComplete="new-password"
                  className="k-field w-full"
                />
              </div>
              <button
                onClick={setup}
                disabled={busy || !adminKey.trim() || !newPin || !confirmPin}
                className="k-btn k-btn-primary k-btn-lg k-btn-block"
              >
                {busy ? "正在保存…" : state.configured ? "重设密码并解锁" : "设置密码并进入"}
              </button>
              {state.configured && (
                <button
                  onClick={() => {
                    setShowReset(false);
                    setErr("");
                    setAdminKey("");
                  }}
                  className="w-full text-center text-[14px] font-semibold text-[#5B6470] hover:text-[#2F80ED]"
                >
                  返回密码输入
                </button>
              )}
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <>
      {children}

      <div className="mx-auto w-full max-w-3xl lg:max-w-4xl px-5 sm:px-6 lg:px-8 -mt-3 sm:-mt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <section className="kid-card mt-3 sm:mt-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[22px] shrink-0">
            🔑
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold">家长密码</h2>
            <p className="mt-0.5 text-[14px] text-[#5B6470]">
              {state.configured ? "已开启，孩子无法自行修改设置" : "尚未设置，建议立即设置密码"}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => setShowChange((v) => !v)}
              className="k-btn k-btn-secondary k-btn-sm !px-3"
            >
              {showChange ? "取消" : state.configured ? "修改密码" : "设置密码"}
            </button>
            <button
              onClick={lock}
              disabled={busy || !state.configured}
              className="k-btn k-btn-secondary k-btn-sm !px-3"
            >
              锁定
            </button>
          </div>
        </div>

        {showChange && (
          <div className="mt-4 space-y-3 border-t border-[#ECE7DD] pt-4">
            {state.configured && (
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="当前家长密码"
                autoComplete="current-password"
                className="k-field w-full"
              />
            )}
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="新密码（6~32 位）"
              autoComplete="new-password"
              className="k-field w-full"
            />
            <input
              type="password"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="确认新密码"
              autoComplete="new-password"
              className="k-field w-full"
            />
            {err && <p className="text-[14px] font-semibold text-[#C94A4A]">⚠️ {err}</p>}
            <button
              onClick={change}
              disabled={busy || !newPin || !confirmPin || (state.configured && !pin)}
              className="k-btn k-btn-primary k-btn-block"
            >
              {busy ? "正在保存…" : "保存新密码"}
            </button>
          </div>
        )}
      </section>
      </div>
    </>
  );
}
