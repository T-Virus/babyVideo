import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 3100 + (process.pid % 800);
const base = `http://127.0.0.1:${port}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "babyvideo-api-test-"));
const ADMIN_KEY = crypto.randomBytes(64).toString("base64url");
const WRONG_KEY = crypto.randomBytes(64).toString("base64url");

let server = null;
let cctvMock = null;
let cctvMockBase = "";
let biliMockBase = "";
let biliFailPlayUrlOnce = false;
let biliHqCid = 0;
let biliPlayUrlQns = [];
let adminToken = "";

// B 站分P离线模拟数据（对应真实链接 BV1gJkHYZEbp 的 59 集中的 3 集样本）
const BILI_PAGES = [
  { cid: 27394508236, page: 1, part: "小老虎丹尼尔 第002 丹尼尔的野餐_高清 720P", duration: 738, first_frame: "/bili/frame-1.jpg" },
  { cid: 27394508842, page: 2, part: "小老虎丹尼尔 第003 丹尼尔参观学校_高清 720P", duration: 738, first_frame: "/bili/frame-2.jpg" },
  { cid: 27394771595, page: 3, part: "小老虎丹尼尔 第060 沙滩安全_高清 720P", duration: 738, first_frame: "/bili/frame-3.jpg" },
];

async function req(urlPath, { method = "GET", body, headers = {} } = {}) {
  const h = { "User-Agent": "babyvideo-api-test", ...headers };
  if (body !== undefined && !h["Content-Type"]) h["Content-Type"] = "application/json";
  const res = await fetch(base + urlPath, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, headers: res.headers };
}

const adminHeaders = () => ({ "X-Admin-Token": adminToken });

// 测试隔离：所有终端共享家庭额度，用例之间直接清空测试数据库中的今日用量
function clearUsage() {
  const db = new DatabaseSync(path.join(tmp, "baby.sqlite"));
  db.exec("DELETE FROM daily_usage");
  db.close();
}

// 央视网离线模拟上游：页面披露 var guid（同时放置 parentGuid 干扰项），接口返回 HLS 播放列表
async function startCctvMock() {
  const EP_GUID = "a7fe00a8a54f492a8f0598c020fa7f7f";
  const PARENT_GUID = "230347ad35b04c02b671155c95e78da8";
  // 老央视视频 GUID 混有大写字母，视频信息接口对 pid 大小写敏感
  const MIXED_GUID = "1A2E4700AC024da8B2D1EA19DF26330F";
  const tsBytes = Buffer.from("CCTV-MOCK-TS-DATA");
  const srv = http.createServer((rq, rs) => {
    const u = new URL(rq.url, "http://127.0.0.1");
    const p = u.pathname;
    if (!p.startsWith("/cctvpage/") && p.endsWith(".shtml")) {
      const guid = p.includes("VIDE1366017331204457") ? MIXED_GUID : EP_GUID;
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(`<!doctype html><html><head><title>《瑞奇宝宝5》 第1集 谦让</title>
        <meta property="og:title" content="《瑞奇宝宝5》 第1集 谦让">
        <meta property="og:image" content="//p4.img.cntv.cn/photoAlbum/mock.jpg">
      </head><body>
        <script>var parentGuid = "${PARENT_GUID}"; var videolength = "00:04:22";</script>
        <script>var guid = "${guid}"; var guid_Ad_VideoCode = guid;</script>
      </body></html>`);
      return;
    }
    if (p === "/cover.jpg") {
      rs.setHeader("Content-Type", "image/jpeg");
      rs.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
      return;
    }
    if (p === "/cctvapi/NewVideoset/getVideoAlbumInfoByVideoId") {
      rs.setHeader("Content-Type", "application/json; charset=utf-8");
      if (u.searchParams.get("id") === "VIDEfybrjX8eKHTHtNdxxptZ241023") {
        rs.end(JSON.stringify({
          data: {
            id: "VIDAQgYwAe7x4VDLkB2lIX5L241022",
            title: "依娜和恰恰",
            url: "https://edu.cctv.com/2024/10/22/VIDAQgYwAe7x4VDLkB2lIX5L241022.shtml",
            image: "http://p1.img.cctvpic.com/photoAlbum/vms/image/023b4629.png",
          },
        }));
        return;
      }
      rs.end(JSON.stringify({
        data: {
          id: "VIDAA5IVyglVxoCAgLZ7ASVB260401",
          title: "《布鲁伊》（第一季）",
          url: "https://tv.cctv.com/2026/04/01/VIDAA5IVyglVxoCAgLZ7ASVB260401.shtml",
          image: "http://p1.img.cctvpic.com/photoAlbum/vms/image/album.png",
        },
      }));
      return;
    }
    if (p === "/cctvpage/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml") {
      // 教育频道单集页：无 jsonData，只有推荐位里的其他 VIDE 链接（不应被当成分集）
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(`<!doctype html><html><head><title>依娜和恰恰 第1集 拥抱新的一天</title></head>
        <body><script>var guid = "41121c0c1f0b4339950d41b1e962e4d0";</script>
        <div class="pagelunbo"><a href="https://edu.cctv.com/2023/05/21/VIDEDXMwudiKkNeHLaHEiYHD230521.shtml">推荐视频</a></div>
        </body></html>`);
      return;
    }
    if (p === "/cctvpage/2024/10/22/VIDAQgYwAe7x4VDLkB2lIX5L241022.shtml") {
      // 教育频道专辑页：分集以静态 <dl id="fpy_ind04"><dd> 渲染，列表外还有排行榜等其他 VIDE 链接
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(`<!doctype html><html><head><title>依娜和恰恰_教育_央视网(cctv.com)</title></head>
        <body><dl id="fpy_ind04">
          <dd><div class="img"><a title="依娜和恰恰 第1集 拥抱新的一天" href="https://edu.cctv.com/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml"><img width="120" height="90" src="//p5.img.cctvpic.com/img.gif" lazy="//p2.img.cctvpic.com/fmspic/2024/10/23/aaa-1.jpg"></a></div>
            <div class="text"><p><a title="依娜和恰恰 第1集 拥抱新的一天" href="https://edu.cctv.com/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml">依娜和恰恰 第1集 拥抱新的一天</a></p></div></dd>
          <dd><div class="img"><a title="依娜和恰恰 第2集 爸爸辛苦了" href="https://edu.cctv.com/2024/10/23/VIDE0JUzs0gcSAuchjFsvD8r241023.shtml"><img width="120" height="90" lazy="//p4.img.cctvpic.com/fmspic/2024/10/23/bbb-1.jpg"></a></div>
            <div class="text"><p><a title="依娜和恰恰 第2集 爸爸辛苦了" href="https://edu.cctv.com/2024/10/23/VIDE0JUzs0gcSAuchjFsvD8r241023.shtml">依娜和恰恰 第2集 爸爸辛苦了</a></p></div></dd>
          <dd><div class="text"><p><a title="依娜和恰恰 第3集 这是什么心情" href="https://edu.cctv.com/2024/10/23/VIDEb5dad8ea06c14ba695604eec9c609bfe.shtml">依娜和恰恰 第3集 这是什么心情</a></p></div></dd>
        </dl>
        <div class="ranking"><a href="http://tv.cctv.com/2013/04/15/VIDA1366015687043898.shtml" title="托马斯和朋友">托马斯和朋友</a></div>
        </body></html>`);
      return;
    }
    if (p === "/cctvpage/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end('<!doctype html><html><body>var guid = "d1c381eff616491ba690eff2f6548ac6";</body></html>');
      return;
    }
    if (p === "/cctvpage/2026/04/01/VIDAA5IVyglVxoCAgLZ7ASVB260401.shtml") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        "<!doctype html><html><body><script>\n" +
          "var jsonData1=[];\n" +
          "var jsonData2=[{" +
          "'title':'《布鲁伊1》 第1集 神奇的木琴'," +
          "'img':'http://p4.img.cctvpic.com/fmspic/2026/03/27/d1c381eff616491ba690eff2f6548ac6-1.jpg'," +
          "'url':'https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml'" +
          "},{" +
          "'title':'《布鲁伊1》 第2集 医院'," +
          "'img':'//p3.img.cctvpic.com/fmspic/2026/03/27/part2.jpg'," +
          "'url':'https://tv.cctv.com/2026/03/27/VIDErG0hsa0kbZw9p2ZS0ljs260327.shtml'" +
          "},{" +
          "'title':'《布鲁伊1》 第51集 爸爸陪我们'," +
          "'img':''," +
          "'url':'https://tv.cctv.com/2026/04/01/VIDEauto000051.shtml'" +
          "}];\n</script></body></html>"
      );
      return;
    }
    if (p === "/api/getHttpVideoInfo.do") {
      const pid = u.searchParams.get("pid");
      if (pid === MIXED_GUID.toLowerCase()) {
        rs.setHeader("Content-Type", "application/json; charset=utf-8");
        rs.end(JSON.stringify({ ack: "no", status: "004", tip_msg: "该视频不存在，请观看其他视频" }));
        return;
      }
      const isEp = pid === EP_GUID || pid === MIXED_GUID;
      rs.setHeader("Content-Type", "application/json; charset=utf-8");
      rs.end(JSON.stringify({
        ack: "yes",
        status: "001",
        title: pid === MIXED_GUID ? "少儿台视频资料 芝麻街 大鸟看世界 20110726" : (isEp ? "《瑞奇宝宝5》 第1集 谦让" : "《动画大放映》 20260110 06:00"),
        image: "https://p3.img.cntv.cn/fmspic/mock.jpg",
        video: { totalLength: isEp ? "261.72" : "5400" },
        hls_url: `${cctvMockBase}/hls/${isEp ? "ep" : "full"}/main.m3u8`,
        // 真实央视响应：hls_url 仅 480x270，manifest 各线路含 720p 多码率
        manifest: {
          hls_enc2_url: `${cctvMockBase}/hls/hd/main.m3u8`,
          hls_h5e_url: `${cctvMockBase}/hls/ep/main.m3u8`,
          hls_enc_url: `${cctvMockBase}/hls/ep/main.m3u8`,
          hls_audio_url: `${cctvMockBase}/hls/ep/main.m3u8`,
        },
      }));
      return;
    }
    if (p === "/hls/hd/main.m3u8") {
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end(
        "#EXTM3U\n" +
          "#EXT-X-STREAM-INF:BANDWIDTH=460800,RESOLUTION=480x270\n/hls/hd/450.m3u8\n" +
          "#EXT-X-STREAM-INF:BANDWIDTH=2048000,RESOLUTION=1280x720\n/hls/hd/2000.m3u8\n"
      );
      return;
    }
    if (p === "/hls/hd/2000.m3u8") {
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end("#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10.000000,\n2000.ts\n");
      return;
    }
    if (p === "/hls/hd/2000.ts") {
      rs.setHeader("Content-Type", "video/mp2t");
      rs.end("CCTV-MOCK-HD-TS-DATA");
      return;
    }
    if (p === "/hls/ep/main.m3u8") {
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=460800,RESOLUTION=480x270\n/450/450.m3u8\n");
      return;
    }
    if (p === "/450/450.m3u8") {
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end("#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10.000000,\n0.ts\n#EXTINF:10.000000,\n1.ts\n");
      return;
    }
    if (p === "/450/0.ts" || p === "/hls/ep/0.ts") {
      rs.setHeader("Content-Type", "video/mp2t");
      rs.end(tsBytes);
      return;
    }
    // 模拟公网服务器出口 IP 被央视主 CDN 拒绝 403，备用线路正常
    if (p === `/asp/hls/main/0303000a/3/default/${EP_GUID}/main.m3u8`) {
      rs.statusCode = 403;
      rs.end("Forbidden");
      return;
    }
    if (p === `/alt/main/0303000a/3/default/${EP_GUID}/main.m3u8`) {
      rs.setHeader("Access-Control-Allow-Origin", "*");
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=460800,RESOLUTION=480x270\n/alt/450/0303000a/3/default/" + EP_GUID + "/450.m3u8\n");
      return;
    }
    if (p === `/alt/450/0303000a/3/default/${EP_GUID}/450.m3u8`) {
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end("#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10.000000,\n0.ts\n");
      return;
    }
    if (p === `/alt/450/0303000a/3/default/${EP_GUID}/0.ts`) {
      rs.setHeader("Content-Type", "video/mp2t");
      rs.end(tsBytes);
      return;
    }
    if (p === "/macplay/1.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      const player = {
        flag: "play",
        encrypt: 0,
        url: `${cctvMockBase}/hls/ep/main.m3u8`,
        from: "lzm3u8",
      };
      rs.end(
        `<!doctype html><html><head><title>macCMS播放页</title></head><body>` +
          `<script type="text/javascript">var player_aaaa=${JSON.stringify(player)};</script></body></html>`
      );
      return;
    }
    if (p === "/hls/ep2/main.m3u8") {
      rs.setHeader("Content-Type", "application/x-mpegURL");
      rs.end("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=460800,RESOLUTION=480x270\n/450/450.m3u8\n");
      return;
    }
    if (p === "/macpage/1.html" || p === "/macpage/2.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      const player = {
        flag: "play",
        encrypt: 0,
        url:
          p === "/macpage/1.html"
            ? `${cctvMockBase}/hls/ep/main.m3u8`
            : `${cctvMockBase}/hls/ep2/main.m3u8`,
        link_next: p === "/macpage/1.html" ? "/macpage/2.html" : "",
        from: "rym3u8",
      };
      rs.end(
        `<!doctype html><html><head><title>macCMS列表页</title></head><body>` +
          `<script type="text/javascript">var player_aaaa=${JSON.stringify(player)};</script></body></html>`
      );
      return;
    }
    if (p === "/maccoll/1.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        `<!doctype html><html><head><title>动漫《测试合集》第01集在线观看-测试站</title></head><body>` +
          '<ul class="anthology-list-play size">' +
          '<li class="box border"><a class="hide cor4" href="/maccoll/1-2.html"><span>第02集</span></a></li>' +
          '<li class="box border"><a class="hide cor4" href="/maccoll/1-1.html"><span>第01集</span></a></li>' +
          "</ul></body></html>"
      );
      return;
    }
    if (p === "/maccoll/1-1.html" || p === "/maccoll/1-2.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      const ep = p === "/maccoll/1-1.html" ? 1 : 2;
      const player = {
        flag: "play",
        encrypt: 0,
        url:
          ep === 1
            ? `${cctvMockBase}/hls/ep/main.m3u8`
            : `${cctvMockBase}/hls/ep2/main.m3u8`,
        link: `/maccoll/1-${ep}.html`,
        link_next: ep === 1 ? "/maccoll/1-2.html" : "",
        nid: ep,
        sid: 1,
        id: 9001,
        from: "dyttm3u8",
        vod_data: { vod_name: "测试合集" },
      };
      rs.end(
        `<!doctype html><html><head><title>动漫《测试合集》第0${ep}集在线观看-测试站</title></head><body>` +
          `<script type="text/javascript">var player_aaaa=${JSON.stringify(player)};</script></body></html>`
      );
      return;
    }
    if (p === "/x/web-interface/view") {
      rs.setHeader("Content-Type", "application/json; charset=utf-8");
      rs.end(JSON.stringify({
        code: 0,
        message: "OK",
        data: {
          bvid: u.searchParams.get("bvid") || "BV1gJkHYZEbp",
          aid: 113669228728317,
          title: "【小老虎丹尼尔】 中文版育儿动画 中文动画 儿童动画片",
          pic: `${cctvMockBase}/bili/cover.jpg`,
          videos: BILI_PAGES.length,
          duration: BILI_PAGES.length * 738,
          pages: BILI_PAGES.map((pg) => ({ ...pg, first_frame: `${cctvMockBase}${pg.first_frame}` })),
        },
      }));
      return;
    }
    if (p === "/__bili/fail-once") {
      biliFailPlayUrlOnce = true;
      rs.setHeader("Content-Type", "application/json; charset=utf-8");
      rs.end(JSON.stringify({ ok: true }));
      return;
    }
    if (p === "/x/player/playurl") {
      const cid = u.searchParams.get("cid") || "";
      biliPlayUrlQns.push(Number(u.searchParams.get("qn") || 0));
      rs.setHeader("Content-Type", "application/json; charset=utf-8");
      if (biliFailPlayUrlOnce) {
        biliFailPlayUrlOnce = false;
        rs.end(JSON.stringify({ code: -412, message: "请求被拦截" }));
        return;
      }
      const hq = biliHqCid > 0 && Number(cid) === biliHqCid;
      rs.end(JSON.stringify({
        code: 0,
        message: "OK",
        data: {
          quality: hq ? 80 : 64,
          format: hq ? "mp41180" : "mp4720",
          durl: [{ order: 1, url: `${cctvMockBase}/bili/part-${cid}${hq ? "-hq" : ""}.mp4`, size: 1024 }],
        },
      }));
      return;
    }
    if (/^\/bili\/part-\d+(?:-hq)?\.mp4$/.test(p)) {
      rs.setHeader("Content-Type", "video/mp4");
      rs.end(Buffer.from("000000186674797069736f6d", "hex"));
      return;
    }
    if (/^\/bili\/(?:cover|frame-\d+)\.jpg$/.test(p)) {
      rs.setHeader("Content-Type", "image/jpeg");
      rs.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
      return;
    }
    rs.statusCode = 404;
    rs.end("not found");
  });
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  cctvMockBase = `http://127.0.0.1:${srv.address().port}`;
  return srv;
}

