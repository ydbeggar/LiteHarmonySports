/**
 * @system.file 小文件队列（真机验证模式，参考轻鸿浏览器 fsutil 的稳定实现）。
 *
 * 平台事实（FIT 5 Pro 实测）：
 * - readText 单次读取上限 4096 字节（超限报 302）；本应用单文件预算 3900 字节（UTF-8）；
 * - 目录必须先 mkdir 成功后才能写入；覆盖写用 writeText（append:false）；
 * - 文件回调异步：原生回调栈内重入发起下一次 file 调用有稳定性风险 →
 *   所有 file 调用经全局 FIFO 队列串行，且回调返回后隔 16ms 再发下一个；
 * - 每个调用带守卫定时器：回调丢失也按期放行队列（读失败按空串处理）。
 * 同步 mock（tools/smoke.js）下在调用栈内直接续跑；真机回调一律走 setTimeout(16)。
 */
import file from '@system.file';

var DIR = 'internal://app/sp';
var BUDGET = 3900;
var q = [];
var busy = 0;
var dirOk = 0;
var depth = 0;
var F = file;

function step() {
  if (busy || q.length < 1) {
    return;
  }
  busy = 1;
  var r = 0;
  var fn = q.shift();
  function rel() {
    if (r) {
      return;
    }
    r = 1;
    busy = 0;
    if (depth) {
      step();
    } else {
      setTimeout(step, 16);
    }
  }
  depth += 1;
  try {
    fn(rel);
  } catch (e) {
    rel();
  }
  depth -= 1;
}

function put(fn) {
  q.push(fn);
  step();
}

/** 带看门狗的队列任务：dop(end) 发起原生调用；end(ok, d) 只生效一次，先 done 再 rel。 */
function run(rel, ms, dop, done) {
  var fin = 0;
  var gt = 0;
  function end(ok, d) {
    if (fin) {
      return;
    }
    fin = 1;
    clearTimeout(gt);
    if (done) {
      done(ok, d);
    }
    rel();
  }
  gt = setTimeout(function () {
    end(0);
  }, ms);
  try {
    dop(end);
  } catch (e) {
    end(0);
  }
}

/** 读一个小文件（单次 ≤4000 字节）。done(text)：失败/超时给空串。 */
function rd(uri, done) {
  put(function (rel) {
    run(rel, 2000, function (end) {
      F.readText({
        uri: uri,
        encoding: 'UTF-8',
        length: 4000,
        success: function (d) {
          end(1, d);
        },
        fail: function () {
          end(0);
        }
      });
    }, function (ok, d) {
      done(ok && d && d.text ? String(d.text) : '');
    });
  });
}

/** 覆盖写一个小文件（首次写之前确保目录已建）。done(ok) 可省略。 */
function wr(uri, text, done) {
  function go() {
    put(function (rel) {
      run(rel, 2500, function (end) {
        F.writeText({
          uri: uri,
          text: String(text),
          encoding: 'UTF-8',
          append: false,
          success: function () {
            end(1);
          },
          fail: function () {
            end(0);
          }
        });
      }, function (ok) {
        if (!ok) {
          dirOk = 0;
        }
        if (done) {
          done(ok);
        }
      });
    });
  }
  if (dirOk) {
    go();
    return;
  }
  dirOk = 1;
  put(function (rel) {
    run(rel, 800, function (end) {
      F.mkdir({
        uri: DIR,
        recursive: true,
        success: function () {
          end(1);
        },
        fail: function () {
          end(0);
        }
      });
    }, null);
  });
  go();
}

/** UTF-8 字节长度（ASCII 1 / 2 字节 / BMP 3 / 代理对 4）。单文件预算用。 */
function u8(s) {
  var n = 0;
  for (var i = 0; i < s.length; i += 1) {
    var c = s.charCodeAt(i);
    if (c < 128) {
      n += 1;
    } else if (c < 2048) {
      n += 2;
    } else if (c >= 55296 && c <= 56319 && i + 1 < s.length) {
      n += 4;
      i += 1;
    } else {
      n += 3;
    }
  }
  return n;
}

export default {
  DIR: DIR,
  BUDGET: BUDGET,
  rd: rd,
  wr: wr,
  u8: u8
};