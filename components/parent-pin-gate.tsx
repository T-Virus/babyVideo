"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { IconBack, IconLock } from "@/components/kid-kit";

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
    error?: string;
  };
  return { ok: res.ok && Boolean(json.ok), err: json.error || "操作失败" };
}

/**
 * 家长中心外框：与宝宝端原型舞台同一套呈现
 * - 宽屏 / 横屏：天空背景 + 居中圆角框（四周留边距），内容只在框内滚动
 * - 竖屏窄屏：铺满视口（与宝宝端竖屏一致），内容同样在框内滚动
 */
function ParentFrame({
  children,
  header,
}: {
  children: ReactNode;
  header?: ReactNode;
}) {
  return (
    <div className="kps-root">
      <div className="kps-view">
        <div className="kps-frame">
          {header ? <div className="kps-pinned">{header}</div> : null}
          <div className="kps-scroll">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * 宝宝端所有跳转入口的统一门禁：
 * - mode="parent"：家长中心专用，未设置密码时先设置，解锁后可修改/锁定
 * - mode="authorize"：生日页、管理后台等入口，仅当已设置访问密码时要求解锁；
 *   忘记密码时可在门禁内凭后台授权密钥重设，不提供绕过门禁的跳转链接
 */
export function ParentPinGate({
  children,
  mode = "parent",
  header,
}: {
  children: ReactNode;
  mode?: "parent" | "authorize";
  /** 固定在顶部的页头（不随内容滚动），仅 mode="parent" 使用 */
  header?: ReactNode;
}) {
  const [state, setState] = useState<AuthState | null>(null);
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showChange, setShowChange] = useState(false);
  const [showRecover, setShowRecover] = useState(false);
  const [adminKey, setAdminKey] = useState("");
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
      () => parentAuth("setup", { pin: newPin }),
      () => {
        setPin("");
        setNewPin("");
        setConfirmPin("");
        setShowChange(false);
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
    const configured = state?.configured ?? true;
    void run(
      () => parentAuth(configured ? "change" : "setup", { pin, newPin }),
      () => {
        setPin("");
        setNewPin("");
        setConfirmPin("");
        setShowChange(false);
      }
    );
  };

  // 忘记访问密码：凭后台授权密钥在门禁内直接重设，无需跳转到管理后台
  const recover = () => {
    if (newPin !== confirmPin) {
      setErr("两次输入的新密码不一致");
      return;
    }
    void run(
      () => parentAuth("change", { adminKey: adminKey.trim(), newPin }),
      () => {
        setPin("");
        setNewPin("");
        setConfirmPin("");
        setAdminKey("");
        setShowRecover(false);
      }
    );
  };

  const lock = () => {
    void run(() => parentAuth("logout"), () => setErr(""));
  };

  if (!state) {
    if (mode === "parent") {
      return (
        <ParentFrame>
          <div className="kds-gate-loading">
            <span className="k-spinner" style={{ borderTopColor: "#FF9166" }} />
            <p>正在检查访问密码…</p>
          </div>
        </ParentFrame>
      );
    }
    return (
      <div className="min-h-[100dvh] bg-[#FFF9EF] flex items-center justify-center">
        <span className="k-spinner" style={{ borderTopColor: "#F19C78" }} />
      </div>
    );
  }

  // 未设置访问密码时，仅家长中心要求先设置；其余入口由各自的后台授权保护
  const needsSetup = mode === "parent" && !state.configured;
  const needsUnlock = state.configured && !state.authenticated;

  if (!needsSetup && !needsUnlock) {
    if (mode !== "parent") return <>{children}</>;
    return (
      <ParentFrame header={header}>
        {children}
        <div className="kds-tail">
          <div className="kds-tail-inner">
              <section className="kds-card">
                <div className="kds-card-head">
                  <span
                    className="kds-ico"
                    style={{ background: "#FFE7D6" }}
                    aria-hidden
                  >
                    🔑
                  </span>
                  <div className="kds-card-copy">
                    <h2>访问密码</h2>
                    <p>进入家长中心需要输入，可在这里修改或锁定</p>
                  </div>
                </div>
                <div className="kds-pw-actions">
                  <button
                    onClick={() => setShowChange((v) => !v)}
                    className="kds-btn kds-btn-sm"
                  >
                    {showChange ? "取消" : "修改密码"}
                  </button>
                  <button
                    onClick={lock}
                    disabled={busy}
                    className="kds-btn kds-btn-sm"
                  >
                    锁定
                  </button>
                </div>

                {showChange && (
                  <div className="kds-pw-form">
                    <input
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="当前访问密码"
                      autoComplete="current-password"
                      className="kds-field"
                    />
                    <input
                      type="password"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder="新访问密码（6~32 位）"
                      autoComplete="new-password"
                      className="kds-field"
                    />
                    <input
                      type="password"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="确认新密码"
                      autoComplete="new-password"
                      className="kds-field"
                    />
                    {err && <p className="kds-pw-err">⚠️ {err}</p>}
                    <button
                      onClick={change}
                      disabled={busy || !pin || !newPin || !confirmPin}
                      className="kd-cta"
                      style={{ minHeight: 50, fontSize: 16 }}
                    >
                      {busy ? "正在保存…" : "保存新密码"}
                    </button>
                  </div>
                )}
              </section>
          </div>
        </div>
      </ParentFrame>
    );
  }

  // 家长中心门禁：V3 天空 + 纸面卡 + 珊瑚橙按钮，与宝宝端同一套视觉语言
  if (mode === "parent") {
    return (
      <ParentFrame
        header={
          <header className="kds-head">
            <Link href="/" className="kd-round-btn" aria-label="返回首页">
              <IconBack />
            </Link>
            <div className="kds-head-copy">
              <span className="kds-eyebrow">家长中心</span>
              <h1>家长验证</h1>
              <p>宝宝模式里只有大人能进入这里</p>
            </div>
          </header>
        }
      >
        <div className="kds-inner">
          <div className="kd-pin-card kds-gate-card">
            <span className="kd-pin-lock" aria-hidden>
              <IconLock />
            </span>
            <h1>{needsSetup ? "设置家长中心访问密码" : "请输入访问密码"}</h1>
            <p className="kd-pin-desc">
              {needsSetup
                ? "设置 6~32 位访问密码，之后进入家长中心都需要输入；可随时在家长中心内修改"
                : "家长设置仅限大人进入，输入访问密码后才能查看与操作"}
            </p>

            {err && <p className="kds-gate-err">⚠️ {err}</p>}

            {needsSetup ? (
              <div className="kds-form">
                <div>
                  <label htmlFor="kds-new-pin">访问密码（6~32 位）</label>
                  <input
                    id="kds-new-pin"
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="不要用生日等易猜数字"
                    autoComplete="new-password"
                    autoFocus
                    className="kds-field"
                  />
                </div>
                <div>
                  <label htmlFor="kds-confirm-pin">确认访问密码</label>
                  <input
                    id="kds-confirm-pin"
                    type="password"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && setup()}
                    placeholder="再次输入"
                    autoComplete="new-password"
                    className="kds-field"
                  />
                </div>
                <button
                  onClick={setup}
                  disabled={busy || !newPin || !confirmPin}
                  className="kd-cta"
                >
                  {busy ? "正在保存…" : "设置密码并进入"}
                </button>
                <Link href="/" className="kd-pin-link">
                  返回儿童端
                </Link>
              </div>
            ) : (
              <>
                <div className="kds-form">
                  <div>
                    <label htmlFor="kds-pin">访问密码</label>
                    <input
                      id="kds-pin"
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && verify()}
                      placeholder="请输入访问密码"
                      autoComplete="current-password"
                      autoFocus
                      className="kds-field"
                    />
                  </div>
                  <button
                    onClick={verify}
                    disabled={busy || state.lockedSec > 0 || !pin}
                    className="kd-cta"
                  >
                    {state.lockedSec > 0
                      ? `已锁定 ${state.lockedSec} 秒`
                      : busy
                      ? "正在验证…"
                      : "解锁"}
                  </button>
                </div>
                <div className="kds-gate-actions">
                  <button
                    onClick={() => setShowRecover((v) => !v)}
                    className="kd-pin-link"
                  >
                    {showRecover ? "取消重设" : "忘记密码？用后台授权密钥重设"}
                  </button>
                  {showRecover && (
                    <div className="kds-gate-recover">
                      <div>
                        <label htmlFor="kds-admin-key">后台授权密钥</label>
                        <input
                          id="kds-admin-key"
                          type="text"
                          value={adminKey}
                          onChange={(e) => setAdminKey(e.target.value)}
                          placeholder="粘贴 data/admin-key.txt 中的密钥"
                          autoComplete="off"
                          className="kds-field"
                        />
                      </div>
                      <input
                        type="password"
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value)}
                        placeholder="新访问密码（6~32 位）"
                        autoComplete="new-password"
                        className="kds-field"
                      />
                      <input
                        type="password"
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value)}
                        placeholder="确认新访问密码"
                        autoComplete="new-password"
                        className="kds-field"
                      />
                      <button
                        onClick={recover}
                        disabled={busy || !adminKey.trim() || !newPin || !confirmPin}
                        className="kd-cta"
                      >
                        {busy ? "正在重设…" : "重设访问密码并进入"}
                      </button>
                    </div>
                  )}
                  <Link href="/" className="kd-pin-link">
                    返回儿童端
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </ParentFrame>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-[#FFF9EF] text-[#31433D] flex items-center justify-center p-5 sm:p-6">
      <div className="kid-card kid-card-lg w-full max-w-md px-6 py-8 sm:px-9 sm:py-10 animate-pop">
        <div className="flex flex-col items-center text-center">
          <span className="w-20 h-20 rounded-full bg-[#FFE9DC] flex items-center justify-center text-[36px]">
            🔒
          </span>
          <h1 className="mt-4 text-[24px] sm:text-[26px] font-bold">
            {needsSetup ? "设置家长中心访问密码" : "请输入访问密码"}
          </h1>
          <p className="mt-2 text-[15px] font-semibold text-[#4F625B] leading-relaxed">
            {needsSetup
              ? "设置 6~32 位访问密码，之后进入家长中心都需要输入；可随时在家长中心内修改"
              : "家长设置仅限大人进入，输入访问密码后才能查看与操作"}
          </p>
        </div>

        {err && (
          <p className="mt-5 flex items-start gap-2 rounded-[16px] bg-[#FCEEEA] px-4 py-3 text-[14px] font-semibold text-[#A8453C]">
            <span aria-hidden>⚠️</span>
            <span>{err}</span>
          </p>
        )}

        {needsSetup ? (
          <div className="mt-6 space-y-4">
            <div>
              <label className="block text-[14px] font-semibold text-[#4F625B] mb-2">
                访问密码（6~32 位）
              </label>
              <input
                type="password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="不要用生日等易猜数字"
                autoComplete="new-password"
                autoFocus
                className="k-field w-full"
              />
            </div>
            <div>
              <label className="block text-[14px] font-semibold text-[#4F625B] mb-2">
                确认访问密码
              </label>
              <input
                type="password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && setup()}
                placeholder="再次输入"
                autoComplete="new-password"
                className="k-field w-full"
              />
            </div>
            <button
              onClick={setup}
              disabled={busy || !newPin || !confirmPin}
              className="k-btn k-btn-primary k-btn-lg k-btn-block"
            >
              {busy ? "正在保存…" : "设置密码并进入"}
            </button>
          </div>
        ) : (
          <div className="mt-6">
            <label className="block text-[14px] font-semibold text-[#4F625B] mb-2">
              访问密码
            </label>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && verify()}
              placeholder="请输入访问密码"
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
                : "解锁"}
            </button>
            <button
              onClick={() => setShowRecover((v) => !v)}
              className="mt-4 block w-full text-center text-[14px] font-semibold text-[#4F625B] hover:text-[#9E4F2E]"
            >
              {showRecover ? "取消重设" : "忘记密码？用后台授权密钥重设"}
            </button>

            {showRecover && (
              <div className="mt-4 space-y-3 border-t border-[#EEE8DC] pt-4 text-left">
                <div>
                  <label className="block text-[14px] font-semibold text-[#4F625B] mb-2">
                    后台授权密钥
                  </label>
                  <input
                    type="text"
                    value={adminKey}
                    onChange={(e) => setAdminKey(e.target.value)}
                    placeholder="粘贴 data/admin-key.txt 中的密钥"
                    autoComplete="off"
                    className="k-field w-full"
                  />
                </div>
                <input
                  type="password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="新访问密码（6~32 位）"
                  autoComplete="new-password"
                  className="k-field w-full"
                />
                <input
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="确认新访问密码"
                  autoComplete="new-password"
                  className="k-field w-full"
                />
                <button
                  onClick={recover}
                  disabled={busy || !adminKey.trim() || !newPin || !confirmPin}
                  className="k-btn k-btn-primary k-btn-block"
                >
                  {busy ? "正在重设…" : "重设访问密码并进入"}
                </button>
              </div>
            )}

            <Link
              href="/"
              className="mt-4 block text-center text-[14px] font-semibold text-[#5F7068] hover:text-[#9E4F2E]"
            >
              返回儿童端
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