before(async () => {
  cctvMock = await startCctvMock();
  biliMockBase = cctvMockBase;
  server = spawn(
    process.execPath,
    [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port)],
    {
      cwd: root,
      env: {
        ...process.env,
        BABY_DB_PATH: path.join(tmp, "baby.sqlite"),
        BABY_UPLOAD_DIR: path.join(tmp, "uploads"),
        BABY_ADMIN_KEY: ADMIN_KEY,
        BABY_ADMIN_SECRET: "integration-test-secret",
        BABY_CCTV_API_BASE: cctvMockBase,
        BABY_CCTV_WEB_API_BASE: `${cctvMockBase}/cctvapi`,
        BABY_CCTV_PAGE_BASE: `${cctvMockBase}/cctvpage`,
        BABY_CCTV_ALTERNATE_BASES: `${cctvMockBase}/alt`,
        BABY_BILIBILI_API_BASE: biliMockBase,
      },
      stdio: "ignore",
    }
  );
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(base + "/api/bootstrap");
      if (r.ok) return;
    } catch {
      /* 服务尚未就绪 */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Next 服务启动超时");
});

after(async () => {
  if (cctvMock) {
    await new Promise((resolve) => cctvMock.close(resolve));
  }
  if (server && !server.killed) {
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1000);
      server.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    // 临时目录清理失败不影响测试结论（Windows 上 SQLite WAL 可能短暂占用）
  }
});

test("首次启动为空库，不含任何演示/模拟数据", async () => {
  const boot = await req("/api/bootstrap");
  assert.equal(boot.status, 200);
  assert.deepEqual(boot.json.data.collections, []);
  assert.deepEqual(boot.json.data.episodes, []);

  const reset = await req("/api/reset-demo", { method: "POST" });
  assert.equal(reset.status, 404);
});

test("写接口未授权一律 401", async () => {
  const writes = [
    ["/api/settings", { method: "POST", body: { dailyLimitMin: 60 } }],
    ["/api/settings", { method: "PATCH", body: { birthday: "2020-01-01" } }],
    ["/api/collections", { method: "POST", body: { title: "恶意合集" } }],
    ["/api/episodes", { method: "POST", body: { title: "恶意分集", collectionId: "c1" } }],
    ["/api/import/bulk", { method: "POST", body: { raw: "<dd></dd>" } }],
  ];
  for (const [urlPath, opts] of writes) {
    const r = await req(urlPath, opts);
    assert.equal(r.status, 401, `${urlPath} ${opts.method} 应拒绝未授权访问`);
    assert.equal(r.json.ok, false);
  }
});

test("自报设备标识与设备凭证一律忽略，所有终端共享 default 家庭额度", async () => {
  const r = await req("/api/bootstrap?deviceId=fake-1", {
    headers: { "X-Device-Id": "fake-1", "X-Device-Token": "forged-token" },
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.settings.deviceId, "default");

  const usage = await req("/api/usage", {
    method: "POST",
    headers: { "X-Device-Id": "fake-2", "X-Device-Token": "forged-token" },
    body: { sec: 12 },
  });
  assert.equal(usage.status, 200);
  assert.equal(usage.json.data.deviceId, "default");

  const other = await req("/api/bootstrap", { headers: { "X-Device-Id": "fake-3" } });
  assert.equal(other.json.data.settings.dailyUsedSec, usage.json.data.usedSec);
  clearUsage();
});

test("超长授权密钥登录后可修改设置；客户端 dayKey 伪造被忽略", async () => {
  const bad = await req("/api/auth/login", { method: "POST", body: { key: WRONG_KEY } });
  assert.equal(bad.status, 401);

  const login = await req("/api/auth/login", { method: "POST", body: { key: ADMIN_KEY } });
  assert.equal(login.status, 200);
  assert.ok(login.json.data.token);
  assert.ok(login.headers.get("set-cookie")?.includes("HttpOnly"));
  adminToken = login.json.data.token;

  // 直接传 X-Admin-Key 亦可访问写接口
  const direct = await req("/api/settings", {
    method: "POST",
    headers: { "X-Admin-Key": ADMIN_KEY },
    body: { dailyLimitMin: 10 },
  });
  assert.equal(direct.status, 200);

  const s = await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { dailyLimitMin: 5, dayKey: "2020-01-01" },
  });
  assert.equal(s.status, 200);
  assert.equal(s.json.data.dailyLimitSec, 300);
  assert.notEqual(s.json.data.dayKey, "2020-01-01");

  const usage = await req("/api/usage", {
    method: "POST",
    body: { sec: 30, dayKey: "2020-01-01" },
  });
  assert.equal(usage.status, 200);
  assert.ok(usage.json.data.usedSec >= 30);
  assert.notEqual(usage.json.data.dayKey, "2020-01-01");

  const fakeDay = await req("/api/usage?dayKey=2020-01-01");
  assert.equal(fakeDay.json.data.dayKey, usage.json.data.dayKey);
  assert.equal(fakeDay.json.data.usedSec, usage.json.data.usedSec);
});

test("AI 爬虫 / 探测路径被拦截，正常请求携带安全响应头", async () => {
  const bot = await req("/api/bootstrap", {
    headers: { "User-Agent": "GPTBot/1.2 (+https://openai.com/gptbot)" },
  });
  assert.equal(bot.status, 403);
  assert.equal(bot.json.ok, false);
  assert.match(bot.json.error, /AI/);

  const scanner = await req("/api/bootstrap", {
    headers: { "User-Agent": "sqlmap/1.8#stable (https://sqlmap.org)" },
  });
  assert.equal(scanner.status, 403);

  const probe = await req("/.env");
  assert.equal(probe.status, 403);

  const normal = await req("/api/bootstrap");
  assert.equal(normal.status, 200);
  assert.equal(normal.headers.get("x-robots-tag"), "noindex, nofollow, noarchive, noimageindex");
});

test("不提供设备管理接口，设备配对路由全部 404", async () => {
  const list = await req("/api/devices", { headers: adminHeaders() });
  assert.equal(list.status, 404);
  const pair = await req("/api/devices/pair", {
    method: "POST",
    headers: adminHeaders(),
    body: { label: "测试平板" },
  });
  assert.equal(pair.status, 404);
  const del = await req("/api/devices/dev-1", {
    method: "DELETE",
    headers: adminHeaders(),
  });
  assert.equal(del.status, 404);
});

test("每日上限耗尽后闸门返回 DailyLock，且无法靠伪造日期绕过", async () => {
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "测试合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "测试分集",
      file: "/api/media/test.mp4",
      playable: true,
    },
  });
  assert.equal(ep.status, 201);
  const playable = ep.json.data;

  clearUsage();
  const full = await req("/api/usage", { method: "POST", body: { sec: 600 } });
  assert.equal(full.json.data.usedSec, 300);
  assert.equal(full.json.data.dailyLocked, true);

  const gate = await req("/api/gate/evaluate", {
    method: "POST",
    body: { episodeId: playable.id, sessionUsedSec: 0, dayKey: "2020-01-01" },
  });
  assert.equal(gate.status, 200);
  assert.equal(gate.json.data.result, "DailyLock");
  clearUsage();
  await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { resetLimits: true },
  });
});

// ---------------- 外链视频接入（直链 / HLS / 网页解析 / 纯净内嵌 / 代理） ----------------

function buildTestMp4(durationSec, timescale = 1000) {
  const ftyp = Buffer.alloc(16);
  ftyp.writeUInt32BE(16, 0);
  ftyp.write("ftyp", 4, "latin1");
  ftyp.write("isom", 8, "latin1");
  const mvhd = Buffer.alloc(28);
  mvhd.writeUInt32BE(28, 0);
  mvhd.write("mvhd", 4, "latin1");
  mvhd.writeUInt32BE(timescale, 20);
  mvhd.writeUInt32BE(Math.round(durationSec * timescale), 24);
  const moov = Buffer.alloc(36);
  moov.writeUInt32BE(36, 0);
  moov.write("moov", 4, "latin1");
  mvhd.copy(moov, 8);
  return Buffer.concat([ftyp, moov]);
}

