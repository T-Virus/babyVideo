import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeAge,
  zoneOf,
  clampDailyLimit,
  clampOnceLimit,
  evaluate,
  ageRangeOfZones,
  episodeRanges,
  episodeRangeIndexOfNo,
} from "../lib/core.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vectors = fs
  .readFileSync(path.join(root, "shared", "rule-vectors.tsv"), "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"))
  .map((l) => l.split("\t"));

function collection(zone, minAge, maxAge, pace, playable) {
  return {
    id: "c1",
    title: "测试合集",
    desc: "",
    cat: ["habit"],
    zones: [zone],
    minAge,
    maxAge,
    pace,
    orientation: "landscape",
    cover: "",
    emoji: "🎬",
    from: "#fff0dc",
    to: "#ffd39e",
    source: "本地媒体库",
    playable: playable === "1",
  };
}

function episode(pace, playable, file) {
  return {
    id: "e1",
    collectionId: "c1",
    no: 1,
    title: "第一集",
    duration: 180,
    pace,
    file,
    source: "本地媒体库",
    playable: playable === "1",
  };
}

test("跨端规则向量：年龄 / 分区 / 钳制 / 闸门", () => {
  let checked = 0;
  for (const [kind, ...f] of vectors) {
    if (kind === "AGE") {
      const [birth, today, years, months] = f;
      assert.deepEqual(computeAge(birth, new Date(`${today}T12:00:00`)), {
        years: Number(years),
        months: Number(months),
      }, `AGE ${birth} @ ${today}`);
    } else if (kind === "ZONE") {
      const [years, months, expected] = f;
      assert.equal(zoneOf({ years: Number(years), months: Number(months) }), expected);
    } else if (kind === "DAILY") {
      assert.equal(clampDailyLimit(Number(f[0])), Number(f[1]));
    } else if (kind === "ONCE") {
      assert.equal(clampOnceLimit(Number(f[0]), f[1]), Number(f[2]));
    } else if (kind === "GATE") {
      const [zone, minAge, maxAge, colPace, colPlayable, epPace, epPlayable, epFile,
        paceOnly, dailyUsed, dailyLimit, sessionUsed, onceLimit, dailyLocked, expected] = f;
      const result = evaluate(
        episode(epPace, epPlayable, epFile),
        collection(zone, Number(minAge), Number(maxAge), colPace, colPlayable),
        {
          age: { years: 3, months: 0 },
          zone,
          dailyUsedSec: Number(dailyUsed),
          sessionUsedSec: Number(sessionUsed),
          dailyLimitSec: Number(dailyLimit),
          onceLimitSec: Number(onceLimit),
          dailyLocked: dailyLocked === "1",
          paceOnly: paceOnly === "1",
        }
      );
      assert.equal(result, expected, `GATE ${f.join("|")}`);
    } else {
      assert.fail(`未知向量类型 ${kind}`);
    }
    checked += 1;
  }
  assert.ok(checked >= 30, "向量数量异常");
});

test("选集分段：按 10 集依次生成 1~10、11~20…… 并定位指定集", () => {
  const eps = Array.from({ length: 43 }, (_, i) => ({ no: i + 1 }));
  const ranges = episodeRanges(eps);
  assert.deepEqual(
    ranges.map((r) => r.label),
    ["1~10", "11~20", "21~30", "31~40", "41~43"]
  );
  assert.equal(ranges[0].items.length, 10);
  assert.equal(ranges[4].items.length, 3);
  assert.equal(episodeRangeIndexOfNo(ranges, 1), 0);
  assert.equal(episodeRangeIndexOfNo(ranges, 10), 0);
  assert.equal(episodeRangeIndexOfNo(ranges, 11), 1);
  assert.equal(episodeRangeIndexOfNo(ranges, 43), 4);
  // 乱序输入也能按集号排序后分组
  const shuffled = [...eps].reverse();
  assert.deepEqual(
    episodeRanges(shuffled).map((r) => r.label),
    ["1~10", "11~20", "21~30", "31~40", "41~43"]
  );
  assert.deepEqual(episodeRanges([]), []);
});

test("适用月龄由所选分区自动派生（含 5 岁+ 成长分区）", () => {
  assert.deepEqual(ageRangeOfZones(["启蒙"]), { minAge: 0, maxAge: 35 });
  assert.deepEqual(ageRangeOfZones(["探索"]), { minAge: 36, maxAge: 47 });
  assert.deepEqual(ageRangeOfZones(["进阶"]), { minAge: 48, maxAge: 59 });
  assert.deepEqual(ageRangeOfZones(["成长"]), { minAge: 60, maxAge: 0 });
  assert.deepEqual(ageRangeOfZones(["启蒙", "探索"]), { minAge: 0, maxAge: 47 });
  assert.deepEqual(ageRangeOfZones(["成长", "进阶"]), { minAge: 48, maxAge: 0 });
  assert.deepEqual(ageRangeOfZones([]), { minAge: 0, maxAge: 0 });
  assert.equal(zoneOf({ years: 5, months: 0 }), "成长");
});
