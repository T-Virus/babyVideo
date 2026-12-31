"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Collection, Episode } from "@/lib/data";
import { coverOf } from "@/lib/data";
import { episodeRanges } from "@/lib/core";
import { Cover } from "@/components/Cover";
import { Modal } from "@/components/modal";

/**
 * 抽屉式选集面板（V2 极简版）：
 * - 更多分集收进底部抽屉，分段区间沿用现有 episodeRanges（全部 / 1~10 / 11~20…）
 * - 每个分集是图像小卡片（真实封面回退链由 Cover 统一处理），整卡可点
 * - 分集数量、区间与可播状态完全来自现有合集 / 分集数据
 */
export function KidEpisodeSheet({
  open,
  onClose,
  collection,
  episodes,
  currentEpisodeId,
  initialRange = 0,
  onRangeChange,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  collection: Collection;
  episodes: Episode[];
  currentEpisodeId?: string;
  initialRange?: number;
  onRangeChange?: (index: number) => void;
  onPick?: (episode: Episode) => void;
}) {
  const router = useRouter();
  const ranges = useMemo(() => episodeRanges(episodes), [episodes]);
  const tabs = useMemo(() => ["全部", ...ranges.map((r) => r.label)], [ranges]);
  const [tab, setTab] = useState(initialRange);

  useEffect(() => {
    if (open) setTab(initialRange);
  }, [open, initialRange]);

  if (!open) return null;

  const safeTab = Math.min(Math.max(0, tab), ranges.length);
  const list = safeTab === 0 ? episodes : ranges[safeTab - 1].items;

  const pick = (ep: Episode) => {
    if (!ep.file || !ep.playable) return;
    onClose();
    if (onPick) onPick(ep);
    else router.push(`/player/${ep.id}`);
  };

  return (
    <Modal
      size="xl"
      align="bottom"
      zIndex={60}
      backdrop="bg-[#26362E]/60 backdrop-blur-[2px]"
      panelClassName="v-sheet-panel"
      textClassName="text-[#31433D]"
      contentClassName="flex flex-col flex-1 min-h-0 overflow-hidden !px-0 !py-0"
      hideHeader
      ariaLabel="选集"
      onClose={onClose}
    >
      <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
        <span className="v-sheet-grip" />
      </div>
      <div className="v-sheet-head">
        <h3>挑一个小故事</h3>
        <span className="v-sheet-count">共 {episodes.length} 集</span>
      </div>
      {tabs.length > 1 && (
        <div className="v-sheet-tabs" role="tablist" aria-label="分集区间">
          {tabs.map((label, idx) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={idx === safeTab}
              className={`v-sheet-tab ${idx === safeTab ? "on" : ""}`}
              onClick={() => {
                setTab(idx);
                onRangeChange?.(idx);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="v-sheet-list">
        {list.map((ep) => {
          const canPlay = Boolean(ep.file && ep.playable);
          const current = ep.id === currentEpisodeId;
          const spec = coverOf(collection, ep);
          return (
            <button
              key={ep.id}
              type="button"
              disabled={!canPlay}
              onClick={() => pick(ep)}
              className={`v-sheet-ep ${current ? "current" : ""}`}
              aria-current={current ? "true" : undefined}
              aria-label={`第 ${ep.no} 集 · ${ep.title}${
                current ? "，正在看" : canPlay ? "" : "，暂不可看"
              }`}
            >
              <span className="pic">
                <Cover
                  spec={spec}
                  orientation={ep.orientation || collection.orientation}
                  aspect="auto"
                  fit="cover"
                  className="v-fill"
                  emojiSize="text-[22px]"
                />
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <b>{ep.title}</b>
                <small>
                  第 {ep.no} 集{!canPlay ? " · 暂不可看" : ""}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" className="v-sheet-close" onClick={onClose}>
        关　闭
      </button>
    </Modal>
  );
}
