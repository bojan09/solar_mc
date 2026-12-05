// V4.8 condition-based maintenance readiness. Indicators and thresholds are configuration; measurements are real readings with a time
// and a source. No readings are generated: with no monitoring connected the data comes from people (manual, inspection) or file import.
export const SOURCES = ['manual', 'inspection', 'import', 'device'];
export const LEVELS = ['normal', 'warning', 'critical'];
export const indicatorKey = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);

export function levelOf(ind, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  if ((ind.critHigh != null && v >= ind.critHigh) || (ind.critLow != null && v <= ind.critLow)) return 'critical';
  if ((ind.warnHigh != null && v >= ind.warnHigh) || (ind.warnLow != null && v <= ind.warnLow)) return 'warning';
  return 'normal';
}
export const measurementsOf = (repo, equipmentId, indicatorId) => repo.where('measurements', (m) => m.equipmentId === equipmentId && (!indicatorId || m.indicatorId === indicatorId)).sort((a, b) => b.at.localeCompare(a.at));
export const applies = (repo, ind, eq) => !ind.modelId && !ind.typeId ? true : ind.modelId ? eq.modelId === ind.modelId : repo.get('models', eq.modelId)?.typeId === ind.typeId;

// Current condition: the latest reading per unit and indicator, with its level. `staleDays` marks readings too old to rely on.
export function currentConditions(repo, today, staleDays = 30) {
  const out = [];
  const inds = repo.all('conditionIndicators').filter((i) => i.active);
  const latest = new Map();
  for (const m of repo.all('measurements')) { const k = `${m.equipmentId}|${m.indicatorId}`; if (!latest.has(k) || m.at > latest.get(k).at) latest.set(k, m); }
  for (const m of latest.values()) {
    const ind = inds.find((i) => i.id === m.indicatorId); const eq = repo.get('equipment', m.equipmentId);
    if (!ind || !eq) continue;
    const age = Math.round((Date.parse(today) - Date.parse(m.at.slice(0, 10))) / 86400000);
    out.push({ measurement: m, indicator: ind, equipment: eq, level: levelOf(ind, m.value), ageDays: age, stale: age > staleDays });
  }
  return out.sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || b.measurement.at.localeCompare(a.measurement.at));
}
export const abnormal = (rows) => rows.filter((r) => r.level !== 'normal' && !r.stale);