test("外链视频：解析直链 / HLS / 网页 / 内嵌并由服务端代理播放", async (t) => {
  const mp4 = buildTestMp4(95);
  const segBytes = Buffer.from([0x47, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const masterM3u8 =
    "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nlow/index.m3u8\n";
  const variantM3u8 =
    "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:20\n" +
    "#EXTINF:10.0,\nseg0.ts\n#EXTINF:20.0,\nseg1.ts\n#EXT-X-ENDLIST\n";

  const upstream = http.createServer((rq, rs) => {
    const u = new URL(rq.url, "http://local");
    const p = u.pathname;
    if (p === "/sample.mp4" || p === "/files/clip.mp4") {
      rs.setHeader("Content-Type", "video/mp4");
      rs.setHeader("Accept-Ranges", "bytes");
      const m = rq.headers.range && /^bytes=(\d*)-(\d*)$/.exec(rq.headers.range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), mp4.length - 1) : mp4.length - 1;
        rs.statusCode = 206;
        rs.setHeader("Content-Range", `bytes ${start}-${end}/${mp4.length}`);
        rs.setHeader("Content-Length", String(end - start + 1));
        rs.end(mp4.subarray(start, end + 1));
        return;
      }
      rs.end(mp4);
      return;
    }
    if (p === "/bad-length.mp4") {
      // 模拟 CDN 在 HTTP/2 下声明的 content-length 远大于实际 body 字节数
      rs.setHeader("Content-Type", "video/mp4");
      rs.setHeader("Content-Length", "9999");
      rs.end(Buffer.from("short-body"));
      return;
    }
    if (p === "/master.m3u8") {
      rs.setHeader("Content-Type", "application/vnd.apple.mpegurl");
      rs.end(masterM3u8);
      return;
    }
    if (p === "/low/index.m3u8") {
      rs.setHeader("Content-Type", "application/vnd.apple.mpegurl");
      rs.end(variantM3u8);
      return;
    }
    if (p === "/low/seg0.ts" || p === "/low/seg1.ts") {
      rs.setHeader("Content-Type", "video/mp2t");
      rs.end(segBytes);
      return;
    }
    if (p === "/cover.png") {
      rs.setHeader("Content-Type", "image/png");
      rs.end(Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"));
      return;
    }
    if (p === "/watch.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        `<!doctype html><html><head><title>兜底标题</title>
        <meta property="og:title" content="网页动画" />
        <meta property="og:video" content="/files/clip.mp4" />
        <meta property="og:image" content="/cover.png" />
        <meta property="og:video:duration" content="42" />
        </head><body>page with only platform chrome that must never be shown by the player</body></html>`
      );
      return;
    }
    if (p === "/embed.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        `<!doctype html><html><head><title>内嵌页</title></head><body>
        <iframe src="https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&autoplay=1&danmaku=1"></iframe>
        </body></html>`
      );
      return;
    }
    if (p === "/plain.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end("<!doctype html><html><head><title>没有视频</title></head><body>nothing</body></html>");
      return;
    }
    rs.statusCode = 404;
    rs.end("not found");
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const up = `http://127.0.0.1:${upstream.address().port}`;
  t.after(() => new Promise((resolve) => upstream.close(resolve)));

  const noAuth = await req("/api/video/resolve", {
    method: "POST",
    body: { url: `${up}/sample.mp4` },
  });
  assert.equal(noAuth.status, 401);

  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "外链视频合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const colId = col.json.data.id;

  // 1) 直链：支持整段分享文案，自动探测时长
  const direct = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `分享给你 ${up}/sample.mp4 快来看` },
  });
  assert.equal(direct.status, 200);
  assert.equal(direct.json.data.kind, "direct");
  assert.equal(direct.json.data.durationSec, 95);
  assert.equal(direct.json.data.url, `${up}/sample.mp4`);

  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "直链分集",
      duration: 95,
      videoUrl: direct.json.data.url,
      videoKind: "direct",
      playable: true,
    },
  });
  assert.equal(ep.status, 201);
  const epData = ep.json.data;
  assert.equal(epData.file, `/api/video/${epData.id}`);
  assert.equal(epData.videoUrl, `${up}/sample.mp4`);
  assert.match(epData.source, /外链/);

  // 其他端读取（bootstrap）拿到同样的代理地址
  const boot = await req("/api/bootstrap");
  const bootEp = boot.json.data.episodes.find((x) => x.id === epData.id);
  assert.ok(bootEp);
  assert.equal(bootEp.file, `/api/video/${epData.id}`);
  assert.equal(bootEp.videoKind, "direct");

  // 代理：完整流与 Range 透传；不透传上游 Content-Length，
  // 避免 HTTP/2 上游长度声明与实际 body 不符时触发 undici UND_ERR_RES_CONTENT_LENGTH_MISMATCH
  const full = await fetch(`${base}/api/video/${epData.id}`);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("content-type"), "video/mp4");
  assert.equal(full.headers.get("content-length"), null);
  assert.ok(Buffer.from(await full.arrayBuffer()).equals(mp4));
  const ranged = await fetch(`${base}/api/video/${epData.id}`, {
    headers: { Range: "bytes=4-15" },
  });
  assert.equal(ranged.status, 206);
  assert.equal(ranged.headers.get("content-range"), `bytes 4-15/${mp4.length}`);
  assert.equal(ranged.headers.get("content-length"), null);
  assert.ok(Buffer.from(await ranged.arrayBuffer()).equals(mp4.subarray(4, 16)));

  // 未签名 / 伪造签名的流代理一律 403
  const unsigned = await fetch(
    `${base}/api/video/stream?u=${Buffer.from(`${up}/sample.mp4`).toString("base64url")}`
  );
  assert.equal(unsigned.status, 403);
  const forged = await fetch(
    `${base}/api/video/stream?u=${Buffer.from(`${up}/sample.mp4`).toString("base64url")}&s=forged`
  );
  assert.equal(forged.status, 403);

  // 2) HLS：播放列表改写为签名代理地址，分片可正常取回
  const hls = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/master.m3u8` },
  });
  assert.equal(hls.status, 200);
  assert.equal(hls.json.data.kind, "hls");
  assert.equal(hls.json.data.durationSec, 30);
  const hlsEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "HLS 分集",
      duration: 30,
      videoUrl: hls.json.data.url,
      videoKind: "hls",
      playable: true,
    },
  });
  assert.equal(hlsEp.status, 201);
  const playlistRes = await fetch(`${base}/api/video/${hlsEp.json.data.id}`);
  assert.equal(playlistRes.status, 200);
  assert.match(playlistRes.headers.get("content-type") || "", /mpegurl/);
  const playlistText = await playlistRes.text();
  assert.ok(playlistText.includes("#EXTM3U"));
  assert.ok(!/^low\/index\.m3u8$/m.test(playlistText), "变体地址应被改写");
  const variantLine = playlistText
    .split(/\r?\n/)
    .find((l) => l.includes("/api/video/stream?"));
  assert.ok(variantLine);
  const variantRes = await fetch(base + variantLine);
  assert.equal(variantRes.status, 200);
  const variantText = await variantRes.text();
  const segLine = variantText
    .split(/\r?\n/)
    .find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine);
  const segRes = await fetch(base + segLine);
  assert.equal(segRes.status, 200);
  assert.ok(Buffer.from(await segRes.arrayBuffer()).equals(segBytes));

  // 3) 通用网页：抽取 og:video / 标题 / 时长 / 封面，播放走服务端代理
  const page = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/watch.html` },
  });
  assert.equal(page.status, 200);
  assert.equal(page.json.data.kind, "page");
  assert.equal(page.json.data.platform, "generic");
  assert.equal(page.json.data.title, "网页动画");
  assert.equal(page.json.data.durationSec, 42);
  assert.equal(page.json.data.streamUrl, `${up}/files/clip.mp4`);
  assert.match(page.json.data.cover, /^\/api\/media\/covers\//);
  const coverRes = await fetch(base + page.json.data.cover);
  assert.equal(coverRes.status, 200);
  const pageEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "网页解析分集",
      duration: 42,
      videoUrl: page.json.data.url,
      videoKind: "page",
      videoPlatform: "generic",
      videoEmbed: page.json.data.embedUrl,
      videoStream: page.json.data.streamUrl,
      playable: true,
    },
  });
  assert.equal(pageEp.status, 201);
  const pagePlay = await fetch(`${base}/api/video/${pageEp.json.data.id}`);
  assert.equal(pagePlay.status, 200);
  assert.ok(Buffer.from(await pagePlay.arrayBuffer()).equals(mp4));

  // 4) 仅内嵌的网页：生成纯净内嵌地址（关闭弹幕/自动播放由播放器接管），代理接口返回 415
  const embed = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/embed.html` },
  });
  assert.equal(embed.status, 200);
  assert.equal(embed.json.data.kind, "embed");
  assert.match(embed.json.data.embedUrl, /player\.bilibili\.com\/player\.html/);
  assert.match(embed.json.data.embedUrl, /danmaku=0/);
  assert.match(embed.json.data.embedUrl, /autoplay=0/);
  assert.ok(!embed.json.data.embedUrl.includes("danmaku=1"));
  const embedEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "内嵌分集",
      duration: 60,
      videoUrl: embed.json.data.url,
      videoKind: "embed",
      videoPlatform: embed.json.data.platform,
      videoEmbed: embed.json.data.embedUrl,
      playable: true,
    },
  });
  assert.equal(embedEp.status, 201);
  assert.equal(embedEp.json.data.file, `/api/video/${embedEp.json.data.id}`);
  const embedPlay = await fetch(`${base}/api/video/${embedEp.json.data.id}`);
  assert.equal(embedPlay.status, 415);

  // 5) 无视频网页 / 非法链接拒绝
  const badPage = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/plain.html` },
  });
  assert.equal(badPage.status, 400);
  assert.equal(badPage.json.ok, false);
  const badUrl = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: "javascript:alert(1)" },
  });
  assert.equal(badUrl.status, 400);
  const badCreate = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: { collectionId: colId, title: "非法外链", videoUrl: "javascript:alert(1)", videoKind: "direct" },
  });
  assert.equal(badCreate.status, 400);

  // 上游 Content-Length 与实际 body 不符：不向下游透传长度，且响应管道优雅收尾
  const badLenEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "长度声明异常",
      videoUrl: `${up}/bad-length.mp4`,
      videoKind: "direct",
    },
  });
  assert.equal(badLenEp.status, 201);
  const badLenRes = await fetch(`${base}/api/video/${badLenEp.json.data.id}`);
  assert.equal(badLenRes.status, 200);
  assert.equal(badLenRes.headers.get("content-length"), null);
  assert.equal(Buffer.from(await badLenRes.arrayBuffer()).toString("utf8"), "short-body");

  // 6) 外链切回本地：清空外链字段后 file 不再返回代理地址（即使未显式传 file）
  const cleared = await req(`/api/episodes/${epData.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: {
      videoUrl: "",
      videoKind: "local",
      videoPlatform: "",
      videoEmbed: "",
      videoStream: "",
      playable: false,
      source: "尚未绑定",
    },
  });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.json.data.videoUrl, undefined);
  assert.equal(cleared.json.data.file, "");
  assert.equal(cleared.json.data.videoKind, undefined);
  const afterClear = await fetch(`${base}/api/video/${epData.id}`);
  assert.equal(afterClear.status, 404);
});

// ---------------- 外链播放稳健性：已存源优先、防盗链 Referer 回退、HLS 后缀别名 ----------------

test("外链播放：优先复用已保存源并回写缓存，防盗链自动回退 Referer，HLS 支持 .m3u8 后缀别名", async (t) => {
  const mp4 = buildTestMp4(12);
  let pageHits = 0;
  const upstream = http.createServer((rq, rs) => {
    const u = new URL(rq.url, "http://local");
    const p = u.pathname;
    if (p === "/page/1.html") {
      pageHits += 1;
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        `<!doctype html><html><head><title>已存源页面</title>` +
          `<meta property="og:video" content="/files/clip.mp4" /></head></html>`
      );
      return;
    }
    if (p === "/page/hits") {
      rs.end(String(pageHits));
      return;
    }
    if (p === "/files/clip.mp4") {
      rs.setHeader("Content-Type", "video/mp4");
      rs.end(mp4);
      return;
    }
    if (p === "/hot/page.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        `<!doctype html><html><head><title>防盗链页面</title>` +
          `<meta property="og:video" content="/hot/index.m3u8" /></head></html>`
      );
      return;
    }
    if (p === "/hot/index.m3u8" || p === "/hot/seg.ts") {
      // 仅放行空 Referer：带任何 Referer 都按盗链拒绝
      if (rq.headers.referer) {
        rs.statusCode = 403;
        rs.end("hotlink forbidden");
        return;
      }
      if (p.endsWith(".m3u8")) {
        rs.setHeader("Content-Type", "application/vnd.apple.mpegurl");
        rs.end("#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:4.000000,\nseg.ts\n#EXT-X-ENDLIST\n");
      } else {
        rs.setHeader("Content-Type", "video/mp2t");
        rs.end("HOT-TS");
      }
      return;
    }
    if (p === "/dead/1.html") {
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end(
        `<!doctype html><html><head><title>死链</title><script>var player_aaaa=` +
          `${JSON.stringify({ encrypt: 0, url: "/dead/missing.m3u8" })};</script></head></html>`
      );
      return;
    }
    rs.statusCode = 404;
    rs.end("not found");
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const up = `http://127.0.0.1:${upstream.address().port}`;
  t.after(() => new Promise((resolve) => upstream.close(resolve)));

  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "外链稳健性合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const colId = col.json.data.id;

  // 1) 已保存 videoStream 的 page 分集直接播放，不再回源抓页面
  const resolved = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/page/1.html` },
  });
  assert.equal(resolved.status, 200, resolved.json.error);
  assert.equal(resolved.json.data.kind, "page");
  const hitsAfterResolve = Number(await (await fetch(`${up}/page/hits`)).text());
  assert.equal(hitsAfterResolve, 1);

  const savedEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "已存源分集",
      duration: 12,
      playable: true,
      videoUrl: resolved.json.data.url,
      videoKind: "page",
      videoPlatform: "generic",
      videoStream: resolved.json.data.streamUrl,
    },
  });
  assert.equal(savedEp.status, 201);
  const savedPlay = await fetch(`${base}/api/video/${savedEp.json.data.id}`);
  assert.equal(savedPlay.status, 200);
  assert.ok(Buffer.from(await savedPlay.arrayBuffer()).equals(mp4));
  assert.equal(
    Number(await (await fetch(`${up}/page/hits`)).text()),
    1,
    "播放已存源不应回源抓页面"
  );

  // 2) 无缓存源的旧记录：播放时解析一次并回写 videoStream，第二次播放不再抓页面
  const legacyEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "旧记录分集",
      duration: 12,
      playable: true,
      videoUrl: `${up}/page/1.html`,
      videoKind: "page",
      videoPlatform: "",
      videoStream: "",
    },
  });
  assert.equal(legacyEp.status, 201);
  const legacyPlay = await fetch(`${base}/api/video/${legacyEp.json.data.id}`);
  assert.equal(legacyPlay.status, 200);
  assert.equal(Number(await (await fetch(`${up}/page/hits`)).text()), 2);
  const legacyPlay2 = await fetch(`${base}/api/video/${legacyEp.json.data.id}`);
  assert.equal(legacyPlay2.status, 200);
  assert.equal(
    Number(await (await fetch(`${up}/page/hits`)).text()),
    2,
    "解析结果应回写缓存"
  );
  const legacyList = await req(`/api/episodes?collectionId=${colId}`);
  const legacySaved = legacyList.json.data.find((e) => e.id === legacyEp.json.data.id);
  assert.equal(legacySaved.videoStream, `${up}/files/clip.mp4`);

  // 3) 防盗链：带 Referer 被 403 时自动改用空 Referer 重试，播放列表与分片均可代理
  const hotEp = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: colId,
      title: "防盗链分集",
      duration: 4,
      playable: true,
      videoUrl: `${up}/hot/page.html`,
      videoKind: "page",
      videoPlatform: "generic",
      videoStream: `${up}/hot/index.m3u8`,
    },
  });
  assert.equal(hotEp.status, 201);
  const hotMain = await fetch(`${base}/api/video/${hotEp.json.data.id}`);
  assert.equal(hotMain.status, 200, await hotMain.clone().text());
  assert.match(hotMain.headers.get("content-type") || "", /mpegurl/i);
  const hotText = await hotMain.text();
  assert.ok(hotText.includes("#EXTM3U"));
  const segLine = hotText.split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine);
  const hotSeg = await fetch(base + segLine);
  assert.equal(hotSeg.status, 200, await hotSeg.clone().text());
  assert.equal(await hotSeg.text(), "HOT-TS");

  // 4) HLS .m3u8 后缀别名（HarmonyOS Video / Safari 依赖后缀识别 HLS）
  const aliasMain = await fetch(`${base}/api/video/${hotEp.json.data.id}/index.m3u8`);
  assert.equal(aliasMain.status, 200, await aliasMain.clone().text());
  assert.match(aliasMain.headers.get("content-type") || "", /mpegurl/i);
  assert.ok((await aliasMain.text()).includes("#EXTM3U"));

  // 5) 解析出的 .m3u8 实际是死链（404）时不应保存为可用视频源
  const dead = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/dead/1.html` },
  });
  assert.equal(dead.status, 400);
  assert.match(dead.json.error, /未能从该网页解析出视频源/);
});

