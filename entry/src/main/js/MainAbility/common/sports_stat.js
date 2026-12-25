/**
 * 体育数据层（腾讯体育技术统计与事件/阵容解析，精简实现；纯 ES5、零正则字面量）。
 */
import Net from './net.js';
import Fmt from './fmt_detail.js';

var QQ_HEADERS = { 'Referer': 'https://sports.qq.com/' };
var QQ_BASE = 'https://matchweb.sports.qq.com/';
var PERIOD_CN = { '1st': '第1节', '2nd': '第2节', '3rd': '第3节', '4th': '第4节' };

function dataRow(left, mid, right, tone) {
  return { isLabel: false, left: left, mid: mid, right: right, tone: tone || '' };
}

function labelRow(text) {
  return { isLabel: true, text: text, left: '', mid: '', right: '', tone: '' };
}

function statusColor(status) {
  return status === 'pre' ? '#3CD3FE' : (status === 'live' ? '#FF4245' : '#8E8E93');
}

function urlQQStat(mid) {
  return QQ_BASE + 'kbs/matchStat?mid=' + encodeURIComponent(String(mid || '')) + '&from=sportsh5';
}

function qqStatus(source) {
  var mp = String(source.matchPeriod === null || source.matchPeriod === undefined ? '0' : source.matchPeriod);
  var lt = String(source.liveType === null || source.liveType === undefined ? '' : source.liveType);
  var q = Fmt.trimBlank(source.quarter || source.quarterDesc || '');
  if (mp === '0') {
    return { status: 'pre', statusText: '未开始' };
  }
  if (mp === '1' || (lt === '3' && mp === '2' && q === '进行中')) {
    return { status: 'live', statusText: Fmt.cut(!q || q === '未开始' ? '进行中' : q, 6) };
  }
  return { status: 'post', statusText: '已结束' };
}

function applyTeamInfo(ev, info) {
  if (!info) {
    return;
  }
  var ss = qqStatus(info);
  var pre = ss.status === 'pre';
  ev.status = ss.status;
  ev.statusText = ss.statusText;
  if (info.leftGoal !== undefined && info.leftGoal !== null && String(info.leftGoal) !== '') {
    ev.home.score = pre ? '' : Fmt.cleanNumStr(info.leftGoal);
  }
  if (info.rightGoal !== undefined && info.rightGoal !== null && String(info.rightGoal) !== '') {
    ev.away.score = pre ? '' : Fmt.cleanNumStr(info.rightGoal);
  }
  if (info.leftFullCnName) {
    ev.home.name = Fmt.trimBlank(info.leftFullCnName);
  }
  if (info.rightFullCnName) {
    ev.away.name = Fmt.trimBlank(info.rightFullCnName);
  }
  if (info.leftName) {
    ev.home.short = Fmt.trimBlank(info.leftName);
  }
  if (info.rightName) {
    ev.away.short = Fmt.trimBlank(info.rightName);
  }
  var st = Fmt.parseLocal(info.startTime);
  if (st) {
    ev.time = st.time;
  }
}

function mapPeriodLabel(label) {
  var s = Fmt.trimBlank(label);
  if (PERIOD_CN[s]) {
    return PERIOD_CN[s];
  }
  return Fmt.startsWith(s, '加时') ? s : Fmt.cut(s, 6);
}

function addPeriodRows(statRows, pg) {
  if (!pg || !pg.head || !pg.rows || pg.rows.length < 2) {
    return;
  }
  var head = pg.head;
  var hr = pg.rows[0] || [];
  var ar = pg.rows[1] || [];
  for (var i = 0; i < head.length; i += 1) {
    var label = mapPeriodLabel(head[i]);
    if (!label || label.indexOf('总') >= 0) {
      continue;
    }
    var hv = hr[i + 1] === undefined || hr[i + 1] === null ? '-' : String(hr[i + 1]);
    var av = ar[i + 1] === undefined || ar[i + 1] === null ? '-' : String(ar[i + 1]);
    if (hv === '-' && av === '-') {
      continue;
    }
    statRows.push(dataRow(Fmt.cut(hv, 6), label, Fmt.cut(av, 6), ''));
  }
}

function eventTone(type) {
  if (type === '进球' || type === '点球' || type === '乌龙球') {
    return '#30D158';
  }
  if (type === '黄牌') {
    return '#FFD600';
  }
  if (type === '红牌' || type === '两黄变红') {
    return '#FF4245';
  }
  return '';
}

function buildFootballMore(d, moreRows) {
  var fes = d.footballEvents || [];
  var count = 0;
  for (var i = 0; i < fes.length; i += 1) {
    var e = fes[i];
    if (!e) {
      continue;
    }
    var type = Fmt.trimBlank(e.type || '');
    if (type !== '进球' && type !== '点球' && type !== '乌龙球' && type !== '黄牌' && type !== '红牌' && type !== '两黄变红') {
      continue;
    }
    if (count === 0) {
      moreRows.push(labelRow('关键事件'));
    }
    if (count < 14) {
      var side = e.side === 'left' ? '主' : '客';
      moreRows.push(dataRow(Fmt.trimBlank(e.time || '') + "'" + side,
        Fmt.cut(Fmt.trimBlank(e.playerName || '') || '球员', 8), type, eventTone(type)));
    }
    count += 1;
  }
  var squad = d.squard || [];
  var addedLine = false;
  function addPlayer(side, p) {
    if (!p || !p.playerName) {
      return;
    }
    if (!addedLine) {
      moreRows.push(labelRow('首发阵容'));
      addedLine = true;
    }
    moreRows.push(dataRow(side, Fmt.cut(Fmt.trimBlank(p.playerName) + (p.jerseyNum ? ' #' + p.jerseyNum : ''), 10), '首发', ''));
  }
  for (var r = 0; r < squad.length; r += 1) {
    if (!squad[r]) {
      continue;
    }
    addPlayer('主', squad[r].left);
    addPlayer('客', squad[r].right);
  }
}

