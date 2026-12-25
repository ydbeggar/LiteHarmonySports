/**
 * 设置页控制器（FIT / ROUND 共用）：
 * 比分提醒（仅应用内前台生效）、屏幕常亮、版本/作者与数据声明。
 */
import Store from './store.js';
import Layout from './layout.js';
import Nav from './nav.js';
import Crown from './crown.js';
import Screen from './screen.js';
import Gesture from './gesture.js';

var ON_BG = 'rgba(255, 255, 255, 0.22)';
var OFF_BG = 'rgba(255, 255, 255, 0.095)';

export default {
  data: {
    ready: false,
    aOnBg: OFF_BG,
    aOnColor: '#B3B3B8',
    aOffBg: OFF_BG,
    aOffColor: '#B3B3B8',
    kOnBg: OFF_BG,
    kOnColor: '#B3B3B8',
    kOffBg: OFF_BG,
    kOffColor: '#B3B3B8',
    versionText: '轻鸿体育 v1.1.0 (1100)'
  },

  onInit() {
    var that = this;
    this._pending = 2;
    this._layoutReady = false;
    this._stateReady = false;
    this._started = false;
    this._closed = false;
    this._alert = true;
    this._keep = true;
    Layout.init(function () {
      that._layoutReady = true;
      that._pending -= 1;
      if (that._pending <= 0) {
        that._stateReady = true;
      }
      that.ready = true;
      that.tryStart();
    });
    Store.loadSettings(function (settings) {
      var s = settings || { alert: true, keepOn: true };
      that._alert = s.alert !== false;
      that._keep = s.keepOn !== false;
      that._pending -= 1;
      if (that._pending <= 0) {
        that._stateReady = true;
      }
      that.tryStart();
    });
  },

  tryStart() {
    if (this._started || !this._layoutReady || !this._stateReady) {
      return;
    }
    this._started = true;
    this.applyState();
    Screen.apply(this._keep === true);
  },

  onShow() {
    this._closed = false;
    if (this._started) {
      this.applyState();
      Crown.cancel(this);
    }
  },

  onHide() {
    this._closed = true;
  },

  onDestroy() {
    this._closed = true;
    Crown.cancel(this);
  },

  applyState() {
    this.aOnBg = this._alert ? ON_BG : OFF_BG;
    this.aOnColor = this._alert ? '#FFFFFF' : '#B3B3B8';
    this.aOffBg = this._alert ? OFF_BG : ON_BG;
    this.aOffColor = this._alert ? '#B3B3B8' : '#FFFFFF';
    this.kOnBg = this._keep ? ON_BG : OFF_BG;
    this.kOnColor = this._keep ? '#FFFFFF' : '#B3B3B8';
    this.kOffBg = this._keep ? OFF_BG : ON_BG;
    this.kOffColor = this._keep ? '#B3B3B8' : '#FFFFFF';
  },

  persist() {
    Store.saveSettings(this._alert, this._keep, function () {});
  },

  onAlertOn() {
    if (this._alert) {
      return;
    }
    this._alert = true;
    this.applyState();
    this.persist();
  },

  onAlertOff() {
    if (!this._alert) {
      return;
    }
    this._alert = false;
    this.applyState();
    this.persist();
  },

  onKeepOn() {
    if (this._keep) {
      return;
    }
    this._keep = true;
    this.applyState();
    Screen.apply(true);
    this.persist();
  },

  onKeepOff() {
    if (!this._keep) {
      return;
    }
    this._keep = false;
    this.applyState();
    Screen.apply(false);
    this.persist();
  },

  onBack() {
    Nav.go(Nav.HOME);
  },

  onSwipe(event) {
    if (Gesture.swipeDir(event) === 'right') {
      this.onBack();
    }
  },

  onTouchStart(event) {
    Gesture.remember(this, event);
  },

  onTouchEnd(event) {
    if (Gesture.take(this, event) === 'right') {
      this.onBack();
    }
  }
};