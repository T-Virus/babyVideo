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
import { apiJson, apiRequest } from "@/lib/client-api";
import { mergeRemoteProgress, type WatchProgressEntry } from "@/lib/watch-progress";

const DEFAULT_BIRTHDAY = "2023-06-01";

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

interface BabyProfile {
  birthday: string;
  birthdaySet: boolean;
  age: Age;
  zone: Zone;
  dailyUsedSec: number;
  dailyLimitSec: number;
  onceLimitSec: number;
  sessionUsedSec: number;
  paceOnly: boolean;
  blockExternalLinks: boolean;
  dailyLocked: boolean;
  remainDailySec: number;
  remainOnceSec: number;
  synced: boolean;
  settingsError: string;
  clearSettingsError: () => void;
  setBirthday: (d: string) => Promise<boolean>;
  firstTimeSetup: (d: string) => Promise<boolean>;
  setDailyLimitMin: (min: number) => void;
  setOnceLimitMin: (min: number) => void;
  setPaceOnly: (v: boolean) => void;
  setBlockExternalLinks: (v: boolean) => void;
  addUsage: (sec: number) => void;
  syncUsage: (usedSec: number, dayKey: string) => void;
  resetSession: () => void;
  newDayNotice: boolean;
  dismissNewDay: () => void;
}

interface ServerSettings {
  birthday: string;
  birthdaySet?: boolean;
  customDailySec: number | null;
  customOnceSec: number | null;
  paceOnly: boolean;
  blockExternalLinks?: boolean;
  dailyUsedSec: number;
  dayKey: string;
}

const BabyContext = createContext<BabyProfile | null>(null);

