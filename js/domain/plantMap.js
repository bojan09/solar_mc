// V5.3 plant map state per plant: down (plant out of service), warn (limited operation, stopped units or open critical
// faults; a single stopped panel does not count: at least 2 % of the plant's kWp), ok (operational), idle.
export const STOPPED_SHARE = 0.02;
import { stoppedNow } from './energyLoss.js';
import { kwp } from './hierarchy.js';

export function plantState(site, stoppedKwp, openCritical, plantKwp = 0) {
  const s = site.status || 'operational';
  if (s === 'out_of_service') return 'down';
  if (s === 'commissioning' || s === 'decommissioned') return 'idle';
  if (s === 'limited' || openCritical > 0 || (stoppedKwp > 0 && (!plantKwp || stoppedKwp >= plantKwp * STOPPED_SHARE))) return 'warn';
  return 'ok';
}

export function plantMarkers(repo, settings, nowIso) {
  return repo.where('positions', (p) => p.kind === 'site').sort((a, b) => a.code.localeCompare(b.code)).map((site) => {
    const stopped = stoppedNow(repo, settings, { siteId: site.id, nowIso });
    const openCritical = repo.where('faults', (f) => f.siteId === site.id && f.severity === 'critical' && !f.resolvedAt && f.status !== 'dismissed').length;
    const lat = Number.isFinite(site.lat) ? site.lat : null; const lng = Number.isFinite(site.lng) ? site.lng : null;
    return { site, lat, lng, stoppedKwp: stopped.kwp, stoppedUnits: stopped.units, openCritical, state: plantState(site, stopped.kwp, openCritical, kwp(repo, site.id)) };
  });
}
