/**
 * 聚合数据源门面（首页 / 分类页使用）：腾讯赛程 + ESPN 赛程，不含技术统计解析。
 */
import Q from './sports_qq.js';
import E from './sports_espn.js';

function fetchSource(key, dateKey, isToday, done, timeoutMs) {
  var def = Q.SOURCES[key];
  if (!def) {
    done(null, 'source');
    return false;
  }
  if (def.type === 'qq') {
    return Q.fetchQQList(key, dateKey, done, timeoutMs);
  }
  return E.fetchEspnSource(key, dateKey, isToday, done, timeoutMs);
}

export default {
  SOURCES: Q.SOURCES,
  CORE_SOURCES: Q.CORE_SOURCES,
  TABS: Q.TABS,
  statusColor: Q.statusColor,
  teamKey: Q.teamKey,
  sortForDisplay: Q.sortForDisplay,
  fetchSource: fetchSource
};
