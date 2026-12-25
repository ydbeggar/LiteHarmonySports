/**
 * 分类赛程页控制器（FIT / ROUND 共用）：
 * 运动类型 tab（全部/足球/篮球/网球/赛车/橄榄球）+ 日期分页（-7..+7 天）；
 * 按当前 tab 抓取对应数据源，渐进渲染；旧请求回调通过 generation 忽略。
 * 低 fetch 性能优化：单轮总预算 20s（超出即收尾，已到数据照常展示）；切换 tab/日期
 * 时取消旧请求，避免弱网下多个请求排队堵住新数据。
 */
import Net from './net.js';
import Sports from './sports_feed.js';
import View from './filter_view.js';
import Store from './store_games.js';
import Layout from './layout.js';
import Nav from './nav.js';
import Crown from './crown.js';
import Screen from './screen.js';
import Gesture from './gesture.js';
import Fmt from './fmt.js';

var RANGE = 7;
var CYCLE_BUDGET = 20000;

function nowMs() {
  return new Date().getTime();
}

function tabIndexById(id) {
  for (var i = 0; i < Sports.TABS.length; i += 1) {
    if (Sports.TABS[i].id === id) {
      return i;
    }
  }
  return 0;
}

function stateRow(title, sub, action, kind, round) {
  return {
    rowH: round ? 130 : 150,
    isEmptyRow: true,
    showEventCard: false,
    emptyTitle: title,
    emptySub: sub,
    emptyAction: action || '',
    emptyActionKind: kind || ''
  };
}