test("播放器包装链接（analysis.php?v=<m3u8>）：直接取参数内视频源、来源页作 Referer 并可代理播放", async (t) => {
  let wrapperHits = 0;
  const referers = [];
  const upstream = http.createServer((rq, rs) => {
    const u = new URL(rq.url, "http://local");
    const p = u.pathname;
    if (p === "/player/analysis.php" || p === "/player/") {
      wrapperHits += 1;
      rs.setHeader("Content-Type", "text/html; charset=utf-8");
      rs.end("<!doctype html><html><body>player shell</body></html>");
      return;
    }
    if (p === "/wplay/index.m3u8") {
      referers.push(rq.headers.referer || "");
      rs.setHeader("Content-Type", "application/vnd.apple.mpegurl");
      rs.end("#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:4.000000,\nseg.ts\n#EXT-X-ENDLIST\n");
      return;
    }
    if (p === "/wplay/seg.ts") {
      referers.push(rq.headers.referer || "");
      rs.setHeader("Content-Type", "video/mp2t");
      rs.end("WRAP-TS");
      return;
    }
    rs.statusCode = 404;
    rs.end("not found");
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const up = `http://127.0.0.1:${upstream.address().port}`;
  t.after(() => new Promise((resolve) => upstream.close(resolve)));

  const tittle = encodeURIComponent("动漫《微观小世界》第01集在线观看");
  const wrapperUrl =
    `${up}/player/analysis.php?v=${up}/wplay/index.m3u8` +
    `&next=https://www.iysdq2.com/vodplay/63381-1-2.html&tittle=${tittle}`;

  const resolved = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: wrapperUrl },
  });
  assert.equal(resolved.status, 200, resolved.json.error);
  assert.equal(resolved.json.data.kind, "hls");
  assert.equal(resolved.json.data.streamUrl, `${up}/wplay/index.m3u8`);
  assert.match(resolved.json.data.title, /微观小世界/);
  assert.equal(wrapperHits, 0, "包装链接应直接取参数内视频源，不再抓播放器页面");

  // 另一常见形态：/player/?url=<m3u8>
  const resolved2 = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${up}/player/?url=${up}/wplay/index.m3u8&tittle=${tittle}` },
  });
  assert.equal(resolved2.status, 200, resolved2.json.error);
  assert.equal(resolved2.json.data.kind, "hls");
  assert.equal(resolved2.json.data.streamUrl, `${up}/wplay/index.m3u8`);

  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "包装链接合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "第01集",
      duration: 4,
      playable: true,
      videoUrl: resolved.json.data.url,
      videoKind: resolved.json.data.kind,
      videoPlatform: resolved.json.data.platform,
      videoStream: resolved.json.data.streamUrl,
    },
  });
  assert.equal(ep.status, 201);
  referers.length = 0;
  const main = await fetch(`${base}/api/video/${ep.json.data.id}`);
  assert.equal(main.status, 200, await main.clone().text());
  assert.match(main.headers.get("content-type") || "", /mpegurl/i);
  const text = await main.text();
  assert.ok(text.includes("#EXTM3U"));
  const segLine = text.split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine);
  const seg = await fetch(base + segLine);
  assert.equal(seg.status, 200, await seg.clone().text());
  assert.equal(await seg.text(), "WRAP-TS");
  assert.ok(referers.length >= 2);
  assert.ok(
    referers.every((r) => r === "https://www.iysdq2.com/"),
    `包装链接应使用 next 来源页作 Referer，实际：${JSON.stringify(referers)}`
  );
});

// ---------------- 平台链接识别与纯净内嵌地址 ----------------

test("平台链接识别：B站/YouTube/腾讯/优酷/土豆/抖音生成纯净内嵌地址", async () => {
  const cases = [
    {
      url: "https://www.bilibili.com/bangumi/play/ep123456",
      platform: "bilibili",
      embedHas: "ep_id=123456",
    },
    {
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      platform: "youtube",
      embedHas: "youtube-nocookie.com/embed/dQw4w9WgXcQ",
      requires: ["rel=0", "iv_load_policy=3", "controls=0", "autoplay=0"],
    },
    {
      url: "https://youtu.be/dQw4w9WgXcQ",
      platform: "youtube",
      embedHas: "youtube-nocookie.com/embed/dQw4w9WgXcQ",
    },
    {
      url: "https://v.qq.com/x/page/m0123abc.html",
      platform: "tencent",
      embedHas: "vid=m0123abc",
    },
    {
      url: "https://v.qq.com/x/cover/mzc00200abc/m0123abc.html",
      platform: "tencent",
      embedHas: "vid=m0123abc",
    },
    {
      url: "https://v.youku.com/v_show/id_XNDEyMzQ.html",
      platform: "youku",
      embedHas: "player.youku.com/embed/XNDEyMzQ",
    },
    {
      url: "https://play.tudou.com/v_show/id_XNDk4MzQ1NTE4MA==.html",
      platform: "tudou",
      embedHas: "player.youku.com/embed/XNDk4MzQ1NTE4MA==",
    },
    {
      url: "https://www.douyin.com/video/7123456789012345678",
      platform: "douyin",
      embedHas: "vid=7123456789012345678",
    },
  ];
  for (const c of cases) {
    const res = await req("/api/video/resolve", {
      method: "POST",
      headers: adminHeaders(),
      body: { url: c.url },
    });
    assert.equal(res.status, 200, `${c.url} -> ${res.json.error}`);
    assert.equal(res.json.data.kind, "embed", c.url);
    assert.equal(res.json.data.platform, c.platform, c.url);
    assert.ok(res.json.data.embedUrl.includes(c.embedHas), `${c.url} embedUrl=${res.json.data.embedUrl}`);
    assert.ok(res.json.data.embedUrl.includes("autoplay=0"), c.url);
    for (const token of c.requires ?? []) {
      assert.ok(res.json.data.embedUrl.includes(token), `${c.url} 缺少 ${token}`);
    }
  }
  // 仿冒域名不得被误判为平台链接（否则会套用平台 Referer 与内嵌地址）
  const spoof = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: "https://evilbilibili.com/video/BV1GJ411x7h7" },
  });
  assert.notEqual(spoof.json.data?.platform, "bilibili");
  const tudouSpoof = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: "https://eviltudou.com/v_show/id_XNDk4MzQ1NTE4MA==.html" },
  });
  assert.notEqual(tudouSpoof.json.data?.platform, "tudou");
});

test("央视网页面识别分集 GUID 并解析 HLS 源，播放代理改写分片", async () => {
  const rawUrl =
    "https://tv.cctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml?spm=C55899450127.PGm7WxgwlTKs.0.0";
  const resolved = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: rawUrl },
  });
  assert.equal(resolved.status, 200, resolved.json.error);
  assert.equal(resolved.json.data.platform, "cctv");
  assert.equal(resolved.json.data.kind, "hls");
  assert.equal(resolved.json.data.sourceLabel, "外链 HLS · 央视网");
  // 必须取 var guid（分集），而不是 parentGuid（整期节目）
  assert.equal(resolved.json.data.title, "《瑞奇宝宝5》 第1集 谦让");
  assert.equal(resolved.json.data.durationSec, 262);
  // 默认优先 hls_url 稳定兼容线路：网宿高清线路部分片源码流损坏，三端解出彩条花屏
  assert.equal(resolved.json.data.streamUrl, `${cctvMockBase}/hls/ep/main.m3u8`);
  assert.match(resolved.json.data.note || "", /稳定兼容/);
  assert.equal(resolved.json.data.coverUrl, "https://p3.img.cntv.cn/fmspic/mock.jpg");

  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "央视网合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "《瑞奇宝宝5》 第1集 谦让",
      duration: 262,
      playable: true,
      source: "外链 · 央视网",
      videoUrl: resolved.json.data.url,
      videoKind: resolved.json.data.kind,
      videoPlatform: resolved.json.data.platform,
      videoStream: resolved.json.data.streamUrl,
    },
  });
  assert.equal(ep.status, 201);
  assert.equal(ep.json.data.file, `/api/video/${ep.json.data.id}`);

  // 播放代理：master -> variant -> 分片全链路签名改写
  const mainPlay = await fetch(`${base}/api/video/${ep.json.data.id}`);
  assert.equal(mainPlay.status, 200);
  assert.match(mainPlay.headers.get("content-type") || "", /mpegurl/i);
  const mainText = await mainPlay.text();
  assert.ok(mainText.includes("#EXTM3U"));
  // 稳定线路为单变体 master，代理保留原变体并签名改写分片
  assert.equal(mainText.split("#EXT-X-STREAM-INF:").length - 1, 1);
  assert.match(mainText, /RESOLUTION=480x270/);
  const variantLine = mainText.split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(variantLine);
  const variantRes = await fetch(base + variantLine);
  assert.equal(variantRes.status, 200);
  const variantText = await variantRes.text();
  const segLine = variantText.split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine);
  const segRes = await fetch(base + segLine);
  assert.equal(segRes.status, 200);
  assert.equal(await segRes.text(), "CCTV-MOCK-TS-DATA");

  // 链接直接带 guid 时无需抓页面
  const withGuid = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      url: "https://tv.cctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml?guid=a7fe00a8a54f492a8f0598c020fa7f7f",
    },
  });
  assert.equal(withGuid.status, 200, withGuid.json.error);
  assert.equal(withGuid.json.data.platform, "cctv");
  assert.equal(withGuid.json.data.title, "《瑞奇宝宝5》 第1集 谦让");

  // 老视频 GUID 含大写字母：接口区分大小写，必须原样透传
  const legacy = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: "https://tv.cctv.cn/2011/07/27/VIDE1366017331204457.shtml" },
  });
  assert.equal(legacy.status, 200, legacy.json.error);
  assert.equal(legacy.json.data.kind, "hls");
  assert.equal(legacy.json.data.platform, "cctv");
  assert.equal(legacy.json.data.title, "少儿台视频资料 芝麻街 大鸟看世界 20110726");
  assert.equal(legacy.json.data.durationSec, 262);
  const legacyGuid = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      url: "https://tv.cctv.cn/2011/07/27/VIDE1366017331204457.shtml?guid=1A2E4700AC024da8B2D1EA19DF26330F",
    },
  });
  assert.equal(legacyGuid.status, 200, legacyGuid.json.error);
  assert.equal(legacyGuid.json.data.title, "少儿台视频资料 芝麻街 大鸟看世界 20110726");

  // 仿冒域名不得识别为央视网
  const spoof = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: "https://evilecctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml" },
  });
  assert.notEqual(spoof.json.data?.platform, "cctv");
});

test("央视主 CDN 返回 403 时自动切换备用线路，三端代理链路仍可播放", async () => {
  const GUID = "a7fe00a8a54f492a8f0598c020fa7f7f";
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "央视备用线路合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "备用线路测试",
      duration: 262,
      playable: true,
      videoUrl: "https://tv.cctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml",
      videoKind: "hls",
      videoPlatform: "cctv",
      videoStream: `${cctvMockBase}/asp/hls/main/0303000a/3/default/${GUID}/main.m3u8?maxbr=2048`,
    },
  });
  assert.equal(ep.status, 201);

  const main = await fetch(`${base}/api/video/${ep.json.data.id}`);
  assert.equal(main.status, 200, await main.clone().text());
  assert.match(main.headers.get("content-type") || "", /mpegurl/i);
  const variantLine = (await main.text()).split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(variantLine, "主播放列表须改写为签名地址");
  const variant = await fetch(base + variantLine);
  assert.equal(variant.status, 200, await variant.clone().text());
  const segLine = (await variant.text()).split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine, "子播放列表须改写为签名分片");
  const seg = await fetch(base + segLine, { headers: { Range: "bytes=0-1023" } });
  assert.equal(seg.status, 200);
  assert.equal(await seg.text(), "CCTV-MOCK-TS-DATA");
});

test("央视历史低清 HLS 分集默认保持稳定兼容线路，不自动升级到花屏高清线路", async () => {
  const GUID = "a7fe00a8a54f492a8f0598c020fa7f7f";
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "央视高清升级合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "历史低清央视分集",
      duration: 262,
      playable: true,
      videoUrl: "https://tv.cctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml",
      videoKind: "hls",
      videoPlatform: "cctv",
      videoStream: `https://hls.cntv.lxdns.com/asp/hls/main/0303000a/3/default/${GUID}/main.m3u8?maxbr=2048`,
    },
  });
  assert.equal(ep.status, 201);

  const main = await fetch(`${base}/api/video/${ep.json.data.id}`);
  assert.equal(main.status, 200, await main.clone().text());
  const mainText = await main.text();
  // 主线路 403 时切到备用兼容 line，不回源升级到网宿 720p（该线路码流会花屏）
  assert.match(mainText, /RESOLUTION=480x270/);
  assert.doesNotMatch(mainText, /RESOLUTION=1280x720/);
  const variantLine = mainText.split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(variantLine);
  const variant = await fetch(base + variantLine);
  assert.equal(variant.status, 200);
  const segLine = (await variant.text()).split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine);
  const seg = await fetch(base + segLine);
  assert.equal(seg.status, 200);
  assert.match(seg.headers.get("content-type") || "", /video\/mp2t/);
  assert.ok((await seg.arrayBuffer()).byteLength > 0);

  const list = await req(`/api/episodes?collectionId=${encodeURIComponent(col.json.data.id)}`);
  assert.equal(
    list.json.data[0].videoStream,
    `https://hls.cntv.lxdns.com/asp/hls/main/0303000a/3/default/${GUID}/main.m3u8?maxbr=2048`
  );
});

// ---------------- 删除合集级联清理分集 ----------------

test("删除合集级联清理分集，不给三端留孤儿数据", async () => {
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "级联删除合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const colId = col.json.data.id;
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: { collectionId: colId, title: "级联删除分集", duration: 30, playable: true },
  });
  assert.equal(ep.status, 201);

  const del = await req(`/api/collections/${colId}`, {
    method: "DELETE",
    headers: adminHeaders(),
  });
  assert.equal(del.status, 200);
  const boot = await req("/api/bootstrap");
  assert.equal(boot.status, 200);
  assert.ok(!boot.json.data.collections.some((x) => x.id === colId));
  assert.ok(!boot.json.data.episodes.some((x) => x.id === ep.json.data.id));
});

// ---------------- 所有外链视频源受同一观看时长闸门约束 ----------------

test("直链/HLS/网页解析/平台内嵌均受每日与单次观看时长限制", async () => {
  clearUsage();
  await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { resetLimits: true },
  });

  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "外链时长合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const colId = col.json.data.id;

  const sources = [
    { kind: "direct", videoUrl: "https://media.example.com/a.mp4" },
    { kind: "hls", videoUrl: "https://media.example.com/a.m3u8" },
    { kind: "page", videoUrl: "https://www.bilibili.com/video/BV1GJ411x7h7" },
    { kind: "embed", videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
  ];
  const episodes = [];
  for (const s of sources) {
    const ep = await req("/api/episodes", {
      method: "POST",
      headers: adminHeaders(),
      body: {
        collectionId: colId,
        title: `外链 ${s.kind}`,
        duration: 120,
        playable: true,
        videoUrl: s.videoUrl,
        videoKind: s.kind,
        videoEmbed: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      },
    });
    assert.equal(ep.status, 201, `${s.kind} 创建失败: ${ep.json.error}`);
    assert.equal(ep.json.data.file, `/api/video/${ep.json.data.id}`);
    episodes.push(ep.json.data);
  }

  const gate = (episodeId, sessionUsedSec = 0) =>
    req("/api/gate/evaluate", {
      method: "POST",
      body: { episodeId, sessionUsedSec },
    });

  // 额度充足：全部视频源放行
  for (const ep of episodes) {
    const g = await gate(ep.id);
    assert.equal(g.status, 200);
    assert.equal(g.json.data.result, "Allow", `${ep.videoKind} 初始应放行`);
  }

  // 单次上限耗尽（探索档 15 分钟）：全部转为 OnceLimit
  const once = await req("/api/usage", {
    method: "POST",
    body: { sec: 900 },
  });
  assert.equal(once.json.data.usedSec, 900);
  for (const ep of episodes) {
    const g = await gate(ep.id, 900);
    assert.equal(g.json.data.result, "OnceLimit", `${ep.videoKind} 单次到点须拦截`);
  }

  // 每日上限耗尽（探索档 30 分钟）：全部转为 DailyLock
  const daily = await req("/api/usage", {
    method: "POST",
    body: { sec: 900 },
  });
  assert.equal(daily.json.data.usedSec, 1800);
  assert.equal(daily.json.data.dailyLocked, true);
  for (const ep of episodes) {
    const g = await gate(ep.id);
    assert.equal(g.json.data.result, "DailyLock", `${ep.videoKind} 每日到点须拦截`);
  }
  clearUsage();
});

