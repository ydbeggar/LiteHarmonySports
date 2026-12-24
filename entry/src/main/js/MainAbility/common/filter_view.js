/**
 * 分类筛选视图模型（仅含筛选列表所需卡片逻辑，减少分类页包体）。
 * 纯 ES5、零正则字面量；排序复用 data 源门面 sports_feed.sortForDisplay（不再重复实现）。
 */
import Fmt from './fmt.js';
import Sports from './sports_feed.js';

var COLOR_MUTED = '#B3B3B8';
var COLOR_TEXT = '#FFFFFF';

function cardMeta(ev, compact) {
  var base;
  if (ev.kind === 'racing') {
    base = String(ev.raceName || '').split('大奖赛').join('');
    base = (ev.recent ? '近期 · ' : 'F1 · ') + base;
  } else {
    base = String(ev.meta || ev.league || '');
    if (ev.recent) {
      base = '近期 · ' + base;
    }
  }
  return Fmt.cut(base, compact ? 10 : 14);
}

function isImportant(ev, teams, followedEvents) {
  var i;
  for (i = 0; followedEvents && i < followedEvents.length; i += 1) {
    if (followedEvents[i] && followedEvents[i].id === ev.id) {
      return true;
    }
  }
  if (ev.kind !== 'team') {
    return false;
  }
  var hk = Sports.teamKey(ev, 'home');
  var ak = Sports.teamKey(ev, 'away');
  for (i = 0; teams && i < teams.length; i += 1) {
    if (teams[i] && ((hk && teams[i].key === hk) || (ak && teams[i].key === ak))) {
      return true;
    }
  }
  return false;
}

function cardRow(ev, teams, followedEvents, compact) {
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
  var row = {
    rowH: compact ? 96 : 100,
    showEventCard: true,
    isRace: ev.kind === 'racing',
    isTeamCard: ev.kind !== 'racing',
    cardBg: '#1C1C1E',
    metaColor: isImportant(ev, teams, followedEvents) ? '#FFD600' : '#B3B3B8',
    metaText: cardMeta(ev, compact),
    statusText: ev.statusText || '',
    statusColor: Sports.statusColor(ev.status),
    homeName: ev.home.short || ev.home.name || '',
    awayName: ev.away.short || ev.away.name || '',
    homeScore: ev.home.score || '',
    awayScore: ev.away.score || '',
    homeColor: hc,
    awayColor: ac,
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
  return row;
}

function buildFilterRows(events, tabId, teams, followedEvents, compact) {
  var rows = [];
  var sorted = Sports.sortForDisplay(events || []);
  for (var i = 0; i < sorted.length; i += 1) {
    var ev = sorted[i];
    if (tabId !== 'all' && ev.sport !== tabId) {
      continue;
    }
    rows.push(cardRow(ev, teams, followedEvents, compact));
  }
  return rows;
}

export default {
  buildFilterRows: buildFilterRows
};