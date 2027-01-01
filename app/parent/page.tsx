"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import KidStage from "@/components/kid-proto/stage";
import { BACK_SVG, DEL_SVG, LOCK_SVG } from "@/components/kid-proto/ui";

interface AuthState {
  configured: boolean;
  authenticated: boolean;
  lockedSec: number;
}

const CHECK_SVG = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5 10 17.5 19.5 7.5" />
  </svg>
);

async function parentAuth(action: string, body: Record<string, unknown> = {}) {
  const res = await fetch("/api/parent-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  return { ok: res.ok && Boolean(json.ok), err: json.error || "操作失败" };
}

/**
 * 家长门禁（100% 还原 prototype/index.html 的 parent 屏）：
 * 纸面 PIN 卡 + 6 位圆点 + 3×4 数字键盘；输满 6 位自动校验；
 * 也可切换键盘输入任意长度密码 / 用后台授权密钥重设 / 未设置密码时去家长中心设置。
 */
function KidParentStage() {
  const router = useRouter();
  const [state, setState] = useState<AuthState | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState(false);
  const [lockedLeft, setLockedLeft] = useState(0);
  const [kbMode, setKbMode] = useState(false);
  const [mode, setMode] = useState<"pad" | "recover">("pad");
  const [adminKey, setAdminKey] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/parent-auth", { cache: "no-store" });
      let json = (await res.json()) as { ok?: boolean; data?: AuthState };
      // 家长入口每次进入都必须重新输入访问密码：清除上次遗留的家长门禁会话
      if (json.ok && json.data?.authenticated) {
        try {
          await fetch("/api/parent-auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "logout" }),
          });
        } catch {
          /* 清除失败也会在下方强制按未认证处理 */
        }
        json = { ok: true, data: { ...json.data, authenticated: false } };
      }
      if (json.ok && json.data) {
        setState(json.data);
        setLockedLeft(json.data.lockedSec || 0);
      }
    } catch {
      setState({ configured: true, authenticated: false, lockedSec: 0 });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (state && !state.configured) router.replace("/settings");
    if (state?.authenticated) setSuccess(true);
  }, [state, router]);

  useEffect(() => {
    if (lockedLeft <= 0) return;
    const id = setInterval(() => setLockedLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(id);
  }, [lockedLeft]);

  const verify = async (p: string) => {
    if (busy || !p) return;
    if (lockedLeft > 0) return;
    setBusy(true);
    setErr("");
    const res = await parentAuth("verify", { pin: p });
    setBusy(false);
    if (!res.ok) {
      setErr(res.err);
      setPin("");
      await reload();
      return;
    }
    setPin("");
    setSuccess(true);
  };

  const press = (k: string) => {
    if (busy || success || lockedLeft > 0 || mode !== "pad" || kbMode) return;
    if (k === "del") {
      setPin(pin.slice(0, -1));
      return;
    }
    if (k === "blank" || pin.length >= 6) return;
    const next = pin + k;
    setPin(next);
    if (next.length === 6) void verify(next);
  };

  const recover = async () => {
    if (busy) return;
    if (newPin.length < 6 || newPin.length > 32) {
      setErr("新访问密码需为 6~32 位字符");
      return;
    }
    if (newPin !== confirmPin) {
      setErr("两次输入的新密码不一致");
      return;
    }
    setBusy(true);
    setErr("");
    const res = await parentAuth("change", { adminKey: adminKey.trim(), newPin });
    setBusy(false);
    if (!res.ok) {
      setErr(res.err);
      return;
    }
    setAdminKey("");
    setNewPin("");
    setConfirmPin("");
    setMode("pad");
    setSuccess(true);
  };

  const dots = Array.from({ length: 6 }, (_, i) => (
    <span key={i} className={`pin-dot ${i < pin.length ? "on" : ""}`} />
  ));

  return (
    <KidStage>
      <section className="screen sub-screen parent-screen is-active">
        <div className="sub-sky" aria-hidden="true">
          <span className="sun-glow" style={{ right: -100, top: -190 }} />
          <span className="cloud" style={{ left: 120, top: 86, transform: "scale(.9)", opacity: 0.72 }} />
          <span className="cloud" style={{ left: 1240, top: 120, transform: "scale(.7)", opacity: 0.6 }} />
          <span className="cloud" style={{ left: 200, top: 760, transform: "scale(.8)", opacity: 0.5 }} />
        </div>
        <Link href="/" className="round-btn parent-back" aria-label="返回首页">
          {BACK_SVG}
        </Link>

        <div className="pin-card">
          {success ? (
            <div className="pin-success">
              <div className="pin-check">{CHECK_SVG}</div>
              <h2>家长验证通过</h2>
              <p>输入正确啦，可以进入家长中心查看与修改设置。</p>
              <Link href="/settings" className="cta-btn">
                进入家长中心
              </Link>
              <Link href="/" className="pin-link soft">
                返回宝宝首页
              </Link>
            </div>
          ) : mode === "recover" ? (
            <>
              <div className="pin-lock">{LOCK_SVG}</div>
              <h1>用后台授权密钥重设</h1>
              <p className="pin-desc">粘贴 data/admin-key.txt 中的后台授权密钥，设置新的访问密码</p>
              <div className="kp-pin-form">
                <input
                  type="text"
                  value={adminKey}
                  onChange={(e) => setAdminKey(e.target.value)}
                  placeholder="后台授权密钥"
                  autoComplete="off"
                  className="kp-pin-field"
                  aria-label="后台授权密钥"
                />
                <input
                  type="password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="新访问密码（6~32 位）"
                  autoComplete="new-password"
                  className="kp-pin-field"
                  aria-label="新访问密码"
                />
                <input
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="确认新访问密码"
                  autoComplete="new-password"
                  className="kp-pin-field"
                  aria-label="确认新访问密码"
                />
              </div>
              {err && (
                <div className="pin-demo-hint" role="alert" style={{ background: "#FFE4DC", color: "#B3472A" }}>
                  ⚠️ {err}
                </div>
              )}
              <button
                type="button"
                className="cta-btn block kp-pin-submit"
                disabled={busy}
                onClick={() => void recover()}
              >
                {busy ? "正在重设…" : "重设访问密码"}
              </button>
              <button
                type="button"
                className="pin-link"
                onClick={() => {
                  setMode("pad");
                  setErr("");
                }}
              >
                返回输入访问密码
              </button>
            </>
          ) : (
            <>
              <div className="pin-lock">{LOCK_SVG}</div>
              <h1>请输入访问密码</h1>
              <p className="pin-desc">家长设置仅限大人进入，输入访问密码后才能查看与操作</p>
              <div
                className="pin-demo-hint"
                role="status"
                style={err || lockedLeft > 0 ? { background: "#FFE4DC", color: "#B3472A" } : undefined}
              >
                {busy
                  ? "正在验证…"
                  : lockedLeft > 0
                    ? `请 ${lockedLeft} 秒后重试`
                    : err
                      ? err
                      : kbMode
                        ? "请输入访问密码"
                        : "请输入 6 位访问密码"}
              </div>
              <div className="pin-dots" aria-label={`已输入 ${pin.length} 位`}>
                {dots}
              </div>

              {kbMode ? (
                <div className="kp-pin-form kp-pin-form-kb">
                  <input
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void verify(pin);
                    }}
                    placeholder="请输入访问密码"
                    autoComplete="current-password"
                    autoFocus
                    className="kp-pin-field"
                    aria-label="访问密码"
                  />
                  <button
                    type="button"
                    className="cta-btn block"
                    disabled={busy || lockedLeft > 0 || !pin}
                    onClick={() => void verify(pin)}
                  >
                    {busy ? "正在验证…" : "解锁"}
                  </button>
                </div>
              ) : (
                <div className="pin-pad">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className="pin-key"
                      disabled={lockedLeft > 0}
                      onClick={() => press(d)}
                    >
                      {d}
                    </button>
                  ))}
                  <button type="button" className="pin-key blank" tabIndex={-1} aria-hidden="true" />
                  <button
                    type="button"
                    className="pin-key"
                    disabled={lockedLeft > 0}
                    onClick={() => press("0")}
                  >
                    0
                  </button>
                  <button
                    type="button"
                    className="pin-key soft"
                    aria-label="删除一位"
                    disabled={lockedLeft > 0}
                    onClick={() => press("del")}
                  >
                    {DEL_SVG}
                  </button>
                </div>
              )}

              <button
                type="button"
                className="pin-link"
                onClick={() => {
                  setKbMode((v) => !v);
                  setErr("");
                  setPin("");
                }}
              >
                {kbMode ? "用数字键盘输入" : "用键盘输入密码"}
              </button>
              <button
                type="button"
                className="pin-link"
                onClick={() => {
                  setMode("recover");
                  setErr("");
                }}
              >
                忘记密码？用后台授权密钥重设
              </button>
              <Link href="/" className="pin-link soft">
                返回儿童端
              </Link>
            </>
          )}
        </div>
      </section>
    </KidStage>
  );
}

/** 家长门禁入口：所有尺寸共用同一套原型界面，由舞台响应式适配 */
export default function ParentPage() {
  return <KidParentStage />;
}
