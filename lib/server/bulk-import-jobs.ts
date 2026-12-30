// ============================================================
// 后台批量导入任务：外链视频源解析耗时较长（每页数百毫秒到数秒），
// 百条批量同步解析会超过反向代理超时（504）。这里把解析与写入放到
// 后台队列，POST 立即返回 jobId，前端轮询进度；单进程部署（SQLite）
// 下任务在 Next 进程内顺序执行，内存态保存最近任务。
// ============================================================

import crypto from "node:crypto";
import { parseEpisodeInput } from "@/lib/server/api";
import { createEpisode, getCollection, updateCollection } from "@/lib/server/db";
import { videoKindLabel, type Collection } from "@/lib/data";
import { spliceWrapperUrl } from "@/lib/bulk-import";
import type {
  BulkImportDetail,
  BulkImportJobSnapshot,
  BulkImportJobStatus,
  ParsedImportItem,
} from "@/lib/bulk-import";
import {
  detectPlatformFromUrl,
  downloadCover,
  platformReferer,
  resolveExternalVideo,
  type ResolvedExternalVideo,
} from "@/lib/server/video-source";

const CONCURRENCY = 6;
const DEFAULT_DURATION_SEC = 180;
const MAX_JOBS = 20;
const JOB_TTL_MS = 30 * 60 * 1000;

export interface BulkImportRunOptions {
  collection: Collection;
  isNewCollection: boolean;
  resolveVideos: boolean;
  /** 已按导入规则完成编号、过滤重复后的待导入条目 */
  items: Array<ParsedImportItem & { no: number }>;
  skippedDetails: BulkImportDetail[];
}

export interface BulkImportRunResult {
  collection: Collection;
  created: number;
  skipped: number;
  failed: number;
  details: BulkImportDetail[];
}

