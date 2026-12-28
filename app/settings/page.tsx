"use client";

import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { HARD_DAILY_CAP_SEC, ruleOf } from "@/lib/core";
import { ParentPinGate } from "@/components/parent-pin-gate";

const DAILY_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const ONCE_OPTIONS = [1, 2, 3, 5, 10, 15, 20];

export default function SettingsPage() {
  const {
    birthday,
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    paceOnly,
    settingsError,
    clearSettingsError,
    setDailyLimitMin,
    setOnceLimitMin,
    setPaceOnly,
  } = useBaby();

  const rule = ruleOf(zone);
  const dailyMin = Math.round(dailyLimitSec / 60);
  const onceMin = Math.round(onceLimitSec / 60);
  // 单次时长选项不超过当前分区档位上限，避免展示不可选的档位
  const onceOptions = ONCE_OPTIONS.filter((m) => m <= Math.floor(rule.onceSec / 60));

  return (
    <ParentPinGate>
    <main className="min-h-[100dvh] bg-[#FFF9F0] text-[#263238]">
      <div className="mx-auto w-full max-w-3xl lg:max-w-4xl px-5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3">
          <Link href="/" className="k-icon-btn" aria-label="返回首页">
            ←
          </Link>
          <div className="min-w-0">
            <h1 className="text-[28px] sm:text-[32px] font-bold leading-[1.2] text-[#263238]">
              家长中心
            </h1>
            <p className="mt-0.5 text-[14px] font-semibold text-[#9AA3AF]">
              家长设置 · 请勿让孩子单独操作
            </p>
          </div>
        </header>

        {settingsError && (
          <div className="mt-4 rounded-[20px] bg-[#FFF0F0] border border-[#FFD6D6] px-4 py-3 flex items-center gap-3">
            <span className="text-[20px] shrink-0" aria-hidden>
              ⚠️
            </span>
            <span className="flex-1 text-[15px] font-semibold text-[#C94A4A]">
              {settingsError}
            </span>
            <button
              onClick={clearSettingsError}
              className="w-12 h-12 -mr-2 rounded-full text-[#C94A4A] hover:bg-white/60 shrink-0 text-lg"
              aria-label="关闭错误提示"
            >
              ✕
            </button>
          </div>
        )}

        {/* 后台授权入口 */}
        <section className="kid-card mt-4 p-4 sm:p-5 flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[22px] shrink-0">
            🔒
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#263238]">
              后台管理
            </h2>
            <p className="mt-0.5 text-[14px] text-[#5B6470]">
              管理视频内容与设备凭证；忘记家长密码时可在此重置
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
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#263238]">
              宝宝生日
            </h2>
            <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#5B6470] truncate">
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
            <span className="w-12 h-12 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[22px] shrink-0">
              📅
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#263238]">
                每日观看时长
              </h2>
              <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#5B6470]">
                今天已看 {Math.floor(dailyUsedSec / 60)} 分钟 · 最高{" "}
                {HARD_DAILY_CAP_SEC / 60} 分钟
              </p>
            </div>
            <span className="k-tag shrink-0" style={{ background: "#E8F3FF", color: "#2F80ED" }}>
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
                  className={`h-[52px] rounded-[16px] text-[16px] font-semibold transition-all active:scale-95 ${
                    on
                      ? "bg-[#4DA8FF] text-white shadow-[0_6px_16px_rgba(77,168,255,0.28)]"
                      : "bg-[#F4F7FB] text-[#5B6470] hover:bg-[#E8F3FF]"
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
            <span className="w-12 h-12 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[22px] shrink-0">
              ⏱
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#263238]">
                单次观看时长
              </h2>
              <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#5B6470]">
                {zone}档默认 {rule.onceSec / 60} 分钟，最多不超过上限
              </p>
            </div>
            <span className="k-tag shrink-0" style={{ background: "#E8F3FF", color: "#2F80ED" }}>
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
                  className={`h-[52px] rounded-[16px] text-[16px] font-semibold transition-all active:scale-95 ${
                    on
                      ? "bg-[#4DA8FF] text-white shadow-[0_6px_16px_rgba(77,168,255,0.28)]"
                      : "bg-[#F4F7FB] text-[#5B6470] hover:bg-[#E8F3FF]"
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
          <span className="w-12 h-12 rounded-full bg-[#E6F8EE] flex items-center justify-center text-[22px] shrink-0">
            🐢
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#263238]">
              只看慢节奏
            </h2>
            <p className="mt-0.5 text-[14px] sm:text-[15px] text-[#5B6470]">
              仅显示「极慢 / 慢」的动画 · {paceOnly ? "已开启" : "已关闭"}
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
                paceOnly ? "bg-[#4DA8FF]" : "bg-[#DDE3EA]"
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

        <p className="mt-5 px-4 text-center text-[14px] leading-relaxed text-[#9AA3AF]">
          时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。
        </p>
      </div>
    </main>
    </ParentPinGate>
  );
}
