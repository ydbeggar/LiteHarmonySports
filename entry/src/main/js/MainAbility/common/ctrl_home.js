/**
 * 首页控制器（FIT 408×480 与 GT 466×466 共用）：
 * - 今日关注动态置顶 + 今日赛事列表；关注的主队/赛事优先进入关注动态；
 * - 抓取顺序：关注对象所属数据源优先，其次英超 / NBA / CBA；
 * - 低 fetch 性能优化：单轮抓取总预算 15s（超出即收尾并保留已到数据）；轮询按赛事状态
 *   自适应（有直播 60s，其余 180s）；
 * - 关注赛事比分变化时弹出自绘「比分提醒」。
 */
import Net from './net.js';
import Sports from './sports_feed.js';
import View from './home_view.js';
import Store from './store_home.js';
import Layout from './layout.js';
import Nav from './nav.js';
import Crown from './crown.js';
import Screen from './screen.js';
import Fmt from './fmt.js';

var CYCLE_BUDGET = 15000;
var LIVE_MS = 60000;
var IDLE_MS = 180000;

function nowMs() {
  return new Date().getTime();
}

function dayLabel(key) {
  var d = Fmt.dateFromKey(key);
  return String(d.getMonth() + 1) + '月' + String(d.getDate()) + '日';
}

function sourceKeyForTeam(team) {
  if (!team) {
    return '';
  }
  if (team.sport === 'tennis') {
    return 'atp';
  }
  var prefix = String(team.key || '').split(':')[0];
  for (var k in Sports.SOURCES) {
    if (Object.prototype.hasOwnProperty.call(Sports.SOURCES, k)) {
      var def = Sports.SOURCES[k];
      if (def.type === 'qq' && String(def.cid) === prefix) {
        return k;
      }
    }
  }
  return '';
}

function uniquePush(list, key) {
  if (!key || !Sports.SOURCES[key]) {
    return;
  }
  for (var i = 0; i < list.length; i += 1) {
    if (list[i] === key) {
      return;
    }
  }
  list.push(key);
}