// ---------------- 家长中心访问密码（仅门禁，不授予写权限） ----------------

test("家长中心访问密码：宝宝端设置/解锁/改密/后台重设与权限隔离", async () => {
  const init = await req("/api/parent-auth");
  assert.equal(init.status, 200);
  assert.equal(init.json.data.configured, false);
  assert.equal(init.json.data.authenticated, false);

  const post = (body, headers = {}) =>
    req("/api/parent-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body,
    });

  // 首次设置访问密码无需后台授权密钥，短密码仍被拒绝
  assert.equal((await post({ action: "setup", pin: "123" })).json.ok, false);
  const setup = await post({ action: "setup", pin: "246810" });
  assert.equal(setup.status, 200);
  assert.equal(setup.json.data.configured, true);
  assert.equal(setup.json.data.authenticated, true);
  const parentToken = setup.json.data.token;
  assert.ok(parentToken.length > 20);
  assert.ok((setup.headers.get("set-cookie") || "").includes("baby_parent="));
  assert.equal((await post({ action: "setup", pin: "999999" })).status, 400);

  // 错误密码限流（独立 IP 避免影响其他用例）
  const bruteHeaders = { "X-Forwarded-For": "10.9.8.7" };
  for (let i = 0; i < 5; i++) {
    const wrong = await post({ action: "verify", pin: "000000" }, bruteHeaders);
    assert.equal(wrong.status, 401, `第 ${i + 1} 次错误密码应 401`);
  }
  const locked = await post({ action: "verify", pin: "246810" }, bruteHeaders);
  assert.equal(locked.status, 429);
  assert.ok(locked.json.error.includes("秒后重试"));
  // 锁定期内不能通过 change 分支绕过限流试探当前密码
  const changeBypass = await post(
    { action: "change", pin: "246810", newPin: "111111" },
    bruteHeaders
  );
  assert.equal(changeBypass.status, 429);

  // 正确密码换取门禁会话，后台会话仍为未授权
  const verify = await post({ action: "verify", pin: "246810" });
  assert.equal(verify.status, 200, JSON.stringify(verify.json));
  assert.equal(verify.json.data.authenticated, true);
  const session = await req("/api/auth/session");
  assert.equal(session.json.data.authenticated, false);

  // 门禁令牌不能修改观看设置，也不能操作后台内容（含原生端 X-Admin-Token 槽位）
  const parentHeaders = { "X-Parent-Token": verify.json.data.token };
  const patch = await req("/api/settings", {
    method: "PATCH",
    headers: parentHeaders,
    body: { dailyLimitMin: 25 },
  });
  assert.equal(patch.status, 401);
  const nativePatch = await req("/api/settings", {
    method: "POST",
    headers: { "X-Admin-Token": parentToken },
    body: { dailyLimitMin: 20 },
  });
  assert.equal(nativePatch.status, 401);
  const forbidden = await req("/api/collections", {
    method: "POST",
    headers: parentHeaders,
    body: { title: "越权合集", minAge: 0, maxAge: 144, zones: ["探索"] },
  });
  assert.equal(forbidden.status, 401);

  // 后台授权密钥仍可修改观看设置
  const adminPatch = await req("/api/settings", {
    method: "PATCH",
    headers: adminHeaders(),
    body: { dailyLimitMin: 25 },
  });
  assert.equal(adminPatch.status, 200);
  assert.equal(adminPatch.json.data.dailyLimitSec, 1500);

  // 在宝宝端家长中心修改访问密码：旧密码失效，新密码生效
  assert.equal((await post({ action: "change", pin: "000000", newPin: "135790" })).status, 401);
  const changed = await post(
    { action: "change", pin: "246810", newPin: "135790" },
    parentHeaders
  );
  assert.equal(changed.status, 200);
  assert.equal((await post({ action: "verify", pin: "246810" })).status, 401);
  assert.equal((await post({ action: "verify", pin: "135790" })).status, 200);
  // 改密后旧门禁令牌立即失效（含已保存的原生端令牌）
  const stale = await req("/api/parent-auth", { headers: parentHeaders });
  assert.equal(stale.json.data.authenticated, false);

  // 忘记密码：仅后台授权可重设或关闭门禁
  assert.equal((await post({ action: "change", newPin: "975318" })).status, 401);
  const reset = await post({ action: "change", newPin: "975318", adminKey: ADMIN_KEY });
  assert.equal(reset.status, 200);
  assert.equal((await post({ action: "verify", pin: "975318" })).status, 200);
  const resetStale = await req("/api/parent-auth", {
    headers: { "X-Parent-Token": changed.json.data.token },
  });
  assert.equal(resetStale.json.data.authenticated, false);
  assert.equal((await post({ action: "disable" })).status, 401);
  const disabled = await post({ action: "disable" }, adminHeaders());
  assert.equal(disabled.status, 200);
  assert.equal(disabled.json.data.configured, false);
});

test("本地媒体 Range：支持后缀 bytes=-N（ExoPlayer 探测尾部 moov）与非法范围 416", async () => {
  const payload = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz"); // 36 字节
  const form = new FormData();
  form.append("kind", "cover");
  form.append("file", new Blob([payload], { type: "image/png" }), "range.png");
  const up = await fetch(`${base}/api/upload`, {
    method: "POST",
    headers: { "User-Agent": "babyvideo-api-test", ...adminHeaders() },
    body: form,
  });
  assert.equal(up.status, 201);
  const { url } = (await up.json()).data;

  const suffix = await fetch(`${base}${url}`, {
    headers: { "User-Agent": "babyvideo-api-test", Range: "bytes=-5" },
  });
  assert.equal(suffix.status, 206);
  assert.equal(suffix.headers.get("content-range"), "bytes 31-35/36");
  assert.equal(await suffix.text(), "vwxyz");

  const mid = await fetch(`${base}${url}`, {
    headers: { "User-Agent": "babyvideo-api-test", Range: "bytes=10-14" },
  });
  assert.equal(mid.status, 206);
  assert.equal(await mid.text(), "abcde");

  const openEnd = await fetch(`${base}${url}`, {
    headers: { "User-Agent": "babyvideo-api-test", Range: "bytes=32-" },
  });
  assert.equal(openEnd.status, 206);
  assert.equal(await openEnd.text(), "wxyz");

  const bad = await fetch(`${base}${url}`, {
    headers: { "User-Agent": "babyvideo-api-test", Range: "bytes=-0" },
  });
  assert.equal(bad.status, 416);
});

test("后台批量导入：识别长文本包裹 HTML 中的链接并一键入库，重复导入自动跳过", async () => {
  const raw = [
    '@long-text:"<div class="list_box">',
    '<long_text_quote><div class="list_box"><dl id="fpy_ind04">',
    '<dd><div class="img"><a href="https://tv.cctv.com/2026/03/30/VIDEqFl7e2CLlnjgeg93CK6l260330.shtml" title="《布鲁伊1》 第41集 爸爸和妈妈"></a></div>',
    '<div class="text"><p><a href="https://tv.cctv.com/2026/03/30/VIDEqFl7e2CLlnjgeg93CK6l260330.shtml" title="《布鲁伊1》 第41集 爸爸和妈妈">《布鲁伊1》 第41集 爸爸和妈妈</a></p></div></dd>',
    '<dd class="end"><div class="text"><p><a href="https://tv.cctv.com/2026/03/30/VIDEwZQSrQfzl1zgOgVtzsE6260330.shtml" title="《布鲁伊1》 第42集 捉迷藏">《布鲁伊1》 第42集 捉迷藏</a></p></div></dd>',
    '<div style="height:20px;" class="vspace"></div>',
    '<dd><div class="text"><p><a href="https://tv.cctv.com/2026/03/30/VIDEb29jXkQrCFz1Km4BqXxX260330.shtml" title="《布鲁伊1》 第43集 露营">《布鲁伊1》 第43集 露营</a></p></div></dd>',
    '</dl></div></long_text_quote>',
  ].join("");

  const r = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      raw,
      newCollection: { cat: ["emotion"], zones: ["探索"], minAge: 36, maxAge: 72 },
      resolveVideos: false,
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.created, 3);
  assert.equal(r.json.data.skipped, 0);
  assert.equal(r.json.data.failed, 0);
  assert.equal(r.json.data.collection.title, "布鲁伊1");
  assert.deepEqual(r.json.data.collection.zones, ["探索"]);

  const list = await req(`/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`);
  assert.equal(list.status, 200);
  assert.equal(list.json.data.length, 3);
  assert.deepEqual(
    list.json.data.map((e) => [e.no, e.title, e.videoKind, e.videoPlatform]),
    [
      [41, "爸爸和妈妈", "page", "cctv"],
      [42, "捉迷藏", "page", "cctv"],
      [43, "露营", "page", "cctv"],
    ]
  );
  assert.equal(
    list.json.data[0].videoUrl,
    "https://tv.cctv.com/2026/03/30/VIDEqFl7e2CLlnjgeg93CK6l260330.shtml"
  );

  // 重复导入相同内容：全部识别为已存在，不产生重复分集
  const again = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      raw,
      newCollection: { cat: ["emotion"] },
      resolveVideos: false,
    },
  });
  assert.equal(again.status, 200);
  assert.equal(again.json.data.created, 0);
  assert.equal(again.json.data.skipped, 3);

  // 条目回填模式：支持下载 HTML 中提取的封面图
  const withCover = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: r.json.data.collection.id,
      resolveVideos: false,
      items: [
        {
          url: "https://tv.cctv.com/2026/03/31/VIDELnoPccoPTlRow9icjAf6260331.shtml",
          title: "爸爸陪我们",
          no: 51,
          coverUrl: `${cctvMockBase}/cover.jpg`,
        },
      ],
    },
  });
  assert.equal(withCover.status, 200);
  assert.equal(withCover.json.data.created, 1);
  const created = (await req(`/api/episodes?id=${withCover.json.data.details[0].episodeId}`)).json.data;
  assert.ok(created.cover.startsWith("/api/media/covers/"));
  const img = await fetch(`${base}${created.cover}`);
  assert.equal(img.status, 200);
  assert.match(img.headers.get("content-type") || "", /image\//);

  // 缺省集数按列表顺序自增，导入已有合集时接续已有最大集数（51）
  const autoNo = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: r.json.data.collection.id,
      resolveVideos: false,
      items: [
        { url: "https://tv.cctv.com/2026/04/01/VIDEauto0001.shtml", title: "自动一" },
        { url: "https://tv.cctv.com/2026/04/01/VIDEauto0002.shtml", title: "自动二" },
      ],
    },
  });
  assert.equal(autoNo.status, 200);
  assert.equal(autoNo.json.data.created, 2);
  const autoList = await req(`/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`);
  assert.deepEqual(autoList.json.data.map((e) => e.no), [41, 42, 43, 51, 52, 53]);
});

test("批量导入后台任务：立即返回 jobId，轮询完成并支持 macCMS player_aaaa 解析", async () => {
  const unauth = await req("/api/import/bulk?jobId=job-x");
  assert.equal(unauth.status, 401);

  const missing = await req("/api/import/bulk?jobId=not-found", { headers: adminHeaders() });
  assert.equal(missing.status, 404);

  const start = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      newCollection: {
        title: "后台任务合集",
        cat: ["emotion"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      items: [
        { url: `${cctvMockBase}/macplay/1.html`, title: "第1集", no: 1 },
        { url: `${cctvMockBase}/macplay/1.html?ep=2`, title: "第2集", no: 2 },
      ],
      resolveVideos: true,
      async: true,
    },
  });
  assert.equal(start.status, 200);
  assert.ok(start.json.data.jobId);
  assert.equal(start.json.data.status, "queued");
  assert.equal(start.json.data.total, 2);
  assert.equal(start.json.data.skipped, 0);
  const collectionId = start.json.data.collection.id;

  let snap = null;
  for (let i = 0; i < 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const poll = await req(
      `/api/import/bulk?jobId=${encodeURIComponent(start.json.data.jobId)}`,
      { headers: adminHeaders() }
    );
    assert.equal(poll.status, 200);
    snap = poll.json.data;
    if (snap.status === "done" || snap.status === "error") break;
  }
  assert.equal(snap?.status, "done");
  assert.equal(snap.id, start.json.data.jobId);
  assert.equal(snap.total, 2);
  assert.equal(snap.processed, 2);
  assert.equal(snap.created, 2);
  assert.equal(snap.skipped, 0);
  assert.equal(snap.failed, 0);
  assert.equal(snap.details.length, 2);
  assert.equal(snap.collection.id, collectionId);

  const eps = await req(`/api/episodes?collectionId=${encodeURIComponent(collectionId)}`);
  assert.equal(eps.status, 200);
  assert.equal(eps.json.data.length, 2);
  const first = eps.json.data.find((e) => e.no === 1);
  assert.equal(first.videoKind, "page");
  assert.match(first.videoStream, /\/hls\/ep\/main\.m3u8$/);
  assert.equal(first.duration, 20);
});

