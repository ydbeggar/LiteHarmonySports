/**
 * 本地持久化（精简版：分类赛程页）。
 * 关注主队 / 关注赛事 / 详情交接走 @system.file 小文件（fsq 队列）；
 * 设置与最近分类（小值 <128B）仍存 @system.storage。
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
    if (done) {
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

function parseSettings(raw) {
  var s = String(raw || '11');
  return { alert: s.charAt(0) !== '0', keepOn: s.length < 2 ? true : s.charAt(1) !== '0' };
}

function loadSettings(done) {
  get(KEY_SETTINGS, '11', function (raw) {
    if (done) {
      done(parseSettings(raw));
    }
  });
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

function saveTab(id, done) {
  set(KEY_TAB, String(id || 'all'), done);
}

function loadTab(done) {
  get(KEY_TAB, 'all', function (raw) {
    if (done) {
      done(raw || 'all');
    }
  });
}

export default {
  loadSettings: loadSettings,
  loadTeams: loadTeams,
  loadEvents: loadEvents,
  saveDetail: saveDetail,
  saveTab: saveTab,
  loadTab: loadTab
};