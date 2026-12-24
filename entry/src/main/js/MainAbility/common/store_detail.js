/**
 * 本地持久化（精简版：赛事详情页）。
 * 关注主队 / 关注赛事 / 详情交接走 @system.file 小文件（fsq 队列）：
 *   sp/tm.txt 关注主队 JSON；sp/ev0.txt + sp/ev1.txt 关注赛事 JSON（每文件 ≤3900B，
 *   按场次整条切分：超预算的后续场次整条丢弃）；sp/dt.txt 详情交接单场 JSON；
 *   设置仍存 @system.storage（小值 <128B）。
 */
import storage from '@system.storage';
import Fs from './fsq.js';

var F_TEAMS = Fs.DIR + '/tm.txt';
var F_EV0 = Fs.DIR + '/ev0.txt';
var F_EV1 = Fs.DIR + '/ev1.txt';
var F_DETAIL = Fs.DIR + '/dt.txt';
var KEY_SETTINGS = 'sp_set_v1';
var READ_TIMEOUT_MS = 600;
var MAX_TEAMS = 12;
var MAX_EVENTS = 10;

function loadSettings(done) {
  var finished = false;
  var timer = 0;
  function complete(raw) {
    if (finished) {
      return;
    }
    finished = true;
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (done) {
      var s = String(raw || '11');
      done({ alert: s.charAt(0) !== '0', keepOn: s.length < 2 ? true : s.charAt(1) !== '0' });
    }
  }
  try {
    storage.get({
      key: KEY_SETTINGS,
      default: '11',
      success: function (value) {
        complete(typeof value === 'string' ? value : '11');
      },
      fail: function () {
        complete('11');
      }
    });
    if (!finished) {
      timer = setTimeout(function () {
        timer = 0;
        complete('11');
      }, READ_TIMEOUT_MS);
    }
  } catch (err) {
    complete('11');
  }
}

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

function loadTeams(done) {
  Fs.rd(F_TEAMS, function (raw) {
    if (done) {
      done(parseTeams(raw));
    }
  });
}

function saveTeams(list, done) {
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
  Fs.wr(F_TEAMS, text, done);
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
        if (done) {
          done(false, false);
        }
      });
      return;
    }
    if (list.length >= MAX_TEAMS) {
      if (done) {
        done(false, true);
      }
      return;
    }
    list.push(team);
    saveTeams(list, function () {
      if (done) {
        done(true, false);
      }
    });
  });
}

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
      if (done) {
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
        if (done) {
          done(false, false);
        }
      });
      return;
    }
    if (list.length >= MAX_EVENTS) {
      if (done) {
        done(false, true);
      }
      return;
    }
    list.push(ev);
    saveEvents(list, function () {
      if (done) {
        done(true, false);
      }
    });
  });
}

function syncFollowedEvent(ev, done) {
  loadEvents(function (list) {
    var idx = indexOfEvent(list, ev.id);
    if (idx < 0) {
      if (done) {
        done(false);
      }
      return;
    }
    list[idx] = ev;
    saveEvents(list, function () {
      if (done) {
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
    if (done) {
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
    if (done) {
      done(ev);
    }
  });
}

export default {
  loadSettings: loadSettings,
  loadTeams: loadTeams,
  loadEvents: loadEvents,
  loadDetail: loadDetail,
  toggleTeam: toggleTeam,
  toggleEvent: toggleEvent,
  syncFollowedEvent: syncFollowedEvent,
  saveDetail: saveDetail
};