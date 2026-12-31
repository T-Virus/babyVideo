"use client";

import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

// 统一 <video> 数据源：直链 / 服务端代理地址直接播放，HLS（.m3u8 或 videoKind=hls）自动使用 hls.js
// 播放控制仍由调用方通过 videoRef 操作，切换/重试通过 reloadKey 触发重新装载

interface SourceVideoProps
  extends Omit<React.VideoHTMLAttributes<HTMLVideoElement>, "src"> {
  src: string;
  kind?: string;
  /** 代理失败时的直连源（如允许 CORS 的 HLS CDN），由客户端网络直接拉取 */
  fallbackSrc?: string;
  videoRef?: RefObject<HTMLVideoElement | null>;
  autoPlay?: boolean;
  playbackRate?: number;
  reloadKey?: number;
  onPlayBlocked?: () => void;
  onFatalError?: () => void;
}

// 服务端代理地址默认没有扩展名：HLS 分集补上 /index.m3u8 别名，
// 让依赖后缀识别 HLS 的浏览器原生播放器（Safari 等）也能正常装载
function hlsProxyAlias(url: string): string {
  if (!url.startsWith("/api/video/") || /\.m3u8(?:[?#]|$)/i.test(url)) return url;
  const q = url.search(/[?#]/);
  const path = q >= 0 ? url.slice(0, q) : url;
  const suffix = q >= 0 ? url.slice(q) : "";
  return `${path}/index.m3u8${suffix}`;
}

export function SourceVideo({
  src,
  kind,
  fallbackSrc,
  videoRef,
  autoPlay = false,
  playbackRate = 1,
  reloadKey = 0,
  onPlayBlocked,
  onFatalError,
  ...rest
}: SourceVideoProps) {
  const innerRef = useRef<HTMLVideoElement | null>(null);
  const autoPlayRef = useRef(autoPlay);
  autoPlayRef.current = autoPlay;
  const cbRef = useRef({ onPlayBlocked, onFatalError });
  cbRef.current = { onPlayBlocked, onFatalError };

  const setRef = useCallback(
    (el: HTMLVideoElement | null) => {
      innerRef.current = el;
      if (videoRef) videoRef.current = el;
    },
    [videoRef]
  );

  useEffect(() => {
    const v = innerRef.current;
    if (!v) return;
    let destroyed = false;
    let destroyHls = () => {};
    const isHlsStream =
      kind === "hls" ||
      /\.m3u8(?:[?#]|$)/i.test(src) ||
      /\.m3u8(?:[?#]|$)/i.test(fallbackSrc || "");
    let activeSrc = isHlsStream ? hlsProxyAlias(src) : src;
    let fallbackUsed = false;

    // 服务端代理失败（如主机出口 IP 被上游 CDN 拒绝）时，改用客户端直连源
    const useFallback = (): boolean => {
      if (fallbackUsed || !fallbackSrc || activeSrc === fallbackSrc) return false;
      fallbackUsed = true;
      activeSrc = fallbackSrc;
      return true;
    };

    const onNativeError = (ev: Event) => {
      if (useFallback()) {
        ev.stopPropagation();
        v.src = activeSrc;
        v.load();
        tryPlay();
      }
    };
    v.addEventListener("error", onNativeError, true);

    const tryPlay = () => {
      if (!autoPlayRef.current) return;
      const p = v.play();
      if (p) {
        p.catch(() => {
          if (!destroyed) cbRef.current.onPlayBlocked?.();
        });
      }
    };

    const isHls = isHlsStream;
    if (isHls && !v.canPlayType("application/vnd.apple.mpegurl")) {
      import("hls.js")
        .then(({ default: Hls }) => {
          if (destroyed) return;
          if (!Hls.isSupported()) {
            v.src = activeSrc;
            v.load();
            tryPlay();
            return;
          }
          // 不让 hls.js 按 video 元素尺寸压低档位；代理层已定档到最高清，避免小屏发糊
          const h = new Hls({ enableWorker: true, capLevelToPlayerSize: false });
          h.on(
            Hls.Events.MANIFEST_PARSED,
            (_evt: unknown, data: { levels?: Array<{ bitrate?: number }> }) => {
              // 直连回退不经过服务端 master 定档，这里显式从最高码率档起播，
              // 与服务端「只保留最高清变体」策略保持一致，避免小屏/ABR 先选低档发糊
              const levels = data?.levels || [];
              if (levels.length > 1) {
                let best = 0;
                for (let i = 1; i < levels.length; i++) {
                  if ((levels[i].bitrate || 0) > (levels[best].bitrate || 0)) best = i;
                }
                if (best > 0) h.nextLevel = best;
              }
              tryPlay();
            }
          );
          h.on(Hls.Events.ERROR, (_evt: unknown, data: { fatal?: boolean }) => {
            if (data && data.fatal) {
              if (useFallback()) {
                h.loadSource(activeSrc);
                return;
              }
              cbRef.current.onFatalError?.();
            }
          });
          h.loadSource(activeSrc);
          h.attachMedia(v);
          destroyHls = () => h.destroy();
        })
        .catch(() => {
          if (destroyed) return;
          v.src = activeSrc;
          v.load();
          tryPlay();
        });
    } else {
      v.src = activeSrc;
      v.load();
      tryPlay();
    }

    return () => {
      destroyed = true;
      v.removeEventListener("error", onNativeError, true);
      destroyHls();
    };
  }, [src, kind, fallbackSrc, reloadKey]);

  useEffect(() => {
    if (innerRef.current) innerRef.current.playbackRate = playbackRate;
  }, [playbackRate]);

  return <video ref={setRef} playsInline preload="metadata" {...rest} />;
}
