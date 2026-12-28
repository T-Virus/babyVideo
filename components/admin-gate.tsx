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
  const { authenticated, loading, login, logout, requireAuth } = useParentAuth();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showDevices, setShowDevices] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const err = await login(pin);
    if (err) setPin("");
    setBusy(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        正在检查家长身份…
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen bg-[#fdf7ef] flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-sm">
          <div className="text-4xl text-center">🔒</div>
          <h1 className="mt-3 text-2xl font-extrabold text-center text-slate-800">
            家长管理后台
          </h1>
          <p className="mt-2 text-sm text-center text-slate-500">
            请输入家长 PIN 以管理内容与设备
          </p>
          <form onSubmit={submit} className="mt-6">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="家长 PIN"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-lg tracking-widest font-bold outline-none focus:border-orange-400"
            />
            {error && <p className="mt-2 text-sm font-bold text-rose-500">{error}</p>}
            <button
              type="submit"
              disabled={busy || !pin.trim()}
              className="mt-4 w-full rounded-xl bg-orange-400 py-3 font-bold text-white disabled:opacity-50"
            >
              {busy ? "验证中…" : "进入后台"}
            </button>
          </form>
          <p className="mt-5 text-[11px] leading-relaxed text-slate-400">
            首次启动的 PIN 自动生成于服务端 data/admin-pin.txt；也可通过环境变量
            BABY_ADMIN_PIN 设置固定 PIN。
          </p>
        </div>
      </main>
    );
  }

  return (
    <>
      <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs">
        <span className="font-bold">🔒 家长模式已解锁</span>
        <div className="flex gap-2">
          <button
            onClick={() => setShowDevices(true)}
            className="rounded-lg bg-white/15 px-3 py-1.5 font-bold hover:bg-white/25"
          >
            设备管理
          </button>
          <button
            onClick={() => void logout()}
            className="rounded-lg bg-white/15 px-3 py-1.5 font-bold hover:bg-white/25"
          >
            退出
          </button>
        </div>
      </div>
      {children}
      {showDevices && (
        <DevicePanel
          onClose={() => setShowDevices(false)}
          requireAuth={requireAuth}
        />
      )}
    </>
  );
}

function DevicePanel({
  onClose,
  requireAuth,
}: {
  onClose: () => void;
  requireAuth: () => Promise<boolean>;
}) {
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
    if (!(await requireAuth())) return;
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
