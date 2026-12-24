/**
 * 赛事详情视图模型：概况 / 数据（盘分·正赛成绩·技术统计）/ 事件与阵容（精简实现，纯 ES5）。
 */
import Fmt from './fmt_detail.js';

function dataRow(left, mid, right, tone) {
  return { isLabel: false, left: left, mid: mid, right: right, tone: tone || '' };
}

function labelRow(text, tone) {
  return { isLabel: true, text: text, left: '', mid: '', right: '', tone: tone || '' };
}

function statusColor(status) {
  return status === 'pre' ? '#3CD3FE' : (status === 'live' ? '#FF4245' : '#8E8E93');
}

function teamKey(ev, side) {
  var t = side === 'away' ? ev.away : ev.home;
  if (!t || !t.teamId) {
    return '';
  }
  return t.id ? String(t.id) : '';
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
  return teamFollowed(teamKey(ev, 'home'), teams) || teamFollowed(teamKey(ev, 'away'), teams);
}

function monogram(name) {
  var s = Fmt.trimBlank(name || '');
  if (!s) {
    return '·';
  }
  var code = s.charCodeAt(0);
  return code >= 97 && code <= 122 ? String.fromCharCode(code - 32) : s.charAt(0);
}

function participantColors(ev) {
  var hc = '#FFFFFF';
  var ac = '#FFFFFF';
  if (ev.status === 'post' || ev.status === 'live') {
    var hs = Fmt.num(ev.home.score);
    var as = Fmt.num(ev.away.score);
    if (hs > as) {
      ac = '#B3B3B8';
    } else if (as > hs) {
      hc = '#B3B3B8';
    }
  }
  return { h: hc, a: ac };
}

function makeTeam(ev, side) {
  var t = side === 'away' ? ev.away : ev.home;
  if (!t) {
    return null;
  }
  if (ev.kind === 'tennis') {
    var aid = t.id ? t.id : (side === 'away' ? ev.away.name : ev.home.name);
    return { key: 'atp:' + String(aid), name: t.name || t.short || '选手', short: Fmt.cut(t.short || t.name || '选手', 8), league: 'ATP', sport: 'tennis' };
  }
  var key = teamKey(ev, side);
  if (!key) {
    return null;
  }
  return { key: key, name: t.name || t.short || '主队', short: Fmt.cut(t.short || t.name || '主队', 5), league: ev.league || '', sport: ev.sport || 'football' };
}

function detailDateLine(ev) {
  if (ev.kind === 'racing') {
    return Fmt.dateLabel(ev.date) + ' ' + ev.time + ' 发车';
  }
  var base = Fmt.dateLabel(ev.date) + ' ' + ev.time;
  return ev.kind === 'tennis' && ev.stage ? ev.stage + ' · ' + base : base;
}

function buildEventInfoMore(ev) {
  return [
    labelRow('赛事信息'),
    dataRow('赛事', Fmt.cut(ev.meta || ev.league, 10)),
    dataRow('时间', Fmt.shortDate(ev.date) + ' ' + ev.time),
    dataRow('状态', ev.statusText || '', '', statusColor(ev.status))
  ];
}

function chunkLines(text, size, maxLines) {
  var s = Fmt.trimBlank(text || '');
  var out = [];
  var step = size > 0 ? size : 16;
  for (var i = 0; i < s.length && out.length < maxLines; i += step) {
    out.push(s.substring(i, i + step));
  }
  return out;
}

function buildTennisStats(ev) {
  var rows = [];
  var sets = ev.sets || [];
  for (var i = 0; i < sets.length; i += 1) {
    rows.push(dataRow(sets[i].h === '' ? '-' : String(sets[i].h), '第' + String(i + 1) + '盘', sets[i].a === '' ? '-' : String(sets[i].a)));
  }
  if (rows.length) {
    rows.push(dataRow(ev.home.score === '' ? '-' : String(ev.home.score), '总盘数', ev.away.score === '' ? '-' : String(ev.away.score), '#3CD3FE'));
  }
  if (!rows.length) {
    rows.push(dataRow('', '比赛尚未开始', ''));
  }
  return rows;
}

function buildTennisMore(ev) {
  var rows = [
    labelRow('赛事信息'),
    dataRow('赛事', Fmt.cut(ev.tour || 'ATP', 9)),
    dataRow('轮次', Fmt.cut(String(ev.round || '单打') + (ev.stage ? ' · ' + ev.stage : ''), 9)),
    dataRow('时间', Fmt.shortDate(ev.date) + ' ' + ev.time),
    dataRow('状态', ev.statusText || '', '', statusColor(ev.status))
  ];
  if (ev.venue) {
    rows.push(dataRow('场地', Fmt.cut(ev.venue, 10)));
  }
  if (ev.note) {
    rows.push(labelRow('比赛备注'));
    var lines = chunkLines(ev.note, 16, 6);
    for (var i = 0; i < lines.length; i += 1) {
      rows.push(labelRow(lines[i], '#B3B3B8'));
    }
  }
  return rows;
}

