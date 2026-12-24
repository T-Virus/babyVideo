"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  computeAge,
  zoneOf,
  ruleOf,
  clampDailyLimit,
  clampOnceLimit,
  isDailyLocked,
  type Age,
  type Zone,
} from "@/lib/core";

const DEFAULT_BIRTHDAY = "2023-06-01";
// 演示数据：今日已看 12 分钟（仅首次进入时注入，用于展示进度条与剩余时长）
const DEMO_INITIAL_USED_SEC = 12 * 60;

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

interface BabyProfile {
  birthday: string;
  age: Age;
  zone: Zone;
  dailyUsedSec: number;
  dailyLimitSec: number;
  onceLimitSec: number;
  sessionUsedSec: number;
  paceOnly: boolean;
  dailyLocked: boolean;
  remainDailySec: number;
  remainOnceSec: number;
  setBirthday: (d: string) => void;
  setDailyLimitMin: (min: number) => void;
  setOnceLimitMin: (min: number) => void;
  setPaceOnly: (v: boolean) => void;
  addUsage: (sec: number) => void;
  resetSession: () => void;
  newDayNotice: boolean;
  dismissNewDay: () => void;
}

const BabyContext = createContext<BabyProfile | null>(null);

export function BabyProvider({ children }: { children: ReactNode }) {
  const [birthday, setBirthdayState] = useState<string>(DEFAULT_BIRTHDAY);
  const [customDailySec, setCustomDailySec] = useState<number | null>(null);
  const [customOnceSec, setCustomOnceSec] = useState<number | null>(null);
  const [paceOnly, setPaceOnlyState] = useState(false);
  const [dailyUsedSec, setDailyUsedSec] = useState<number>(DEMO_INITIAL_USED_SEC);
  const [sessionUsedSec, setSessionUsedSec] = useState<number>(0);
  const [effectiveDate, setEffectiveDate] = useState<string>(todayKey);
  const [newDayNotice, setNewDayNotice] = useState(false);
  const dateRef = useRef(effectiveDate);

  // 读取本地存储；按自然日键隔离，并用 ageCache 做时间回拨单调保护
  useEffect(() => {
    const today = todayKey();
    const cached = localStorage.getItem("baby.ageCache.date");
    if (!cached || today >= cached) {
      localStorage.setItem("baby.ageCache.date", today);
      setEffectiveDate(today);
      dateRef.current = today;
    } else {
      // 系统时间被改回过去：沿用缓存日期，分区不降级
      setEffectiveDate(cached);
      dateRef.current = cached;
    }

    const savedBirth = localStorage.getItem("baby.birthday");
    if (savedBirth) setBirthdayState(savedBirth);

    const d = Number(localStorage.getItem("baby.limits.dailySec"));
    if (d > 0) setCustomDailySec(d);
    const o = Number(localStorage.getItem("baby.limits.onceSec"));
    if (o > 0) setCustomOnceSec(o);
    setPaceOnlyState(localStorage.getItem("baby.settings.paceOnly") === "true");

    const raw = localStorage.getItem(`baby.daily_usage.${today}.usedSec`);
    const used = Number(raw);
    if (raw !== null && Number.isFinite(used) && used >= 0) {
      setDailyUsedSec(used);
    } else {
      localStorage.setItem(
        `baby.daily_usage.${today}.usedSec`,
        String(DEMO_INITIAL_USED_SEC)
      );
      setDailyUsedSec(DEMO_INITIAL_USED_SEC);
    }
  }, []);

  // 使用中跨零点：计数归零、锁解除，不依赖定时任务
  useEffect(() => {
    const checkNewDay = () => {
      const today = todayKey();
      if (today === dateRef.current) return;
      const cached = localStorage.getItem("baby.ageCache.date");
      const eff = cached && today < cached ? cached : today;
      dateRef.current = eff;
      localStorage.setItem(`baby.daily_usage.${today}.usedSec`, "0");
      localStorage.setItem("baby.ageCache.date", eff);
      setEffectiveDate(eff);
      setDailyUsedSec(0);
      setSessionUsedSec(0);
      setNewDayNotice(true);
    };
    const id = setInterval(checkNewDay, 30_000);
    document.addEventListener("visibilitychange", checkNewDay);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", checkNewDay);
    };
  }, []);

  const age = useMemo(
    () => computeAge(birthday, new Date(`${effectiveDate}T12:00:00`)),
    [birthday, effectiveDate]
  );
  const zone = useMemo(() => zoneOf(age), [age]);

  const dailyLimitSec = clampDailyLimit(customDailySec ?? ruleOf(zone).dailySec);
  const onceLimitSec = clampOnceLimit(customOnceSec ?? ruleOf(zone).onceSec, zone);

  const setBirthday = useCallback((d: string) => {
    setBirthdayState(d);
    localStorage.setItem("baby.birthday", d);
  }, []);

  const setDailyLimitMin = useCallback(
    (min: number) => {
      const sec = clampDailyLimit(min * 60);
      setCustomDailySec(sec);
      localStorage.setItem("baby.limits.dailySec", String(sec));
    },
    []
  );

  const setOnceLimitMin = useCallback(
    (min: number) => {
      const sec = clampOnceLimit(min * 60, zone);
      setCustomOnceSec(sec);
      localStorage.setItem("baby.limits.onceSec", String(sec));
    },
    [zone]
  );

  const setPaceOnly = useCallback((v: boolean) => {
    setPaceOnlyState(v);
    localStorage.setItem("baby.settings.paceOnly", String(v));
  }, []);

  const addUsage = useCallback((sec: number) => {
    if (sec <= 0) return;
    setDailyUsedSec((prev) => {
      const next = prev + sec;
      localStorage.setItem(`baby.daily_usage.${todayKey()}.usedSec`, String(next));
      return next;
    });
    setSessionUsedSec((prev) => prev + sec);
  }, []);

  const resetSession = useCallback(() => setSessionUsedSec(0), []);
  const dismissNewDay = useCallback(() => setNewDayNotice(false), []);

  const profile = useMemo<BabyProfile>(
    () => ({
      birthday,
      age,
      zone,
      dailyUsedSec,
      dailyLimitSec,
      onceLimitSec,
      sessionUsedSec,
      paceOnly,
      dailyLocked: isDailyLocked(dailyUsedSec, dailyLimitSec),
      remainDailySec: Math.max(0, dailyLimitSec - dailyUsedSec),
      remainOnceSec: Math.max(0, onceLimitSec - sessionUsedSec),
      setBirthday,
      setDailyLimitMin,
      setOnceLimitMin,
      setPaceOnly,
      addUsage,
      resetSession,
      newDayNotice,
      dismissNewDay,
    }),
    [
      birthday,
      age,
      zone,
      dailyUsedSec,
      dailyLimitSec,
      onceLimitSec,
      sessionUsedSec,
      paceOnly,
      newDayNotice,
      setBirthday,
      setDailyLimitMin,
      setOnceLimitMin,
      setPaceOnly,
      addUsage,
      resetSession,
      dismissNewDay,
    ]
  );

  return (
    <BabyContext.Provider value={profile}>{children}</BabyContext.Provider>
  );
}

export function useBaby(): BabyProfile {
  const ctx = useContext(BabyContext);
  if (!ctx) throw new Error("useBaby 必须在 BabyProvider 内使用");
  return ctx;
}