interface RunStats {
  details: BulkImportDetail[];
  created: number;
  failed: number;
  skipped: number;
  processed: number;
  total: number;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

/** 执行批量导入（同步与后台任务共用）：并发解析视频源并逐条写入分集 */
export async function runBulkImport(
  opts: BulkImportRunOptions,
  onProgress?: (stats: RunStats) => void
): Promise<BulkImportRunResult> {
  const stats: RunStats = {
    details: [...opts.skippedDetails],
    created: 0,
    failed: 0,
    skipped: opts.skippedDetails.length,
    processed: 0,
    total: opts.items.length,
  };
  let firstCover = "";

  await mapLimit(opts.items, CONCURRENCY, async (item) => {
    // 包装模板 + 列表拼接的条目：url 是列表项的页面地址，先按页面解析该集真实视频源，
    // 再按模板重建逐集包装链接（v=该集真实 m3u8、next=下一集页面），避免所有集共用模板里的旧源。
    const pageUrl = item.pageUrl || "";
    const resolveTarget = pageUrl || item.url;
    let resolved: ResolvedExternalVideo | null = null;
    if (opts.resolveVideos) {
      try {
        resolved = await resolveExternalVideo(resolveTarget, { saveCover: true });
      } catch {
        resolved = null;
      }
    }
    const kind = resolved?.kind ?? "page";
    const platform =
      resolved?.platform || item.platform || detectPlatformFromUrl(resolveTarget);
    let videoUrl = item.url;
    if (pageUrl) {
      // 最后一集没有下一集链接时用当前集页面兜底，保留来源站 Referer
      const canonical =
        resolved?.streamUrl && item.wrapTemplate
          ? spliceWrapperUrl(item.wrapTemplate, {
              media: resolved.streamUrl,
              next: resolved.linkNext || pageUrl,
              title: item.fullTitle || item.title,
            })
          : "";
      videoUrl = canonical || pageUrl;
    }
    let cover = resolved?.cover || "";
    if (!cover && item.coverUrl) {
      cover = await downloadCover(item.coverUrl, platformReferer(platform, videoUrl));
    }

    let detail: BulkImportDetail;
    try {
      const input = parseEpisodeInput({
        collectionId: opts.collection.id,
        no: item.no,
        title: item.title || item.fullTitle || `第 ${item.no} 集`,
        duration:
          resolved?.durationSec && resolved.durationSec > 0
            ? resolved.durationSec
            : item.durationSec && item.durationSec > 0
            ? item.durationSec
            : DEFAULT_DURATION_SEC,
        pace: opts.collection.pace,
        orientation: opts.collection.orientation ?? "landscape",
        playable: true,
        source: `外链 · ${videoKindLabel(kind, platform)}`,
        videoUrl,
        videoKind: kind,
        videoPlatform: platform,
        videoEmbed: resolved?.embedUrl || "",
        videoStream: resolved?.streamUrl || "",
        cover,
      });
      if (!input) throw new Error("字段校验失败");
      const ep = createEpisode(input);
      stats.created += 1;
      if (!firstCover && ep.cover) firstCover = ep.cover;
      detail = { url: item.url, title: item.title, status: "created", episodeId: ep.id };
    } catch (e) {
      stats.failed += 1;
      detail = {
        url: item.url,
        title: item.title,
        status: "failed",
        reason: e instanceof Error ? e.message : "写入失败",
      };
    }
    stats.processed += 1;
    stats.details.push(detail);
    if (onProgress) {
      onProgress({ ...stats, details: [...stats.details] });
    }
  });

  // 新建合集时，若解析出封面则顺手用作合集封面
  let collection = opts.collection;
  if (opts.isNewCollection && firstCover) {
    collection = updateCollection(collection.id, { cover: firstCover }) || collection;
  }
  return {
    collection: getCollection(collection.id) ?? collection,
    created: stats.created,
    skipped: stats.skipped,
    failed: stats.failed,
    details: stats.details,
  };
}

// ---------- 后台任务队列（同一进程内串行执行，避免同时压垮远端站点） ----------

interface JobRecord {
  id: string;
  status: BulkImportJobStatus;
  createdAt: number;
  updatedAt: number;
  total: number;
  processed: number;
  created: number;
  skipped: number;
  failed: number;
  details: BulkImportDetail[];
  error?: string;
  opts: BulkImportRunOptions;
}

interface JobStore {
  jobs: Map<string, JobRecord>;
  queue: string[];
  running: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __babyBulkJobs: JobStore | undefined;
}

function store(): JobStore {
  if (!globalThis.__babyBulkJobs) {
    globalThis.__babyBulkJobs = { jobs: new Map(), queue: [], running: false };
  }
  return globalThis.__babyBulkJobs;
}

function pruneJobs(s: JobStore): void {
  const now = Date.now();
  for (const [id, job] of s.jobs) {
    if (
      (job.status === "done" || job.status === "error") &&
      now - job.updatedAt > JOB_TTL_MS
    ) {
      s.jobs.delete(id);
    }
  }
  if (s.jobs.size > MAX_JOBS) {
    const finished = [...s.jobs.values()]
      .filter((j) => j.status === "done" || j.status === "error")
      .sort((a, b) => a.updatedAt - b.updatedAt);
    for (const j of finished) {
      if (s.jobs.size <= MAX_JOBS) break;
      s.jobs.delete(j.id);
    }
  }
}

function scheduleKick(): void {
  setImmediate(() => kick());
}

function kick(): void {
  const s = store();
  if (s.running) return;
  while (s.queue.length > 0) {
    const id = s.queue.shift();
    if (!id) continue;
    const job = s.jobs.get(id);
    if (!job || job.status !== "queued") continue;
    s.running = true;
    job.status = "running";
    job.updatedAt = Date.now();
    void executeJob(job)
      .catch((e) => {
        job.status = "error";
        job.error = e instanceof Error ? e.message : "批量导入任务执行失败";
      })
      .finally(() => {
        if (job.status === "running") job.status = "done";
        job.updatedAt = Date.now();
        s.running = false;
        scheduleKick();
      });
    return;
  }
}

async function executeJob(job: JobRecord): Promise<void> {
  const result = await runBulkImport(job.opts, (stats) => {
    job.processed = stats.processed;
    job.created = stats.created;
    job.failed = stats.failed;
    job.skipped = stats.skipped;
    job.details = stats.details;
    job.updatedAt = Date.now();
  });
  job.processed = result.created + result.failed;
  job.created = result.created;
  job.failed = result.failed;
  job.skipped = result.skipped;
  job.details = result.details;
  job.updatedAt = Date.now();
}

export function createBulkImportJob(opts: BulkImportRunOptions): {
  jobId: string;
  status: "queued";
  total: number;
  skipped: number;
} {
  const s = store();
  pruneJobs(s);
  const now = Date.now();
  const job: JobRecord = {
    id: `job-${now.toString(36)}-${crypto.randomBytes(4).toString("hex")}`,
    status: "queued",
    createdAt: now,
    updatedAt: now,
    total: opts.items.length,
    processed: 0,
    created: 0,
    skipped: opts.skippedDetails.length,
    failed: 0,
    details: [...opts.skippedDetails],
    opts,
  };
  s.jobs.set(job.id, job);
  s.queue.push(job.id);
  scheduleKick();
  return {
    jobId: job.id,
    status: "queued",
    total: job.total,
    skipped: job.skipped,
  };
}

export function getBulkImportJob(id: string): BulkImportJobSnapshot | null {
  const job = store().jobs.get(id);
  if (!job) return null;
  const collection = getCollection(job.opts.collection.id) ?? job.opts.collection;
  const snapshot: BulkImportJobSnapshot = {
    id: job.id,
    status: job.status,
    total: job.total,
    processed: job.processed,
    created: job.created,
    skipped: job.skipped,
    failed: job.failed,
    details: [...job.details],
    collection,
  };
  if (job.error) snapshot.error = job.error;
  return snapshot;
}
