/**
 * 首页视图模型（仅含首页所需卡片与关注动态，减少首页包体）。
 * 纯 ES5、零正则字面量；排序复用 data 源门面 sports_feed.sortForDisplay（不再重复实现）。
 */
import Fmt from './fmt.js';
import Sports from './sports_feed.js';

var COLOR_MUTED = '#B3B3B8';
var COLOR_TEXT = '#FFFFFF';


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
  var hk = Sports.teamKey(ev, 'home');
  var ak = Sports.teamKey(ev, 'away');
  return teamFollowed(hk, teams) || teamFollowed(ak, teams);
}

function isImportant(ev, teams, followedEvents) {
  return isEventFollowed(ev, followedEvents) || isEventFollowedByTeam(ev, teams);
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

/* v1.0.1：首页卡片放大（避免文字贴边/行间过挤）。FIT 卡高 108 / 行高 114；圆屏卡高 104 / 行高 110。 */
function cardRow(ev, teams, followedEvents, compact, extra) {
  var colors = participantColors(ev);
  var important = isImportant(ev, teams, followedEvents);
  var row = {
    rowH: compact ? 110 : 114,
    showEventCard: true,
    isRace: ev.kind === 'racing',
    isTeamCard: ev.kind !== 'racing',
    cardBg: '#1C1C1E',
    metaColor: important ? '#FFD600' : '#B3B3B8',
    metaText: cardMeta(ev, compact),
    statusText: ev.statusText || '',
    statusColor: Sports.statusColor(ev.status),
    homeName: ev.home.short || ev.home.name || '',
    awayName: ev.away.short || ev.away.name || '',
    homeScore: ev.home.score || '',
    awayScore: ev.away.score || '',
    homeColor: colors.h,
    awayColor: colors.a,
    line1: '',
    line2: '',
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
      row[k] = extra[k];
    }
  }
  return row;
}

function labelRow(text, action) {
  return {
    rowH: 34,
    isLabel: true,
    labelText: text,
    actionText: action || ''
  };
}

function emptyRow(title, sub, action, compact) {
  return {
    rowH: compact ? 148 : 158,
    isEmptyRow: true,
    emptyTitle: title,
    emptySub: sub,
    emptyAction: action || ''
  };
}

function onboardRow(title, sub, action) {
  return {
    rowH: 108,
    isFocusRow: true,
    isOnboard: true,
    onboardTitle: title,
    onboardSub: sub,
    onboardAction: action
  };
}

/**
 * 首页模型：关注动态（首条关注赛事 / 关注引导）+ 今日赛事（关注赛事优先）。
 * loading / errorCount 用于空态文案。
 */
function buildHomeModel(events, teams, followedEvents, loading, errorCount, compact) {
  var sorted = Sports.sortForDisplay(events || []);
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
  rows.push(labelRow(followed.length ? '关注动态 · ' + followed.length + ' 场' : '关注动态', '管理 ›', compact));
  var focusEv = followed.length ? followed[0] : null;
  if (focusEv) {
    rows.push(cardRow(focusEv, teams, followedEvents, compact, { cardBg: '#10263A', isFocusEvent: true }));
  } else if ((teams && teams.length) || (followedEvents && followedEvents.length)) {
    rows.push(onboardRow('关注对象今日暂无赛事',
      '已关注 ' + (teams ? teams.length : 0) + ' 支主队 · ' + (followedEvents ? followedEvents.length : 0) + ' 场赛事',
      '查看关注 ›', compact));
  } else {
    rows.push(onboardRow('关注主队与赛事', '首页优先展示比分与动态', '去关注 ›', compact));
  }
  rows.push(labelRow('今日赛事', '全部 ›', compact));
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
      rows.push(emptyRow('正在加载赛事…', '正在同步今日比分', '', compact));
    } else if (errorCount > 0) {
      rows.push(emptyRow('暂时无法获取赛事', '请检查网络后重试', '重新加载', compact));
    } else {
      rows.push(emptyRow('今日暂无赛事', '可前往分类查看其他运动或日期', '查看全部赛事', compact));
    }
  }
  return {
    feed: rows,
    focusId: focusEv ? focusEv.id : ''
  };
}

export default {
  isImportant: isImportant,
  buildHomeModel: buildHomeModel
};