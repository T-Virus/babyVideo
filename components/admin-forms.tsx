"use client";

import { useEffect, useRef, useState } from "react";
import {
  CATEGORIES,
  ZONE_ORDER,
  fmtDuration,
  videoKindLabel,
  type Collection,
  type Episode,
  type Orientation,
  type Pace,
  type VideoKind,
  type Zone,
} from "@/lib/data";
import { ageRangeOfZones } from "@/lib/core";
import { useContent } from "@/lib/content-context";
import { Cover } from "@/components/Cover";
import { SelectMenu } from "@/components/select-menu";
import { Modal } from "@/components/modal";
import { probeVideoMeta, ratioLabel } from "@/lib/media-aspect";

const ZONE_AGE_HINT: Record<Zone, string> = {
  启蒙: "0-2岁",
  探索: "3岁",
  进阶: "4岁",
  成长: "5岁+",
};
const PACES: Pace[] = ["极慢", "慢", "正常"];
const EMOJI_CHOICES = [
  "🦷", "🙂", "🚂", "🔺", "🐶", "🔤", "☀️", "🦊",
  "🚀", "🖍️", "🎵", "🌛", "📖", "🎬", "⭐", "🧸",
];
const GRADIENT_PRESETS = [
  { from: "#FFF1CF", to: "#F8D5C4" },
  { from: "#ffe4f5", to: "#ffbee4" },
  { from: "#dff0ff", to: "#aad7ff" },
  { from: "#d9fbe9", to: "#a2efcc" },
  { from: "#ece4ff", to: "#d0bfff" },
  { from: "#FCEEEA", to: "#F2C9C2" },
  { from: "#e5e8ff", to: "#c3caff" },
  { from: "#e8f0ff", to: "#c9dcff" },
];

function coverRecommend(o: Orientation): string {
  return o === "portrait"
    ? "竖屏推荐 720 × 1280 px（9:16），横屏推荐 1280 × 720 px（16:9），JPG / PNG ≤ 5MB；封面按原图比例与播放方向展示，不强制裁切，可在分集列表预览手机 / 平板 / 横屏效果。"
    : "横屏推荐 1280 × 720 px（16:9），竖屏推荐 720 × 1280 px（9:16），JPG / PNG ≤ 5MB；封面按原图比例与播放方向展示，不强制裁切，可在分集列表预览手机 / 平板 / 横屏效果。";
}

