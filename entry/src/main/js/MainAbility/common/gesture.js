/**
 * 手势事件统一解析（滑动返回 + 上下滑动翻页）。
 *
 * 通道说明（真机 FIT 5 Pro 已验证 / 已否决）：
 * - swipe 事件与 touchstart/touchend 触摸轨迹：真机均正常派发，双通道并用；
 * - key 事件（表冠转动方向键映射）：真机不派发，表冠控制设计已取消，勿再引入。
 *
 * 手势统一归一化为 'up' | 'down' | 'left' | 'right'，语义由页面决定：
 * 上滑/下滑翻页，右滑返回。
 */

/* 右滑返回阈值 100px（LW-BACK-01，微信实证防误触值）；
   垂直翻页是轻拂语义，保留小阈值 28px。 */
var MIN_DY = 28;
var MIN_DX = 100;

function toNumber(value) {
  if (value === null || value === undefined) {
    return -1;
  }
  var n = Number(value);
  return isNaN(n) ? -1 : Math.floor(n);
}

/** swipe 事件方向归一化：'up' | 'down' | 'left' | 'right' | '' */
function swipeDir(event) {
  if (!event) {
    return '';
  }
  var raw = event.direction;
  if (raw === null || raw === undefined) {
    raw = event.dir;
  }
  var dir = raw === null || raw === undefined ? '' : String(raw).toLowerCase();
  if (dir !== 'up' && dir !== 'down' && dir !== 'left' && dir !== 'right') {
    /* 少数固件给 0/1/2/3 */
    dir = ['up', 'down', 'left', 'right'][toNumber(raw)] || '';
    if (!dir) {
      return '';
    }
  }
  /* 与触摸通道同阈值：固件给了 distance 且过短的滑动不作数（防误触）。 */
  if (typeof event.distance === 'number' && event.distance < (dir === 'left' || dir === 'right' ? MIN_DX : MIN_DY)) {
    return '';
  }
  return dir;
}

/**
 * 触摸点宽松解析。Lite 的 touch 事件在不同固件上是
 * {touches:[{clientX,clientY}]} / {touches:[{x,y}]} / {clientX,clientY}，
 * 逐一尝试，取不到返回 null。
 */
function pointOf(event) {
  if (!event) {
    return null;
  }
  var list = event.touches;
  if (!list || !list.length) {
    list = event.changedTouches;
  }
  var p = list && list.length ? list[0] : event;
  if (!p) {
    return null;
  }
  var x = toNumber(p.clientX);
  if (x < 0) {
    x = toNumber(p.x);
  }
  var y = toNumber(p.clientY);
  if (y < 0) {
    y = toNumber(p.y);
  }
  if (x < 0 && y < 0) {
    return null;
  }
  return { x: x < 0 ? 0 : x, y: y < 0 ? 0 : y };
}

/** 由起止两点判定方向；主轴位移不足或次轴占优返回 ''，避免斜滑误判。 */
function swipeFromDelta(start, end) {
  if (!start || !end) {
    return '';
  }
  var dx = end.x - start.x;
  var dy = end.y - start.y;
  var ax = dx < 0 ? -dx : dx;
  var ay = dy < 0 ? -dy : dy;
  if (ay >= MIN_DY && ay > ax) {
    return dy < 0 ? 'up' : 'down';
  }
  if (ax >= MIN_DX && ax > ay) {
    return dx < 0 ? 'left' : 'right';
  }
  return '';
}

/** 记录触摸起点（挂在页面实例上，不进 data 避免 setData 复制）。 */
function remember(vm, event) {
  if (vm) {
    vm.gestureOrigin = pointOf(event);
  }
}

/** 结束触摸并返回方向；无起点或位移不足返回 ''。 */
function take(vm, event) {
  if (!vm) {
    return '';
  }
  var start = vm.gestureOrigin;
  vm.gestureOrigin = null;
  return swipeFromDelta(start, pointOf(event));
}

export default {
  swipeDir: swipeDir,
  remember: remember,
  take: take
};