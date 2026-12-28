"use client";

import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { HARD_DAILY_CAP_SEC, ruleOf } from "@/lib/core";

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
    <main className="min-h-screen bg-[#fdf7ef] px-3 sm:px-6 py-3 sm:py-6 max-w-2xl mx-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3 mb-4 sm:mb-6">
        <Link
          href="/"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white flex items-center justify-center text-xl sm:text-2xl font-bold shrink-0"
          aria-label="返回首页"
        >
          ←
        </Link>
        <h1 className="text-xl sm:text-3xl font-extrabold">设置</h1>
      </header>

      {settingsError && (
        <div className="mb-3 sm:mb-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-rose-600">{settingsError}</span>
          <button onClick={clearSettingsError} className="text-rose-400 font-bold text-sm">
            ×
          </button>
        </div>
      )}

      {/* 宝宝生日 */}
      <section className="kid-card bg-white p-4 sm:p-6 mb-3 sm:mb-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-extrabold text-base sm:text-lg">🎂 宝宝生日</h2>
            <p className="text-xs sm:text-sm text-gray-400 mt-1 truncate">
              {birthday} · {age.years}岁{age.months}个月 · {zone}档
            </p>
          </div>
          <Link
            href="/birthday?from=settings"
            className="px-4 py-2.5 rounded-xl bg-orange-50 text-orange-500 font-bold text-sm sm:text-base hover:bg-orange-100 shrink-0"
          >
            修改
          </Link>
        </div>
      </section>

      {/* 每日时长 */}
      <section className="kid-card bg-white p-4 sm:p-6 mb-3 sm:mb-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-extrabold text-base sm:text-xl">📅 每日观看时长</h2>
          <span className="text-orange-500 font-extrabold text-sm sm:text-base">{dailyMin} 分钟</span>
        </div>
        <p className="text-[11px] sm:text-xs text-gray-400 mb-3">
          今天已看 {Math.floor(dailyUsedSec / 60)} 分钟 · 最高 {HARD_DAILY_CAP_SEC / 60} 分钟
        </p>
        <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-2">
          {DAILY_OPTIONS.map((m) => (
            <button
              key={m}
              onClick={() => setDailyLimitMin(m)}
              className={`py-2.5 sm:px-4 rounded-xl text-sm sm:text-base font-bold transition ${
                dailyMin === m
                  ? "bg-orange-400 text-white"
                  : "bg-gray-100 text-gray-500 hover:bg-gray-200"
              }`}
            >
              {m}分
            </button>
          ))}
        </div>
      </section>

      {/* 单次时长 */}
      <section className="kid-card bg-white p-4 sm:p-6 mb-3 sm:mb-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-extrabold text-base sm:text-xl">⏱ 单次观看时长</h2>
          <span className="text-blue-500 font-extrabold text-sm sm:text-base">{onceMin} 分钟</span>
        </div>
        <p className="text-[11px] sm:text-xs text-gray-400 mb-3">
          {zone}档默认 {rule.onceSec / 60} 分钟，最多不超过上限
        </p>
        <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-2">
          {onceOptions.map((m) => (
            <button
              key={m}
              onClick={() => setOnceLimitMin(m)}
              className={`py-2.5 sm:px-4 rounded-xl text-sm sm:text-base font-bold transition ${
                onceMin === m
                  ? "bg-blue-400 text-white"
                  : "bg-gray-100 text-gray-500 hover:bg-gray-200"
              }`}
            >
              {m}分
            </button>
          ))}
        </div>
      </section>

      {/* 慢节奏 */}
      <section className="kid-card bg-white p-4 sm:p-6 mb-3 sm:mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-extrabold text-base sm:text-xl">🐢 只看慢节奏</h2>
            <p className="text-xs text-gray-400 mt-1">仅显示「极慢 / 慢」的动画</p>
          </div>
          <button
            onClick={() => setPaceOnly(!paceOnly)}
            className={`w-14 h-8 rounded-full p-1 transition-colors ${
              paceOnly ? "bg-emerald-400" : "bg-gray-200"
            }`}
            aria-label="只看慢节奏"
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white transition-transform ${
                paceOnly ? "translate-x-6" : ""
              }`}
            />
          </button>
        </div>
      </section>

      <p className="text-xs text-gray-400 text-center px-4 leading-relaxed">
        时长调小后不会补回，也不会退回已看时长；每天 0 点自动重新开始。
      </p>
    </main>
  );
}
