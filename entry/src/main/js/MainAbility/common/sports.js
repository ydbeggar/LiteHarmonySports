/**
 * 体育数据层门面（测试与全量调用方使用）：组合腾讯赛程、ESPN 赛程与技术统计三个子模块。
 * 页面按需直接引入子模块（sports_feed / sports_stat），避免单页 bundle 超过 48KB。
 */
import Q from './sports_qq.js';
import E from './sports_espn.js';
import S from './sports_stat.js';

function fetchSource(key, dateKey, isToday, done) {
  var def = Q.SOURCES[key];
  if (!def) {
    done(null, 'source');
    return false;
  }
  if (def.type === 'qq') {
    return Q.fetchQQList(key, dateKey, done);
  }
  return E.fetchEspnSource(key, dateKey, isToday, done);
}

export default {
  SOURCES: Q.SOURCES,
  TABS: Q.TABS,
  CORE_SOURCES: Q.CORE_SOURCES,
  STATUS_COLOR: Q.STATUS_COLOR,
  sourceOf: Q.sourceOf,
  tabOf: Q.tabOf,
  sourcesForTab: Q.sourcesForTab,
  sportName: Q.sportName,
  statusColor: Q.statusColor,
  teamKey: Q.teamKey,
  urlQQList: Q.urlQQList,
  urlQQStat: Q.urlQQStat,
  urlEspn: E.urlEspn,
  normalizeRound: Q.normalizeRound,
  qqStatus: Q.qqStatus,
  parseQQList: Q.parseQQList,
  parseTennis: E.parseTennis,
  parseF1: E.parseF1,
  compareByTime: Q.compareByTime,
  sortForDisplay: Q.sortForDisplay,
  fetchSource: fetchSource,
  parseQQStat: S.parseQQStat,
  fetchStat: S.fetchStat
};