test("包装模板 + 相对链接列表：逐集解析真实源并重建包装链接入库", async () => {
  const template = `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}`;
  const raw = [
    `${template} 这部分需要，拼接`,
    '<ul class="anthology-list-play size">',
    '<li class="box border"><a class="hide cor4" href="/macpage/1.html"><span>第01集</span></a></li>',
    '<li class="box border"><a class="hide cor4" href="/macpage/2.html"><span>第02集</span></a></li>',
    "</ul>",
  ].join("\n");
  const r = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      raw,
      newCollection: {
        title: "模板拼接测试",
        cat: ["emotion"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      resolveVideos: true,
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.created, 2);
  assert.equal(r.json.data.failed, 0);

  const list = await req(
    `/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`
  );
  assert.equal(list.status, 200);
  const ep1 = list.json.data.find((e) => e.no === 1);
  const ep2 = list.json.data.find((e) => e.no === 2);
  assert.ok(ep1 && ep2);
  // 每集包装链接的 v 替换为该集真实 m3u8，next 替换为下一集页面
  assert.equal(
    ep1.videoUrl,
    `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}/macpage/2.html`
  );
  assert.equal(ep1.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
  assert.equal(
    ep2.videoUrl,
    `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep2/main.m3u8&next=${cctvMockBase}/macpage/2.html`
  );
  assert.equal(ep2.videoStream, `${cctvMockBase}/hls/ep2/main.m3u8`);

  // 包装链接入库后仍可正常代理播放
  for (const ep of [ep1, ep2]) {
    const res = await fetch(`${base}/api/video/${ep.id}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /#EXTM3U/);
  }
});

test("多条包装链接共用同一 v 值（只改了 next）：按各条 next 页面重解析真实源，不会全是同一集", async () => {
  const shared = `${cctvMockBase}/hls/ep/main.m3u8`;
  const wrapper = (n) =>
    `${cctvMockBase}/player/analysis.php?v=${shared}&next=${cctvMockBase}/macpage/${n}.html&t=dupv`;
  const html =
    '<ul class="anthology-list-play size">' +
    `<li class="box border"><a class="hide cor4" href="${wrapper(2)}"><span>第02集</span></a></li>` +
    `<li class="box border"><a class="hide cor4" href="${wrapper(1)}"><span>第01集</span></a></li>` +
    "</ul>";
  const r = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      raw: html,
      newCollection: {
        title: "共用v值修复测试",
        cat: ["emotion"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      resolveVideos: true,
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.created, 2);
  assert.equal(r.json.data.failed, 0);

  const list = await req(
    `/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`
  );
  assert.equal(list.status, 200);
  const ep1 = list.json.data.find((e) => e.no === 1);
  const ep2 = list.json.data.find((e) => e.no === 2);
  assert.ok(ep1 && ep2);
  // 第1集取到 /macpage/1.html 的源，第2集取到 /macpage/2.html 的源，不再共用同一个
  assert.equal(ep1.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
  assert.equal(ep2.videoStream, `${cctvMockBase}/hls/ep2/main.m3u8`);
  assert.equal(
    ep1.videoUrl,
    `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}/macpage/2.html&t=dupv`
  );
  assert.equal(
    ep2.videoUrl,
    `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep2/main.m3u8&next=${cctvMockBase}/macpage/2.html&t=dupv`
  );
  for (const ep of [ep1, ep2]) {
    const res = await fetch(`${base}/api/video/${ep.id}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /#EXTM3U/);
  }
});

test("采集站合集页链接：自动采集该页全部分集并生成逐集包装链接导入", async () => {
  const unauth = await req("/api/import/expand", {
    method: "POST",
    body: { url: `${cctvMockBase}/maccoll/1.html` },
  });
  assert.equal(unauth.status, 401);

  const expand = await req("/api/import/expand", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: `${cctvMockBase}/maccoll/1.html` },
  });
  assert.equal(expand.status, 200);
  assert.equal(expand.json.data.expanded, true);
  assert.equal(expand.json.data.collectionTitle, "测试合集");
  const items = expand.json.data.items;
  assert.equal(items.length, 2);
  assert.equal(items[0].no, 1);
  assert.equal(items[0].title, "第01集");
  assert.equal(items[0].series, "测试合集");
  assert.equal(
    items[0].url,
    `https://p.dqplayer.top:8899/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8` +
      `&next=${cctvMockBase}/maccoll/1-2.html` +
      `&tittle=${encodeURIComponent("动漫《测试合集》第01集在线观看")}`
  );
  assert.equal(items[1].no, 2);
  assert.equal(
    items[1].url,
    `https://p.dqplayer.top:8899/player/analysis.php?v=${cctvMockBase}/hls/ep2/main.m3u8` +
      `&next=${cctvMockBase}/maccoll/1-2.html` +
      `&tittle=${encodeURIComponent("动漫《测试合集》第02集在线观看")}`
  );

  const expandRaw = await req("/api/import/expand", {
    method: "POST",
    headers: { ...adminHeaders(), "X-Forwarded-For": "127.0.0.9" },
    body: { raw: `合集 ${cctvMockBase}/maccoll/1.html` },
  });
  assert.equal(expandRaw.status, 200);
  assert.equal(expandRaw.json.data.expanded, true);
  assert.equal(expandRaw.json.data.items.length, 2);

  // 直接粘贴合集页链接调用批量导入：自动展开并逐集入库
  const r = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      raw: `${cctvMockBase}/maccoll/1.html`,
      newCollection: {
        title: "合集页采集测试",
        cat: ["emotion"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      resolveVideos: true,
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.created, 2);
  assert.equal(r.json.data.failed, 0);

  const list = await req(
    `/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`
  );
  assert.equal(list.status, 200);
  const ep1 = list.json.data.find((e) => e.no === 1);
  const ep2 = list.json.data.find((e) => e.no === 2);
  assert.ok(ep1 && ep2);
  assert.equal(ep1.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
  assert.equal(ep2.videoStream, `${cctvMockBase}/hls/ep2/main.m3u8`);
  for (const ep of [ep1, ep2]) {
    const res = await fetch(`${base}/api/video/${ep.id}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /#EXTM3U/);
  }
});

test("B站视频链接：自动展开分P列表并逐集解析视频源导入", async () => {
  const biliUrl =
    "https://www.bilibili.com/video/BV1gJkHYZEbp/?vd_source=264297a806caf8f6a81393bdc530547b&spm_id_from=333.788.videopod.episodes";
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.10" };

  const unauth = await req("/api/import/expand", {
    method: "POST",
    body: { url: biliUrl },
  });
  assert.equal(unauth.status, 401);

  const expand = await req("/api/import/expand", {
    method: "POST",
    headers,
    body: { url: biliUrl },
  });
  assert.equal(expand.status, 200);
  assert.equal(expand.json.data.expanded, true);
  assert.equal(expand.json.data.collectionTitle, "小老虎丹尼尔");
  assert.equal(expand.json.data.coverUrl, `${biliMockBase}/bili/cover.jpg`);
  const items = expand.json.data.items;
  assert.equal(items.length, 3);
  assert.equal(items[0].url, "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1");
  assert.equal(items[0].no, 2);
  assert.equal(items[0].title, "丹尼尔的野餐");
  assert.equal(items[0].series, "小老虎丹尼尔");
  assert.equal(items[0].durationSec, 738);
  assert.equal(items[0].platform, "bilibili");
  assert.equal(items[2].url, "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=3");
  assert.equal(items[2].no, 60);
  assert.equal(items[2].title, "沙滩安全");

  // 逐行模式粘贴单条 B 站链接也会自动展开全部分P
  const expandLines = await req("/api/import/expand", {
    method: "POST",
    headers,
    body: { raw: biliUrl },
  });
  assert.equal(expandLines.status, 200);
  assert.equal(expandLines.json.data.items.length, 3);

  // 直接粘贴链接调用批量导入：自动展开并按分P逐集入库、逐集解析真实视频源
  const r = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      raw: biliUrl,
      newCollection: {
        title: "B站分P测试",
        cat: ["habit"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      resolveVideos: true,
    },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.created, 3);
  assert.equal(r.json.data.failed, 0);

  const list = await req(
    `/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`
  );
  assert.equal(list.status, 200);
  const eps = list.json.data.sort((a, b) => a.no - b.no);
  assert.deepEqual(eps.map((e) => e.no), [2, 3, 60]);
  for (const ep of eps) {
    const p = Number(new URL(ep.videoUrl).searchParams.get("p"));
    assert.equal(ep.videoPlatform, "bilibili");
    assert.equal(ep.duration, 738);
    assert.equal(ep.videoStream, `${biliMockBase}/bili/part-${BILI_PAGES[p - 1].cid}.mp4`);
    const res = await fetch(`${base}/api/video/${ep.id}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /video\/mp4/);
  }
});

test("B站逐行分P链接：补全分集标题/集号/时长/封面并逐集解析视频源", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.12" };
  const raw = BILI_PAGES.map((_, i) => `https://www.bilibili.com/video/BV1gJkHYZEbp/?p=${i + 1}`).join("\n");
  const r = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      mode: "lines",
      raw,
      newCollection: {
        title: "B站逐行分P测试",
        cat: ["habit"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      resolveVideos: true,
      skipDuplicates: false,
    },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.created, 3);
  assert.equal(r.json.data.failed, 0);

  const list = await req(
    `/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`
  );
  const eps = list.json.data.sort((a, b) => a.no - b.no);
  assert.deepEqual(eps.map((e) => e.no), [2, 3, 60]);
  assert.deepEqual(eps.map((e) => e.title), ["丹尼尔的野餐", "丹尼尔参观学校", "沙滩安全"]);
  for (const ep of eps) {
    assert.equal(ep.duration, 738);
    assert.ok(ep.videoStream);
    const res = await fetch(`${base}/api/video/${ep.id}`);
    assert.equal(res.status, 200);
    await res.body?.cancel().catch(() => {});
  }
});

test("B站 playurl 触发 -412 风控后刷新 Cookie 重试成功", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.13" };
  const prime = await fetch(`${biliMockBase}/__bili/fail-once`);
  assert.equal(prime.status, 200);
  const r = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      mode: "lines",
      raw: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1",
      newCollection: {
        title: "B站风控重试测试",
        cat: ["habit"],
        zones: ["启蒙"],
        minAge: 12,
        maxAge: 72,
      },
      resolveVideos: true,
      skipDuplicates: false,
    },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.created, 1);
  assert.equal(r.json.data.failed, 0);
  const list = await req(
    `/api/episodes?collectionId=${encodeURIComponent(r.json.data.collection.id)}`
  );
  assert.equal(list.json.data[0].videoStream, `${biliMockBase}/bili/part-${BILI_PAGES[0].cid}.mp4`);
});

test("B站按最高可用清晰度请求 qn=127 并按实际 quality 择优，无高档时回落片源上限", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.15" };
  biliPlayUrlQns = [];
  biliHqCid = 0;
  const low = await req("/api/video/resolve", {
    method: "POST",
    headers,
    body: { url: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1" },
  });
  assert.equal(low.status, 200, low.json.error);
  assert.equal(low.json.data.kind, "page");
  assert.equal(low.json.data.streamUrl, `${biliMockBase}/bili/part-${BILI_PAGES[0].cid}.mp4`);
  assert.match(low.json.data.note || "", /720P/);
  assert.deepEqual(biliPlayUrlQns, [127]);

  biliPlayUrlQns = [];
  biliHqCid = BILI_PAGES[0].cid;
  try {
    const hq = await req("/api/video/resolve", {
      method: "POST",
      headers,
      body: { url: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1" },
    });
    assert.equal(hq.status, 200, hq.json.error);
    assert.equal(hq.json.data.streamUrl, `${biliMockBase}/bili/part-${BILI_PAGES[0].cid}-hq.mp4`);
    assert.match(hq.json.data.note || "", /1080P/);
    // qn=127 已拿到 1080P，直接结束，不多发 playurl 请求加重风控
    assert.deepEqual(biliPlayUrlQns, [127]);
  } finally {
    biliHqCid = 0;
  }
});

test("B站历史逐行裸标题分集：重新导入同链接自动回写标题/集号/时长", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.14" };
  const col = await req("/api/collections", {
    method: "POST",
    headers,
    body: {
      title: "B站裸标题修复合集",
      cat: ["habit"],
      zones: ["启蒙"],
      minAge: 12,
      maxAge: 72,
      playable: true,
    },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers,
    body: {
      collectionId: col.json.data.id,
      title: "?p=1",
      no: 1,
      duration: 180,
      videoUrl: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1",
      videoKind: "page",
      videoPlatform: "bilibili",
      playable: true,
    },
  });
  assert.equal(ep.status, 201);

  const r = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      mode: "lines",
      raw: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1",
      collectionId: col.json.data.id,
      resolveVideos: true,
    },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.created, 0);
  assert.equal(r.json.data.skipped, 1);

  const after = await req(
    `/api/episodes?collectionId=${encodeURIComponent(col.json.data.id)}`
  );
  assert.equal(after.json.data.length, 1);
  assert.equal(after.json.data[0].title, "丹尼尔的野餐");
  assert.equal(after.json.data[0].no, 2);
  assert.equal(after.json.data[0].duration, 738);
  // 历史空视频源分集在播放时自动解析并回写
  const play = await fetch(`${base}/api/video/${after.json.data[0].id}`);
  assert.equal(play.status, 200);
  await play.body?.cancel().catch(() => {});
  const played = await req(
    `/api/episodes?collectionId=${encodeURIComponent(col.json.data.id)}`
  );
  assert.ok(played.json.data[0].videoStream);
});

