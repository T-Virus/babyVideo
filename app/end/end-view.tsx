"use client";

import Link from "next/link";

type EndType = "rest" | "daily" | "done";

// 休息提醒：平和插画 + 正向语言，不用红色告警；主要操作只有「回到首页」
const CONTENT: Record<
  EndType,
  {
    emoji: string;
    title: string;
    desc: string;
    btn: string;
    artClass: string;
  }
> = {
  rest: {
    emoji: "🌙",
    title: "眼睛休息时间到啦",
    desc: "看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。",
    btn: "好呀，回到首页",
    artClass: "",
  },
  daily: {
    emoji: "🌟",
    title: "今天看完啦",
    desc: "今天的动画时间用完啦，明天再来一起玩吧。",
    btn: "好呀，回到首页",
    artClass: "yellow",
  },
  done: {
    emoji: "🎉",
    title: "这个故事看完啦",
    desc: "真棒！今天又认识了好多新朋友，明天再来听新故事吧。",
    btn: "回到首页",
    artClass: "mint",
  },
};

export default function EndView({ type }: { type: string }) {
  const c = CONTENT[(type as EndType) in CONTENT ? (type as EndType) : "rest"];

  return (
    <main className="v-rest">
      <div className="v-rest-inner v-up">
        <div className={`v-rest-art ${c.artClass}`} aria-hidden>
          {c.emoji}
        </div>
        <h1>{c.title}</h1>
        <p>{c.desc}</p>
        <Link href="/" className="v-rest-btn">
          {c.btn}
        </Link>
      </div>
    </main>
  );
}
