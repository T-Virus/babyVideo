"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** 逻辑画布尺寸（与 prototype/index.html 完全一致） */
export const STAGE_W = 1536;
export const STAGE_H = 1024;

/** 舞台内 Toast：任意位置调用 kidToast("文案") */
export function kidToast(text: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("kp-toast", { detail: { text } }));
}

/**
 * 原型舞台：1536×1024 逻辑画布，按窗口等比缩放并绝对居中。
 * 根节点 .kp-root 提供全部原型设计令牌与样式作用域（app/kid-proto.css）。
 */
export default function KidStage({
  children,
  fullBleed = false,
}: {
  children: ReactNode;
  /** 播放页在手机 / 平板横屏时铺满视口，由 CSS 取消舞台缩放（见 kid-proto.css 横屏播放页样式） */
  fullBleed?: boolean;
}) {
  const [scale, setScale] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const fit = () => {
      // 舞台四周留出呼吸边距（随窗口短边自适应 12~32px），避免贴住浏览器边缘
      const minSide = Math.min(window.innerWidth, window.innerHeight);
      const pad = Math.max(12, Math.min(32, minSide * 0.03));
      const availW = Math.max(1, window.innerWidth - pad * 2);
      const availH = Math.max(1, window.innerHeight - pad * 2);
      const s = Math.min(availW / STAGE_W, availH / STAGE_H);
      setScale(Number.isFinite(s) && s > 0 ? s : 1);
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
    };
  }, []);

  useEffect(() => {
    const onToast = (e: Event) => {
      const text = (e as CustomEvent<{ text: string }>).detail?.text;
      if (!text) return;
      setToast(text);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setToast(null), 1900);
    };
    window.addEventListener("kp-toast", onToast);
    return () => {
      window.removeEventListener("kp-toast", onToast);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className={`kp-root${fullBleed ? " kp-fullbleed" : ""}`}>
      <div className="kp-viewport">
        <div
          className="kp-holder"
          style={{ width: STAGE_W * scale, height: STAGE_H * scale }}
        >
          <div className="kp-stage" style={{ transform: `scale(${scale})` }}>
            {children}
            {toast && <div className="kp-toast">{toast}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
