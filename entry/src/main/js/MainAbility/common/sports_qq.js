/**
 * 体育数据层（腾讯体育赛程）：常量、URL、状态归一化与赛程解析。
 * 纯 ES5、零正则字面量。
 */
import Net from './net.js';
import Fmt from './fmt.js';

var tb = Fmt.trimBlank;
var sw = Fmt.startsWith;

var QQ_HEADERS = { 'Referer': 'https://sports.qq.com/' };
var QQ_BASE = 'https://matchweb.sports.qq.com/';

var SOURCES = {
  epl: { key: 'epl', type: 'qq', cid: 8, sport: 'football', league: '英超', sportName: '足球' },
  laliga: { key: 'laliga', type: 'qq', cid: 23, sport: 'football', league: '西甲', sportName: '足球' },
  seriea: { key: 'seriea', type: 'qq', cid: 21, sport: 'football', league: '意甲', sportName: '足球' },
  bundesliga: { key: 'bundesliga', type: 'qq', cid: 22, sport: 'football', league: '德甲', sportName: '足球' },
  ligue1: { key: 'ligue1', type: 'qq', cid: 24, sport: 'football', league: '法甲', sportName: '足球' },
  nba: { key: 'nba', type: 'qq', cid: 100000, sport: 'basketball', league: 'NBA', sportName: '篮球' },
  cba: { key: 'cba', type: 'qq', cid: 100008, sport: 'basketball', league: 'CBA', sportName: '篮球' },
  nfl: { key: 'nfl', type: 'qq', cid: 100005, sport: 'football_us', league: 'NFL', sportName: '橄榄球' },
  atp: { key: 'atp', type: 'tennis', sport: 'tennis', league: 'ATP', sportName: '网球', path: 'tennis/atp' },
  f1: { key: 'f1', type: 'racing', sport: 'racing', league: 'F1', sportName: '赛车', path: 'racing/f1' }
};

