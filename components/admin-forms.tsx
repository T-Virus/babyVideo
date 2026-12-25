"use client";

import { useEffect, useRef, useState } from "react";
import {
  CATEGORIES,
  type Collection,
  type Episode,
  type Orientation,
  type Pace,
  type Zone,
} from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { Cover } from "@/components/Cover";

const ZONES: Zone[] = ["启蒙", "探索", "进阶"];
const PACES: Pace[] = ["极慢", "慢", "正常"];
const EMOJI_CHOICES = [
  "🦷", "🙂", "🚂", "🔺", "🐶", "🔤", "☀️", "🦊",
  "🚀", "🖍️", "🎵", "🌛", "📖", "🎬", "⭐", "🧸",
];
const GRADIENT_PRESETS = [
  { from: "#fff0dc", to: "#ffd39e" },
  { from: "#ffe4f5", to: "#ffbee4" },
  { from: "#dff0ff", to: "#aad7ff" },
  { from: "#d9fbe9", to: "#a2efcc" },
  { from: "#ece4ff", to: "#d0bfff" },
  { from: "#ffe6e6", to: "#ffc2c2" },
  { from: "#e5e8ff", to: "#c3caff" },
  { from: "#e8f0ff", to: "#c9dcff" },
];

const COVER_RECOMMEND =
  "推荐尺寸 1280 × 720 px（16:9），JPG / PNG，单张 ≤ 2MB；竖屏视频封面同样按 16:9 展示，上传后自动居中裁切并压缩为 640 × 360 存储。";

