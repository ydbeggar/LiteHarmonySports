/**
 * 本地持久化（全量版：关注页 / 设置页）。
 * 关注主队 / 关注赛事 / 详情交接走 @system.file 小文件（fsq 队列）：
 *   sp/tm.txt 关注主队 JSON；sp/ev0.txt + sp/ev1.txt 关注赛事 JSON（每文件 ≤3900B，
 *   按场次整条切分：超预算的后续场次整条丢弃）；sp/dt.txt 详情交接单场 JSON；
 *   设置（"11"）与最近分类（all/...）是小值，仍存 @system.storage（<128B）。
 * v1.0.0 把大 JSON 写 @system.storage（单值必须 <128 字节，真机静默写失败）已废弃。
 */
import storage from '@system.storage';
import Fs from './fsq.js';

var F_TEAMS = Fs.DIR + '/tm.txt';
var F_EV0 = Fs.DIR + '/ev0.txt';
var F_EV1 = Fs.DIR + '/ev1.txt';
var F_DETAIL = Fs.DIR + '/dt.txt';
var KEY_SETTINGS = 'sp_set_v1';
var KEY_TAB = 'sp_tab_v1';
var READ_TIMEOUT_MS = 600;
var WRITE_TIMEOUT_MS = 300;
var MAX_TEAMS = 12;
var MAX_EVENTS = 10;

function get(key, fallback, done) {
  var finished = false;
  var timer = 0;
  function complete(value) {
    if (finished) {
      return;
    }
    finished = true;
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    done(value);
  }
  try {
    storage.get({
      key: key,
      default: fallback,
      success: function (value) {
        complete(typeof value === 'string' ? value : fallback);
      },
      fail: function () {
        complete(fallback);
      }
    });
    if (!finished) {
      timer = setTimeout(function () {
        timer = 0;
        complete(fallback);
      }, READ_TIMEOUT_MS);
    }
  } catch (err) {
    complete(fallback);
  }
}

function set(key, value, done) {
  var finished = false;
  var timer = 0;
  function complete(ok) {
    if (finished) {
      return;
    }
    finished = true;
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (typeof done === 'function') {
      done(ok);
    }
  }
  try {
    storage.set({
      key: key,
      value: value,
      success: function () {
        complete(true);
      },
      fail: function () {
        complete(false);
      }
    });
    if (!finished) {
      timer = setTimeout(function () {
        timer = 0;
        complete(true);
      }, WRITE_TIMEOUT_MS);
    }
  } catch (err) {
    complete(false);
  }
}

/* ----------------------------- 设置 ----------------------------- */
/* sp_set_v1: "11" => alert=on, keepOn=on */

function parseSettings(raw) {
  var s = String(raw || '11');
  return { alert: s.charAt(0) !== '0', keepOn: s.length < 2 ? true : s.charAt(1) !== '0' };
}

function loadSettings(done) {
  get(KEY_SETTINGS, '11', function (raw) {
    if (typeof done === 'function') {
      done(parseSettings(raw));
    }
  });
}

function saveSettings(alertOn, keepOn, done) {
  set(KEY_SETTINGS, (alertOn ? '1' : '0') + (keepOn ? '1' : '0'), done);
}

/* ----------------------------- 主队 ----------------------------- */

function parseTeams(raw) {
  var out = [];
  if (!raw) {
    return out;
  }
  try {
    var arr = JSON.parse(raw);
    for (var i = 0; arr && i < arr.length && out.length < MAX_TEAMS; i += 1) {
      var t = arr[i];
      if (t && t.key && t.name) {
        out.push({
          key: String(t.key),
          name: String(t.name),
          short: String(t.short || t.name),
          league: String(t.league || ''),
          sport: String(t.sport || 'football')
        });
      }
    }
  } catch (err) {
    out = [];
  }
  return out;
}

function encodeTeams(list) {
  var out = [];
  for (var i = 0; list && i < list.length && i < MAX_TEAMS; i += 1) {
    if (list[i] && list[i].key) {
      out.push(list[i]);
    }
  }
  var text = '[]';
  try {
    text = JSON.stringify(out);
  } catch (err) {
    text = '[]';
  }
  return text;
}

function loadTeams(done) {
  Fs.rd(F_TEAMS, function (raw) {
    if (typeof done === 'function') {
      done(parseTeams(raw));
    }
  });
}

function saveTeams(list, done) {
  Fs.wr(F_TEAMS, encodeTeams(list), done);
}

function hasTeam(list, key) {
  for (var i = 0; i < list.length; i += 1) {
    if (list[i].key === key) {
      return true;
    }
  }
  return false;
}

function toggleTeam(team, done) {
  loadTeams(function (list) {
    if (hasTeam(list, team.key)) {
      var next = [];
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].key !== team.key) {
          next.push(list[i]);
        }
      }
      saveTeams(next, function () {
        if (typeof done === 'function') {
          done(false, false);
        }
      });
      return;
    }
    if (list.length >= MAX_TEAMS) {
      if (typeof done === 'function') {
        done(false, true);
      }
      return;
    }
    list.push(team);
    saveTeams(list, function () {
      if (typeof done === 'function') {
        done(true, false);
      }
    });
  });
}