function topScorers(arr) {
  var out = [];
  for (var i = 0; arr && i < arr.length; i += 1) {
    var row = arr[i].row;
    if (!row || row.length < 6 || !Fmt.trimBlank(row[0] || '')) {
      continue;
    }
    var pname = Fmt.trimBlank(row[1] || '');
    if (!pname || pname === '统计' || pname === '合计' || pname === '总计') {
      continue;
    }
    out.push({ name: pname, pts: Fmt.num(row[3]), reb: Fmt.trimBlank(row[4] || '0'), ast: Fmt.trimBlank(row[5] || '0') });
  }
  out.sort(function (a, b) { return b.pts - a.pts; });
  return out.slice(0, 5);
}

function scorerRows(list, moreRows, title) {
  if (!list.length) {
    return;
  }
  moreRows.push(labelRow(title));
  for (var i = 0; i < list.length; i += 1) {
    moreRows.push(dataRow(String(list[i].pts) + '分', Fmt.cut(list[i].name, 8),
      Fmt.cut(list[i].reb + '板 ' + list[i].ast + '助', 8), ''));
  }
}

function buildBasketballMore(d, moreRows) {
  var ps = d.playerStats || {};
  var left = topScorers(ps.left || []);
  var right = topScorers(ps.right || []);
  scorerRows(left, moreRows, '主队主要球员');
  scorerRows(right, moreRows, '客队主要球员');
  var mpArr = d.maxPlayers || [];
  if (!left.length && !right.length && mpArr.length) {
    moreRows.push(labelRow('得分王'));
    for (var m = 0; m < mpArr.length && m < 4; m += 1) {
      var mp = mpArr[m];
      if (!mp) {
        continue;
      }
      if (mp.leftPlayer && mp.leftPlayer.name) {
        moreRows.push(dataRow('主', Fmt.cut(mp.leftPlayer.name, 8), Fmt.cut(mp.leftVal + (mp.text || '分'), 8), ''));
      }
      if (mp.rightPlayer && mp.rightPlayer.name) {
        moreRows.push(dataRow('客', Fmt.cut(mp.rightPlayer.name, 8), Fmt.cut(mp.rightVal + (mp.text || '分'), 8), ''));
      }
    }
  }
}

function buildInfoRows(ev, moreRows) {
  if (moreRows.length) {
    return;
  }
  moreRows.push(labelRow('赛事信息'));
  moreRows.push(dataRow('赛事', Fmt.cut(ev.league + (ev.round ? ' · ' + ev.round : ''), 10), '', ''));
  moreRows.push(dataRow('时间', ev.date + ' ' + ev.time, '', ''));
  moreRows.push(dataRow('状态', ev.statusText, '', statusColor(ev.status)));
}

function parseQQStat(text, ev) {
  var j = JSON.parse(text);
  var d = j && j.data ? j.data : {};
  applyTeamInfo(ev, d.teamInfo);
  var statRows = [];
  var moreRows = [];
  var statTitle = '技术统计';
  var moreTitle = '事件与阵容';
  var pre = ev.status === 'pre';
  if (!pre) {
    addPeriodRows(statRows, d.periodGoals);
    var ts = d.teamStats || [];
    for (var i = 0; i < ts.length; i += 1) {
      var s = ts[i];
      var label = s ? Fmt.trimBlank(s.text || '') : '';
      if (!label) {
        continue;
      }
      statRows.push(dataRow(Fmt.cut(Fmt.cleanNumStr(s.leftVal), 7), Fmt.cut(label, 7), Fmt.cut(Fmt.cleanNumStr(s.rightVal), 7), ''));
    }
  }
  if (ev.sport === 'football') {
    buildFootballMore(d, moreRows);
    moreTitle = moreRows.length ? '事件与阵容' : '赛事信息';
  } else if (ev.sport === 'basketball') {
    buildBasketballMore(d, moreRows);
    moreTitle = moreRows.length ? '球员数据' : '赛事信息';
  } else {
    moreTitle = '赛事信息';
  }
  if (pre) {
    buildInfoRows(ev, moreRows);
    if (!moreRows.length) {
      moreRows.push(labelRow('比赛尚未开始'));
    }
  }
  if (!moreRows.length) {
    moreRows.push(labelRow('暂无更多详情'));
  }
  return { statTitle: statTitle, moreTitle: moreTitle, statRows: statRows, moreRows: moreRows, updated: !!d.teamInfo };
}

function fetchStat(ev, done) {
  if (!ev || ev.source !== 'qq' || !ev.mid) {
    return false;
  }
  Net.request(urlQQStat(ev.mid), {
    onSuccess: function (text) {
      var res;
      try {
        res = parseQQStat(text, ev);
      } catch (err) {
        if (typeof done === 'function') {
          done(null, 'parse');
        }
        return;
      }
      if (typeof done === 'function') {
        done(res, null);
      }
    },
    onFail: function (code) {
      if (typeof done === 'function') {
        done(null, code || 'network');
      }
    }
  }, 10000, QQ_HEADERS);
  return true;
}

export default {
  urlQQStat: urlQQStat,
  parseQQStat: parseQQStat,
  fetchStat: fetchStat
};