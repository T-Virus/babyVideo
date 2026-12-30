"use client";

import { useEffect, useMemo, useState } from "react";

// 纯净化内嵌播放：只渲染平台播放器的视频区域
// - iframe 禁止指针交互（pointer-events:none），父容器负责播放/暂停
// - sandbox 禁止弹窗、顶层跳转、表单，避免跳转到平台页面
// - 统一开启 autoplay 并关闭相关视频/弹幕等平台附加值
// - 平台标题、水印、分享入口等角标区域用遮罩覆盖，不展示任何平台内容

export function withEmbedAutoplay(url: string, playing: boolean): string {
  try {
    const u = new URL(url);
    u.searchParams.set("autoplay", playing ? "1" : "0");
    const host = u.hostname.toLowerCase();
    if (host.includes("youtube")) {
      u.searchParams.set("rel", "0");
      u.searchParams.set("modestbranding", "1");
      u.searchParams.set("iv_load_policy", "3");
      u.searchParams.set("controls", "0");
      u.searchParams.set("disablekb", "1");
      u.searchParams.set("playsinline", "1");
      u.searchParams.set("fs", "1");
    }
    if (host.includes("bilibili")) {
      u.searchParams.set("danmaku", "0");
      u.searchParams.set("high_quality", "1");
    }
    return u.toString();
  } catch {
    return url;
  }
}

export function CleanEmbed({
  url,
  platform,
  playing,
  poster,
  title,
  rounded = "",
  className = "",
}: {
  url: string;
  platform?: string;
  playing: boolean;
  poster?: string;
  title?: string;
  rounded?: string;
  className?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setLoaded(false);
  }, [url, playing]);

  const src = useMemo(() => withEmbedAutoplay(url, playing), [url, playing]);
  // YouTube 支持 controls=0 纯净模式；其余平台播放器自带底栏/标题，用上下遮罩整条盖住
  const strictMask = Boolean(platform && platform !== "youtube");

  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-[#141A21] ${rounded} ${className}`}
    >
      {poster && !playing && (
        <img
          src={poster}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
      )}
      {playing ? (
        <>
          <iframe
            key={src}
            src={src}
            title={title || "视频播放"}
            className="absolute inset-0 w-full h-full border-0 pointer-events-none"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            loading="eager"
            tabIndex={-1}
            onLoad={() => setLoaded(true)}
          />
          {!loaded && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#141A21]/85 text-white pointer-events-none">
              <span className="k-spinner" style={{ borderTopColor: "#2D8AE8" }} />
              <span className="text-[14px] font-semibold text-white/80">
                正在加载视频源…
              </span>
            </span>
          )}
        </>
      ) : poster ? null : (
        <span className="absolute inset-0 flex items-center justify-center text-[42px] text-white/35">
          ▶
        </span>
      )}
      {playing &&
        (strictMask ? (
          <>
            <span
              className="pointer-events-none absolute inset-x-0 top-0 h-11 bg-gradient-to-b from-[#141A21] via-[#141A21]/85 to-transparent"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#141A21] via-[#141A21]/85 to-transparent"
              aria-hidden
            />
          </>
        ) : (
          <>
            <span
              className="pointer-events-none absolute left-0 top-0 h-9 w-28 rounded-br-[14px] bg-[#141A21]"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute right-0 top-0 h-9 w-24 rounded-bl-[14px] bg-[#141A21]"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute bottom-0 right-0 h-9 w-24 rounded-tl-[14px] bg-[#141A21]"
              aria-hidden
            />
          </>
        ))}
    </div>
  );
}
