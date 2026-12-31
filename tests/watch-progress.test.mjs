import test from "node:test";
import assert from "node:assert/strict";
import { RECENT_PROGRESS_LIMIT } from "../lib/core.ts";
import {
  clearWatchProgress,
  collectionResume,
  getAutoNext,
  getWatchProgress,
  isProgressCompleted,
  nextPlayableEpisode,
  saveWatchProgress,
  setAutoNext,
} from "../lib/watch-progress.ts";

// Node 环境提供最小 localStorage 垫片，复用浏览器端同一套逻辑
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  },
};

function eps() {
  return [
    { id: "e1", collectionId: "c1", no: 1, duration: 120, file: "/api/media/1.mp4", playable: true },
    { id: "e2", collectionId: "c1", no: 2, duration: 120, file: "/api/media/2.mp4", playable: true },
    { id: "e3", collectionId: "c1", no: 3, duration: 120, file: "", playable: false },
    { id: "e4", collectionId: "c1", no: 4, duration: 120, file: "/api/media/4.mp4", playable: true },
    { id: "x1", collectionId: "c2", no: 1, duration: 120, file: "/api/media/x.mp4", playable: true },
  ];
}

test("无记录时合集续播指向第一集，自动下一集默认开启", () => {
  store.clear();
  assert.equal(getAutoNext(), true);
  assert.deepEqual(collectionResume("c1", eps()), {
    episodeId: "e1",
    posSec: 0,
    reason: "start",
    updatedAt: 0,
  });
  setAutoNext(false);
  assert.equal(getAutoNext(), false);
  setAutoNext(true);
});

test("本机保存每集观看位置，合集续播返回最近未看完分集的位置", () => {
  store.clear();
  saveWatchProgress("e1", "c1", 46, 120);
  saveWatchProgress("e2", "c1", 31, 120);
  saveWatchProgress("x1", "c2", 88, 120);
  assert.equal(getWatchProgress("e1")?.posSec, 46);
  assert.equal(isProgressCompleted(getWatchProgress("e1")), false);
  const r = collectionResume("c1", eps());
  assert.equal(r?.episodeId, "e2");
  assert.equal(r?.posSec, 31);
  assert.equal(r?.reason, "continue");
  // 不足 3 秒的进度不视为有效续播点
  saveWatchProgress("e4", "c1", 2, 120);
  assert.equal(collectionResume("c1", eps())?.episodeId, "e2");
});

test("看完一集后合集续播推荐下一集可播放分集，跳过未绑定分集", () => {
  store.clear();
  saveWatchProgress("e1", "c1", 120, 120, true);
  assert.equal(isProgressCompleted(getWatchProgress("e1")), true);
  assert.deepEqual(
    { id: collectionResume("c1", eps())?.episodeId, reason: collectionResume("c1", eps())?.reason },
    { id: "e2", reason: "next" }
  );
  assert.equal(nextPlayableEpisode(eps(), "e2")?.id, "e4");
  assert.equal(nextPlayableEpisode(eps(), "e4"), null);
  // 全部看完后提示重看最后一集
  saveWatchProgress("e4", "c1", 120, 120, true);
  assert.equal(collectionResume("c1", eps())?.reason, "rewatch");
  clearWatchProgress("e4");
  assert.equal(getWatchProgress("e4"), null);
});

test("损坏的本地记录被安全忽略", () => {
  store.clear();
  store.set("baby.watch.progress", "{not json");
  assert.equal(getWatchProgress("e1"), null);
  assert.equal(collectionResume("c1", eps())?.reason, "start");
});

test("看完判定：距片尾不足 5 秒算看完，重新打开不足 3 秒退出不覆盖已看完", () => {
  store.clear();
  saveWatchProgress("e1", "c1", 118, 120);
  assert.equal(isProgressCompleted(getWatchProgress("e1")), true);

  saveWatchProgress("e2", "c1", 120, 120, true);
  // 仅打开看一眼（<3 秒）就退出：保留已看完标记
  saveWatchProgress("e2", "c1", 0, 120, false);
  assert.equal(getWatchProgress("e2")?.completed, true);
  assert.equal(isProgressCompleted(getWatchProgress("e2")), true);

  // 真正重看（>=3 秒）后转为进行中，合集续播回到该集断点
  saveWatchProgress("e2", "c1", 10, 120, false);
  assert.equal(getWatchProgress("e2")?.completed, false);
  assert.equal(collectionResume("c1", eps())?.episodeId, "e2");
  assert.equal(collectionResume("c1", eps())?.posSec, 10);
});

test("本机观看记录仅保留最近 8 条，写入新数据移除最旧，重看旧集置顶", () => {
  store.clear();
  assert.equal(RECENT_PROGRESS_LIMIT, 8);
  for (let i = 1; i <= 10; i++) {
    saveWatchProgress(`ep${i}`, "c1", 10 + i, 120);
  }
  const map = JSON.parse(store.get("baby.watch.progress"));
  assert.equal(Object.keys(map).length, 8);
  assert.equal(map.ep1, undefined);
  assert.equal(map.ep2, undefined);
  assert.ok(map.ep10);
  // 重看最早被淘汰的 ep1：置顶并挤出当前最旧 ep3
  saveWatchProgress("ep1", "c1", 45, 120);
  const after = JSON.parse(store.get("baby.watch.progress"));
  assert.equal(Object.keys(after).length, 8);
  assert.equal(after.ep3, undefined);
  assert.equal(after.ep1.posSec, 45);
});
