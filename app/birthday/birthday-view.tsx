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
  const onboarding = from === "onboarding";
  const { birthday, setBirthday, firstTimeSetup } = useBaby();
  const router = useRouter();
  const [year, setYear] = useState(2023);
  const [month, setMonth] = useState(6);
  const [day, setDay] = useState(1);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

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

  const confirm = async () => {
    if (busy || day > daysInMonth(year, month)) {
      setErr("请选择有效的日期");
      return;
    }
    setErr("");
    setBusy(true);
    const mm = String(month).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const value = `${year}-${mm}-${dd}`;
    const saved = onboarding ? await firstTimeSetup(value) : await setBirthday(value);
    setBusy(false);
    if (!saved) {
      setErr(onboarding ? "保存失败，请检查网络后重试" : "未通过后台授权或保存失败，生日未修改");
      return;
    }
    router.replace(onboarding ? "/" : "/settings");
  };

  return (
    <main className="h-[100dvh] overflow-hidden bg-[#FFF9F0] text-[#263238] flex items-center justify-center p-4 sm:p-6">
      <div className="kid-card kid-card-lg w-full max-w-lg px-6 py-7 sm:px-10 sm:py-9 animate-pop">
        <div className="flex items-center gap-3">
          {!onboarding && (
            <Link href="/settings" className="k-icon-btn" aria-label="返回">
              ←
            </Link>
          )}
          <div className="w-14 h-14 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[30px] shrink-0">
            👶
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[#9AA3AF]">
              {onboarding ? "欢迎来到宝宝动画" : "家长中心"}
            </p>
            <h1 className="text-[24px] sm:text-[28px] font-bold leading-tight text-[#263238]">
              宝宝的生日是哪天？
            </h1>
          </div>
        </div>

        <p className="mt-4 text-[16px] sm:text-[18px] leading-relaxed text-[#5B6470]">
          只需填写出生年月日，就能看到适合当前年龄的动画啦
        </p>

        <div className="mt-6 sm:mt-7 flex items-end justify-center gap-2 sm:gap-3">
          <Picker label="年" value={year} options={YEARS} onChange={setYear} />
          <Picker label="月" value={month} options={MONTHS} onChange={setMonth} />
          <Picker label="日" value={day} options={DAYS} onChange={setDay} />
        </div>

        {err && (
          <p className="mt-4 flex items-start gap-2 rounded-[16px] bg-[#FFF0F0] px-4 py-3 text-[15px] font-semibold text-[#C94A4A]">
            <span aria-hidden>⚠️</span>
            <span>{err}</span>
          </p>
        )}

        <button
          onClick={() => void confirm()}
          disabled={busy}
          className="k-btn k-btn-primary k-btn-lg k-btn-block mt-6 sm:mt-8"
        >
          {busy ? "正在保存…" : "确定，开始看动画"}
        </button>

        {!onboarding && (
          <Link
            href="/settings"
            className="mt-4 block text-center text-[15px] font-semibold text-[#5B6470] hover:text-[#2F80ED]"
          >
            返回家长中心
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
    <label className="flex flex-col items-center gap-2">
      <span className="text-[15px] font-semibold text-[#5B6470]">{label}</span>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="k-field appearance-none !min-h-[56px] !w-[92px] sm:!w-[108px] !px-3 !pr-8 text-center !text-[16px] font-semibold text-[#263238] cursor-pointer"
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-[#2F80ED]">
          ▾
        </span>
      </div>
    </label>
  );
}
