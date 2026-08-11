/**
 * Single fetch hub — MoE, TSC, and Institution dashboards read the same snapshot.
 */
const IMIS_DASH_HUB = (() => {
  let cache = null;
  let cacheKey = '';
  let cacheTs = 0;
  const TTL_MS = 12000;

  const buildKey = (params = {}) => [
    params.institution_id || 'national',
    params.academic_year || '',
    params.term || params.term_name || ''
  ].join('|');

  const pick = (settled, i) => (settled[i]?.status === 'fulfilled' ? settled[i].value : null);

  async function loadNationalPanels(params = {}) {
    const key = buildKey(params);
    const now = Date.now();
    if (cache && cacheKey === key && now - cacheTs < TTL_MS) {
      return cache;
    }
    const p = { ...params, _: now };
    const settled = await Promise.allSettled([
      window.IMIS_DATA.getMoEStats(p),
      window.IMIS_DATA.getTSCStats(p),
      window.IMIS_DATA.getMoEEnrollmentByLevel(p),
      window.IMIS_DATA.getTSCEnrollment(p),
      window.IMIS_DATA.getMoEBomCompliance(p),
      window.IMIS_DATA.getTSCEstablishment(p),
      window.IMIS_DATA.getTSCLaRatio(p),
      window.IMIS_DATA.getTSCLeave(p),
      window.IMIS_DATA.getTSCTeachers(p),
      window.IMIS_DATA.getMoEAttendanceGrid(p),
      window.IMIS_DATA.getMoEDiscipline(p),
      window.IMIS_DATA.getMoEAssets(p),
      window.IMIS_DATA.getMoEFinanceRecords(p),
      window.IMIS_DATA.getMoEPerformanceByCounty(p)
    ]);
    cache = {
      moeStats: pick(settled, 0),
      tscStats: pick(settled, 1),
      moeEnrollment: pick(settled, 2),
      tscEnrollment: pick(settled, 3),
      bom: pick(settled, 4),
      establishment: pick(settled, 5),
      laRatio: pick(settled, 6),
      leave: pick(settled, 7),
      teachers: pick(settled, 8),
      attGrid: pick(settled, 9),
      discipline: pick(settled, 10),
      assets: pick(settled, 11),
      finance: pick(settled, 12),
      counties: pick(settled, 13),
      fetchedAt: now,
      params: p
    };
    cacheKey = key;
    cacheTs = now;
    return cache;
  }

  function invalidate() {
    cache = null;
    cacheKey = '';
    cacheTs = 0;
  }

  return { loadNationalPanels, invalidate, TTL_MS };
})();

if (typeof window !== 'undefined') window.IMIS_DASH_HUB = IMIS_DASH_HUB;
