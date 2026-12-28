"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 12 }, (_, i) => CURRENT_YEAR - 11 + i);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

export default function BirthdayView({ from }: { from: string }) {
  const { birthday, setBirthday } = useBaby();
  const router = useRouter();
  const [year, setYear] = useState(2023);
  const [month, setMonth] = useState(6);
  const [day, setDay] = useState(1);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // 进入生日页时回显已保存的生日
  useEffect(() => {
    const [y, m, d] = birthday.split("-").map(Number);
    if (y && m && d) {
      setYear(y);
      setMonth(m);
      setDay(d);
    }
  }, [birthday]);

  const DAYS = useMemo(
    () => Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1),
    [year, month]
  );

  useEffect(() => {
    if (day > DAYS.length) setDay(DAYS.length);
  }, [DAYS.length, day]);

  const back = from === "settings" ? "/settings" : "/";

  const confirm = async () => {
    if (busy || day > daysInMonth(year, month)) {
      setErr("请选择有效的日期");
      return;
    }
    setErr("");
    setBusy(true);
    const mm = String(month).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const saved = await setBirthday(`${year}-${mm}-${dd}`);
    setBusy(false);
    if (!saved) {
      setErr("未通过后台授权或保存失败，生日未修改");
      return;
    }
    router.push(back);
  };

  return (
    <main className="min-h-screen bg-[#fdf7ef] flex items-center justify-center p-4 sm:p-6">
      <div className="kid-card bg-white p-5 sm:p-10 w-full max-w-lg text-center">
        <div className="text-5xl sm:text-6xl mb-3 animate-breathe">🎂</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold mb-2">宝宝的生日是哪天？</h1>
        <p className="text-gray-500 text-sm sm:text-base mb-6 sm:mb-8">
          我们会根据年龄安排合适的动画片和观看时长
        </p>

        <div className="flex items-end justify-center gap-2 sm:gap-3 mb-6 sm:mb-8">
          <Picker label="年" value={year} options={YEARS} onChange={setYear} />
          <Picker label="月" value={month} options={MONTHS} onChange={setMonth} />
          <Picker label="日" value={day} options={DAYS} onChange={setDay} />
        </div>

        {err && <p className="text-red-500 text-sm mb-3">{err}</p>}

        <button
          onClick={() => void confirm()}
          disabled={busy}
          className="w-full py-4 rounded-2xl bg-orange-400 text-white text-xl font-bold active:translate-y-1 transition disabled:opacity-60"
        >
          {busy ? "正在验证…" : "确定，开始看动画 👋"}
        </button>

        {from === "settings" && (
          <Link
            href="/settings"
            className="block mt-4 text-sm text-gray-400 hover:text-gray-600"
          >
            返回设置
          </Link>
        )}
      </div>
    </main>
  );
}

function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: number[];
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-sm text-gray-400 font-medium">{label}</span>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="appearance-none bg-orange-50 text-orange-600 font-bold text-lg sm:text-xl rounded-xl px-2.5 sm:px-3 py-3 pr-7 sm:pr-8 border-2 border-orange-200 cursor-pointer outline-none focus:border-orange-400"
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-orange-400">
          ▾
        </span>
      </div>
    </div>
  );
}