/* ----------------------------- 赛事 ----------------------------- */

function parseEvents(raw) {
  if (!raw) {
    return [];
  }
  try {
    var arr = JSON.parse(raw);
    if (!arr || typeof arr.length !== 'number') {
      return [];
    }
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX_EVENTS; i += 1) {
      var e = arr[i];
      if (e && e.id && e.sport && e.home && e.away) {
        out.push(e);
      }
    }
    return out;
  } catch (err) {
    return [];
  }
}

function loadEvents(done) {
  Fs.rd(F_EV0, function (raw0) {
    Fs.rd(F_EV1, function (raw1) {
      var out = parseEvents(raw0).concat(parseEvents(raw1));
      if (out.length > MAX_EVENTS) {
        out.length = MAX_EVENTS;
      }
      if (typeof done === 'function') {
        done(out);
      }
    });
  });
}

/* 关注赛事写入：按场次整条装入 ev0 → ev1（各 ≤3900B），再后面的整条丢弃。 */
function saveEvents(list, done) {
  var a = [];
  var b = [];
  var ua = 2;
  var ub = 2;
  for (var i = 0; list && i < list.length && i < MAX_EVENTS; i += 1) {
    var e = list[i];
    if (!e || !e.id) {
      continue;
    }
    var s = '';
    try {
      s = JSON.stringify(e);
    } catch (err) {
      s = '';
    }
    if (!s) {
      continue;
    }
    var n = Fs.u8(s);
    var ca = a.length > 0 ? 1 : 0;
    var cb = b.length > 0 ? 1 : 0;
    if (!b.length && ua + n + ca <= Fs.BUDGET) {
      a.push(s);
      ua += n + ca;
    } else if (ub + n + cb <= Fs.BUDGET) {
      b.push(s);
      ub += n + cb;
    }
  }
  Fs.wr(F_EV0, '[' + a.join(',') + ']', function () {
    Fs.wr(F_EV1, '[' + b.join(',') + ']', done);
  });
}

function indexOfEvent(list, id) {
  for (var i = 0; i < list.length; i += 1) {
    if (list[i].id === id) {
      return i;
    }
  }
  return -1;
}

function toggleEvent(ev, done) {
  loadEvents(function (list) {
    var idx = indexOfEvent(list, ev.id);
    if (idx >= 0) {
      list.splice(idx, 1);
      saveEvents(list, function () {
        if (typeof done === 'function') {
          done(false, false);
        }
      });
      return;
    }
    if (list.length >= MAX_EVENTS) {
      if (typeof done === 'function') {
        done(false, true);
      }
      return;
    }
    list.push(ev);
    saveEvents(list, function () {
      if (typeof done === 'function') {
        done(true, false);
      }
    });
  });
}

function syncFollowedEvent(ev, done) {
  loadEvents(function (list) {
    var idx = indexOfEvent(list, ev.id);
    if (idx < 0) {
      if (typeof done === 'function') {
        done(false);
      }
      return;
    }
    list[idx] = ev;
    saveEvents(list, function () {
      if (typeof done === 'function') {
        done(true);
      }
    });
  });
}

/* --------------------------- 详情交接 --------------------------- */

function saveDetail(ev, done) {
  var text = '';
  try {
    text = JSON.stringify(ev);
  } catch (err) {
    text = '';
  }
  if (!text || Fs.u8(text) > Fs.BUDGET) {
    if (typeof done === 'function') {
      done(false);
    }
    return;
  }
  Fs.wr(F_DETAIL, text, done);
}

function loadDetail(done) {
  Fs.rd(F_DETAIL, function (raw) {
    var ev = null;
    if (raw) {
      try {
        var obj = JSON.parse(raw);
        if (obj && obj.id && obj.sport && obj.home && obj.away) {
          ev = obj;
        }
      } catch (err) {
        ev = null;
      }
    }
    if (typeof done === 'function') {
      done(ev);
    }
  });
}

/* --------------------------- 最近分类 --------------------------- */

function saveTab(id, done) {
  set(KEY_TAB, String(id || 'all'), done);
}

function loadTab(done) {
  get(KEY_TAB, 'all', function (raw) {
    if (typeof done === 'function') {
      done(raw || 'all');
    }
  });
}

export default {
  MAX_TEAMS: MAX_TEAMS,
  MAX_EVENTS: MAX_EVENTS,
  parseSettings: parseSettings,
  loadSettings: loadSettings,
  saveSettings: saveSettings,
  parseTeams: parseTeams,
  encodeTeams: encodeTeams,
  loadTeams: loadTeams,
  saveTeams: saveTeams,
  hasTeam: hasTeam,
  toggleTeam: toggleTeam,
  parseEvents: parseEvents,
  loadEvents: loadEvents,
  saveEvents: saveEvents,
  indexOfEvent: indexOfEvent,
  toggleEvent: toggleEvent,
  syncFollowedEvent: syncFollowedEvent,
  saveDetail: saveDetail,
  loadDetail: loadDetail,
  saveTab: saveTab,
  loadTab: loadTab
};