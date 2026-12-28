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
  const [gateChecked, setGateChecked] = useState(false);
  const [gateAllowed, setGateAllowed] = useState(false);

  // 从家长中心进入修改生日时同样需要家长密码解锁
  useEffect(() => {
    if (from !== "settings") {
      setGateChecked(true);
      setGateAllowed(true);
      return;
    }
    let alive = true;
    fetch("/api/parent-auth", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { data?: { authenticated?: boolean } }) => {
        if (alive) setGateAllowed(Boolean(j.data?.authenticated));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setGateChecked(true);
      });
    return () => {
      alive = false;
    };
  }, [from]);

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

  if (!gateChecked) {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center">
        <span className="k-spinner" style={{ borderTopColor: "#4DA8FF" }} />
      </main>
    );
  }

  if (!gateAllowed) {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] text-[#263238] flex items-center justify-center p-5 sm:p-6">
        <div className="kid-card kid-card-lg w-full max-w-md px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[36px]">
            🔒
          </div>
          <h1 className="mt-4 text-[22px] font-bold">请先解锁家长中心</h1>
          <p className="mt-2 text-[15px] font-semibold text-[#5B6470]">
            输入家长密码后才能修改宝宝生日
          </p>
          <Link href="/settings" className="k-btn k-btn-primary k-btn-block mt-6">
            返回家长中心
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-[#FFF9F0] text-[#263238] flex items-center justify-center p-5 sm:p-6 overflow-y-auto">
      <div className="kid-card kid-card-lg w-full max-w-lg px-6 py-8 sm:px-10 sm:py-10 animate-pop">
        <div className="flex items-center gap-3">
          <Link href={back} className="k-icon-btn" aria-label="返回">
            ←
          </Link>
          <div>
            <p className="text-[14px] font-semibold text-[#9AA3AF]">家长中心</p>
            <h1 className="text-[24px] sm:text-[28px] font-bold leading-tight text-[#263238]">
              宝宝的生日是哪天？
            </h1>
          </div>
        </div>

        <p className="mt-4 text-[16px] sm:text-[18px] leading-relaxed text-[#5B6470]">
          我们会根据年龄安排合适的动画片和观看时长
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

        {from === "settings" && (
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
          className="k-field appearance-none !min-h-[56px] !w-[92px] sm:!w-[108px] !px-3 !pr-8 text-center !text-[18px] font-semibold text-[#263238] cursor-pointer"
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
