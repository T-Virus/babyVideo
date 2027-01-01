"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import { computeAge, ruleOf, zoneOf } from "@/lib/core";
import KidStage, { kidToast } from "@/components/kid-proto/stage";
import { ART } from "@/components/kid-proto/assets";
import { BRAND_SVG } from "@/components/kid-proto/ui";

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 12 }, (_, i) => CURRENT_YEAR - 11 + i);
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * 生日引导（100% 还原 prototype/index.html 的 birthday 屏）：
 * 左侧品牌 + 问候气泡 + 三张倾斜插画；右侧纸面卡（年/月/日滚轮、分区预览、确认 CTA）。
 */
function KidBirthdayStage({ from }: { from: string }) {
  const onboarding = from === "onboarding";
  const { birthday, setBirthday, firstTimeSetup } = useBaby();
  const router = useRouter();
  const [year, setYear] = useState(2023);
  const [month, setMonth] = useState(6);
  const [day, setDay] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const [y, m, d] = birthday.split("-").map(Number);
    if (y && m && d) {
      setYear(y);
      setMonth(m);
      setDay(d);
    }
  }, [birthday]);

  const dim = daysInMonth(year, month);
  useEffect(() => {
    if (day > dim) setDay(dim);
  }, [dim, day]);

  const value = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const preview = useMemo(() => {
    const age = computeAge(value, new Date());
    const zone = zoneOf(age);
    const rule = ruleOf(zone);
    return `${age.years} 岁${age.months > 0 ? ` ${age.months} 个月` : ""} · ${zone}分区 · 每天最多 ${
      rule.dailySec / 60
    } 分钟 · 单次 ${rule.onceSec / 60} 分钟`;
  }, [value]);

  const stepYear = (delta: number) => {
    if (busy) return;
    setYear(clamp(year + delta, YEARS[0], YEARS[YEARS.length - 1]));
  };
  const stepMonth = (delta: number) => {
    if (busy) return;
    let y = year;
    let m = month;
    const next = month + delta;
    if (next < 1) {
      if (y > YEARS[0]) {
        y -= 1;
        m = 12;
      }
    } else if (next > 12) {
      if (y < YEARS[YEARS.length - 1]) {
        y += 1;
        m = 1;
      }
    } else {
      m = next;
    }
    setYear(y);
    setMonth(m);
  };
  const stepDay = (delta: number) => {
    if (busy) return;
    setDay(clamp(day + delta, 1, dim));
  };

  const confirm = async () => {
    if (busy || day > daysInMonth(year, month)) {
      kidToast("请选择有效的日期");
      return;
    }
    setBusy(true);
    const saved = onboarding ? await firstTimeSetup(value) : await setBirthday(value);
    setBusy(false);
    if (!saved) {
      kidToast(onboarding ? "保存失败，请检查网络后重试" : "未通过后台授权或保存失败，生日未修改");
      return;
    }
    router.replace(onboarding ? "/" : "/settings");
  };

  const yIdx = YEARS.indexOf(year);
  const yPrev = YEARS[clamp(yIdx - 1, 0, YEARS.length - 1)];
  const yNext = YEARS[clamp(yIdx + 1, 0, YEARS.length - 1)];
  const mPrev = ((month - 2 + 12) % 12) + 1;
  const mNext = (month % 12) + 1;
  const dPrev = ((day - 2 + dim) % dim) + 1;
  const dNext = (day % dim) + 1;

  return (
    <KidStage>
      <section className="screen sub-screen birthday-screen is-active">
        <div className="sub-sky" aria-hidden="true">
          <span className="sun-glow" style={{ right: -80, top: -180 }} />
          <span className="cloud" style={{ left: 640, top: 74, transform: "scale(.72)", opacity: 0.55 }} />
          <span className="cloud" style={{ left: 40, top: 450, transform: "scale(.7)", opacity: 0.55 }} />
        </div>
        {onboarding ? (
          <div className="brand-row birth-brand">
            {BRAND_SVG}
            <span className="brand-name">BabyVideo</span>
          </div>
        ) : (
          // 家长中心修改生日：点击品牌头部返回宝宝端首页；首次引导无首页可回，保持不可点击
          <Link href="/" className="brand-row birth-brand" aria-label="返回首页">
            {BRAND_SVG}
            <span className="brand-name">BabyVideo</span>
          </Link>
        )}
        <div className="birth-body">
        <div className="birth-scene" aria-hidden="true">
          <div className="birth-bubble">嗨，宝贝！</div>
          <div className="birth-art a1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ART("bunny")} alt="" />
          </div>
          <div className="birth-art a2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ART("star")} alt="" />
          </div>
          <div className="birth-art a3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ART("moon")} alt="" />
          </div>
          <span className="birth-spark s1" />
          <span className="birth-spark s2" />
          <span className="birth-spark s3" />
        </div>
        <div className="birth-card">
          <span className="eyebrow">欢迎来到 BabyVideo</span>
          <h1>宝贝的生日是哪一天？</h1>
          <p className="birth-lead">只需填写出生年月日，就能看到适合当前年龄的动画啦</p>
          <div className="date-pickers" aria-label="选择宝宝生日">
            <div className="wheel" data-unit="y">
              <button type="button" className="wheel-arrow" aria-label="前一年" onClick={() => stepYear(-1)}>
                ▲
              </button>
              <div className="wheel-window">
                <span className="wheel-ghost">{yPrev}</span>
                <strong className="wheel-current">{year}</strong>
                <span className="wheel-ghost">{yNext}</span>
              </div>
              <button type="button" className="wheel-arrow" aria-label="后一年" onClick={() => stepYear(1)}>
                ▼
              </button>
              <span className="wheel-unit">年</span>
            </div>
            <div className="wheel" data-unit="m">
              <button type="button" className="wheel-arrow" aria-label="前一个月" onClick={() => stepMonth(-1)}>
                ▲
              </button>
              <div className="wheel-window">
                <span className="wheel-ghost">{mPrev}</span>
                <strong className="wheel-current">{month}</strong>
                <span className="wheel-ghost">{mNext}</span>
              </div>
              <button type="button" className="wheel-arrow" aria-label="后一个月" onClick={() => stepMonth(1)}>
                ▼
              </button>
              <span className="wheel-unit">月</span>
            </div>
            <div className="wheel" data-unit="d">
              <button type="button" className="wheel-arrow" aria-label="前一天" onClick={() => stepDay(-1)}>
                ▲
              </button>
              <div className="wheel-window">
                <span className="wheel-ghost">{dPrev}</span>
                <strong className="wheel-current">{day}</strong>
                <span className="wheel-ghost">{dNext}</span>
              </div>
              <button type="button" className="wheel-arrow" aria-label="后一天" onClick={() => stepDay(1)}>
                ▼
              </button>
              <span className="wheel-unit">日</span>
            </div>
          </div>
          <div className="zone-preview">
            <span className="zone-dot" />
            <span>{preview}</span>
          </div>
          <button
            type="button"
            className="cta-btn block birth-submit"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? "正在保存…" : "确定，开始看动画"}
          </button>
          <p className="birth-foot">生日只在第一次使用时填写，之后可由家长在家长中心修改</p>
        </div>
        </div>
      </section>
    </KidStage>
  );
}

/** 生日引导入口：所有尺寸共用同一套原型界面，由舞台响应式适配 */
export default function BirthdayView({ from }: { from: string }) {
  return <KidBirthdayStage from={from} />;
}
