"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** 统一弹窗：只能通过按钮（✕ / 取消 / 完成等）关闭，点击空白处或按 Esc 不会取消 */
export type ModalFooterConfig = {
  label: string;
  err?: ReactNode;
  onSubmit: () => void;
  busy?: boolean;
  cancelLabel?: string;
  submitClassName?: string;
};

const SIZE_CLS = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
} as const;

const ALIGN_CLS = {
  center: "items-center justify-center p-4",
  bottom: "items-end sm:items-center justify-center p-0 sm:p-4",
} as const;

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = "lg",
  align = "center",
  zIndex = 30,
  backdrop = "bg-slate-900/50 backdrop-blur-[2px]",
  panelClassName = "rounded-2xl max-h-[94dvh]",
  contentClassName = "px-4 sm:px-6 py-5 overflow-y-auto flex-1",
  textClassName = "",
  showClose = true,
  closeAriaLabel = "关闭",
  ariaLabel,
  ariaLabelledBy,
  hideHeader = false,
  headerExtra,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** 仅由弹窗内的按钮调用，遮罩点击与 Esc 都不会触发 */
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode | ModalFooterConfig;
  size?: keyof typeof SIZE_CLS;
  align?: keyof typeof ALIGN_CLS;
  zIndex?: number;
  backdrop?: string;
  panelClassName?: string;
  contentClassName?: string;
  textClassName?: string;
  showClose?: boolean;
  closeAriaLabel?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  hideHeader?: boolean;
  headerExtra?: ReactNode;
}) {
  const cfg =
    footer && typeof footer === "object" && "onSubmit" in footer
      ? (footer as ModalFooterConfig)
      : null;

  const content = (
    <div
      className={`fixed inset-0 ${backdrop} flex ${ALIGN_CLS[align]} ${textClassName}`}
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <div
        className={`bg-white w-full ${SIZE_CLS[size]} flex flex-col animate-pop overflow-hidden ${panelClassName}`}
      >
        {!hideHeader && (title || subtitle || showClose || headerExtra) && (
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 gap-3">
            <div className="min-w-0">
              {title && (
                <h3 className="text-lg font-extrabold text-slate-800">{title}</h3>
              )}
              {subtitle && (
                <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerExtra}
              {showClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold text-sm"
                  aria-label={closeAriaLabel}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )}

        <div className={contentClassName}>{children}</div>

        {cfg && (
          <div className="px-4 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="text-xs text-red-500 font-bold flex-1 min-w-[140px]">
              {cfg.err}
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-xl border border-slate-200 bg-white text-slate-500 text-sm font-bold hover:bg-slate-50 transition"
              >
                {cfg.cancelLabel || "取消"}
              </button>
              <button
                type="button"
                onClick={cfg.onSubmit}
                disabled={cfg.busy}
                className={
                  cfg.submitClassName ||
                  "h-10 px-6 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
                }
              >
                {cfg.busy ? "处理中…" : cfg.label}
              </button>
            </div>
          </div>
        )}
        {footer && !cfg && (footer as ReactNode)}
      </div>
    </div>
  );

  // Portal 挂到 body，避免父级 transform 影响 fixed 定位与层级
  if (typeof document === "undefined") return null;
  return createPortal(content, document.body);
}
