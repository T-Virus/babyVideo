import test from "node:test";
import assert from "node:assert/strict";
import {
  assignBulkImportNumbers,
  buildWrapperLink,
  expandablePageFromItems,
  extractCollectionEpisodes,
  extractUrlLines,
  formatExpandFailure,
  isBilibiliVideoUrl,
  isExpandablePageUrl,
  isWrapperLinkUrl,
  normalizeBulkUrl,
  parseBulkImportText,
} from "../lib/bulk-import.ts";

test("批量导入缺省集数按列表顺序自增", () => {
  const rows = assignBulkImportNumbers([
    { url: "a", no: null },
    { url: "b", no: null },
    { url: "c", no: null },
  ]);
  assert.deepEqual(rows.map((r) => r.no), [1, 2, 3]);
});

test("批量导入已有明确集数时保留原值，后续缺省值接续其后", () => {
  const rows = assignBulkImportNumbers([
    { url: "a", no: 41 },
    { url: "b", no: null },
    { url: "c", no: 43 },
    { url: "d", no: null },
  ]);
  assert.deepEqual(rows.map((r) => r.no), [41, 42, 43, 44]);
});

test("导入已有合集时缺省集数从已有最大集数之后接续", () => {
  const rows = assignBulkImportNumbers(
    [
      { url: "a", no: null },
      { url: "b", no: null },
      { url: "c", no: 55 },
      { url: "d", no: null },
    ],
    51
  );
  assert.deepEqual(rows.map((r) => r.no), [52, 53, 55, 56]);
});

test("同批次不会分配重复集数", () => {
  const rows = assignBulkImportNumbers([
    { url: "a", no: 2 },
    { url: "b", no: null },
    { url: "c", no: null },
    { url: "d", no: 2 },
  ]);
  assert.deepEqual(rows.map((r) => r.no), [2, 3, 4, 2]);
  assert.equal(new Set(rows.slice(0, 3).map((r) => r.no)).size, 3);
});

test("播放器包装链接（analysis.php?v=<m3u8>&tittle=...）逐行批量导入时识别剧名与集数", () => {
  const wrapper = (ep, vid) =>
    `https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/${vid}_d5e228fa/index.m3u8` +
    `&next=https://www.iysdq2.com/vodplay/63381-1-${ep + 1}.html` +
    `&tittle=${encodeURIComponent(`动漫《微观小世界》第0${ep}集在线观看`)}`;
  const text = [wrapper(1, "61162"), wrapper(2, "61164")].join("\n");
  const items = parseBulkImportText(text);
  assert.equal(items.length, 2);
  assert.equal(items[0].url, wrapper(1, "61162"));
  assert.equal(items[0].series, "微观小世界");
  assert.equal(items[0].no, 1);
  assert.equal(items[0].title, "第01集");
  assert.equal(items[0].fullTitle, "《微观小世界》第01集");
  assert.equal(items[1].no, 2);
  assert.equal(items[1].title, "第02集");

  // 带显式集数文字的行仍然以行内文字为准
  const labeled = parseBulkImportText(`第05集 ${wrapper(5, "61170")}`);
  assert.equal(labeled[0].no, 5);
  assert.equal(labeled[0].series, "微观小世界");
});

