/**
 * 体育数据层（ESPN）：ATP 网球与 F1 赛程解析（精简实现，纯 ES5、零正则字面量）。
 */
import Net from './net.js';
import Fmt from './fmt.js';
import Q from './sports_qq.js';

var ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/';
var SOURCES = {
  atp: { key: 'atp', type: 'tennis', sport: 'tennis', league: 'ATP', sportName: '网球', path: 'tennis/atp' },
  f1: { key: 'f1', type: 'racing', sport: 'racing', league: 'F1', sportName: '赛车', path: 'racing/f1' }
};
var GP_CN = {
  'Abu Dhabi GP': '阿布扎比大奖赛', 'Australian GP': '澳大利亚大奖赛', 'Chinese GP': '中国大奖赛',
  'Japanese GP': '日本大奖赛', 'Bahrain GP': '巴林大奖赛', 'Saudi Arabian GP': '沙特大奖赛',
  'Miami GP': '迈阿密大奖赛', 'Canadian GP': '加拿大大奖赛', 'Monaco GP': '摩纳哥大奖赛',
  'Spanish GP': '西班牙大奖赛', 'Austrian GP': '奥地利大奖赛', 'British GP': '英国大奖赛',
  'Belgian GP': '比利时大奖赛', 'Hungarian GP': '匈牙利大奖赛', 'Dutch GP': '荷兰大奖赛',
  'Italian GP': '意大利大奖赛', 'Azerbaijan GP': '阿塞拜疆大奖赛', 'Singapore GP': '新加坡大奖赛',
  'United States GP': '美国大奖赛', 'Mexico City GP': '墨西哥城大奖赛', 'São Paulo GP': '圣保罗大奖赛',
  'Las Vegas GP': '拉斯维加斯大奖赛', 'Qatar GP': '卡塔尔大奖赛', 'Madrid GP': '马德里大奖赛',
  'Barcelona GP': '巴塞罗那大奖赛'
};
var TOUR_CN = {
  'Next Gen ATP Finals': 'ATP新生力量总决赛', 'Nitto ATP Finals': 'ATP年终总决赛',
  'Australian Open': '澳网', 'French Open': '法网', 'Wimbledon': '温网', 'US Open': '美网'
};
var SESSION_CN = {
  'FP1': '第一次练习', 'FP2': '第二次练习', 'FP3': '第三次练习', 'Qual': '排位赛',
  'Sprint': '冲刺赛', 'Sprint Qual': '冲刺排位', 'Race': '正赛', 'Warm Up': '热身'
};
var TYPE_CN = { "Men's Singles": '男单', "Women's Singles": '女单', "Men's Doubles": '男双', "Women's Doubles": '女双' };
var STAGE_CN = {
  'Final': '决赛', 'Semifinal': '半决赛', 'Semifinals': '半决赛',
  'Quarterfinal': '1/4决赛', 'Quarterfinals': '1/4决赛', 'Round of 16': '16强',
  'Round of 32': '32强', 'Round of 64': '64强', 'Group Stage': '小组赛', 'Round Robin': '小组赛'
};

function own(obj, key) {
  return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
}

function urlEspn(path, dateKey, dated) {
  return ESPN_BASE + path + '/scoreboard' + (dated ? '?dates=' + Fmt.compactKey(dateKey) : '');
}

function mapLookup(map, raw, raw2) {
  var s = Fmt.trimBlank(raw);
  var sh = raw2 === undefined ? '' : Fmt.trimBlank(raw2);
  if (own(map, s)) {
    return map[s];
  }
  if (sh && own(map, sh)) {
    return map[sh];
  }
  for (var k in map) {
    if (own(map, k) && (s.indexOf(k) >= 0 || (sh && sh.indexOf(k) >= 0))) {
      return map[k];
    }
  }
  return '';
}

function tennisTourCN(raw, shortName) {
  return mapLookup(TOUR_CN, raw, shortName) || Fmt.cut(Fmt.trimBlank(shortName) || Fmt.trimBlank(raw) || 'ATP', 10);
}

