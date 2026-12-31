"use client";

import { useState } from "react";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { HARD_DAILY_CAP_SEC, ruleOf } from "@/lib/core";
import { ParentPinGate } from "@/components/parent-pin-gate";

const DAILY_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const ONCE_OPTIONS = [1, 2, 3, 5, 10, 15, 20, 25, 30];

export default function SettingsPage() {
  const {
    birthday,
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    paceOnly,
    blockExternalLinks,
    settingsError,
    clearSettingsError,
    setDailyLimitMin,
    setOnceLimitMin,
    setPaceOnly,
    setBlockExternalLinks,
  } = useBaby();

  const [aboutText, setAboutText] = useState("宝宝动画 · 点按检查最新客户端版本");
  const [hasLatest, setHasLatest] = useState(false);

  const checkLatest = async () => {
    setAboutText("正在检查最新版本…");
    setHasLatest(false);
    try {
      const res = await fetch("/api/app/releases", { cache: "no-store" });
      const json = await res.json();
      const android = json?.data?.android;
      const harmony = json?.data?.harmony;
      const parts = [
        android ? `安卓 v${android.versionName}` : "",
        harmony ? `鸿蒙 v${harmony.versionName}` : "",
      ].filter(Boolean);
      setAboutText(parts.length > 0 ? `最新客户端：${parts.join(" · ")}` : "暂无已发布客户端版本");
      setHasLatest(parts.length > 0);
    } catch {
      setAboutText("检查失败，请稍后重试");
    }
  };

  const rule = ruleOf(zone);
  const dailyMin = Math.round(dailyLimitSec / 60);
  const onceMin = Math.round(onceLimitSec / 60);
  // 单次时长选项不超过当前分区档位上限，避免展示不可选的档位
  const onceOptions = ONCE_OPTIONS.filter((m) => m <= Math.floor(rule.onceSec / 60));

  return (
    <ParentPinGate>
    <main className="min-h-[100dvh] bg-[#FFFCF6] text-[#51483F]">
      <div className="mx-auto w-full max-w-3xl lg:max-w-4xl px-5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3">
          <Link href="/" className="k-icon-btn" aria-label="返回首页">
            ←
          </Link>
          <div className="min-w-0">
            <h1 className="text-[26px] sm:text-[30px] font-bold leading-[1.2] text-[#51483F]">
              家长中心
            </h1>
            <p className="mt-1 text-[14px] font-semibold text-[#7E7163]">
              家长设置 · 请勿让孩子单独操作
            </p>
          </div>
        </header>

        {settingsError && (
          <div className="mt-4 rounded-[20px] bg-[#FBEFEA] border border-[#F5C6C6] px-4 py-3 flex items-center gap-3">
            <span className="text-[20px] shrink-0" aria-hidden>
              ⚠️
            </span>
            <span className="flex-1 text-[15px] font-semibold text-[#B0483D]">
              {settingsError}
            </span>
            <button
              onClick={clearSettingsError}
              className="k-icon-48 -mr-2 text-[#B0483D] hover:bg-white/60 text-lg"
              aria-label="关闭错误提示"
            >
              ✕
            </button>
          </div>
        )}

        {/* 后台授权入口 */}
        <section className="kid-card mt-4 p-4 sm:p-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[22px] shrink-0">
            🔒
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
              后台管理
            </h2>
            <p className="mt-0.5 text-[14px] text-[#6B5E52]">
              需后台授权密钥
            </p>
          </div>
          <Link
            href="/admin"
            className="k-btn k-btn-secondary k-btn-sm shrink-0 !px-4"
          >
            进入后台
          </Link>
        </section>

        {/* 宝宝生日 */}
        <section className="kid-card mt-3 sm:mt-4 p-4 sm:p-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#FFF4D6] flex items-center justify-center text-[22px] shrink-0">
            🎂
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
              宝宝生日
            </h2>
            <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#6B5E52] truncate">
              {birthday} · {age.years}岁{age.months}个月 · {zone}档
            </p>
          </div>
          <Link
            href="/birthday?from=settings"
            className="k-btn k-btn-secondary k-btn-sm shrink-0 !px-4"
          >
            修改
          </Link>
        </section>

        {/* 每日时长 */}
        <section className="kid-card mt-3 sm:mt-4 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[22px] shrink-0">
              📅
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
                每日观看时长
              </h2>
              <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#6B5E52]">
                今天已看 {Math.floor(dailyUsedSec / 60)} 分钟
              </p>
            </div>
            <span className="k-tag shrink-0" style={{ background: "#FFF1E0", color: "#A85710" }}>
              {dailyMin} 分钟
            </span>
          </div>
          <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 gap-2">
            {DAILY_OPTIONS.map((m) => {
              const on = dailyMin === m;
              return (
                <button
                  key={m}
                  onClick={() => setDailyLimitMin(m)}
                  aria-pressed={on}
                  className={`h-[52px] rounded-[16px] border text-[16px] font-semibold transition-all active:scale-95 ${
                    on
                      ? "bg-[#FFB879] text-[#51483F] border-transparent shadow-[0_6px_16px_rgba(255,150,60,0.3)]"
                      : "bg-[#FFFDF8] text-[#6B5E52] border-[#F0E9DF] hover:bg-[#FFF1E0]"
                  }`}
                >
                  {m}分
                </button>
              );
            })}
          </div>
        </section>

        {/* 单次时长 */}
        <section className="kid-card mt-3 sm:mt-4 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[22px] shrink-0">
              ⏱
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
                单次观看时长
              </h2>
              <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#6B5E52]">
                {zone}档默认 {rule.onceSec / 60} 分钟
              </p>
            </div>
            <span className="k-tag shrink-0" style={{ background: "#FFF1E0", color: "#A85710" }}>
              {onceMin} 分钟
            </span>
          </div>
          <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 gap-2">
            {onceOptions.map((m) => {
              const on = onceMin === m;
              return (
                <button
                  key={m}
                  onClick={() => setOnceLimitMin(m)}
                  aria-pressed={on}
                  className={`h-[52px] rounded-[16px] border text-[16px] font-semibold transition-all active:scale-95 ${
                    on
                      ? "bg-[#FFB879] text-[#51483F] border-transparent shadow-[0_6px_16px_rgba(255,150,60,0.3)]"
                      : "bg-[#FFFDF8] text-[#6B5E52] border-[#F0E9DF] hover:bg-[#FFF1E0]"
                  }`}
                >
                  {m}分
                </button>
              );
            })}
          </div>
        </section>

        {/* 慢节奏 */}
        <section className="kid-card mt-3 sm:mt-4 p-4 sm:p-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#EEF6E3] flex items-center justify-center text-[22px] shrink-0">
            🐢
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
              只看慢节奏
            </h2>
            <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#6B5E52]">
              {paceOnly ? "已开启" : "已关闭"}
            </p>
          </div>
          <button
            onClick={() => setPaceOnly(!paceOnly)}
            className="w-16 h-12 shrink-0 flex items-center justify-end"
            role="switch"
            aria-checked={paceOnly}
            aria-label="只看慢节奏"
          >
            <span
              className={`w-[60px] h-[36px] rounded-full p-1 flex items-center transition-colors ${
                paceOnly ? "bg-[#FFB879]" : "bg-[#EDE4D8]"
              }`}
            >
              <span
                className={`block w-7 h-7 rounded-full bg-white shadow transition-transform ${
                  paceOnly ? "translate-x-6" : ""
                }`}
              />
            </span>
          </button>
        </section>

        {/* 限制外部链接：禁止打开第三方平台内嵌页面 */}
        <section className="kid-card mt-3 sm:mt-4 p-4 sm:p-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#FFF4E5] flex items-center justify-center text-[22px] shrink-0">
            🔗
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
              限制外部链接
            </h2>
            <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#6B5E52]">
              {blockExternalLinks ? "已开启：仅播放已解析的原生视频" : "已关闭"}
            </p>
          </div>
          <button
            onClick={() => setBlockExternalLinks(!blockExternalLinks)}
            className="w-16 h-12 shrink-0 flex items-center justify-end"
            role="switch"
            aria-checked={blockExternalLinks}
            aria-label="限制外部链接"
          >
            <span
              className={`w-[60px] h-[36px] rounded-full p-1 flex items-center transition-colors ${
                blockExternalLinks ? "bg-[#FFB879]" : "bg-[#EDE4D8]"
              }`}
            >
              <span
                className={`block w-7 h-7 rounded-full bg-white shadow transition-transform ${
                  blockExternalLinks ? "translate-x-6" : ""
                }`}
              />
            </span>
          </button>
        </section>

        {/* 关于：点击主动获取最新客户端版本 */}
        <section
          onClick={checkLatest}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              checkLatest();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="关于并检查更新"
          className="kid-card mt-3 sm:mt-4 p-4 sm:p-5 flex items-center gap-3 cursor-pointer select-none"
        >
          <span className="w-12 h-12 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[22px] shrink-0">
            ℹ️
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#51483F]">
              关于
            </h2>
            <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#6B5E52] truncate">
              {aboutText}
            </p>
          </div>
          <span className="k-btn k-btn-secondary k-btn-sm shrink-0 !px-4">
            检查更新
          </span>
        </section>
        {hasLatest && (
          <Link href="/download" className="k-btn k-btn-primary mt-3 w-full">
            获取最新安装包
          </Link>
        )}

        <p className="mt-5 px-4 text-center text-[14px] leading-relaxed text-[#7E7163]">
          时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。
        </p>
      </div>
    </main>
    </ParentPinGate>
  );
}