export function BabyProvider({ children }: { children: ReactNode }) {
  const [birthday, setBirthdayState] = useState<string>(DEFAULT_BIRTHDAY);
  const [birthdaySet, setBirthdaySet] = useState<boolean>(false);
  const [customDailySec, setCustomDailySec] = useState<number | null>(null);
  const [customOnceSec, setCustomOnceSec] = useState<number | null>(null);
  const [paceOnly, setPaceOnlyState] = useState(false);
  const [blockExternalLinks, setBlockExternalLinksState] = useState(false);
  const [dailyUsedSec, setDailyUsedSec] = useState<number>(0);
  const [sessionUsedSec, setSessionUsedSec] = useState<number>(0);
  const [effectiveDate, setEffectiveDate] = useState<string>(todayKey);
  const [newDayNotice, setNewDayNotice] = useState(false);
  const [synced, setSynced] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const dateRef = useRef(effectiveDate);
  const usageChainRef = useRef<Promise<void>>(Promise.resolve());

  const loadServer = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: ServerSettings;
        progress?: Record<string, WatchProgressEntry>;
      }>("/api/bootstrap");
      const settings = data.settings;
      setBirthdayState(settings.birthday);
      setBirthdaySet(Boolean(settings.birthdaySet));
      setCustomDailySec(settings.customDailySec);
      setCustomOnceSec(settings.customOnceSec);
      setPaceOnlyState(settings.paceOnly);
      setBlockExternalLinksState(Boolean(settings.blockExternalLinks));
      setDailyUsedSec(settings.dailyUsedSec);
      mergeRemoteProgress(data.progress);
      setEffectiveDate(settings.dayKey);
      dateRef.current = settings.dayKey;
      setSynced(true);
    } catch {
      /* 服务端暂不可用时沿用本地默认状态，不阻塞儿童端 */
    }
  }, []);

  // 从服务端拉取权威设置与今日用量（双端共用同一份配置）
  useEffect(() => {
    void loadServer();
  }, [loadServer]);

  // 使用中跨零点：计数归零、锁解除，不依赖定时任务
  useEffect(() => {
    const checkNewDay = () => {
      const today = todayKey();
      if (today === dateRef.current) return;
      dateRef.current = today;
      setEffectiveDate(today);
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

  // 写设置；失败时回滚到服务端真实值，避免界面与服务端不一致
  const patchServer = useCallback(
    async (patch: Record<string, unknown>): Promise<boolean> => {
      setSettingsError("");
      try {
        const s = await apiRequest<ServerSettings>("/api/settings", apiJson("PATCH", patch));
        setBirthdayState(s.birthday);
        setBirthdaySet(Boolean(s.birthdaySet));
        setCustomDailySec(s.customDailySec);
        setCustomOnceSec(s.customOnceSec);
        setPaceOnlyState(s.paceOnly);
        setBlockExternalLinksState(Boolean(s.blockExternalLinks));
        setDailyUsedSec(s.dailyUsedSec);
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "保存失败";
        setSettingsError(
          msg.includes("授权密钥")
            ? `${msg}：请先在 /admin 输入后台授权密钥`
            : `${msg}，已恢复服务端设置`
        );
        await loadServer();
        return false;
      }
    },
    [loadServer]
  );

  const setBirthday = useCallback(
    (d: string) => patchServer({ birthday: d }),
    [patchServer]
  );

  // 首启免授权设置生日：仅首次允许，之后修改生日走家长中心
  const firstTimeSetup = useCallback(async (d: string): Promise<boolean> => {
    setSettingsError("");
    try {
      const s = await apiRequest<ServerSettings>("/api/setup", apiJson("POST", { birthday: d }));
      setBirthdayState(s.birthday);
      setBirthdaySet(true);
      setCustomDailySec(s.customDailySec);
      setCustomOnceSec(s.customOnceSec);
      setPaceOnlyState(s.paceOnly);
      setBlockExternalLinksState(Boolean(s.blockExternalLinks));
      setDailyUsedSec(s.dailyUsedSec);
      return true;
    } catch (e) {
      setSettingsError(e instanceof Error ? e.message : "保存失败");
      return false;
    }
  }, []);

  const setDailyLimitMin = useCallback(
    (min: number) => {
      patchServer({ dailyLimitMin: min });
    },
    [patchServer]
  );

  const setOnceLimitMin = useCallback(
    (min: number) => {
      patchServer({ onceLimitMin: min });
    },
    [patchServer]
  );

  const setPaceOnly = useCallback(
    (v: boolean) => {
      patchServer({ paceOnly: v });
    },
    [patchServer]
  );

  const setBlockExternalLinks = useCallback(
    (v: boolean) => {
      patchServer({ blockExternalLinks: v });
    },
    [patchServer]
  );

  const addUsage = useCallback((sec: number) => {
    if (sec <= 0) return;
    setDailyUsedSec((prev) => prev + sec);
    setSessionUsedSec((prev) => prev + sec);
    const dayKey = dateRef.current;
    // 串行上报，避免并发响应乱序回退已看时长；keepalive 保证离开页面时最后一秒也能送达
    usageChainRef.current = usageChainRef.current.then(async () => {
      try {
        const res = await apiRequest<{ usedSec: number; dayKey?: string }>(
          "/api/usage",
          { ...apiJson("POST", { sec, dayKey }), keepalive: true }
        );
        if (res.dayKey && res.dayKey === dateRef.current) {
          setDailyUsedSec((prev) => Math.max(prev, res.usedSec));
        }
      } catch {
        /* 网络抖动不中断播放计时 */
      }
    });
  }, []);

  // 以服务端权威闸门回执校正本地已看时长，避免多端共享额度时少计
  const syncUsage = useCallback((usedSec: number, dayKey: string) => {
    if (dayKey !== dateRef.current || usedSec <= 0) return;
    setDailyUsedSec((prev) => Math.max(prev, usedSec));
  }, []);

  const resetSession = useCallback(() => setSessionUsedSec(0), []);
  const dismissNewDay = useCallback(() => setNewDayNotice(false), []);
  const clearSettingsError = useCallback(() => setSettingsError(""), []);

  const profile = useMemo<BabyProfile>(
    () => ({
      birthday,
      birthdaySet,
      age,
      zone,
      dailyUsedSec,
      dailyLimitSec,
      onceLimitSec,
      sessionUsedSec,
      paceOnly,
      blockExternalLinks,
      dailyLocked: isDailyLocked(dailyUsedSec, dailyLimitSec),
      remainDailySec: Math.max(0, dailyLimitSec - dailyUsedSec),
      remainOnceSec: Math.max(0, onceLimitSec - sessionUsedSec),
      synced,
      settingsError,
      clearSettingsError,
      setBirthday,
      firstTimeSetup,
      setDailyLimitMin,
      setOnceLimitMin,
      setPaceOnly,
      setBlockExternalLinks,
      addUsage,
      syncUsage,
      resetSession,
      newDayNotice,
      dismissNewDay,
    }),
    [
      birthday,
      birthdaySet,
      age,
      zone,
      dailyUsedSec,
      dailyLimitSec,
      onceLimitSec,
      sessionUsedSec,
      paceOnly,
      blockExternalLinks,
      synced,
      settingsError,
      clearSettingsError,
      setBirthday,
      firstTimeSetup,
      setDailyLimitMin,
      setOnceLimitMin,
      setPaceOnly,
      setBlockExternalLinks,
      addUsage,
      syncUsage,
      resetSession,
      newDayNotice,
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