test("相对链接按站点地址补全：/vodplay/63381-1-2.html", () => {
  const html =
    '<ul class="anthology-list-play size">' +
    '<li><a class="hide cor4" href="/vodplay/63381-1-2.html"><span>第02集</span></a></li>' +
    '<li><a class="hide cor4" href="/vodplay/63381-1-1.html"><span>第01集</span></a></li>' +
    "</ul>";
  // 未填站点地址时无法补全，不产生条目
  assert.equal(parseBulkImportText(html).length, 0);
  const items = parseBulkImportText(html, "https://www.iysdq2.com/");
  assert.equal(items.length, 2);
  // 剧集列表按集数升序排列
  assert.equal(items[0].url, "https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.equal(items[0].no, 1);
  assert.equal(items[1].url, "https://www.iysdq2.com/vodplay/63381-1-2.html");
  assert.equal(items[1].no, 2);
  assert.equal(normalizeBulkUrl("https://www.iysdq2.com/vodplay/1.html"), "https://www.iysdq2.com/vodplay/1.html");
});

test("包装链接模板 + 相对链接 HTML 列表：逐条拼进 next 参数，无需填写站点地址", () => {
  const template =
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8" +
    "&next=https://www.iysdq2.com";
  const raw = [
    `拆解有问题 ${template} 这部分需要，拼接`,
    '<ul class="anthology-list-play size">',
    '<li class="box border"><a class="hide cor4" href="/vodplay/63381-1-2.html"><span>第02集</span></a></li>',
    '<li class="box border on ecnav-dt"><a class="hide cor4" href="/vodplay/63381-1-1.html"><span>第01集</span></a></li>',
    "</ul>",
  ].join("\n");
  const items = parseBulkImportText(raw);
  assert.equal(items.length, 2);
  // 按集数升序：第01集在前
  assert.equal(items[0].no, 1);
  assert.equal(items[1].no, 2);
  assert.equal(
    items[0].url,
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-1.html"
  );
  assert.equal(items[0].pageUrl, "https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.equal(items[0].wrapTemplate, template);
  assert.equal(
    items[1].url,
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-2.html"
  );
});

test("包装模板拼接带二次转义与长文本包裹时同样生效（不依赖站点地址输入）", () => {
  const raw =
    '@long-text:"https:\\u002f\\u002fp.dqplayer.top:8899\\u002fplayer\\u002fanalysis.php?v=https:\\u002f\\u002fcdn4.ryplay4.com\\u002f20240914\\u002f61162_d5e228fa\\u002findex.m3u8&next=https:\\u002f\\u002fwww.iysdq2.com"' +
    '<long_text_quote><ul><li><a href="/vodplay/63381-1-78.html"><span>第78集</span></a></li></ul></long_text_quote>';
  const items = parseBulkImportText(raw);
  assert.equal(items.length, 1);
  assert.equal(items[0].no, 78);
  assert.equal(
    items[0].url,
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-78.html"
  );
  assert.equal(items[0].pageUrl, "https://www.iysdq2.com/vodplay/63381-1-78.html");
});

test("多条包装链接共用同一个 v 值（只有 next 不同）时标记为按各条页面回源解析", () => {
  const shared = "https://cdn4.ryplay4.com/20240914/61173_6ad121e7/index.m3u8";
  const link = (n) =>
    `https://p.dqplayer.top:8899/player/analysis.php?v=${shared}&next=https://www.iysdq2.com/vodplay/63381-1-${n}.html`;
  const html =
    '<ul class="anthology-list-play size">' +
    `<li class="box border"><a class="hide cor4" href="${link(2)}"><span>第02集</span></a></li>` +
    `<li class="box border"><a class="hide cor4" href="${link(1)}"><span>第01集</span></a></li>` +
    "</ul>";
  const items = parseBulkImportText(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].no, 1);
  assert.equal(items[0].wrapTemplate, link(1));
  assert.equal(items[0].pageUrl, "https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.equal(items[1].no, 2);
  assert.equal(items[1].wrapTemplate, link(2));
  assert.equal(items[1].pageUrl, "https://www.iysdq2.com/vodplay/63381-1-2.html");

  // v 各不相同（正常逐集链接）不触发页面回源
  const distinct = parseBulkImportText(
    [
      `https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_a/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-2.html 第1集`,
      `https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61163_b/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-3.html 第2集`,
    ].join("\n")
  );
  assert.equal(distinct.length, 2);
  assert.equal(distinct[0].pageUrl, undefined);
  assert.equal(distinct[1].pageUrl, undefined);

  // 单条链接（无对比对象）保持原样，直接使用 v
  const single = parseBulkImportText(link(1));
  assert.equal(single.length, 1);
  assert.equal(single[0].pageUrl, undefined);
});

test("采集站合集页 HTML 提取全部分集链接并按集数升序去重", () => {
  const html =
    '<ul class="anthology-list-play size">' +
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-1-2.html"><span>第02集</span></a></li>' +
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-1-1.html"><span>第01集</span></a></li>' +
    "</ul>" +
    // 另一条播放线路（sid=2）的剧集列表不应混入
    '<ul class="anthology-list-play size">' +
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-2-1.html"><span>第01集</span></a></li>' +
    "</ul>" +
    '<a href="/vodplay/999-1-1.html">其他合集</a>';
  const eps = extractCollectionEpisodes(
    html,
    "https://www.iysdq2.com/vodplay/179837-1-1.html"
  );
  assert.equal(eps.length, 2);
  assert.equal(eps[0].url, "https://www.iysdq2.com/vodplay/179837-1-1.html");
  assert.equal(eps[0].no, 1);
  assert.equal(eps[0].title, "第01集");
  assert.equal(eps[1].url, "https://www.iysdq2.com/vodplay/179837-1-2.html");
  assert.equal(eps[1].no, 2);

  // 没有列表容器时，回退提取与入口页同前缀的播放页链接
  const fallback = extractCollectionEpisodes(
    '<a href="/vodplay/179837-1-3.html">第03集</a><a href="/other/x.html">无关链接</a>',
    "https://www.iysdq2.com/vodplay/179837-1-1.html"
  );
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].url, "https://www.iysdq2.com/vodplay/179837-1-3.html");
});

