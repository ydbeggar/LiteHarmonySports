/**
 * 赛事详情控制器（FIT / ROUND 共用）：
 * 三页纵向 swiper：概况 / 数据（盘分·正赛成绩·技术统计）/ 事件与阵容·球员数据·比赛周末。
 * 腾讯赛事先立即渲染交接事件，再请求 matchStat 更新比分、状态、技术统计与阵容；
 * 网球 / F1 的详情数据已包含在事件中，无需额外请求。
 */
import Net from './net.js';
import Sports from './sports_stat.js';
import View from './detail_view.js';
import Store from './store_detail.js';
import Layout from './layout.js';
import Nav from './nav.js';
import Screen from './screen.js';
import Gesture from './gesture.js';
import Fmt from './fmt_detail.js';

var TOAST_MS = 1900;

function clamp(v, min, max) {
  if (v < min) {
    return min;
  }
  if (v > max) {
    return max;
  }
  return v;
}

function estWidth(s, fs) {
  var t = String(s || '');
  var w = 0;
  for (var i = 0; i < t.length; i += 1) {
    var c = t.charCodeAt(i);
    if (c > 255) {
      w += fs;
    } else if (c === 32) {
      w += fs * 0.36;
    } else {
      w += fs * 0.58;
    }
  }
  return Math.ceil(w);
}

