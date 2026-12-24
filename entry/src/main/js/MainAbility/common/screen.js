import brightness from '@system.brightness';

/**
 * 屏幕常亮（@system.brightness.setKeepScreenOn）。
 * 仅阻止“不活动超时自动息屏”，不覆盖用户主动熄屏；能力缺失时静默降级。
 */
function apply(on) {
  try {
    brightness.setKeepScreenOn({
      keepScreenOn: on === true,
      success: function () {},
      fail: function () {}
    });
  } catch (err) {
    /* 能力缺失时静默降级 */
  }
}

export default { apply: apply };