async function readCoverWithHint(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const dim = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = url;
    });
    const deviation = Math.abs(dim.w / dim.h - 16 / 9) / (16 / 9);
    const notes = [`原图 ${dim.w} × ${dim.h} px`];
    if (deviation > 0.08) {
      notes.push("比例非 16:9，展示时按 16:9 居中裁切，建议按推荐尺寸制作以免主体被切");
    } else if (dim.w < 960 || dim.h < 540) {
      notes.push("分辨率偏低，建议使用 1280 × 720 及以上");
    } else {
      notes.push("尺寸合适");
    }
    return notes.join(" · ");
  } catch {
    return "已上传至服务端";
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Modal({
  title,
  subtitle,
  footer,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  footer: { label: string; err: string; onSubmit: () => void };
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 z-30"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col animate-pop overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-lg font-extrabold text-slate-800">{title}</h3>
            {subtitle && (
              <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold text-sm"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>
        <div className="px-4 sm:px-6 py-5 overflow-y-auto flex-1">{children}</div>
        <div className="px-4 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-red-500 font-bold flex-1">{footer.err}</div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-slate-500 text-sm font-bold hover:bg-slate-50 transition"
            >
              取消
            </button>
            <button
              onClick={footer.onSubmit}
              className="h-10 px-6 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition"
            >
              {footer.label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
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

const fieldCls =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition";
const labelCls = "block text-slate-500 text-xs font-bold";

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
  const [minAge, setMinAge] = useState(12);
  const [maxAge, setMaxAge] = useState(72);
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
  const { uploadFile } = useContent();

  useEffect(() => {
    if (initial) {
      setTitle(initial.title);
      setDesc(initial.desc);
      setCat(initial.cat[0] ?? CATEGORIES[0].id);
      setZones(initial.zones);
      setMinAge(initial.minAge);
      setMaxAge(initial.maxAge);
      setPace(initial.pace);
      setOrientation(initial.orientation ?? "landscape");
      setCover(initial.cover);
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
      setMinAge(12);
      setMaxAge(72);
      setPace("慢");
      setOrientation("landscape");
      setCover("");
      setCoverHint("");
      setEmoji("🎬");
      setFrom(preset.from);
      setTo(preset.to);
      setPlayable(true);
    }
    setErr("");
  }, [initial]);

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
        readCoverWithHint(file),
        uploadFile(file, "cover"),
      ]);
      setCover(uploaded.url);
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
      minAge: Math.max(0, Number(minAge) || 0),
      maxAge: Math.max(0, Number(maxAge) || 0),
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
      <Section step="1" title="合集封面" hint="推荐 1280 × 720（16:9）">
        <div className="rounded-xl bg-slate-50/70 border border-slate-100 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
          <div className="w-full sm:w-44 shrink-0 rounded-xl overflow-hidden">
            <Cover spec={{ cover, emoji, from, to }} emojiSize="text-5xl" />
          </div>
          <div className="flex-1 space-y-2">
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onImage(e.target.files?.[0])}
              className="block w-full text-xs text-slate-500 file:mr-2 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-orange-500 file:text-white file:font-bold hover:file:bg-orange-600"
            />
            <div className="text-xs text-slate-500 leading-relaxed">
              📐 {COVER_RECOMMEND}
            </div>
            {coverHint && (
              <div className="text-xs text-emerald-600 font-bold">{coverHint}</div>
            )}
            {cover && (
              <button
                onClick={() => {
                  setCover("");
                  setCoverHint("");
                }}
                className="text-xs text-slate-400 hover:text-orange-500 font-bold"
              >
                清除上传图片，改用内置演示封面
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
              <label className={labelCls}>演示封面主视觉</label>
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
              <label className={labelCls}>演示封面配色</label>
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
          <label>
            <span className={labelCls}>所属分类</span>
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              className={fieldCls}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>节奏</span>
            <select
              value={pace}
              onChange={(e) => setPace(e.target.value as Pace)}
              className={fieldCls}
            >
              {PACES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>默认播放方向</span>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as Orientation)}
              className={fieldCls}
            >
              <option value="landscape">横屏 16:9</option>
              <option value="portrait">竖屏 9:16</option>
            </select>
          </label>
        </div>
      </Section>

      <Section step="3" title="适用规则" hint="决定儿童端哪些宝宝能看到">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <span className={labelCls}>适用分区</span>
            <div className="mt-2 flex gap-2">
              {ZONES.map((z) => (
                <button
                  key={z}
                  onClick={() => toggleZone(z)}
                  className={`h-9 px-5 rounded-xl text-xs font-bold transition ${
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
  const [file, setFile] = useState(initial?.file ?? "");
  const [cover, setCover] = useState(initial?.cover ?? "");
  const [emoji, setEmoji] = useState(initial?.emoji ?? "");
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [coverHint, setCoverHint] = useState("");
  const [videoHint, setVideoHint] = useState("");
  const { uploadFile } = useContent();
  const videoBoxRef = useRef<HTMLDivElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [videoHighlight, setVideoHighlight] = useState(false);

  const selectedCollection = collections.find((c) => c.id === collectionId);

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
      const uploaded = await uploadFile(f, "video");
      setFile(uploaded.url);
      if (uploaded.durationSec && uploaded.durationSec > 0) {
        const total = uploaded.durationSec;
        setDurMin(Math.floor(total / 60));
        setDurSec(total % 60);
        setVideoHint(
          `已解析视频时长 ${Math.floor(total / 60)} 分 ${total % 60} 秒，已自动填充分集时长`
        );
      } else {
        setVideoHint("未能读取视频时长，请手动确认下方分集时长");
      }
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
        readCoverWithHint(f),
        uploadFile(f, "cover"),
      ]);
      setCover(uploaded.url);
      setCoverHint(hint);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "封面上传失败");
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (!title.trim()) {
      setErr("请填写分集标题");
      return;
    }
    if (!collectionId) {
      setErr("请先创建一个合集");
      return;
    }
    const m = Math.max(0, Math.floor(Number(durMin) || 0));
    const s = Math.min(59, Math.max(0, Math.floor(Number(durSec) || 0)));
    const duration = m * 60 + s;
    if (duration <= 0) {
      setErr("请填写分集时长（至少 1 秒）");
      return;
    }
    onSubmit({
      collectionId,
      no: Math.max(1, Number(no) || 1),
      title: title.trim(),
      duration,
      pace,
      orientation,
      file,
      cover,
      emoji: emoji || undefined,
      playable: Boolean(file),
      source: file ? "本地媒体库" : "尚未绑定",
    });
  };

  return (
    <Modal
      title={initial ? "编辑分集" : "添加分集"}
      subtitle="填写分集信息并绑定本地视频文件，未绑定时儿童端显示「还没有内容」"
      footer={{ label: initial ? "保存修改" : "添加分集", err, onSubmit: submit }}
      onClose={onClose}
    >
      <Section step="1" title="分集信息">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="col-span-2 sm:col-span-3">
            <span className={labelCls}>所属合集</span>
            <select
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              className={fieldCls}
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.title}
                </option>
              ))}
            </select>
          </label>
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
                onChange={(e) => setDurMin(Number(e.target.value))}
                aria-label="时长分钟"
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm text-center outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
              />
              <span className="text-slate-400 font-bold shrink-0">:</span>
              <input
                type="number"
                min={0}
                max={59}
                value={durSec}
                onChange={(e) => setDurSec(Number(e.target.value))}
                aria-label="时长秒数"
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm text-center outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
              />
            </div>
          </label>
          <label>
            <span className={labelCls}>节奏</span>
            <select
              value={pace}
              onChange={(e) => setPace(e.target.value as Pace)}
              className={fieldCls}
            >
              {PACES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>播放方向</span>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as Orientation)}
              className={fieldCls}
            >
              <option value="landscape">横屏 16:9</option>
              <option value="portrait">竖屏 9:16</option>
            </select>
          </label>
        </div>
      </Section>

      <Section step="2" title="分集封面" hint="可选，推荐 1280 × 720（16:9）">
        <div className="rounded-xl bg-slate-50/70 border border-slate-100 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          {selectedCollection && (
            <div className="w-full sm:w-36 shrink-0 rounded-xl overflow-hidden">
              <Cover
                spec={{
                  cover,
                  emoji: emoji || selectedCollection.emoji,
                  from: selectedCollection.from,
                  to: selectedCollection.to,
                }}
                emojiSize="text-4xl"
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
            <div className="text-xs text-slate-500 leading-relaxed">
              📐 {COVER_RECOMMEND}
            </div>
            {coverHint && (
              <div className="text-xs text-emerald-600 font-bold">{coverHint}</div>
            )}
            <input
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
              placeholder="演示主视觉 emoji（可留空继承）"
              className={fieldCls}
            />
            {cover && (
              <button
                onClick={() => {
                  setCover("");
                  setCoverHint("");
                }}
                className="text-xs text-slate-400 hover:text-orange-500 font-bold"
              >
                清除上传封面
              </button>
            )}
            {uploading && <div className="text-xs text-slate-400">图片处理中...</div>}
          </div>
        </div>
      </Section>

      <Section step="3" title="本地视频文件" hint="上传后自动解析时长">
        <div
          ref={videoBoxRef}
          className={`rounded-xl border-2 border-dashed p-4 transition ${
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
      </Section>
    </Modal>
  );
}
