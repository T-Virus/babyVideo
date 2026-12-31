"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIES,
  ZONE_ORDER,
  platformLabel,
  type Collection,
  type Orientation,
  type Pace,
  type Zone,
} from "@/lib/data";
import { ageRangeOfZones } from "@/lib/core";
import {
  assignBulkImportNumbers,
  expandablePageFromItems,
  extractUrlLines,
  inferCollectionTitle,
  isExpandablePageUrl,
  parseBulkImportText,
  type BulkImportJobSnapshot,
  type BulkImportMode,
  type BulkImportResult,
  type ParsedImportItem,
} from "@/lib/bulk-import";
import { useContent } from "@/lib/content-context";
import { apiJson, apiRequest } from "@/lib/client-api";
import { Section, fieldCls, labelCls } from "@/components/admin-forms";
import { Modal } from "@/components/modal";
import { SelectMenu } from "@/components/select-menu";

const ZONE_AGE_HINT: Record<Zone, string> = {
  启蒙: "0-2岁",
  探索: "3岁",
  进阶: "4岁",
  成长: "5岁+",
};
const PACES: Pace[] = ["极慢", "慢", "正常"];

const MODES: Array<{ id: BulkImportMode; emoji: string; label: string; desc: string }> = [
  {
    id: "collection",
    emoji: "📺",
    label: "合集页链接",
    desc: "粘贴采集站合集/播放页、B 站视频或央视网单集/专辑链接，自动检索并展开全部分集",
  },
  {
    id: "html",
    emoji: "🧩",
    label: "剧集列表 HTML",
    desc: "粘贴剧集列表源码（CCTV / 采集站列表 / 长文本包裹），可另填包装链接模板与站点地址",
  },
  {
    id: "lines",
    emoji: "📝",
    label: "逐行链接",
    desc: "每行一条播放页 / analysis.php 包装链接 / 视频直链，可在链接前写标题",
  },
];

const MODE_HINTS: Record<BulkImportMode, string> = {
  collection:
    "解析时会实际访问来源站：采集站先抓剧集列表再逐集读取真实视频源；B 站视频链接按分P列表展开为逐集 ?p=N 链接；央视网单集/专辑链接自动检索所属合集的全部高清分集，播放时由服务端择优腾讯云稳定线路。",
  html: "从 HTML 中提取剧集列表（只取当前线路，忽略导航/推荐链接）；可另填包装链接模板与站点地址，解析后逐集回源生成每集真实的分析页链接。",
  lines:
    "从每行中提取链接与标题；播放页链接或共用 v 参数的包装链接会逐集回源解析，生成每集自己的真实视频源链接。",
};

type BulkImportStart = {
  jobId: string;
  status: "queued";
  total: number;
  skipped: number;
  collection: Collection;
};
type BulkImportPayload = (BulkImportResult & { collection: Collection }) | BulkImportStart;

function resultOfJob(snap: BulkImportJobSnapshot): (BulkImportResult & { collection: Collection }) | null {
  if (!snap.collection) return null;
  return {
    collection: snap.collection,
    created: snap.created,
    skipped: snap.skipped,
    failed: snap.failed,
    details: snap.details,
  };
}

