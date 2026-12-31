import test from "node:test";
import assert from "node:assert/strict";
import {
  cctvClientFallback,
  hasHlsHint,
  isHttpUrl,
  isStreamableFile,
  playbackPlan,
} from "../lib/playback-source.ts";

test("统一播放源：本地上传文件走原生播放且无直连回退", () => {
  const plan = playbackPlan({ file: "/api/media/videos/demo.mp4", videoKind: "local" });
  assert.equal(plan.hasSource, true);
  assert.equal(plan.initialEmbed, false);
  assert.equal(plan.src, "/api/media/videos/demo.mp4");
  assert.equal(plan.kind, "local");
  assert.equal(plan.fallbackSrc, "");
  assert.equal(plan.embedFallbackUrl, "");
});

test("统一播放源：page 类型解析出 HLS 时代理地址也识别为 hls 并保留直连回退", () => {
  const plan = playbackPlan({
    file: "/api/video/ep001",
    videoKind: "page",
    videoPlatform: "generic",
    videoStream: "https://dhls.cntv.kcdnvip.com/asp/hls/main.m3u8?maxbr=2048",
    videoEmbed: "https://player.example.com/embed?id=1",
  });
  assert.equal(plan.src, "/api/video/ep001");
  assert.equal(plan.kind, "hls");
  assert.equal(
    plan.fallbackSrc,
    "https://dhls.cntv.kcdnvip.com/asp/hls/main.m3u8?maxbr=2048"
  );
  assert.equal(plan.embedFallbackUrl, "https://player.example.com/embed?id=1");
  assert.equal(plan.initialEmbed, false);
});

test("统一播放源：央视 HLS 分集在后台预览与儿童端得到相同决策", () => {
  const plan = playbackPlan({
    file: "/api/video/ep002",
    videoKind: "hls",
    videoPlatform: "cctv",
    videoStream:
      "https://hls.cntv.lxdns.com/asp/hls/main/0303000a/3/default/1A2E4700AC024da8B2D1EA19DF26330F/main.m3u8?maxbr=2048",
  });
  assert.equal(plan.src, "/api/video/ep002");
  assert.equal(plan.kind, "hls");
  assert.match(plan.fallbackSrc, /^https:\/\/hls\.cntv\.lxdns\.com\/.*main\.m3u8/);
});

test("统一播放源：videoUrl 含 .m3u8 的包装链接同样识别为 HLS（三端一致）", () => {
  const plan = playbackPlan({
    file: "/api/video/ep004",
    videoKind: "page",
    videoPlatform: "generic",
    videoUrl: "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn.example.com/20221215/abc/index.m3u8",
    videoStream: "https://cdn.example.com/20221215/abc/index.m3u8",
  });
  assert.equal(plan.src, "/api/video/ep004");
  assert.equal(plan.kind, "hls");
  assert.equal(plan.fallbackSrc, "https://cdn.example.com/20221215/abc/index.m3u8");
});

test("统一播放源：B 站即使标为 embed 也走服务端直链代理，不启用跨域内嵌", () => {
  const plan = playbackPlan({
    id: "ep003",
    file: "/api/video/ep003",
    videoUrl: "https://www.bilibili.com/video/BV1xx/?p=2",
    videoKind: "embed",
    videoPlatform: "bilibili",
    videoEmbed: "https://player.bilibili.com/player.html?bvid=BV1xx&page=2&autoplay=0",
    videoStream: "https://example.com/stream.mp4",
  });
  assert.equal(plan.initialEmbed, false);
  assert.equal(plan.hasSource, true);
  assert.equal(plan.src, "/api/video/ep003");
  assert.equal(plan.fallbackSrc, "https://example.com/stream.mp4");
  assert.equal(plan.embedFallbackUrl, "");
  assert.equal(plan.embedPlatform, "bilibili");
});

test("统一播放源：其余平台 embed 类型直接纯净内嵌，不再叠加原生回退", () => {
  const plan = playbackPlan({
    file: "/api/video/ep003",
    videoKind: "embed",
    videoPlatform: "youtube",
    videoEmbed: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=0",
    videoStream: "https://example.com/stream.mp4",
  });
  assert.equal(plan.initialEmbed, true);
  assert.equal(plan.hasSource, true);
  assert.equal(plan.src, "");
  assert.equal(plan.fallbackSrc, "");
  assert.equal(plan.embedFallbackUrl, "");
  assert.equal(plan.embedPlatform, "youtube");
});

test("统一播放源：外部直链不启用代理回退，无内嵌地址时失败仅显示错误", () => {
  const plan = playbackPlan({
    file: "https://cdn.example.com/video.mp4",
    videoKind: "direct",
    videoStream: "https://cdn.example.com/other.mp4",
  });
  assert.equal(plan.src, "https://cdn.example.com/video.mp4");
  assert.equal(plan.kind, "direct");
  assert.equal(plan.fallbackSrc, "");
  assert.equal(plan.embedFallbackUrl, "");
});

test("统一播放源：未绑定视频不产生任何播放地址", () => {
  const plan = playbackPlan({ file: "", videoKind: "" });
  assert.equal(plan.hasSource, false);
  assert.equal(plan.initialEmbed, false);
  assert.equal(plan.src, "");
  assert.equal(plan.fallbackSrc, "");
  assert.equal(plan.embedFallbackUrl, "");
});

test("统一播放源：流地址与 HLS 辅助判定", () => {
  assert.equal(isStreamableFile("/api/media/a.mp4"), true);
  assert.equal(isStreamableFile("/api/video/ep1"), true);
  assert.equal(isStreamableFile("https://a.com/b.m3u8"), true);
  assert.equal(isStreamableFile("//cdn.a.com/b.mp4"), true);
  assert.equal(isStreamableFile("uploads/demo.mp4"), false);
  assert.equal(isStreamableFile(""), false);
  assert.equal(isHttpUrl("https://a.com/x"), true);
  assert.equal(isHttpUrl("/api/video/ep1"), false);
  assert.equal(hasHlsHint("/api/video/ep1?src=a.m3u8"), true);
  assert.equal(hasHlsHint("https://a.com/video.mp4"), false);
});

test("统一播放源：央视 cdn20 / enc2 坏流回退改写为腾讯云 /asp/hls/ 兼容线路", () => {
  const guid = "d1c381eff616491ba690eff2f6548ac6";
  const plan = playbackPlan({
    file: "/api/video/ep003",
    videoKind: "hls",
    videoPlatform: "cctv",
    videoStream: `https://dhls2.cntv.cdn20.com/asp/enc2/hls/main/0303000a/3/default/${guid}/main.m3u8?maxbr=2048&contentid=161251027175538`,
  });
  assert.equal(plan.kind, "hls");
  assert.equal(
    plan.fallbackSrc,
    `https://newcntv.qcloudcdn.com/asp/hls/850/0303000a/3/default/${guid}/850.m3u8`
  );
  // 非央视域名原样返回
  assert.equal(cctvClientFallback("https://cdn.example.com/a/index.m3u8"), "https://cdn.example.com/a/index.m3u8");
  // 已是稳定 /asp/hls/ 线路时保持不变
  const stable = `https://hls.cntv.lxdns.com/asp/hls/main/0303000a/3/default/${guid}/main.m3u8?maxbr=2048`;
  assert.equal(cctvClientFallback(stable), stable);
});