function pickCompetitor(comps) {
  var home = null;
  var away = null;
  var i;
  for (i = 0; i < comps.length; i += 1) {
    var c = comps[i];
    if (!c) {
      continue;
    }
    if (c.homeAway === 'home' && !home) {
      home = c;
    } else if (c.homeAway === 'away' && !away) {
      away = c;
    }
  }
  if (!home || !away) {
    home = comps[0] || null;
    away = comps[1] || null;
  }
  return { home: home, away: away };
}

function tennisAthlete(c, seed) {
  var a = c && c.athlete ? c.athlete : {};
  return {
    id: String(c && c.id ? c.id : ''),
    name: Fmt.trimBlank(a.displayName || a.fullName || '选手'),
    short: Fmt.trimBlank(a.shortName || a.displayName || a.fullName || '选手'),
    score: '',
    seed: seed,
    country: a.flag && a.flag.alt ? a.flag.alt : ''
  };
}

function parseTennisComp(comp) {
  if (!comp || !comp.id) {
    return null;
  }
  var local = Fmt.localDateTime(comp.date || comp.startDate);
  if (!local || !local.key) {
    return null;
  }
  var pick = pickCompetitor(comp.competitors || []);
  if (!pick.home || !pick.away) {
    return null;
  }
  var hs = Number(pick.home.curatedRank && pick.home.curatedRank.current);
  var as = Number(pick.away.curatedRank && pick.away.curatedRank.current);
  var home = tennisAthlete(pick.home, isFinite(hs) && hs > 0 && hs < 90 ? hs : 0);
  var away = tennisAthlete(pick.away, isFinite(as) && as > 0 && as < 90 ? as : 0);
  var hls = pick.home.linescores || [];
  var als = pick.away.linescores || [];
  var setCount = hls.length > als.length ? hls.length : als.length;
  if (setCount > 5) {
    setCount = 5;
  }
  var sets = [];
  var hw = 0;
  var aw = 0;
  for (var i = 0; i < setCount; i += 1) {
    var hc = hls[i] || {};
    var ac = als[i] || {};
    var hv = hc.value === null || hc.value === undefined ? '' : String(hc.value);
    var av = ac.value === null || ac.value === undefined ? '' : String(ac.value);
    if (hc.winner === true || (!hv && !av && ac.winner !== true && Number(hv) > Number(av))) {
      hw += 1;
    }
    if (ac.winner === true) {
      aw += 1;
    }
    sets.push({ h: hv, a: av });
  }
  var st = comp.status && comp.status.type ? comp.status.type : {};
  var status = st.state === 'in' ? 'live' : (st.state === 'post' ? 'post' : 'pre');
  var desc = Fmt.trimBlank(st.description || '');
  var statusText = status === 'post' ? '已结束' : (status === 'live' ? (!desc || desc === 'In Progress' ? '进行中' : Fmt.cut(desc, 6)) : '未开始');
  if (status !== 'pre') {
    home.score = String(hw);
    away.score = String(aw);
  }
  var typeLabel = TYPE_CN[comp.type && comp.type.text ? comp.type.text : "Men's Singles"] || Fmt.cut((comp.type && comp.type.text) || '单打', 4);
  var stageRaw = comp.round && comp.round.displayName ? comp.round.displayName : '';
  var stage = stageRaw ? (STAGE_CN[stageRaw] || Fmt.cut(stageRaw, 6)) : '';
  var note = comp.notes && comp.notes.length && comp.notes[0] && comp.notes[0].text ? Fmt.cut(Fmt.trimBlank(comp.notes[0].text), 150) : '';
  var venue = comp.venue ? Fmt.trimBlank(comp.venue.fullName || comp.venue.court || '') : '';
  return {
    id: 'atp:' + String(comp.id), source: 'espn', sourceKey: 'atp', kind: 'tennis', sport: 'tennis',
    sportName: '网球', league: 'ATP', leagueShort: 'ATP', round: typeLabel, stage: stage,
    tour: Fmt.cut(Fmt.trimBlank(comp._tour || ''), 10), meta: 'ATP · ' + typeLabel,
    detailMeta: Fmt.cut((comp._tour || '') + ' · ' + typeLabel, 16), date: local.key, time: local.time,
    ts: local.ts, status: status, statusText: statusText, mid: '', home: home, away: away,
    sets: sets, note: note, venue: venue, recent: false
  };
}

