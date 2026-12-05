import * as H from './hierarchy.js';
import { warrantyState, WARRANTY_SOON_DAYS } from './lifecycle.js';
import { woCost } from './workorders.js';

// V4.7 warranty and lifecycle summary, built only from registered data. A missing value stays missing (nothing is guessed).
const day = (iso) => String(iso || '').slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const PROBLEMS = ['no_end', 'no_start', 'no_provider', 'no_document', 'bad_order'];

export function warrantyRows(repo, today) {
  const docs = repo.where('documents', (d) => d.kind === 'warranty' && d.current !== false);
  const hasDoc = (e) => docs.some((d) => (d.ownerType === 'equipment' && d.ownerId === e.id) || (d.ownerType === 'model' && d.ownerId === e.modelId));
  const wos = repo.all('workOrders');
  return repo.all('equipment').map((e) => {
    const m = repo.get('models', e.modelId);
    const pos = H.currentPosition(repo, e.id);
    const first = repo.where('installations', (i) => i.equipmentId === e.id).map((i) => day(i.from)).sort()[0] || null;
    const last = repo.where('installations', (i) => i.equipmentId === e.id && i.to).map((i) => day(i.to)).sort().at(-1) || null;
    const mine = wos.filter((w) => w.equipmentId === e.id);
    const state = warrantyState(e, today);
    const problems = [];
    if (!e.warrantyEnd) problems.push('no_end');
    if (!e.warrantyStart) problems.push('no_start');
    if (!(e.warrantyProvider || m?.manufacturer)) problems.push('no_provider');
    if (!hasDoc(e)) problems.push('no_document');
    if (e.warrantyStart && e.warrantyEnd && e.warrantyEnd < e.warrantyStart) problems.push('bad_order');
    const ended = H.currentPosition(repo, e.id) ? null : last;
    return {
      unit: e, model: m, position: pos, site: pos ? H.siteOf(repo, pos.id) : null, state, daysLeft: e.warrantyEnd ? daysBetween(today, e.warrantyEnd) : null,
      start: e.warrantyStart || null, end: e.warrantyEnd || null, provider: e.warrantyProvider || m?.manufacturer || null, providerSource: e.warrantyProvider ? 'unit' : m?.manufacturer ? 'model' : null,
      problems, firstInstalled: first, operationalDays: first ? daysBetween(first, ended || today) : null, retired: ['scrapped', 'retired'].includes(e.lifecycle),
      failures: mine.filter((w) => w.type === 'corrective').length, workOrders: mine.length, cost: mine.reduce((n, w) => n + woCost(repo, w.id).total, 0),
      replaced: !!e.replacedById, replacesId: e.replacesId || null,
    };
  });
}

export function warrantyReport(repo, today) {
  const rows = warrantyRows(repo, today);
  const live = rows.filter((r) => !r.retired);
  return {
    rows,
    expiring: live.filter((r) => r.state === 'expiring').sort((a, b) => a.end.localeCompare(b.end)),
    expired: live.filter((r) => r.state === 'expired').sort((a, b) => b.end.localeCompare(a.end)),
    incomplete: live.filter((r) => r.problems.length),
    // replacement planning: an out-of-warranty (or soon) unit with repeated corrective work. Facts only, no prediction.
    planning: live.filter((r) => ['expired', 'expiring'].includes(r.state) && r.failures >= 2).sort((a, b) => b.failures - a.failures),
    counts: { total: live.length, active: live.filter((r) => r.state === 'active').length, expiring: live.filter((r) => r.state === 'expiring').length, expired: live.filter((r) => r.state === 'expired').length, unknown: live.filter((r) => r.state === 'unknown').length },
  };
}
export { WARRANTY_SOON_DAYS };
