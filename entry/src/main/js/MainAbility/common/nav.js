/**
 * 多页路由：FIT 408×480 与 GT 466×466 各有一套静态 CSS/HML 页面目录。
 * 固定 5 个逻辑页：首页 / 分类赛程 / 赛事详情 / 我的关注 / 设置。
 */
import router from '@system.router';
import Layout from './layout.js';

var MAP = {
  home: { fit: 'pages/index/index', round: 'pages/index_r/index_r' },
  games: { fit: 'pages/games/games', round: 'pages/games_r/games_r' },
  detail: { fit: 'pages/detail/detail', round: 'pages/detail_r/detail_r' },
  follows: { fit: 'pages/follows/follows', round: 'pages/follows_r/follows_r' },
  settings: { fit: 'pages/settings/settings', round: 'pages/settings_r/settings_r' }
};

function target(kind) {
  var entry = MAP[kind];
  if (!entry) {
    return kind;
  }
  return Layout.isRound() ? entry.round : entry.fit;
}

var backTarget = 'home';

function go(kind, from) {
  if (kind === 'detail') {
    backTarget = from || 'home';
  } else if (kind === 'home') {
    backTarget = 'home';
  }
  try {
    router.replace({ uri: target(kind) });
  } catch (err) {
    /* 导航异常不阻断页面逻辑 */
  }
}

function back() {
  var t = backTarget || 'home';
  go(t);
}

export default {
  HOME: 'home',
  GAMES: 'games',
  DETAIL: 'detail',
  FOLLOWS: 'follows',
  SETTINGS: 'settings',
  target: target,
  go: go,
  back: back
};