function parseTennis(text, def, dateKey, withRecent) {
  var j = JSON.parse(text);
  var tournaments = j && j.events ? j.events : [];
  var events = [];
  var others = [];
  for (var t = 0; t < tournaments.length; t += 1) {
    var tour = tournaments[t];
    if (!tour) {
      continue;
    }
    var tourShort = tennisTourCN(tour.name || tour.shortName || '', tour.shortName || '');
    var groups = tour.groupings || [];
    for (var g = 0; g < groups.length; g += 1) {
      var comps = groups[g] && groups[g].competitions ? groups[g].competitions : [];
      for (var c = 0; c < comps.length; c += 1) {
        if (comps[c]) {
          comps[c]._tour = tourShort;
        }
        var ev = parseTennisComp(comps[c]);
        if (!ev) {
          continue;
        }
        if (ev.date === dateKey) {
          if (events.length < 24) {
            events.push(ev);
          }
        } else {
          others.push(ev);
        }
      }
    }
  }
  events.sort(Q.compareByTime);
  var recent = [];
  if (withRecent && !events.length && others.length) {
    others.sort(Q.compareByTimeDesc);
    for (var r = 0; r < others.length && recent.length < 3; r += 1) {
      others[r].recent = true;
      recent.push(others[r]);
    }
  }
  return { events: events, recent: recent };
}

function raceNameCN(ev) {
  var shortName = Fmt.trimBlank(ev && ev.shortName ? ev.shortName : '');
  var fullName = Fmt.trimBlank(ev && ev.name ? ev.name : '');
  return mapLookup(GP_CN, shortName, fullName) || Fmt.cut(shortName || fullName || 'F1大奖赛', 10);
}

function sessionStateText(c) {
  var state = c && c.status && c.status.type ? c.status.type.state : 'pre';
  return state === 'post' ? '已结束' : (state === 'in' ? '进行中' : '未开始');
}

