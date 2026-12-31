"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import { apiRequest } from "@/lib/client-api";
import {
  APP_PLATFORMS,
  appPlatformMeta,
  formatBytes,
  formatTime,
  type AppPlatform,
  type AppPlatformMeta,
  type AppRelease,
} from "@/lib/app-release";

function fallbackCopy(text: string): boolean {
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

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 非安全上下文回退到 execCommand */
  }
  return fallbackCopy(text);
}

function absoluteDownload(release: AppRelease, origin: string): string {
  if (/^https?:\/\//i.test(release.downloadUrl)) return release.downloadUrl;
  return `${origin}${release.downloadUrl}`;
}

function statusOf(release: AppRelease, latestId: string | null) {
  if (!release.published) {
    return { label: "已下线", cls: "bg-slate-100 text-slate-500" };
  }
  if (release.id === latestId) {
    return { label: "当前最新", cls: "bg-emerald-50 text-emerald-600" };
  }
  return { label: "已发布", cls: "bg-blue-50 text-blue-600" };
}

export function AppReleasePanel() {
  const [releases, setReleases] = useState<AppRelease[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [origin, setOrigin] = useState("");
  const [uploadFor, setUploadFor] = useState<AppPlatform | null>(null);
  const [editing, setEditing] = useState<AppRelease | null>(null);
  const [deleting, setDeleting] = useState<AppRelease | null>(null);
  const [busyId, setBusyId] = useState("");
  const [platformFilter, setPlatformFilter] = useState<"all" | AppPlatform>("all");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await apiRequest<AppRelease[]>("/api/admin/app-releases");
      setReleases(list);
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "加载安装包列表失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = (msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 2400);
  };

  const latestByPlatform = useMemo(() => {
    const map: Record<AppPlatform, AppRelease | null> = { android: null, harmony: null };
    for (const p of APP_PLATFORMS) {
      map[p.id] =
        releases.find((r) => r.platform === p.id && r.published) || null;
    }
    return map;
  }, [releases]);

  const shownReleases = useMemo(
    () => releases.filter((r) => platformFilter === "all" || r.platform === platformFilter),
    [releases, platformFilter]
  );

  const doCopy = async (text: string, msg = "已复制下载链接") => {
    const ok = await copyText(text);
    flash(ok ? msg : "复制失败，请手动选择链接复制");
  };

  const patchRelease = async (
    release: AppRelease,
    patch: {
      published?: boolean;
      forceUpdate?: boolean;
      versionName?: string;
      versionCode?: number;
    }
  ) => {
    setBusyId(release.id);
    setErr("");
    try {
      await apiRequest(`/api/admin/app-releases/${release.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await load(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "更新失败");
    } finally {
      setBusyId("");
    }
  };

  const confirmDelete = async () => {
    const target = deleting;
    if (!target) return;
    setBusyId(target.id);
    setErr("");
    try {
      await apiRequest(`/api/admin/app-releases/${target.id}`, { method: "DELETE" });
      setDeleting(null);
      await load(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "删除失败");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3 sm:py-4">
      <div className="max-w-6xl mx-auto space-y-4 pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-800">📱 应用下载与在线更新</h2>
            <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
              上传安卓 APK / 鸿蒙 HAP 后自动生成可通过链接下载的地址；已发布的最新版本会通过更新接口推送给已安装的 APP。
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <a
              href="/download"
              target="_blank"
              rel="noreferrer"
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 inline-flex items-center"
            >
              打开公开下载页 ↗
            </a>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              🔄 刷新
            </button>
          </div>
        </div>

        {err && (
          <div className="rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold px-3 py-2 flex items-center gap-2">
            <span>⚠️ {err}</span>
            <button type="button" onClick={() => void load()} className="ml-auto underline">
              重试
            </button>
          </div>
        )}
        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-3 py-2">
            ✓ {notice}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {APP_PLATFORMS.map((meta) => (
            <PlatformCard
              key={meta.id}
              meta={meta}
              latest={latestByPlatform[meta.id]}
              origin={origin}
              onUpload={() => setUploadFor(meta.id)}
              onCopy={doCopy}
            />
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-700">发布记录</h3>
            <div className="ml-auto flex items-center gap-1 bg-slate-100 rounded-xl p-1">
              {([
                { id: "all", label: "全部" },
                { id: "android", label: "安卓端" },
                { id: "harmony", label: "鸿蒙端" },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPlatformFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    platformFilter === f.id
                      ? "bg-white text-orange-500 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading && releases.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">正在加载发布记录…</div>
          ) : shownReleases.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-4xl mb-2">📦</div>
              <p className="text-sm font-extrabold text-slate-600">还没有发布记录</p>
              <p className="text-xs text-slate-400 mt-1">
                点击上方对应端的「上传新版本」，上传安装包或填写外链地址即可生成下载链接。
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[900px]">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-400 text-[11px]">
                    <th className="text-left font-bold px-4 py-2.5">平台</th>
                    <th className="text-left font-bold px-3 py-2.5">版本</th>
                    <th className="text-left font-bold px-3 py-2.5">状态</th>
                    <th className="text-left font-bold px-3 py-2.5">更新策略</th>
                    <th className="text-left font-bold px-3 py-2.5">大小</th>
                    <th className="text-left font-bold px-3 py-2.5">下载</th>
                    <th className="text-left font-bold px-3 py-2.5">发布于</th>
                    <th className="text-right font-bold px-4 py-2.5">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shownReleases.map((r) => {
                    const meta = appPlatformMeta(r.platform);
                    const latestId = latestByPlatform[r.platform]?.id ?? null;
                    const st = statusOf(r, latestId);
                    const busy = busyId === r.id;
                    const url = r.published
                      ? absoluteDownload(r, origin)
                      : `${origin}/api/app/download/${r.platform}?releaseId=${r.id}`;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/60 align-top">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-600">
                            <span className="text-base">{meta.emoji}</span>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="font-extrabold text-slate-700">v{r.versionName}</div>
                          <div className="text-[10px] text-slate-400">versionCode {r.versionCode}</div>
                          <div className="text-[10px] text-slate-400 max-w-[180px] truncate" title={r.fileName}>
                            {r.storage === "url" ? "外链 · " : ""}
                            {r.fileName}
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded-lg font-bold ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {r.forceUpdate ? (
                            <span className="inline-block px-2 py-0.5 rounded-lg bg-rose-50 text-rose-500 font-bold">
                              强制更新
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 font-bold">
                              可选更新
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-500">
                          {formatBytes(r.size)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-500">
                          {r.downloadCount} 次
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-400">
                          {formatTime(r.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void doCopy(url, "已复制该版本下载链接")}
                              className="h-7 px-2 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold hover:bg-slate-200"
                              title={url}
                            >
                              复制链接
                            </button>
                            <a
                              href={url}
                              className="h-7 px-2 rounded-lg bg-blue-50 text-blue-600 text-[11px] font-bold hover:bg-blue-100 inline-flex items-center"
                            >
                              下载
                            </a>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void patchRelease(r, { published: !r.published })
                              }
                              className={`h-7 px-2 rounded-lg text-[11px] font-bold disabled:opacity-50 ${
                                r.published
                                  ? "bg-amber-50 text-amber-600 hover:bg-amber-100"
                                  : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                              }`}
                            >
                              {r.published ? "下线" : "发布"}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void patchRelease(r, { forceUpdate: !r.forceUpdate })
                              }
                              className="h-7 px-2 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold hover:bg-slate-200 disabled:opacity-50"
                            >
                              {r.forceUpdate ? "改为可选" : "设为强制"}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setEditing(r)}
                              className="h-7 px-2 rounded-lg bg-violet-50 text-violet-600 text-[11px] font-bold hover:bg-violet-100 disabled:opacity-50"
                              title="修正版本号（需与安装包内 versionCode 一致）"
                            >
                              修正版本
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDeleting(r)}
                              className="h-7 px-2 rounded-lg bg-red-50 text-red-500 text-[11px] font-bold hover:bg-red-100 disabled:opacity-50"
                            >
                              删除
                            </button>
                          </div>
                          {r.notes && (
                            <p className="mt-1.5 text-[11px] text-slate-400 text-right whitespace-pre-wrap max-w-[360px] ml-auto line-clamp-2">
                              {r.notes}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {uploadFor && (
        <UploadReleaseModal
          platform={uploadFor}
          releases={releases}
          onClose={() => setUploadFor(null)}
          onDone={() => {
            flash("新版本已发布，下载链接与在线更新接口已同步生效");
            void load(true);
          }}
        />
      )}

      {editing && (
        <EditVersionModal
          release={editing}
          releases={releases}
          onClose={() => setEditing(null)}
          onDone={() => {
            flash("版本号已修正，在线更新接口已同步生效");
            void load(true);
          }}
        />
      )}

      {deleting && (
        <Modal
          size="sm"
          zIndex={70}
          backdrop="bg-slate-900/55 backdrop-blur-[2px]"
          panelClassName="rounded-2xl"
          contentClassName="p-6 pb-4 text-center"
          title="删除发布记录"
          ariaLabel="删除发布记录"
          onClose={() => {
            if (!busyId) setDeleting(null);
          }}
          footer={
            <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                disabled={Boolean(busyId)}
                className="flex-1 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={Boolean(busyId)}
                className="flex-1 h-10 rounded-xl bg-red-500 text-white text-sm font-bold hover:bg-red-600 disabled:opacity-60"
              >
                {busyId ? "删除中…" : "确认删除"}
              </button>
            </div>
          }
        >
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center text-2xl">
            🗑️
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            确定删除 {appPlatformMeta(deleting.platform).label} v{deleting.versionName}
            （versionCode {deleting.versionCode}）吗？
          </p>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            {deleting.storage === "local"
              ? "对应的安装包文件会一并删除，客户端将无法再通过该版本链接下载，删除后不可恢复。"
              : "仅删除发布记录，不会影响外链指向的文件，删除后不可恢复。"}
          </p>
        </Modal>
      )}
    </div>
  );
}

function PlatformCard({
  meta,
  latest,
  origin,
  onUpload,
  onCopy,
}: {
  meta: AppPlatformMeta;
  latest: AppRelease | null;
  origin: string;
  onUpload: () => void;
  onCopy: (text: string, msg?: string) => void | Promise<void>;
}) {
  const latestLink = `${origin}/api/app/download/${meta.id}`;
  const versionExample = meta.id === "android" ? 1 : 1000000;
  const updateApi = `${origin}/api/app/version?platform=${meta.id}&versionCode=${versionExample}`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/70 p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl bg-slate-100 flex items-center justify-center text-2xl shrink-0">
          {meta.emoji}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-extrabold text-slate-800">{meta.label}下载</h3>
            <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">
              {meta.short}
            </span>
            {latest && (
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                最新 v{latest.versionName}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{meta.hint}</p>
        </div>
      </div>

      {latest ? (
        <>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-[11px] text-slate-500 space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-extrabold text-slate-700 text-xs">
                v{latest.versionName}
              </span>
              <span>versionCode {latest.versionCode}</span>
              <span>{formatBytes(latest.size)}</span>
              <span>下载 {latest.downloadCount} 次</span>
              {latest.forceUpdate && (
                <span className="text-rose-500 font-bold">强制更新</span>
              )}
            </div>
            <div>发布于 {formatTime(latest.publishedAt || latest.createdAt)}</div>
            {latest.notes ? (
              <p className="text-slate-500 whitespace-pre-wrap leading-relaxed pt-1">
                {latest.notes}
              </p>
            ) : (
              <p className="text-slate-300 pt-1">暂无更新说明</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={meta.id ? `/api/app/download/${meta.id}` : latest.downloadUrl}
              className="h-9 px-3.5 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 inline-flex items-center shadow-sm"
            >
              ⬇️ 下载最新版
            </a>
            <button
              type="button"
              onClick={() => void onCopy(latestLink, `已复制${meta.label}最新版下载链接`)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              📋 复制下载链接
            </button>
            <button
              type="button"
              onClick={onUpload}
              className="h-9 px-3 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 shadow-sm ml-auto"
            >
              ＋ 上传新版本
            </button>
          </div>

          <div className="text-[10px] text-slate-400 space-y-1 border-t border-slate-100 pt-2">
            <div className="flex items-center gap-2">
              <span className="shrink-0 font-bold text-slate-500">下载链接</span>
              <code className="truncate font-mono text-slate-500 flex-1" title={latestLink}>
                {latestLink}
              </code>
            </div>
            <div className="flex items-center gap-2">
              <span className="shrink-0 font-bold text-slate-500">更新检测</span>
              <code className="truncate font-mono text-slate-500 flex-1" title={updateApi}>
                {updateApi}
              </code>
              <button
                type="button"
                onClick={() => void onCopy(updateApi, "已复制更新检测接口")}
                className="shrink-0 text-blue-500 font-bold hover:underline"
              >
                复制
              </button>
              <a
                href={updateApi}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-blue-500 font-bold hover:underline"
              >
                测试
              </a>
            </div>
            {latest.storeUrl && (
              <div className="flex items-center gap-2">
                <span className="shrink-0 font-bold text-slate-500">应用市场</span>
                <span className="truncate font-mono" title={latest.storeUrl}>
                  {latest.storeUrl}
                </span>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-4 text-center">
            <div className="text-2xl mb-1">📦</div>
            <p className="text-xs font-bold text-slate-500">暂未发布{meta.label}安装包</p>
            <p className="text-[11px] text-slate-400 mt-1">
              上传 {meta.extensions.join(" / ")} 后，这里会显示版本信息与下载链接
            </p>
          </div>
          <button
            type="button"
            onClick={onUpload}
            className="h-9 px-3 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 shadow-sm self-start"
          >
            ＋ 上传{meta.label}安装包
          </button>
        </>
      )}
    </div>
  );
}

function UploadReleaseModal({
  platform,
  releases,
  onClose,
  onDone,
}: {
  platform: AppPlatform;
  releases: AppRelease[];
  onClose: () => void;
  onDone: () => void;
}) {
  const meta = appPlatformMeta(platform);
  const maxCode = useMemo(
    () =>
      releases
        .filter((r) => r.platform === platform)
        .reduce((m, r) => Math.max(m, r.versionCode), 0),
    [releases, platform]
  );
  const [source, setSource] = useState<"upload" | "url">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState("");
  const [versionName, setVersionName] = useState("");
  const [versionCode, setVersionCode] = useState(
    String(maxCode > 0 ? maxCode + 1 : platform === "harmony" ? 1000000 : 1)
  );
  const [notes, setNotes] = useState("");
  const [storeUrl, setStoreUrl] = useState("");
  const [forceUpdate, setForceUpdate] = useState(false);
  const [published, setPublished] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [pkgVersion, setPkgVersion] = useState<{
    versionCode: number | null;
    versionName: string | null;
  } | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inspectSeq = useRef(0);

  const close = () => {
    if (busy) return;
    onClose();
  };

  const pickFile = (f: File | null) => {
    const seq = ++inspectSeq.current;
    setPkgVersion(null);
    if (!f) {
      setFile(null);
      setInspecting(false);
      return;
    }
    const ext = `.${f.name.split(".").pop()?.toLowerCase() || ""}`;
    if (!meta.extensions.includes(ext)) {
      setError(`${meta.label}仅支持 ${meta.extensions.join(" / ")} 安装包`);
      setFile(null);
      setInspecting(false);
      return;
    }
    if (f.size > 500 * 1024 * 1024) {
      setError("安装包不能超过 500MB");
      setFile(null);
      setInspecting(false);
      return;
    }
    setError("");
    setFile(f);
    if (!versionName.trim()) {
      const m = /(\d+(?:\.\d+){0,3})/.exec(f.name);
      if (m) setVersionName(m[1]);
    }
    // 自动读取安装包内真实版本并回填，避免手填 versionCode 与包不一致导致更新失效
    if (platform === "android") {
      setInspecting(true);
      const fd = new FormData();
      fd.append("platform", platform);
      fd.append("file", f);
      apiRequest<{ versionCode: number | null; versionName: string | null; detected: boolean }>(
        "/api/admin/app-releases/inspect",
        { method: "POST", body: fd }
      )
        .then((res) => {
          if (inspectSeq.current !== seq) return;
          setPkgVersion({ versionCode: res.versionCode, versionName: res.versionName });
          if (res.versionCode !== null) setVersionCode(String(res.versionCode));
          if (res.versionName) setVersionName(res.versionName);
        })
        .catch(() => {
          /* 读取失败时由服务端上传接口兜底校验 */
        })
        .finally(() => {
          if (inspectSeq.current === seq) setInspecting(false);
        });
    }
  };

  const submit = () => {
    if (busy) return;
    setError("");
    const name = versionName.trim();
    if (!name || !/^[0-9A-Za-z][0-9A-Za-z._+-]{0,31}$/.test(name)) {
      setError("请填写版本名称（1~32 位字母、数字或 . _ + -，如 1.0.0）");
      return;
    }
    const pkgCode = source === "upload" ? pkgVersion?.versionCode ?? null : null;
    const code = pkgCode ?? Number(versionCode);
    if (!Number.isInteger(code) || code <= 0 || code > 2_000_000_000) {
      setError("版本号（versionCode）必须为 1~2000000000 的整数，且需大于旧版本");
      return;
    }
    if (releases.some((r) => r.platform === platform && r.versionCode === code)) {
      setError(`已存在 versionCode 为 ${code} 的${meta.label}发布记录，请修改版本号`);
      return;
    }
    if (source === "upload" && !file) {
      setError("请选择要上传的安装包文件");
      return;
    }
    if (source === "url") {
      const u = externalUrl.trim();
      if (!/^https?:\/\//i.test(u)) {
        setError("请填写 http(s) 开头的安装包外链地址");
        return;
      }
    }
    if (storeUrl.trim() && !/^https?:\/\//i.test(storeUrl.trim())) {
      setError("应用市场链接需以 http(s) 开头，或留空");
      return;
    }

    const fd = new FormData();
    fd.append("platform", platform);
    fd.append("versionName", name);
    fd.append("versionCode", String(code));
    fd.append("notes", notes.trim());
    fd.append("forceUpdate", forceUpdate ? "true" : "false");
    fd.append("published", published ? "true" : "false");
    if (storeUrl.trim()) fd.append("storeUrl", storeUrl.trim());
    if (source === "upload") {
      fd.append("source", "upload");
      fd.append("file", file as File);
    } else {
      fd.append("source", "url");
      fd.append("url", externalUrl.trim());
    }

    setBusy(true);
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/app-releases");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        setProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      setBusy(false);
      let json: { ok?: boolean; error?: string } = {};
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300 && json.ok) {
        onDone();
        onClose();
        return;
      }
      setError(json.error || `上传失败（HTTP ${xhr.status}）`);
    };
    xhr.onerror = () => {
      setBusy(false);
      setError("网络异常，上传失败，请检查网络或文件大小后重试");
    };
    xhr.send(fd);
  };

  return (
    <Modal
      size="lg"
      zIndex={60}
      backdrop="bg-slate-900/55 backdrop-blur-[2px]"
      panelClassName="rounded-2xl"
      title={`${meta.emoji} 上传${meta.label}新版本`}
      subtitle="发布后立即生成下载链接，已安装旧版本的 APP 会在下次启动时收到更新提醒"
      onClose={close}
      showClose={!busy}
      footer={{
        label: source === "upload" && busy && progress > 0 ? `上传中 ${progress}%` : "发布新版本",
        err: error ? `⚠️ ${error}` : undefined,
        busy,
        cancelLabel: "取消",
        submitClassName:
          "h-10 px-6 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition disabled:opacity-60 disabled:cursor-not-allowed",
        onSubmit: submit,
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2">
          <span className="text-xs font-bold text-slate-500 px-1">安装包来源</span>
          {(
            [
              { id: "upload", label: "上传安装包文件" },
              { id: "url", label: "使用外链下载地址" },
            ] as const
          ).map((s) => (
            <label
              key={s.id}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                source === s.id
                  ? "bg-white text-orange-500 shadow-sm border border-orange-200"
                  : "text-slate-500 hover:text-slate-700 border border-transparent"
              }`}
            >
              <input
                type="radio"
                name="release-source"
                className="accent-orange-500"
                checked={source === s.id}
                disabled={busy}
                onChange={() => {
                  setSource(s.id);
                  setError("");
                }}
              />
              {s.label}
            </label>
          ))}
        </div>

        {source === "upload" ? (
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              安装包文件（{meta.extensions.join(" / ")}，不超过 500MB）
            </label>
            <input
              ref={fileRef}
              type="file"
              accept={meta.accept}
              disabled={busy}
              onChange={(e) => pickFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-500 file:mr-3 file:h-9 file:px-3 file:rounded-xl file:border-0 file:bg-orange-50 file:text-orange-600 file:text-xs file:font-bold hover:file:bg-orange-100"
            />
            {file && (
              <p className="mt-1.5 text-[11px] text-slate-500">
                已选择：<span className="font-bold text-slate-700">{file.name}</span>（
                {formatBytes(file.size)}）
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setFile(null);
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                  className="ml-2 text-red-500 font-bold hover:underline"
                >
                  移除
                </button>
              </p>
            )}
            {busy && (
              <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-orange-500 transition-all"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              安装包外链地址（http/https）
            </label>
            <input
              value={externalUrl}
              disabled={busy}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder={`https://example.com/babyvideo-${meta.id}.${meta.id === "android" ? "apk" : "hap"}`}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-orange-400"
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              外链方式不会保存文件到服务器，下载与更新请求会 302 跳转到该地址。
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              版本名称 versionName
            </label>
            <input
              value={versionName}
              disabled={busy}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="如 1.0.0"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-orange-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              版本号 versionCode（整数，越大越新）
            </label>
            <input
              value={versionCode}
              disabled={busy}
              inputMode="numeric"
              onChange={(e) => setVersionCode(e.target.value.replace(/[^\d]/g, ""))}
              placeholder={platform === "harmony" ? "如 1000001" : "如 24"}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-orange-400"
            />
            {source === "upload" && platform === "android" ? (
              <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                {inspecting
                  ? "正在读取安装包内真实版本号…"
                  : pkgVersion?.versionCode !== null && pkgVersion?.versionCode !== undefined
                  ? `已读取安装包版本：versionCode ${pkgVersion.versionCode} · v${pkgVersion.versionName || versionName}`
                  : "上传 APK 会自动读取并校正包内 versionCode，必须与安装包一致，否则客户端无法收到更新"}
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-amber-600 leading-relaxed">
                外链发布无法自动校验，请填写与安装包内一致的 versionCode
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1.5">
            更新说明（显示在 APP 更新弹窗中）
          </label>
          <textarea
            value={notes}
            disabled={busy}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="例如：修复播放卡顿问题，优化首页加载速度"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed outline-none focus:border-orange-400 resize-y"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1.5">
            应用市场链接（可选{platform === "harmony" ? "，鸿蒙端填写后优先跳转应用市场更新" : ""}）
          </label>
          <input
            value={storeUrl}
            disabled={busy}
            onChange={(e) => setStoreUrl(e.target.value)}
            placeholder={
              platform === "harmony"
                ? "如 https://appgallery.huawei.com/app/detail?id=com.babyvideo.harmony"
                : "留空即可，安卓端直接下载 APK 更新"
            }
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-orange-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 border border-slate-100 p-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={forceUpdate}
              disabled={busy}
              onChange={(e) => setForceUpdate(e.target.checked)}
              className="w-4 h-4 accent-rose-500"
            />
            强制更新（旧版本必须升级后才能继续使用）
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={published}
              disabled={busy}
              onChange={(e) => setPublished(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
            立即发布（取消勾选则仅保存记录，暂不对客户端生效）
          </label>
        </div>
      </div>
    </Modal>
  );
}

/** 修正已发布记录的 versionCode / versionName，避免删除重传 */
function EditVersionModal({
  release,
  releases,
  onClose,
  onDone,
}: {
  release: AppRelease;
  releases: AppRelease[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [versionName, setVersionName] = useState(release.versionName);
  const [versionCode, setVersionCode] = useState(String(release.versionCode));
  const [inspecting, setInspecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const inspectApk = async (f: File | null) => {
    if (!f) return;
    setInspecting(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("platform", release.platform);
      fd.append("file", f);
      const res = await apiRequest<{
        versionCode: number | null;
        versionName: string | null;
        detected: boolean;
      }>("/api/admin/app-releases/inspect", { method: "POST", body: fd });
      if (res.detected) {
        if (res.versionCode !== null) setVersionCode(String(res.versionCode));
        if (res.versionName) setVersionName(res.versionName);
      } else {
        setError("未能从该安装包读取版本号，请确认选择的是对应平台的 APK");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取安装包版本失败");
    } finally {
      setInspecting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async () => {
    if (busy) return;
    const name = versionName.trim();
    if (!name || !/^[0-9A-Za-z][0-9A-Za-z._+-]{0,31}$/.test(name)) {
      setError("版本名称需为 1~32 位字母、数字或 . _ + -");
      return;
    }
    const code = Number(versionCode.trim());
    if (!Number.isInteger(code) || code <= 0 || code > 2_000_000_000) {
      setError("versionCode 必须为 1~2000000000 的整数");
      return;
    }
    if (
      releases.some(
        (r) => r.platform === release.platform && r.id !== release.id && r.versionCode === code
      )
    ) {
      setError(`该平台已存在 versionCode 为 ${code} 的发布记录`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/admin/app-releases/${release.id}`, {
        method: "PATCH",
        body: JSON.stringify({ versionName: name, versionCode: code }),
      });
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "修正失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      size="sm"
      zIndex={65}
      backdrop="bg-slate-900/55 backdrop-blur-[2px]"
      panelClassName="rounded-2xl"
      title="修正发布版本号"
      subtitle={`${appPlatformMeta(release.platform).label} · ${release.fileName}`}
      onClose={() => {
        if (!busy) onClose();
      }}
      showClose={!busy}
      footer={{
        label: busy ? "保存中…" : "保存修正",
        err: error ? `⚠️ ${error}` : undefined,
        busy,
        cancelLabel: "取消",
        submitClassName:
          "h-10 px-6 rounded-xl bg-violet-500 text-white text-sm font-bold hover:bg-violet-600 transition disabled:opacity-60",
        onSubmit: () => void submit(),
      }}
    >
      <div className="space-y-3">
        <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-[11px] text-amber-800 leading-relaxed">
          versionCode 必须与安装包内的真实值一致，否则客户端更新检查会判定「已是最新版本」。
          当前记录为 versionCode {release.versionCode}，v{release.versionName}。
        </div>
        {release.platform === "android" && (
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".apk"
              className="hidden"
              onChange={(e) => void inspectApk(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              disabled={busy || inspecting}
              onClick={() => fileRef.current?.click()}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
            >
              {inspecting ? "正在读取安装包版本…" : "选择对应 APK 自动读取真实版本"}
            </button>
          </div>
        )}
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1.5">版本名称 versionName</label>
          <input
            value={versionName}
            disabled={busy}
            onChange={(e) => setVersionName(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-violet-400"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1.5">版本号 versionCode</label>
          <input
            value={versionCode}
            disabled={busy}
            inputMode="numeric"
            onChange={(e) => setVersionCode(e.target.value.replace(/[^\d]/g, ""))}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono outline-none focus:border-violet-400"
          />
        </div>
      </div>
    </Modal>
  );
}
