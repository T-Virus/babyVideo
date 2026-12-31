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
import { IconBack, KidSky } from "@/components/kid-kit";
import { kidArtSrc } from "@/lib/kid-theme";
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

  const head = (
    <header className="kds-head">
      <Link href="/" className="kd-round-btn" aria-label="返回首页">
        <IconBack />
      </Link>
      <div className="kds-head-copy">
        <span className="kds-eyebrow">家长中心 · 已解锁</span>
        <h1>家长设置</h1>
        <p>宝宝的观看与内容管理</p>
      </div>
      <Link href="/" className="kds-btn kds-btn-sm">
        返回宝宝端
      </Link>
    </header>
  );

  return (
    <ParentPinGate header={head}>
      <main className="kds-shell">
        <KidSky />
        <div className="kds-inner">
          {settingsError && (
            <div className="kds-err" role="alert">
              <span aria-hidden>⚠️</span>
              <span className="kds-err-text">{settingsError}</span>
              <button
                type="button"
                onClick={clearSettingsError}
                aria-label="关闭错误提示"
              >
                ✕
              </button>
            </div>
          )}

          <div className="kds-grid">
            {/* 宝宝资料 */}
            <section className="kds-card">
              <div className="kds-baby">
                <span className="kds-baby-art" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={kidArtSrc("bunny")} alt="" />
                </span>
                <div className="kds-baby-copy">
                  <h2>
                    宝宝 · {age.years} 岁 {age.months} 个月
                  </h2>
                  <p>
                    生日 {birthday} · {zone}档
                  </p>
                </div>
                <Link
                  href="/birthday?from=settings"
                  className="kds-btn kds-btn-sm shrink-0"
                >
                  修改生日
                </Link>
              </div>
            </section>

            {/* 每天看多久 */}
            <SettingSection
              icon="📅"
              iconBg="#FFE7D6"
              title="每天看多久"
              desc={`今天已看 ${Math.floor(dailyUsedSec / 60)} 分钟`}
              value={`${dailyMin} 分钟`}
            >
              <div className="kds-chips">
                {DAILY_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => pickDaily(m)}
                    aria-pressed={dailyMin === m}
                    className={`kds-chip ${dailyMin === m ? "on" : ""}`}
                  >
                    {m} 分钟
                  </button>
                ))}
              </div>
              <p className="kds-hint">
                每天 0 点自动重置，最高不超过 60 分钟；调小后不会补回已看时长。
              </p>
            </SettingSection>

            {/* 每次看多久 */}
            <SettingSection
              icon="⏱"
              iconBg="#FFE7D6"
              title="每次看多久"
              desc={`${zone}档默认 ${rule.onceSec / 60} 分钟`}
              value={`${onceMin} 分钟`}
            >
              <div className="kds-chips">
                {onceOptions.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => pickOnce(m)}
                    aria-pressed={onceMin === m}
                    className={`kds-chip ${onceMin === m ? "on" : ""}`}
                  >
                    {m} 分钟
                  </button>
                ))}
              </div>
              <p className="kds-hint">
                单次上限随宝宝年龄档自动限制；时间到后会进入休息提醒。
              </p>
            </SettingSection>

            {/* 播放与内容 */}
            <SettingSection icon="🧸" iconBg="#E4F1E3" title="播放与内容">
              <div className="kds-rows">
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
                />
              </div>
            </SettingSection>

            {/* 画面与播放 */}
            <SettingSection icon="🎬" iconBg="#DCEFE4" title="画面与播放">
              <div className="kds-sub" style={{ marginTop: 12 }}>
                <div className="kds-sub-t">
                  画面清晰度
                  <span>
                    当前：
                    {qualityOptions.find((o) => o.id === effectiveQuality)?.label ??
                      "自动"}
                  </span>
                </div>
                <div className="kds-chips-flex">
                  {qualityOptions.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => pickQuality(o.id, o.label)}
                      aria-pressed={effectiveQuality === o.id}
                      className={`kds-chip ${effectiveQuality === o.id ? "on" : ""}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <p className="kds-hint">
                  {qualityOptions.length > 1
                    ? "清晰度选项来自当前视频源的播放清单，实际以视频源支持的档位为准。"
                    : "当前视频源只提供自动清晰度；播放时按视频源与网络自动选择。"}
                </p>
              </div>
              <div className="kds-sub">
                <div className="kds-sub-t">
                  播放速度<span>当前：{speed}x</span>
                </div>
                <div className="kds-chips-flex">
                  {PLAYBACK_SPEEDS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => pickSpeed(v)}
                      aria-pressed={speed === v}
                      className={`kds-chip ${speed === v ? "on" : ""}`}
                    >
                      {v}x
                    </button>
                  ))}
                </div>
                <p className="kds-hint">
                  建议保持正常速度；部分平台内嵌视频不支持调整倍速。
                </p>
              </div>
            </SettingSection>

            {/* 家长帮忙找动画 */}
            <SettingSection icon="🔍" iconBg="#FFF1CF" title="家长帮忙找动画">
              <form
                className="kds-search"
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
                  className="kds-field"
                />
                <button type="submit" className="kds-btn kds-btn-primary shrink-0">
                  查找
                </button>
              </form>
              <p className="kds-hint">
                搜索只在家长区域使用，不把键盘和复杂筛选留给宝宝；结果只显示适合当前年龄档的合集。
              </p>
              {searchTerm &&
                (searchResults.length > 0 ? (
                  <div className="kds-results">
                    {searchResults.map((c) => (
                      <Link
                        key={c.id}
                        href={`/collection/${c.id}`}
                        className="kds-result"
                      >
                        <span className="kds-result-art" aria-hidden>
                          <Cover
                            spec={c}
                            orientation={c.orientation}
                            aspect="auto"
                            fit="cover"
                            className="kd-fill"
                            emojiSize="text-[24px]"
                          />
                        </span>
                        <span className="kds-result-copy">
                          <strong>{c.title}</strong>
                          <small>共 {episodesOf(c.id).length} 集</small>
                        </span>
                        <span className="kds-result-go">查看 ›</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="kds-hint">没有找到「{searchTerm}」相关的动画</p>
                ))}
            </SettingSection>

            {/* 后台与版本 */}
            <SettingSection icon="🛠" iconBg="#E9E1F7" title="后台与版本">
              <div className="kds-rows" style={{ marginTop: 8 }}>
                <div className="kds-row">
                  <div className="kds-row-copy">
                    <div className="kds-row-t">后台管理</div>
                    <div className="kds-row-d">沿用现有后台授权流程</div>
                  </div>
                  <Link href="/admin" className="kds-btn kds-btn-sm shrink-0">
                    进入后台
                  </Link>
                </div>
                <div className="kds-row" style={{ alignItems: "flex-start" }}>
                  <div className="kds-row-copy">
                    <div className="kds-row-t">版本检查</div>
                    <div className="kds-row-d">Android / Harmony 客户端</div>
                    <p className="kds-hint" style={{ margin: "6px 0 0" }}>
                      {aboutText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void checkLatest()}
                    className="kds-btn kds-btn-sm shrink-0"
                  >
                    检查
                  </button>
                </div>
                {hasLatest && (
                  <Link
                    href="/download"
                    className="kds-btn kds-btn-primary kds-btn-block"
                    style={{ marginTop: 10 }}
                  >
                    获取最新安装包
                  </Link>
                )}
              </div>
            </SettingSection>
          </div>
        </div>
        {toastMsg && (
          <div className="kds-toast" role="status">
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
    <section className="kds-card">
      <div className="kds-card-head">
        <span
          className="kds-ico"
          style={{ background: iconBg }}
          aria-hidden
        >
          {icon}
        </span>
        <div className="kds-card-copy">
          <h2>{title}</h2>
          {desc && <p>{desc}</p>}
        </div>
        {value && <span className="kds-val">{value}</span>}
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
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="kds-row">
      <div className="kds-row-copy">
        <div className="kds-row-t">{title}</div>
        <div className="kds-row-d">
          {desc} · {checked ? "已开启" : "已关闭"}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onChange}
        className={`kds-switch ${checked ? "on" : ""}`}
      >
        <i />
      </button>
    </div>
  );
}