function parseF1Event(ev) {
  if (!ev || !ev.competitions || !ev.competitions.length) {
    return null;
  }
  var comps = ev.competitions;
  var race = null;
  var sessions = [];
  for (var i = 0; i < comps.length; i += 1) {
    var c = comps[i];
    if (!c) {
      continue;
    }
    var abbr = c.type && c.type.abbreviation ? String(c.type.abbreviation) : '';
    if (abbr === 'Race' && !race) {
      race = c;
    }
    var dt = Fmt.localDateTime(c.date || c.startDate);
    if (dt && dt.key) {
      sessions.push({
        abbr: abbr || 'Session', name: SESSION_CN[abbr] || Fmt.cut(abbr || '场次', 6),
        date: Fmt.shortDate(dt.key), time: dt.time, ts: dt.ts, statusText: sessionStateText(c)
      });
    }
  }
  race = race || comps[comps.length - 1];
  var start = race ? Fmt.localDateTime(race.date || race.startDate || ev.date || '') : null;
  if (!start || !start.key) {
    return null;
  }
  var state = race.status && race.status.type ? race.status.type.state : 'pre';
  var status = state === 'in' ? 'live' : (state === 'post' ? 'post' : 'pre');
  var podium = [];
  var list = race.competitors || [];
  for (var p = 0; p < list.length && podium.length < 12; p += 1) {
    var ca = list[p];
    if (!ca) {
      continue;
    }
    var ath = ca.athlete || {};
    podium.push({
      pos: Number(ca.order) || (p + 1),
      name: Fmt.trimBlank(ath.displayName || ath.fullName || '车手'),
      short: Fmt.trimBlank(ath.shortName || ath.displayName || ath.fullName || '车手'),
      country: ath.flag && ath.flag.alt ? ath.flag.alt : ''
    });
  }
  podium.sort(function (a, b) { return (a.pos || 99) - (b.pos || 99); });
  var raceName = raceNameCN(ev);
  var circuit = ev.circuit && ev.circuit.fullName ? Fmt.trimBlank(ev.circuit.fullName) : '';
  var loc = '';
  if (ev.circuit && ev.circuit.address) {
    loc = Fmt.trimBlank(ev.circuit.address.city || '');
    if (ev.circuit.address.country) {
      loc += (loc ? ' · ' : '') + Fmt.trimBlank(ev.circuit.address.country);
    }
  }
  sessions.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
  return {
    id: 'f1:' + String(ev.id || '') + ':' + String(race.id || 'race'), source: 'espn', sourceKey: 'f1',
    kind: 'racing', sport: 'racing', sportName: '赛车', league: 'F1', leagueShort: 'F1', round: raceName,
    stage: '', meta: Fmt.cut('F1 · ' + raceName, 15), detailMeta: Fmt.cut('F1 · ' + raceName, 16),
    date: start.key, time: start.time, ts: start.ts, status: status,
    statusText: status === 'post' ? '已结束' : (status === 'live' ? '进行中' : '未开始'), mid: '',
    home: { id: '', teamId: '', name: '', short: '', score: '' },
    away: { id: '', teamId: '', name: '', short: '', score: '' },
    raceName: raceName, circuit: circuit, location: loc, sessions: sessions, podium: podium,
    laps: race.status && race.status.period ? Number(race.status.period) || 0 : 0, recent: false
  };
}

function parseF1(text, def, dateKey, withRecent) {
  var j = JSON.parse(text);
  var list = j && j.events ? j.events : [];
  var events = [];
  var others = [];
  for (var i = 0; i < list.length; i += 1) {
    var ev = parseF1Event(list[i]);
    if (!ev) {
      continue;
    }
    if (ev.date === dateKey) {
      events.push(ev);
    } else {
      others.push(ev);
    }
  }
  events.sort(Q.compareByTime);
  var recent = [];
  if (withRecent && !events.length && others.length) {
    others.sort(Q.compareByTimeDesc);
    for (var r = 0; r < others.length && recent.length < 1; r += 1) {
      others[r].recent = true;
      recent.push(others[r]);
    }
  }
  return { events: events, recent: recent };
}


/* dated=true：按日期取赛程，今日无赛程时回退默认赛程（dated=false，带近期回顾）。 */
function fetchEspn(def, dateKey, dated, isToday, done) {
  Net.request(urlEspn(def.path, dateKey, dated), {
    onSuccess: function (text) {
      var res;
      try {
        res = def.type === 'tennis' ? parseTennis(text, def, dateKey, !dated) : parseF1(text, def, dateKey, !dated);
      } catch (err) {
        res = { events: [], recent: [] };
      }
      if (!dated) {
        if (res.recent && res.recent.length) {
          res.events = res.recent;
        }
      } else if (!res.events.length && isToday) {
        fetchEspn(def, dateKey, false, false, done);
        return;
      }
      done(res, null);
    },
    onFail: function (code) {
      if (dated) {
        done(null, code || 'network');
      } else {
        done({ events: [], recent: [] }, null);
      }
    }
  }, 14000, null);
}

function fetchEspnSource(key, dateKey, isToday, done) {
  fetchEspn(SOURCES[key], dateKey, true, isToday, done);
  return true;
}

export default {
  urlEspn: urlEspn,
  parseTennis: parseTennis,
  parseF1: parseF1,
  fetchEspnSource: fetchEspnSource
};