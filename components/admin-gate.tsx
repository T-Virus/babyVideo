"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useParentAuth } from "@/lib/parent-auth";

interface DeviceInfo {
  deviceId: string;
  label: string;
  pairedAt: number;
  lastSeen: number;
}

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
            粘贴后台授权密钥以管理内容与设备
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

export function DevicePanel({ onClose }: { onClose: () => void }) {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [label, setLabel] = useState("");
  const [created, setCreated] = useState<{ deviceId: string; token: string } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/devices", { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: { devices: DeviceInfo[] }; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "加载失败");
      setDevices(json.data?.devices ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pair = async () => {
    setError("");
    try {
      const res = await fetch("/api/devices/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: label.trim() || "平板设备" }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { deviceId: string; token: string };
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error || "签发失败");
      setCreated({ deviceId: json.data.deviceId, token: json.data.token });
      setLabel("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "签发失败");
    }
  };

  const unpair = async (id: string) => {
    setError("");
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(id)}`, { method: "DELETE" });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "解绑失败");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "解绑失败");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-800">📱 专属设备凭证</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">
            ×
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          未配对设备统一使用家庭默认额度。给平板签发独立凭证后，在原生端「设置 → 设备凭证」填入，
          该设备即可拥有独立每日限额，且无法自行重置。
        </p>
        {error && <p className="mt-3 text-sm font-bold text-rose-500">{error}</p>}
        <div className="mt-4 flex gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="设备名称，如 客厅平板"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-orange-400"
          />
          <button
            onClick={() => void pair()}
            className="rounded-xl bg-orange-400 px-4 py-2 text-sm font-bold text-white"
          >
            签发凭证
          </button>
        </div>
        {created && (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs">
            <p className="font-bold text-amber-800">请立即保存，关闭后不再显示完整凭证：</p>
            <p className="mt-1 text-slate-700 break-all font-mono">deviceId: {created.deviceId}</p>
            <p className="mt-1 text-slate-700 break-all font-mono">deviceToken: {created.token}</p>
          </div>
        )}
        <div className="mt-5 space-y-2">
          {devices.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-4">暂无已配对设备</p>
          )}
          {devices.map((d) => (
            <div
              key={d.deviceId}
              className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-700 truncate">{d.label}</p>
                <p className="text-[11px] text-slate-400 font-mono">{d.deviceId}</p>
              </div>
              <button
                onClick={() => void unpair(d.deviceId)}
                className="shrink-0 text-xs font-bold text-rose-500 hover:text-rose-700"
              >
                解绑
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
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
      setOk(action === "disable" ? "已关闭家长密码" : "家长密码已保存");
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-800">🔑 家长中心密码</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">
            ×
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          {configured
            ? "当前已开启家长密码，可用于解锁 Web / Android / Harmony 家长中心；忘记密码可直接在此重设。"
            : "设置 6~32 位密码后，小朋友需要输入密码才能进入家长中心修改生日与观看时长。"}
        </p>
        {error && <p className="mt-3 text-sm font-bold text-rose-500">⚠️ {error}</p>}
        {ok && <p className="mt-3 text-sm font-bold text-emerald-600">✓ {ok}</p>}
        <div className="mt-4 space-y-2">
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder={configured ? "重设新密码（6~32 位）" : "新密码（6~32 位）"}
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
              void post("setup", { pin });
            }}
            className="w-full rounded-xl bg-orange-400 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? "保存中…" : configured ? "重设家长密码" : "设置家长密码"}
          </button>
          {configured && (
            <button
              disabled={busy}
              onClick={() => void post("disable")}
              className="w-full rounded-xl py-2 text-xs font-bold text-slate-400 hover:text-rose-500"
            >
              关闭家长密码
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
