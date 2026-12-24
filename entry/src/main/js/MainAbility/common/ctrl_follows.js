/**
 * 我的关注页控制器（FIT / ROUND 共用）：
 * 管理关注的主队（上限 12）与关注的赛事（上限 10），支持单条取消与点开赛事详情。
 */
import View from './view.js';
import Store from './store.js';
import Layout from './layout.js';
import Nav from './nav.js';
import Crown from './crown.js';
import Screen from './screen.js';
import Fmt from './fmt.js';

var SPORT_NAMES = {
  football: '足球',
  basketball: '篮球',
  football_us: '橄榄球',
  tennis: '网球',
  racing: '赛车'
};

function noteRow(text, round) {
  return {
    rowH: round ? 28 : 30,
    isNoteRow: true,
    isLabel: false,
    showEventCard: false,
    isTeamRow: false,
    isFocusRow: false,
    isEmptyRow: false,
    isRace: false,
    isTeamCard: false,
    noteText: text
  };
}

function labelRow(text, action, round) {
  return {
    rowH: round ? 30 : 32,
    isLabel: true,
    isNoteRow: false,
    showEventCard: false,
    isTeamRow: false,
    isFocusRow: false,
    isEmptyRow: false,
    isRace: false,
    isTeamCard: false,
    labelText: text,
    actionText: action || ''
  };
}

function teamRow(team, round) {
  var league = team.league ? String(team.league) : '主队';
  var sportName = SPORT_NAMES[team.sport] || '';
  return {
    rowH: round ? 88 : 92,
    isTeamRow: true,
    isNoteRow: false,
    isLabel: false,
    showEventCard: false,
    isFocusRow: false,
    isEmptyRow: false,
    isRace: false,
    isTeamCard: false,
    teamKey: team.key,
    mono: View.monogram(team.name || team.short || '队'),
    name: Fmt.cut(team.name || team.short || '主队', 9),
    sub: league + (sportName ? ' · ' + sportName : ''),
    team: team
  };
}

function onboardRow(title, sub, action, round) {
  return {
    rowH: 84,
    isFocusRow: true,
    isOnboard: true,
    isNoteRow: false,
    isLabel: false,
    showEventCard: false,
    isTeamRow: false,
    isEmptyRow: false,
    isRace: false,
    isTeamCard: false,
    onboardTitle: title,
    onboardSub: sub,
    onboardAction: action
  };
}

export default {
  data: {
    ready: false,
    rows: [],
    toastOn: false,
    toastText: ''
  },

  onInit() {
    var that = this;
    this._active = false;
    this._shownOnce = false;
    this._closed = false;
    this._begun = false;
    this._layoutReady = false;
    this._stateReady = false;
    this._pending = 3;
    this._teams = [];
    this._followedEvents = [];
    this._settings = { alert: true, keepOn: true };
    this._toastTimer = 0;
    this._loadGen = 0;

    Layout.init(function () {
      that._layoutReady = true;
      that.ready = true;
      setTimeout(function () {
        that.tryBegin();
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
  },

  stateLoaded() {
    this._pending -= 1;
    if (this._pending <= 0) {
      this._stateReady = true;
      this.tryBegin();
    }
  },

  tryBegin() {
    if (this._begun || !this._layoutReady || !this._stateReady) {
      return;
    }
    this._begun = true;
    Screen.apply(this._settings.keepOn === true);
    this.buildModel();
    this.applyCrown();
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

  onHide() {
    this._active = false;
    this._closed = true;
    this._loadGen += 1;
    this.clearToast();
    Crown.cancel(this);
  },

  onDestroy() {
    this._active = false;
    this._closed = true;
    this._loadGen += 1;
    this.clearToast();
    Crown.cancel(this);
  },

  clearToast() {
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = 0;
    }
  },

  applyCrown() {
    if (!this.ready) {
      return;
    }
    Crown.applyLater(this, [['followList', true]], 150);
  },

  reload() {
    var that = this;
    this._loadGen += 1;
    var gen = this._loadGen;
    Store.loadTeams(function (teams) {
      if (gen !== that._loadGen || that._closed) {
        return;
      }
      that._teams = teams || [];
      Store.loadEvents(function (events) {
        if (gen !== that._loadGen || that._closed) {
          return;
        }
        that._followedEvents = events || [];
        that.buildModel();
      });
    });
  },

  buildModel() {
    var rows = [];
    var i;
    var round = Layout.isRound();
    rows.push(noteRow('首页优先展示关注对象动态', round));
    rows.push(labelRow('关注的主队 · ' + String(this._teams.length) + '/12', '单条可取消', round));
    if (this._teams.length) {
      for (i = 0; i < this._teams.length; i += 1) {
        rows.push(teamRow(this._teams[i], round));
      }
    } else {
      rows.push(onboardRow('还没有关注主队', '在赛事详情点主队胶囊关注', '去赛程 ›', round));
    }
    rows.push(labelRow('关注的赛事 · ' + String(this._followedEvents.length) + '/10', '单条可取消', round));
    if (this._followedEvents.length) {
      for (i = 0; i < this._followedEvents.length; i += 1) {
        var card = View.cardRow(this._followedEvents[i], this._teams, this._followedEvents, round, {});
        card.rowH = round ? 96 : 100;
        rows.push(card);
      }
    } else {
      rows.push(onboardRow('还没有关注赛事', '点开赛事，点右上角星标关注', '去赛程 ›', round));
    }
    this.rows = rows;
  },

  showToast(text) {
    var that = this;
    this.toastText = text;
    this.toastOn = true;
    this.clearToast();
    this._toastTimer = setTimeout(function () {
      that._toastTimer = 0;
      that.toastOn = false;
    }, 1800);
  },

  onToastTap() {
    this.toastOn = false;
    this.clearToast();
  },

  onCancelTeam(index) {
    var that = this;
    var row = this.rows && this.rows[index] ? this.rows[index] : null;
    if (!row || !row.team) {
      return;
    }
    var team = row.team;
    Store.toggleTeam(team, function (followed, limitHit) {
      if (limitHit) {
        return;
      }
      that.reload();
      that.showToast('已取消关注 ' + team.short);
    });
  },

  onCancelEvent(index) {
    var that = this;
    var row = this.rows && this.rows[index] ? this.rows[index] : null;
    if (!row || !row.ev) {
      return;
    }
    Store.toggleEvent(row.ev, function (followed, limitHit) {
      if (limitHit) {
        return;
      }
      that.reload();
      that.showToast('已取消关注该赛事');
    });
  },

  onOpenEvent(index) {
    var row = this.rows && this.rows[index] ? this.rows[index] : null;
    if (!row || !row.ev) {
      return;
    }
    Store.saveDetail(row.ev, function () {
      Nav.go(Nav.DETAIL, Nav.FOLLOWS);
    });
  },

  onOnboardTap(index) {
    var row = this.rows && this.rows[index] ? this.rows[index] : null;
    if (row && row.isFocusRow && row.isOnboard) {
      Nav.go(Nav.GAMES);
    }
  },

  onBack() {
    Nav.go(Nav.HOME);
  },

  onOpenGames() {
    Nav.go(Nav.GAMES);
  }
};