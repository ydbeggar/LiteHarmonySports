'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MAIN = path.join(ROOT, 'entry', 'src', 'main', 'js', 'MainAbility');
const COMMON = path.join(MAIN, 'common');
const FIXTURES = path.join(__dirname, 'fixtures');
const storageData = {};
const fileData = { dirs: {}, files: {} };
const fetchCalls = [];
const brightnessMock = { calls: [], keep: null };
let deviceInfo = { windowWidth: 408, windowHeight: 480, screenShape: 'rect', model: 'FIT 5 Pro', apiVersion: 23 };
let fetchHandler = function (options) {
  options.success({ code: 200, data: '' });
};

function setFIT() {
  deviceInfo = { windowWidth: 408, windowHeight: 480, screenShape: 'rect', model: 'FIT 5 Pro', apiVersion: 23 };
}
function setROUND(w, h, model) {
  const width = w || 466;
  const height = h || 466;
  deviceInfo = {
    windowWidth: width, windowHeight: height,
    screenShape: width === height ? 'circle' : 'rect',
    model: model || 'HUAWEI WATCH GT 6', apiVersion: 23
  };
}
function clearStorage() {
  Object.keys(storageData).forEach(function (k) { delete storageData[k]; });
  /* 只清文件、保留目录：真机上 internal://app/sp 目录建好后不会消失（fsq.dirOk 会话内也只建一次）。 */
  Object.keys(fileData.files).forEach(function (k) { delete fileData.files[k]; });
}
function resetEnv() {
  clearStorage();
  if (typeof Store !== 'undefined' && Store.clearMemDetail) {
    Store.clearMemDetail();
  }
  fetchCalls.length = 0;
  setFIT();
  brightnessMock.calls.length = 0;
  brightnessMock.keep = null;
  mocks['@system.router'].history.length = 0;
}

const mocks = {
  '@system.device': {
    getInfo(options) { options.success(deviceInfo); }
  },
  '@system.brightness': {
    setKeepScreenOn(options) {
      brightnessMock.calls.push(options && options.keepScreenOn);
      brightnessMock.keep = options && options.keepScreenOn;
      if (options && options.success) {
        options.success();
      }
    }
  },
  /* @system.storage 按 LiteWearable 真机限制模拟：key [0-9a-z_.]{1,32}、
     字符串值 <128 字节、总条目 ≤50 —— v1.0.0 的大 JSON 写失败就是被这几条拦下的。 */
  '@system.storage': {
    get(options) {
      const value = Object.prototype.hasOwnProperty.call(storageData, options.key)
        ? storageData[options.key] : options.default;
      options.success(value);
    },
    set(options) {
      const key = String(options.key || '');
      const value = String(options.value === undefined ? '' : options.value);
      if (!/^[0-9a-z_.]{1,32}$/.test(key) || Buffer.byteLength(value, 'utf8') >= 128 ||
          (!Object.prototype.hasOwnProperty.call(storageData, key) && Object.keys(storageData).length >= 50)) {
        if (options.fail) {
          options.fail('storage limit', 1);
        }
        return;
      }
      storageData[key] = value;
      options.success();
    },
    delete(options) {
      delete storageData[options.key];
      if (options.success) {
        options.success();
      }
    }
  },
  /* @system.file 小文件模拟：readText 单次 ≤4000 字节（超限 302）、文件不存在 301、
     写入前目录必须已 mkdir；readText success 回调形如 {text}。 */
  '@system.file': {
    mkdir(options) {
      const uri = String(options.uri || '');
      const parent = uri.substring(0, uri.lastIndexOf('/'));
      if (!options.recursive || fileData.dirs[parent] || parent.indexOf('internal://app') === 0) {
        fileData.dirs[uri] = true;
        if (options.success) {
          options.success();
        }
      } else if (options.fail) {
        options.fail('no parent', 301);
      }
    },
    writeText(options) {
      const uri = String(options.uri || '');
      const dir = uri.substring(0, uri.lastIndexOf('/'));
      if (!fileData.dirs[dir]) {
        if (options.fail) {
          options.fail('not found', 301);
        }
        return;
      }
      const prev = Object.prototype.hasOwnProperty.call(fileData.files, uri) ? fileData.files[uri] : '';
      fileData.files[uri] = options.append ? prev + String(options.text) : String(options.text);
      if (options.success) {
        options.success();
      }
    },
    readText(options) {
      const uri = String(options.uri || '');
      if (!Object.prototype.hasOwnProperty.call(fileData.files, uri)) {
        if (options.fail) {
          options.fail('not found', 301);
        }
        return;
      }
      const buf = Buffer.from(fileData.files[uri], 'utf8');
      const limit = options.length || 4096;
      if (buf.length > 4000 || limit > 4096) {
        if (options.fail) {
          options.fail('too large', 302);
        }
        return;
      }
      if (options.success) {
        options.success({ text: buf.toString('utf8') });
      }
    }
  },
  '@system.fetch': {
    fetch(options) {
      fetchCalls.push(options.url);
      fetchHandler(options);
    }
  },
  '@system.router': {
    history: [],
    replace(options) { this.history.push(options && options.uri); }
  }
};

