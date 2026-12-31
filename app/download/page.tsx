"use client";

import { useEffect, useState } from "react";
import {
  APP_PLATFORMS,
  formatBytes,
  formatTime,
  type AppPlatform,
  type AppRelease,
} from "@/lib/app-release";

type LatestMap = Record<AppPlatform, AppRelease | null>;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 回退 */
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export default function DownloadPage() {
  const [latest, setLatest] = useState<LatestMap>({ android: null, harmony: null });
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/app/releases", { cache: "no-store" })
      .then((res) => res.json())
      .then((json: { ok?: boolean; data?: LatestMap; error?: string }) => {
        if (!alive) return;
        if (json.ok && json.data) {
          setLatest({
            android: json.data.android || null,
            harmony: json.data.harmony || null,
          });
          setErr("");
        } else {
          setErr(json.error || "加载版本信息失败");
        }
      })
      .catch(() => {
        if (alive) setErr("网络异常，加载版本信息失败");
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const onCopy = async (platform: AppPlatform) => {
    const url = `${window.location.origin}/api/app/download/${platform}`;
    const ok = await copyText(url);
    setNotice(ok ? "下载链接已复制，可发送给家长或平板下载" : "复制失败，请手动复制浏览器地址");
    setTimeout(() => setNotice(""), 2600);
  };

  return (
    <main className="min-h-[100dvh] bg-[#FFFCF6] text-slate-700">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <header className="flex flex-col items-center text-center gap-2">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center text-3xl shadow-sm">
            🎬
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 mt-1">
            宝宝动画 · 客户端下载
          </h1>
          <p className="text-sm text-slate-500 max-w-xl leading-relaxed">
            选择你的设备下载安装 APP。已安装旧版本的设备会在启动时自动检测新版本，并可在应用内在线更新。
          </p>
        </header>

        {err && (
          <div className="mt-6 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-sm font-bold px-4 py-3 text-center">
            ⚠️ {err}
          </div>
        )}
        {notice && (
          <div className="mt-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-bold px-4 py-3 text-center">
            ✓ {notice}
          </div>
        )}

        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          {APP_PLATFORMS.map((meta) => {
            const item = latest[meta.id];
            return (
              <section
                key={meta.id}
                className="rounded-3xl bg-white border border-slate-200/70 shadow-sm p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-3xl shrink-0">
                    {meta.emoji}
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-800">{meta.label}</h2>
                    <p className="text-xs text-slate-400">{meta.short}</p>
                  </div>
                  {item && (
                    <span className="ml-auto text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">
                      最新 v{item.versionName}
                    </span>
                  )}
                </div>

                {!loaded ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-100 p-6 text-center text-xs text-slate-400">
                    正在获取最新版本信息…
                  </div>
                ) : item ? (
                  <>
                    <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 text-xs text-slate-500 space-y-1.5">
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        <span className="font-extrabold text-slate-700 text-sm">
                          v{item.versionName}
                        </span>
                        <span>versionCode {item.versionCode}</span>
                        <span>{formatBytes(item.size)}</span>
                        {item.forceUpdate && (
                          <span className="text-rose-500 font-bold">重要更新</span>
                        )}
                      </div>
                      <div className="text-slate-400">
                        发布于 {formatTime(item.publishedAt || item.createdAt)} · 已下载{" "}
                        {item.downloadCount} 次
                      </div>
                      {item.notes ? (
                        <p className="whitespace-pre-wrap leading-relaxed text-slate-500 pt-1">
                          {item.notes}
                        </p>
                      ) : (
                        <p className="text-slate-300 pt-1">暂无更新说明</p>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 mt-auto">
                      <a
                        href={`/api/app/download/${meta.id}`}
                        className="h-12 rounded-2xl bg-emerald-500 text-white text-sm font-extrabold hover:bg-emerald-600 transition inline-flex items-center justify-center gap-2 shadow-sm"
                      >
                        ⬇️ 下载{meta.label}最新版
                      </a>
                      <button
                        type="button"
                        onClick={() => void onCopy(meta.id)}
                        className="h-10 rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
                      >
                        📋 复制下载链接
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
                    <div className="text-3xl mb-1">📦</div>
                    <p className="text-sm font-bold text-slate-500">暂未发布{meta.label}安装包</p>
                    <p className="text-xs text-slate-400 mt-1">
                      管理员上传安装包后，这里会自动出现下载按钮
                    </p>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <section className="mt-6 rounded-3xl bg-white/80 border border-slate-200/70 p-5 sm:p-6 text-xs text-slate-500 leading-relaxed space-y-2">
          <h3 className="text-sm font-extrabold text-slate-700">安装与更新说明</h3>
          <p>
            <b className="text-slate-600">安卓端：</b>
            下载 APK 后按系统提示安装（首次安装需在系统设置中允许浏览器或文件管理安装未知来源应用）；已安装旧版本时，打开 APP 会自动检查更新，下载完成后按提示覆盖安装即可保留原有数据。
          </p>
          <p>
            <b className="text-slate-600">鸿蒙端：</b>
            下载 HAP 后请按系统提示通过系统安装器完成安装；若管理员配置了应用市场链接，APP 内会优先跳转应用市场更新。受鸿蒙系统安全策略限制，普通应用无法静默安装安装包，需要用户在系统界面确认。
          </p>
          <p className="text-slate-400">
            下载遇到问题？可复制下载链接发送到设备浏览器打开，或联系管理员确认已发布对应平台的安装包。
          </p>
        </section>
      </div>
    </main>
  );
}
