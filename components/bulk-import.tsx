"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIES,
  platformLabel,
  type Collection,
  type Orientation,
  type Pace,
  type Zone,
} from "@/lib/data";
import {
  assignBulkImportNumbers,
  inferCollectionTitle,
  isExpandablePageUrl,
  parseBulkImportText,
  type BulkImportJobSnapshot,
  type BulkImportResult,
  type ParsedImportItem,
} from "@/lib/bulk-import";
import { useContent } from "@/lib/content-context";
import { apiJson, apiRequest } from "@/lib/client-api";
import { Section, fieldCls, labelCls } from "@/components/admin-forms";
import { Modal } from "@/components/modal";
import { SelectMenu } from "@/components/select-menu";

const ZONES: Zone[] = ["启蒙", "探索", "进阶"];
const PACES: Pace[] = ["极慢", "慢", "正常"];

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

  const [raw, setRaw] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [items, setItems] = useState<ParsedImportItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [parseErr, setParseErr] = useState("");
  const [targetMode, setTargetMode] = useState<"new" | "existing">("new");
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [cat, setCat] = useState(CATEGORIES[0].id);
  const [zones, setZones] = useState<Zone[]>(["启蒙", "探索"]);
  const [minAge, setMinAge] = useState(12);
  const [maxAge, setMaxAge] = useState(72);
  const [pace, setPace] = useState<Pace>("慢");
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [resolveVideos, setResolveVideos] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [job, setJob] = useState<BulkImportJobSnapshot | null>(null);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<(BulkImportResult & { collection: Collection }) | null>(null);
  const aliveRef = useRef(true);
  const parseSeqRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const doParse = async (text = raw, base = baseUrl) => {
    const seq = ++parseSeqRef.current;
    const parsed = parseBulkImportText(text, base);
    setErr("");
    if (parsed.length === 0) {
      setExpanding(false);
      setItems([]);
      setSelected(new Set());
      setParseErr(
        "未识别到有效视频链接，请粘贴包含链接的 HTML 片段（<dd> / <a href>）或逐行链接；含 /vodplay/... 这类相对链接时请在开头附上播放器包装链接模板（如 analysis.php?v=<m3u8>&next=https://站点）或填写站点地址"
      );
      return;
    }
    setParseErr("");
    // 单条普通网页链接：可能是采集站合集播放页，自动抓取该页下全部分集并生成逐集包装链接
    if (parsed.length === 1 && isExpandablePageUrl(parsed[0].url)) {
      setExpanding(true);
      let expandedItems: ParsedImportItem[] | null = null;
      let expandedTitle = "";
      try {
        const data = await apiRequest<{
          expanded: boolean;
          collectionTitle: string;
          items: ParsedImportItem[];
        }>("/api/import/expand", apiJson("POST", { url: parsed[0].url }));
        if (seq === parseSeqRef.current && data.expanded && Array.isArray(data.items) && data.items.length > 0) {
          expandedItems = data.items;
          expandedTitle = data.collectionTitle || "";
        }
      } catch {
        // 不是合集页或站点不可访问：按普通链接继续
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
    } else {
      setExpanding(false);
    }
    setItems(parsed);
    setSelected(new Set(parsed.map((i) => i.url)));
    setNewTitle(inferCollectionTitle(parsed));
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
                minAge,
                maxAge,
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
          : "粘贴页面列表 HTML 或逐行视频/播放器链接，自动提取链接、标题、集数与封面，一键录入"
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
          <Section step="1" title="粘贴原始内容" hint="支持长文本包裹与 HTML 列表">
            <textarea
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                setParseErr("");
              }}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                setTimeout(() => {
                  void doParse(text || raw, baseUrl);
                }, 50);
              }}
              rows={5}
              placeholder={'可直接粘贴合集播放页链接（如 https://www.iysdq2.com/vodplay/179837-1-1.html），系统会自动采集该页下全部分集并生成逐集 analysis.php 包装链接；也支持 @long-text:"<div class..." <long_text_quote>... 这类原文、包装链接模板 + /vodplay/... 剧集列表、或逐行链接'}
              className={`${fieldCls} !mt-0 font-mono text-[11px] resize-y break-all`}
            />
            <div className="mt-2.5">
              <label className="text-[11px] font-bold text-slate-500">
                站点地址（可选，用于补全 /vodplay/... 这类相对链接；粘贴了包装链接模板时可自动识别，无需填写）
              </label>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                onBlur={(e) => {
                  if (raw.trim()) {
                    void doParse(raw, e.target.value);
                  }
                }}
                placeholder="https://www.iysdq2.com"
                className={`${fieldCls} !mt-1 font-mono text-[11px]`}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void doParse();
                }}
                disabled={!raw.trim() || expanding}
                className="h-9 px-4 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600 disabled:opacity-50 transition"
              >
                {expanding ? "⏳ 正在采集分集…" : "🔍 解析链接"}
              </button>
              <span className="text-[11px] text-slate-400 flex-1 min-w-[180px]">
                自动识别链接、标题、第几集、剧名与封面图；粘贴单条采集站合集/播放页链接时会自动抓取该页下全部分集并生成逐集包装链接；粘贴「包装链接模板 + 剧集列表 HTML」时会自动把相对链接拼进 next 参数。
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
                      <label>
                        <span className={labelCls}>最小月龄</span>
                        <input
                          type="number"
                          min={0}
                          value={minAge}
                          onChange={(e) => setMinAge(Number(e.target.value))}
                          className={fieldCls}
                        />
                      </label>
                      <label>
                        <span className={labelCls}>最大月龄</span>
                        <input
                          type="number"
                          min={0}
                          value={maxAge}
                          onChange={(e) => setMaxAge(Number(e.target.value))}
                          className={fieldCls}
                        />
                      </label>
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
                          {ZONES.map((z) => (
                            <button
                              key={z}
                              type="button"
                              onClick={() => toggleZone(z)}
                              className={`h-9 px-4 rounded-xl text-xs font-bold transition ${
                                zones.includes(z)
                                  ? "bg-orange-500 text-white"
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              {z}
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
