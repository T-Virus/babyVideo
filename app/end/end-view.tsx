"use client";

import Link from "next/link";

type EndType = "rest" | "daily" | "done";

const CONTENT: Record<
  EndType,
  { emoji: string; title: string; desc: string; btn: string; bg: string; accent: string }
> = {
  rest: {
    emoji: "😌",
    title: "休息一下吧",
    desc: "单次观看时间到啦，让眼睛放松一下哦",
    btn: "休息好了",
    bg: "from-amber-100 to-orange-100",
    accent: "#e67e22",
  },
  daily: {
    emoji: "🌙",
    title: "今天看完啦",
    desc: "今天的动画时间用完啦，明天再来吧",
    btn: "好的",
    bg: "from-indigo-100 to-purple-100",
    accent: "#5f27cd",
  },
  done: {
    emoji: "🎉",
    title: "看完啦！",
    desc: "真棒！这个动画片看完啦",
    btn: "再看一个",
    bg: "from-emerald-100 to-teal-100",
    accent: "#1dd1a1",
  },
};

export default function EndView({ type }: { type: string }) {
  const c = CONTENT[(type as EndType) in CONTENT ? (type as EndType) : "rest"];

  return (
    <main
      className={`min-h-screen flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br ${c.bg}`}
    >
      <div className="kid-card bg-white px-6 py-9 sm:px-10 sm:py-12 w-full max-w-md text-center animate-pop">
        <div className="text-6xl sm:text-7xl mb-4 animate-breathe">{c.emoji}</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold mb-3" style={{ color: c.accent }}>
          {c.title}
        </h1>
        <p className="text-gray-500 text-sm sm:text-base mb-7 sm:mb-8">{c.desc}</p>
        <Link
          href="/"
          className="block w-full py-4 rounded-2xl text-white text-lg sm:text-xl font-bold active:translate-y-1 transition"
          style={{ background: c.accent }}
        >
          {c.btn}
        </Link>
      </div>
    </main>
  );
}