function buildRaceStats(ev) {
  var rows = [];
  var pod = ev.podium || [];
  for (var i = 0; i < pod.length && rows.length < 12; i += 1) {
    var p = pod[i];
    var suffix = p.pos === 1 || i === 0 ? '冠军' : '';
    rows.push(dataRow('P' + String(p.pos || (i + 1)), Fmt.cut(p.name || p.short, 11), suffix, suffix ? '#FFD600' : ''));
  }
  if (!rows.length) {
    rows.push(dataRow('', '发车顺位待定', ''));
  }
  return rows;
}

function buildRaceMore(ev) {
  var rows = [];
  var sessions = ev.sessions || [];
  if (sessions.length) {
    rows.push(labelRow('比赛周末'));
    for (var i = 0; i < sessions.length; i += 1) {
      var s = sessions[i];
      rows.push(dataRow(s.date, s.name, s.statusText, s.statusText === '进行中' ? '#FF4245' : ''));
    }
  }
  rows.push(labelRow('赛道信息'));
  if (ev.circuit) {
    rows.push(dataRow('赛道', Fmt.cut(ev.circuit, 10)));
  }
  if (ev.location) {
    rows.push(dataRow('地点', Fmt.cut(ev.location, 10)));
  }
  rows.push(dataRow('时间', Fmt.shortDate(ev.date) + ' ' + ev.time));
  return rows;
}

function buildDetailBase(ev, teams, followedEvents) {
  var hm = makeTeam(ev, 'home');
  var am = makeTeam(ev, 'away');
  var hf = hm ? teamFollowed(hm.key, teams) : false;
  var af = am ? teamFollowed(am.key, teams) : false;
  var ef = isEventFollowed(ev, followedEvents);
  var showFollow = ev.kind === 'team' || ev.kind === 'tennis';
  var c = participantColors(ev);
  var racing = ev.kind === 'racing';
  var scoreText = function (side) {
    var v = side === 'home' ? ev.home.score : ev.away.score;
    return ev.status === 'pre' || v === '' ? '–' : String(v);
  };
  var base = {
    isRace: racing,
    isTennis: ev.kind === 'tennis',
    isTeam: ev.kind === 'team',
    titleText: ev.leagueShort || '赛事',
    metaText: Fmt.cut(ev.detailMeta || ev.meta || ev.league || '', 17),
    dateLine: Fmt.cut(detailDateLine(ev), 20),
    statusText: ev.statusText || '',
    statusColor: statusColor(ev.status),
    homeName: Fmt.cut(ev.home.short || ev.home.name || '', 12),
    awayName: Fmt.cut(ev.away.short || ev.away.name || '', 12),
    homeScore: racing ? '' : scoreText('home'),
    awayScore: racing ? '' : scoreText('away'),
    homeColor: c.h,
    awayColor: c.a,
    homeMono: monogram(ev.home.short || ev.home.name),
    awayMono: monogram(ev.away.short || ev.away.name),
    raceName: racing ? (ev.raceName || 'F1大奖赛') : '',
    raceNote1: racing ? (ev.circuit || '') : '',
    raceNote2: racing ? (ev.location || '') : '',
    showTeamFollow: showFollow,
    homeFollowed: hf,
    awayFollowed: af,
    homeFollowText: '',
    awayFollowText: '',
    followedEvent: ef,
    starIcon: ef ? '/common/ic_star_fill.png' : '/common/ic_star.png',
    statTitle: '技术统计',
    moreTitle: '事件与阵容',
    statRows: [],
    moreRows: [],
    homeTeamKey: hm ? hm.key : '',
    awayTeamKey: am ? am.key : '',
    homeTeamShort: hm ? hm.short : '',
    awayTeamShort: am ? am.short : ''
  };
  if (showFollow) {
    if (ev.kind === 'tennis') {
      base.homeFollowText = hf ? '已关注' : '关注选手';
      base.awayFollowText = af ? '已关注' : '关注选手';
    } else {
      base.homeFollowText = (hf ? '已关注 ' : '关注 ') + Fmt.cut(ev.home.short || ev.home.name || '主队', 4);
      base.awayFollowText = (af ? '已关注 ' : '关注 ') + Fmt.cut(ev.away.short || ev.away.name || '主队', 4);
    }
  }
  if (racing) {
    base.statTitle = '正赛成绩';
    base.moreTitle = '比赛周末';
    base.statRows = buildRaceStats(ev);
    base.moreRows = buildRaceMore(ev);
  } else if (ev.kind === 'tennis') {
    base.statTitle = '盘分';
    base.moreTitle = '赛事信息';
    base.statRows = buildTennisStats(ev);
    base.moreRows = buildTennisMore(ev);
  } else {
    base.moreRows = buildEventInfoMore(ev);
  }
  return base;
}

export default {
  makeTeam: makeTeam,
  buildDetailBase: buildDetailBase,
  chunkLines: chunkLines
};