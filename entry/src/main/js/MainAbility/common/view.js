/**
 * 列表卡片与首页视图模型：赛事卡片、首页关注动态、分类筛选。
 * 纯 ES5、零正则字面量。
 */
import Fmt from './fmt.js';

var COLOR_MUTED = '#B3B3B8';
var COLOR_TEXT = '#FFFFFF';
var COLOR_LIVE = '#FF4245';
var COLOR_ACCENT = '#3CD3FE';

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
  var t = side === 'away' ? ev.away : ev.home;
  if (!t || !t.teamId) {
    return '';
  }
  return t.id ? String(t.id) : '';
}

function compareByTime(a, b) {
  var ta = a && a.ts ? a.ts : 0;
  var tb = b && b.ts ? b.ts : 0;
  var pa = a && a.status === 'pre' ? 1 : 0;
  var pb = b && b.status === 'pre' ? 1 : 0;
  if (pa !== pb) {
    return pa - pb;
  }
  if (pa === 1) {
    return ta - tb;
  }
  return tb - ta;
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
  post.sort(function (a, b) {
    return (b && b.ts ? b.ts : 0) - (a && a.ts ? a.ts : 0);
  });
  var out = [];
  var k;
  for (k = 0; k < live.length; k += 1) {
    out.push(live[k]);
  }
  for (k = 0; k < pre.length; k += 1) {
    out.push(pre[k]);
  }
  for (k = 0; k < post.length; k += 1) {
    out.push(post[k]);
  }
  return out;
}

function isEventFollowed(ev, followedEvents) {
  for (var i = 0; followedEvents && i < followedEvents.length; i += 1) {
    if (followedEvents[i] && followedEvents[i].id === ev.id) {
      return true;
    }
  }
  return false;
}

function teamFollowed(key, teams) {
  if (!key) {
    return false;
  }
  for (var i = 0; teams && i < teams.length; i += 1) {
    if (teams[i] && teams[i].key === key) {
      return true;
    }
  }
  return false;
}

function isEventFollowedByTeam(ev, teams) {
  if (ev.kind !== 'team') {
    return false;
  }
  var hk = teamKey(ev, 'home');
  var ak = teamKey(ev, 'away');
  return teamFollowed(hk, teams) || teamFollowed(ak, teams);
}

function isImportant(ev, teams, followedEvents) {
  return isEventFollowed(ev, followedEvents) || isEventFollowedByTeam(ev, teams);
}

function monogram(name) {
  var s = Fmt.trimBlank(name || '');
  if (!s) {
    return '·';
  }
  var c = s.charAt(0);
  var code = s.charCodeAt(0);
  if (code >= 97 && code <= 122) {
    return String.fromCharCode(code - 32);
  }
  return c;
}

function raceShortMeta(ev) {
  var name = String(ev.raceName || '');
  if (Fmt.contains(name, '大奖赛')) {
    name = name.split('大奖赛').join('');
  }
  return 'F1 · ' + name;
}

function cardMeta(ev, compact) {
  var base = ev.kind === 'racing' ? raceShortMeta(ev) : String(ev.meta || ev.league || '');
  if (ev.recent) {
    if (ev.kind === 'racing') {
      base = '近期 · ' + String(ev.raceName || '').split('大奖赛').join('');
    } else {
      base = '近期 · ' + base;
    }
  }
  return compact ? Fmt.cut(base, 10) : Fmt.cut(base, 14);
}

function participantColors(ev) {
  var hc = COLOR_TEXT;
  var ac = COLOR_TEXT;
  if (ev.status === 'post' || ev.status === 'live') {
    var hs = Fmt.num(ev.home.score);
    var as = Fmt.num(ev.away.score);
    if (hs > as) {
      ac = COLOR_MUTED;
    } else if (as > hs) {
      hc = COLOR_MUTED;
    }
  }
  return { h: hc, a: ac };
}

function cardRow(ev, teams, followedEvents, compact, extra) {
  var colors = participantColors(ev);
  var important = isImportant(ev, teams, followedEvents);
  var row = {
    showEventCard: true,
    isEventRow: true,
    isFocusEvent: false,
    isFocusRow: false,
    isLabel: false,
    isEmptyRow: false,
    isRace: ev.kind === 'racing',
    isTeamCard: ev.kind !== 'racing',
    cardBg: '#1C1C1E',
    metaColor: important ? '#FFD600' : '#B3B3B8',
    metaText: cardMeta(ev, compact),
    statusText: ev.statusText || '',
    statusColor: statusColor(ev.status),
    homeName: ev.home.short || ev.home.name || '',
    awayName: ev.away.short || ev.away.name || '',
    homeScore: ev.home.score || '',
    awayScore: ev.away.score || '',
    homeColor: colors.h,
    awayColor: colors.a,
    raceName: ev.raceName || '',
    line1: '',
    line2: '',
    followed: important,
    ev: ev
  };
  if (ev.kind === 'racing') {
    var pod = ev.podium || [];
    if (pod.length > 0) {
      row.line1 = '冠军  ' + Fmt.cut(pod[0].name || pod[0].short, 16);
      row.line2 = pod.length > 1 ? '亚军  ' + Fmt.cut(pod[1].name || pod[1].short, 16) : ev.circuit;
    } else {
      row.line1 = '等待发车';
      row.line2 = ev.date ? Fmt.shortDate(ev.date) + ' ' + ev.time + ' 正赛' : '赛程待定';
    }
  }
  if (extra) {
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) {
        row[k] = extra[k];
      }
    }
  }
  return row;
}

