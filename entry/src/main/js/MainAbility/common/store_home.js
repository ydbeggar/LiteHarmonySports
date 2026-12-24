/**
 * 本地持久化（精简版：首页）。
 * 关注主队 / 关注赛事 / 详情交接改走 @system.file 小文件（fsq 队列）：
 *   sp/tm.txt 关注主队 JSON；sp/ev0.txt + sp/ev1.txt 关注赛事 JSON（每文件 ≤3900B）；
 *   sp/dt.txt 详情交接单场 JSON；设置仍存 @system.storage（小值 <128B）。
 * v1.0.0 把大 JSON 写 @system.storage（单值必须 <128 字节，真机静默写失败）已废弃。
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

export default {
  loadSettings: loadSettings,
  loadTeams: loadTeams,
  loadEvents: loadEvents,
  saveDetail: saveDetail
};