"use client";

import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { KID_END_META, type KidEndType } from "@/lib/kid-theme";
import KidStage from "@/components/kid-proto/stage";
import { ART } from "@/components/kid-proto/assets";
import { BRAND_SVG } from "@/components/kid-proto/ui";

/**
 * 结束页（100% 还原 prototype/index.html 的 end 屏）：
 * 休息提醒 / 今日到点 / 看完啦 三态，柔和插画 + 正向语言，主要操作只有「回到首页」。
 */
function KidEndStage({ type }: { type: string }) {
  const key: KidEndType = type === "daily" || type === "done" ? type : "rest";
  const meta = KID_END_META[key];
  const { dailyLimitSec, remainDailySec, onceLimitSec } = useBaby();

  let mini: string = meta.mini;
  if (key === "rest") {
    mini = `单次最多看 ${Math.round(onceLimitSec / 60)} 分钟，保护小眼睛`;
  } else if (key === "done") {
    const usedMin = Math.max(0, Math.round((dailyLimitSec - remainDailySec) / 60));
    mini = usedMin > 0 ? `今天已经看了 ${usedMin} 分钟，记得休息一下` : "明天再来听新故事吧";
  }

  return (
    <KidStage>
      <section className="screen end-screen is-active" data-type={key}>
        <div className="end-sky" aria-hidden="true">
          <span className="cloud" style={{ left: 130, top: 98, transform: "scale(.9)", opacity: 0.75 }} />
          <span className="cloud" style={{ left: 1240, top: 150, transform: "scale(.72)", opacity: 0.65 }} />
          <span className="cloud" style={{ left: 240, top: 790, transform: "scale(.8)", opacity: 0.5 }} />
        </div>
        <div className="brand-row end-brand">
          {BRAND_SVG}
          <span className="brand-name">BabyVideo</span>
        </div>
        <div className="end-inner">
          <div className="end-art-wrap">
            <div className="end-art">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ART(meta.art)} alt="" />
            </div>
            <span className="end-spark e1">✦</span>
            <span className="end-spark e2">✦</span>
            <span className="end-spark e3">●</span>
          </div>
          <h1>{meta.title}</h1>
          <p>{meta.desc}</p>
          <Link className="cta-btn end-btn" href="/">
            {meta.btn}
          </Link>
          <span className="end-mini">{mini}</span>
        </div>
      </section>
    </KidStage>
  );
}

/** 结束页入口：所有尺寸共用同一套原型界面，由舞台响应式适配 */
export default function EndView({ type }: { type: string }) {
  return <KidEndStage type={type} />;
}