test("单集包装链接生成与可自动展开的单条页面判断", () => {
  const link = buildWrapperLink({
    media: "https://vip.dytt-network.com/20261112/42850_52169182/index.m3u8",
    next: "https://www.iysdq2.com/vodplay/179837-1-2.html",
    title: "动漫《数字积木第五季》第01集在线观看",
  });
  assert.equal(
    link,
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://vip.dytt-network.com/20261112/42850_52169182/index.m3u8" +
      "&next=https://www.iysdq2.com/vodplay/179837-1-2.html&tittle=" +
      encodeURIComponent("动漫《数字积木第五季》第01集在线观看")
  );
  assert.equal(isWrapperLinkUrl(link), true);
  assert.equal(isExpandablePageUrl("https://www.iysdq2.com/vodplay/179837-1-1.html"), true);
  assert.equal(isExpandablePageUrl(link), false);
  assert.equal(isExpandablePageUrl("https://tv.cctv.com/2026/03/30/VIDE1.shtml"), false);
  assert.equal(
    isExpandablePageUrl("https://tv.cctv.com/2026/03/27/VIDEHGpvqAVbzO23fh3NtJtm260327.shtml?srcfrom=baidualading"),
    true
  );
  assert.equal(
    isExpandablePageUrl("https://tv.cctv.com/2026/04/01/VIDAA5IVyglVxoCAgLZ7ASVB260401.shtml"),
    true
  );
  assert.equal(
    isExpandablePageUrl("https://edu.cctv.com/2024/10/23/VIDEfybrjX8eKHTHtNdxxptZ241023.shtml"),
    true
  );
  assert.equal(isExpandablePageUrl("https://cdn.example.com/a/index.m3u8"), false);
});

test("模板与列表来源站不同源时不拼接，仅按站点地址解析页面链接", () => {
  const raw =
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8&next=https://www.iysdq2.com\n" +
    '<a href="https://tv.cctv.com/2026/03/30/VIDE1.shtml" title="《布鲁伊1》 第1集 测试">x</a>';
  const items = parseBulkImportText(raw);
  assert.equal(items.length, 1);
  assert.equal(items[0].url, "https://tv.cctv.com/2026/03/30/VIDE1.shtml");
});

