/* ============================================================
   BabyVideo 宝宝端高保真原型 — 交互与数据
   纯原生 JS，无外部依赖，file:// 直接打开即可运行
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const stage = $('#stage');
  const TODAY = new Date(2026, 11, 31);
  const CURRENT_YEAR = TODAY.getFullYear();

  /* ---------------- 分类（名称对应参考首页） ---------------- */
  const CATS = {
    favorites: {
      name: '我的收藏', art: 'star',
      c1: '#FFE9A8', c2: '#FFD35F', ink: '#7A4B12', soft: '#FFF3CF',
      tagline: '喜欢的故事，都收在这里。',
      sub: '点一下星星，就能把喜欢的故事放进来。',
    },
    habit: {
      name: '好习惯', art: 'bunny',
      c1: '#DFF3D2', c2: '#C1E7AB', ink: '#2F6B2F', soft: '#EAF6E1',
      tagline: '慢慢来，好习惯会像小树一样长大。',
      sub: '自己刷牙、穿衣、吃饭，每一件小事都算数。',
    },
    emotion: {
      name: '心情故事', art: 'girl',
      c1: '#FFE2EA', c2: '#FFC7D7', ink: '#9A3F5D', soft: '#FFEDF2',
      tagline: '每一种心情，都值得被听见。',
      sub: '开心、难过、生气、想念，都可以说出来。',
    },
    math: {
      name: '数字游戏', art: 'blocks',
      c1: '#D9EFFF', c2: '#BEE1FF', ink: '#1F5E9E', soft: '#E8F4FF',
      tagline: '数一数、比一比，数字真有趣。',
      sub: '把数字变成积木，一边玩一边认识它。',
    },
    language: {
      name: '听听故事', art: 'book',
      c1: '#E9DFFF', c2: '#D4C4FF', ink: '#57409B', soft: '#F0EAFF',
      tagline: '听一个好故事，让想象飞起来。',
      sub: '城堡、森林、音乐会，故事里什么都有。',
    },
    science: {
      name: '奇妙发现', art: 'dino',
      c1: '#D5F2EA', c2: '#B7E8DE', ink: '#1E6B66', soft: '#E6F7F3',
      tagline: '世界那么大，一起去发现。',
      sub: '小恐龙、雨滴、种子，都有小秘密。',
    },
    art: {
      name: '唱唱画画', art: 'palette',
      c1: '#FFE9CF', c2: '#FFD2A4', ink: '#9A5018', soft: '#FFF1E0',
      tagline: '唱一唱、画一画，把想象变成颜色。',
      sub: '拍拍手、涂涂色，每个宝贝都是小艺术家。',
    },
    soothe: {
      name: '睡前放松', art: 'moon',
      c1: '#DEE7FF', c2: '#C4D3FF', ink: '#3C4C9E', soft: '#EBF0FF',
      tagline: '轻轻的，慢慢安静下来。',
      sub: '月亮、云朵和摇篮曲，陪宝贝进入梦乡。',
    },
  };
  const CAT_ORDER = ['favorites', 'habit', 'emotion', 'math', 'language', 'science', 'art', 'soothe'];
  const HOME_PAGES = { 1: '分类', 2: '接着看', 3: '我的收藏' };

  /* 首页 2×4 八格在 1536×1024 逻辑画布中的精确坐标（与参考图对齐） */
  const TILE_RECTS = [
    { left: 34, top: 300, w: 378, h: 312 },
    { left: 430, top: 300, w: 348, h: 312 },
    { left: 790, top: 300, w: 348, h: 312 },
    { left: 1150, top: 300, w: 346, h: 312 },
    { left: 34, top: 630, w: 378, h: 318 },
    { left: 430, top: 630, w: 348, h: 318 },
    { left: 790, top: 630, w: 348, h: 318 },
    { left: 1150, top: 630, w: 346, h: 318 },
  ];
  /* 三颗分页圆点，以原参考图四点的视觉中心为轴重新居中（间距 41px） */
  const DOT_X = [730, 771, 812];
  const DOT_Y = 975;
  const PANEL_TOP = 282;

  /* ---------------- 内容数据 ---------------- */
  const TIGER_EPS_RAW = `2|738|丹尼尔的野餐
3|738|丹尼尔参观学校
4|738|丹尼尔去看医生
5|738|丹尼尔的保姆
6|737|丹尼尔去上学
7|738|卡特琳娜生气了
8|737|丹尼尔生气了
9|737|星期三王子找到一起玩的办法
10|737|颠倒日如何一起玩耍
11|737|丹尼尔和艾琳娜小姐玩火箭飞船
12|737|丹尼尔去城堡玩
13|738|朋友互相帮助
14|737|丹尼尔棒小欧讲故事
15|738|为爸爸做别的事情
16|737|我爱你，妈妈
17|737|去魔法花园
18|738|去蜡笔工厂
19|739|星期三王子上厕所
20|737|丹尼尔上厕所
21|737|丹尼尔分享老虎车
22|729|卡特琳娜分享芭蕾舞裙
23|736|水果采摘日
24|737|丹尼尔可以帮爸爸工作咯
25|737|谢谢你，爷爷
26|737|社区感恩日
27|737|品尝蔬菜
28|738|丹尼尔尝试新食物
29|737|丹尼尔等待展示和说明
30|739|在餐厅的一碗
31|724|早上好，丹尼尔
32|736|晚安，丹尼尔
33|738|丹尼尔打球
34|728|小欧建塔
35|737|丹尼尔打针
36|737|暴风雨天
37|737|学校投票
38|737|社区投票
39|737|丹尼尔参加睡衣派对
40|736|后院露营
41|736|清扫房间
42|738|社区大扫除
43|737|你可特别啦
44|737|丹尼尔与众不同
45|737|会跳舞的龙
46|738|海莉老师的生日
47|737|玩角色扮演
48|737|超级丹尼尔
49|738|丹尼尔学会用语言表达
50|737|全体上火车
51|737|皇家沙盒
52|737|丹尼尔说对不起
53|738|在钟表厂保持冷静
54|737|冷静下来听故事
55|737|卡特琳娜的服装
56|738|装扮节
57|737|该走了
58|737|丹尼尔玩的不想停了
59|737|交通安全
60|738|沙滩安全`;

  const COLLECTIONS = [];
  const COL_BY_ID = {};

  function addCollection(id, cat, title, art, desc, epTitles, opts) {
    opts = opts || {};
    const baseDur = opts.baseDur || 250;
    const eps = opts.eps || epTitles.map((t, i) => ({ no: i + 1, title: t, duration: baseDur + i * 21 }));
    const col = {
      id, cat, title, art, desc,
      pace: opts.pace || (cat === 'soothe' ? '极慢' : '慢'),
      real: Boolean(opts.real),
      eps,
      totalSec: eps.reduce((sum, e) => sum + e.duration, 0),
    };
    COLLECTIONS.push(col);
    COL_BY_ID[id] = col;
    return col;
  }

  /* 真实数据：小老虎丹尼尔（59 集，来自项目 data/baby.sqlite） */
  addCollection(
    'tiger', 'habit', '小老虎丹尼尔', 'bunny',
    '跟着小老虎丹尼尔，在每一天的小事里学会分享、等待和照顾自己。',
    null,
    {
      real: true, pace: '慢',
      eps: TIGER_EPS_RAW.split('\n').map((line) => {
        const parts = line.split('|');
        return { no: Number(parts[0]), duration: Number(parts[1]), title: parts[2] };
      }),
    }
  );

  /* 原型演示内容（每个分类 4 个合集，每个合集 4 集） */
  addCollection('brush', 'habit', '小兔波波爱刷牙', 'bunny', '和小兔波波一起，把刷牙变成一件开心的小事。', ['牙杯里的泡泡', '上刷刷下刷刷', '牙齿亮晶晶', '晚安，小牙齿'], { baseDur: 236 });
  addCollection('dress', 'habit', '我会自己穿衣服', 'star', '扣子、袜子和外套，今天试着自己来。', ['先穿哪一件', '小扣子找家', '袜子躲猫猫', '我准备好啦'], { baseDur: 228 });
  addCollection('eat', 'habit', '我要自己吃饭', 'bunny', '一勺一口慢慢吃，蔬菜也要尝一尝。', ['小勺子握稳啦', '青菜也香香', '不挑食的小老虎', '碗底亮晶晶'], { baseDur: 244 });

  addCollection('bear', 'emotion', '小熊的情绪天气', 'girl', '开心像太阳，难过像小雨，每种心情都可以说出来。', ['晴天小熊', '下雨的心情', '生气的小乌云', '彩虹出来啦'], { baseDur: 248 });
  addCollection('feifei', 'emotion', '菲菲生气了', 'girl', '生气的时候，跟着菲菲一起深呼吸，慢慢平静下来。', ['玩具被抢走了', '心里的火苗', '深深吸一口气', '对不起和没关系'], { baseDur: 252 });
  addCollection('missmom', 'emotion', '想妈妈的时候', 'girl', '想妈妈的时候，可以把想念画成一朵云。', ['门口的小等待', '一朵想念的云', '妈妈的拥抱味道', '放学见'], { baseDur: 240 });
  addCollection('friend', 'emotion', '交朋友真开心', 'star', '一句你好、一次分享，就能多一个好朋友。', ['新来的小朋友', '一起搭积木', '轮流玩才好玩', '手拉手回家'], { baseDur: 246 });

  addCollection('blocks', 'math', '数字积木 123', 'blocks', '把数字变成积木，一边搭一边认识 1、2、3。', ['数字 1 站好了', '数字 2 排排队', '数字 3 来搭桥', '数一数小台阶'], { baseDur: 232 });
  addCollection('count', 'math', '数一数小动物', 'blocks', '一只、两只、三只……小动物们来排队啦。', ['池塘里的鸭子', '草地上的小羊', '树上的小鸟', '一起数到十'], { baseDur: 238 });
  addCollection('shapes', 'math', '形状碰碰车', 'blocks', '圆形、方形、三角形，转一转就认识。', ['圆圆的方向盘', '方方的车厢', '尖尖的小旗子', '形状游乐园'], { baseDur: 226 });
  addCollection('compare', 'math', '比大小王国', 'blocks', '大和小、多和少，比一比就知道。', ['大熊和小熊', '大苹果小苹果', '谁装得多', '高高低低比一比'], { baseDur: 242 });

  addCollection('bedtime', 'language', '睡前小故事', 'book', '轻轻的声音，短短的故事，陪宝贝慢慢闭上眼睛。', ['小兔子回家', '月亮船', '小熊的蜂蜜罐', '晚安小星星'], { baseDur: 268, pace: '极慢' });
  addCollection('castle', 'language', '城堡里的公主', 'book', '走进软绵绵的城堡，听公主讲温柔的故事。', ['城堡的早晨', '会唱歌的喷泉', '公主的小花园', '舞会开始啦'], { baseDur: 256 });
  addCollection('concert', 'language', '森林音乐会', 'book', '小鸟吹笛，青蛙打鼓，森林里真热闹。', ['小鸟的笛声', '青蛙的大鼓', '小熊弹钢琴', '森林大合唱'], { baseDur: 244 });
  addCollection('polite', 'language', '会说请和谢谢', 'book', '一句魔法的话，让大家心里暖暖的。', ['请帮我一下', '谢谢你小松鼠', '对不起没关系', '再见，明天见'], { baseDur: 236 });

  addCollection('dino', 'science', '小恐龙找朋友', 'dino', '跟着小恐龙走出森林，认识世界，也认识新朋友。', ['破壳而出', '第一条小脚印', '火山那边的声音', '新朋友你好'], { baseDur: 258 });
  addCollection('rain', 'science', '雨从哪里来', 'dino', '云朵里藏着好多小水滴，它们什么时候落下来呢？', ['云朵的小口袋', '小水滴升呀升', '滴答滴答下雨啦', '雨后的彩虹'], { baseDur: 246 });
  addCollection('seed', 'science', '小种子长大了', 'dino', '埋下一颗种子，等它慢慢发芽、长高、开花。', ['种子住进泥土', '第一片小嫩芽', '喝饱水的下午', '开出一朵花'], { baseDur: 240 });
  addCollection('moonfollow', 'science', '月亮为什么跟着我', 'dino', '我走它也走，月亮是在和我玩游戏吗？', ['抬头看见月亮', '月亮跟着我', '拐弯不见啦', '原来它一直在'], { baseDur: 252 });

  addCollection('colors', 'art', '颜色变变变', 'palette', '红加黄、蓝加黄，看看调色盘会变出什么。', ['红色和黄色', '蓝色加黄色', '神奇的紫色', '彩虹出来啦'], { baseDur: 234 });
  addCollection('clap', 'art', '小手拍拍儿歌', 'palette', '拍拍手、跺跺脚，跟着节奏一起唱。', ['小手拍拍', '小脚跺跺', '转转小圈圈', '大家一起来'], { baseDur: 222 });
  addCollection('rainbow', 'art', '彩虹画笔', 'palette', '拿起画笔，把今天的心情画成一道彩虹。', ['画一条小鱼', '画一片草地', '画一个太阳', '画一道彩虹'], { baseDur: 238 });
  addCollection('rhythm', 'art', '快乐节拍', 'palette', '小鼓咚咚，摇铃沙沙，每个声音都是音乐。', ['小鼓咚咚咚', '摇铃沙沙沙', '三角铁叮叮', '我们的乐队'], { baseDur: 230 });

  addCollection('moon', 'soothe', '月亮说晚安', 'moon', '月亮轻轻说晚安，星星也困了，宝贝也该睡啦。', ['月亮升起来', '星星眨眼睛', '云朵小枕头', '晚安，好梦'], { baseDur: 276, pace: '极慢' });
  addCollection('lullaby', 'soothe', '云朵摇篮曲', 'moon', '软软的云朵摇啊摇，把宝贝摇进甜甜的梦里。', ['云朵摇呀摇', '晚风轻轻吹', '小船飘呀飘', '梦里的棉花糖'], { baseDur: 284, pace: '极慢' });
  addCollection('stars', 'soothe', '星星数一数', 'star', '一颗星、两颗星……数着数着就睡着啦。', ['第一颗小星星', '第二颗小星星', '月亮打个哈欠', '星星都睡啦'], { baseDur: 262, pace: '极慢' });
  addCollection('goodnight', 'soothe', '晚安小动物', 'moon', '小动物们一个一个回家了，森林也安静下来。', ['小鸟回窝啦', '小兔盖被子', '小熊关台灯', '大家都睡了'], { baseDur: 272, pace: '极慢' });

  const FAV_SEED = ['tiger', 'brush', 'bear', 'blocks', 'moon', 'dino'];


  /* ---------------- 工具函数 ---------------- */
  function artUrl(name) { return 'assets/art/' + name + '.png'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function fmtDuration(sec) {
    const s = Math.max(0, Math.round(sec));
    if (s < 60) return s + ' 秒';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r > 0 ? m + ' 分 ' + r + ' 秒' : m + ' 分钟';
  }
  function fmtLong(sec) {
    const s = Math.max(0, Math.round(sec));
    if (s >= 3600) {
      const h = Math.floor(s / 3600);
      const m = Math.round((s % 3600) / 60);
      return '约 ' + h + ' 小时' + (m > 0 ? ' ' + m + ' 分' : '');
    }
    return Math.max(1, Math.round(s / 60)) + ' 分钟';
  }
  function starsSvg(on) {
    return on
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6Z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1 6.6 20l1-6.1-4.4-4.3 6.1-.9L12 3.2Z"/></svg>';
  }
  const ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5"/></svg>';
  const PLAY_SVG = '<svg class="ico-play" viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 4.8v14.4c0 1 1.1 1.6 2 1.1l11-7.2c.8-.5.8-1.7 0-2.2l-11-7.2c-.9-.5-2 .1-2 1.1Z"/></svg>';
  const PAUSE_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="4" width="4.8" height="16" rx="2"/><rect x="13.7" y="4" width="4.8" height="16" rx="2"/></svg>';

  /* 分集分段：每 10 集一组（与 lib/core.ts episodeRanges 一致） */
  function episodeRanges(eps) {
    const sorted = eps.slice().sort((a, b) => a.no - b.no);
    const out = [];
    for (let i = 0; i < sorted.length; i += 10) {
      const items = sorted.slice(i, i + 10);
      out.push({ label: items[0].no + '~' + items[items.length - 1].no, from: items[0].no, to: items[items.length - 1].no, items });
    }
    return out;
  }
  function rangeIndexForNo(col, no) {
    const ranges = episodeRanges(col.eps);
    const idx = ranges.findIndex((r) => r.from <= no && no <= r.to);
    return idx;
  }

  /* 年龄与分区规则（镜像 lib/core.ts） */
  const ZONE_RULES = {
    '启蒙': { onceSec: 600, dailySec: 1200 },
    '探索': { onceSec: 900, dailySec: 1800 },
    '进阶': { onceSec: 1200, dailySec: 2700 },
    '成长': { onceSec: 1500, dailySec: 3600 },
  };
  const AGE_YEARS = Array.from({ length: 12 }, (_, i) => CURRENT_YEAR - 11 + i);
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
  function computeAge(birth, today) {
    const effDay = birth.m === 2 && birth.d === 29 ? 28 : birth.d;
    let months = (today.getFullYear() - birth.y) * 12 + (today.getMonth() + 1 - birth.m);
    if (today.getDate() < effDay) months -= 1;
    months = Math.max(0, months);
    return { years: Math.floor(months / 12), months: months % 12 };
  }
  function zoneOf(age) {
    if (age.years <= 2) return '启蒙';
    if (age.years === 3) return '探索';
    if (age.years === 4) return '进阶';
    return '成长';
  }
  function profileOf(birth) {
    const age = computeAge(birth, TODAY);
    const zone = zoneOf(age);
    return {
      years: age.years, months: age.months, zone,
      ageText: age.years + ' 岁 ' + age.months + ' 个月',
      dailySec: ZONE_RULES[zone].dailySec,
      onceSec: ZONE_RULES[zone].onceSec,
    };
  }

  /* ---------------- 状态 ---------------- */
  function epKey(colId, no) { return colId + ':' + no; }

  function seedProgress() {
    const p = {};
    const add = (colId, no, pos, rank) => {
      const col = COL_BY_ID[colId];
      if (!col) return;
      const ep = col.eps.find((e) => e.no === no);
      if (!ep) return;
      p[epKey(colId, no)] = { pos: Math.min(pos, ep.duration - 5), dur: ep.duration, completed: false, updatedAt: 1000 + rank };
    };
    add('tiger', 3, 32, 70);
    add('moon', 2, 168, 65);
    add('brush', 2, 102, 60);
    add('bear', 1, 64, 55);
    add('blocks', 1, 41, 50);
    add('tiger', 2, 22, 45);
    add('dino', 3, 58, 40);
    add('lullaby', 2, 96, 35);
    add('rainbow', 1, 24, 30);
    return p;
  }

  function freshState() {
    const birth = { y: 2024, m: 4, d: 5 };
    const profile = profileOf(birth);
    return {
      screen: 'home',
      homePage: 1,
      homeState: 'normal',
      homePopover: false,
      category: 'habit',
      col: 'tiger',
      playerState: 'normal',
      autoNext: true,
      favs: new Set(FAV_SEED),
      progress: seedProgress(),
      dailyLimitSec: profile.dailySec,
      onceLimitSec: profile.onceSec,
      remainingSec: profile.dailySec - 4 * 60,
      sessionUsedSec: 0,
      dailyLocked: false,
      birth: birth,
      profile: profile,
      birthBusy: false,
      pin: '',
      pinBusy: false,
      pinSuccess: false,
      sheet: null,
      endType: 'rest',
    };
  }
  let S = freshState();
  let lastScreen = null;

  /* 播放器运行时 */
  const P = {
    col: null, ep: null, pos: 0, dur: 0, playing: false,
    controlsVisible: true, state: 'normal',
    hideTimer: null, loadTimer: null, tickTimer: null, resumeTimer: null,
    seekDragging: false, lastSavedAt: 0,
  };

  /* ---------------- Toast ---------------- */
  let toastTimer = null;
  function showToast(text, opts) {
    opts = opts || {};
    const el = $('#stageToast');
    el.textContent = text;
    el.classList.toggle('at-top', opts.at === 'top');
    el.classList.toggle('at-player', opts.at === 'player');
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, opts.duration || 2300);
  }

  /* ---------------- 进度 / 续播 ---------------- */
  function getProg(colId, no) { return S.progress[epKey(colId, no)] || null; }
  function saveProgress(colId, no, pos, dur, completed) {
    S.progress[epKey(colId, no)] = {
      pos: completed ? dur : Math.max(0, Math.min(pos, dur)),
      dur: dur,
      completed: Boolean(completed),
      updatedAt: Date.now(),
    };
  }
  function resumeOf(col) {
    let best = null;
    col.eps.forEach((ep) => {
      const p = getProg(col.id, ep.no);
      if (p && !p.completed && p.pos >= 3) {
        if (!best || p.updatedAt > best.p.updatedAt) best = { ep: ep, p: p };
      }
    });
    if (!best) return null;
    return { ep: best.ep, pos: best.p.pos, dur: best.p.dur, pct: clamp(Math.round((best.p.pos / best.p.dur) * 100), 1, 99) };
  }
  function continueList() {
    const bestByCol = new Map();
    Object.keys(S.progress).forEach((key) => {
      const parts = key.split(':');
      const colId = parts[0];
      const no = Number(parts[1]);
      const v = S.progress[key];
      if (!COL_BY_ID[colId] || v.completed || v.pos < 3) return;
      const prev = bestByCol.get(colId);
      if (!prev || v.updatedAt > prev.updatedAt) bestByCol.set(colId, { no: no, pos: v.pos, dur: v.dur, updatedAt: v.updatedAt });
    });
    return Array.from(bestByCol.entries())
      .map(([colId, v]) => ({ col: COL_BY_ID[colId], v: v }))
      .sort((a, b) => b.v.updatedAt - a.v.updatedAt);
  }
  function favCollections() {
    return Array.from(S.favs).map((id) => COL_BY_ID[id]).filter(Boolean);
  }

  /* ============================================================
     首页
     ============================================================ */
  const HOME_HOT = [
    { cat: 'favorites', label: '我的收藏' },
    { cat: 'habit', label: '好习惯' },
    { cat: 'emotion', label: '心情故事' },
    { cat: 'math', label: '数字游戏' },
    { cat: 'language', label: '听听故事' },
    { cat: 'science', label: '奇妙发现' },
    { cat: 'art', label: '唱唱画画' },
    { cat: 'soothe', label: '睡前放松' },
  ];

  function renderHotBase() {
    $('#hotCards').innerHTML = HOME_HOT.map((item, i) => {
      const r = TILE_RECTS[i];
      const count = item.cat === 'favorites' ? S.favs.size : COLLECTIONS.filter((c) => c.cat === item.cat).length;
      return `<button class="hot hot-card" data-action="open-cat" data-cat="${item.cat}" data-tip="${item.label} · ${count} 个故事" aria-label="${item.label}，${count} 个故事" style="left:${r.left}px;top:${r.top}px;width:${r.w}px;height:${r.h}px"></button>`;
    }).join('');
    $('#dotHotLayer').innerHTML = [1, 2, 3].map((p) =>
      `<button class="dot-hot" data-action="home-dot" data-page="${p}" style="left:${DOT_X[p - 1]}px;top:${DOT_Y}px" aria-label="第 ${p} 页：${HOME_PAGES[p]}" title="第 ${p} 页 · ${HOME_PAGES[p]}"></button>`
    ).join('');
  }

  const HILL_SVG = `<svg viewBox="0 0 340 132" fill="none" aria-hidden="true">
    <path d="M36 132C82 74 168 44 246 60c38 8 70 34 94 72H36Z" fill="#BFE28E"/>
    <path d="M128 132c26-34 72-54 122-48 34 4 62 22 86 48H128Z" fill="#A6D574"/>
    <g transform="translate(248 86)">
      <circle cx="0" cy="-12" r="9" fill="#FFFDF6"/><circle cx="12" cy="0" r="9" fill="#FFFDF6"/><circle cx="0" cy="12" r="9" fill="#FFFDF6"/><circle cx="-12" cy="0" r="9" fill="#FFFDF6"/>
      <circle cx="0" cy="0" r="7" fill="#FFD54A"/>
    </g>
    <g transform="translate(294 104)">
      <circle cx="0" cy="-6" r="5" fill="#FFE072"/><circle cx="6" cy="0" r="5" fill="#FFE072"/><circle cx="0" cy="6" r="5" fill="#FFE072"/><circle cx="-6" cy="0" r="5" fill="#FFE072"/><circle cx="0" cy="0" r="4" fill="#F5A623"/>
    </g>
  </svg>`;

  const STATE_ART = {
    error: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="#EAF6FF"/><path d="M30 72c0-11 8-19 19-19 5-14 25-16 33-3 12 0 20 9 20 20 0 12-9 20-21 20H47c-10 0-17-7-17-18Z" fill="#9FD4F5"/><circle cx="48" cy="69" r="4" fill="#3F6E90"/><circle cx="72" cy="69" r="4" fill="#3F6E90"/><path d="M51 84c6-5 13-5 19 0" stroke="#3F6E90" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M82 28l8 14h-11l7 14" stroke="#FF9C62" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
    empty: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="#F0F8E9"/><ellipse cx="60" cy="98" rx="34" ry="9" fill="#E7D3B6"/><path d="M60 96V56" stroke="#6DAE65" stroke-width="7" stroke-linecap="round"/><path d="M60 70C44 68 36 56 36 44c14 0 24 10 24 26Z" fill="#8FD083"/><path d="M60 60c14-2 22-12 22-24-14 0-22 10-22 24Z" fill="#6DC17A"/><circle cx="60" cy="42" r="9" fill="#FFD54A"/><path d="M60 42l5-5" stroke="#D99A1E" stroke-width="3" stroke-linecap="round"/></svg>`,
  };

  function stateCard(info) {
    const actions = info.actions.map((a) => `<button class="state-btn ${a.ghost ? 'ghost' : ''}" data-action="${a.action}"${a.page ? ` data-page="${a.page}"` : ''}>${a.label}</button>`).join('');
    const art = info.img ? `<div class="state-art"><img src="${info.img}" alt="" style="width:132px;height:132px;border-radius:36px;object-fit:cover"></div>` : `<div class="state-art">${info.svg}</div>`;
    return `<div class="home-alt-panel"><div class="home-state-card">${art}<h2>${info.title}</h2><p>${info.desc}</p><div class="state-actions">${actions}</div></div></div>`;
  }

  function homeTileHtml(item, index) {
    const r = TILE_RECTS[index];
    const top = r.top - PANEL_TOP;
    if (item.add) {
      return `<button class="htile add" data-action="go-home" data-page="${item.gotoPage || 1}" aria-label="${item.label}" style="left:${r.left}px;top:${top}px;width:${r.w}px;height:${r.h}px">
        <span class="add-plus">＋</span><strong>${item.label}</strong><small>${item.sub || ''}</small>
      </button>`;
    }
    const c = item.col;
    const meta = CATS[c.cat];
    const progress = item.progress ? `<span class="htile-progress"><i style="width:${item.progress}%"></i></span>` : '';
    return `<button class="htile" data-action="open-col" data-col="${c.id}" aria-label="${c.title}，${item.badge}" style="left:${r.left}px;top:${top}px;width:${r.w}px;height:${r.h}px;--c1:${meta.c1};--c2:${meta.c2};--ci:${meta.ink}">
      <span class="htile-art" style="background-image:url('${artUrl(c.art)}')"></span>
      <span class="htile-badge">${item.badge}</span>
      <span class="htile-pill">${c.title}</span>
      ${progress}
    </button>`;
  }

  function homeTilesForPage(page) {
    if (page === 2) {
      const list = continueList().slice(0, 8);
      return list.map(({ col, v }) => ({
        col: col,
        badge: '第 ' + v.no + ' 集 · ' + clamp(Math.round((v.pos / v.dur) * 100), 1, 99) + '%',
        progress: clamp(Math.round((v.pos / v.dur) * 100), 2, 98),
      }));
    }
    return favCollections().slice(0, 8).map((col) => ({ col: col, badge: '★ 已收藏' }));
  }

  function homeDotsHtml() {
    return DOT_X.map((x, i) => `<span class="dot-visual ${i + 1 === S.homePage ? 'on' : ''}" style="left:${x}px"></span>`).join('');
  }

  function buildHomeAlt() {
    const st = S.homeState;
    if (st === 'loading') {
      const sk = TILE_RECTS.map((r) => `<div class="sk-tile" style="left:${r.left}px;top:${r.top - PANEL_TOP}px;width:${r.w}px;height:${r.h}px"><span class="sk-pill"></span></div>`).join('');
      return `<div class="home-alt-panel">${sk}<div class="sk-dots"><i></i><i></i><i></i></div></div>`;
    }
    if (st === 'error') {
      return stateCard({
        svg: STATE_ART.error,
        title: '内容加载失败',
        desc: '网络好像不太顺畅，请检查网络后再试一次。',
        actions: [
          { label: '重新加载', action: 'home-reload' },
          { label: '家长设置', action: 'open-parent', ghost: true },
        ],
      });
    }
    if (st === 'empty') {
      return stateCard({
        svg: STATE_ART.empty,
        title: '还没有可看的动画',
        desc: '请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。',
        actions: [
          { label: '刷新看看', action: 'home-reload' },
          { label: '家长设置', action: 'open-parent', ghost: true },
        ],
      });
    }
    // normal 第 2~3 页
    let tiles = homeTilesForPage(S.homePage);
    if (S.homePage === 3 && tiles.length === 0) {
      return stateCard({
        img: artUrl('star'),
        title: '还没有喜欢的故事',
        desc: '点开喜欢的动画，按一下星星就能收藏啦。',
        actions: [{ label: '去挑一个故事', action: 'go-home', page: 1 }],
      });
    }
    if (S.homePage === 2 && tiles.length === 0) {
      return stateCard({
        img: artUrl('book'),
        title: '还没有接着看的故事',
        desc: '挑一个喜欢的故事，看一会儿就会出现在这里。',
        actions: [{ label: '去挑一个故事', action: 'go-home', page: 1 }],
      });
    }
    if (tiles.length < 8) {
      tiles = tiles.concat([{ add: true, label: S.homePage === 3 ? '发现更多故事' : '去挑一个故事', sub: S.homePage === 3 ? '看看别的分类' : '回到分类', gotoPage: 1 }]);
    }
    const html = tiles.slice(0, 8).map((item, i) => homeTileHtml(item, i)).join('');
    return `<div class="home-alt-panel">${html}${homeDotsHtml()}<div class="home-hill">${HILL_SVG}</div></div>`;
  }

  function renderPopover() {
    const open = S.homePopover && (S.homeState === 'normal' || S.homeState === 'daily');
    $('#popClose').hidden = !open;
    $('#homePopover').hidden = !open;
    if (!open) return;
    const total = S.dailyLimitSec;
    const remain = Math.max(0, S.remainingSec);
    const used = Math.max(0, total - remain);
    const pct = clamp((used / total) * 100, 0, 100);
    const daily = S.homeState === 'daily' || remain <= 0;
    const mins = Math.ceil(remain / 60);
    $('#homePopover').innerHTML = `
      <div class="hp-head"><strong>今天的动画时间</strong><button class="hp-close" data-action="close-pop" aria-label="关闭">×</button></div>
      <div class="hp-big">${daily ? '今天用完啦' : '还剩 ' + mins + ' 分钟'}<small>${daily ? '明天再来一起玩' : '/ 每天最多 ' + Math.round(total / 60) + ' 分钟'}</small></div>
      <div class="hp-bar"><i style="width:${pct}%"></i></div>
      <div class="hp-row"><span>已经看了 ${Math.round(used / 60)} 分钟</span><span>${daily ? '已休息' : '还能再看一会儿'}</span></div>
      <div class="hp-chips">
        <span class="hp-chip">单次最多 ${Math.round(S.onceLimitSec / 60)} 分钟</span>
        <span class="hp-chip">${S.profile.ageText} · ${S.profile.zone}分区</span>
      </div>
      <p class="hp-tip">${daily ? '今天的动画时间用完啦，好好休息，明天再来听新故事。' : '看完一集记得起来走一走、喝点水，保护小眼睛。'}</p>`;
  }

  function renderHome() {
    const st = S.homeState;
    const page = S.homePage;
    const showAlt = (st === 'normal' && page !== 1) || st === 'loading' || st === 'error' || st === 'empty';
    const alt = $('#homeAlt');
    alt.hidden = !showAlt;
    if (showAlt) alt.innerHTML = buildHomeAlt();

    // 第 1 页参考图上原有的 4 颗圆点被覆盖，改由 #homeRefDots 画出居中的 3 颗
    const refDots = $('#homeRefDots');
    if (refDots) refDots.hidden = showAlt;

    $('#homeDailyVeil').hidden = st !== 'daily';
    $('#homeLockCard').hidden = st !== 'daily';

    const banner = $('#homeBannerOverlay');
    if (st === 'loading' || st === 'daily') {
      banner.hidden = false;
      banner.classList.toggle('is-loading', st === 'loading');
      banner.querySelector('.hb-star').innerHTML = st === 'loading' ? '<span style="font-size:34px">☁️</span>' : `<img src="${artUrl('star')}" alt="">`;
      $('#homeBannerText').textContent = st === 'loading' ? '正在准备今天的故事…' : '今天的动画时间用完啦，明天再来吧';
    } else {
      banner.hidden = true;
    }

    $('#hotCards').hidden = !(st === 'normal' && page === 1);
    $('#dotHotLayer').hidden = !(st === 'normal');
    const favTip = $('#hotCards [data-cat="favorites"]');
    if (favTip) {
      favTip.dataset.tip = '我的收藏 · ' + S.favs.size + ' 个故事';
      favTip.setAttribute('aria-label', '我的收藏，' + S.favs.size + ' 个故事');
    }
    renderPopover();
    updateProtoBar();
  }

  /* ============================================================
     分类 / 我的收藏
     ============================================================ */
  function libCardHtml(col, compact) {
    const meta = CATS[col.cat];
    const resume = resumeOf(col);
    let badge;
    if (compact) badge = resume ? '看到 ' + resume.pct + '%' : '共 ' + col.eps.length + ' 集';
    else badge = resume ? '上次看到第 ' + resume.ep.no + ' 集' : '共 ' + col.eps.length + ' 集';
    const progress = compact && resume ? `<span class="lib-progress" style="margin:10px 18px 0"><i style="width:${resume.pct}%"></i></span>` : '';
    return `<button class="lib-card ${compact ? 'compact' : 'tall'}" data-action="open-col" data-col="${col.id}" aria-label="${col.title}，${col.desc}" style="--c1:${meta.c1};--c2:${meta.c2};--ci:${meta.ink};--soft:${meta.soft}">
      <span class="lib-art"><img src="${artUrl(col.art)}" alt=""></span>
      <span class="lib-badge">${badge}</span>
      <span class="lib-pill">${col.title}</span>
      ${compact ? '' : `<span class="lib-desc">${col.desc}</span>`}
      ${progress}
      <span class="lib-meta"><span>共 ${col.eps.length} 集 · ${col.pace}节奏</span><span class="lib-arrow">${ARROW_SVG}</span></span>
    </button>`;
  }

  function renderCategory() {
    const cat = S.category;
    const meta = CATS[cat];
    const items = cat === 'favorites' ? favCollections() : COLLECTIONS.filter((c) => c.cat === cat);
    const isFav = cat === 'favorites';

    $('#catEyebrow').textContent = (isFav ? '收藏' : '分类') + ' · ' + items.length + ' 个故事';
    $('#catTitle').textContent = meta.name;
    $('#catHeroImg').src = artUrl(meta.art);
    $('#catTagline').textContent = meta.tagline;
    $('#catSubline').textContent = meta.sub;
    $('#catChip').textContent = isFav ? '喜欢的故事都在这里' : '共 ' + items.length + ' 个故事';
    $('#catHero').style.background = meta.soft;

    const grid = $('#catGrid');
    const foot = $('#catFoot');
    if (items.length === 0) {
      grid.className = 'cat-empty';
      grid.innerHTML = `<div class="state-art"><img src="${artUrl('star')}" alt="" style="width:132px;height:132px;border-radius:36px;object-fit:cover"></div>
        <h2>还没有喜欢的故事</h2>
        <p>点开喜欢的动画，按一下星星就能收藏啦。</p>
        <button class="cta-btn" data-action="go-home" data-page="1"><span class="cta-ico">${PLAY_SVG}</span>去挑一个故事</button>`;
      foot.hidden = true;
      updateProtoBar();
      return;
    }

    const compact = isFav;
    grid.className = 'lib-grid' + (compact ? ' compact' : '');
    grid.innerHTML = items.map((col) => libCardHtml(col, compact)).join('');

    if (isFav) {
      foot.hidden = true;
    } else {
      foot.hidden = false;
      const mins = Math.ceil(Math.max(0, S.remainingSec) / 60);
      const daily = S.dailyLocked || S.remainingSec <= 0;
      foot.innerHTML = `<span class="pf-art"><img src="${artUrl(meta.art)}" alt=""></span>
        <div style="min-width:0"><strong>${daily ? '今天的动画时间用完啦' : '今天还有 ' + mins + ' 分钟'}</strong><span>按 ${S.profile.ageText} · ${S.profile.zone}分区挑选，慢慢看不用急</span></div>
        <span class="pf-chip">单次最多 ${Math.round(S.onceLimitSec / 60)} 分钟</span>`;
    }
    updateProtoBar();
  }

  /* ============================================================
     合集详情
     ============================================================ */
  function renderCollection() {
    const c = COL_BY_ID[S.col];
    if (!c) return;
    const meta = CATS[c.cat];
    const resume = resumeOf(c);
    const eps = c.eps;

    $('#colEyebrow').textContent = meta.name + ' · 故事时间';
    $('#colTopTitle').textContent = c.title;

    const favBtn = $('#colFavBtn');
    const on = S.favs.has(c.id);
    favBtn.classList.toggle('is-on', on);
    favBtn.innerHTML = starsSvg(on);
    favBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    favBtn.setAttribute('aria-label', on ? '取消收藏' : '收藏故事');

    $('#colHeroImg').src = artUrl(c.art);
    $('#colHeroImg').alt = c.title;
    $('#colHeroBadge').textContent = (c.real ? '真实合集 · ' : '') + '共 ' + eps.length + ' 集 · ' + c.pace + '节奏';

    $('#colDesc').textContent = c.desc;
    $('#colMeta').innerHTML = [
      meta.name,
      '共 ' + eps.length + ' 集',
      fmtLong(c.totalSec),
    ].map((t) => `<span class="meta-pill">${t}</span>`).join('');

    const target = resume ? resume.ep : eps[0];
    $('#colCtaLabel').textContent = resume ? '继续看' : '开始看';
    $('#colCta').setAttribute('aria-label', (resume ? '继续看 ' : '开始看 ') + c.title);
    $('#colResumeNote').textContent = resume
      ? '上次看到第 ' + resume.ep.no + ' 集 · ' + resume.ep.title + ' · ' + fmtDuration(resume.pos)
      : '共 ' + eps.length + ' 集，点一下就开始';

    const quickEps = eps.slice(0, 4);
    $('#colQuick').innerHTML = quickEps.map((ep) => {
      const p = getProg(c.id, ep.no);
      let flag = '';
      if (resume && resume.ep.no === ep.no) flag = '上次看到';
      else if (p && p.completed) flag = '已看完';
      return `<button class="quick-card" data-action="pick-ep" data-col="${c.id}" data-no="${ep.no}" aria-label="第 ${ep.no} 集 ${ep.title}">
        <span class="quick-art"><img src="${artUrl(c.art)}" alt=""><span class="quick-no">第 ${ep.no} 集</span>${flag ? `<span class="quick-state">${flag}</span>` : ''}</span>
        <strong>${ep.title}</strong>
        <small>${fmtDuration(ep.duration)}</small>
      </button>`;
    }).join('');

    $('#colMoreLabel').textContent = '看更多故事（共 ' + eps.length + ' 集）';
    updateProtoBar();
  }

  function toggleFavorite(colId) {
    if (!COL_BY_ID[colId]) return;
    if (S.favs.has(colId)) {
      S.favs.delete(colId);
      showToast('已取消收藏');
    } else {
      S.favs.add(colId);
      showToast('已收藏到「我的收藏」');
    }
    if (S.screen === 'collection') renderCollection();
    if (S.screen === 'home') renderHome();
    if (S.screen === 'category') renderCategory();
  }

  /* ============================================================
     选集抽屉
     ============================================================ */
  function openSheet(colId) {
    const col = COL_BY_ID[colId];
    if (!col) return;
    let tab = 0;
    if (S.screen === 'player' && P.col && P.col.id === colId) {
      tab = rangeIndexForNo(col, P.ep.no) + 1;
    } else {
      const resume = resumeOf(col);
      if (resume) tab = rangeIndexForNo(col, resume.ep.no) + 1;
      if (tab < 0) tab = 0;
    }
    S.sheet = { col: colId, tab: tab };
    renderSheet();
    $('#sheetRoot').hidden = false;
    if (S.screen === 'player') bumpControls();
  }
  function closeSheet() {
    if (!S.sheet) { $('#sheetRoot').hidden = true; return; }
    S.sheet = null;
    $('#sheetRoot').hidden = true;
    if (S.screen === 'player') bumpControls();
  }

  function renderSheet() {
    if (!S.sheet) return;
    const col = COL_BY_ID[S.sheet.col];
    if (!col) return;
    const ranges = episodeRanges(col.eps);
    let tab = clamp(Number(S.sheet.tab) || 0, 0, ranges.length);
    S.sheet.tab = tab;
    const tabs = ['全部'].concat(ranges.map((r) => r.label));
    const list = tab === 0 ? col.eps.slice().sort((a, b) => a.no - b.no) : ranges[tab - 1].items;

    let curNo = null;
    if (S.screen === 'player' && P.col && P.col.id === col.id) curNo = P.ep.no;
    else {
      const r = resumeOf(col);
      curNo = r ? r.ep.no : null;
    }

    $('#sheetCount').textContent = '共 ' + col.eps.length + ' 集';
    $('#sheetTabs').innerHTML = tabs.map((label, i) =>
      `<button class="ep-sheet-tab ${i === tab ? 'on' : ''}" role="tab" aria-selected="${i === tab}" data-action="sheet-tab" data-tab="${i}">${label}</button>`
    ).join('');

    $('#sheetList').innerHTML = list.map((ep) => {
      const p = getProg(col.id, ep.no);
      const current = curNo === ep.no;
      let flag = '';
      if (current) flag = S.screen === 'player' ? '正在看' : '上次看到';
      else if (p && p.completed) flag = '已看完';
      else if (p && p.pos >= 3) flag = '看到 ' + clamp(Math.round((p.pos / p.dur) * 100), 1, 99) + '%';
      return `<button class="ep-item ${current ? 'current' : ''}" data-action="pick-ep" data-col="${col.id}" data-no="${ep.no}" ${current && S.screen === 'player' ? 'aria-current="true"' : ''} aria-label="第 ${ep.no} 集 ${ep.title}">
        <span class="ep-thumb"><img src="${artUrl(col.art)}" alt=""></span>
        <span class="ep-copy"><b>${ep.title}</b><small>第 ${ep.no} 集 · ${fmtDuration(ep.duration)}</small>${flag ? `<span class="ep-flag">${flag}</span>` : ''}</span>
      </button>`;
    }).join('');
    const listEl = $('#sheetList');
    listEl.scrollTop = 0;
  }

  function pickEpisode(colId, no) {
    const col = COL_BY_ID[colId];
    if (!col) return;
    const ep = col.eps.find((e) => e.no === Number(no));
    if (!ep) return;
    const wasPlayer = S.screen === 'player' && P.col && P.col.id === colId;
    S.sheet = null;
    $('#sheetRoot').hidden = true;
    if (wasPlayer) {
      loadPlayerEpisode(colId, ep.no, { initial: false });
    } else {
      navigate('#/player/' + colId + '/' + ep.no);
    }
  }

  /* ============================================================
     播放器
     ============================================================ */
  function adjacentEp(dir) {
    if (!P.col || !P.ep) return null;
    const sorted = P.col.eps.slice().sort((a, b) => a.no - b.no);
    const idx = sorted.findIndex((e) => e.no === P.ep.no);
    return sorted[idx + dir] || null;
  }

  function renderPlayerFeedback() {
    const fb = $('#plFeedback');
    if (P.state === 'normal') { fb.hidden = true; fb.innerHTML = ''; return; }
    fb.hidden = false;
    if (P.state === 'loading') {
      fb.innerHTML = '<span class="spinner"></span><span class="fb-title">视频加载中…</span>';
    } else if (P.state === 'buffering') {
      fb.innerHTML = '<div class="fb-buffer"><span class="spinner sm"></span><span>缓冲中…</span></div>';
    } else if (P.state === 'error') {
      fb.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/></svg><span class="fb-title">视频加载失败</span><span class="fb-sub">点击画面重试</span>`;
    }
  }

  function updatePlayerPlayState() {
    const scr = $('#screen-player');
    scr.classList.toggle('is-paused', !P.playing || P.state !== 'normal');
    const btn = $('#plPlay');
    const pausedOverlay = $('#plPaused');
    if (P.state === 'error') {
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/></svg>';
      btn.setAttribute('aria-label', '重试播放');
      pausedOverlay.hidden = true;
    } else if (P.playing) {
      btn.innerHTML = PAUSE_SVG;
      btn.setAttribute('aria-label', '暂停');
      pausedOverlay.hidden = true;
    } else {
      btn.innerHTML = PLAY_SVG;
      btn.setAttribute('aria-label', '播放');
      pausedOverlay.hidden = !(P.state === 'normal' || P.state === 'buffering');
    }
  }

  function updatePlayerProgress() {
    const pct = P.dur > 0 ? clamp((P.pos / P.dur) * 100, 0, 100) : 0;
    $('#plFill').style.width = pct + '%';
    $('#plKnob').style.left = pct + '%';
    $('#plCur').textContent = fmtClock(P.pos);
    $('#plDur').textContent = fmtClock(P.dur);
    const bar = $('#plBar');
    bar.setAttribute('aria-valuemax', String(P.dur || 0));
    bar.setAttribute('aria-valuenow', String(Math.min(P.pos, P.dur)));
    bar.setAttribute('aria-valuetext', fmtClock(P.pos) + ' / ' + fmtClock(P.dur));
  }

  function updatePlayerRemain() {
    const mins = Math.ceil(Math.max(0, S.remainingSec) / 60);
    $('#plRemain').textContent = mins > 0 ? '今日还剩 ' + mins + ' 分钟' : '今日时间已用完';
  }

  function renderPlayerChrome() {
    if (!P.col || !P.ep) return;
    $('#plBackdrop').style.backgroundImage = `url('${artUrl(P.col.art)}')`;
    const art = $('#plArt');
    art.src = artUrl(P.col.art);
    art.alt = P.col.title;
    $('#plColTitle').textContent = P.col.title;
    $('#plEpTitle').textContent = '第 ' + P.ep.no + ' 集 · ' + P.ep.title;
    const prev = adjacentEp(-1);
    const next = adjacentEp(1);
    $('#plPrev').disabled = !prev;
    $('#plNext').disabled = !next;
    $('#plPrev').setAttribute('aria-label', prev ? '上一集：第 ' + prev.no + ' 集' : '已经是第一集');
    $('#plNext').setAttribute('aria-label', next ? '下一集：第 ' + next.no + ' 集' : '已经是最后一集');
    updatePlayerPlayState();
    updatePlayerProgress();
    updatePlayerRemain();
    renderPlayerFeedback();
    updateProtoBar();
  }

  function clearPlayerTimers() {
    if (P.tickTimer) { clearInterval(P.tickTimer); P.tickTimer = null; }
    if (P.loadTimer) { clearTimeout(P.loadTimer); P.loadTimer = null; }
    if (P.resumeTimer) { clearTimeout(P.resumeTimer); P.resumeTimer = null; }
    if (P.hideTimer) { clearTimeout(P.hideTimer); P.hideTimer = null; }
  }

  function stopPlayer() {
    clearPlayerTimers();
    P.playing = false;
    P.seekDragging = false;
    const scr = $('#screen-player');
    if (scr) scr.classList.remove('controls-hidden');
    P.controlsVisible = true;
  }

  function startTick() {
    if (P.tickTimer) clearInterval(P.tickTimer);
    P.tickTimer = setInterval(playerTick, 1000);
  }

  function playerTick() {
    if (S.screen !== 'player' || !P.playing || P.state !== 'normal' || S.sheet || P.seekDragging) return;
    if (P.pos >= P.dur) { finishEpisode(); return; }
    P.pos += 1;
    S.remainingSec = Math.max(0, S.remainingSec - 1);
    S.sessionUsedSec += 1;
    updatePlayerProgress();
    updatePlayerRemain();
    if (P.pos - P.lastSavedAt >= 3) {
      P.lastSavedAt = P.pos;
      saveProgress(P.col.id, P.ep.no, P.pos, P.dur, false);
    }
    if (P.pos >= P.dur) { finishEpisode(); return; }
    if (S.remainingSec <= 0) { dailyEnd(); return; }
    if (S.sessionUsedSec >= S.onceLimitSec) { restEnd(); return; }
  }

  function showResumeHint(text) {
    const el = $('#plResumeToast');
    el.innerHTML = '<span aria-hidden="true">↺</span><span>' + text + '</span>';
    el.hidden = false;
    if (P.resumeTimer) clearTimeout(P.resumeTimer);
    P.resumeTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  function loadPlayerEpisode(colId, no, opts) {
    opts = opts || {};
    const col = COL_BY_ID[colId];
    if (!col) return;
    const ep = col.eps.find((e) => e.no === Number(no)) || col.eps[0];
    if (!ep) return;

    if (P.tickTimer) { clearInterval(P.tickTimer); P.tickTimer = null; }
    if (P.loadTimer) { clearTimeout(P.loadTimer); P.loadTimer = null; }
    if (P.resumeTimer) { clearTimeout(P.resumeTimer); P.resumeTimer = null; }

    P.col = col;
    P.ep = ep;
    const saved = getProg(col.id, ep.no);
    const canResume = saved && !saved.completed && saved.pos >= 3;
    P.pos = canResume ? Math.min(saved.pos, ep.duration - 2) : 0;
    P.dur = ep.duration;
    P.lastSavedAt = P.pos;
    P.playing = true;
    P.controlsVisible = true;
    P.seekDragging = false;
    $('#plResumeToast').hidden = true;
    $('#screen-player').classList.remove('controls-hidden');

    // 更新地址栏（不触发 hashchange，避免重进页面）
    const targetHash = '#/player/' + col.id + '/' + ep.no;
    if (location.hash.split('?')[0] !== targetHash) {
      try { history.replaceState(null, '', targetHash); } catch (err) { /* file:// 环境忽略 */ }
    }

    const wantState = opts.initial ? (S.playerState === 'buffering' || S.playerState === 'error' ? S.playerState : 'normal') : 'normal';
    if (opts.initial && (wantState === 'buffering' || wantState === 'error')) {
      P.state = wantState;
      P.playing = false;
      renderPlayerChrome();
      bumpControls();
      return;
    }

    // 正常播放：先展示短暂加载，再进入播放
    P.state = 'loading';
    P.playing = true;
    renderPlayerChrome();
    bumpControls();
    const resumePos = P.pos;
    P.loadTimer = setTimeout(() => {
      if (S.screen !== 'player' || P.ep !== ep) return;
      P.state = 'normal';
      P.playing = true;
      renderPlayerFeedback();
      updatePlayerPlayState();
      startTick();
      bumpControls();
      if (resumePos >= 3) showResumeHint('已从上次位置 ' + fmtDuration(resumePos) + ' 继续');
    }, 520);
  }

  function setupPlayer(colId, no, qState) {
    clearPlayerTimers();
    S.playerState = (qState === 'error' || qState === 'buffering') ? qState : 'normal';
    const scr = $('#screen-player');
    scr.classList.remove('controls-hidden');
    loadPlayerEpisode(colId, no, { initial: true });
  }

  function bumpControls() {
    if (S.screen !== 'player' || !P.ep) return;
    P.controlsVisible = true;
    $('#screen-player').classList.remove('controls-hidden');
    if (P.hideTimer) clearTimeout(P.hideTimer);
    P.hideTimer = setTimeout(() => {
      if (S.screen === 'player' && !S.sheet && P.state === 'normal') {
        P.controlsVisible = false;
        $('#screen-player').classList.add('controls-hidden');
      }
    }, 3000);
  }

  function togglePlay() {
    if (S.screen !== 'player' || !P.ep) return;
    if (P.state === 'error') { retryPlayer(); return; }
    if (P.state === 'loading' || P.state === 'buffering') return;
    P.playing = !P.playing;
    if (!P.playing) saveProgress(P.col.id, P.ep.no, P.pos, P.dur, false);
    updatePlayerPlayState();
    bumpControls();
  }

  function retryPlayer() {
    if (!P.ep) return;
    P.state = 'loading';
    P.playing = true;
    P.controlsVisible = true;
    $('#screen-player').classList.remove('controls-hidden');
    renderPlayerFeedback();
    updatePlayerPlayState();
    if (P.loadTimer) clearTimeout(P.loadTimer);
    P.loadTimer = setTimeout(() => {
      if (S.screen !== 'player') return;
      P.state = 'normal';
      P.playing = true;
      P.lastSavedAt = P.pos;
      renderPlayerFeedback();
      updatePlayerPlayState();
      startTick();
      bumpControls();
      showToast('已经重新加载好啦', { at: 'player', duration: 1800 });
    }, 700);
  }

  function setPlayerState(st) {
    if (S.screen !== 'player' || !P.ep) return;
    if (P.loadTimer) { clearTimeout(P.loadTimer); P.loadTimer = null; }
    if (P.tickTimer) { clearInterval(P.tickTimer); P.tickTimer = null; }
    P.controlsVisible = true;
    $('#screen-player').classList.remove('controls-hidden');
    if (st === 'normal') {
      P.state = 'loading';
      P.playing = true;
      renderPlayerFeedback();
      updatePlayerPlayState();
      bumpControls();
      P.loadTimer = setTimeout(() => {
        if (S.screen !== 'player') return;
        P.state = 'normal';
        P.playing = true;
        P.lastSavedAt = P.pos;
        renderPlayerFeedback();
        updatePlayerPlayState();
        startTick();
        bumpControls();
      }, 620);
    } else if (st === 'buffering') {
      P.state = 'buffering';
      P.playing = false;
      renderPlayerFeedback();
      updatePlayerPlayState();
      bumpControls();
    } else if (st === 'error') {
      P.state = 'error';
      P.playing = false;
      renderPlayerFeedback();
      updatePlayerPlayState();
      bumpControls();
    }
  }

  function switchEpisode(dir) {
    const ep = adjacentEp(dir);
    if (!ep) return;
    loadPlayerEpisode(P.col.id, ep.no, { initial: false });
  }

  function finishEpisode() {
    if (!P.col || !P.ep) return;
    if (P.tickTimer) { clearInterval(P.tickTimer); P.tickTimer = null; }
    P.pos = P.dur;
    P.playing = false;
    saveProgress(P.col.id, P.ep.no, P.dur, P.dur, true);
    updatePlayerProgress();
    updatePlayerPlayState();
    if (S.remainingSec <= 0) { dailyEnd(); return; }
    if (S.sessionUsedSec >= S.onceLimitSec) { restEnd(); return; }
    const next = adjacentEp(1);
    if (S.autoNext && next) {
      loadPlayerEpisode(P.col.id, next.no, { initial: false });
      showToast('自动播放下一集：第 ' + next.no + ' 集 · ' + next.title, { at: 'player', duration: 2600 });
    } else {
      stopPlayer();
      navigate('#/end/done');
    }
  }

  function dailyEnd() {
    if (P.col && P.ep) saveProgress(P.col.id, P.ep.no, P.pos, P.dur, false);
    S.dailyLocked = true;
    S.remainingSec = 0;
    S.homeState = 'daily';
    stopPlayer();
    navigate('#/end/daily');
  }
  function restEnd() {
    if (P.col && P.ep) saveProgress(P.col.id, P.ep.no, P.pos, P.dur, false);
    S.sessionUsedSec = 0;
    stopPlayer();
    navigate('#/end/rest');
  }

  function seekFromClientX(clientX) {
    const bar = $('#plBar');
    const rect = bar.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    P.pos = Math.round(ratio * P.dur);
    if (P.pos >= P.dur) P.pos = Math.max(0, P.dur - 1);
    P.lastSavedAt = P.pos;
    updatePlayerProgress();
  }

  /* ============================================================
     生日引导
     ============================================================ */
  function normalizeBirth() {
    const b = S.birth;
    b.y = clamp(b.y, AGE_YEARS[0], AGE_YEARS[AGE_YEARS.length - 1]);
    b.m = clamp(b.m, 1, 12);
    const dim = daysInMonth(b.y, b.m);
    b.d = ((b.d - 1) % dim + dim) % dim + 1;
  }

  function renderBirthday() {
    const b = S.birth;
    normalizeBirth();
    const dim = daysInMonth(b.y, b.m);
    const yIdx = AGE_YEARS.indexOf(b.y);
    const yPrev = AGE_YEARS[clamp(yIdx - 1, 0, AGE_YEARS.length - 1)];
    const yNext = AGE_YEARS[clamp(yIdx + 1, 0, AGE_YEARS.length - 1)];
    $('#byPrev').textContent = yPrev; $('#byCur').textContent = b.y; $('#byNext').textContent = yNext;
    $('#bmPrev').textContent = ((b.m - 2 + 12) % 12) + 1; $('#bmCur').textContent = b.m; $('#bmNext').textContent = (b.m % 12) + 1;
    $('#bdPrev').textContent = ((b.d - 2 + dim) % dim) + 1; $('#bdCur').textContent = b.d; $('#bdNext').textContent = (b.d % dim) + 1;
    const profile = profileOf(b);
    $('#birthPreview').textContent = profile.ageText + ' · ' + profile.zone + '分区 · 每天最多 ' + (profile.dailySec / 60) + ' 分钟 · 单次 ' + (profile.onceSec / 60) + ' 分钟';
    const btn = $('#birthSubmit');
    btn.disabled = S.birthBusy;
    btn.textContent = S.birthBusy ? '正在保存…' : '确定，开始看动画';
  }

  function stepBirth(unit, delta) {
    if (S.birthBusy) return;
    const b = S.birth;
    if (unit === 'y') {
      b.y = clamp(b.y + delta, AGE_YEARS[0], AGE_YEARS[AGE_YEARS.length - 1]);
    } else if (unit === 'm') {
      const next = b.m + delta;
      if (next < 1) {
        if (b.y > AGE_YEARS[0]) { b.y -= 1; b.m = 12; }
      } else if (next > 12) {
        if (b.y < AGE_YEARS[AGE_YEARS.length - 1]) { b.y += 1; b.m = 1; }
      } else {
        b.m = next;
      }
    } else if (unit === 'd') {
      b.d += delta;
    }
    normalizeBirth();
    renderBirthday();
  }

  function submitBirthday() {
    if (S.birthBusy) return;
    S.birthBusy = true;
    renderBirthday();
    setTimeout(() => {
      const profile = profileOf(S.birth);
      S.profile = profile;
      S.dailyLimitSec = profile.dailySec;
      S.onceLimitSec = profile.onceSec;
      S.remainingSec = Math.max(0, profile.dailySec - Math.min(4 * 60, profile.dailySec));
      S.sessionUsedSec = 0;
      S.dailyLocked = false;
      S.homeState = 'normal';
      S.homePage = 1;
      S.birthBusy = false;
      navigate('#/home');
      showToast('欢迎回来，宝贝！' + profile.ageText + ' · ' + profile.zone + '分区');
    }, 560);
  }

  /* ============================================================
     家长门禁
     ============================================================ */
  function resetPin() {
    S.pin = '';
    S.pinBusy = false;
    S.pinSuccess = false;
  }

  function renderPin() {
    const card = $('#pinCard');
    if (S.pinSuccess) {
      card.innerHTML = `<div class="pin-success">
        <div class="pin-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17.5 19.5 7.5"/></svg></div>
        <h2>家长验证通过</h2>
        <p>这里是宝宝端原型的边界。家长中心、观看规则设置与管理后台不在本次改造范围内，保持现有实现不变。</p>
        <button class="cta-btn" data-action="go-home" data-page="1">返回宝宝首页</button>
        <button class="pin-link soft" data-action="pin-retry" style="text-decoration:underline">换一个密码重新看看</button>
      </div>`;
      return;
    }
    const dots = Array.from({ length: 6 }, (_, i) => `<span class="pin-dot ${i < S.pin.length ? 'on' : ''}"></span>`).join('');
    const key = (k, label, cls, extra) => `<button class="pin-key ${cls || ''}" data-action="pin-key" data-key="${k}" ${extra || ''}>${label}</button>`;
    const delSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5-6 5-6Z"/><path d="M12.5 9.5l5 5m0-5-5 5"/></svg>';
    card.innerHTML = `
      <div class="pin-lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.5" fill="currentColor" stroke="none"/></svg></div>
      <h1>请输入访问密码</h1>
      <p class="pin-desc">家长设置仅限大人进入，输入访问密码后才能查看与操作</p>
      <div class="pin-demo-hint">${S.pinBusy ? '正在验证…' : '原型演示：输入任意 6 位数字'}</div>
      <div class="pin-dots" aria-label="已输入 ${S.pin.length} 位">${dots}</div>
      <div class="pin-pad">
        ${key('1', '1')}${key('2', '2')}${key('3', '3')}
        ${key('4', '4')}${key('5', '5')}${key('6', '6')}
        ${key('7', '7')}${key('8', '8')}${key('9', '9')}
        ${key('blank', '', 'blank', 'tabindex="-1" aria-hidden="true"')}${key('0', '0')}${key('del', delSvg, 'soft', 'aria-label="删除一位"')}
      </div>
      <button class="pin-link" data-action="pin-forgot">忘记密码？用后台授权密钥重设</button>
      <button class="pin-link soft" data-action="go-home" data-page="1">返回儿童端</button>`;
  }

  function pinPress(k) {
    if (S.pinBusy || S.pinSuccess) return;
    if (k === 'del') S.pin = S.pin.slice(0, -1);
    else if (k === 'blank') return;
    else if (S.pin.length < 6) S.pin += k;
    renderPin();
    if (S.pin.length === 6) verifyPin();
  }

  function verifyPin() {
    if (S.pinBusy) return;
    S.pinBusy = true;
    renderPin();
    setTimeout(() => {
      S.pinBusy = false;
      S.pinSuccess = true;
      renderPin();
      updateProtoBar();
    }, 520);
  }

  /* ============================================================
     结束页
     ============================================================ */
  const END_META = {
    rest: {
      art: 'moon',
      title: '眼睛休息时间到啦',
      desc: '看了好多有趣的故事啦！现在起来走一走、喝点水，等会儿再来玩吧。',
      btn: '好呀，回到首页',
      mini: '单次最多看 10 分钟，保护小眼睛',
    },
    daily: {
      art: 'star',
      title: '今天看完啦',
      desc: '今天的动画时间用完啦，明天再来一起玩吧。',
      btn: '好呀，回到首页',
      mini: '今天已经好好休息啦，明天见',
    },
    done: {
      art: 'palette',
      title: '这个故事看完啦',
      desc: '真棒！今天又认识了好多新朋友，明天再来听新故事吧。',
      btn: '回到首页',
      mini: '',
    },
  };

  function renderEnd() {
    const type = END_META[S.endType] ? S.endType : 'rest';
    const meta = END_META[type];
    const scr = $('#screen-end');
    scr.dataset.type = type;
    $('#endArt').src = artUrl(meta.art);
    $('#endArt').alt = '';
    $('#endTitle').textContent = meta.title;
    $('#endDesc').textContent = meta.desc;
    $('#endBtn').textContent = meta.btn;
    let mini = meta.mini;
    if (type === 'done') {
      const usedMin = Math.max(0, Math.round((S.dailyLimitSec - S.remainingSec) / 60));
      mini = usedMin > 0 ? '今天已经看了 ' + usedMin + ' 分钟，记得休息一下' : '明天再来听新故事吧';
    }
    $('#endMini').textContent = mini;
    updateProtoBar();
  }

  function endHome() {
    if (S.endType === 'daily') {
      S.dailyLocked = true;
      S.homeState = 'daily';
      S.homePage = 1;
    } else {
      S.sessionUsedSec = 0;
      S.homeState = S.dailyLocked ? 'daily' : 'normal';
      S.homePage = 1;
    }
    navigate(S.homeState === 'daily' ? '#/home?state=daily' : '#/home');
  }

  /* ============================================================
     路由与页面切换
     ============================================================ */
  function navigate(hash) {
    if (location.hash === hash) renderRoute();
    else location.hash = hash;
  }

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '') || 'home';
    const qi = raw.indexOf('?');
    const path = qi >= 0 ? raw.slice(0, qi) : raw;
    const qs = qi >= 0 ? raw.slice(qi + 1) : '';
    return { seg: path.split('/').filter(Boolean).map((s) => decodeURIComponent(s)), q: new URLSearchParams(qs) };
  }

  function showScreen(name) {
    $$('.screen', stage).forEach((el) => el.classList.toggle('is-active', el.dataset.screen === name));
  }

  function closeSheetSilent() {
    S.sheet = null;
    const root = $('#sheetRoot');
    if (root) root.hidden = true;
  }

  function applyHomeStateParam(st) {
    if (st === 'daily') {
      S.dailyLocked = true;
      S.remainingSec = 0;
      S.homeState = 'daily';
    } else if (st === 'normal') {
      S.dailyLocked = false;
      if (S.remainingSec <= 0) S.remainingSec = Math.max(0, S.dailyLimitSec - 4 * 60);
      S.homeState = 'normal';
    } else if (st === 'loading' || st === 'error' || st === 'empty') {
      S.homeState = st;
    }
  }

  function renderRoute() {
    const { seg, q } = parseHash();
    const route = seg[0] || 'home';
    const prevScreen = lastScreen;
    const qState = q.get('state');

    if (prevScreen === 'player' && route !== 'player') {
      if (P.col && P.ep && P.state === 'normal' && P.playing) saveProgress(P.col.id, P.ep.no, P.pos, P.dur, false);
      stopPlayer();
    }
    closeSheetSilent();
    S.homePopover = false;

    if (route === 'home') {
      S.screen = 'home';
      S.homePage = clamp(Number(seg[1] || 1), 1, 3);
      if (qState && ['normal', 'loading', 'error', 'empty', 'daily'].includes(qState)) {
        applyHomeStateParam(qState);
      } else {
        S.homeState = S.dailyLocked ? 'daily' : 'normal';
      }
      if (S.homeState === 'daily') S.homePage = 1;
      showScreen('home');
      renderHome();
    } else if (route === 'category' || route === 'favorites') {
      S.screen = 'category';
      S.category = route === 'favorites' ? 'favorites' : (CATS[seg[1]] && seg[1] !== 'favorites' ? seg[1] : 'habit');
      showScreen('category');
      renderCategory();
    } else if (route === 'collection') {
      if (S.dailyLocked) { location.replace('#/end/daily'); return; }
      const id = COL_BY_ID[seg[1]] ? seg[1] : 'tiger';
      S.col = id;
      S.screen = 'collection';
      showScreen('collection');
      renderCollection();
    } else if (route === 'player') {
      if (S.dailyLocked) { location.replace('#/end/daily'); return; }
      const colId = COL_BY_ID[seg[1]] ? seg[1] : 'tiger';
      const col = COL_BY_ID[colId];
      let no = Number(seg[2]);
      if (!col.eps.some((e) => e.no === no)) no = col.eps[0].no;
      if (prevScreen !== 'player') S.sessionUsedSec = 0;
      S.screen = 'player';
      showScreen('player');
      setupPlayer(colId, no, qState);
    } else if (route === 'birthday') {
      S.screen = 'birthday';
      S.birthBusy = false;
      showScreen('birthday');
      renderBirthday();
      updateProtoBar();
    } else if (route === 'parent') {
      S.screen = 'parent';
      resetPin();
      showScreen('parent');
      renderPin();
      updateProtoBar();
    } else if (route === 'end') {
      S.screen = 'end';
      S.endType = ['rest', 'daily', 'done'].includes(seg[1]) ? seg[1] : 'rest';
      showScreen('end');
      renderEnd();
    } else {
      location.replace('#/home');
      return;
    }
    lastScreen = S.screen;
  }

  function goHome(page) {
    const p = clamp(Number(page) || 1, 1, 3);
    S.homePopover = false;
    if (S.dailyLocked) {
      S.homePage = 1;
      S.homeState = 'daily';
      navigate('#/home?state=daily');
    } else {
      S.homePage = p;
      S.homeState = 'normal';
      navigate(p === 1 ? '#/home' : '#/home/' + p);
    }
  }

  /* ============================================================
     原型目录 / 导航条
     ============================================================ */
  const PROTO_SEQ = [
    { hash: '#/home', label: '首页 · 分类（参考图）' },
    { hash: '#/home/2', label: '首页 · 接着看' },
    { hash: '#/home/3', label: '首页 · 我的收藏' },
    { hash: '#/category/habit', label: '分类 · 好习惯' },
    { hash: '#/collection/tiger', label: '合集 · 小老虎丹尼尔' },
    { hash: '#/player/tiger/3', label: '播放 · 第 3 集' },
    { hash: '#/favorites', label: '我的收藏' },
    { hash: '#/birthday', label: '首启 · 生日引导' },
    { hash: '#/end/rest', label: '结束页 · 单次到点' },
    { hash: '#/end/daily', label: '结束页 · 今日到点' },
    { hash: '#/end/done', label: '结束页 · 看完啦' },
    { hash: '#/parent', label: '家长门禁' },
  ];

  function currentBaseHash() {
    return location.hash.split('?')[0] || '#/home';
  }

  function whereLabel() {
    if (S.screen === 'home') {
      if (S.homeState === 'normal') return '首页 · ' + HOME_PAGES[S.homePage] + (S.homePage === 1 ? '（参考图）' : '');
      if (S.homeState === 'loading') return '首页 · 加载中';
      if (S.homeState === 'error') return '首页 · 加载失败';
      if (S.homeState === 'empty') return '首页 · 暂无内容';
      if (S.homeState === 'daily') return '首页 · 今日时间用完';
    }
    if (S.screen === 'category') return (S.category === 'favorites' ? '我的收藏' : '分类 · ' + CATS[S.category].name);
    if (S.screen === 'collection') return '合集 · ' + (COL_BY_ID[S.col] ? COL_BY_ID[S.col].title : '');
    if (S.screen === 'player') return '播放 · 第 ' + (P.ep ? P.ep.no : '') + ' 集' + (P.state === 'buffering' ? '（缓冲中）' : P.state === 'error' ? '（加载失败）' : '');
    if (S.screen === 'birthday') return '首启 · 生日引导';
    if (S.screen === 'parent') return S.pinSuccess ? '家长门禁 · 验证通过' : '家长门禁';
    if (S.screen === 'end') return '结束页 · ' + (S.endType === 'rest' ? '单次到点' : S.endType === 'daily' ? '今日到点' : '看完啦');
    return 'BabyVideo 宝宝端';
  }

  function updateProtoBar() {
    const where = $('#pbWhere');
    if (where) where.textContent = whereLabel();
    const drawer = $('#protoDrawer');
    if (!drawer || drawer.hidden) return;
    $$('[data-proto]', drawer).forEach((chip) => {
      const act = chip.dataset.proto;
      let on = false;
      if (act === 'go') on = S.screen !== 'home' && currentBaseHash() === chip.dataset.hash;
      if (act === 'home-page') on = S.screen === 'home' && S.homeState === 'normal' && Number(chip.dataset.page) === S.homePage;
      if (act === 'home-state') on = S.screen === 'home' && S.homeState === chip.dataset.state;
      if (act === 'player-state') on = S.screen === 'player' && P.state === chip.dataset.state;
      chip.classList.toggle('on', on);
    });
  }

  function openDrawer() {
    const d = $('#protoDrawer');
    d.hidden = false;
    $('#pbNavBtn').textContent = '收起目录';
    updateProtoBar();
  }
  function closeDrawer() {
    const d = $('#protoDrawer');
    d.hidden = true;
    $('#pbNavBtn').textContent = '原型目录';
  }
  function toggleDrawer() {
    if ($('#protoDrawer').hidden) openDrawer(); else closeDrawer();
  }

  function demoHomePage(page) {
    S.dailyLocked = false;
    S.homeState = 'normal';
    S.homePopover = false;
    if (S.remainingSec <= 0) S.remainingSec = Math.max(0, S.dailyLimitSec - 4 * 60);
    page = clamp(Number(page) || 1, 1, 3);
    S.homePage = page;
    closeDrawer();
    navigate(page === 1 ? '#/home?state=normal' : '#/home/' + page + '?state=normal');
  }

  function demoHomeState(st) {
    closeDrawer();
    navigate('#/home?state=' + st);
  }

  function demoPlayerState(st) {
    closeDrawer();
    if (S.screen === 'player') setPlayerState(st);
    else navigate('#/player/tiger/3?state=' + st);
  }

  function resetDemo() {
    const drawerOpen = !$('#protoDrawer').hidden;
    S = freshState();
    P.col = null; P.ep = null; P.pos = 0; P.dur = 0; P.playing = false; P.state = 'normal';
    stopPlayer();
    closeSheetSilent();
    closeDrawer();
    renderHotBase();
    lastScreen = null;
    const target = '#/home?state=normal';
    if (location.hash === target) renderRoute(); else location.hash = target;
    showToast('演示数据已重置', { at: 'top', duration: 1800 });
    if (drawerOpen) { /* 保持关闭，让首页完整呈现 */ }
  }

  function toggleImmersive() {
    const on = !document.body.classList.contains('immersive');
    document.body.classList.toggle('immersive', on);
    $('#pbImm').textContent = on ? '退出沉浸' : '沉浸演示';
    fitStage();
    $$('.immersive-tip').forEach((n) => n.remove());
    if (on) {
      const tip = document.createElement('div');
      tip.className = 'immersive-tip';
      tip.textContent = '沉浸演示中 · 按 Esc 或 F 退出';
      document.body.appendChild(tip);
      setTimeout(() => tip.remove(), 2400);
    }
    if (on) closeDrawer();
  }

  function fitStage() {
    const immersive = document.body.classList.contains('immersive');
    const barH = immersive ? 0 : 46;
    const padX = immersive ? 0 : 24;
    const padY = immersive ? 0 : 22;
    const availW = Math.max(320, window.innerWidth - padX * 2);
    const availH = Math.max(240, window.innerHeight - barH - padY);
    const scale = Math.min(availW / 1536, availH / 1024);
    const holder = $('#stageHolder');
    holder.style.width = (1536 * scale) + 'px';
    holder.style.height = (1024 * scale) + 'px';
    stage.style.transform = 'scale(' + scale + ')';
  }

  /* ============================================================
     事件：舞台内统一委托
     ============================================================ */
  function onStageClick(e) {
    const t = e.target.closest('[data-action]');
    if (!t || !stage.contains(t)) {
      // 点击气泡外部关闭时间气泡
      if (S.homePopover && S.screen === 'home' && !e.target.closest('#homePopover') && !e.target.closest('#hotBanner')) {
        S.homePopover = false;
        renderPopover();
      }
      return;
    }
    const a = t.dataset.action;
    switch (a) {
      case 'go-home':
        goHome(Number(t.dataset.page) || 1);
        break;
      case 'open-parent':
        navigate('#/parent');
        break;
      case 'open-cat': {
        const cat = t.dataset.cat;
        if (cat === 'favorites') navigate('#/favorites');
        else navigate('#/category/' + cat);
        break;
      }
      case 'home-dot':
        goHome(Number(t.dataset.page));
        break;
      case 'home-banner':
        if (S.homeState === 'normal' || S.homeState === 'daily') {
          S.homePopover = !S.homePopover;
          renderPopover();
        }
        break;
      case 'close-pop':
        S.homePopover = false;
        renderPopover();
        break;
      case 'lock-ok':
        showToast('明天再来一起看动画吧');
        break;
      case 'home-reload':
        if (S.homeState === 'loading') break;
        S.homeState = 'loading';
        S.homePopover = false;
        renderHome();
        setTimeout(() => {
          if (S.screen === 'home' && S.homeState === 'loading') {
            S.homeState = S.dailyLocked ? 'daily' : 'normal';
            renderHome();
            showToast('内容加载好啦');
          }
        }, 900);
        break;
      case 'open-col':
        navigate('#/collection/' + t.dataset.col);
        break;
      case 'toggle-fav':
        toggleFavorite(S.col);
        break;
      case 'col-cta': {
        const c = COL_BY_ID[S.col];
        if (!c) break;
        const r = resumeOf(c);
        const target = r ? r.ep : c.eps[0];
        navigate('#/player/' + c.id + '/' + target.no);
        break;
      }
      case 'open-sheet':
        if (S.screen === 'collection') openSheet(S.col);
        break;
      case 'pick-ep':
        pickEpisode(t.dataset.col, Number(t.dataset.no));
        break;
      case 'sheet-tab':
        if (S.sheet) {
          S.sheet.tab = Number(t.dataset.tab);
          renderSheet();
        }
        break;
      case 'close-sheet':
        closeSheet();
        break;
      case 'player-surface': {
        if (S.screen !== 'player' || S.sheet) break;
        if (!P.controlsVisible) { bumpControls(); break; }
        if (P.state === 'error') { retryPlayer(); bumpControls(); break; }
        togglePlay();
        break;
      }
      case 'player-back':
        if (P.col) navigate('#/collection/' + P.col.id);
        break;
      case 'pl-toggle':
        togglePlay();
        break;
      case 'pl-prev':
        if (P.controlsVisible) switchEpisode(-1);
        break;
      case 'pl-next':
        if (P.controlsVisible) switchEpisode(1);
        break;
      case 'pl-pick':
        if (S.screen === 'player' && P.col) openSheet(P.col.id);
        break;
      case 'pl-seek':
        bumpControls();
        break;
      case 'birth-step':
        stepBirth(t.dataset.unit, Number(t.dataset.delta));
        break;
      case 'birth-submit':
        submitBirthday();
        break;
      case 'pin-key':
        pinPress(t.dataset.key);
        break;
      case 'pin-forgot':
        showToast('原型演示：输入任意 6 位数字即可进入');
        break;
      case 'pin-retry':
        resetPin();
        renderPin();
        updateProtoBar();
        break;
      case 'end-home':
        endHome();
        break;
      default:
        break;
    }
  }

  /* 点击抽屉/导航条外部时收起抽屉 */
  function onDocClick(e) {
    const drawer = $('#protoDrawer');
    if (drawer.hidden) return;
    if (e.target.closest('#protoDrawer') || e.target.closest('#pbNavBtn') || e.target.closest('#pbWhere')) return;
    closeDrawer();
  }

  /* 原型目录动作 */
  function onDrawerClick(e) {
    const b = e.target.closest('[data-proto]');
    if (!b) return;
    const act = b.dataset.proto;
    if (act === 'go') { closeDrawer(); navigate(b.dataset.hash); }
    else if (act === 'home-page') demoHomePage(Number(b.dataset.page));
    else if (act === 'home-state') demoHomeState(b.dataset.state);
    else if (act === 'player-state') demoPlayerState(b.dataset.state);
    else if (act === 'player-finish') {
      closeDrawer();
      if (S.screen === 'player' && P.ep) { if (P.state !== 'normal') { P.state = 'normal'; P.playing = true; } finishEpisode(); }
      else navigate('#/end/done');
    } else if (act === 'player-rest') {
      closeDrawer();
      if (S.screen === 'player' && P.ep) restEnd(); else navigate('#/end/rest');
    } else if (act === 'reset') resetDemo();
    else if (act === 'toggle-imm') { closeDrawer(); toggleImmersive(); }
  }

  function cycleProto(dir) {
    const cur = currentBaseHash();
    let idx = PROTO_SEQ.findIndex((x) => x.hash === cur);
    if (idx < 0) {
      if (S.screen === 'category') idx = 4;
      else if (S.screen === 'collection') idx = 5;
      else idx = 0;
    }
    const next = (idx + dir + PROTO_SEQ.length) % PROTO_SEQ.length;
    closeDrawer();
    // 离开播放器前保留进度（renderRoute 会处理）
    navigate(PROTO_SEQ[next].hash);
    if (PROTO_SEQ[next].hash === '#/home') { S.dailyLocked = false; S.homeState = 'normal'; if (S.remainingSec <= 0) S.remainingSec = Math.max(0, S.dailyLimitSec - 4 * 60); }
  }

  function onKeyDown(e) {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const typing = /INPUT|TEXTAREA|SELECT/.test(tag);
    if (e.key === 'Escape') {
      if (S.sheet) { closeSheet(); return; }
      if (!$('#protoDrawer').hidden) { closeDrawer(); return; }
      if (document.body.classList.contains('immersive')) { toggleImmersive(); return; }
      if (S.homePopover) { S.homePopover = false; renderPopover(); return; }
      return;
    }
    if (typing) return;
    if (e.code === 'Space' && S.screen === 'player' && !S.sheet) {
      e.preventDefault();
      togglePlay();
      bumpControls();
      return;
    }
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggleImmersive();
      return;
    }
    if (S.screen === 'player' && !S.sheet && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const bar = $('#plBar');
      if (document.activeElement === bar) {
        e.preventDefault();
        const delta = e.key === 'ArrowLeft' ? -5 : 5;
        P.pos = clamp(P.pos + delta, 0, Math.max(0, P.dur - 1));
        updatePlayerProgress();
        bumpControls();
      }
    }
  }

  /* ---------------- 初始化 ---------------- */
  function bind() {
    stage.addEventListener('click', onStageClick);
    document.addEventListener('click', onDocClick);
    $('#protoDrawer').addEventListener('click', onDrawerClick);
    $('#pbNavBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleDrawer(); });
    $('#pbWhere').addEventListener('click', (e) => { e.stopPropagation(); toggleDrawer(); });
    $('#pbPrev').addEventListener('click', () => cycleProto(-1));
    $('#pbNext').addEventListener('click', () => cycleProto(1));
    $('#pbImm').addEventListener('click', toggleImmersive);
    window.addEventListener('resize', fitStage);
    window.addEventListener('hashchange', renderRoute);
    document.addEventListener('keydown', onKeyDown);

    // 播放器：鼠标移动 / 触摸唤出控制栏
    const player = $('#screen-player');
    player.addEventListener('pointermove', () => { if (S.screen === 'player') bumpControls(); });
    player.addEventListener('pointerdown', () => { if (S.screen === 'player') bumpControls(); });

    // 进度条拖动
    const bar = $('#plBar');
    bar.addEventListener('pointerdown', (e) => {
      if (S.screen !== 'player' || P.state === 'error' || P.state === 'loading') return;
      e.preventDefault();
      e.stopPropagation();
      P.seekDragging = true;
      if (bar.setPointerCapture) { try { bar.setPointerCapture(e.pointerId); } catch (err) {} }
      seekFromClientX(e.clientX);
      bumpControls();
    });
    bar.addEventListener('pointermove', (e) => {
      if (!P.seekDragging) return;
      e.preventDefault();
      seekFromClientX(e.clientX);
    });
    const endSeek = () => {
      if (!P.seekDragging) return;
      P.seekDragging = false;
      if (P.col && P.ep) saveProgress(P.col.id, P.ep.no, P.pos, P.dur, false);
      bumpControls();
    };
    bar.addEventListener('pointerup', endSeek);
    bar.addEventListener('pointercancel', endSeek);
    bar.addEventListener('click', (e) => e.stopPropagation());
  }

  function init() {
    renderHotBase();
    bind();
    fitStage();
    if (!location.hash || location.hash === '#') {
      history.replaceState(null, '', '#/home');
    }
    renderRoute();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