async function readCoverWithHint(
  file: File,
  o: Orientation = "landscape"
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const dim = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = url;
    });
    const target = o === "portrait" ? 9 / 16 : 16 / 9;
    const actual = dim.w / dim.h;
    const deviation = Math.abs(actual - target) / target;
    const notes = [`原图 ${dim.w} × ${dim.h} px (${ratioLabel(dim.w, dim.h)})`];
    const suggested: Orientation = dim.h > dim.w * 1.05 ? "portrait" : "landscape";
    if (suggested !== o) {
      notes.push(
        `此图更接近${suggested === "portrait" ? "竖屏 9:16" : "横屏 16:9"}，建议同步调整播放方向`
      );
    } else if (deviation > 0.12) {
      notes.push(`比例接近 ${ratioLabel(dim.w, dim.h)}，展示时按容器自适应裁切`);
    } else {
      notes.push("比例与播放方向匹配");
    }
    return notes.join(" · ");
  } catch {
    return "已上传至服务端";
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Section({
  step,
  title,
  hint,
  children,
}: {
  step: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-slate-100 pb-5 mb-5 last:border-0 last:mb-0 last:pb-0">
      <div className="flex items-center gap-2 mb-3.5">
        <span className="w-6 h-6 rounded-lg bg-orange-50 text-orange-500 text-xs font-extrabold flex items-center justify-center">
          {step}
        </span>
        <h4 className="text-sm font-extrabold text-slate-700">{title}</h4>
        {hint && <span className="text-[11px] text-slate-400 ml-auto">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export const fieldCls =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition";
export const labelCls = "block text-slate-500 text-xs font-bold";

/** 封面图片链接输入：仅接受 http(s) 地址或以 / 开头的站内路径 */
function CoverUrlField({
  value,
  onChange,
  onApply,
}: {
  value: string;
  onChange: (v: string) => void;
  onApply: (url: string | null) => void;
}) {
  const submit = () => {
    const s = value.trim();
    if (s.startsWith("/")) return onApply(s);
    try {
      const u = new URL(s);
      return onApply(u.protocol === "http:" || u.protocol === "https:" ? s : null);
    } catch {
      return onApply(null);
    }
  };
  return (
    <div className="flex gap-1.5">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="或粘贴图片链接 https://..."
        className="min-w-0 flex-1 h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
      />
      <button
        type="button"
        onClick={submit}
        className="h-9 px-3 shrink-0 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600"
      >
        使用链接
      </button>
    </div>
  );
}

const COVER_URL_ERR = "请输入 http:// 或 https:// 开头的图片链接，或以 / 开头的站内路径";

// ---------------- 新建 / 编辑合集 ----------------
export function CollectionForm({
  initial,
  onClose,
  onSubmit,
}: {
  initial?: Collection | null;
  onClose: () => void;
  onSubmit: (data: Omit<Collection, "id">) => void;
}) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState(CATEGORIES[0].id);
  const [zones, setZones] = useState<Zone[]>(["启蒙", "探索"]);
  const [pace, setPace] = useState<Pace>("慢");
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [cover, setCover] = useState("");
  const [emoji, setEmoji] = useState("🎬");
  const [from, setFrom] = useState(GRADIENT_PRESETS[7].from);
  const [to, setTo] = useState(GRADIENT_PRESETS[7].to);
  const [playable, setPlayable] = useState(true);
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [coverHint, setCoverHint] = useState("");
  const [coverUrlInput, setCoverUrlInput] = useState("");
  const { uploadFile } = useContent();

  useEffect(() => {
    if (initial) {
      setTitle(initial.title);
      setDesc(initial.desc);
      setCat(initial.cat[0] ?? CATEGORIES[0].id);
      setZones(initial.zones);
      setPace(initial.pace);
      setOrientation(initial.orientation ?? "landscape");
      setCover(initial.cover);
      setCoverUrlInput(initial.cover);
      setCoverHint(initial.cover ? "已使用自定义封面" : "");
      setEmoji(initial.emoji);
      setFrom(initial.from);
      setTo(initial.to);
      setPlayable(initial.playable);
    } else {
      const preset = GRADIENT_PRESETS[Math.floor(Math.random() * GRADIENT_PRESETS.length)];
      setTitle("");
      setDesc("");
      setCat(CATEGORIES[0].id);
      setZones(["启蒙", "探索"]);
      setPace("慢");
      setOrientation("landscape");
      setCover("");
      setCoverUrlInput("");
      setCoverHint("");
      setEmoji("🎬");
      setFrom(preset.from);
      setTo(preset.to);
      setPlayable(true);
    }
    setErr("");
  }, [initial]);

  const ageRange = ageRangeOfZones(zones);

  const toggleZone = (z: Zone) => {
    setZones((prev) =>
      prev.includes(z) ? prev.filter((x) => x !== z) : [...prev, z]
    );
  };

  const onImage = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setErr("");
    try {
      const [hint, uploaded] = await Promise.all([
        readCoverWithHint(file, orientation),
        uploadFile(file, "cover"),
      ]);
      setCover(uploaded.url);
      setCoverUrlInput(uploaded.url);
      setCoverHint(hint);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "封面上传失败，请换一张试试");
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (!title.trim()) {
      setErr("请填写合集标题");
      return;
    }
    if (zones.length === 0) {
      setErr("请至少选择一个适用分区");
      return;
    }
    onSubmit({
      title: title.trim(),
      desc: desc.trim() || "陪宝宝一起看这个合集吧。",
      cat: [cat],
      zones,
      minAge: ageRange.minAge,
      maxAge: ageRange.maxAge,
      pace,
      orientation,
      cover,
      emoji,
      from,
      to,
      source: "本地媒体库",
      playable,
    });
  };

  return (
    <Modal
      title={initial ? "编辑合集" : "新建合集"}
      subtitle="设置封面、分类与适用年龄，保存后儿童端即时可见"
      footer={{ label: initial ? "保存修改" : "创建合集", err, onSubmit: submit }}
      onClose={onClose}
    >
      <Section
        step="1"
        title="合集封面"
        hint={orientation === "portrait" ? "推荐 720 × 1280（9:16）" : "推荐 1280 × 720（16:9）"}
      >
        <div className="rounded-xl bg-slate-50/70 border border-slate-100 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
          <div
            className={`${
              orientation === "portrait" ? "w-28 sm:w-24" : "w-full sm:w-44"
            } shrink-0 rounded-xl overflow-hidden`}
          >
            <Cover
              spec={{ cover, emoji, from, to }}
              orientation={orientation}
              emojiSize="text-4xl sm:text-5xl"
            />
          </div>
          <div className="flex-1 space-y-2">
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onImage(e.target.files?.[0])}
              className="block w-full text-xs text-slate-500 file:mr-2 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-orange-500 file:text-white file:font-bold hover:file:bg-orange-600"
            />
            <CoverUrlField
              value={coverUrlInput}
              onChange={setCoverUrlInput}
              onApply={(url) => {
                if (url === null) {
                  setErr(COVER_URL_ERR);
                  return;
                }
                setErr("");
                setCover(url);
                setCoverUrlInput(url);
                setCoverHint(url ? "已使用图片链接" : "");
              }}
            />
            <div className="text-xs text-slate-500 leading-relaxed">
              📐 {coverRecommend(orientation)}；留空使用默认封面
            </div>
            {coverHint && (
              <div className="text-xs text-emerald-600 font-bold">{coverHint}</div>
            )}
            {cover && (
              <button
                onClick={() => {
                  setCover("");
                  setCoverUrlInput("");
                  setCoverHint("");
                }}
                className="text-xs text-slate-400 hover:text-orange-500 font-bold"
              >
                清除封面图片，改用默认封面
              </button>
            )}
            <div className="text-xs text-slate-400">
              {uploading ? "处理中..." : "不传图也可选择下方主视觉与配色"}
            </div>
          </div>
        </div>

        {!cover && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50/70 border border-slate-100 p-3">
              <label className={labelCls}>默认封面主视觉</label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EMOJI_CHOICES.map((e) => (
                  <button
                    key={e}
                    onClick={() => setEmoji(e)}
                    className={`w-8 h-8 rounded-lg text-lg ${
                      emoji === e
                        ? "bg-orange-100 ring-2 ring-orange-400"
                        : "bg-white hover:bg-orange-50"
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50/70 border border-slate-100 p-3">
              <label className={labelCls}>默认封面配色</label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {GRADIENT_PRESETS.map((p, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setFrom(p.from);
                      setTo(p.to);
                    }}
                    className={`w-8 h-8 rounded-lg border-2 ${
                      from === p.from ? "border-orange-500" : "border-white"
                    }`}
                    style={{ background: `linear-gradient(135deg, ${p.from}, ${p.to})` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </Section>

      <Section step="2" title="基本信息">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="sm:col-span-2">
            <span className={labelCls}>合集标题 *</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：刷牙好习惯"
              className={fieldCls}
            />
          </label>
          <label className="sm:col-span-2">
            <span className={labelCls}>简介</span>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="一句话介绍这个合集"
              rows={2}
              className={fieldCls}
            />
          </label>
          <div>
            <span className={labelCls}>所属分类</span>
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
            <span className={labelCls}>节奏</span>
            <SelectMenu
              value={pace}
              onChange={(v) => setPace(v as Pace)}
              options={PACES.map((p) => ({ value: p, label: p }))}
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
        </div>
      </Section>

      <Section step="3" title="适用规则" hint="根据所选分区自动生成月龄范围">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <span className={labelCls}>适用分区</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {ZONE_ORDER.map((z) => (
                <button
                  key={z}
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
          <div>
            <span className={labelCls}>最小月龄（自动）</span>
            <div className={`${fieldCls} bg-slate-50 text-slate-600`}>
              {ageRange.minAge} 个月
            </div>
          </div>
          <div>
            <span className={labelCls}>最大月龄（自动）</span>
            <div className={`${fieldCls} bg-slate-50 text-slate-600`}>
              {ageRange.maxAge === 0 ? "不限" : `${ageRange.maxAge} 个月`}
            </div>
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 text-sm text-slate-600 pt-1">
            <input
              type="checkbox"
              checked={playable}
              onChange={(e) => setPlayable(e.target.checked)}
            />
            在儿童端展示（取消则完全不入库）
          </label>
        </div>
      </Section>
    </Modal>
  );
}

// ---------------- 新建 / 编辑分集 ----------------
interface ResolveInfo {
  url: string;
  kind: VideoKind;
  platform: string;
  sourceLabel: string;
  title: string;
  durationSec: number | null;
  coverUrl: string;
  cover: string;
  embedUrl: string;
  streamUrl: string;
  note: string;
}

export function EpisodeForm({
  initial,
  collections,
  defaultCollectionId,
  defaultNo = 1,
  autoFocusVideo = false,
  onClose,
  onSubmit,
}: {
  initial?: Episode | null;
  collections: Collection[];
  defaultCollectionId?: string;
  defaultNo?: number;
  autoFocusVideo?: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<Episode, "id">) => void;
}) {
  const colId =
    initial?.collectionId ||
    defaultCollectionId ||
    collections[0]?.id ||
    "";
  const [collectionId, setCollectionId] = useState(colId);
  const [no, setNo] = useState(initial?.no ?? defaultNo);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [durMin, setDurMin] = useState(
    initial ? Math.floor(initial.duration / 60) : 3
  );
  const [durSec, setDurSec] = useState(initial ? initial.duration % 60 : 0);
  const [pace, setPace] = useState<Pace>(initial?.pace ?? "慢");
  const [orientation, setOrientation] = useState<Orientation>(
    initial?.orientation ||
      collections.find((c) => c.id === colId)?.orientation ||
      "landscape"
  );
  const [file, setFile] = useState(initial?.videoUrl ? "" : initial?.file ?? "");
  const [cover, setCover] = useState(initial?.cover ?? "");
  const [coverUrlInput, setCoverUrlInput] = useState(initial?.cover ?? "");
  const [emoji, setEmoji] = useState(initial?.emoji ?? "");
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [coverHint, setCoverHint] = useState("");
  const [videoHint, setVideoHint] = useState("");
  const { uploadFile, episodes } = useContent();
  const videoBoxRef = useRef<HTMLDivElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [videoHighlight, setVideoHighlight] = useState(false);
  // 视频来源：本地上传 / 外链视频（直链、HLS、平台链接或纯净内嵌）
  const [videoMode, setVideoMode] = useState<"file" | "link">(
    initial?.videoUrl ? "link" : "file"
  );
  const [videoUrl, setVideoUrl] = useState(initial?.videoUrl ?? "");
  const [videoInfo, setVideoInfo] = useState<ResolveInfo | null>(
    initial?.videoUrl
      ? {
          url: initial.videoUrl,
          kind:
            initial.videoKind && initial.videoKind !== "local"
              ? initial.videoKind
              : "page",
          platform: initial.videoPlatform || "",
          sourceLabel: videoKindLabel(initial.videoKind, initial.videoPlatform),
          title: initial.title,
          durationSec: initial.duration,
          coverUrl: "",
          cover: initial.cover || "",
          embedUrl: initial.videoEmbed || "",
          streamUrl: initial.videoStream || "",
          note:
            initial.videoKind === "embed"
              ? "平台内嵌播放（仅显示视频画面）"
              : "播放时由服务端代理输出视频源",
        }
      : null
  );
  const [resolving, setResolving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [durationTouched, setDurationTouched] = useState(false);
  const [usePlatformCover, setUsePlatformCover] = useState(true);

  const selectedCollection = collections.find((c) => c.id === collectionId);

  const resolveLink = async (raw: string): Promise<ResolveInfo> => {
    let res: Response;
    try {
      res = await fetch("/api/video/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: raw }),
      });
    } catch {
      throw new Error("无法连接服务端，请稍后重试");
    }
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      data?: ResolveInfo;
      error?: string;
    };
    if (!res.ok || !json.ok || !json.data) {
      throw new Error(json.error || `链接解析失败（${res.status}）`);
    }
    return json.data;
  };

  const applyResolved = (info: ResolveInfo) => {
    setVideoInfo(info);
    if (info.durationSec && info.durationSec > 0) {
      setDurMin(Math.floor(info.durationSec / 60));
      setDurSec(Math.floor(info.durationSec) % 60);
      setDurationTouched(false);
    }
    if (info.cover && usePlatformCover) {
      setCover(info.cover);
      setCoverHint("已使用解析到的封面图");
    }
  };

  const onResolveClick = async () => {
    const raw = videoUrl.trim();
    if (!raw) {
      setErr("请粘贴视频链接或分享文案");
      return;
    }
    setResolving(true);
    setErr("");
    try {
      const info = await resolveLink(raw);
      setVideoUrl(info.url);
      applyResolved(info);
    } catch (e) {
      setVideoInfo(null);
      setErr(e instanceof Error ? e.message : "链接解析失败，请检查链接");
    } finally {
      setResolving(false);
    }
  };

  useEffect(() => {
    if (!autoFocusVideo) return;
    setVideoHighlight(true);
    const t = setTimeout(() => {
      videoBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    return () => clearTimeout(t);
  }, [autoFocusVideo]);

  const onVideo = async (f?: File) => {
    if (!f) return;
    setUploadingVideo(true);
    setErr("");
    setVideoHint("");
    try {
      const [uploaded, meta] = await Promise.all([
        uploadFile(f, "video"),
        probeVideoMeta(f),
      ]);
      setFile(uploaded.url);
      const total = uploaded.durationSec ?? meta?.duration ?? null;
      if (total && total > 0) {
        setDurMin(Math.floor(total / 60));
        setDurSec(Math.floor(total) % 60);
      }
      const notes: string[] = [];
      if (total && total > 0) {
        notes.push(`时长 ${Math.floor(total / 60)} 分 ${Math.floor(total) % 60} 秒已自动填充`);
      } else {
        notes.push("未能读取视频时长，请手动确认下方分集时长");
      }
      if (meta) {
        setOrientation(meta.orientation);
        notes.push(
          `原片 ${meta.width} × ${meta.height} (${meta.ratio})，已自动切换${meta.orientation === "portrait" ? "竖屏" : "横屏"}`
        );
      }
      setVideoHint(notes.join(" · "));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "视频上传失败，请重试");
    } finally {
      setUploadingVideo(false);
    }
  };

  const onImage = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    setErr("");
    try {
      const [hint, uploaded] = await Promise.all([
        readCoverWithHint(f, orientation),
        uploadFile(f, "cover"),
      ]);
      setCover(uploaded.url);
      setCoverUrlInput(uploaded.url);
      setCoverHint(hint);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "封面上传失败");
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (saving || resolving) return;
    if (!title.trim()) {
      setErr("请填写分集标题");
      return;
    }
    if (!collectionId) {
      setErr("请先创建一个合集");
      return;
    }
    setErr("");
    const m = Math.max(0, Math.floor(Number(durMin) || 0));
    const s = Math.min(59, Math.max(0, Math.floor(Number(durSec) || 0)));
    const manualDuration = m * 60 + s;

    if (videoMode === "file") {
      if (manualDuration <= 0) {
        setErr("请填写分集时长（至少 1 秒）");
        return;
      }
      onSubmit({
        collectionId,
        no: Math.max(1, Number(no) || 1),
        title: title.trim(),
        duration: manualDuration,
        pace,
        orientation,
        file,
        cover,
        emoji: emoji || undefined,
        playable: Boolean(file),
        source: file ? "本地媒体库" : "尚未绑定",
        videoUrl: "",
        videoKind: "local",
        videoPlatform: "",
        videoEmbed: "",
        videoStream: "",
      });
      return;
    }

    const raw = videoUrl.trim();
    if (!raw) {
      setErr("请粘贴视频链接或分享文案");
      return;
    }
    let info = videoInfo && videoInfo.url === raw ? videoInfo : null;
    if (!info) {
      setSaving(true);
      setResolving(true);
      try {
        const r = await resolveLink(raw);
        info = r;
        setVideoUrl(r.url);
        applyResolved(r);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "链接解析失败，请检查链接");
        setResolving(false);
        setSaving(false);
        return;
      }
      setResolving(false);
      setSaving(false);
    }
    const duration =
      !durationTouched && info.durationSec && info.durationSec > 0
        ? Math.round(info.durationSec)
        : manualDuration;
    if (duration <= 0) {
      setErr("请填写分集时长（至少 1 秒）");
      return;
    }
    const finalCover = cover || (usePlatformCover && info.cover ? info.cover : "");
    onSubmit({
      collectionId,
      no: Math.max(1, Number(no) || 1),
      title: title.trim(),
      duration,
      pace,
      orientation,
      file: "",
      cover: finalCover,
      emoji: emoji || undefined,
      playable: true,
      source: `外链 · ${videoKindLabel(info.kind, info.platform)}`,
      videoUrl: info.url,
      videoKind: info.kind,
      videoPlatform: info.platform || "",
      videoEmbed: info.embedUrl || "",
      videoStream: info.streamUrl || "",
    });
  };

  return (
    <Modal
      title={initial ? "编辑分集" : "添加分集"}
      subtitle="填写分集信息并绑定视频：上传本地文件，或接入视频直链 / 平台链接"
      footer={{
        label: initial ? "保存修改" : "添加分集",
        err,
        onSubmit: () => void submit(),
        busy: resolving || saving,
      }}
      onClose={onClose}
    >
      <Section step="1" title="分集信息">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="col-span-2 sm:col-span-3">
            <span className={labelCls}>所属合集</span>
            <SelectMenu
              value={collectionId}
              onChange={(v) => {
                setCollectionId(v);
                const c = collections.find((x) => x.id === v);
                if (c) setOrientation(c.orientation || "landscape");
              }}
              options={collections.map((c) => ({
                value: c.id,
                label: c.title,
                emoji: c.emoji,
                hint: `${episodes.filter((e) => e.collectionId === c.id).length} 集`,
              }))}
              placeholder="选择所属合集"
              minWidth={260}
              className={`${fieldCls} flex items-center justify-between`}
            />
          </div>
          <label className="col-span-2">
            <span className={labelCls}>分集标题 *</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：刷牙小卫士"
              className={fieldCls}
            />
          </label>
          <label>
            <span className={labelCls}>第几集</span>
            <input
              type="number"
              min={1}
              value={no}
              onChange={(e) => setNo(Number(e.target.value))}
              className={fieldCls}
            />
          </label>
          <label>
            <span className={labelCls}>时长（分 : 秒）</span>
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={600}
                value={durMin}
                onChange={(e) => {
                  setDurMin(Number(e.target.value));
                  setDurationTouched(true);
                }}
                aria-label="时长分钟"
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm text-center outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
              />
              <span className="text-slate-400 font-bold shrink-0">:</span>
              <input
                type="number"
                min={0}
                max={59}
                value={durSec}
                onChange={(e) => {
                  setDurSec(Number(e.target.value));
                  setDurationTouched(true);
                }}
                aria-label="时长秒数"
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm text-center outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
              />
            </div>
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
            <span className={labelCls}>播放方向</span>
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
          <div className="col-span-2 sm:col-span-3 text-[11px] text-slate-400 leading-relaxed">
            适配手机竖屏 9:16、平板 4:3、横屏大屏 16:9；保存后可在分集列表点击「▶ 预览」切换设备尺寸查看实际效果。
          </div>
        </div>
      </Section>

      <Section
        step="2"
        title="分集封面"
        hint={
          orientation === "portrait"
            ? "可选，推荐 720 × 1280（9:16）"
            : "可选，推荐 1280 × 720（16:9）"
        }
      >
        <div className="rounded-xl bg-slate-50/70 border border-slate-100 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          {selectedCollection && (
            <div
              className={`${
                orientation === "portrait" ? "w-24 sm:w-20" : "w-full sm:w-36"
              } shrink-0 rounded-xl overflow-hidden`}
            >
              <Cover
                spec={{
                  cover: cover || selectedCollection.cover,
                  emoji: emoji || selectedCollection.emoji,
                  from: selectedCollection.from,
                  to: selectedCollection.to,
                }}
                fallbackCover={selectedCollection.cover}
                orientation={orientation}
                emojiSize="text-3xl sm:text-4xl"
              />
            </div>
          )}
          <div className="flex-1 space-y-2">
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onImage(e.target.files?.[0])}
              className="block w-full text-xs text-slate-500 file:mr-2 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-slate-800 file:text-white file:font-bold hover:file:bg-slate-700"
            />
            <CoverUrlField
              value={coverUrlInput}
              onChange={setCoverUrlInput}
              onApply={(url) => {
                if (url === null) {
                  setErr(COVER_URL_ERR);
                  return;
                }
                setErr("");
                setCover(url);
                setCoverUrlInput(url);
                setCoverHint(url ? "已使用图片链接" : "");
              }}
            />
            <div className="text-xs text-slate-500 leading-relaxed">
              📐 {coverRecommend(orientation)}；留空自动使用合集封面，合集也无封面时用默认封面
            </div>
            {coverHint && (
              <div className="text-xs text-emerald-600 font-bold">{coverHint}</div>
            )}
            <input
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
              placeholder="封面主视觉 emoji（可留空继承）"
              className={fieldCls}
            />
            {cover && (
              <button
                onClick={() => {
                  setCover("");
                  setCoverUrlInput("");
                  setCoverHint("");
                }}
                className="text-xs text-slate-400 hover:text-orange-500 font-bold"
              >
                清除分集封面，改用合集封面
              </button>
            )}
            {uploading && <div className="text-xs text-slate-400">图片处理中...</div>}
          </div>
        </div>
      </Section>

      <Section
        step="3"
        title="视频来源"
        hint="本地上传 / 外链视频"
      >
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "file" as const, label: "📤 上传本地文件" },
              { id: "link" as const, label: "🔗 视频链接" },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setVideoMode(t.id);
                setErr("");
              }}
              className={`h-10 px-4 rounded-xl text-xs font-bold transition ${
                videoMode === t.id
                  ? "bg-blue-500 text-white shadow-sm"
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {videoMode === "file" ? (
          <div
            ref={videoBoxRef}
            className={`mt-3 rounded-xl border-2 border-dashed p-4 transition ${
              videoHighlight
                ? "border-blue-400 bg-blue-50/70"
                : "border-slate-200 bg-slate-50/50"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-slate-600 text-xs font-bold">
                🎬 本地视频文件（上传至服务端并持久化绑定）
              </span>
              {autoFocusVideo && !file && (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  点击选择文件
                </button>
              )}
            </div>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              onChange={(e) => onVideo(e.target.files?.[0])}
              className="mt-2 block w-full text-xs text-slate-500 file:mr-2 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-blue-500 file:text-white file:font-bold hover:file:bg-blue-600"
            />
            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
              <span
                className={
                  uploadingVideo
                    ? "text-blue-600 font-bold"
                    : file
                    ? "text-emerald-600 font-bold truncate"
                    : "text-slate-400"
                }
                title={file || undefined}
              >
                {uploadingVideo
                  ? "视频上传中，请稍候..."
                  : file
                  ? `已绑定：${decodeURIComponent(file.split("/").pop() || file)}`
                  : "未绑定（儿童端显示「还没有内容」）"}
              </span>
              {file && !uploadingVideo && (
                <button
                  onClick={() => {
                    setFile("");
                    setVideoHint("");
                  }}
                  className="text-slate-400 hover:text-red-500 font-bold shrink-0"
                >
                  解绑
                </button>
              )}
            </div>
            {videoHint && (
              <div className="mt-1.5 text-xs font-bold text-emerald-600">
                ✓ {videoHint}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
              <label className="block text-slate-500 text-xs font-bold">
                视频链接 / 分享文案
              </label>
              <textarea
                value={videoUrl}
                onChange={(e) => {
                  setVideoUrl(e.target.value);
                  setErr("");
                }}
                rows={2}
                placeholder="粘贴视频直链（.mp4 / .m3u8）或平台分享链接（B站 / YouTube / 腾讯视频 / 优酷 / 土豆 / 抖音 / 央视网等），可直接粘贴整段分享文案"
                className={`${fieldCls} !mt-1 resize-y break-all`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onResolveClick()}
                  disabled={resolving || !videoUrl.trim()}
                  className="h-10 px-4 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {resolving ? "解析中…" : "🔍 解析链接"}
                </button>
                <span className="text-[11px] text-slate-400 leading-relaxed flex-1 min-w-[180px]">
                  服务端解析链接：直链 / HLS 走代理播放；平台链接会解析真实视频源或使用纯净内嵌，仅显示视频画面，不展示平台页面、推荐与弹幕。保存时会自动解析。
                </span>
              </div>
            </div>

            {videoInfo && videoInfo.url !== videoUrl.trim() && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-700">
                链接已修改，保存时会自动重新解析；也可点击「解析链接」先查看结果。
              </div>
            )}

            {videoInfo && videoInfo.url === videoUrl.trim() && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <div className="flex items-start gap-3">
                  {videoInfo.cover ? (
                    <div className="w-20 shrink-0 rounded-lg overflow-hidden border border-slate-100 bg-white">
                      <Cover
                        spec={{
                          cover: videoInfo.cover,
                          emoji: selectedCollection?.emoji || "🎬",
                          from: selectedCollection?.from || "#fff3e4",
                          to: selectedCollection?.to || "#d9ebff",
                        }}
                        orientation={orientation}
                        emojiSize="text-xl"
                      />
                    </div>
                  ) : null}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg bg-blue-100 text-blue-700 text-[11px] font-bold">
                        {videoKindLabel(videoInfo.kind, videoInfo.platform)}
                      </span>
                      {videoInfo.durationSec ? (
                        <span className="px-2 py-0.5 rounded-lg bg-white text-slate-500 text-[11px] font-bold">
                          时长 {fmtDuration(videoInfo.durationSec)}
                        </span>
                      ) : null}
                      {videoInfo.kind === "embed" && (
                        <span className="px-2 py-0.5 rounded-lg bg-violet-50 text-violet-600 text-[11px] font-bold">
                          纯净内嵌 · 仅视频画面
                        </span>
                      )}
                    </div>
                    {videoInfo.title && (
                      <div className="mt-1.5 text-sm font-bold text-slate-800 line-clamp-2">
                        {videoInfo.title}
                      </div>
                    )}
                    {videoInfo.note && (
                      <div className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                        {videoInfo.note}
                      </div>
                    )}
                    {videoInfo.cover && (
                      <label className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                        <input
                          type="checkbox"
                          checked={usePlatformCover}
                          onChange={(e) => {
                            setUsePlatformCover(e.target.checked);
                            if (e.target.checked) {
                              setCover(videoInfo.cover);
                            }
                          }}
                        />
                        使用解析到的封面
                      </label>
                    )}
                  </div>
                </div>
                <div className="mt-2 text-[11px] text-slate-400 break-all leading-relaxed">
                  源地址：{videoInfo.url}
                </div>
              </div>
            )}
          </div>
        )}
      </Section>
    </Modal>
  );
}