function labelRow(text, action) {
  return {
    isLabel: true,
    showEventCard: false,
    isFocusEvent: false,
    isEventRow: false,
    isFocusRow: false,
    isEmptyRow: false,
    labelText: text,
    actionText: action || '',
    ev: null
  };
}

function emptyRow(title, sub, action) {
  return {
    isEmptyRow: true,
    showEventCard: false,
    isFocusEvent: false,
    isEventRow: false,
    isFocusRow: false,
    isLabel: false,
    emptyTitle: title,
    emptySub: sub,
    emptyAction: action || '',
    ev: null
  };
}

function onboardRow(title, sub, action) {
  return {
    isFocusRow: true,
    isOnboard: true,
    showEventCard: false,
    isFocusEvent: false,
    isEventRow: false,
    isLabel: false,
    isEmptyRow: false,
    onboardTitle: title,
    onboardSub: sub,
    onboardAction: action,
    ev: null
  };
}

/**
 * 首页模型：关注动态（首条关注赛事 / 关注引导）+ 今日赛事（关注赛事优先）。
 * loading / errorCount 用于空态文案。
 */
function buildHomeModel(events, teams, followedEvents, loading, errorCount, compact) {
  var sorted = sortForDisplay(events || []);
  var followed = [];
  var others = [];
  for (var i = 0; i < sorted.length; i += 1) {
    if (isImportant(sorted[i], teams, followedEvents)) {
      followed.push(sorted[i]);
    } else {
      others.push(sorted[i]);
    }
  }
  var rows = [];
  rows.push(labelRow(followed.length ? '关注动态 · ' + followed.length + ' 场' : '关注动态', '管理 ›'));
  var focusEv = followed.length ? followed[0] : null;
  if (focusEv) {
    rows.push(cardRow(focusEv, teams, followedEvents, compact, { cardBg: '#10263A', isFocusEvent: true }));
  } else if ((teams && teams.length) || (followedEvents && followedEvents.length)) {
    rows.push(onboardRow('关注对象今日暂无赛事',
      '已关注 ' + (teams ? teams.length : 0) + ' 支主队 · ' + (followedEvents ? followedEvents.length : 0) + ' 场赛事',
      '查看关注 ›'));
  } else {
    rows.push(onboardRow('关注主队与赛事', '首页优先展示他们的比分与动态', '去关注 ›'));
  }
  rows.push(labelRow('今日赛事', '全部 ›'));
  var list = [];
  var k;
  for (k = 1; k < followed.length; k += 1) {
    list.push(followed[k]);
  }
  for (k = 0; k < others.length; k += 1) {
    list.push(others[k]);
  }
  for (k = 0; k < list.length; k += 1) {
    rows.push(cardRow(list[k], teams, followedEvents, compact, {}));
  }
  if (!list.length) {
    if (loading) {
      rows.push(emptyRow('正在加载赛事…', '正在同步今日比分', ''));
    } else if (errorCount > 0) {
      rows.push(emptyRow('暂时无法获取赛事', '请检查网络后重试', '重新加载'));
    } else {
      rows.push(emptyRow('今日暂无赛事', '可前往分类查看其他运动或日期', '查看全部赛事'));
    }
  }
  return {
    feed: rows,
    followedCount: followed.length,
    focusId: focusEv ? focusEv.id : ''
  };
}

function buildFilterRows(events, tabId, teams, followedEvents, compact) {
  var rows = [];
  var sorted = sortForDisplay(events || []);
  for (var i = 0; i < sorted.length; i += 1) {
    var ev = sorted[i];
    if (tabId !== 'all' && ev.sport !== tabId) {
      continue;
    }
    rows.push(cardRow(ev, teams, followedEvents, compact, {}));
  }
  return rows;
}

function makeTeam(ev, side) {
  var t = side === 'away' ? ev.away : ev.home;
  if (!t) {
    return null;
  }
  if (ev.kind === 'tennis') {
    var aid = t.id ? t.id : (side === 'away' ? ev.away.name : ev.home.name);
    return {
      key: 'atp:' + String(aid),
      name: t.name || t.short || '选手',
      short: Fmt.cut(t.short || t.name || '选手', 8),
      league: 'ATP',
      sport: 'tennis'
    };
  }
  var key = teamKey(ev, side);
  if (!key) {
    return null;
  }
  return {
    key: key,
    name: t.name || t.short || '主队',
    short: Fmt.cut(t.short || t.name || '主队', 5),
    league: ev.league || '',
    sport: ev.sport || 'football'
  };
}

function findTeam(ev, side) {
  return makeTeam(ev, side);
}

export default {
  statusColor: statusColor,
  isEventFollowed: isEventFollowed,
  teamFollowed: teamFollowed,
  isEventFollowedByTeam: isEventFollowedByTeam,
  isImportant: isImportant,
  monogram: monogram,
  cardMeta: cardMeta,
  cardRow: cardRow,
  buildHomeModel: buildHomeModel,
  buildFilterRows: buildFilterRows,
  makeTeam: makeTeam,
  findTeam: findTeam
};
