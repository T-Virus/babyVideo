"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { useContent } from "@/lib/content-context";
import { ruleOf, visibleCollection, type GateContext } from "@/lib/core";
import { Cover } from "@/components/Cover";
import { ParentPinGate } from "@/components/parent-pin-gate";
import { apiRequest } from "@/lib/client-api";
import {
  PLAYBACK_SPEEDS,
  type PlaybackManifest,
} from "@/lib/playback-manifest";
import {
  getAutoNext,
  getPlayerQuality,
  getPlayerSpeed,
  setAutoNext,
  setPlayerQuality,
  setPlayerSpeed,
} from "@/lib/watch-progress";

const DAILY_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const ONCE_OPTIONS = [1, 2, 3, 5, 10, 15, 20, 25, 30];
const DEFAULT_QUALITY = { id: "auto", label: "自动" };

/**
 * 家长设置（V2 极简版）：全部复杂操作收进 PIN 保护的家庭区域。
 * 生日 / 时长 / 慢节奏 / 外链 / 自动连播 / 清晰度 / 倍速 / 家长搜索 / 后台与版本，
 * 数据保存沿用现有 API 与本地偏好存储，不新造存储。
 */
export default function SettingsPage() {
  const {
    birthday,
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    blockExternalLinks,
    settingsError,
    clearSettingsError,
    setDailyLimitMin,
    setOnceLimitMin,
    setPaceOnly,
    setBlockExternalLinks,
  } = useBaby();
  const { collections, episodes, episodesOf } = useContent();

  const [aboutText, setAboutText] = useState("宝宝动画 · 点按检查最新客户端版本");
  const [hasLatest, setHasLatest] = useState(false);

  // 本地播放偏好（与播放页读写同一份 localStorage 键）
  const [autoNext, setAutoNextState] = useState(true);
  const [qualityId, setQualityId] = useState("auto");
  const [qualityOptions, setQualityOptions] = useState<
    { id: string; label: string }[]
  >([DEFAULT_QUALITY]);
  const [speed, setSpeed] = useState(1);

  // 家长搜索
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  // 轻量保存反馈
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 1800);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  useEffect(() => {
    setAutoNextState(getAutoNext());
    setQualityId(getPlayerQuality());
    setSpeed(getPlayerSpeed());
  }, []);

  // 清晰度选项以当前片源 HLS 清单实际返回的档位为准
  const sampleEp = useMemo(
    () => episodes.find((e) => e.file && e.playable),
    [episodes]
  );
  useEffect(() => {
    if (!sampleEp?.id) {
      setQualityOptions([DEFAULT_QUALITY]);
      return;
    }
    let cancelled = false;
    apiRequest<PlaybackManifest>(
      `/api/video/manifest/${encodeURIComponent(sampleEp.id)}`
    )
      .then((m) => {
        if (cancelled) return;
        const qs = m.sources[0]?.qualities ?? [];
        const opts = [
          DEFAULT_QUALITY,
          ...qs
            .filter((q) => q.id !== "auto")
            .map((q) => ({ id: q.id, label: q.label })),
        ];
        setQualityOptions(opts);
      })
      .catch(() => {
        if (!cancelled) setQualityOptions([DEFAULT_QUALITY]);
      });
    return () => {
      cancelled = true;
    };
  }, [sampleEp?.id]);

  const effectiveQuality = qualityOptions.some((o) => o.id === qualityId)
    ? qualityId
    : "auto";

  const dailyMin = Math.round(dailyLimitSec / 60);
  const onceMin = Math.round(onceLimitSec / 60);
  const rule = ruleOf(zone);
  // 单次时长选项不超过当前分区档位上限，避免展示不可选的档位
  const onceOptions = ONCE_OPTIONS.filter(
    (m) => m <= Math.floor(rule.onceSec / 60)
  );

  const gateCtx: GateContext = {
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked: dailyUsedSec >= dailyLimitSec,
    paceOnly,
    blockExternalLinks,
  };
  const searchResults = searchTerm
    ? collections.filter(
        (c) => visibleCollection(c, gateCtx) && c.title.includes(searchTerm)
      )
    : [];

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
      setAboutText(
        parts.length > 0 ? `最新客户端：${parts.join(" · ")}` : "暂无已发布客户端版本"
      );
      setHasLatest(parts.length > 0);
    } catch {
      setAboutText("检查失败，请稍后重试");
    }
  };

  const pickDaily = (m: number) => {
    setDailyLimitMin(m);
    showToast(`每日观看时长已设为 ${m} 分钟`);
  };
  const pickOnce = (m: number) => {
    setOnceLimitMin(m);
    showToast(`单次观看时长已设为 ${m} 分钟`);
  };
  const togglePace = () => {
    const v = !paceOnly;
    setPaceOnly(v);
    showToast(v ? "已开启只看慢节奏动画" : "已关闭慢节奏过滤");
  };
  const toggleExternal = () => {
    const v = !blockExternalLinks;
    setBlockExternalLinks(v);
    showToast(v ? "已开启外部链接限制" : "已关闭外部链接限制");
  };
  const toggleAutoNext = () => {
    const v = !autoNext;
    setAutoNextState(v);
    setAutoNext(v);
    showToast(v ? "已开启自动播放下一集" : "已关闭自动播放下一集");
  };
  const pickQuality = (id: string, label: string) => {
    setQualityId(id);
    setPlayerQuality(id);
    showToast(`画面清晰度已设为「${label}」`);
  };
  const pickSpeed = (v: number) => {
    setSpeed(v);
    setPlayerSpeed(v);
    showToast(`播放速度已设为 ${v}x`);
  };

  return (
    <ParentPinGate>
      <main className="min-h-[100dvh] bg-[#FFF9EF] text-[#31433D]">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 pt-4 sm:pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <header className="flex items-center gap-3">
            <Link href="/" className="v-back" aria-label="返回首页">
              ‹
            </Link>
            <div className="min-w-0">
              <h1 className="text-[24px] sm:text-[28px] font-extrabold leading-[1.2] text-[#31433D]">
                家长设置
              </h1>
              <p className="mt-1 text-[13px] font-semibold text-[#5F7068]">
                宝宝的观看与内容管理
              </p>
            </div>
          </header>

          {settingsError && (
            <div className="mt-4 rounded-[18px] bg-[#FCEEEA] border border-[#F2C9C2] px-4 py-3 flex items-center gap-3">
              <span className="text-[18px] shrink-0" aria-hidden>
                ⚠️
              </span>
              <span className="flex-1 text-[14px] font-semibold text-[#A8453C]">
                {settingsError}
              </span>
              <button
                type="button"
                onClick={clearSettingsError}
                className="k-icon-48 -mr-2 text-[#A8453C] hover:bg-white/60 text-lg"
                aria-label="关闭错误提示"
              >
                ✕
              </button>
            </div>
          )}

          {/* 宝宝资料 */}
          <section className="kid-card mt-4 p-4 sm:p-5 flex items-center gap-3">
            <span className="w-12 h-12 rounded-[18px] bg-[#FFF1CF] flex items-center justify-center text-[26px] shrink-0">
              👶
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-[17px] sm:text-[19px] font-bold text-[#31433D]">
                宝宝 · {age.years} 岁 {age.months} 个月
              </h2>
              <p className="mt-0.5 text-[13px] sm:text-[14px] text-[#4F625B] font-semibold truncate">
                生日 {birthday} · {zone}档
              </p>
            </div>
            <Link
              href="/birthday?from=settings"
              className="k-btn k-btn-secondary k-btn-sm shrink-0 !px-4"
            >
              修改生日
            </Link>
          </section>

          {/* 每天看多久 */}
          <SettingSection
            icon="📅"
            iconBg="#FFE9DC"
            title="每天看多久"
            desc={`今天已看 ${Math.floor(dailyUsedSec / 60)} 分钟`}
            value={`${dailyMin} 分钟`}
          >
            <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 gap-2">
              {DAILY_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => pickDaily(m)}
                  aria-pressed={dailyMin === m}
                  className={`v-chip ${dailyMin === m ? "on" : ""}`}
                >
                  {m} 分钟
                </button>
              ))}
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-[#5F7068] font-medium">
              每天 0 点自动重置，最高不超过 60 分钟；调小后不会补回已看时长。
            </p>
          </SettingSection>

          {/* 每次看多久 */}
          <SettingSection
            icon="⏱"
            iconBg="#FFE9DC"
            title="每次看多久"
            desc={`${zone}档默认 ${rule.onceSec / 60} 分钟`}
            value={`${onceMin} 分钟`}
          >
            <div className="mt-4 grid grid-cols-4 sm:grid-cols-6 gap-2">
              {onceOptions.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => pickOnce(m)}
                  aria-pressed={onceMin === m}
                  className={`v-chip ${onceMin === m ? "on" : ""}`}
                >
                  {m} 分钟
                </button>
              ))}
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-[#5F7068] font-medium">
              单次上限随宝宝年龄档自动限制；时间到后会进入休息提醒。
            </p>
          </SettingSection>

          {/* 播放与内容 */}
          <SettingSection icon="🧸" iconBg="#E4F1E3" title="播放与内容">
            <div className="mt-1">
              <SwitchRow
                title="只看慢节奏动画"
                desc="减少画面切换快的内容"
                checked={paceOnly}
                onChange={togglePace}
              />
              <SwitchRow
                title="限制外部链接"
                desc="避免误打开第三方页面，仅播放已解析的原生视频"
                checked={blockExternalLinks}
                onChange={toggleExternal}
              />
              <SwitchRow
                title="自动播放下一集"
                desc="一集结束后继续下一集"
                checked={autoNext}
                onChange={toggleAutoNext}
                last
              />
            </div>
          </SettingSection>

          {/* 画面与播放 */}
          <SettingSection icon="🎬" iconBg="#DCEFE4" title="画面与播放">
            <div className="mt-3">
              <div className="text-[14px] font-bold text-[#31433D]">
                画面清晰度
                <span className="ml-2 text-[12px] font-semibold text-[#5F7068]">
                  当前：{qualityOptions.find((o) => o.id === effectiveQuality)?.label ?? "自动"}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {qualityOptions.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => pickQuality(o.id, o.label)}
                    aria-pressed={effectiveQuality === o.id}
                    className={`v-chip ${effectiveQuality === o.id ? "on" : ""}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[12px] leading-relaxed text-[#5F7068] font-medium">
                {qualityOptions.length > 1
                  ? "清晰度选项来自当前视频源的播放清单，实际以视频源支持的档位为准。"
                  : "当前视频源只提供自动清晰度；播放时按视频源与网络自动选择。"}
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-[#EEE8DC]">
              <div className="text-[14px] font-bold text-[#31433D]">
                播放速度
                <span className="ml-2 text-[12px] font-semibold text-[#5F7068]">
                  当前：{speed}x
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {PLAYBACK_SPEEDS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => pickSpeed(v)}
                    aria-pressed={speed === v}
                    className={`v-chip ${speed === v ? "on" : ""}`}
                  >
                    {v}x
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[12px] leading-relaxed text-[#5F7068] font-medium">
                建议保持正常速度；部分平台内嵌视频不支持调整倍速。
              </p>
            </div>
          </SettingSection>

          {/* 家长帮忙找动画 */}
          <SettingSection icon="🔍" iconBg="#FFF1CF" title="家长帮忙找动画">
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setSearchTerm(searchInput.trim());
              }}
            >
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="输入动画名称"
                aria-label="按名称搜索动画"
                className="k-field flex-1 min-w-0 !min-h-[52px]"
              />
              <button
                type="submit"
                className="k-btn k-btn-primary shrink-0 !min-h-[52px] !px-5 !text-[15px]"
              >
                查找
              </button>
            </form>
            <p className="mt-2.5 text-[12px] leading-relaxed text-[#5F7068] font-medium">
              搜索只在家长区域使用，不把键盘和复杂筛选留给宝宝；结果只显示适合当前年龄档的合集。
            </p>
            {searchTerm && (
              <div className="mt-3">
                {searchResults.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {searchResults.map((c) => (
                      <Link
                        key={c.id}
                        href={`/collection/${c.id}`}
                        className="flex items-center gap-3 p-2 rounded-[18px] bg-[#FFF9EF] border border-[#EEE8DC] hover:bg-[#FFF3E6] transition-colors"
                      >
                        <span className="relative w-[64px] h-[48px] rounded-[12px] overflow-hidden shrink-0 bg-[#DCEFE4]">
                          <Cover
                            spec={c}
                            orientation={c.orientation}
                            aspect="auto"
                            fit="cover"
                            className="v-fill"
                            emojiSize="text-[24px]"
                          />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[14px] font-bold text-[#31433D] truncate">
                            {c.title}
                          </span>
                          <span className="block text-[12px] font-semibold text-[#5F7068] mt-0.5">
                            共 {episodesOf(c.id).length} 集
                          </span>
                        </span>
                        <span className="text-[13px] font-bold text-[#9E4F2E] shrink-0">
                          查看 ›
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] font-semibold text-[#4F625B] py-2">
                    没有找到「{searchTerm}」相关的动画
                  </p>
                )}
              </div>
            )}
          </SettingSection>

          {/* 后台与版本 */}
          <SettingSection icon="🛠" iconBg="#E9E1F7" title="后台与版本">
            <div className="mt-1">
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-[#31433D]">
                    后台管理
                  </div>
                  <div className="text-[12px] font-semibold text-[#5F7068] mt-0.5">
                    沿用现有后台授权流程
                  </div>
                </div>
                <Link
                  href="/admin"
                  className="k-btn k-btn-secondary k-btn-sm shrink-0 !px-4"
                >
                  进入后台
                </Link>
              </div>
              <div className="border-t border-[#EEE8DC] pt-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#31433D]">
                      版本检查
                    </div>
                    <div className="text-[12px] font-semibold text-[#5F7068] mt-0.5 truncate">
                      Android / Harmony 客户端
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void checkLatest()}
                    className="k-btn k-btn-secondary k-btn-sm shrink-0 !px-4"
                  >
                    检查
                  </button>
                </div>
                <p className="mt-2 text-[13px] font-semibold text-[#4F625B]">
                  {aboutText}
                </p>
                {hasLatest && (
                  <Link
                    href="/download"
                    className="k-btn k-btn-primary k-btn-block mt-3"
                  >
                    获取最新安装包
                  </Link>
                )}
              </div>
            </div>
          </SettingSection>

          <Link
            href="/"
            className="k-btn k-btn-primary k-btn-lg k-btn-block mt-4"
          >
            完成，返回宝宝模式
          </Link>
          <p className="mt-4 px-4 text-center text-[13px] leading-relaxed text-[#5F7068] font-medium">
            宝宝端只保留选动画、播放、暂停和下一集；所有设置都在家长区域完成。
          </p>
        </div>
        {toastMsg && (
          <div className="v-toast" role="status">
            {toastMsg}
          </div>
        )}
      </main>
    </ParentPinGate>
  );
}

function SettingSection({
  icon,
  iconBg,
  title,
  desc,
  value,
  children,
}: {
  icon: string;
  iconBg: string;
  title: string;
  desc?: string;
  value?: string;
  children: ReactNode;
}) {
  return (
    <section className="kid-card mt-3 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span
          className="w-11 h-11 rounded-[16px] flex items-center justify-center text-[21px] shrink-0"
          style={{ background: iconBg }}
          aria-hidden
        >
          {icon}
        </span>
        <div className="flex-1 min-w-0">
          <h2 className="text-[17px] sm:text-[19px] font-bold text-[#31433D]">
            {title}
          </h2>
          {desc && (
            <p className="mt-0.5 text-[13px] sm:text-[14px] text-[#4F625B] font-semibold">
              {desc}
            </p>
          )}
        </div>
        {value && (
          <span
            className="k-tag shrink-0"
            style={{ background: "#FFE9DC", color: "#9E4F2E" }}
          >
            {value}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function SwitchRow({
  title,
  desc,
  checked,
  onChange,
  last = false,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: () => void;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 py-3 ${
        last ? "" : "border-b border-[#EEE8DC]"
      }`}
    >
      <div className="min-w-0">
        <div className="text-[14px] font-bold text-[#31433D]">{title}</div>
        <div className="text-[12px] font-semibold text-[#5F7068] mt-0.5 leading-relaxed">
          {desc} · {checked ? "已开启" : "已关闭"}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onChange}
        className={`v-switch ${checked ? "on" : ""}`}
      >
        <i />
      </button>
    </div>
  );
}
