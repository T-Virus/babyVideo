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
  reloadKey?: number;
  onPlayBlocked?: () => void;
  onFatalError?: () => void;
}

export function SourceVideo({
  src,
  kind,
  fallbackSrc,
  videoRef,
  autoPlay = false,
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
    let activeSrc = src;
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

    const isHls =
      kind === "hls" ||
      /\.m3u8(?:[?#]|$)/i.test(src) ||
      /\.m3u8(?:[?#]|$)/i.test(fallbackSrc || "");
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
          const h = new Hls({ enableWorker: true });
          h.on(Hls.Events.MANIFEST_PARSED, () => tryPlay());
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

  return <video ref={setRef} playsInline preload="metadata" {...rest} />;
}
