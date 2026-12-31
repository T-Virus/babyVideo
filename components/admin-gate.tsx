"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useParentAuth } from "@/lib/parent-auth";
import { Modal } from "@/components/modal";

export function AdminGate({ children }: { children: ReactNode }) {
  const { authenticated, loading, login } = useParentAuth();
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const err = await login(key);
    if (err) setKey("");
    setBusy(false);
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center text-slate-400">
        正在检查后台授权…
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-[100dvh] bg-[#fdf7ef] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm">
          <div className="text-4xl text-center">🔑</div>
          <h1 className="mt-3 text-2xl font-extrabold text-center text-slate-800">
            管理后台
          </h1>
          <p className="mt-2 text-sm text-center text-slate-500">
            粘贴后台授权密钥以管理视频内容
          </p>
          <form onSubmit={submit} className="mt-6">
            <textarea
              rows={3}
              autoFocus
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="粘贴超长授权密钥"
              spellCheck={false}
              autoComplete="off"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-mono break-all outline-none focus:border-orange-400"
            />
            {error && <p className="mt-2 text-sm font-bold text-rose-500">{error}</p>}
            <button
              type="submit"
              disabled={busy || !key.trim()}
              className="mt-4 w-full rounded-xl bg-orange-400 py-3 font-bold text-white disabled:opacity-50"
            >
              {busy ? "验证中…" : "进入后台"}
            </button>
          </form>
          <p className="mt-5 text-[11px] leading-relaxed text-slate-400">
            首次启动已自动生成 512-bit 随机授权密钥，位于服务端{" "}
            <code className="font-mono">data/admin-key.txt</code>（权限 0600）；也可通过环境变量{" "}
            <code className="font-mono">BABY_ADMIN_KEY</code> 指定。验证通过后浏览器保存 7 天会话，无需重复输入。
          </p>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}

export function ParentPinPanel({ onClose }: { onClose: () => void }) {
  const [configured, setConfigured] = useState(false);
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/parent-auth", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { configured?: boolean } };
      setConfigured(Boolean(json.data?.configured));
    } catch {
      /* 忽略 */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (action: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    setError("");
    setOk("");
    try {
      const res = await fetch("/api/parent-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "操作失败");
      setOk(action === "disable" ? "已关闭访问密码" : "访问密码已保存");
      setPin("");
      setConfirm("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      size="md"
      zIndex={50}
      backdrop="bg-black/40"
      panelClassName="rounded-2xl"
      title="🔑 家长中心密码"
      ariaLabel="家长中心密码"
      onClose={onClose}
      footer={
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-slate-500 text-sm font-bold hover:bg-slate-50 transition"
          >
            取消
          </button>
        </div>
      }
    >
        <p className="text-xs text-slate-500 leading-relaxed">
          {configured
            ? "当前已开启家长中心访问密码，三端进入家长中心均需输入；忘记密码可凭后台授权在此直接重设。"
            : "设置 6~32 位访问密码后，小朋友需输入密码才能进入宝宝端家长中心；也可在家长中心内自行设置/修改。"}
        </p>
        {error && <p className="mt-3 text-sm font-bold text-rose-500">⚠️ {error}</p>}
        {ok && <p className="mt-3 text-sm font-bold text-emerald-600">✓ {ok}</p>}
        <div className="mt-4 space-y-2">
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder={configured ? "重设新访问密码（6~32 位）" : "新访问密码（6~32 位）"}
            autoComplete="new-password"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-orange-400"
          />
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="确认新密码"
            autoComplete="new-password"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-orange-400"
          />
          <button
            disabled={busy || !pin || !confirm}
            onClick={() => {
              if (pin !== confirm) {
                setError("两次输入的密码不一致");
                return;
              }
              void post(configured ? "change" : "setup", configured ? { newPin: pin } : { pin });
            }}
            className="w-full rounded-xl bg-orange-400 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? "保存中…" : configured ? "重设访问密码" : "设置访问密码"}
          </button>
          {configured && (
            <button
              disabled={busy}
              onClick={() => void post("disable")}
              className="w-full rounded-xl py-2 text-xs font-bold text-slate-400 hover:text-rose-500"
            >
              关闭访问密码
            </button>
          )}
        </div>
    </Modal>
  );
}
