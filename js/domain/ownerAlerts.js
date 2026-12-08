// V5.2 Owner alerts: the few events an owner wants to hear about at once, with quiet hours and a daily summary.
// Channels: in-app (bell) and browser notifications on the owner's devices work in the prototype; email (Resend) and Viber
// are recorded as previews of what production would send (sending needs the server). Every alert is logged with the
// result per channel, so the owner can see what went where.
import { stoppedNow } from './energyLoss.js';
import { isOverdue, isActive } from './workorders.js';
import { isLowStock } from './inventory.js';
import * as H from './hierarchy.js';

export const ALERT_KINDS = ['alarmCritical', 'alarmMajor', 'inverterDown', 'woOverdue', 'stockLow'];
export const CHANNELS = ['inapp', 'push', 'email', 'viber'];
export const DEFAULT_ALERTS = {
  kinds: { alarmCritical: true, alarmMajor: true, inverterDown: true, woOverdue: true, stockLow: false },
  downMinutes: 60,
  quiet: { on: true, from: '22:00', to: '07:00', critical: true }, // critical alerts still come through quiet hours
  digest: { on: true, at: '07:30' },
  channels: { inapp: true, push: true, email: true, viber: false },
  email: '', viberPhone: '',
};
export const alertSettings = (settings) => {
  const s = settings?.ownerAlerts || {};
  return { ...DEFAULT_ALERTS, ...s, kinds: { ...DEFAULT_ALERTS.kinds, ...(s.kinds || {}) }, quiet: { ...DEFAULT_ALERTS.quiet, ...(s.quiet || {}) },
    digest: { ...DEFAULT_ALERTS.digest, ...(s.digest || {}) }, channels: { ...DEFAULT_ALERTS.channels, ...(s.channels || {}) } };
};
export const CRITICAL_KINDS = ['alarmCritical', 'inverterDown'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const validTime = (v) => HHMM.test(String(v || ''));

// Local plant clock (Europe/Skopje: CET, CEST from the last Sunday of March to the last Sunday of October).
const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return d.getUTCDate() - d.getUTCDay(); };
export function localParts(iso) {
  const t = Date.parse(iso); const y = new Date(t).getUTCFullYear();
  const dst = t >= Date.UTC(y, 2, lastSunday(y, 2), 1) && t < Date.UTC(y, 9, lastSunday(y, 9), 1);
  const l = new Date(t + (dst ? 2 : 1) * 3600000);
  return { date: l.toISOString().slice(0, 10), minutes: l.getUTCHours() * 60 + l.getUTCMinutes() };
}
const mins = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
export function inQuiet(cfg, iso) {
  if (!cfg.quiet.on) return false;
  const m = localParts(iso).minutes; const a = mins(cfg.quiet.from); const b = mins(cfg.quiet.to);
  return a <= b ? m >= a && m < b : m >= a || m < b; // window may cross midnight
}

// Alert candidates from the current records. Each has a stable key, so an alert is raised once per occurrence.
export function candidates(repo, settings, nowIso) {
  const cfg = alertSettings(settings);
  const out = [];
  const code = (positionId) => repo.get('positions', positionId)?.code || '';
  if (cfg.kinds.alarmCritical || cfg.kinds.alarmMajor) {
    for (const a of repo.all('alarms')) {
      if (a.status === 'dismissed' || a.clearedAt) continue;
      const kind = a.severity === 'critical' ? 'alarmCritical' : a.severity === 'major' ? 'alarmMajor' : null;
      if (!kind || !cfg.kinds[kind]) continue;
      out.push({ key: `alarm|${a.id}`, kind, at: a.occurredAt, link: a.faultId ? `#/faults/${a.faultId}` : '#/alarms?status=review',
        title: { key: `oa.t.${kind}`, params: { name: a.name, code: code(a.positionId) || a.device || a.serial || '' } } });
    }
  }
  if (cfg.kinds.inverterDown) {
    const now = Date.parse(nowIso);
    for (const e of repo.all('equipment')) {
      if (e.status !== 'not_working') continue;
      const p = H.currentPosition(repo, e.id);
      if (!p || p.kind !== 'inverter') continue;
      // When it stopped: the last status change to "not working", else the earliest open fault or work order on it.
      const ch = repo.where('audit', (x) => x.action === 'equipment.setStatus' && x.entityId === e.id && x.after?.status === 'not_working').sort((x, y) => y.at.localeCompare(x.at))[0];
      const since = ch?.at || repo.where('faults', (f) => f.positionId === p.id && !f.resolvedAt && f.status !== 'dismissed').map((f) => f.createdAt).sort()[0]
        || repo.where('workOrders', (w) => w.positionId === p.id && isActive(w)).map((w) => w.reportedAt).sort()[0];
      if (!since || now - Date.parse(since) < cfg.downMinutes * 60000) continue;
      out.push({ key: `down|${e.id}|${since}`, kind: 'inverterDown', at: new Date(Date.parse(since) + cfg.downMinutes * 60000).toISOString(), link: `#/positions/${p.id}`,
        title: { key: 'oa.t.inverterDown', params: { code: p.code, min: cfg.downMinutes, kwp: Math.round(H.kwp(repo, p.id)) } } });
    }
  }
  if (cfg.kinds.woOverdue) {
    const today = nowIso.slice(0, 10);
    for (const w of repo.all('workOrders')) if (isActive(w) && isOverdue(w, today)) out.push({ key: `overdue|${w.id}|${w.dueDate}`, kind: 'woOverdue', at: `${w.dueDate}T23:00:00.000Z` < nowIso ? `${w.dueDate}T23:00:00.000Z` : nowIso, link: `#/work-orders/${w.id}`, title: { key: 'oa.t.woOverdue', params: { number: w.number, title: w.title } } });
  }
  if (cfg.kinds.stockLow) {
    for (const p of repo.all('parts')) if (!p.archived && isLowStock(repo, p)) out.push({ key: `stock|${p.id}`, kind: 'stockLow', at: nowIso, link: `#/parts/${p.id}`, title: { key: 'oa.t.stockLow', params: { name: p.name } } });
  }
  return out;
}

// Per-channel result for one alert: inapp/push are delivered on the owner's devices; email/viber are production previews;
// held = quiet hours (goes into the next summary); off = channel switched off or no address.
export function deliveries(cfg, kind, quiet) {
  const held = quiet && !(cfg.quiet.critical && CRITICAL_KINDS.includes(kind));
  return CHANNELS.map((ch) => {
    if (!cfg.channels[ch]) return { channel: ch, status: 'off' };
    if (ch === 'inapp') return { channel: ch, status: 'shown' }; // the bell always records it
    if (held) return { channel: ch, status: 'held' };
    if (ch === 'push') return { channel: ch, status: 'sent' };
    if (ch === 'email') return { channel: ch, status: cfg.email ? 'preview' : 'off' };
    return { channel: ch, status: cfg.viberPhone ? 'preview' : 'off' };
  });
}

// The first alert run marks everything already true as "known" without sending, so switching alerts on does not flood
// the owner with old news; from then on only new occurrences are sent.
export const seenKeys = (repo) => new Set(repo.all('ownerAlerts').map((a) => a.key));
export const recent = (repo, n = 50) => repo.all('ownerAlerts').filter((a) => !a.baseline).sort((a, b) => b.at.localeCompare(a.at)).slice(0, n);
export const owners = (repo) => repo.where('users', (u) => u.active && u.role === 'admin');
export const stoppedSummary = (repo, settings, nowIso) => stoppedNow(repo, settings, { nowIso });