export function BulkImportModal({
  collections,
  onClose,
  onImported,
}: {
  collections: Collection[];
  onClose: () => void;
  onImported: () => void;
}) {
  const { episodes } = useContent();
  const existingUrls = useMemo(
    () => new Set(episodes.map((e) => e.videoUrl).filter(Boolean) as string[]),
    [episodes]
  );

  const [mode, setMode] = useState<BulkImportMode>("collection");
  const [collectionRaw, setCollectionRaw] = useState("");
  const [htmlRaw, setHtmlRaw] = useState("");
  const [linesRaw, setLinesRaw] = useState("");
  const [template, setTemplate] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [items, setItems] = useState<ParsedImportItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [parseErr, setParseErr] = useState("");
  const [targetMode, setTargetMode] = useState<"new" | "existing">("new");
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [cat, setCat] = useState(CATEGORIES[0].id);
  const [zones, setZones] = useState<Zone[]>(["启蒙", "探索"]);
  const [pace, setPace] = useState<Pace>("慢");
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [resolveVideos, setResolveVideos] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const [job, setJob] = useState<BulkImportJobSnapshot | null>(null);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<(BulkImportResult & { collection: Collection }) | null>(null);
  const aliveRef = useRef(true);
  const parseSeqRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activeText =
    mode === "collection" ? collectionRaw : mode === "html" ? htmlRaw : linesRaw;
  const setActiveText = (value: string) => {
    if (mode === "collection") setCollectionRaw(value);
    else if (mode === "html") setHtmlRaw(value);
    else setLinesRaw(value);
  };

  const switchMode = (next: BulkImportMode) => {
    if (next === mode) return;
    // 切换方式时中止进行中的解析，清空上一方式的预览结果（各方式已输入的内容保留）
    parseSeqRef.current += 1;
    setMode(next);
    setItems([]);
    setSelected(new Set());
    setParseErr("");
    setExpanding(false);
    setResolving(false);
    setErr("");
  };

  const doParse = async (override?: {
    mode?: BulkImportMode;
    text?: string;
    base?: string;
    template?: string;
  }) => {
    // 粘贴等场景下 state 尚未更新，允许直接传入当前内容
    const m = override?.mode ?? mode;
    const text = (
      override?.text ?? (m === "collection" ? collectionRaw : m === "html" ? htmlRaw : linesRaw)
    ).trim();
    const base = (override?.base ?? baseUrl).trim();
    const tpl = (override?.template ?? template).trim();
    const seq = ++parseSeqRef.current;
    setErr("");

    if (!text) {
      setItems([]);
      setSelected(new Set());
      setParseErr(
        m === "collection"
          ? "请粘贴至少一条合集/播放页、B 站视频或央视网链接（如 https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml）"
          : m === "html"
          ? "请粘贴剧集列表 HTML 源码"
          : "请逐行粘贴视频链接或播放器包装链接"
      );
      return;
    }

    if (m === "collection") {
      const urls = extractUrlLines(text);
      if (urls.length === 0) {
        setItems([]);
        setSelected(new Set());
        setParseErr("未识别到合集页链接，请粘贴以 http(s):// 开头的合集/播放页链接");
        return;
      }
      setParseErr("");
      setExpanding(true);
      let expandedItems: ParsedImportItem[] | null = null;
      let expandedTitle = "";
      let expandErr = "";
      try {
        const data = await apiRequest<{
          expanded: boolean;
          collectionTitle: string;
          items: ParsedImportItem[];
        }>("/api/import/expand", apiJson("POST", { urls }));
        if (seq === parseSeqRef.current && data.expanded && Array.isArray(data.items) && data.items.length > 0) {
          expandedItems = data.items;
          expandedTitle = data.collectionTitle || "";
        }
      } catch (e) {
        expandErr =
          e instanceof Error && e.message
            ? e.message
            : "采集分集失败，请检查链接是否可访问或稍后重试";
      } finally {
        if (seq === parseSeqRef.current) setExpanding(false);
      }
      if (seq !== parseSeqRef.current) return;
      if (!expandedItems) {
        setItems([]);
        setSelected(new Set());
        setParseErr(
          expandErr ||
            "未能从该页面识别出合集分集列表，请确认链接是带剧集列表的合集/播放页，或改用「剧集列表 HTML / 逐行链接」方式"
        );
        return;
      }
      setItems(expandedItems);
      setSelected(new Set(expandedItems.map((i) => i.url)));
      setNewTitle(expandedTitle || inferCollectionTitle(expandedItems));
      return;
    }

    const parsed =
      m === "lines"
        ? parseBulkImportText(text, base, { linesOnly: true })
        : parseBulkImportText(text, base, { template: tpl });
    if (parsed.length === 0) {
      setItems([]);
      setSelected(new Set());
      setParseErr(
        m === "html"
          ? "未识别到有效视频链接：请粘贴包含链接的 HTML 片段（<dd> / <a href> / 长文本包裹）；相对链接请填写站点地址或包装链接模板"
          : "未识别到有效链接：请每行输入一条链接（播放页 / analysis.php 包装链接 / m3u8、mp4 直链）；相对链接请填写站点地址"
      );
      return;
    }
    // 粘贴的是单条合集/播放页链接（HTML 或逐行方式下）：与合集页链接方式一致，直接展开全部分集
    const expandablePage = expandablePageFromItems(parsed);
    if (expandablePage) {
      setParseErr("");
      setExpanding(true);
      let expandedItems: ParsedImportItem[] | null = null;
      let expandedTitle = "";
      try {
        const data = await apiRequest<{
          expanded: boolean;
          collectionTitle: string;
          items: ParsedImportItem[];
        }>("/api/import/expand", apiJson("POST", { urls: [expandablePage] }));
        if (
          seq === parseSeqRef.current &&
          data.expanded &&
          Array.isArray(data.items) &&
          data.items.length > 0
        ) {
          expandedItems = data.items;
          expandedTitle = data.collectionTitle || "";
        }
      } catch {
        // 展开失败（非采集站页面等）时按普通单条链接继续预览
      } finally {
        if (seq === parseSeqRef.current) setExpanding(false);
      }
      if (seq !== parseSeqRef.current) return;
      if (expandedItems) {
        setItems(expandedItems);
        setSelected(new Set(expandedItems.map((i) => i.url)));
        setNewTitle(expandedTitle || inferCollectionTitle(expandedItems));
        return;
      }
    }
    setParseErr("");
    setItems(parsed);
    setSelected(new Set(parsed.map((i) => i.url)));
    setNewTitle(inferCollectionTitle(parsed));

    // 列表里是播放页地址（或已按共用模板拼过 next）：逐集回源解析，预览直接展示每集真实包装链接
    if (parsed.some((i) => i.pageUrl || isExpandablePageUrl(i.url))) {
      setResolving(true);
      try {
        const data = await apiRequest<{ expanded?: boolean; items?: ParsedImportItem[] }>(
          "/api/import/expand",
          apiJson("POST", {
            items: parsed.map((i) => ({
              url: i.url,
              title: i.title,
              fullTitle: i.fullTitle,
              series: i.series,
              no: i.no,
              coverUrl: i.coverUrl,
              platform: i.platform,
              ...(i.durationSec ? { durationSec: i.durationSec } : {}),
              ...(i.wrapTemplate && i.pageUrl
                ? { wrapTemplate: i.wrapTemplate, pageUrl: i.pageUrl }
                : {}),
            })),
            template: tpl,
          })
        );
        if (
          seq === parseSeqRef.current &&
          data.expanded &&
          Array.isArray(data.items) &&
          data.items.length > 0
        ) {
          setItems(data.items);
          setSelected(new Set(data.items.map((i) => i.url)));
          setNewTitle(inferCollectionTitle(data.items));
        }
      } catch {
        // 逐集回源失败时保留列表解析结果，导入时仍会按页面逐个解析
      } finally {
        if (seq === parseSeqRef.current) setResolving(false);
      }
    }
  };

  const chosen = items.filter((i) => selected.has(i.url));
  const dupCount = chosen.filter((i) => existingUrls.has(i.url)).length;
  const readyCount = skipDuplicates ? chosen.length - dupCount : chosen.length;
  // 目标合集已有最大集数：导入已有合集时自增序号从其之后接续
  const targetMaxNo =
    targetMode === "existing"
      ? episodes
          .filter((e) => e.collectionId === collectionId)
          .reduce((max, e) => Math.max(max, e.no), 0)
      : 0;
  const numberedChosen = assignBulkImportNumbers(chosen, targetMaxNo);
  const autoNoOf = new Map(numberedChosen.map((i) => [i.url, i.no]));

  const patchItem = (url: string, patch: Partial<ParsedImportItem>) => {
    setItems((prev) => prev.map((i) => (i.url === url ? { ...i, ...patch } : i)));
  };

  const toggleItem = (url: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  // 复制已选链接（每行一条）：本机采集分集后，可把链接贴到外网/另一台服务器的「逐行链接」方式导入
  const copySelectedLinks = async () => {
    const lines = (selected.size > 0 ? items.filter((i) => selected.has(i.url)) : items).map(
      (i) => i.url
    );
    if (lines.length === 0) return;
    const text = lines.join("\n");
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      setParseErr("复制失败：请手动在页面中选中链接文本复制");
      return;
    }
    setCopied(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const toggleZone = (z: Zone) => {
    setZones((prev) =>
      prev.includes(z) ? prev.filter((x) => x !== z) : [...prev, z]
    );
  };

  // 后台任务轮询：百条外链解析耗时较长，任务在服务端继续推进，前端按进度刷新
  const pollJob = async (jobId: string) => {
    let failures = 0;
    for (;;) {
      await new Promise((r) => setTimeout(r, 600));
      if (!aliveRef.current) return;
      try {
        const snap = await apiRequest<BulkImportJobSnapshot>(
          `/api/import/bulk?jobId=${encodeURIComponent(jobId)}`
        );
        failures = 0;
        if (!aliveRef.current) return;
        setJob(snap);
        if (snap.status === "done") {
          const done = resultOfJob(snap);
          if (!done) {
            setErr("导入完成但读取合集信息失败，请刷新后台列表确认");
            return;
          }
          setResult(done);
          onImported();
          return;
        }
        if (snap.status === "error") {
          setErr(snap.error || "导入失败，请重试");
          return;
        }
      } catch (e) {
        failures += 1;
        if (!aliveRef.current) return;
        if (failures >= 5) {
          setErr(
            e instanceof Error
              ? `查询导入进度失败：${e.message}`
              : "查询导入进度失败，请刷新后台列表确认导入结果"
          );
          return;
        }
      }
    }
  };

  const submit = async () => {
    if (importing) return;
    if (chosen.length === 0) {
      setErr("请先解析并勾选至少一条链接");
      return;
    }
    if (targetMode === "existing" && !collectionId) {
      setErr("请选择目标合集");
      return;
    }
    if (targetMode === "new" && !newTitle.trim()) {
      setErr("请填写新合集标题");
      return;
    }
    if (targetMode === "new" && zones.length === 0) {
      setErr("请至少选择一个适用分区");
      return;
    }
    setErr("");
    setJob(null);
    setImporting(true);
    try {
      // 需要在线解析或条目较多时走后台任务 + 轮询，避免单次请求超时（504）
      const useJob = resolveVideos || chosen.length > 8;
      const body = {
        ...(targetMode === "existing"
          ? { collectionId }
          : {
              newCollection: {
                title: newTitle.trim(),
                cat: [cat],
                zones,
                ...ageRangeOfZones(zones),
                pace,
                orientation,
              },
            }),
        items: numberedChosen.map((i) => ({
          url: i.url,
          title: i.title,
          fullTitle: i.fullTitle,
          series: i.series,
          no: i.no,
          coverUrl: i.coverUrl,
          platform: i.platform,
          ...(i.durationSec ? { durationSec: i.durationSec } : {}),
          ...(i.wrapTemplate && i.pageUrl
            ? { wrapTemplate: i.wrapTemplate, pageUrl: i.pageUrl }
            : {}),
        })),
        resolveVideos,
        skipDuplicates,
        async: useJob,
      };
      const data = await apiRequest<BulkImportPayload>(
        "/api/import/bulk",
        apiJson("POST", body)
      );
      if ("jobId" in data) {
        setJob({
          id: data.jobId,
          status: data.status,
          total: data.total,
          processed: 0,
          created: 0,
          skipped: data.skipped,
          failed: 0,
          details: [],
          collection: data.collection,
        });
        await pollJob(data.jobId);
      } else {
        setResult(data);
        onImported();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "导入失败，请重试");
    } finally {
      setImporting(false);
    }
  };

  const jobPct =
    job === null
      ? 0
      : job.total > 0
      ? Math.min(100, Math.round((job.processed / job.total) * 100))
      : job.status === "done"
      ? 100
      : 0;

  return (
    <Modal
      title={result ? "批量导入完成" : "批量导入链接"}
      subtitle={
        result
          ? `已写入合集「${result.collection.title}」`
          : "选择导入方式并填写对应内容，自动提取链接、标题、集数与封面，预览后一键录入"
      }
      size="xl"
      onClose={onClose}
      footer={{
        label: result ? "完成" : importing ? "正在录入…" : `一键录入 ${readyCount} 集`,
        err,
        onSubmit: () => (result ? onClose() : void submit()),
        busy: importing,
      }}
    >
      {result ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4 text-center">
              <div className="text-2xl font-extrabold text-emerald-600">{result.created}</div>
              <div className="text-xs font-bold text-emerald-600/80 mt-1">成功录入</div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-4 text-center">
              <div className="text-2xl font-extrabold text-amber-600">{result.skipped}</div>
              <div className="text-xs font-bold text-amber-600/80 mt-1">跳过重复</div>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-100 p-4 text-center">
              <div className="text-2xl font-extrabold text-rose-600">{result.failed}</div>
              <div className="text-xs font-bold text-rose-600/80 mt-1">失败</div>
            </div>
          </div>
          {result.details.some((d) => d.status !== "created") && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 text-xs font-bold text-slate-600">
                未录入明细
              </div>
              <div className="max-h-56 overflow-auto divide-y divide-slate-100">
                {result.details
                  .filter((d) => d.status !== "created")
                  .map((d) => (
                    <div key={d.url} className="px-3 py-2 text-xs">
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold mr-2 ${
                          d.status === "skipped"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {d.status === "skipped" ? "重复" : "失败"}
                      </span>
                      <span className="font-bold text-slate-700">{d.title}</span>
                      <span className="text-slate-400 ml-2">{d.reason}</span>
                      <div className="text-[11px] text-slate-400 break-all mt-0.5">{d.url}</div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {importing && job && (
            <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/80 p-3.5">
              <div className="flex items-center justify-between gap-3 text-xs font-extrabold text-blue-700">
                <span>
                  {job.status === "queued"
                    ? "排队等待处理，请稍候…"
                    : "正在后台解析视频源并录入分集…"}
                </span>
                <span className="tabular-nums">
                  {job.processed} / {job.total}
                </span>
              </div>
              <div className="mt-2 h-2.5 rounded-full bg-blue-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all"
                  style={{ width: `${jobPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-blue-600/90">
                <span>已录入 {job.created} 集</span>
                <span>跳过重复 {job.skipped} 条</span>
                <span>失败 {job.failed} 条</span>
              </div>
              <div className="mt-1.5 text-[11px] text-blue-600/70">
                每条外链需要逐个解析视频源，数量越多耗时越长；可关闭窗口让任务在后台继续执行，稍后刷新后台列表即可看到已录入的分集。
              </div>
            </div>
          )}
          <Section step="1" title="导入方式与内容" hint="选择方式后填写对应参数">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3.5">
              {MODES.map((opt) => {
                const active = mode === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition ${
                      active
                        ? "border-blue-400 bg-blue-50/70 ring-1 ring-blue-200"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="bulk-import-mode"
                      value={opt.id}
                      checked={active}
                      onChange={() => switchMode(opt.id)}
                      className="mt-0.5 accent-blue-500"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-slate-700">
                        {opt.emoji} {opt.label}
                      </span>
                      <span className="block text-[11px] text-slate-400 leading-snug mt-0.5">
                        {opt.desc}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            {mode === "collection" && (
              <div>
                <label className="text-[11px] font-bold text-slate-500">
                  合集/播放页链接（每行一条，最多 10 条）
                </label>
                <textarea
                  value={collectionRaw}
                  onChange={(e) => {
                    setCollectionRaw(e.target.value);
                    setParseErr("");
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    setTimeout(() => {
                      void doParse({ text: text || collectionRaw });
                    }, 50);
                  }}
                  rows={5}
                  placeholder={
                    "https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml\nhttps://www.bilibili.com/video/BV1gJkHYZEbp/\nhttps://www.iysdq2.com/vodplay/179837-1-1.html\n每行粘贴一条央视网/B 站视频或采集站合集链接，系统会自动检索并展开全部分集"
                  }
                  className={`${fieldCls} !mt-1 font-mono text-[11px] resize-y break-all`}
                />
              </div>
            )}

            {mode === "html" && (
              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">
                    剧集列表 HTML / 长文本
                  </label>
                  <textarea
                    value={htmlRaw}
                    onChange={(e) => {
                      setHtmlRaw(e.target.value);
                      setParseErr("");
                    }}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      setTimeout(() => {
                        void doParse({ text: text || htmlRaw });
                      }, 50);
                    }}
                    rows={5}
                    placeholder={
                      '可直接粘贴 @long-text:"..." <long_text_quote>...</long_text_quote> 包裹的列表 HTML，也支持 <ul class="anthology-list-play"> 剧集列表、CCTV <dd> 卡片列表等'
                    }
                    className={`${fieldCls} !mt-1 font-mono text-[11px] resize-y break-all`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">
                    播放器包装链接模板（可选，会把列表里的相对链接逐条拼进 next 参数）
                  </label>
                  <input
                    value={template}
                    onChange={(e) => {
                      setTemplate(e.target.value);
                      setParseErr("");
                    }}
                    onBlur={(e) => {
                      if (htmlRaw.trim()) {
                        void doParse({ template: e.target.value });
                      }
                    }}
                    placeholder="https://p.dqplayer.top:8899/player/analysis.php?v=<m3u8>&next=https://www.iysdq2.com"
                    className={`${fieldCls} !mt-1 font-mono text-[11px]`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">
                    站点地址（可选，用于补全 /vodplay/... 这类相对链接；填了包装模板时可自动识别，无需填写）
                  </label>
                  <input
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    onBlur={(e) => {
                      if (htmlRaw.trim()) {
                        void doParse({ base: e.target.value });
                      }
                    }}
                    placeholder="https://www.iysdq2.com"
                    className={`${fieldCls} !mt-1 font-mono text-[11px]`}
                  />
                </div>
              </div>
            )}

            {mode === "lines" && (
              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">
                    链接列表（每行一条，可在链接前写标题）
                  </label>
                  <textarea
                    value={linesRaw}
                    onChange={(e) => {
                      setLinesRaw(e.target.value);
                      setParseErr("");
                    }}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      setTimeout(() => {
                        void doParse({ text: text || linesRaw });
                      }, 50);
                    }}
                    rows={5}
                    placeholder={
                      "第01集 https://p.dqplayer.top:8899/player/analysis.php?v=...&next=...\nhttps://www.iysdq2.com/vodplay/179837-1-2.html\nhttps://cdn.example.com/video/index.m3u8"
                    }
                    className={`${fieldCls} !mt-1 font-mono text-[11px] resize-y break-all`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">
                    站点地址（可选，用于补全 /vodplay/... 这类相对链接）
                  </label>
                  <input
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    onBlur={(e) => {
                      if (linesRaw.trim()) {
                        void doParse({ base: e.target.value });
                      }
                    }}
                    placeholder="https://www.iysdq2.com"
                    className={`${fieldCls} !mt-1 font-mono text-[11px]`}
                  />
                </div>
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void doParse();
                }}
                disabled={!activeText.trim() || expanding || resolving}
                className="h-9 px-4 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600 disabled:opacity-50 transition"
              >
                {expanding
                  ? "⏳ 正在采集分集…"
                  : resolving
                  ? "⏳ 正在逐集解析真实源…"
                  : mode === "collection"
                  ? "🔍 采集分集"
                  : "🔍 解析链接"}
              </button>
              <span className="text-[11px] text-slate-400 flex-1 min-w-[180px]">
                {MODE_HINTS[mode]}
              </span>
              {parseErr && <span className="text-xs font-bold text-red-500">{parseErr}</span>}
            </div>
          </Section>

          {items.length > 0 && (
            <>
              <Section
                step="2"
                title="解析预览"
                hint={`共 ${items.length} 条 · 已选 ${chosen.length} 条${dupCount ? ` · 重复 ${dupCount} 条` : ""}`}
              >
                <div className="flex flex-wrap items-center gap-3 mb-2.5 text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() =>
                      setSelected(
                        selected.size === items.length
                          ? new Set()
                          : new Set(items.map((i) => i.url))
                      )
                    }
                    className="font-bold text-blue-600 hover:underline"
                  >
                    {selected.size === items.length ? "取消全选" : "全选"}
                  </button>
                  <span>勾选需要导入的条目，集数与标题可直接修改；集数留空则按列表顺序自动编号</span>
                  <button
                    type="button"
                    onClick={() => {
                      void copySelectedLinks();
                    }}
                    className="ml-auto font-bold text-slate-600 hover:text-blue-600 px-2.5 h-7 rounded-lg border border-slate-200 bg-white hover:border-blue-300 transition"
                  >
                    {copied ? "✅ 已复制链接" : `📋 复制已选链接（${chosen.length || items.length} 条）`}
                  </button>
                </div>
                <div className="rounded-xl border border-slate-200 overflow-hidden max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs min-w-[640px]">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-400 z-10">
                      <tr>
                        <th className="px-2 py-2 w-9" />
                        <th className="px-2 py-2 w-16">封面</th>
                        <th className="px-2 py-2 w-16">集数</th>
                        <th className="px-2 py-2">标题</th>
                        <th className="px-2 py-2 w-32">来源 / 链接</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item, idx) => (
                        <tr
                          key={item.url}
                          className={selected.has(item.url) ? "bg-white" : "bg-slate-50/60 opacity-60"}
                        >
                          <td className="px-2 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={selected.has(item.url)}
                              onChange={() => toggleItem(item.url)}
                            />
                          </td>
                          <td className="px-2 py-2">
                            {item.coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.coverUrl}
                                alt=""
                                className="w-12 h-9 object-cover rounded border border-slate-100"
                              />
                            ) : (
                              <div className="w-12 h-9 rounded bg-slate-100 flex items-center justify-center text-slate-300 text-[10px]">
                                无图
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={1}
                              value={item.no ?? ""}
                              placeholder={String(autoNoOf.get(item.url) ?? idx + 1 + targetMaxNo)}
                              title="留空则按列表顺序自动编号"
                              onChange={(e) =>
                                patchItem(item.url, {
                                  no: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              className="w-14 rounded-lg border border-slate-200 px-1.5 py-1 text-center outline-none focus:border-blue-400 placeholder:text-blue-500 placeholder:font-bold"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              value={item.title}
                              onChange={(e) => patchItem(item.url, { title: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 px-2 py-1 outline-none focus:border-blue-400"
                            />
                            {item.fullTitle !== item.title && (
                              <div className="text-[10px] text-slate-400 truncate mt-0.5" title={item.fullTitle}>
                                {item.fullTitle}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 font-bold text-[10px]">
                                {platformLabel(item.platform)}
                              </span>
                              {existingUrls.has(item.url) && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-bold text-[10px]">
                                  已存在
                                </span>
                              )}
                            </div>
                            <div
                              className="text-[10px] text-slate-400 truncate mt-0.5"
                              title={item.url}
                            >
                              {item.url}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>

              <Section step="3" title="导入目标与选项">
                <div className="flex flex-wrap gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setTargetMode("new")}
                    className={`h-9 px-4 rounded-xl text-xs font-bold transition ${
                      targetMode === "new"
                        ? "bg-orange-500 text-white"
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    ✨ 新建合集
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode("existing")}
                    disabled={collections.length === 0}
                    className={`h-9 px-4 rounded-xl text-xs font-bold transition disabled:opacity-50 ${
                      targetMode === "existing"
                        ? "bg-orange-500 text-white"
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    📂 导入到已有合集
                  </button>
                </div>

                {targetMode === "existing" ? (
                  <div>
                    <span className={labelCls}>目标合集</span>
                    <SelectMenu
                      value={collectionId}
                      onChange={setCollectionId}
                      options={collections.map((c) => ({
                        value: c.id,
                        label: c.title,
                        emoji: c.emoji,
                        hint: `${episodes.filter((e) => e.collectionId === c.id).length} 集`,
                      }))}
                      placeholder="选择目标合集"
                      minWidth={280}
                      className={`${fieldCls} flex items-center justify-between`}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="sm:col-span-2">
                        <span className={labelCls}>新合集标题 *</span>
                        <input
                          value={newTitle}
                          onChange={(e) => setNewTitle(e.target.value)}
                          placeholder="自动从《剧名》提取，可手动修改"
                          className={fieldCls}
                        />
                      </label>
                      <div>
                        <span className={labelCls}>分类</span>
                        <SelectMenu
                          value={cat}
                          onChange={setCat}
                          options={CATEGORIES.map((c) => ({
                            value: c.id,
                            label: c.name,
                            emoji: c.emoji,
                            dot: c.color,
                          }))}
                          className={`${fieldCls} flex items-center justify-between`}
                        />
                      </div>
                      <div>
                        <span className={labelCls}>默认播放方向</span>
                        <SelectMenu
                          value={orientation}
                          onChange={(v) => setOrientation(v as Orientation)}
                          options={[
                            { value: "landscape", label: "横屏 16:9" },
                            { value: "portrait", label: "竖屏 9:16" },
                          ]}
                          className={`${fieldCls} flex items-center justify-between`}
                        />
                      </div>
                      <div>
                        <span className={labelCls}>最小月龄（自动）</span>
                        <div className={`${fieldCls} bg-slate-50 text-slate-600`}>
                          {ageRangeOfZones(zones).minAge} 个月
                        </div>
                      </div>
                      <div>
                        <span className={labelCls}>最大月龄（自动）</span>
                        <div className={`${fieldCls} bg-slate-50 text-slate-600`}>
                          {ageRangeOfZones(zones).maxAge === 0
                            ? "不限"
                            : `${ageRangeOfZones(zones).maxAge} 个月`}
                        </div>
                      </div>
                      <div>
                        <span className={labelCls}>节奏</span>
                        <SelectMenu
                          value={pace}
                          onChange={(v) => setPace(v as Pace)}
                          options={PACES.map((p) => ({ value: p, label: p }))}
                          className={`${fieldCls} flex items-center justify-between`}
                        />
                      </div>
                      <div>
                        <span className={labelCls}>适用分区</span>
                        <div className="mt-2 flex gap-2">
                          {ZONE_ORDER.map((z) => (
                            <button
                              key={z}
                              type="button"
                              onClick={() => toggleZone(z)}
                              className={`h-11 px-4 rounded-xl text-xs font-bold transition flex flex-col items-center justify-center leading-tight ${
                                zones.includes(z)
                                  ? "bg-orange-500 text-white"
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              <span>{z}</span>
                              <span className="text-[10px] font-medium opacity-85 whitespace-nowrap">{ZONE_AGE_HINT[z]}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600">
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={resolveVideos}
                      onChange={(e) => setResolveVideos(e.target.checked)}
                    />
                    在线解析视频源与时长（推荐，失败时自动用页面链接兜底）
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    跳过已存在的相同链接
                  </label>
                </div>
              </Section>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
