/**
 * 日期、时间与文本格式化（纯 ES5、零正则字面量）。
 * 日期键统一为本地 YYYY-MM-DD；腾讯时间按本地时间解析，ESPN ISO 时间按 UTC 解析后转本地。
 */

var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad2(n) {
  var v = Number(n) || 0;
  return v < 10 ? '0' + String(v) : String(v);
}

function isDigits(s) {
  if (!s || !s.length) {
    return false;
  }
  for (var i = 0; i < s.length; i += 1) {
    var c = s.charCodeAt(i);
    if (c < 48 || c > 57) {
      return false;
    }
  }
  return true;
}

function keyOfDate(d) {
  return String(d.getFullYear()) + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function dateFromKey(key) {
  var s = String(key || '');
  var p = s.split('-');
  if (p.length !== 3 || !isDigits(p[0]) || !isDigits(p[1]) || !isDigits(p[2])) {
    return new Date();
  }
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
}

function todayKey() {
  return keyOfDate(new Date());
}

function addDays(key, delta) {
  var d = dateFromKey(key);
  d.setDate(d.getDate() + Number(delta || 0));
  return keyOfDate(d);
}

function dateLabel(key) {
  var d = dateFromKey(key);
  return String(d.getMonth() + 1) + '月' + String(d.getDate()) + '日 ' + WEEK[d.getDay()];
}

function shortDate(key) {
  var d = dateFromKey(key);
  return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function compactKey(key) {
  return String(key || '').split('-').join('');
}

function timeLabel(d) {
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

/** 本地时间字符串 "YYYY-MM-DD HH:mm:ss" → { key, time, ts } */
function parseLocal(text) {
  var s = String(text || '');
  if (s.length < 16) {
    return null;
  }
  var y = Number(s.substring(0, 4));
  var m = Number(s.substring(5, 7));
  var d = Number(s.substring(8, 10));
  var hh = Number(s.substring(11, 13));
  var mm = Number(s.substring(14, 16));
  var ss = s.length >= 19 ? Number(s.substring(17, 19)) : 0;
  if (!isFinite(y) || !isFinite(m) || !isFinite(d)) {
    return null;
  }
  var dt = new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);
  return { key: keyOfDate(dt), time: pad2(hh || 0) + ':' + pad2(mm || 0), ts: dt.getTime() };
}

/** ISO 8601（Z 或 ±HH:MM）→ 毫秒时间戳；无需依赖引擎的 Date 字符串解析。 */
function parseIsoMs(text) {
  var s = String(text || '');
  if (s.length < 16) {
    return 0;
  }
  var y = Number(s.substring(0, 4));
  var mo = Number(s.substring(5, 7));
  var d = Number(s.substring(8, 10));
  var hh = Number(s.substring(11, 13));
  var mm = Number(s.substring(14, 16));
  var ss = s.length >= 19 ? Number(s.substring(17, 19)) : 0;
  if (!isFinite(y) || !isFinite(mo) || !isFinite(d)) {
    return 0;
  }
  var ms = Date.UTC(y, mo - 1, d, hh || 0, mm || 0, ss || 0);
  var tail = s.substring(19);
  if (tail.indexOf('+') === 0 || tail.indexOf('-') === 0) {
    var sign = tail.charAt(0) === '-' ? -1 : 1;
    var oh = Number(tail.substring(1, 3));
    var om = Number(tail.substring(4, 6));
    if (isFinite(oh) && isFinite(om)) {
      ms -= sign * (oh * 60 + om) * 60000;
    }
  }
  return ms;
}

function localParts(ms) {
  var d = new Date(Number(ms) || 0);
  return { key: keyOfDate(d), time: timeLabel(d), ts: d.getTime(), weekday: WEEK[d.getDay()] };
}

function localDateTime(iso) {
  var ms = parseIsoMs(iso);
  if (!ms) {
    return { key: '', time: '', ts: 0, weekday: '' };
  }
  return localParts(ms);
}

/** 逐字符去首尾空白（Lite 引擎不支持正则字面量）。 */
function trimBlank(s) {
  var t = s === null || s === undefined ? '' : String(s);
  var a = 0;
  var b = t.length;
  while (a < b && (t.charCodeAt(a) === 32 || t.charCodeAt(a) === 9 || t.charCodeAt(a) === 10 || t.charCodeAt(a) === 13)) {
    a += 1;
  }
  while (b > a && (t.charCodeAt(b - 1) === 32 || t.charCodeAt(b - 1) === 9 || t.charCodeAt(b - 1) === 10 || t.charCodeAt(b - 1) === 13)) {
    b -= 1;
  }
  return t.substring(a, b);
}

function cut(s, max) {
  var t = String(s || '');
  var limit = Number(max) || 0;
  if (limit <= 0 || t.length <= limit) {
    return t;
  }
  if (limit <= 1) {
    return '…';
  }
  return t.substring(0, limit - 1) + '…';
}

function startsWith(s, prefix) {
  var a = String(s || '');
  var b = String(prefix || '');
  return a.length >= b.length && a.substring(0, b.length) === b;
}

function contains(s, sub) {
  return String(s || '').indexOf(String(sub || '')) >= 0;
}

function num(v) {
  var n = parseFloat(String(v === null || v === undefined ? '' : v));
  return isFinite(n) ? n : 0;
}


export default {
  dateFromKey: dateFromKey,
  todayKey: todayKey,
  addDays: addDays,
  dateLabel: dateLabel,
  shortDate: shortDate,
  compactKey: compactKey,
  timeLabel: timeLabel,
  parseLocal: parseLocal,
  localDateTime: localDateTime,
  trimBlank: trimBlank,
  cut: cut,
  startsWith: startsWith,
  contains: contains,
  num: num,
  cleanNumStr: trimBlank
};