export default {
  data: {
    ready: false,
    showBlank: true,
    hasData: false,
    detailPage: 0,
    dot0Bg: '#FFFFFF',
    dot1Bg: '#4A4A4E',
    dot2Bg: '#4A4A4E',

    isRace: false,
    isTennis: false,
    isTeam: true,
    showMatch: true,
    titleText: '赛事详情',
    metaText: '',
    summaryLine: '',
    statusText: '',
    statusColor: '#8E8E93',

    homeName: '',
    awayName: '',
    homeScore: '',
    awayScore: '',
    homeColor: '#FFFFFF',
    awayColor: '#FFFFFF',
    homeMono: '',
    awayMono: '',
    raceName: '',
    raceNote1: '',
    raceNote2: '',

    showTeamFollow: false,
    homeFollowed: false,
    awayFollowed: false,
    homeFollowText: '',
    awayFollowText: '',
    homeFollowBg: 'rgba(255, 255, 255, 0.095)',
    homeFollowColor: '#FFFFFF',
    awayFollowBg: 'rgba(255, 255, 255, 0.095)',
    awayFollowColor: '#FFFFFF',
    followedEvent: false,
    starIcon: '/common/ic_star.png',

    statTitle: '技术统计',
    moreTitle: '赛事信息',
    statRows: [],
    moreRows: [],
    statHasRows: false,
    statEmpty: true,
    statHint: '',
    statAction: '',
    statShowAction: false,

    toastOn: false,
    toastText: ''
  },

  onInit() {
    var that = this;
    this._active = false;
    this._closed = false;
    this._started = false;
    this._layoutReady = false;
    this._stateReady = false;
    this._pending = 4;
    this._ev = null;
    this._teams = [];
    this._followedEvents = [];
    this._settings = { alert: true, keepOn: true };
    this._statBusy = false;
    this._statGen = 0;
    this._toastTimer = 0;

    Layout.init(function () {
      that._layoutReady = true;
      that.ready = true;
      setTimeout(function () {
        that.tryStart();
      }, 30);
    });

    Store.loadSettings(function (settings) {
      that._settings = settings || { alert: true, keepOn: true };
      that.stateLoaded();
    });
    Store.loadTeams(function (teams) {
      that._teams = teams || [];
      that.stateLoaded();
    });
    Store.loadEvents(function (events) {
      that._followedEvents = events || [];
      that.stateLoaded();
    });
    Store.loadDetail(function (ev) {
      that._ev = ev || null;
      that.stateLoaded();
    });
  },

  stateLoaded() {
    this._pending -= 1;
    if (this._pending <= 0) {
      this._stateReady = true;
      this.tryStart();
    }
  },

  tryStart() {
    if (this._started || !this._layoutReady || !this._stateReady) {
      return;
    }
    this._started = true;
    Screen.apply(this._settings.keepOn === true);
    if (this._ev) {
      this.applyDetail(this._ev);
    } else {
      this.showBlank = true;
      this.hasData = false;
      this.titleText = '赛事详情';
      this.metaText = '未找到赛事信息';
      this.summaryLine = '请返回赛程重新选择';
      this.statHint = '暂无数据';
      this.statShowAction = false;
    }
  },

  onShow() {
    this._active = true;
    this._closed = false;
  },

  stopAll() {
    this._active = false;
    this._closed = true;
    this._statGen += 1;
    Net.cancel();
    this.clearToast();
  },

  onHide() {
    this.stopAll();
  },

  onDestroy() {
    this.stopAll();
  },

  clearToast() {
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = 0;
    }
  },

  applyScalars(b) {
    var ev = this._ev || {};
    var i;
    var plain = ['isRace', 'isTennis', 'isTeam', 'titleText', 'metaText', 'statusText', 'statusColor',
      'homeName', 'awayName', 'homeScore', 'awayScore', 'homeColor', 'awayColor', 'homeMono', 'awayMono',
      'raceName', 'showTeamFollow', 'homeFollowed', 'awayFollowed', 'homeFollowText', 'awayFollowText',
      'followedEvent'];
    for (i = 0; i < plain.length; i += 1) {
      this[plain[i]] = b[plain[i]];
    }
    this.showMatch = !b.isRace;
    this.raceNote1 = Fmt.cut(b.raceNote1, 18);
    this.raceNote2 = Fmt.cut(b.raceNote2, 22);
    this.homeFollowBg = b.homeFollowed ? 'rgba(0, 145, 255, 0.28)' : 'rgba(255, 255, 255, 0.095)';
    this.homeFollowColor = b.homeFollowed ? '#3CD3FE' : '#FFFFFF';
    this.awayFollowBg = b.awayFollowed ? 'rgba(0, 145, 255, 0.28)' : 'rgba(255, 255, 255, 0.095)';
    this.awayFollowColor = b.awayFollowed ? '#3CD3FE' : '#FFFFFF';
    this.starIcon = b.followedEvent ? '/common/ic_star_fill.png' : '/common/ic_star.png';
    if (ev.date) {
      this.summaryLine = (ev.statusText || '') + ' · ' + Fmt.dateLabel(ev.date) + ' ' + ev.time;
    }
  },

  applyDetail(ev) {
    this._ev = ev;
    var b = View.buildDetailBase(ev, this._teams, this._followedEvents);
    this.applyScalars(b);
    this.statTitle = b.statTitle;
    this.moreTitle = b.moreTitle;
    this._statBusy = false;
    this.statHint = '';
    this.statAction = '';
    this.statShowAction = false;
    this.setStatRows(b.statRows || []);
    this.setMoreRows(b.moreRows || []);
    this.hasData = true;
    this.showBlank = false;
    this.detailPage = 0;
    this.updateDots();
    if (ev.source === 'qq' && ev.mid) {
      this.startStatFetch();
    } else if (!this.statRows.length) {
      this.statHint = '暂无该赛事数据';
    }
  },

  updateDots() {
    this.dot0Bg = this.detailPage === 0 ? '#FFFFFF' : '#4A4A4E';
    this.dot1Bg = this.detailPage === 1 ? '#FFFFFF' : '#4A4A4E';
    this.dot2Bg = this.detailPage === 2 ? '#FFFFFF' : '#4A4A4E';
  },

  decorateRows(rows) {
    var round = Layout.isRound();
    var rowW = round ? 306 : 352;
    var fs = round ? 19 : 20;
    var total = rowW - 28;
    var out = [];
    for (var i = 0; i < rows.length; i += 1) {
      var r = rows[i] || {};
      var item = {
        rowH: r.isLabel === true ? (round ? 32 : 34) : (round ? 33 : 36),
        isLabel: r.isLabel === true,
        showLabel: r.isLabel === true,
        showData: r.isLabel !== true,
        text: r.text || '',
        labelColor: r.tone || '#8E8E93',
        left: r.left || '',
        mid: r.mid || '',
        right: r.right || '',
        leftColor: '#B3B3B8',
        midColor: '#FFFFFF',
        rightColor: r.tone || '#FFFFFF'
      };
      if (!item.isLabel) {
        var lw = clamp(estWidth(item.left, fs), 34, 108);
        var rw = clamp(estWidth(item.right, fs), 34, 108);
        var mw = total - lw - rw;
        if (mw < 64) {
          var cut = 64 - mw;
          var takeL = Math.min(cut / 2, lw - 30);
          lw -= takeL;
          cut -= takeL;
          rw -= Math.min(cut, rw - 30);
          mw = total - lw - rw;
        }
        item.leftX = 6;
        item.leftW = Math.round(lw);
        item.midX = Math.round(6 + lw + 8);
        item.midW = Math.round(mw);
        item.rightX = Math.round(rowW - 6 - rw);
        item.rightW = Math.round(rw);
      }
      out.push(item);
    }
    return out;
  },

  setStatRows(rows) {
    this.statRows = this.decorateRows(rows || []);
    this.statHasRows = this.statRows.length > 0;
    this.statEmpty = !this.statHasRows;
  },

  setMoreRows(rows) {
    this.moreRows = this.decorateRows(rows || []);
  },

  startStatFetch() {
    var that = this;
    var ev = this._ev;
    if (!ev || ev.source !== 'qq' || !ev.mid) {
      return;
    }
    this._statGen += 1;
    var gen = this._statGen;
    this._statBusy = true;
    this.statHint = '正在加载技术统计…';
    this.statAction = '';
    this.statShowAction = false;
    Sports.fetchStat(ev, function (parsed, err) {
      if (gen !== that._statGen || that._closed) {
        return;
      }
      that._statBusy = false;
      if (err || !parsed) {
        that.statHint = Net.errorText(err || 'load');
        that.statAction = '点击重试';
        that.statShowAction = true;
        return;
      }
      that.statTitle = parsed.statTitle;
      that.moreTitle = parsed.moreTitle;
      that.setStatRows(parsed.statRows || []);
      that.setMoreRows(parsed.moreRows || []);
      if (parsed.statRows && parsed.statRows.length) {
        that.statHint = '';
        that.statAction = '';
        that.statShowAction = false;
      } else {
        that.statHint = '赛前暂无技术统计，开赛后刷新查看';
        that.statAction = '点击刷新';
        that.statShowAction = true;
      }
      var b = View.buildDetailBase(that._ev, that._teams, that._followedEvents);
      that.applyScalars(b);
      Store.saveDetail(that._ev, function () {});
      Store.syncFollowedEvent(that._ev, function () {});
    });
  },

  onStatRetry() {
    if (this._statBusy) {
      return;
    }
    if (this._ev && this._ev.source === 'qq' && this._ev.mid) {
      this.startStatFetch();
    }
  },

  showToast(text) {
    var that = this;
    this.toastText = text;
    this.toastOn = true;
    this.clearToast();
    this._toastTimer = setTimeout(function () {
      that._toastTimer = 0;
      that.toastOn = false;
    }, TOAST_MS);
  },

  onToastTap() {
    this.toastOn = false;
    this.clearToast();
  },

  refreshFollowScalars() {
    if (!this._ev) {
      return;
    }
    var b = View.buildDetailBase(this._ev, this._teams, this._followedEvents);
    this.applyScalars(b);
  },

  onToggleEvent() {
    var that = this;
    if (!this._ev) {
      return;
    }
    Store.toggleEvent(this._ev, function (followed, limitHit) {
      if (limitHit) {
        that.showToast('最多关注 10 场赛事');
        return;
      }
      Store.loadEvents(function (list) {
        that._followedEvents = list || [];
        that.refreshFollowScalars();
        if (followed) {
          var hit = false;
          for (var i = 0; i < that._followedEvents.length; i += 1) {
            if (that._followedEvents[i].id === that._ev.id) {
              hit = true;
            }
          }
          if (!hit) {
            that.showToast('关注空间不足，请先取消部分关注');
            return;
          }
        }
        that.showToast(followed ? '已关注 · 首页优先展示' : '已取消关注');
      });
    });
  },

  onHomeTeamTap() {
    this.toggleTeam('home');
  },

  onAwayTeamTap() {
    this.toggleTeam('away');
  },

  toggleTeam(side) {
    var that = this;
    var team = View.makeTeam(this._ev, side);
    if (!team) {
      return;
    }
    Store.toggleTeam(team, function (followed, limitHit) {
      if (limitHit) {
        that.showToast('最多关注 12 支主队');
        return;
      }
      Store.loadTeams(function (list) {
        that._teams = list || [];
        that.refreshFollowScalars();
        that.showToast(followed ? '已关注 ' + team.short : '已取消关注 ' + team.short);
      });
    });
  },

  onBack() {
    Nav.back();
  },

  onDetailChange(e) {
    var idx = e && e.index !== undefined ? Number(e.index) : 0;
    if (idx < 0) {
      idx = 0;
    }
    if (idx > 2) {
      idx = 2;
    }
    this.detailPage = idx;
    this.updateDots();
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