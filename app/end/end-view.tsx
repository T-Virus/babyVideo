"use client";

import Link from "next/link";
import { useBaby } from "@/lib/baby-context";

type EndType = "rest" | "daily" | "done";

const CONTENT: Record<
  EndType,
  {
    emoji: string;
    title: string;
    desc: string;
    btn: string;
    bubble: string;
  }
> = {
  rest: {
    emoji: "😌",
    title: "休息一下吧",
    desc: "单次观看时间到啦，让眼睛放松一下，看看远处吧",
    btn: "休息好了",
    bubble: "#FFF4D6",
  },
  daily: {
    emoji: "🌙",
    title: "今天看完啦",
    desc: "今天的动画时间用完啦，明天再来吧",
    btn: "好的",
    bubble: "#EDE9FF",
  },
  done: {
    emoji: "🎉",
    title: "看完啦！",
    desc: "真棒！这个动画片看完啦",
    btn: "回首页",
    bubble: "#E6F8EE",
  },
};

export default function EndView({ type }: { type: string }) {
  const c = CONTENT[(type as EndType) in CONTENT ? (type as EndType) : "rest"];
  const { dailyUsedSec, remainDailySec } = useBaby();
  const remainMin = Math.ceil(remainDailySec / 60);

  return (
    <main className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center p-5 sm:p-6">
      <div className="kid-card kid-card-lg w-full max-w-md px-6 py-10 sm:px-10 sm:py-12 text-center animate-pop">
        <div
          className="mx-auto w-28 h-28 rounded-full flex items-center justify-center text-[60px] animate-breathe"
          style={{ background: c.bubble }}
        >
          {c.emoji}
        </div>
        <h1 className="mt-6 text-[28px] sm:text-[32px] font-bold leading-[1.25] text-[#263238]">
          {c.title}
        </h1>
        <p className="mt-3 text-[17px] sm:text-[18px] leading-relaxed text-[#5B6470]">
          {c.desc}
        </p>
        <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-[14px] bg-[#F7F3EA] text-[14px] sm:text-[15px] font-semibold text-[#5B6470]">
          <span>今天已看 {Math.floor(dailyUsedSec / 60)} 分钟</span>
          <span className="text-[#9AA3AF]">·</span>
          <span>还能看 {remainMin} 分钟</span>
        </div>
        <Link href="/" className="k-btn k-btn-primary k-btn-lg k-btn-block mt-8">
          {c.btn}
        </Link>
      </div>
    </main>
  );
}