test("导入方式：剧集列表 HTML 模式支持把包装模板作为独立参数传入", () => {
  const template =
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8" +
    "&next=https://www.iysdq2.com";
  const html =
    '<ul class="anthology-list-play size">' +
    '<li class="box border"><a class="hide cor4" href="/vodplay/63381-1-2.html"><span>第02集</span></a></li>' +
    '<li class="box border on ecnav-dt"><a class="hide cor4" href="/vodplay/63381-1-1.html"><span>第01集</span></a></li>' +
    "</ul>";
  const items = parseBulkImportText(html, "", { template });
  assert.equal(items.length, 2);
  assert.equal(items[0].no, 1);
  assert.equal(
    items[0].url,
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-1.html"
  );
  assert.equal(items[0].wrapTemplate, template);
  assert.equal(items[0].pageUrl, "https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.equal(items[1].no, 2);

  // 模板不是合法包装链接时不生效，回退为按站点地址补全相对链接
  const fallback = parseBulkImportText(html, "https://www.iysdq2.com", {
    template: "https://example.com/tpl",
  });
  assert.equal(fallback.length, 2);
  assert.equal(fallback[0].url, "https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.equal(fallback[0].wrapTemplate, undefined);
});

test("导入方式：逐行链接模式按行提取（支持相对链接与标题）", () => {
  const lines = parseBulkImportText(
    [
      "/vodplay/179837-1-2.html 第02集",
      "https://www.iysdq2.com/vodplay/179837-1-1.html 第01集",
      `<a href="https://www.iysdq2.com/vodplay/179837-1-3.html">第03集</a>`,
    ].join("\n"),
    "https://www.iysdq2.com",
    { linesOnly: true }
  );
  assert.equal(lines.length, 3);
  assert.equal(lines[0].url, "https://www.iysdq2.com/vodplay/179837-1-2.html");
  assert.equal(lines[0].no, 2);
  assert.equal(lines[1].url, "https://www.iysdq2.com/vodplay/179837-1-1.html");
  assert.equal(lines[1].no, 1);
  assert.equal(lines[2].url, "https://www.iysdq2.com/vodplay/179837-1-3.html");
  assert.equal(lines[2].no, 3);
});

test("合集页链接模式：从多行文本中提取链接并去重", () => {
  const urls = extractUrlLines(
    [
      "合集1 https://www.iysdq2.com/vodplay/179837-1-1.html",
      "重复 https://www.iysdq2.com/vodplay/179837-1-1.html",
      "https://www.iysdq2.com/vodplay/63381-1-1.html",
      "没有链接的行",
    ].join("\n")
  );
  assert.deepEqual(urls, [
    "https://www.iysdq2.com/vodplay/179837-1-1.html",
    "https://www.iysdq2.com/vodplay/63381-1-1.html",
  ]);
});

test("剧集列表 HTML：整页源码只取当前线路分集、忽略导航链接并自动推断站点地址/剧名", () => {
  const template =
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://vip.dytt-network.com/20261112/42850_52169182/index.m3u8" +
    "&next=https://www.iysdq2.com";
  const page = [
    "<!doctype html><html><head>",
    "<title>动漫《数字积木第五季》第01集在线观看-影视大全</title>",
    "</head><body>",
    '<a href="/user/login.html">登录账号</a>',
    '<a href="/voddetail/179837.html">数字积木第五季</a>',
    '<span class="share-url">https://www.iysdq2.com/voddetail/179837.html</span>',
    // 第一条线路（CJK24）：2 集，列表倒序
    '<ul class="anthology-list-play size">',
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-1-2.html"><span>第02集</span></a></li>',
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-1-1.html"><span>第01集</span></a></li>',
    "</ul>",
    // 第二条线路（E线24）：不应混入
    '<ul class="anthology-list-play size">',
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-2-2.html"><span>第02集</span></a></li>',
    '<li class="box border"><a class="hide cor4" href="/vodplay/179837-2-1.html"><span>第01集</span></a></li>',
    "</ul>",
    "</body></html>",
  ].join("");

  // 不填站点地址也不填模板：从整页源码推断站点地址，只得到当前线路 2 集并升序，不含导航链接
  const plain = parseBulkImportText(page);
  assert.equal(plain.length, 2);
  assert.equal(plain[0].no, 1);
  assert.equal(plain[0].url, "https://www.iysdq2.com/vodplay/179837-1-1.html");
  assert.equal(plain[0].series, "数字积木第五季");
  assert.equal(plain[1].no, 2);
  assert.equal(plain[1].url, "https://www.iysdq2.com/vodplay/179837-1-2.html");

  // 填包装模板：逐集拼接 next，剧名从模板 tittle 补全
  const withTpl = parseBulkImportText(page, "", {
    template: template + `&tittle=${encodeURIComponent("动漫《数字积木第五季》第01集在线观看")}`,
  });
  assert.equal(withTpl.length, 2);
  assert.equal(withTpl[0].no, 1);
  assert.equal(withTpl[0].series, "数字积木第五季");
  assert.match(withTpl[0].url, /next=https:\/\/www\.iysdq2\.com\/vodplay\/179837-1-1\.html&/);
  assert.equal(withTpl[0].pageUrl, "https://www.iysdq2.com/vodplay/179837-1-1.html");
  assert.match(withTpl[1].url, /next=https:\/\/www\.iysdq2\.com\/vodplay\/179837-1-2\.html&/);
});

test("HTML/逐行方式下只粘贴一条合集页链接时识别为可自动展开的合集页", () => {
  const asHtml = parseBulkImportText("https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.equal(asHtml.length, 1);
  assert.equal(expandablePageFromItems(asHtml), "https://www.iysdq2.com/vodplay/63381-1-1.html");

  const asLines = parseBulkImportText(
    "微观小世界 https://www.iysdq2.com/vodplay/63381-1-1.html",
    "",
    { linesOnly: true }
  );
  assert.equal(expandablePageFromItems(asLines), "https://www.iysdq2.com/vodplay/63381-1-1.html");

  // 多条链接 / 包装链接 / 媒体直链不按合集页自动展开
  const multiple = parseBulkImportText(
    "https://www.iysdq2.com/vodplay/63381-1-1.html\nhttps://www.iysdq2.com/vodplay/179837-1-1.html"
  );
  assert.equal(expandablePageFromItems(multiple), "");
  const wrapper = parseBulkImportText(
    "https://p.dqplayer.top:8899/player/analysis.php?v=https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8&next=https://www.iysdq2.com/vodplay/63381-1-2.html",
    "",
    { linesOnly: true }
  );
  assert.equal(expandablePageFromItems(wrapper), "");
  const direct = parseBulkImportText("https://cdn4.ryplay4.com/20240914/61162_d5e228fa/index.m3u8", "", {
    linesOnly: true,
  });
  assert.equal(expandablePageFromItems(direct), "");
});

test("B站视频链接识别为可分P展开入口，已定位分P的链接不再二次展开", () => {
  const bili =
    "https://www.bilibili.com/video/BV1gJkHYZEbp/?vd_source=264297a806caf8f6a81393bdc530547b&spm_id_from=333.788.videopod.episodes";
  assert.equal(isBilibiliVideoUrl(bili), true);
  assert.equal(isExpandablePageUrl(bili), true);
  assert.equal(
    expandablePageFromItems(parseBulkImportText(bili, "", { linesOnly: true })),
    "https://www.bilibili.com/video/BV1gJkHYZEbp/?vd_source=264297a806caf8f6a81393bdc530547b&spm_id_from=333.788.videopod.episodes"
  );
  const part = "https://www.bilibili.com/video/BV1gJkHYZEbp/?p=3";
  assert.equal(isBilibiliVideoUrl(part), true);
  assert.equal(isExpandablePageUrl(part), false);
  assert.equal(isBilibiliVideoUrl("https://evilbilibili.com/video/BV1gJkHYZEbp"), false);
  assert.equal(isBilibiliVideoUrl("https://www.bilibili.com/bangumi/play/ep12345"), false);
});

test("合集页展开：多线路页面按入口页的线路前缀选择对应剧集列表", () => {
  const html = [
    '<ul class="anthology-list-play size">',
    '<li><a href="/vodplay/63381-1-2.html">第02集</a></li>',
    '<li><a href="/vodplay/63381-1-1.html">第01集</a></li>',
    "</ul>",
    '<ul class="anthology-list-play size">',
    '<li><a href="/vodplay/63381-2-3.html">第03集</a></li>',
    '<li><a href="/vodplay/63381-2-1.html">第01集</a></li>',
    "</ul>",
    '<ul class="anthology-list-play size">',
    '<li><a href="/vodplay/63381-3-1.html">合集</a></li>',
    "</ul>",
  ].join("");
  const line1 = extractCollectionEpisodes(html, "https://www.iysdq2.com/vodplay/63381-1-1.html");
  assert.deepEqual(line1.map((e) => e.url), [
    "https://www.iysdq2.com/vodplay/63381-1-1.html",
    "https://www.iysdq2.com/vodplay/63381-1-2.html",
  ]);
  const line2 = extractCollectionEpisodes(html, "https://www.iysdq2.com/vodplay/63381-2-1.html");
  assert.deepEqual(line2.map((e) => e.url), [
    "https://www.iysdq2.com/vodplay/63381-2-1.html",
    "https://www.iysdq2.com/vodplay/63381-2-3.html",
  ]);
  // 入口页线路不在页面列表中（无效线路）时不误用其它线路的分集
  const other = extractCollectionEpisodes(html, "https://www.iysdq2.com/vodplay/63381-9-1.html");
  assert.equal(other.length, 0);
});

test("合集展开失败提示：服务器网络不可达时附带本地采集→逐行导入替代流程", () => {
  const net = formatExpandFailure("入口页抓取失败：Connect Timeout Error");
  assert.match(net, /未能从该页面识别出合集分集列表/);
  assert.match(net, /服务器无法访问该采集站/);
  assert.match(net, /复制已选链接/);
  assert.match(net, /逐行链接/);
  const refused = formatExpandFailure("入口页抓取失败：ECONNREFUSED");
  assert.match(refused, /服务器无法访问该采集站/);
  const plain = formatExpandFailure(
    "入口页可访问（1200 字符，标题：某某），但页面中没有选集列表，也没有 macCMS 播放数据"
  );
  assert.match(plain, /没有选集列表/);
  assert.ok(!plain.includes("服务器无法访问"));
  assert.equal(
    formatExpandFailure(),
    "未能从该页面识别出合集分集列表（仅支持带剧集列表的采集站播放页与 B 站多P视频页）"
  );
});