test("B站历史 embed 条目也走服务端直链代理，不返回 415 或回退跨域内嵌", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.11" };
  const col = await req("/api/collections", {
    method: "POST",
    headers,
    body: {
      title: "B站兼容合集",
      cat: ["habit"],
      zones: ["启蒙"],
      minAge: 12,
      maxAge: 72,
      playable: true,
    },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers,
    body: {
      collectionId: col.json.data.id,
      title: "历史 embed 分集",
      duration: 738,
      videoUrl: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=2",
      videoKind: "embed",
      videoPlatform: "bilibili",
      videoEmbed:
        "https://player.bilibili.com/player.html?bvid=BV1gJkHYZEbp&page=2&high_quality=1&danmaku=0&autoplay=0",
      videoStream: "",
      playable: true,
    },
  });
  assert.equal(ep.status, 201);
  const eid = ep.json.data.id;

  const res = await fetch(`${base}/api/video/${eid}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /video\/mp4/);
  await res.body?.cancel().catch(() => {});

  const after = await fetch(`${base}/api/episodes?collectionId=${encodeURIComponent(col.json.data.id)}`);
  const detail = (await after.json()).data.find((x) => x.id === eid);
  assert.equal(detail.videoKind, "page");
  assert.equal(detail.videoStream, `${biliMockBase}/bili/part-${BILI_PAGES[1].cid}.mp4`);
});

test("批量导入按导入方式解析：逐行链接模式与剧集列表 HTML（模板独立传入）模式", async () => {
  const colMeta = {
    cat: ["emotion"],
    zones: ["启蒙"],
    minAge: 12,
    maxAge: 72,
  };
  // 本用例单独使用一个来源 IP，避免额外写请求占用共享限流额度影响后续用例
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.9" };

  // 逐行链接模式：每行「标题 + 页面链接」
  const lines = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      mode: "lines",
      raw: `${cctvMockBase}/macpage/1.html 第01集\n${cctvMockBase}/macpage/2.html 第02集`,
      newCollection: { title: "逐行模式测试", ...colMeta },
      resolveVideos: true,
    },
  });
  assert.equal(lines.status, 200);
  assert.equal(lines.json.data.created, 2);
  assert.equal(lines.json.data.failed, 0);
  const lineEps = await req(
    `/api/episodes?collectionId=${encodeURIComponent(lines.json.data.collection.id)}`
  );
  const l1 = lineEps.json.data.find((e) => e.no === 1);
  const l2 = lineEps.json.data.find((e) => e.no === 2);
  assert.ok(l1 && l2);
  assert.equal(l1.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
  assert.equal(l2.videoStream, `${cctvMockBase}/hls/ep2/main.m3u8`);

  // 剧集列表 HTML 模式：包装模板作为独立参数传入 + 相对链接按 baseUrl 补全
  const template = `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}`;
  const html = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      mode: "html",
      raw:
        '<ul class="anthology-list-play size">' +
        '<li class="box border"><a class="hide cor4" href="/macpage/1.html"><span>第01集</span></a></li>' +
        '<li class="box border"><a class="hide cor4" href="/macpage/2.html"><span>第02集</span></a></li>' +
        "</ul>",
      template,
      baseUrl: cctvMockBase,
      newCollection: { title: "HTML模板模式测试", ...colMeta },
      resolveVideos: true,
      skipDuplicates: false,
    },
  });
  assert.equal(html.status, 200);
  assert.equal(html.json.data.created, 2);
  assert.equal(html.json.data.failed, 0);
  const htmlEps = await req(
    `/api/episodes?collectionId=${encodeURIComponent(html.json.data.collection.id)}`
  );
  const h1 = htmlEps.json.data.find((e) => e.no === 1);
  const h2 = htmlEps.json.data.find((e) => e.no === 2);
  assert.ok(h1 && h2);
  assert.equal(h1.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
  assert.equal(h2.videoStream, `${cctvMockBase}/hls/ep2/main.m3u8`);
  assert.equal(
    h1.videoUrl,
    `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}/macpage/2.html`
  );

  // 合集页链接模式：内容里没有链接时直接报错
  const empty = await req("/api/import/bulk", {
    method: "POST",
    headers,
    body: {
      mode: "collection",
      raw: "这里没有链接",
      newCollection: { title: "合集模式空内容", ...colMeta },
      resolveVideos: true,
    },
  });
  assert.equal(empty.status, 400);
  assert.match(empty.json.error, /合集/);
});

test("合集页展开失败：服务器无法访问采集站时错误信息附带本地采集→逐行导入的替代流程", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.12" };
  const res = await req("/api/import/expand", {
    method: "POST",
    headers,
    body: { urls: ["http://127.0.0.1:1/vodplay/1-1-1.html"] },
  });
  assert.equal(res.status, 400);
  assert.match(res.json.error, /入口页抓取失败/);
  assert.match(res.json.error, /服务器无法访问该采集站/);
  assert.match(res.json.error, /逐行链接/);
});

test("逐集回源解析预览：/api/import/expand 传入列表条目逐集重建真实视频源包装链接", async () => {
  const headers = { ...adminHeaders(), "X-Forwarded-For": "127.0.0.9" };

  // 列表 HTML 解析出的播放页地址：逐集抓取页面得到各自 m3u8、下一集与标题
  const pages = await req("/api/import/expand", {
    method: "POST",
    headers,
    body: {
      items: [
        {
          url: `${cctvMockBase}/maccoll/1-1.html`,
          title: "第01集",
          fullTitle: "第01集",
          series: "",
          no: 1,
          coverUrl: "",
          platform: "",
        },
        {
          url: `${cctvMockBase}/maccoll/1-2.html`,
          title: "第02集",
          fullTitle: "第02集",
          series: "",
          no: 2,
          coverUrl: "",
          platform: "",
        },
      ],
    },
  });
  assert.equal(pages.status, 200);
  assert.equal(pages.json.data.expanded, true);
  assert.equal(pages.json.data.items.length, 2);
  const p1 = pages.json.data.items[0];
  const p2 = pages.json.data.items[1];
  assert.equal(p1.no, 1);
  assert.equal(p1.title, "第01集");
  assert.equal(p1.series, "测试合集");
  assert.equal(
    p1.url,
    `https://p.dqplayer.top:8899/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8` +
      `&next=${cctvMockBase}/maccoll/1-2.html` +
      `&tittle=${encodeURIComponent("动漫《测试合集》第01集在线观看")}`
  );
  assert.equal(p2.no, 2);
  assert.equal(
    p2.url,
    `https://p.dqplayer.top:8899/player/analysis.php?v=${cctvMockBase}/hls/ep2/main.m3u8` +
      `&next=${cctvMockBase}/maccoll/1-2.html` +
      `&tittle=${encodeURIComponent("动漫《测试合集》第02集在线观看")}`
  );

  // 列表按包装模板拼过 next（v 仍是模板固定源）：按模板重建为每集真实源
  const template = `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}`;
  const spliced = await req("/api/import/expand", {
    method: "POST",
    headers,
    body: {
      template,
      items: [
        {
          url: `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}/maccoll/1-1.html`,
          title: "第01集",
          fullTitle: "第01集",
          series: "测试合集",
          no: 1,
          coverUrl: "",
          platform: "",
          wrapTemplate: template,
          pageUrl: `${cctvMockBase}/maccoll/1-1.html`,
        },
      ],
    },
  });
  assert.equal(spliced.status, 200);
  assert.equal(spliced.json.data.expanded, true);
  assert.equal(
    spliced.json.data.items[0].url,
    `${cctvMockBase}/player/analysis.php?v=${cctvMockBase}/hls/ep/main.m3u8&next=${cctvMockBase}/maccoll/1-2.html`
  );
  assert.equal(spliced.json.data.items[0].series, "测试合集");

  // 都不是可回源播放页时保持原条目（不误改普通直链/平台链接）
  const unchanged = await req("/api/import/expand", {
    method: "POST",
    headers,
    body: {
      items: [
        {
          url: `${cctvMockBase}/hls/ep/main.m3u8`,
          title: "直链",
          fullTitle: "直链",
          series: "",
          no: 1,
          coverUrl: "",
          platform: "",
        },
      ],
    },
  });
  assert.equal(unchanged.status, 200);
  assert.equal(unchanged.json.data.expanded, false);
  assert.equal(unchanged.json.data.items[0].url, `${cctvMockBase}/hls/ep/main.m3u8`);
  const unauth = await req("/api/import/expand", {
    method: "POST",
    headers: { "X-Forwarded-For": "127.0.0.9" },
    body: { items: [{ url: `${cctvMockBase}/maccoll/1-1.html` }] },
  });
  assert.equal(unauth.status, 401);
});

test("后台批量删除：分集与合集级联删除，未授权拒绝", async () => {
  const unauth = await req("/api/admin/batch-delete", {
    method: "POST",
    body: { type: "episodes", ids: ["x"] },
  });
  assert.equal(unauth.status, 401);

  const bad = await req("/api/admin/batch-delete", {
    method: "POST",
    headers: adminHeaders(),
    body: { type: "unknown", ids: ["x"] },
  });
  assert.equal(bad.status, 400);

  const mkCol = (title) =>
    req("/api/collections", {
      method: "POST",
      headers: adminHeaders(),
      body: { title, cat: ["emotion"], zones: ["启蒙"], minAge: 12, maxAge: 72 },
    });
  const c1 = (await mkCol("批量删A")).json.data;
  const c2 = (await mkCol("批量删B")).json.data;
  const mkEp = (title, collectionId) =>
    req("/api/episodes", {
      method: "POST",
      headers: adminHeaders(),
      body: { title, collectionId, no: 1, pace: "正常", orientation: "landscape", playable: true },
    });
  const e1 = (await mkEp("E1", c1.id)).json.data;
  const e2 = (await mkEp("E2", c1.id)).json.data;
  const e3 = (await mkEp("E3", c2.id)).json.data;

  // 批量删除分集（重复 id 只计一次）
  const delEps = await req("/api/admin/batch-delete", {
    method: "POST",
    headers: adminHeaders(),
    body: { type: "episodes", ids: [e1.id, e2.id, e1.id] },
  });
  assert.equal(delEps.status, 200);
  assert.equal(delEps.json.data.deleted, 2);
  assert.equal((await req(`/api/episodes?id=${e1.id}`)).status, 404);
  assert.equal((await req(`/api/episodes?id=${e3.id}`)).status, 200);

  // 批量删除合集（级联清理其下分集）
  const delCols = await req("/api/admin/batch-delete", {
    method: "POST",
    headers: adminHeaders(),
    body: { type: "collections", ids: [c1.id, c2.id] },
  });
  assert.equal(delCols.status, 200);
  assert.equal(delCols.json.data.deleted, 2);
  assert.equal((await req(`/api/collections?id=${c1.id}`)).status, 404);
  assert.equal((await req(`/api/episodes?id=${e3.id}`)).status, 404);
});

test("后台重置今日时长与封面图片链接校验", async () => {
  if (!adminToken) {
    const login = await req("/api/auth/login", { method: "POST", body: { key: ADMIN_KEY } });
    assert.equal(login.status, 200);
    adminToken = login.json.data.token;
  }
  const used = await req("/api/usage", { method: "POST", body: { sec: 90 } });
  assert.equal(used.status, 200);
  assert.ok(used.json.data.usedSec >= 90);

  // 未授权不得重置
  const denied = await req("/api/settings", {
    method: "PATCH",
    body: { resetDailyUsage: true },
  });
  assert.equal(denied.status, 401);

  // 授权重置：今日用量归零，时长上限设置保持不变
  const before = (await req("/api/settings")).json.data;
  const reset = await req("/api/settings", {
    method: "PATCH",
    headers: adminHeaders(),
    body: { resetDailyUsage: true },
  });
  assert.equal(reset.status, 200);
  assert.equal(reset.json.data.dailyUsedSec, 0);
  assert.equal(reset.json.data.customDailySec, before.customDailySec);
  assert.equal((await req("/api/bootstrap")).json.data.settings.dailyUsedSec, 0);

  // 合集与分集封面支持图片链接，拒绝非 http(s)/站内路径
  const col = (
    await req("/api/collections", {
      method: "POST",
      headers: adminHeaders(),
      body: { title: "封面链接合集", cover: "https://example.com/collection.png" },
    })
  ).json.data;
  assert.equal(col.cover, "https://example.com/collection.png");
  const badCol = await req(`/api/collections/${col.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { cover: "javascript:alert(1)" },
  });
  assert.notEqual(badCol.status, 200);
  const ep = (
    await req("/api/episodes", {
      method: "POST",
      headers: adminHeaders(),
      body: {
        title: "封面链接分集",
        collectionId: col.id,
        no: 1,
        cover: "https://example.com/episode.jpg",
      },
    })
  ).json.data;
  assert.equal(ep.cover, "https://example.com/episode.jpg");
  const cleared = await req(`/api/episodes/${ep.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { cover: "" },
  });
  assert.equal(cleared.status, 200);
  assert.ok(!cleared.json.data.cover);
});

test("适用月龄由分区自动派生，新增 5 岁+ 成长分区", async () => {
  // 手填月龄被忽略，完全按所选分区派生
  const growth = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "成长分区合集", zones: ["成长"], minAge: 12, maxAge: 99 },
  });
  assert.equal(growth.status, 201);
  assert.deepEqual(growth.json.data.zones, ["成长"]);
  assert.equal(growth.json.data.minAge, 60);
  assert.equal(growth.json.data.maxAge, 0);

  const patched = await req(`/api/collections/${growth.json.data.id}`, {
    method: "PATCH",
    headers: adminHeaders(),
    body: { zones: ["探索", "进阶"], minAge: 0, maxAge: 200 },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.json.data.minAge, 36);
  assert.equal(patched.json.data.maxAge, 59);

  const bad = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "未知分区", zones: ["大童"] },
  });
  assert.equal(bad.status, 400);

  // 5 岁宝宝进入成长档，默认单次 25 分钟 / 每日 60 分钟
  const setBirth = await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { birthday: "2021-06-01", resetLimits: true },
  });
  assert.equal(setBirth.status, 200);
  const boot = (await req("/api/bootstrap")).json.data;
  assert.equal(boot.settings.zone, "成长");
  assert.equal(boot.settings.onceLimitSec, 25 * 60);
  assert.equal(boot.settings.dailyLimitSec, 60 * 60);
});

test("安全加固：伪造 XFF 回环头无法绕过脚本 UA / 写限流，云元数据地址被拒绝", async () => {
  const http = await import("node:http");
  const targetPort = new URL(base).port;
  const rawGet = (headers) =>
    new Promise((resolve, reject) => {
      const rq = http.request(
        {
          hostname: "127.0.0.1",
          port: targetPort,
          path: "/api/bootstrap",
          method: "GET",
          headers,
        },
        (rs) => {
          let body = "";
          rs.on("data", (c) => (body += c));
          rs.on("end", () => resolve({ status: rs.statusCode, body }));
        }
      );
      rq.on("error", reject);
      rq.end();
    });

  // 外部来源同时伪造 X-Forwarded-For: 127.0.0.1 与 curl UA，仍应被脚本拦截
  const spoofed = await rawGet({
    Host: `family.example.com:${targetPort}`,
    "X-Forwarded-For": "127.0.0.1",
    "User-Agent": "curl/8.7.1",
  });
  assert.equal(spoofed.status, 403);

  // 云元数据 / 链路本地 SSRF 防护
  const ssrf = await req("/api/video/resolve", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: "http://169.254.169.254/latest/meta-data/" },
  });
  assert.equal(ssrf.status, 400);
  assert.ok(ssrf.json.error && !ssrf.json.error.includes("169.254"));
});

test("安全加固：家长门禁轮换 XFF 仍被全局桶锁定", async () => {
  const post = (body, headers = {}) =>
    req("/api/parent-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body,
    });
  assert.equal((await post({ action: "setup", pin: "654321" })).status, 200);
  // 跨来源累计 20 次失败后触发全局锁定，伪造 XFF 轮换无法绕过
  for (let i = 0; i < 20; i++) {
    const r = await post({ action: "verify", pin: "000000" }, { "X-Forwarded-For": `198.51.100.${i + 1}` });
    assert.equal(r.status, 401, `第 ${i + 1} 次跨来源错误应 401`);
  }
  const locked = await post({ action: "verify", pin: "654321" }, { "X-Forwarded-For": "203.0.113.99" });
  assert.equal(locked.status, 429);
  assert.equal((await post({ action: "disable" }, adminHeaders())).status, 200);
});