export default {
  data: {
    ready: false,
    tabs: [],
    dateMain: '',
    dateSub: '',
    rows: []
  },

  onInit() {
    var that = this;
    this._active = false;
    this._shownOnce = false;
    this._closed = false;
    this._begun = false;
    this._fetching = false;
    this._layoutReady = false;
    this._stateReady = false;
    this._tabId = 'all';
    this._tabIndex = 0;
    this._offset = 0;
    this._dateKey = Fmt.todayKey();
    this._isToday = true;
    this._events = [];
    this._teams = [];
    this._followedEvents = [];
    this._settings = { alert: true, keepOn: true };
    this._sources = [];
    this._srcIndex = 0;
    this._completed = 0;
    this._errCount = 0;
    this._gen = 0;
    this._loadTimer = 0;
    this._cycleStart = 0;

    Layout.init(function () {
      that._layoutReady = true;
      that.updateTabs();
      that.dateMain = Fmt.dateLabel(that._dateKey);
      that.dateSub = that._isToday ? '今天 · 正在加载…' : '正在加载…';
      that.rows = [stateRow('正在加载赛事…', that._isToday ? '正在同步所选运动的数据' : '正在获取该日期赛程', '', '', Layout.isRound())];
      that.ready = true;
      setTimeout(function () {
        that.tryBegin();
      }, 30);
    });

    Store.loadSettings(function (settings) {
      that._settings = settings || { alert: true, keepOn: true };
      Store.loadTeams(function (teams) {
        that._teams = teams || [];
        Store.loadEvents(function (events) {
          that._followedEvents = events || [];
          Store.loadTab(function (tabId) {
            that._tabIndex = tabIndexById(tabId);
            that._tabId = Sports.TABS[that._tabIndex].id;
            that.updateTabs();
            that._stateReady = true;
            that.tryBegin();
          });
        });
      });
    });
  },

  onShow() {
    this._active = true;
    this._closed = false;
    if (this._shownOnce && this._begun && this.ready) {
      this.reload();
      this.applyCrown();
    }
    this._shownOnce = true;
  },

  stopAll() {
    this._active = false;
    this._closed = true;
    this._gen += 1;
    this._fetching = false;
    Net.cancel();
    Crown.cancel(this);
  },

  onHide() {
    this.stopAll();
  },

  onDestroy() {
    this.stopAll();
  },

  tryBegin() {
    if (this._begun || !this._layoutReady || !this._stateReady) {
      return;
    }
    this._begun = true;
    Screen.apply(this._settings.keepOn === true);
    this.reload();
    this.applyCrown();
  },

  applyCrown() {
    if (!this.ready) {
      return;
    }
    Crown.applyLater(this, [['gamesList', true]], 150);
  },

  updateTabs() {
    var round = Layout.isRound();
    var start = round ? 73 : 28;
    var step = round ? 54 : 59;
    var list = [];
    for (var i = 0; i < Sports.TABS.length; i += 1) {
      var active = i === this._tabIndex;
      list.push({
        label: Sports.TABS[i].label,
        left: start + i * step,
        active: active,
        bgColor: active ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.095)',
        textColor: active ? '#FFFFFF' : '#B3B3B8'
      });
    }
    this.tabs = list;
  },

  reload() {
    var today = Fmt.todayKey();
    if (this._offset < -RANGE) {
      this._offset = -RANGE;
    }
    if (this._offset > RANGE) {
      this._offset = RANGE;
    }
    this._dateKey = Fmt.addDays(today, this._offset);
    this._isToday = this._offset === 0;
    var tab = Sports.TABS[this._tabIndex] || Sports.TABS[0];
    this._tabId = tab.id;
    this._sources = tab.sources || [];
    this._gen += 1;
    var gen = this._gen;
    Net.cancel();
    this._errCount = 0;
    this._completed = 0;
    this._srcIndex = 0;
    this._events = [];
    this._fetching = true;
    this._cycleStart = nowMs();
    this.updateHeader();
    this.updateList();
    this.nextSource(gen);
  },

  nextSource(gen) {
    var that = this;
    if (gen !== this._gen || this._closed) {
      return;
    }
    if (this._srcIndex >= this._sources.length) {
      this.finish();
      return;
    }
    var left = CYCLE_BUDGET - (nowMs() - this._cycleStart);
    if (left < 1500) {
      var rest = this._sources.length - this._srcIndex;
      this._errCount += rest;
      this.finish();
      return;
    }
    var key = this._sources[this._srcIndex];
    this._srcIndex += 1;
    Sports.fetchSource(key, this._dateKey, this._isToday, function (res, err) {
      if (gen !== that._gen || that._closed) {
        return;
      }
      that._completed += 1;
      if (err || !res) {
        that._errCount += 1;
      } else {
        var list = res.events || [];
        for (var i = 0; i < list.length; i += 1) {
          that._events.push(list[i]);
        }
      }
      that.updateHeader();
      that.updateList();
      that.nextSource(gen);
    }, left);
  },

  finish() {
    this._fetching = false;
    this.updateHeader();
    this.updateList();
    this.applyCrown();
  },

  updateHeader() {
    this.dateMain = Fmt.dateLabel(this._dateKey);
    var total = this._sources.length || 1;
    if (this._fetching) {
      this.dateSub = this._completed === 0 ? (this._isToday ? '今天 · 正在加载…' : '正在加载…')
        : ('加载中 ' + String(this._completed) + '/' + String(total));
      return;
    }
    var n = this._events.length;
    if (!n) {
      this.dateSub = this._errCount > 0 ? '加载失败 · 点击重试' : (this._isToday ? '今天 · 暂无赛事' : '暂无赛事');
      return;
    }
    var recent = 0;
    for (var i = 0; i < n; i += 1) {
      if (this._events[i].recent) {
        recent += 1;
      }
    }
    if (recent === n) {
      this.dateSub = '近期赛事 · ' + String(n) + ' 场（今日暂无）';
    } else if (this._errCount > 0) {
      this.dateSub = '部分来源失败 · ' + String(n) + ' 场';
    } else {
      this.dateSub = (this._isToday ? '今天 · ' : '') + String(n) + ' 场';
    }
  },

  updateList() {
    var round = Layout.isRound();
    if (this._events.length) {
      this.rows = View.buildFilterRows(this._events, this._tabId, this._teams, this._followedEvents, round);
      return;
    }
    if (this._fetching) {
      this.rows = [stateRow('正在加载赛事…', this._isToday ? '正在同步所选运动的数据' : '正在获取该日期赛程', '', '', round)];
      return;
    }
    if (this._errCount > 0) {
      this.rows = [stateRow('加载失败', '网络异常，请稍后重试', '点击重试', 'retry', round)];
      return;
    }
    this.rows = [stateRow('当日暂无赛事', '可切换运动类型或日期查看', this._isToday ? '' : '返回今天', this._isToday ? '' : 'today', round)];
  },

  onTabTap(index) {
    if (index < 0 || index >= Sports.TABS.length || index === this._tabIndex) {
      return;
    }
    this._tabIndex = index;
    this._tabId = Sports.TABS[index].id;
    Store.saveTab(this._tabId, function () {});
    this.updateTabs();
    this.reload();
  },

  onPrevDay() {
    if (this._offset <= -RANGE) {
      return;
    }
    this._offset -= 1;
    this.reload();
  },

  onNextDay() {
    if (this._offset >= RANGE) {
      return;
    }
    this._offset += 1;
    this.reload();
  },

  onTodayTap() {
    if (this._offset === 0) {
      return;
    }
    this._offset = 0;
    this.reload();
  },

  onRefresh() {
    this.reload();
  },

  onBack() {
    Nav.go(Nav.HOME);
  },

  onRowTap(index) {
    var row = this.rows && this.rows[index] ? this.rows[index] : null;
    if (!row) {
      return;
    }
    if (row.showEventCard && row.ev) {
      Store.saveDetail(row.ev, function () {
        Nav.go(Nav.DETAIL, Nav.GAMES);
      });
      return;
    }
    if (row.isEmptyRow) {
      if (row.emptyActionKind === 'retry') {
        this.reload();
      } else if (row.emptyActionKind === 'today') {
        this._offset = 0;
        this.reload();
      }
    }
  },

  turn(dir) {
    if (dir === 'left') {
      this.onNextDay();
    } else if (dir === 'right') {
      this.onPrevDay();
    }
  },

  onSwipe(event) {
    this.turn(Gesture.swipeDir(event));
  },

  onTouchStart(event) {
    Gesture.remember(this, event);
  },

  onTouchEnd(event) {
    this.turn(Gesture.take(this, event));
  }
};