var TAB_LIST = [
  { id: 'all', label: '全部', sources: ['nba', 'epl', 'cba', 'laliga', 'seriea', 'bundesliga', 'ligue1', 'nfl'] },
  { id: 'football', label: '足球', sources: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'] },
  { id: 'basketball', label: '篮球', sources: ['nba', 'cba'] },
  { id: 'tennis', label: '网球', sources: ['atp'] },
  { id: 'racing', label: '赛车', sources: ['f1'] },
  { id: 'football_us', label: '橄榄球', sources: ['nfl'] }
];

var CORE_SOURCES = ['epl', 'nba', 'cba'];

function own(obj, key) {
  return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
}

function statusColor(status) {
  if (status === 'pre') {
    return '#3CD3FE';
  }
  if (status === 'live') {
    return '#FF4245';
  }
  return '#8E8E93';
}

function teamKey(ev, side) {
  var def = SOURCES[ev.sourceKey];
  var t = side === 'away' ? ev.away : ev.home;
  if (!def || !t || !t.teamId) {
    return '';
  }
  return String(def.cid) + ':' + String(t.teamId);
}

/* 单日查询：startTime=endTime=dateKey，服务端只返回当天数据（实测约省 60%~96% 流量），低 fetch 性能设备友好。 */
function nowMs() {
  return new Date().getTime();
}

function urlQQList(cid, dateKey) {
  return QQ_BASE + 'matchUnion/list?today=' + dateKey + '&startTime=' + dateKey + '&endTime=' + dateKey +
    '&columnId=' + String(cid) + '&index=3&isInit=true&timestamp=' + String(nowMs()) + '&from=PC';
}

function urlQQStat(mid) {
  return QQ_BASE + 'kbs/matchStat?mid=' + encodeURIComponent(String(mid || '')) + '&from=sportsh5';
}

function normalizeRound(desc, league) {
  var s = tb(desc);
  if (!s) {
    return '';
  }
  if (sw(s, league)) {
    s = tb(s.substring(String(league).length));
  }
  if (sw(s, '·')) {
    s = tb(s.substring(1));
  }
  if (!s) {
    return '';
  }
  if (sw(s, '常规赛第')) {
    s = s.substring(3);
  }
  return Fmt.cut(s, 9);
}

function qqStatus(source) {
  var mp = String(source.matchPeriod === null || source.matchPeriod === undefined ? '0' : source.matchPeriod);
  var lt = String(source.liveType === null || source.liveType === undefined ? '' : source.liveType);
  var q = tb(source.quarter || source.quarterDesc || '');
  if (mp === '0') {
    return { status: 'pre', statusText: '未开始' };
  }
  if (mp === '1' || (lt === '3' && mp === '2' && q === '进行中')) {
    if (!q || q === '未开始') {
      q = '进行中';
    }
    return { status: 'live', statusText: Fmt.cut(q, 6) };
  }
  return { status: 'post', statusText: '已结束' };
}

function parseQQEvent(a, def, dateKey) {
  if (!a || !a.leftId || !a.rightId || !a.leftName || !a.rightName || !a.mid) {
    return null;
  }
  var st = Fmt.parseLocal(a.startTime);
  if (!st || st.key !== dateKey) {
    return null;
  }
  var ss = qqStatus(a);
  var pre = ss.status === 'pre';
  var round = normalizeRound(a.matchDesc, def.league);
  var meta = def.league + (round ? ' · ' + round : '');
  return {
    id: 'qq:' + String(a.mid),
    source: 'qq',
    sourceKey: def.key,
    kind: 'team',
    sport: def.sport,
    sportName: def.sportName,
    league: def.league,
    leagueShort: def.league,
    round: round,
    stage: '',
    meta: Fmt.cut(meta, 15),
    date: dateKey,
    time: st.time,
    ts: st.ts,
    status: ss.status,
    statusText: ss.statusText,
    mid: String(a.mid),
    home: {
      id: String(def.cid) + ':' + String(a.leftId),
      teamId: String(a.leftId),
      name: tb(a.leftFullCnName || a.leftName),
      short: tb(a.leftName),
      score: pre ? '' : Fmt.cleanNumStr(a.leftGoal || '0')
    },
    away: {
      id: String(def.cid) + ':' + String(a.rightId),
      teamId: String(a.rightId),
      name: tb(a.rightFullCnName || a.rightName),
      short: tb(a.rightName),
      score: pre ? '' : Fmt.cleanNumStr(a.rightGoal || '0')
    }
  };
}

function parseQQList(text, def, dateKey) {
  var j = JSON.parse(text);
  var root = j && j.data ? j.data : {};
  var arr = own(root, dateKey) ? root[dateKey] : null;
  if (!arr) {
    arr = [];
    for (var k in root) {
      if (own(root, k) && root[k] && root[k].length) {
        for (var z = 0; z < root[k].length; z += 1) {
          arr.push(root[k][z]);
        }
      }
    }
  }
  var out = [];
  var seen = {};
  for (var i = 0; i < arr.length; i += 1) {
    var ev = parseQQEvent(arr[i], def, dateKey);
    if (!ev || seen[ev.id]) {
      continue;
    }
    seen[ev.id] = true;
    out.push(ev);
  }
  out.sort(compareByTime);
  return out;
}

function compareByTime(a, b) {
  var ta = a && a.ts ? a.ts : 0;
  var tbv = b && b.ts ? b.ts : 0;
  var pa = a && a.status === 'pre' ? 1 : 0;
  var pb = b && b.status === 'pre' ? 1 : 0;
  if (pa !== pb) {
    return pa - pb;
  }
  if (pa === 1) {
    return ta - tbv;
  }
  return tbv - ta;
}

function compareByTimeDesc(a, b) {
  return (b && b.ts ? b.ts : 0) - (a && a.ts ? a.ts : 0);
}

function sortForDisplay(events) {
  var live = [];
  var pre = [];
  var post = [];
  for (var i = 0; events && i < events.length; i += 1) {
    var e = events[i];
    if (!e) {
      continue;
    }
    if (e.status === 'live') {
      live.push(e);
    } else if (e.status === 'pre') {
      pre.push(e);
    } else {
      post.push(e);
    }
  }
  live.sort(compareByTime);
  pre.sort(compareByTime);
  post.sort(compareByTimeDesc);
  return live.concat(pre, post);
}

function fetchQQList(key, dateKey, done, timeoutMs) {
  var def = SOURCES[key];
  if (!def) {
    done(null, 'source');
    return false;
  }
  var limit = timeoutMs && timeoutMs < 8000 ? timeoutMs : 8000;
  Net.request(urlQQList(def.cid, dateKey), {
    onSuccess: function (text) {
      var events;
      try {
        events = parseQQList(text, def, dateKey);
      } catch (err) {
        done(null, 'parse');
        return;
      }
      done({ events: events, recent: [] }, null);
    },
    onFail: function (code) {
      done(null, code || 'network');
    }
  }, limit, QQ_HEADERS);
  return true;
}

export default {
  SOURCES: SOURCES,
  TABS: TAB_LIST,
  CORE_SOURCES: CORE_SOURCES,
  statusColor: statusColor,
  teamKey: teamKey,
  urlQQList: urlQQList,
  urlQQStat: urlQQStat,
  normalizeRound: normalizeRound,
  qqStatus: qqStatus,
  parseQQList: parseQQList,
  compareByTime: compareByTime,
  compareByTimeDesc: compareByTimeDesc,
  sortForDisplay: sortForDisplay,
  fetchQQList: fetchQQList
};