test("安全加固：外部来源伪造回环 XFF 不抬高写限流配额", async () => {
  const http = await import("node:http");
  const targetPort = new URL(base).port;
  const forgedPost = () =>
    new Promise((resolve, reject) => {
      const rq = http.request(
        {
          hostname: "127.0.0.1",
          port: targetPort,
          path: "/api/usage",
          method: "POST",
          headers: {
            Host: `family.example.com:${targetPort}`,
            "X-Forwarded-For": "127.0.0.1",
            "User-Agent": "babyvideo-api-test",
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength('{"sec":0}'),
          },
        },
        (rs) => {
          rs.resume();
          rs.on("end", () => resolve(rs.statusCode));
        }
      );
      rq.on("error", reject);
      rq.end('{"sec":0}');
    });
  let lastStatus = 0;
  for (let i = 0; i < 121; i++) lastStatus = await forgedPost();
  assert.equal(lastStatus, 429);
});

// ---------------- 统一播放清单 / 云端收藏与观看记录 / 外链管控 ----------------

test("统一播放清单：HLS 多码率输出三端共用清晰度假与签名代理档位", async () => {
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "清单合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "多码率测试集",
      duration: 120,
      playable: true,
      source: "外链 · 测试",
      videoUrl: "https://tv.cctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml",
      videoKind: "hls",
      videoPlatform: "cctv",
      videoStream: `${cctvMockBase}/hls/hd/main.m3u8`,
    },
  });
  assert.equal(ep.status, 201);
  const m = await req(`/api/video/manifest/${ep.json.data.id}`);
  assert.equal(m.status, 200);
  assert.equal(m.json.data.videoId, ep.json.data.id);
  assert.equal(m.json.data.defaultQuality, "auto");
  assert.equal(m.json.data.supportsSpeed, true);
  assert.equal(m.json.data.sources[0].type, "hls");
  const q = m.json.data.sources[0].qualities;
  assert.equal(q[0].id, "auto");
  assert.equal(q[0].url, `/api/video/${ep.json.data.id}`);
  assert.ok(q.some((x) => x.id === "720p" && x.height === 720 && x.bandwidth === 2048000));
  assert.ok(q.some((x) => x.id === "270p" && x.height === 270));
  const hd = q.find((x) => x.id === "720p");
  assert.match(hd.url, /^\/api\/video\/stream\?u=/);
  const hdRes = await fetch(base + hd.url);
  assert.equal(hdRes.status, 200);
  const hdText = await hdRes.text();
  assert.match(hdText, /\/api\/video\/stream\?u=/);
  const segLine = hdText.split(/\r?\n/).find((l) => l.includes("/api/video/stream?"));
  assert.ok(segLine);
  const segRes = await fetch(base + segLine);
  assert.equal(segRes.status, 200);
  assert.equal(await segRes.text(), "CCTV-MOCK-HD-TS-DATA");
  const missing = await req("/api/video/manifest/ep-not-exist");
  assert.equal(missing.status, 404);
});

test("云端收藏与观看进度：三端共享并回显在 bootstrap 中", async () => {
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "云同步合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const cid = col.json.data.id;
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: { collectionId: cid, title: "云同步第1集", file: "/api/media/cloud.mp4", playable: true },
  });
  assert.equal(ep.status, 201);
  const eid = ep.json.data.id;

  const fav = await req("/api/me/favorites", {
    method: "POST",
    body: { collectionId: cid, favorited: true },
  });
  assert.equal(fav.status, 200);
  assert.ok(fav.json.data.favorites.includes(cid));
  const boot = await req("/api/bootstrap");
  assert.ok(boot.json.data.favorites.includes(cid));

  const p1 = await req("/api/me/progress", {
    method: "POST",
    body: {
      entries: [
        { episodeId: eid, posSec: 42, durationSec: 300, updatedAt: 1700000001000 },
        { episodeId: eid, posSec: 12, durationSec: 300, updatedAt: 1700000000000 },
      ],
    },
  });
  assert.equal(p1.status, 200);
  assert.equal(p1.json.data.progress[eid].posSec, 42);
  const boot2 = await req("/api/bootstrap");
  assert.equal(boot2.json.data.progress[eid].posSec, 42);

  const unfav = await req("/api/me/favorites", {
    method: "POST",
    body: { collectionId: cid, favorited: false },
  });
  assert.ok(!unfav.json.data.favorites.includes(cid));
});

test("最近播放上限：仅保留最新 8 条，写入新进度移除最旧，重看旧集置顶", async () => {
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "最近播放上限合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶", "成长"] },
  });
  assert.equal(col.status, 201);
  const cid = col.json.data.id;
  const ids = [];
  for (let i = 1; i <= 10; i++) {
    const ep = await req("/api/episodes", {
      method: "POST",
      headers: adminHeaders(),
      body: { collectionId: cid, title: `上限测试第${i}集`, file: `/api/media/limit-${i}.mp4`, playable: true },
    });
    assert.equal(ep.status, 201);
    ids.push(ep.json.data.id);
  }
  const baseTs = 1700000010000;
  const entries = ids.map((episodeId, i) => ({
    episodeId,
    posSec: 10 + i,
    durationSec: 100,
    updatedAt: baseTs + i,
  }));
  const p1 = await req("/api/me/progress", { method: "POST", body: { entries } });
  assert.equal(p1.status, 200);
  assert.equal(Object.keys(p1.json.data.progress).length, 8);
  assert.deepEqual(Object.keys(p1.json.data.progress).sort(), ids.slice(2).sort());
  assert.equal(p1.json.data.recent.length, 8);
  assert.equal(p1.json.data.recent[0].episodeId, ids[9]);

  const lib1 = await req("/api/me/library");
  assert.equal(lib1.json.data.recent.length, 8);
  assert.equal(lib1.json.data.recent[0].episodeId, ids[9]);
  assert.equal(Object.keys(lib1.json.data.progress).length, 8);
  const boot = await req("/api/bootstrap");
  assert.equal(boot.json.data.recent.length, 8);
  assert.equal(boot.json.data.progress[ids[0]], undefined);

  // 重看被淘汰的最旧一集：置顶并挤出当前最旧（ids[2]）
  const revisit = await req("/api/me/progress", {
    method: "POST",
    body: { entries: [{ episodeId: ids[0], posSec: 33, durationSec: 100, updatedAt: baseTs + 100 }] },
  });
  assert.equal(revisit.status, 200);
  assert.equal(Object.keys(revisit.json.data.progress).length, 8);
  assert.equal(revisit.json.data.recent[0].episodeId, ids[0]);
  assert.equal(revisit.json.data.progress[ids[2]], undefined);
  assert.ok(revisit.json.data.progress[ids[0]]);
});

test("家长限制外部链接：拦截第三方内嵌，B 站原生代理分集豁免", async () => {
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "外链管控合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶", "成长"] },
  });
  assert.equal(col.status, 201);
  const third = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "第三方内嵌",
      playable: true,
      videoKind: "embed",
      videoEmbed: "https://example.com/embed/123",
    },
  });
  assert.equal(third.status, 201);
  const bili = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "B站原生代理",
      playable: true,
      videoKind: "embed",
      videoPlatform: "bilibili",
      videoUrl: "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=1",
      videoEmbed: "https://player.bilibili.com/player.html?bvid=BV1gJkHYZEbp&p=1",
      videoStream: `${biliMockBase}/bili/part-27394508236.mp4`,
    },
  });
  assert.equal(bili.status, 201);

  const on = await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { blockExternalLinks: true },
  });
  assert.equal(on.status, 200);
  assert.equal(on.json.data.blockExternalLinks, true);
  assert.equal((await req("/api/bootstrap")).json.data.settings.blockExternalLinks, true);

  const g1 = await req("/api/gate/evaluate", {
    method: "POST",
    body: { episodeId: third.json.data.id, sessionUsedSec: 0, dayKey: "2020-01-01" },
  });
  assert.equal(g1.json.data.result, "NotVisible");
  assert.equal(g1.json.data.context.blockExternalLinks, true);
  const g2 = await req("/api/gate/evaluate", {
    method: "POST",
    body: { episodeId: bili.json.data.id, sessionUsedSec: 0, dayKey: "2020-01-01" },
  });
  assert.equal(g2.json.data.result, "Allow");

  await req("/api/settings", {
    method: "POST",
    headers: adminHeaders(),
    body: { blockExternalLinks: false },
  });
});

test("央视单集链接自动检索所属专辑全部高清分集，并按合集页模式导入", async () => {
  const entryUrl =
    "https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml?srcfrom=baidualading&event2=bdtg_pc_hkafjzpq";
  const expanded = await req("/api/import/expand", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: entryUrl },
  });
  assert.equal(expanded.status, 200, expanded.json.error);
  assert.equal(expanded.json.data.expanded, true);
  assert.equal(expanded.json.data.collectionTitle, "布鲁伊1");
  assert.equal(expanded.json.data.items.length, 3);
  assert.equal(expanded.json.data.items[0].title, "神奇的木琴");
  assert.equal(expanded.json.data.items[0].no, 1);
  assert.equal(expanded.json.data.items[0].series, "布鲁伊1");
  assert.equal(
    expanded.json.data.items[0].url,
    "https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml"
  );
  assert.equal(
    expanded.json.data.items[0].coverUrl,
    "https://p4.img.cctvpic.com/fmspic/2026/03/27/d1c381eff616491ba690eff2f6548ac6-1.jpg"
  );
  assert.equal(expanded.json.data.items[2].no, 51);
  assert.equal(expanded.json.data.items[2].title, "爸爸陪我们");

  const imported = await req("/api/import/bulk", {
    method: "POST",
    headers: adminHeaders(),
    body: { mode: "collection", raw: entryUrl, title: "布鲁伊1 高清合集" },
  });
  assert.equal(imported.status, 200, imported.json.error);
  assert.equal(imported.json.data.created, 3);
  const colId = imported.json.data.collection?.id;
  assert.ok(colId);
  const eps = await req(`/api/episodes?collectionId=${encodeURIComponent(colId)}`);
  assert.equal(eps.json.data.length, 3);
  assert.equal(eps.json.data[0].title, "神奇的木琴");
  assert.equal(eps.json.data[0].videoPlatform, "cctv");
  assert.equal(eps.json.data[0].videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
});

test("央视教育频道（edu.cctv.com）单集页识别静态分集列表并展开全部高清分集", async () => {
  const entryUrl = "https://edu.cctv.com/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml";
  const expanded = await req("/api/import/expand", {
    method: "POST",
    headers: adminHeaders(),
    body: { url: entryUrl },
  });
  assert.equal(expanded.status, 200, expanded.json.error);
  assert.equal(expanded.json.data.expanded, true, expanded.json.data.reason);
  assert.equal(expanded.json.data.collectionTitle, "依娜和恰恰");
  assert.equal(expanded.json.data.items.length, 3);
  assert.deepEqual(
    expanded.json.data.items.map((i) => [i.no, i.title, i.series, i.url]),
    [
      [1, "拥抱新的一天", "依娜和恰恰", "https://edu.cctv.com/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml"],
      [2, "爸爸辛苦了", "依娜和恰恰", "https://edu.cctv.com/2024/10/23/VIDE0JUzs0gcSAuchjFsvD8r241023.shtml"],
      [3, "这是什么心情", "依娜和恰恰", "https://edu.cctv.com/2024/10/23/VIDEb5dad8ea06c14ba695604eec9c609bfe.shtml"],
    ]
  );
  // 只取 fpy_ind 分集列表内的条目：列表外的排行榜推荐链接不应混入
  assert.equal(
    expanded.json.data.items.some((i) => /VIDA1366015687043898/.test(i.url)),
    false
  );
  assert.equal(
    expanded.json.data.items[0].coverUrl,
    "https://p2.img.cctvpic.com/fmspic/2024/10/23/aaa-1.jpg"
  );
  assert.equal(
    expanded.json.data.items[1].coverUrl,
    "https://p4.img.cctvpic.com/fmspic/2024/10/23/bbb-1.jpg"
  );
});

test("央视历史花屏坏线路自动回源纠正为腾讯云稳定线路并回写", async () => {
  const GUID = "a7fe00a8a54f492a8f0598c020fa7f7f";
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "央视花屏修复合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const broken =
    `https://dhlsbd.v.cntv.cn/asp/enc/hls/main/0303000a/3/default/${GUID}/main.m3u8` +
    `?maxbr=2048&contentid=18120319242338`;
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "花屏坏流分集",
      duration: 262,
      playable: true,
      videoUrl: `https://tv.cctv.cn/2026/01/10/VIDExWQrtbh20lidtjtB5y2p260110.shtml?guid=${GUID}`,
      videoKind: "hls",
      videoPlatform: "cctv",
      videoStream: broken,
    },
  });
  assert.equal(ep.status, 201);

  const play = await fetch(`${base}/api/video/${ep.json.data.id}`);
  assert.equal(play.status, 200, await play.clone().text());
  const text = await play.text();
  assert.match(text, /RESOLUTION=480x270/);
  assert.doesNotMatch(text, /RESOLUTION=1280x720/);

  const detail = await req(`/api/episodes/${ep.json.data.id}`);
  assert.equal(detail.json.data.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
});

test("央视 cdn20.com 域名的 enc2 坏流同样自动自愈（第一集 403/花屏修复）", async () => {
  const GUID = "a7fe00a8a54f492a8f0598c020fa7f7f";
  const col = await req("/api/collections", {
    method: "POST",
    headers: adminHeaders(),
    body: { title: "央视 cdn20 坏流修复合集", minAge: 0, maxAge: 144, zones: ["启蒙", "探索", "进阶"] },
  });
  assert.equal(col.status, 201);
  const broken =
    `https://dhls2.cntv.cdn20.com/asp/enc2/hls/main/0303000a/3/default/${GUID}/main.m3u8` +
    `?maxbr=2048&contentid=161251027175538`;
  const ep = await req("/api/episodes", {
    method: "POST",
    headers: adminHeaders(),
    body: {
      collectionId: col.json.data.id,
      title: "第一集 cdn20 enc2 坏流分集",
      duration: 380,
      playable: true,
      videoUrl: `https://tv.cctv.cn/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml?guid=${GUID}`,
      videoKind: "hls",
      videoPlatform: "cctv",
      videoStream: broken,
    },
  });
  assert.equal(ep.status, 201);

  const play = await fetch(`${base}/api/video/${ep.json.data.id}`);
  assert.equal(play.status, 200, await play.clone().text());
  const text = await play.text();
  assert.match(text, /RESOLUTION=480x270/);
  assert.doesNotMatch(text, /RESOLUTION=1280x720/);

  const detail = await req(`/api/episodes/${ep.json.data.id}`);
  assert.equal(detail.json.data.videoStream, `${cctvMockBase}/hls/ep/main.m3u8`);
});