const cache = {};
function load(file) {
  if (cache[file]) {
    return cache[file];
  }
  let source = fs.readFileSync(file, 'utf8');
  source = source.replace(/\bimport\s+([A-Za-z_$][\w$]*)\s+from\s+(['"])([^'"]+)\2\s*;?/g,
    function (match, name, quote, spec) {
      return 'var ' + name + ' = __require(' + JSON.stringify(spec) + ');';
    });
  source = source.replace(/\bexport\s+default\s+/g, 'module.exports = ');
  const moduleObj = { exports: {} };
  cache[file] = moduleObj.exports;
  const localRequire = function (spec) {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) {
      return mocks[spec];
    }
    return load(path.resolve(path.dirname(file), spec));
  };
  const result = new Function('module', 'exports', '__require', source + '\n;return module.exports;')(
    moduleObj, moduleObj.exports, localRequire
  );
  cache[file] = result;
  return result;
}

function common(name) {
  return load(path.join(COMMON, name + '.js'));
}
function page(rel) {
  return load(path.join(ROOT, rel));
}
function instantiatePage(rel) {
  const def = page(rel);
  const vm = Object.create(def);
  const initial = JSON.parse(JSON.stringify(def.data || {}));
  Object.keys(initial).forEach(function (key) { vm[key] = initial[key]; });
  vm.$refs = null;
  return vm;
}
function fx(name) {
  return fs.readFileSync(path.join(FIXTURES, name), 'utf8');
}
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) {
    return null;
  }
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function paramOf(url, name) {
  const m = String(url).match(new RegExp('[?&]' + name + '=([^&]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}

let passed = 0;
const failures = [];
function check(cond, msg) {
  if (cond) {
    passed += 1;
  } else {
    failures.push(msg);
  }
}
function eq(actual, expected, msg) {
  check(actual === expected, msg + '（期望 ' + JSON.stringify(expected) + '，实际 ' + JSON.stringify(actual) + '）');
}
function has(text, sub, msg) {
  check(String(text || '').indexOf(sub) >= 0, msg + '（未包含 ' + JSON.stringify(sub) + '，实际 ' + JSON.stringify(String(text || '').slice(0, 200)) + '）');
}

const Fmt = common('fmt');
const Sports = common('sports');
const View = common('view');
const DetailView = common('detail_view');
const Store = common('store');
const Layout = common('layout');
const Net = common('net');
const Screen = common('screen');
const Nav = common('nav');
const Gesture = common('gesture');

/* ============================ 1. 配置与资源 ============================ */
(function testConfigAndAssets() {
  const app = fs.readFileSync(path.join(ROOT, 'AppScope', 'app.json5'), 'utf8');
  has(app, '"bundleName": "com.liteharmony.sports"', 'app.json5 包名');
  has(app, '"vendor": "liteharmony"', 'app.json5 vendor');
  has(app, '"versionName": "1.1.0"', 'app.json5 versionName');
  has(app, '"versionCode": 1100', 'app.json5 versionCode');
  const cfgText = fs.readFileSync(path.join(ROOT, 'entry', 'src', 'main', 'config.json'), 'utf8');
  const cfg = JSON.parse(cfgText);
  const cfgPages = cfg.module.js[0].pages;
  eq(cfgPages.length, 10, 'config 页数为 10');
  const expectedPages = ['index', 'index_r', 'games', 'games_r', 'detail', 'detail_r', 'follows', 'follows_r', 'settings', 'settings_r'];
  expectedPages.forEach(function (p, i) {
    eq(cfgPages[i], 'pages/' + p + '/' + p, '页面清单第 ' + (i + 1) + ' 项');
  });
  has(cfgText, 'rect', 'distroFilter 方屏形状');
  check(cfg.module.distroFilter.screenShape.value.indexOf('rect') >= 0 && cfg.module.distroFilter.screenShape.value.indexOf('circle') >= 0, 'distroFilter 同时支持方屏与圆屏');
  check(cfg.module.distroFilter.screenWindow.value.indexOf('408*480') >= 0 && cfg.module.distroFilter.screenWindow.value.indexOf('466*466') >= 0, 'distroFilter 分辨率含 408×480 与 466×466');
  eq(cfg.module.reqPermissions[0].name, 'ohos.permission.INTERNET', 'INTERNET 权限');
  eq(cfg.app.bundleName, 'com.liteharmony.sports', 'config bundleName');
  eq(cfg.app.version.code, 1100, 'config versionCode');
  eq(cfg.app.version.name, '1.1.0', 'config versionName');
  eq(cfg.app.apiVersion.compatible, 40000010, 'config API 基线 compatible=10');
  eq(cfg.app.apiVersion.target, 40000010, 'config API 基线 target=10');
  const bpExample = fs.readFileSync(path.join(ROOT, 'build-profile.example.json5'), 'utf8');
  has(bpExample, '"targetSdkVersion": "4.0.0(10)"', 'build-profile.example targetSdkVersion API10');
  has(bpExample, '"compatibleSdkVersion": "4.0.0(10)"', 'build-profile.example compatibleSdkVersion API10');

  const strings = fs.readFileSync(path.join(ROOT, 'entry', 'src', 'main', 'resources', 'base', 'element', 'string.json'), 'utf8');
  has(strings, '轻鸿体育', '应用显示名');
  const colors = JSON.parse(fs.readFileSync(path.join(ROOT, 'entry', 'src', 'main', 'resources', 'base', 'element', 'color.json'), 'utf8'));
  const colorNames = (colors.color || []).map(function (c) { return c.name; });
  ['start_window_background', 'page_bg', 'page_fg'].forEach(function (n) {
    check(colorNames.indexOf(n) >= 0, 'color.json 包含 ' + n);
  });

  const appIcon = pngSize(path.join(ROOT, 'AppScope', 'res', 'media', 'app_icon.png'));
  check(appIcon && appIcon.w === 92 && appIcon.h === 92, 'AppScope app_icon 为 92×92');
  ['icon.png', 'icon_small.png'].forEach(function (n) {
    const s = pngSize(path.join(ROOT, 'entry', 'src', 'main', 'resources', 'base', 'media', n));
    check(s && s.w === 92 && s.h === 92, 'entry ' + n + ' 为 92×92');
  });
  const icon1024 = pngSize(path.join(ROOT, 'frames', 'app_icon_1024.png'));
  check(icon1024 && icon1024.w === 1024 && icon1024.h === 1024, '发布图标 1024×1024');

  ['ic_back.png', 'ic_settings.png', 'ic_grid.png', 'ic_refresh.png', 'ic_left.png', 'ic_right.png', 'ic_star.png', 'ic_star_fill.png'].forEach(function (n) {
    const s = pngSize(path.join(COMMON, n));
    check(s && s.w === 80 && s.h === 80, 'common 图标 ' + n + ' 为 80×80');
  });
  const sh1 = pngSize(path.join(COMMON, 'shader.png'));
  const sh2 = pngSize(path.join(COMMON, 'shader_r.png'));
  check(sh1 && sh1.w === 408 && sh1.h === 48, '方屏底部渐隐 408×48');
  check(sh2 && sh2.w === 466 && sh2.h === 48, '圆屏底部渐隐 466×48');

  // 页面文件与 HML 事件处理器完整性
  const pageDir = path.join(MAIN, 'pages');
  expectedPages.forEach(function (p) {
    ['hml', 'css', 'js'].forEach(function (ext) {
      const file = path.join(pageDir, p, p + '.' + ext);
      check(fs.existsSync(file), '页面文件存在：' + p + '.' + ext);
    });
    const hml = fs.readFileSync(path.join(pageDir, p, p + '.hml'), 'utf8');
    const css = fs.readFileSync(path.join(pageDir, p, p + '.css'), 'utf8');
    const def = page(path.join('entry', 'src', 'main', 'js', 'MainAbility', 'pages', p, p + '.js'));
    check(hml.indexOf('<stack class="root"') >= 0, p + ' HML 根 stack');
    check(hml.indexOf('if="{{ready}}"') >= 0, p + ' HML stage ready 门控');
    const re = /on(?:click|swipe|touchstart|touchend|change)="([A-Za-z0-9_]+)"/g;
    let m;
    while ((m = re.exec(hml))) {
      check(typeof def[m[1]] === 'function', p + ' HML 绑定处理器存在：' + m[1]);
    }
    const imgRe = /src="\/common\/([^"]+)"/g;
    while ((m = imgRe.exec(hml))) {
      check(fs.existsSync(path.join(COMMON, m[1])), p + ' HML 引用图标存在：' + m[1]);
    }
    if (p.indexOf('_r') >= 0) {
      check(css.indexOf('width: 466px') >= 0, p + ' 圆屏 CSS 宽度 466');
      check(css.indexOf('height: 466px') >= 0, p + ' 圆屏 CSS 高度 466');
    } else {
      check(css.indexOf('width: 408px') >= 0, p + ' 方屏 CSS 宽度 408');
      check(css.indexOf('height: 480px') >= 0, p + ' 方屏 CSS 高度 480');
    }
  });

  // 文案完整性
  const homeHml = fs.readFileSync(path.join(pageDir, 'index', 'index.hml'), 'utf8');
  has(homeHml, '轻鸿体育', '首页标题');
  has(homeHml, '{{statusText}}', '首页状态行绑定');
  has(homeHml, 'alertOn', '首页比分提醒条');
  const detailHml = fs.readFileSync(path.join(pageDir, 'detail', 'detail.hml'), 'utf8');
  has(detailHml, '{{statTitle}}', '详情数据页标题');
  has(detailHml, '{{moreTitle}}', '详情事件页标题');
  has(detailHml, 'onToggleEvent', '详情赛事星标按钮');
  const followsHml = fs.readFileSync(path.join(pageDir, 'follows_r', 'follows_r.hml'), 'utf8');
  has(followsHml, 'onCancelTeam', '圆屏关注取消主队');
  has(followsHml, 'onCancelEvent', '圆屏关注取消赛事');
  const settingsHml = fs.readFileSync(path.join(pageDir, 'settings', 'settings.hml'), 'utf8');
  has(settingsHml, '比分提醒', '设置比分提醒');
  has(settingsHml, '屏幕常亮', '设置屏幕常亮');
  has(settingsHml, '{{versionText}}', '设置版本号绑定');
  has(settingsHml, '作者：豚鼠', '设置作者');
  has(settingsHml, '腾讯体育与 ESPN', '设置数据来源声明');
  has(settingsHml, '不构成任何投注或决策建议', '设置免责声明');
  const buildPs1 = fs.readFileSync(path.join(ROOT, 'tools', 'build.ps1'), 'utf8');
  has(buildPs1, '10 个页面的 JS 都小于 48KB', '构建脚本页面体积校验');
})();

/* ============================== 2. 日期工具 ============================== */
(function testFmt() {
  const today = Fmt.todayKey();
  check(/^\d{4}-\d{2}-\d{2}$/.test(today), 'todayKey 格式');
  eq(Fmt.addDays('2026-12-31', 1), '2027-01-01', 'addDays 跨年');
  eq(Fmt.addDays('2026-03-01', -1), '2026-02-28', 'addDays 跨月');
  eq(Fmt.addDays('2028-03-01', -1), '2028-02-29', 'addDays 闰年');
  eq(Fmt.dateLabel('2026-12-24'), '12月24日 周四', 'dateLabel 星期');
  eq(Fmt.shortDate('2026-01-05'), '01-05', 'shortDate');
  eq(Fmt.compactKey('2026-12-24'), '20261224', 'compactKey');
  const p = Fmt.parseLocal('2026-12-24 19:30:00');
  eq(p.key, '2026-12-24', 'parseLocal 日期');
  eq(p.time, '19:30', 'parseLocal 时间');
  const iso = Fmt.localDateTime('2026-12-06T13:00:00Z');
  check(iso.ts > 0, 'localDateTime 时间戳');
  eq(iso.time, Fmt.timeLabel(new Date(Date.UTC(2026, 11, 6, 13, 0, 0))), 'localDateTime 与本地时区一致');
  eq(Fmt.trimBlank('  abc  '), 'abc', 'trimBlank');
  eq(Fmt.cut('一二三四五六', 4), '一二三…', 'cut 截断');
  eq(Fmt.cut('短名', 4), '短名', 'cut 不截断');
  check(Fmt.startsWith('关注动态 · 2 场', '关注动态'), 'startsWith');
  check(Fmt.contains('关注动态 · 2 场', '动态'), 'contains');
  eq(Fmt.cleanNumStr(' 47.1% '), '47.1%', 'cleanNumStr');
  eq(Fmt.num('12.5'), 12.5, 'num');
})();

/* ============================== 3. 屏幕判定 ============================== */
(function testLayout() {
  Layout._reset();
  setFIT();
  let profile = null;
  Layout.init(function (p) { profile = p; });
  eq(profile.cls, 'fit', 'Layout FIT 判定');
  eq(profile.w, 408, 'Layout FIT 宽');
  eq(Layout.isRound(), false, 'FIT isRound false');
  Layout._reset();
  setROUND();
  Layout.init(function (p) { profile = p; });
  eq(profile.cls, 'round', 'Layout ROUND 判定');
  eq(profile.w, 466, 'Layout ROUND 宽');
  eq(Layout.isRound(), true, 'ROUND isRound true');
  Layout._reset();
  check(Layout.classify({ windowWidth: 454, windowHeight: 454, screenShape: 'rect', model: 'GT 4' }).round, '1:1 优先判圆（即使 rect 误报）');
  check(Layout.classify({ windowWidth: 390, windowHeight: 390, screenShape: '', model: 'GT' }).round, 'GT 型号兜底圆屏');
  eq(Layout.classify({ windowWidth: 408, windowHeight: 480, screenShape: '', model: 'FIT 5 Pro' }).round, false, 'FIT 型号兜底方屏');
  eq(Layout.classify(null).cls, 'fit', '设备信息异常兜底 FIT');
  Layout._reset();
  setFIT();
})();

/* ============================ 4. 体育数据解析 ============================ */
let EPL_EVENTS = [];
let NBA_EVENTS = [];
let CBA_EVENTS = [];
let NFL_EVENTS = [];
let ATP_EVENTS = [];
let ATP_DEFAULT = null;
let F1_EVENTS = [];
let F1_DEFAULT = null;
(function testSportsParse() {
  EPL_EVENTS = Sports.parseQQList(fx('_qq_foot_week.json'), Sports.SOURCES.epl, '2026-12-20');
  eq(EPL_EVENTS.length, 4, '英超 12-20 场次');
  const eplFirst = EPL_EVENTS[0];
  eq(eplFirst.id, 'qq:8:31094456', '英超首场 id');
  eq(eplFirst.home.short, '桑德兰', '英超主队名');
  eq(eplFirst.away.short, '水晶宫', '英超客队名');
  eq(eplFirst.home.score + '-' + eplFirst.away.score, '2-2', '英超比分');
  eq(eplFirst.status, 'post', '英超已结束状态');
  eq(eplFirst.sport, 'football', '英超运动类型');
  eq(eplFirst.meta, '英超 · 第16轮', '英超 meta 轮次');
  EPL_EVENTS.forEach(function (ev) {
    check(ev.home.name && ev.away.name && ev.home.teamId && ev.away.teamId, '英超无直播节目/回顾混入');
  });
  const eplPre = Sports.parseQQList(fx('_qq_foot_week.json'), Sports.SOURCES.epl, '2026-12-26');
  eq(eplPre.length, 5, '英超 12-26 场次');
  check(eplPre.every(function (e) { return e.status === 'pre'; }), '英超 12-26 全部未开始');
  eq(eplPre[0].time, '20:30', '英超 12-26 首场时间');
  check(eplPre[0].home.score === '' && eplPre[0].away.score === '', '未开始比分留空');

  NBA_EVENTS = Sports.parseQQList(fx('_qq_nba_week.json'), Sports.SOURCES.nba, '2026-12-24');
  eq(NBA_EVENTS.length, 15, 'NBA 12-24 场次');
  const gsw = NBA_EVENTS.filter(function (e) { return e.home.short === '勇士' || e.away.short === '勇士'; })[0];
  check(!!gsw, 'NBA 找到勇士');
  if (gsw) {
    const pair = gsw.home.short + '-' + gsw.away.short;
    eq(pair, '勇士-快船', 'NBA 勇士对手');
    eq(gsw.home.score + '-' + gsw.away.score, '109-114', 'NBA 勇士快船比分');
    eq(gsw.status, 'live', 'NBA 进行中特殊状态');
    eq(gsw.statusText, '进行中', 'NBA 进行中文案');
    eq(gsw.meta, 'NBA · 常规赛', 'NBA meta');
  }
  const den = NBA_EVENTS.filter(function (e) { return e.home.short === '掘金'; })[0];
  check(den && den.home.score === '132' && den.away.score === '110' && den.status === 'post', 'NBA 掘金 132-110 完赛');
  check(NBA_EVENTS.every(function (e) { return e.id.indexOf('qq:100000:') === 0 && e.home.name && e.away.name; }), 'NBA 过滤非比赛行');

  CBA_EVENTS = Sports.parseQQList(fx('_qq_cba_week.json'), Sports.SOURCES.cba, '2026-12-23');
  eq(CBA_EVENTS.length, 7, 'CBA 12-23 场次');
  eq(CBA_EVENTS[0].id, 'qq:100008:100110871', 'CBA 首场 id');
  eq(CBA_EVENTS[0].home.short, '新疆广汇能源', 'CBA 主队');
  eq(CBA_EVENTS[0].away.short, '广东东阳光', 'CBA 客队');
  eq(CBA_EVENTS[0].home.score + '-' + CBA_EVENTS[0].away.score, '85-79', 'CBA 比分');
  eq(CBA_EVENTS[0].meta, 'CBA · 第17轮', 'CBA 轮次 meta');

  const nfl25 = Sports.parseQQList(fx('_qq_nfl_week.json'), Sports.SOURCES.nfl, '2026-12-25');
  eq(nfl25.length, 1, 'NFL 12-25 场次');
  eq(nfl25[0].status, 'pre', 'NFL 12-25 未开始');
  eq(nfl25[0].meta, 'NFL · 常规赛', 'NFL meta');
  NFL_EVENTS = Sports.parseQQList(fx('_qq_nfl_week.json'), Sports.SOURCES.nfl, '2026-12-21');
  eq(NFL_EVENTS.length, 12, 'NFL 12-21 场次');

  const atp = Sports.parseTennis(fx('_espn_atp_1209.json'), Sports.SOURCES.atp, '2026-12-09', false);
  ATP_EVENTS = atp.events;
  eq(ATP_EVENTS.length, 2, 'ATP 12-09 场次');
  const t0 = ATP_EVENTS[0];
  eq(t0.id, 'atp:187759', 'ATP 首场 id');
  has(t0.home.name, 'Sakamoto', 'ATP 主队选手');
  has(t0.away.name, 'Kumstat', 'ATP 客队选手');
  eq(t0.home.score + '-' + t0.away.score, '0-3', 'ATP 总盘数');
  eq(t0.sets.length, 3, 'ATP 三盘');
  eq(t0.sets[0].h + '-' + t0.sets[0].a, '1-4', 'ATP 第 1 盘');
  eq(t0.status, 'post', 'ATP 已结束');
  has(t0.meta, 'ATP', 'ATP meta 赛事');
  has(t0.detailMeta, 'ATP新生力量总决赛', 'ATP detailMeta 赛事中文名');
  has(t0.stage, '小组赛', 'ATP 阶段');
  has(t0.venue, 'Italy', 'ATP 场地');
  check(t0.note && t0.note.length > 10, 'ATP 备注存在');
  const atpEmptyDated = Sports.parseTennis(fx('_espn_atp_empty.json'), Sports.SOURCES.atp, '2026-12-24', false);
  eq(atpEmptyDated.events.length, 0, 'ATP 12-24 无赛');
  ATP_DEFAULT = Sports.parseTennis(fx('_espn_atp_default.json'), Sports.SOURCES.atp, '2026-12-24', true);
  eq(ATP_DEFAULT.events.length, 0, 'ATP 默认解析 events 为空');
  eq(ATP_DEFAULT.recent.length, 3, 'ATP 默认近期赛事 3 场');
  check(ATP_DEFAULT.recent.every(function (e) { return e.recent === true; }), 'ATP 近期赛事 recent 标记');

  F1_EVENTS = Sports.parseF1(fx('_espn_f1_1206.json'), Sports.SOURCES.f1, '2026-12-06', false).events;
  eq(F1_EVENTS.length, 1, 'F1 12-06 正赛 1 场');
  const f1 = F1_EVENTS[0];
  eq(f1.id, 'f1:600057451:401839147', 'F1 阿布扎比 id');
  eq(f1.raceName, '阿布扎比大奖赛', 'F1 中文赛事名');
  eq(f1.time, '21:00', 'F1 正赛本地时间');
  has(f1.circuit, 'Yas Marina', 'F1 赛道');
  eq(f1.sessions.length, 5, 'F1 比赛周末 5 个场次');
  check(f1.podium.length >= 3, 'F1 正赛成绩至少 3 人');
  eq(f1.podium[0].pos, 1, 'F1 冠军排序');
  check(f1.podium[0].name && f1.podium[0].name.length > 0, 'F1 冠军姓名');
  has(f1.meta, 'F1', 'F1 meta');
  has(f1.meta, '阿布扎比', 'F1 meta 赛事中文');
  const f1EmptyDated = Sports.parseF1(fx('_espn_f1_empty.json'), Sports.SOURCES.f1, '2026-12-24', false);
  eq(f1EmptyDated.events.length, 0, 'F1 12-24 无赛');
  F1_DEFAULT = Sports.parseF1(fx('_espn_f1_default.json'), Sports.SOURCES.f1, '2026-12-24', true);
  eq(F1_DEFAULT.recent.length, 1, 'F1 默认近期赛事 1 场');
  check(F1_DEFAULT.recent[0].recent === true, 'F1 近期赛事 recent 标记');

  has(Sports.urlQQList(8, '2026-12-24'), 'columnId=8', 'QQ 赛程 URL columnId');
  has(Sports.urlQQList(8, '2026-12-24'), 'today=2026-12-24', 'QQ 赛程 URL today');
  has(Sports.urlQQList(8, '2026-12-24'), 'startTime=2026-12-24&endTime=2026-12-24', 'QQ 赛程 URL 仅查询单日（低 fetch 性能优化）');
  check(Sports.urlQQList(8, '2026-12-24').indexOf('2026-12-23') < 0 && Sports.urlQQList(8, '2026-12-24').indexOf('2026-12-25') < 0, 'QQ 赛程 URL 不含相邻日期');
  has(Sports.urlQQStat('8:31094456'), 'mid=8%3A31094456', 'QQ 统计 URL mid');
  has(Sports.urlEspn('tennis/atp', '2026-12-24', true), 'dates=20261224', 'ESPN 带日期 URL');
  check(Sports.urlEspn('racing/f1', '2026-12-24', false).indexOf('dates=') < 0, 'ESPN 默认 URL 不带 dates');
  eq(Sports.SOURCES.nfl.cid, 100005, 'NFL columnId');
  eq(Sports.TABS.length, 6, '6 个运动 tab');
  eq(Sports.TABS[0].id, 'all', '全部 tab');
  eq(Sports.SOURCES.atp.path, 'tennis/atp', 'ATP 路径');
  eq(Sports.statusColor('live'), '#FF4245', 'live 状态色');

  // 排序
  const sorted = Sports.sortForDisplay([
    { id: 'a', status: 'post', ts: 100 },
    { id: 'b', status: 'pre', ts: 300 },
    { id: 'c', status: 'live', ts: 200 },
    { id: 'd', status: 'pre', ts: 100 },
    { id: 'e', status: 'post', ts: 400 }
  ]);
  eq(sorted.map(function (x) { return x.id; }).join(','), 'c,d,b,e,a', 'sortForDisplay 状态分组与时间排序');

  // fetchSource 网球/赛车近期回退
  let fetched = null;
  fetchCalls.length = 0;
  fetchHandler = function (options) {
    if (options.url.indexOf('site.api.espn.com') >= 0 && options.url.indexOf('tennis/atp') >= 0) {
      if (options.url.indexOf('dates=') >= 0) {
        options.success({ code: 200, data: fx('_espn_atp_empty.json') });
      } else {
        options.success({ code: 200, data: fx('_espn_atp_default.json') });
      }
      return;
    }
    options.success({ code: 200, data: '' });
  };
  Sports.fetchSource('atp', '2026-12-24', true, function (res, err) { fetched = { res: res, err: err }; });
  check(fetched && fetched.err === null, 'ATP fetchSource 成功');
  eq(fetched.res.events.length, 3, 'ATP fetchSource 今天无赛回退 3 场');
  check(fetched.res.events.every(function (e) { return e.recent === true; }), 'ATP fetchSource 回退场次带 recent');
  eq(fetchCalls.length, 2, 'ATP fetchSource 两次请求（日期 + 默认）');
  fetched = null;
  fetchCalls.length = 0;
  Sports.fetchSource('atp', '2026-12-24', false, function (res, err) { fetched = { res: res, err: err }; });
  eq(fetched.res.events.length, 0, '非今天 ATP 不回退');
  eq(fetchCalls.length, 1, '非今天仅请求一次');

  fetched = null;
  fetchHandler = function (options) {
    if (options.url.indexOf('racing/f1') >= 0) {
      if (options.url.indexOf('dates=') >= 0) {
        options.success({ code: 200, data: fx('_espn_f1_empty.json') });
      } else {
        options.success({ code: 200, data: fx('_espn_f1_default.json') });
      }
      return;
    }
    options.success({ code: 200, data: '' });
  };
  Sports.fetchSource('f1', '2026-12-24', true, function (res, err) { fetched = { res: res, err: err }; });
  eq(fetched.res.events.length, 1, 'F1 fetchSource 今天无赛回退 1 场');
  check(fetched.res.events[0].recent === true, 'F1 fetchSource 回退带 recent');
})();

/* ========================= 5. 腾讯技术统计解析 ========================= */
(function testQQStat() {
  const footEv = JSON.parse(JSON.stringify(EPL_EVENTS[0]));
  const foot = Sports.parseQQStat(fx('_qq_stat_foot.json'), footEv);
  eq(foot.statTitle, '技术统计', '足球统计标题');
  eq(foot.moreTitle, '事件与阵容', '足球事件标题');
  check(foot.statRows.length >= 12, '足球技术统计行数（实际 ' + foot.statRows.length + '）');
  check(foot.moreRows.length >= 20, '足球事件与阵容行数（实际 ' + foot.moreRows.length + '）');
  check(foot.statRows.some(function (r) { return r.mid === '上半场'; }), '足球含上半场行');
  check(foot.statRows.some(function (r) { return r.mid.indexOf('控球率') >= 0; }), '足球含控球率行');
  check(!foot.statRows.some(function (r) { return !r.mid || r.mid === '总分'; }), '足球统计过滤总分/空标签');
  check(foot.moreRows.some(function (r) { return r.isLabel && r.text === '关键事件'; }), '足球含关键事件分组');
  check(foot.moreRows.some(function (r) { return r.isLabel && r.text === '首发阵容'; }), '足球含首发阵容分组');
  const lineupRows = foot.moreRows.filter(function (r) { return !r.isLabel && (r.left === '主' || r.left === '客') && r.right === '首发'; });
  check(lineupRows.length >= 18, '足球首发行数充足（实际 ' + lineupRows.length + '）');

  const nbaEv = JSON.parse(JSON.stringify(NBA_EVENTS[0]));
  const nba = Sports.parseQQStat(fx('_qq_stat_nba.json'), nbaEv);
  eq(nba.moreTitle, '球员数据', 'NBA 事件页标题');
  eq(nba.statTitle, '技术统计', 'NBA 统计标题');
  eq(nba.statRows.length, 17, 'NBA 技术统计 17 行');
  check(nba.statRows.some(function (r) { return r.mid === '第1节'; }), 'NBA 含第1节');
  check(nba.statRows.some(function (r) { return r.mid === '加时1'; }), 'NBA 含加时1');
  check(nba.moreRows.some(function (r) { return r.isLabel && r.text === '主队主要球员'; }), 'NBA 含主队主要球员');
  check(nba.moreRows.some(function (r) { return r.isLabel && r.text === '客队主要球员'; }), 'NBA 含客队主要球员');
  const players = nba.moreRows.filter(function (r) { return !r.isLabel; });
  eq(players.length, 10, 'NBA 主客各 5 名球员');
  check(players.every(function (r) { return r.mid.indexOf('统计') < 0 && r.mid.indexOf('合计') < 0 && r.mid.indexOf('总计') < 0; }), 'NBA 球员过滤统计合计行');
  check(players.every(function (r) { return r.left.indexOf('分') > 0 && r.right.indexOf('板') > 0; }), 'NBA 球员含得分/篮板/助攻');
  check(nba.statRows.some(function (r) { return r.mid.indexOf('命中率') >= 0; }), 'NBA 含命中率');

  const cbaEv = JSON.parse(JSON.stringify(CBA_EVENTS[0]));
  const cba = Sports.parseQQStat(fx('_qq_stat_cba.json'), cbaEv);
  check(cba.statRows.length >= 6, 'CBA 技术统计行数（实际 ' + cba.statRows.length + '）');
  check(cba.moreRows.length >= 4, 'CBA 事件/球员数据行数（实际 ' + cba.moreRows.length + '）');

  const nflPreEv = NFL_EVENTS.filter(function (e) { return e.status === 'pre'; })[0] || NFL_EVENTS[0];
  const nflEv = JSON.parse(JSON.stringify(nflPreEv));
  const nfl = Sports.parseQQStat(fx('_qq_stat_nfl.json'), nflEv);
  eq(nfl.statTitle, '技术统计', 'NFL 统计标题');
  eq(nfl.moreTitle, '赛事信息', 'NFL 事件页标题');
  if (nflEv.status === 'pre') {
    eq(nfl.statRows.length, 0, '赛前技术统计为空');
    check(nfl.moreRows.some(function (r) { return r.isLabel && r.text === '赛事信息'; }), '赛前显示赛事信息');
    check(nfl.moreRows.some(function (r) { return r.left === '时间'; }), '赛前含时间行');
  }

  // fetchStat 非腾讯赛事不发请求
  const before = fetchCalls.length;
  const ret = Sports.fetchStat(ATP_EVENTS[0], function () {});
  eq(ret, false, 'fetchStat 非 QQ 返回 false');
  eq(fetchCalls.length, before, 'fetchStat 非 QQ 不发请求');
  let statRes = null;
  fetchHandler = function (options) {
    options.success({ code: 200, data: fx('_qq_stat_nba.json') });
  };
  const qev = JSON.parse(JSON.stringify(NBA_EVENTS[0]));
  const ret2 = Sports.fetchStat(qev, function (res, err) { statRes = { res: res, err: err }; });
  eq(ret2, true, 'fetchStat QQ 返回 true');
  check(statRes && statRes.res && statRes.res.statRows.length === 17, 'fetchStat 回调解析成功');
  fetchHandler = function (options) {
    options.fail('err', 28);
  };
  statRes = null;
  Sports.fetchStat(JSON.parse(JSON.stringify(NBA_EVENTS[0])), function (res, err) { statRes = { res: res, err: err }; });
  eq(statRes.err, 'timeout', 'fetchStat 超时错误透传');
})();

/* ============================ 6. 视图模型 ============================ */
(function testView() {
  const nbaLive = NBA_EVENTS.filter(function (e) { return e.status === 'live'; })[0];
  const nbaPost = NBA_EVENTS.filter(function (e) { return e.home.short === '掘金'; })[0];
  const rowLive = View.cardRow(nbaLive, [], [], false, {});
  eq(rowLive.statusColor, '#FF4245', '进行中卡片状态色');
  eq(rowLive.metaColor, '#B3B3B8', '未关注卡片 meta 灰色');
  eq(rowLive.homeScore, '109', '卡片主队比分');
  check(rowLive.showEventCard && rowLive.isTeamCard && !rowLive.isRace, '卡片标记');
  const rowPost = View.cardRow(nbaPost, [], [], false, {});
  eq(rowPost.homeColor, '#FFFFFF', '完赛领先方白色');
  eq(rowPost.awayColor, '#B3B3B8', '完赛落后方灰色');
  const preEv = EPL_EVENTS.length ? Sports.parseQQList(fx('_qq_foot_week.json'), Sports.SOURCES.epl, '2026-12-26')[0] : null;
  const detailPre = DetailView.buildDetailBase(preEv, [], []);
  eq(detailPre.homeScore, '–', '赛前主队比分占位');
  eq(detailPre.awayScore, '–', '赛前客队比分占位');
  eq(detailPre.homeColor, '#FFFFFF', '赛前主队白色');
  eq(detailPre.awayColor, '#FFFFFF', '赛前客队白色');
  check(detailPre.showTeamFollow, '足球详情显示关注胶囊');
  has(detailPre.homeFollowText, '关注 ', '未关注主队文案');
  const homeTeam = View.makeTeam(preEv, 'home');
  check(homeTeam && homeTeam.key.indexOf(':') > 0 && homeTeam.sport === 'football', 'makeTeam 腾讯主队');
  eq(homeTeam.key, Sports.teamKey(preEv, 'home'), 'makeTeam key 与 teamKey 一致');
  const followedTeam = [homeTeam];
  const detailPreF = DetailView.buildDetailBase(preEv, followedTeam, []);
  has(detailPreF.homeFollowText, '已关注', '已关注主队文案');
  const followedEv = [preEv];
  const detailPreE = DetailView.buildDetailBase(preEv, [], followedEv);
  eq(detailPreE.followedEvent, true, '已关注赛事标记');
  eq(detailPreE.starIcon, '/common/ic_star_fill.png', '已关注星标填充');

  const tennisEv = ATP_EVENTS[0];
  const tv = DetailView.buildDetailBase(tennisEv, [], []);
  eq(tv.statTitle, '盘分', '网球统计页标题');
  eq(tv.moreTitle, '赛事信息', '网球更多页标题');
  check(tv.statRows.some(function (r) { return r.mid === '第1盘'; }), '网球盘分行');
  check(tv.statRows.some(function (r) { return r.mid === '总盘数' && r.tone === '#3CD3FE'; }), '网球总盘数行');
  check(tv.moreRows.some(function (r) { return r.isLabel && r.text === '比赛备注'; }), '网球比赛备注');
  check(tv.moreRows.some(function (r) { return r.left === '场地'; }), '网球场地行');
  eq(tv.homeFollowText, '关注选手', '网球关注选手文案');
  const tennisTeam = View.makeTeam(tennisEv, 'home');
  check(tennisTeam && tennisTeam.key.indexOf('atp:') === 0 && tennisTeam.league === 'ATP' && tennisTeam.sport === 'tennis', 'makeTeam 网球选手');

  const f1Ev = F1_EVENTS[0];
  const dv = DetailView.buildDetailBase(f1Ev, [], []);
  eq(dv.showTeamFollow, false, 'F1 不显示主队关注');
  eq(dv.statTitle, '正赛成绩', 'F1 统计页标题');
  eq(dv.moreTitle, '比赛周末', 'F1 更多页标题');
  check(dv.statRows[0].left === 'P1' && dv.statRows[0].tone === '#FFD600', 'F1 冠军 P1 金色');
  check(dv.moreRows.some(function (r) { return r.isLabel && r.text === '比赛周末'; }), 'F1 比赛周末分组');
  check(dv.moreRows.some(function (r) { return r.isLabel && r.text === '赛道信息'; }), 'F1 赛道信息分组');
  const raceCard = View.cardRow(f1Ev, [], [], false, {});
  check(raceCard.isRace && !raceCard.isTeamCard, 'F1 卡片 isRace');
  has(raceCard.line1, '冠军', 'F1 卡片冠军行');
  has(raceCard.line2, '亚军', 'F1 卡片亚军行');
  const tennisCard = View.cardRow(tennisEv, [], [], false, {});
  eq(tennisCard.homeScore + '-' + tennisCard.awayScore, '0-3', '网球卡片总盘数');

  // 首页模型：未关注引导
  const homeEmpty = View.buildHomeModel(NBA_EVENTS.slice(0, 4), [], [], false, 0, false);
  eq(homeEmpty.feed[0].labelText, '关注动态', '首页关注动态标签');
  eq(homeEmpty.feed[0].actionText, '管理 ›', '首页关注管理入口');
  eq(homeEmpty.feed[1].onboardTitle, '关注主队与赛事', '无关注引导标题');
  has(homeEmpty.feed[2].labelText, '今日赛事', '今日赛事标签');
  eq(homeEmpty.focusId, '', '无关注时无焦点赛事');
  // 首页模型：关注主队进入焦点卡
  const gsw = NBA_EVENTS.filter(function (e) { return e.home.short === '勇士' || e.away.short === '勇士'; })[0];
  const gswTeam = View.makeTeam(gsw, gsw.home.short === '勇士' ? 'home' : 'away');
  const homeFocus = View.buildHomeModel(NBA_EVENTS, [gswTeam], [], false, 0, false);
  eq(homeFocus.focusId, gsw.id, '关注主队赛事成为焦点');
  has(homeFocus.feed[0].labelText, '关注动态 · 1 场', '关注动态场次');
  const focusRow = homeFocus.feed[1];
  check(focusRow.showEventCard && focusRow.isFocusEvent && focusRow.cardBg === '#10263A', '焦点卡高亮样式');
  eq(focusRow.metaColor, '#FFD600', '关注赛事 meta 金色');
  // 关注赛事焦点
  const homeFollowEv = View.buildHomeModel(NBA_EVENTS, [], [nbaPost], false, 0, false);
  eq(homeFollowEv.focusId, nbaPost.id, '关注赛事成为焦点');
  // 暂无关注赛事但有主队时
  const homeTeamNoGame = View.buildHomeModel(NBA_EVENTS, [{ key: '8:999999', name: '测试主队', short: '测试', league: '英超', sport: 'football' }], [], false, 0, false);
  eq(homeTeamNoGame.feed[1].onboardTitle, '关注对象今日暂无赛事', '有主队但今日无赛引导');
  // 空态三种
  const emptyLoading = View.buildHomeModel([], [], [], true, 0, false);
  eq(emptyLoading.feed[emptyLoading.feed.length - 1].emptyTitle, '正在加载赛事…', '首页加载空态');
  const emptyError = View.buildHomeModel([], [], [], false, 2, false);
  eq(emptyError.feed[emptyError.feed.length - 1].emptyTitle, '暂时无法获取赛事', '首页错误空态');
  eq(emptyError.feed[emptyError.feed.length - 1].emptyAction, '重新加载', '首页错误重试按钮');
  const emptyNone = View.buildHomeModel([], [], [], false, 0, false);
  eq(emptyNone.feed[emptyNone.feed.length - 1].emptyTitle, '今日暂无赛事', '首页无赛空态');
  eq(emptyNone.feed[emptyNone.feed.length - 1].emptyAction, '查看全部赛事', '首页无赛查看全部');

  // 分类过滤
  const mix = NBA_EVENTS.slice(0, 2).concat(EPL_EVENTS.slice(0, 2)).concat(ATP_EVENTS.slice(0, 1)).concat(F1_EVENTS.slice(0, 1));
  const footballRows = View.buildFilterRows(mix, 'football', [], [], false);
  check(footballRows.length === 2 && footballRows.every(function (r) { return r.ev.sport === 'football'; }), '分类过滤 football');
  const tennisRows = View.buildFilterRows(mix, 'tennis', [], [], true);
  eq(tennisRows.length, 1, '分类过滤 tennis');
  eq(tennisRows[0].ev.kind, 'tennis', '分类过滤网球卡片');
  eq(View.monogram('勇士'), '勇', 'monogram 中文');
  eq(View.monogram('lakers'), 'L', 'monogram 英文大写');
  eq(DetailView.chunkLines('一二三四五六七八九十', 4, 3).length, 3, 'chunkLines 限制行数');
})();

/* ============================== 7. 本地存储 ============================== */
(function testStore() {
  clearStorage();
  const s0 = Store.parseSettings('');
  check(s0.alert === true && s0.keepOn === true, 'parseSettings 空串默认');
  const s1 = Store.parseSettings('10');
  check(s1.alert === true && s1.keepOn === false, 'parseSettings 10');
  let loaded = null;
  Store.loadSettings(function (s) { loaded = s; });
  eq(loaded.alert, true, '默认设置 alert 开');
  Store.saveSettings(false, true, function () {});
  Store.loadSettings(function (s) { loaded = s; });
  check(loaded.alert === false && loaded.keepOn === true, '保存/读取设置');
  eq(storageData.sp_set_v1, '01', '设置存储格式');

  const teams = [
    { key: '8:2381', name: '桑德兰', short: '桑德兰', league: '英超', sport: 'football' },
    { key: '100000:22', name: '金州勇士', short: '勇士', league: 'NBA', sport: 'basketball' }
  ];
  const enc = Store.encodeTeams(teams);
  const dec = Store.parseTeams(enc);
  eq(dec.length, 2, '主队编码往返数量');
  eq(dec[0].key, '8:2381', '主队 key 往返');
  eq(dec[1].name, '金州勇士', '主队名往返');
  Store.saveTeams(teams, function () {});
  Store.loadTeams(function (list) { loaded = list; });
  eq(loaded.length, 2, '保存/读取主队');
  let toggleResult = null;
  Store.toggleTeam({ key: 'atp:187760', name: '测试选手', short: '测试选手', league: 'ATP', sport: 'tennis' }, function (f, l) { toggleResult = { f: f, l: l }; });
  check(toggleResult.f === true && toggleResult.l === false, '添加关注主队');
  Store.toggleTeam({ key: 'atp:187760', name: '测试选手', short: '测试选手', league: 'ATP', sport: 'tennis' }, function (f, l) { toggleResult = { f: f, l: l }; });
  eq(toggleResult.f, false, '取消关注主队');
  clearStorage();
  for (let i = 0; i < 12; i += 1) {
    Store.toggleTeam({ key: 'k' + i, name: '队' + i, short: '队' + i, league: 'L', sport: 'football' }, function () {});
  }
  toggleResult = null;
  Store.toggleTeam({ key: 'k12', name: '队12', short: '队12', league: 'L', sport: 'football' }, function (f, l) { toggleResult = { f: f, l: l }; });
  check(toggleResult.f === false && toggleResult.l === true, '主队上限 12 提示');
  Store.loadTeams(function (list) { loaded = list; });
  eq(loaded.length, 12, '主队最多保存 12 支');

  clearStorage();
  eq(Store.parseEvents('not-json').length, 0, 'parseEvents 容错');
  const evs = [JSON.parse(JSON.stringify(EPL_EVENTS[0])), JSON.parse(JSON.stringify(NBA_EVENTS[0]))];
  Store.saveEvents(evs, function () {});
  Store.loadEvents(function (list) { loaded = list; });
  eq(loaded.length, 2, '保存/读取关注赛事');
  toggleResult = null;
  Store.toggleEvent(evs[0], function (f, l) { toggleResult = { f: f, l: l }; });
  eq(toggleResult.f, false, '取消关注赛事');
  Store.events = null;
  clearStorage();
  for (let i = 0; i < 10; i += 1) {
    const e = JSON.parse(JSON.stringify(NBA_EVENTS[0]));
    e.id = 'limit:' + i;
    Store.toggleEvent(e, function () {});
  }
  toggleResult = null;
  const overEv = JSON.parse(JSON.stringify(NBA_EVENTS[0]));
  overEv.id = 'limit:10';
  Store.toggleEvent(overEv, function (f, l) { toggleResult = { f: f, l: l }; });
  check(toggleResult.f === false && toggleResult.l === true, '赛事上限 10 提示');
  Store.loadEvents(function (list) { loaded = list; });
  eq(loaded.length, 10, '赛事最多保存 10 场');
  // 同步已关注赛事快照
  const updated = JSON.parse(JSON.stringify(loaded[0]));
  updated.statusText = '已结束';
  updated.home.score = '999';
  Store.syncFollowedEvent(updated, function (ok) { toggleResult = { done: ok }; });
  Store.loadEvents(function (list) { loaded = list; });
  eq(loaded[0].home.score, '999', 'syncFollowedEvent 更新快照');
  // 详情交接
  Store.saveDetail(evs[1], function () {});
  Store.loadDetail(function (ev) { loaded = ev; });
  eq(loaded.id, evs[1].id, '详情交接往返');
  Store.saveTab('tennis', function () {});
  Store.loadTab(function (tab) { loaded = tab; });
  eq(loaded, 'tennis', '最近分类 tab 往返');

  /* ---- v1.0.1 真机回归：@system.storage 单值 <128B 写不下业务 JSON，已改 @system.file 小文件 ---- */
  check(Object.keys(storageData).every(function (k) { return Buffer.byteLength(storageData[k], 'utf8') < 128; }), 'storage 仅存小值（<128B）');
  check(storageData.sp_events_v1 === undefined && storageData.sp_detail_v1 === undefined && storageData.sp_teams_v1 === undefined, '不再向 storage 写赛事/详情/主队大 JSON');
  check(Object.keys(fileData.files).every(function (k) { return Buffer.byteLength(fileData.files[k], 'utf8') <= 3900; }), '文件 JSON 均 ≤3900 字节');
  const dtRaw = fileData.files['internal://app/sp/dt.txt'] || '';
  check(dtRaw.indexOf(evs[1].id) >= 0, '详情交接写入 sp/dt.txt');
  // F1 详情 2131B（远超 storage 128B 上限）：旧版必失败，现在必须完整往返
  clearStorage();
  let f1Loaded = null;
  Store.saveDetail(JSON.parse(JSON.stringify(F1_EVENTS[0])), function () {});
  Store.loadDetail(function (ev) { f1Loaded = ev; });
  check(f1Loaded !== null && f1Loaded.id === F1_EVENTS[0].id, 'F1 详情（>2KB）交接往返');
  eq(f1Loaded.raceName, F1_EVENTS[0].raceName, 'F1 详情赛道名保留');
  check(f1Loaded.sessions && f1Loaded.sessions.length === F1_EVENTS[0].sessions.length && f1Loaded.podium.length === F1_EVENTS[0].podium.length, 'F1 详情 sessions/podium 完整');
  // 10 场 NBA（约 5KB）超单文件 3900B 预算：自动拆 ev0 + ev1，读回仍 10 场且顺序不变
  clearStorage();
  const ten = [];
  for (let i = 0; i < 10; i += 1) {
    const e = JSON.parse(JSON.stringify(NBA_EVENTS[0]));
    e.id = 'split:' + i;
    ten.push(e);
  }
  Store.saveEvents(ten, function () {});
  const ev0 = fileData.files['internal://app/sp/ev0.txt'] || '';
  const ev1 = fileData.files['internal://app/sp/ev1.txt'] || '';
  check(ev0.length > 0 && ev1.length > 0, '10 场赛事拆分写入 ev0 + ev1');
  check(Buffer.byteLength(ev0, 'utf8') <= 3900 && Buffer.byteLength(ev1, 'utf8') <= 3900, 'ev0/ev1 各 ≤3900 字节');
  Store.loadEvents(function (list) { loaded = list; });
  eq(loaded.length, 10, '拆分后读回 10 场');
  eq(loaded[0].id, 'split:0', '拆分读回首场顺序');
  eq(loaded[9].id, 'split:9', '拆分读回末场顺序');
  // 混合 F1（2131B）+ NBA：F1 在 ev0，NBA 进 ev1
  clearStorage();
  Store.saveEvents([JSON.parse(JSON.stringify(F1_EVENTS[0])), JSON.parse(JSON.stringify(NBA_EVENTS[0]))], function () {});
  Store.loadEvents(function (list) { loaded = list; });
  eq(loaded.length, 2, 'F1 + NBA 混合关注读回 2 场');
  eq(loaded[0].kind, 'racing', '混合关注首场 F1');
  eq(loaded[1].kind, 'team', '混合关注次场 NBA');
  // 主队 12 支（约 1KB）超 storage 上限：文件往返
  clearStorage();
  const manyTeams = [];
  for (let i = 0; i < 12; i += 1) {
    manyTeams.push({ key: 'tk:' + i, name: '主队名称' + i, short: '主队' + i, league: '英超', sport: 'football' });
  }
  Store.saveTeams(manyTeams, function () {});
  Store.loadTeams(function (list) { loaded = list; });
  eq(loaded.length, 12, '12 支主队（>128B）文件往返');
  eq(loaded[11].key, 'tk:11', '第 12 支主队保留');
  // 不存在的文件按空处理（首启）
  clearStorage();
  Store.loadTeams(function (list) { loaded = list; });
  eq(loaded.length, 0, '首启无文件：主队空列表');
  Store.loadEvents(function (list) { loaded = list; });
  eq(loaded.length, 0, '首启无文件：赛事空列表');
  Store.loadDetail(function (ev) { loaded = ev; });
  eq(loaded, null, '首启无文件：详情 null');
})();

/* ========================= 8. 控制器：首页（FIT） ========================= */
function qqDateFromCompact(v) {
  if (!v || v.length !== 8) {
    return Fmt.todayKey();
  }
  return v.substring(0, 4) + '-' + v.substring(4, 6) + '-' + v.substring(6, 8);
}
function makeQQFixture(fixtureName, dateKey) {
  const raw = JSON.parse(fx(fixtureName));
  const root = raw.data || {};
  const days = Object.keys(root).filter(function (k) { return root[k] && root[k].length; });
  days.sort(function (a, b) { return root[b].length - root[a].length; });
  const src = days.length ? JSON.parse(JSON.stringify(root[days[0]])) : [];
  src.forEach(function (ev) {
    if (ev && ev.startTime && ev.startTime.length >= 10) {
      ev.startTime = dateKey + ev.startTime.substring(10);
    }
  });
  const data = {};
  data[dateKey] = src;
  return JSON.stringify({ code: raw.code || 0, data: data });
}
function installSportsFetch() {
  fetchHandler = function (options) {
    const url = options.url;
    if (url.indexOf('matchweb.sports.qq.com/matchUnion/list') >= 0) {
      const cid = paramOf(url, 'columnId');
      const dateKey = qqDateFromCompact(paramOf(url, 'today'));
      if (cid === '8') {
        options.success({ code: 200, data: makeQQFixture('_qq_foot_week.json', dateKey) });
      } else if (cid === '100000') {
        options.success({ code: 200, data: makeQQFixture('_qq_nba_week.json', dateKey) });
      } else if (cid === '100008') {
        options.success({ code: 200, data: makeQQFixture('_qq_cba_week.json', dateKey) });
      } else if (cid === '100005') {
        options.success({ code: 200, data: makeQQFixture('_qq_nfl_week.json', dateKey) });
      } else {
        options.success({ code: 200, data: '{"code":0,"data":{}}' });
      }
      return;
    }
    if (url.indexOf('matchweb.sports.qq.com/kbs/matchStat') >= 0) {
      const mid = paramOf(url, 'mid');
      const cid = String(mid || '').split(':')[0];
      let data = fx('_qq_stat_foot.json');
      if (cid === '100000' || cid === '100008') {
        data = fx('_qq_stat_nba.json');
      } else if (cid === '100005') {
        data = fx('_qq_stat_nfl.json');
      }
      options.success({ code: 200, data: data });
      return;
    }
    if (url.indexOf('site.api.espn.com') >= 0 && url.indexOf('tennis/atp') >= 0) {
      if (url.indexOf('dates=') >= 0) {
        options.success({ code: 200, data: fx('_espn_atp_empty.json') });
      } else {
        options.success({ code: 200, data: fx('_espn_atp_default.json') });
      }
      return;
    }
    if (url.indexOf('site.api.espn.com') >= 0 && url.indexOf('racing/f1') >= 0) {
      if (url.indexOf('dates=') >= 0) {
        options.success({ code: 200, data: fx('_espn_f1_empty.json') });
      } else {
        options.success({ code: 200, data: fx('_espn_f1_default.json') });
      }
      return;
    }
    options.success({ code: 200, data: '' });
  };
}

(function testHomeController() {
  resetEnv();
  Layout._reset();
  setFIT();
  installSportsFetch();
  const vm = instantiatePage('entry/src/main/js/MainAbility/pages/index/index.js');
  vm.onInit();
  vm.onShow();
  check(vm.ready === true, '首页 ready');
  const labels = vm.feed.filter(function (r) { return r.isLabel; }).map(function (r) { return r.labelText; });
  check(labels.some(function (t) { return t.indexOf('关注动态') >= 0; }), '首页含关注动态标签');
  check(labels.some(function (t) { return t.indexOf('今日赛事') >= 0; }), '首页含今日赛事标签');
  check(vm.feed.some(function (r) { return r.onboardTitle === '关注主队与赛事'; }), '首页无关注引导卡');
  const cardCount = vm.feed.filter(function (r) { return r.showEventCard; }).length;
  check(cardCount >= 15, '首页渲染赛事卡（实际 ' + cardCount + '）');
  has(vm.statusText, '更新', '首页状态行更新时间');
  eq(brightnessMock.keep, true, '首页应用屏幕常亮设置');
  // 抓取顺序：核心源 epl,nba,cba
  check(fetchCalls.length === 3, '首页首次抓取 3 个核心源（实际 ' + fetchCalls.length + '）');
  check(fetchCalls[0].indexOf('columnId=8') > 0 && fetchCalls[1].indexOf('columnId=100000') > 0 && fetchCalls[2].indexOf('columnId=100008') > 0, '首页抓取顺序 epl,nba,cba');
  // 打开分类 / 设置
  vm.onOpenGames();
  eq(mocks['@system.router'].history.pop(), 'pages/games/games', '首页进分类页（FIT）');
  vm.onOpenSettings();
  eq(mocks['@system.router'].history.pop(), 'pages/settings/settings', '首页进设置页（FIT）');
  // 点击赛事卡进入详情
  const cardIdx = vm.feed.findIndex(function (r) { return r.showEventCard; });
  vm.onFeedTap(cardIdx);
  eq(mocks['@system.router'].history.pop(), 'pages/detail/detail', '首页点卡片进详情（FIT）');
  // 状态行点击刷新
  const beforeCalls = fetchCalls.length;
  vm.onStatusTap();
  check(fetchCalls.length > beforeCalls, '首页点状态行刷新触发请求');
  // 比分提醒逻辑：构造上次比分，刷新后变化
  const tracked = vm.feed.filter(function (r) { return r.showEventCard && r.ev && r.ev.kind === 'team'; })[0].ev;
  vm._followedEvents = [tracked];
  vm._teams = [];
  vm._scoreMap = {};
  vm._scoreMap[tracked.id] = '0-0';
  vm._hasScoreMap = true;
  vm._settings.alert = true;
  vm.refreshCycle(false);
  check(vm.alertOn === true, '关注赛事比分变化弹出提醒');
  has(vm.alertText, '比分提醒', '比分提醒文案');
  vm.onAlertTap();
  eq(vm.alertOn, false, '点击提醒关闭');
  // 关闭比分提醒后不再弹
  vm._scoreMap = {};
  vm._scoreMap[tracked.id] = '0-0';
  vm._hasScoreMap = true;
  vm._settings.alert = false;
  vm.refreshCycle(false);
  eq(vm.alertOn, false, '关闭提醒后不弹');
  // 低 fetch 性能：轮询间隔自适应（有直播 60s，其余 180s）
  const nowMs = new Date().getTime();
  const savedEvents = vm._events;
  vm._events = [{ status: 'live', ts: nowMs }];
  eq(vm.startAuto(), 60000, '有进行中赛事 60s 轮询');
  vm._events = [{ status: 'pre', ts: nowMs + 600000 }];
  eq(vm.startAuto(), 180000, '未开赛赛事 180s 轮询');
  vm._events = [{ status: 'pre', ts: nowMs + 3600000 }];
  eq(vm.startAuto(), 180000, '远离开赛仍 180s 轮询');
  vm._events = [{ status: 'post', ts: nowMs - 3600000 }];
  eq(vm.startAuto(), 180000, '全部完赛 180s 轮询');
  vm._events = savedEvents;
  // 单轮总预算 15s：超出后不再发起后续源，立即收尾
  const homeHandler = fetchHandler;
  fetchCalls.length = 0;
  let budgetFirst = true;
  fetchHandler = function (options) {
    if (budgetFirst) {
      budgetFirst = false;
      vm._cycleStart = new Date().getTime() - 15000;
    }
    homeHandler(options);
  };
  vm.refreshCycle(false);
  eq(fetchCalls.length, 1, '首页单轮预算耗尽仅抓 1 个源');
  eq(vm._fetching, false, '首页预算截断后收尾');
  fetchHandler = homeHandler;
  vm.onDestroy();
})();

/* ========================= 9. 控制器：分类页（ROUND） ========================= */
(function testGamesController() {
  resetEnv();
  Layout._reset();
  setROUND(466, 466, 'HUAWEI WATCH GT 6');
  installSportsFetch();
  const vm = instantiatePage('entry/src/main/js/MainAbility/pages/games_r/games_r.js');
  vm.onInit();
  vm.onShow();
  check(vm.ready === true, '圆屏分类页 ready');
  eq(vm.tabs.length, 6, '分类页 6 个 tab');
  eq(vm.tabs[0].active, true, '默认选中全部');
  eq(vm.tabs[0].label, '全部', 'tab 标签全部');
  eq(vm.tabs[5].label, '橄榄球', 'tab 标签橄榄球');
  check(vm.tabs[1].left === 127, '圆屏 tab 起始位置按 466 计算（实际 ' + vm.tabs[1].left + '）');
  has(vm.dateMain, '月', '分类页日期标题');
  has(vm.dateSub, '场', '分类页场次统计');
  const cards = vm.rows.filter(function (r) { return r.showEventCard; });
  check(cards.length >= 30, '全部 tab 聚合多源赛事（实际 ' + cards.length + '）');
  // 切到网球 tab：无赛日回退近期
  vm.onTabTap(3);
  eq(vm.tabs[3].active, true, '切到网球 tab');
  eq(vm.tabs[0].active, false, '旧 tab 取消高亮');
  eq(storageData.sp_tab_v1, 'tennis', '记忆最近分类 tab');
  has(vm.dateSub, '近期赛事', '网球无赛日显示近期赛事');
  check(vm.rows.length === 3 && vm.rows.every(function (r) { return r.showEventCard && r.ev && r.ev.recent === true; }), '网球近期赛事 3 场');
  check(vm.rows.every(function (r) { return r.ev.kind === 'tennis'; }), '网球 tab 仅网球');
  // 切到赛车 tab
  vm.onTabTap(4);
  has(vm.dateSub, '近期赛事', '赛车无赛日显示近期赛事');
  check(vm.rows.length === 1 && vm.rows[0].isRace === true, '赛车卡片 isRace');
  // 切回篮球
  vm.onTabTap(2);
  const bball = vm.rows.filter(function (r) { return r.showEventCard; });
  check(bball.length > 0 && bball.every(function (r) { return r.ev.sport === 'basketball'; }), '篮球 tab 仅篮球');
  // 日期翻页
  const mainBefore = vm.dateMain;
  vm.onNextDay();
  check(vm.dateMain !== mainBefore, '下一天更新日期');
  eq(vm._offset, 1, '下一天 offset');
  vm.onTodayTap();
  eq(vm._offset, 0, '回到今天');
  vm.onPrevDay();
  eq(vm._offset, -1, '前一天 offset');
  vm.onTodayTap();
  // 左右滑动切日期
  vm.onSwipe({ direction: 'left' });
  eq(vm._offset, 1, '左滑下一天');
  vm.onSwipe({ direction: 'right' });
  eq(vm._offset, 0, '右滑前一天');
  vm.onTouchStart({ touches: [{ clientX: 200, clientY: 200 }] });
  vm.onTouchEnd({ changedTouches: [{ clientX: 60, clientY: 204 }] });
  eq(vm._offset, 1, '触摸左滑下一天');
  vm.onTodayTap();
  // 点卡片进详情
  const idx = vm.rows.findIndex(function (r) { return r.showEventCard; });
  vm.onRowTap(idx);
  eq(mocks['@system.router'].history.pop(), 'pages/detail_r/detail_r', '圆屏分类点卡片进圆屏详情');
  vm.onBack();
  eq(mocks['@system.router'].history.pop(), 'pages/index_r/index_r', '圆屏分类返回圆屏首页');
  // 单轮总预算 20s：超出后立即收尾，保留已到数据并记失败
  vm.onTabTap(0);
  fetchCalls.length = 0;
  const gamesHandler = fetchHandler;
  let gamesBudgetFirst = true;
  fetchHandler = function (options) {
    if (gamesBudgetFirst) {
      gamesBudgetFirst = false;
      vm._cycleStart = new Date().getTime() - 20000;
    }
    gamesHandler(options);
  };
  vm.onRefresh();
  eq(fetchCalls.length, 1, '分类页单轮预算耗尽仅抓 1 个源');
  eq(vm._fetching, false, '分类页预算截断后收尾');
  check(vm._errCount > 0 && vm.rows.length > 0 && !vm.rows[0].isEmptyRow, '分类页预算截断记部分失败并保留已到数据');
  fetchHandler = gamesHandler;
  // 空态与错误态
  fetchHandler = function (options) { options.fail('network', 1); };
  vm.onRefresh();
  check(vm.rows.length === 1 && vm.rows[0].isEmptyRow && vm.rows[0].emptyTitle === '加载失败', '分类页网络失败空态');
  eq(vm.rows[0].emptyActionKind, 'retry', '分类页失败重试标记');
  vm.onRowTap(0);
  check(vm._fetching === false || vm._fetching === true, '点击重试触发重新加载不崩溃');
  vm.onDestroy();
})();

/* ========================= 10. 控制器：详情页（FIT） ========================= */
(function testDetailController() {
  resetEnv();
  Layout._reset();
  setFIT();
  installSportsFetch();
  const gswEvent = JSON.parse(JSON.stringify(NBA_EVENTS[0]));
  Store.saveDetail(gswEvent, function () {});
  const vm = instantiatePage('entry/src/main/js/MainAbility/pages/detail/detail.js');
  vm.onInit();
  vm.onShow();
  check(vm.ready === true && vm.hasData === true && vm.showBlank === false, '详情页就绪');
  eq(vm.titleText, 'NBA', '详情标题联赛');
  eq(vm.homeName, '开拓者', '详情主队');
  eq(vm.awayName, '黄蜂', '详情客队');
  eq(vm.homeScore + '-' + vm.awayScore, '119-108', '详情比分');
  check(vm.summaryLine.indexOf(' · ') > 0, '详情状态+日期行');
  eq(vm.starIcon, '/common/ic_star.png', '默认未关注赛事星标');
  eq(vm.followedEvent, false, '默认未关注赛事');
  check(vm.statRows.length === 17, '详情技术统计加载（实际 ' + vm.statRows.length + '）');
  eq(vm.statHasRows, true, '详情统计有数据');
  eq(vm.statEmpty, false, '详情统计空态关闭');
  eq(vm.statTitle, '技术统计', '详情统计标题');
  eq(vm.moreTitle, '球员数据', '详情更多标题');
  check(vm.moreRows.length >= 10, '详情球员数据行数（实际 ' + vm.moreRows.length + '）');
  const dataRow = vm.statRows[0];
  check(dataRow.isLabel === false && dataRow.showData === true && dataRow.leftX === 6 && dataRow.leftW > 0 && dataRow.midW > 0, '详情行几何字段');
  const labelRowItem = vm.decorateRows([{ isLabel: true, text: '主队主要球员', tone: '' }])[0];
  check(labelRowItem.isLabel && labelRowItem.showLabel && !labelRowItem.showData && labelRowItem.labelColor === '#8E8E93', '详情分组行标注');
  // 翻页
  vm.onDetailChange({ index: 1 });
  eq(vm.detailPage, 1, '详情翻到第 2 页');
  eq(vm.dot1Bg, '#FFFFFF', '第 2 页指示点高亮');
  eq(vm.dot0Bg, '#4A4A4E', '第 1 页指示点变灰');
  vm.onDetailChange({ index: 2 });
  eq(vm.dot2Bg, '#FFFFFF', '第 3 页指示点高亮');
  vm.onDetailChange({ index: 9 });
  eq(vm.detailPage, 2, '详情页码 clamp');
  // 关注赛事切换
  vm.onToggleEvent();
  eq(vm.followedEvent, true, '详情关注赛事');
  eq(vm.starIcon, '/common/ic_star_fill.png', '关注后星标填充');
  has(vm.toastText, '已关注', '关注赛事 toast');
  Store.loadEvents(function (list) { check(list.length === 1 && list[0].id === gswEvent.id, '关注赛事写入存储'); });
  vm.onToggleEvent();
  eq(vm.followedEvent, false, '详情取消关注赛事');
  eq(vm.starIcon, '/common/ic_star.png', '取消后星标空心');
  // 关注主队
  vm.onHomeTeamTap();
  eq(vm.homeFollowed, true, '详情关注主队');
  has(vm.homeFollowText, '已关注', '关注主队后按钮文案');
  check(vm.homeFollowBg.indexOf('0, 145, 255') >= 0, '关注主队后胶囊底色');
  Store.loadTeams(function (list) { check(list.length === 1 && list[0].short === '开拓者', '关注主队写入存储'); });
  vm.onHomeTeamTap();
  eq(vm.homeFollowed, false, '详情取消关注主队');
  // 返回
  mocks['@system.router'].history.length = 0;
  vm.onBack();
  eq(mocks['@system.router'].history.pop(), 'pages/index/index', '详情默认返回首页（FIT）');
  vm.onDestroy();
})();

/* =================== 11. 控制器：详情（网球 / 赛车 / 赛前） =================== */
(function testDetailVariants() {
  resetEnv();
  Layout._reset();
  setFIT();
  installSportsFetch();
  // 网球
  Store.saveDetail(JSON.parse(JSON.stringify(ATP_EVENTS[0])), function () {});
  let vm = instantiatePage('entry/src/main/js/MainAbility/pages/detail/detail.js');
  vm.onInit();
  vm.onShow();
  eq(vm.statTitle, '盘分', '网球详情统计标题');
  eq(vm.moreTitle, '赛事信息', '网球详情更多标题');
  check(vm.statRows.length >= 4, '网球盘分行展示');
  eq(vm.homeFollowText, '关注选手', '网球未关注选手文案');
  const callsBefore = fetchCalls.length;
  vm.onHomeTeamTap();
  eq(vm.homeFollowed, true, '网球关注选手');
  eq(vm.homeFollowText, '已关注', '网球已关注选手文案');
  eq(fetchCalls.length, callsBefore, '网球详情不额外发网络请求');
  vm.onToggleEvent();
  eq(vm.followedEvent, true, '网球关注赛事');
  vm.onDestroy();

  // F1
  resetEnv();
  Layout._reset();
  setFIT();
  installSportsFetch();
  Store.saveDetail(JSON.parse(JSON.stringify(F1_EVENTS[0])), function () {});
  vm = instantiatePage('entry/src/main/js/MainAbility/pages/detail/detail.js');
  vm.onInit();
  vm.onShow();
  eq(vm.isRace, true, 'F1 详情 isRace');
  eq(vm.showMatch, false, 'F1 隐藏比分对阵列');
  eq(vm.statTitle, '正赛成绩', 'F1 详情统计标题');
  eq(vm.moreTitle, '比赛周末', 'F1 详情更多标题');
  check(vm.statRows.length >= 3 && vm.statRows[0].left === 'P1', 'F1 正赛成绩行');
  check(vm.moreRows.some(function (r) { return r.text === '比赛周末'; }), 'F1 更多页比赛周末');
  vm.onToggleEvent();
  eq(vm.followedEvent, true, 'F1 关注赛事');
  vm.onDestroy();

  // F1 关注容量：ev0/ev1 各 3900B、单场约 2.1KB → 约 2 场；第 2 场成功，第 3 场提示空间不足
  const f1b = JSON.parse(JSON.stringify(F1_EVENTS[0]));
  f1b.id = 'f1:extra:b';
  Store.toggleEvent(f1b, function () {});
  Store.loadEvents(function (list) { eq(list.length, 2, 'F1 可关注 2 场'); });
  const f1c = JSON.parse(JSON.stringify(F1_EVENTS[0]));
  f1c.id = 'f1:extra:c';
  Store.saveDetail(f1c, function (ok) { check(ok !== false, 'F1 第三场详情交接可写'); });
  vm = instantiatePage('entry/src/main/js/MainAbility/pages/detail/detail.js');
  vm.onInit();
  vm.onShow();
  vm.onToggleEvent();
  eq(vm.followedEvent, false, 'F1 超出关注容量不置为已关注');
  has(vm.toastText, '空间不足', 'F1 超出关注容量提示');
  vm.onDestroy();

  // 足球赛前（NFL 预置）
  resetEnv();
  Layout._reset();
  setFIT();
  installSportsFetch();
  const nflPre = JSON.parse(JSON.stringify(NFL_EVENTS.filter(function (e) { return e.status === 'pre'; })[0] || NFL_EVENTS[0]));
  Store.saveDetail(nflPre, function () {});
  vm = instantiatePage('entry/src/main/js/MainAbility/pages/detail/detail.js');
  vm.onInit();
  vm.onShow();
  eq(vm.homeScore, '–', '赛前详情比分占位');
  eq(vm.statEmpty, true, '赛前技术统计空态');
  has(vm.statHint, '暂无', '赛前统计空态文案（实际 ' + vm.statHint + '）');
  eq(vm.statAction, '点击刷新', '赛前统计刷新按钮');
  check(vm.moreRows.some(function (r) { return r.left === '赛事'; }), '赛前更多页赛事信息');
  // 无交接数据
  resetEnv();
  Layout._reset();
  setFIT();
  vm = instantiatePage('entry/src/main/js/MainAbility/pages/detail/detail.js');
  vm.onInit();
  vm.onShow();
  eq(vm.showBlank, true, '无交接数据空白态');
  vm.onDestroy();
})();

/* ========================= 12. 控制器：我的关注 ========================= */
(function testFollowsController() {
  resetEnv();
  Layout._reset();
  setFIT();
  const t1 = View.makeTeam(EPL_EVENTS[0], 'home');
  const t2 = View.makeTeam(NBA_EVENTS[0], 'home');
  Store.saveTeams([t1, t2], function () {});
  Store.saveEvents([JSON.parse(JSON.stringify(NBA_EVENTS[0])), JSON.parse(JSON.stringify(EPL_EVENTS[0]))], function () {});
  const vm = instantiatePage('entry/src/main/js/MainAbility/pages/follows/follows.js');
  vm.onInit();
  vm.onShow();
  check(vm.ready === true, '关注页 ready');
  has(vm.rows[1].labelText, '关注的主队 · 2/12', '关注页主队计数');
  eq(vm.rows[2].isTeamRow, true, '关注页主队行');
  eq(vm.rows[2].mono, '桑', '主队徽记首字');
  has(vm.rows[2].sub, '英超 · 足球', '主队副标题');
  const eventLabel = vm.rows.filter(function (r) { return r.isLabel && r.labelText.indexOf('关注的赛事') >= 0; })[0];
  has(eventLabel.labelText, '2/10', '关注页赛事计数');
  check(vm.rows.some(function (r) { return r.showEventCard && r.ev; }), '关注页赛事卡片');
  // 取消主队
  const teamIdx = vm.rows.findIndex(function (r) { return r.isTeamRow; });
  vm.onCancelTeam(teamIdx);
  Store.loadTeams(function (list) { eq(list.length, 1, '取消主队后剩余 1 支'); });
  has(vm.rows[1].labelText, '1/12', '取消后主队计数刷新');
  // 点开赛事
  const evIdx = vm.rows.findIndex(function (r) { return r.showEventCard; });
  vm.onOpenEvent(evIdx);
  eq(mocks['@system.router'].history.pop(), 'pages/detail/detail', '关注页点开赛事详情');
  // 取消赛事
  const evIdx2 = vm.rows.findIndex(function (r) { return r.showEventCard; });
  vm.onCancelEvent(evIdx2);
  Store.loadEvents(function (list) { eq(list.length, 1, '取消赛事后剩余 1 场'); });
  // 清空后空态
  clearStorage();
  const vm2 = instantiatePage('entry/src/main/js/MainAbility/pages/follows_r/follows_r.js');
  Layout._reset();
  setROUND();
  vm2.onInit();
  vm2.onShow();
  check(vm2.rows.some(function (r) { return r.isFocusRow && r.onboardTitle === '还没有关注主队'; }), '关注页无主队引导');
  check(vm2.rows.some(function (r) { return r.isFocusRow && r.onboardTitle === '还没有关注赛事'; }), '关注页无赛事引导');
  vm2.onOnboardTap(2);
  eq(mocks['@system.router'].history.pop(), 'pages/games_r/games_r', '关注页空态去圆屏赛程');
  vm2.onBack();
  eq(mocks['@system.router'].history.pop(), 'pages/index_r/index_r', '圆屏关注页返回首页');
  vm.onDestroy();
  vm2.onDestroy();
})();

/* ========================= 13. 控制器：设置 ========================= */
(function testSettingsController() {
  resetEnv();
  Layout._reset();
  setFIT();
  storageData.sp_set_v1 = '11';
  const vm = instantiatePage('entry/src/main/js/MainAbility/pages/settings/settings.js');
  vm.onInit();
  vm.onShow();
  eq(vm.ready, true, '设置页 ready');
  eq(vm.versionText, '轻鸿体育 v1.1.0 (1100)', '设置版本文案');
  eq(vm.aOnColor, '#FFFFFF', '比分提醒开高亮');
  eq(vm.aOffColor, '#B3B3B8', '比分提醒关灰色');
  eq(vm.kOnColor, '#FFFFFF', '屏幕常亮开高亮');
  eq(vm.kOffColor, '#B3B3B8', '屏幕常亮关灰色');
  eq(brightnessMock.keep, true, '设置初始化应用常亮开');
  vm.onAlertOff();
  eq(storageData.sp_set_v1, '01', '关闭比分提醒存储');
  eq(vm.aOffColor, '#FFFFFF', '比分提醒关高亮');
  eq(vm.aOnColor, '#B3B3B8', '比分提醒开灰色');
  eq(vm.kOnColor, '#FFFFFF', '关闭提醒不影响常亮行');
  vm.onKeepOff();
  eq(storageData.sp_set_v1, '00', '关闭常亮存储');
  eq(brightnessMock.keep, false, '关闭常亮调用系统接口');
  eq(vm.kOffColor, '#FFFFFF', '常亮关高亮');
  eq(vm.kOnColor, '#B3B3B8', '常亮开灰色');
  vm.onKeepOn();
  eq(brightnessMock.keep, true, '重新打开常亮');
  vm.onAlertOn();
  eq(storageData.sp_set_v1, '11', '重新打开比分提醒');
  vm.onSwipe({ direction: 'right' });
  eq(mocks['@system.router'].history.pop(), 'pages/index/index', '设置右滑返回首页');
  vm.onDestroy();
  // 读取关闭的存储
  resetEnv();
  Layout._reset();
  setFIT();
  storageData.sp_set_v1 = '00';
  const vm2 = instantiatePage('entry/src/main/js/MainAbility/pages/settings_r/settings_r.js');
  vm2.onInit();
  eq(vm2.ready, true, '圆屏设置页 ready');
  eq(vm2.aOffColor, '#FFFFFF', '读取关闭比分提醒状态');
  eq(vm2.kOffColor, '#FFFFFF', '读取关闭常亮状态');
  eq(brightnessMock.keep, false, '读取关闭常亮并应用');
  vm2.onDestroy();
})();

/* ========================= 14. 网络与基础模块 ========================= */
(function testNetAndMisc() {
  resetEnv();
  // 3xx 手动跟随
  let seen = [];
  fetchHandler = function (options) {
    seen.push(options.url);
    if (options.url === 'https://a.example/x') {
      options.success({ code: 302, header: { Location: '/next' }, data: '' });
    } else {
      options.success({ code: 200, data: 'ok' });
    }
  };
  let res = null;
  Net.request('https://a.example/x', { onSuccess: function (t) { res = t; }, onFail: function (c) { res = 'ERR:' + c; } });
  eq(res, 'ok', 'Net 手动跟随 3xx');
  eq(seen.join(','), 'https://a.example/x,https://a.example/next', 'Net 相对跳转解析');
  // 404
  fetchHandler = function (options) { options.success({ code: 404, data: '' }); };
  res = null;
  Net.request('https://a.example/404', { onFail: function (c) { res = c; } });
  eq(res, 'http-404', 'Net HTTP 404 错误码');
  // 空响应
  fetchHandler = function (options) { options.success({ code: 200, data: '' }); };
  res = null;
  Net.request('https://a.example/empty', { onFail: function (c) { res = c; } });
  eq(res, 'empty', 'Net 空数据错误码');
  eq(Net.errorText('timeout'), '请求超时', 'Net 错误文案 timeout');
  eq(Net.errorText('network'), '网络不可用', 'Net 错误文案 network');
  has(Net.errorText('http-500'), '500', 'Net 错误文案 http');
  eq(Net.resolveUrl('https://x.com/a/b', 'c'), 'https://x.com/a/c', 'Net resolveUrl 相对路径');
  eq(Net.resolveUrl('https://x.com/a/b', '/next'), 'https://x.com/next', 'Net resolveUrl 根路径');
  eq(Net.resolveUrl('https://x.com/a', '//cdn.example/z'), 'https://cdn.example/z', 'Net resolveUrl 协议相对');
  // 手势
  eq(Gesture.swipeDir({ direction: 'right' }), 'right', 'Gesture swipeDir right');
  eq(Gesture.swipeDir({ direction: 2 }), 'left', 'Gesture 数字方向');
  eq(Gesture.swipeDir({ direction: 'right', distance: 20 }), '', 'Gesture 短距离右滑忽略');
  const fakeVm = {};
  Gesture.remember(fakeVm, { touches: [{ clientX: 300, clientY: 200 }] });
  eq(Gesture.take(fakeVm, { changedTouches: [{ clientX: 120, clientY: 205 }] }), 'left', 'Gesture 触摸轨迹左滑');
  Gesture.remember(fakeVm, { touches: [{ clientX: 100, clientY: 200 }] });
  eq(Gesture.take(fakeVm, { changedTouches: [{ clientX: 280, clientY: 208 }] }), 'right', 'Gesture 触摸轨迹右滑');
  // 导航目标
  Layout._reset();
  setROUND();
  Layout.init(function () {});
  eq(Nav.target(Nav.HOME), 'pages/index_r/index_r', 'Nav 圆屏首页');
  eq(Nav.target(Nav.DETAIL), 'pages/detail_r/detail_r', 'Nav 圆屏详情');
  eq(Nav.target(Nav.FOLLOWS), 'pages/follows_r/follows_r', 'Nav 圆屏关注');
  eq(Nav.target(Nav.SETTINGS), 'pages/settings_r/settings_r', 'Nav 圆屏设置');
  Layout._reset();
  setFIT();
  Layout.init(function () {});
  eq(Nav.target(Nav.GAMES), 'pages/games/games', 'Nav 方屏赛程');
  // 屏幕常亮模块
  brightnessMock.calls.length = 0;
  Screen.apply(true);
  Screen.apply(false);
  eq(brightnessMock.calls.join(','), 'true,false', 'Screen 常亮开关调用');
})();

/* ============================== 输出结果 ============================== */
if (failures.length) {
  console.error('\n轻鸿体育 smoke 失败 ' + failures.length + ' 项（通过 ' + passed + ' 项）：');
  failures.forEach(function (f) { console.error('  FAIL ' + f); });
  process.exit(1);
}
console.log('轻鸿体育 smoke 全部通过：' + passed + ' 项断言');