export default {
  data: {
    ready: false,
    feed: [],
    statusText: '',
    alertOn: false,
    alertText: ''
  },

  onInit() {
    var that = this;
    this._active = false;
    this._shownOnce = false;
    this._closed = false;
    this._begun = false;
    this._fetching = false;
    this._firstCycle = true;
    this._dateKey = Fmt.todayKey();
    this._layoutReady = false;
    this._stateReady = false;
    this._events = [];
    this._teams = [];
    this._followedEvents = [];
    this._settings = { alert: true, keepOn: true };
    this._sources = [];
    this._srcIndex = 0;
    this._completed = 0;
    this._errCount = 0;
    this._gen = 0;
    this._incoming = [];
    this._fetchedAny = false;
    this._scoreMap = {};
    this._hasScoreMap = false;
    this._lastUpdate = '';
    this._refreshTimer = 0;
    this._alertTimer = 0;
    this._cycleStart = 0;
    this._baseTitle = dayLabel(this._dateKey);

    Layout.init(function () {
      that._layoutReady = true;
      that.updateView();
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
          that._stateReady = true;
          that.tryBegin();
        });
      });
    });
  },

  onShow() {
    this._active = true;
    this._closed = false;
    if (this._shownOnce && this._begun && this.ready) {
      this.refreshCycle(false);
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
    this.clearTimers();
    Crown.cancel(this);
  },

  onHide() {
    this.stopAll();
  },

  onDestroy() {
    this.stopAll();
  },

  clearTimers() {
    if (this._refreshTimer) {
      clearTimeout(this._refreshTimer);
      this._refreshTimer = 0;
    }
    if (this._alertTimer) {
      clearTimeout(this._alertTimer);
      this._alertTimer = 0;
    }
  },

  tryBegin() {
    if (this._begun || !this._layoutReady || !this._stateReady) {
      return;
    }
    this._begun = true;
    Screen.apply(this._settings.keepOn === true);
    this._baseTitle = dayLabel(this._dateKey);
    this.refreshCycle(true);
    this.applyCrown();
  },

  startAuto() {
    var that = this;
    var wait = IDLE_MS;
    for (var i = 0; i < this._events.length; i += 1) {
      if (this._events[i] && this._events[i].status === 'live') {
        wait = LIVE_MS;
        break;
      }
    }
    if (this._refreshTimer) {
      clearTimeout(this._refreshTimer);
    }
    this._refreshTimer = setTimeout(function () {
      that._refreshTimer = 0;
      if (that._active && !that._closed && !that._fetching) {
        that.refreshCycle(false);
      }
    }, wait);
    return wait;
  },

  applyCrown() {
    if (!this.ready) {
      return;
    }
    Crown.applyLater(this, [['mainList', true]], 150);
  },

  buildSources() {
    var list = [];
    var i;
    for (i = 0; i < this._teams.length; i += 1) {
      uniquePush(list, sourceKeyForTeam(this._teams[i]));
    }
    for (i = 0; i < this._followedEvents.length; i += 1) {
      uniquePush(list, this._followedEvents[i].sourceKey);
    }
    for (i = 0; i < Sports.CORE_SOURCES.length; i += 1) {
      uniquePush(list, Sports.CORE_SOURCES[i]);
    }
    return list;
  },

  refreshCycle(isFirst) {
    var today = Fmt.todayKey();
    if (today !== this._dateKey) {
      this._dateKey = today;
      this._baseTitle = dayLabel(today);
      this._events = [];
      this._scoreMap = {};
      this._hasScoreMap = false;
      isFirst = true;
      this._firstCycle = true;
    }
    this._gen += 1;
    var gen = this._gen;
    this._cycleStart = nowMs();
    this._fetching = true;
    this._firstCycle = !!isFirst;
    this._sources = this.buildSources();
    this._srcIndex = 0;
    this._completed = 0;
    this._errCount = 0;
    this._incoming = [];
    this._fetchedAny = false;
    if (isFirst) {
      this._events = [];
    }
    this.updateView();
    this.nextSource(gen);
  },

  nextSource(gen) {
    var that = this;
    if (gen !== this._gen || this._closed) {
      return;
    }
    if (this._srcIndex >= this._sources.length) {
      this.finishCycle(gen);
      return;
    }
    var left = CYCLE_BUDGET - (nowMs() - this._cycleStart);
    if (left < 1500) {
      this._errCount += this._sources.length - this._srcIndex;
      this.finishCycle(gen);
      return;
    }
    var key = this._sources[this._srcIndex];
    this._srcIndex += 1;
    Sports.fetchSource(key, this._dateKey, true, function (res, err) {
      if (gen !== that._gen || that._closed) {
        return;
      }
      that._completed += 1;
      if (err || !res) {
        that._errCount += 1;
      } else {
        that._fetchedAny = true;
        var list = res.events || [];
        var i;
        if (that._firstCycle) {
          for (i = 0; i < list.length; i += 1) {
            that._events.push(list[i]);
          }
        }
        for (i = 0; i < list.length; i += 1) {
          that._incoming.push(list[i]);
        }
      }
      that.updateView();
      that.nextSource(gen);
    }, left);
  },

  finishCycle(gen) {
    if (gen !== this._gen) {
      return;
    }
    this._fetching = false;
    if (!this._firstCycle) {
      if (this._fetchedAny) {
        this._events = this._incoming;
      }
    } else if (!this._fetchedAny) {
      this._events = [];
    }
    if (this._fetchedAny) {
      this._lastUpdate = Fmt.timeLabel(new Date());
    }
    var nextMap = {};
    var changedText = '';
    var followed = [];
    for (var i = 0; i < this._events.length; i += 1) {
      var ev = this._events[i];
      if (!View.isImportant(ev, this._teams, this._followedEvents)) {
        continue;
      }
      followed.push(ev);
      if (ev.kind === 'racing' || ev.status === 'pre') {
        continue;
      }
      var sig = String(ev.home.score || '') + '-' + String(ev.away.score || '');
      nextMap[ev.id] = sig;
      if (this._hasScoreMap && this._settings.alert && this._scoreMap[ev.id] && this._scoreMap[ev.id] !== sig &&
          ev.home.score !== '' && ev.away.score !== '') {
        if (!changedText) {
          changedText = '比分提醒 · ' + ev.home.short + ' ' + ev.home.score + '-' + ev.away.score + ' ' + ev.away.short;
        }
      }
    }
    this._scoreMap = nextMap;
    if (this._fetchedAny) {
      this._hasScoreMap = true;
    }
    this.updateView();
    if (changedText) {
      this.showAlert(changedText);
    }
    this.applyCrown();
    this.startAuto();
  },

  showAlert(text) {
    var that = this;
    this.alertText = text;
    this.alertOn = true;
    if (this._alertTimer) {
      clearTimeout(this._alertTimer);
    }
    this._alertTimer = setTimeout(function () {
      that._alertTimer = 0;
      that.alertOn = false;
    }, 5200);
  },

  onAlertTap() {
    this.alertOn = false;
    if (this._alertTimer) {
      clearTimeout(this._alertTimer);
      this._alertTimer = 0;
    }
  },

  statusLine() {
    var round = Layout.isRound();
    var base = this._baseTitle;
    var n = String(this._completed) + '/' + String(this._sources.length || 1);
    if (this._fetching) {
      return round ? '同步中 ' + n : base + ' · 同步 ' + n;
    }
    if (this._errCount > 0) {
      var fail = this._events.length ? '部分更新失败' : '更新失败';
      return round ? fail : base + ' · ' + fail;
    }
    if (!this._events.length) {
      return round ? '今日暂无赛事' : base + ' · 暂无赛事';
    }
    var upd = base + ' · ' + (this._lastUpdate || Fmt.timeLabel(new Date()));
    return round ? upd : upd + ' 更新';
  },

  updateView() {
    var compact = Layout.isRound();
    var model = View.buildHomeModel(this._events, this._teams, this._followedEvents,
      this._fetching && this._events.length === 0, this._errCount, compact);
    this.feed = model.feed;
    this.statusText = this.statusLine();
  },

  onStatusTap() {
    if (!this._fetching) {
      this.refreshCycle(false);
    }
  },

  onOpenGames() {
    Nav.go(Nav.GAMES);
  },

  onOpenSettings() {
    Nav.go(Nav.SETTINGS);
  },

  onOpenFollows() {
    Nav.go(Nav.FOLLOWS);
  },

  openEvent(ev) {
    if (!ev) {
      return;
    }
    var that = this;
    Store.saveDetail(ev, function (ok) {
      if (ok === false) {
        that.showAlert('赛事数据过大，暂时无法查看');
        return;
      }
      Nav.go(Nav.DETAIL, Nav.HOME);
    });
  },

  onFeedTap(index) {
    var row = this.feed && this.feed[index] ? this.feed[index] : null;
    if (!row) {
      return;
    }
    if (row.showEventCard && row.ev) {
      this.openEvent(row.ev);
      return;
    }
    if (row.isLabel) {
      if (Fmt.startsWith(row.labelText, '关注动态')) {
        Nav.go(Nav.FOLLOWS);
      } else if (Fmt.startsWith(row.labelText, '今日赛事')) {
        Nav.go(Nav.GAMES);
      }
      return;
    }
    if (row.isFocusRow) {
      if (row.isOnboard) {
        if (Fmt.contains(row.onboardTitle, '暂无赛事')) {
          Nav.go(Nav.FOLLOWS);
        } else {
          Nav.go(Nav.GAMES);
        }
      }
      return;
    }
    if (row.isEmptyRow) {
      if (row.emptyAction === '重新加载') {
        this.refreshCycle(false);
      } else if (row.emptyAction === '查看全部赛事') {
        Nav.go(Nav.GAMES);
      }
    }
  }
};