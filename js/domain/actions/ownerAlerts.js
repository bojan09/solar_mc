// V5.2 Owner alerts: evaluation by the app's scheduler (system actor), the Owner's rules, and a test alert.
import { ALERT_KINDS, CHANNELS, alertSettings, validTime, candidates, deliveries, inQuiet, localParts, seenKeys, owners } from '../ownerAlerts.js';
import { stoppedNow } from '../energyLoss.js';

const META = 'ownerAlertsBaseline';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ]{8,16}$/;

function alertRecord(ctx, c, cfg, quiet) {
  return { id: ctx.newId('oal'), orgId: ctx.actor.orgId, key: c.key, kind: c.kind, eventAt: c.at, at: ctx.now, title: c.title, link: c.link,
    quiet: !!quiet, deliveries: deliveries(cfg, c.kind, quiet), digestedAt: null, baseline: false };
}
const notifyOwners = (repo, a) => owners(repo).map((u) => ({ userId: u.id, event: `owner.${a.kind}`, title: a.title, link: a.link }));

export const evaluate = {
  cap: 'view', // system scheduler only (validate)
  validate(ctx) { return ctx.actor?.id === 'system' ? null : 'forbidden'; },
  apply(ctx) {
    const { repo } = ctx;
    const cfg = alertSettings(ctx.settings);
    const list = candidates(repo, ctx.settings, ctx.now);
    const seen = seenKeys(repo);
    const writes = []; const notify = [];
    // First run: what is already true is recorded as known, not sent.
    if (!repo.get('meta', META)) {
      for (const c of list) writes.push({ collection: 'ownerAlerts', record: { ...alertRecord(ctx, c, cfg, false), baseline: true, deliveries: [] } });
      writes.push({ collection: 'meta', record: { id: META, value: ctx.now } });
      return { writes, silent: true, entityType: 'ownerAlerts', entityId: 'baseline', summary: { key: 'audit.oa.baseline', params: {} }, result: { sent: 0, baseline: list.length } };
    }
    const quiet = inQuiet(cfg, ctx.now);
    let sent = 0;
    for (const c of list) {
      if (seen.has(c.key)) continue;
      const a = alertRecord(ctx, c, cfg, quiet);
      writes.push({ collection: 'ownerAlerts', record: a }); seen.add(c.key);
      if (cfg.channels.inapp) notify.push(...notifyOwners(repo, a));
      sent += 1;
    }
    // Daily summary at the Owner's time (local), once per day: what was held overnight plus the state now.
    const lp = localParts(ctx.now);
    const digestKey = `digest|${lp.date}`;
    if (cfg.digest.on && validTime(cfg.digest.at) && lp.minutes >= Number(cfg.digest.at.slice(0, 2)) * 60 + Number(cfg.digest.at.slice(3)) && !seen.has(digestKey)) {
      const held = repo.where('ownerAlerts', (x) => x.quiet && !x.digestedAt && !x.baseline);
      const down = stoppedNow(repo, ctx.settings, { nowIso: ctx.now });
      const openCrit = repo.where('faults', (f) => f.severity === 'critical' && !f.resolvedAt && f.status !== 'dismissed').length;
      const d = alertRecord(ctx, { key: digestKey, kind: 'digest', at: ctx.now, link: '#/', title: { key: 'oa.t.digest', params: { held: held.length, kwp: down.kwp, crit: openCrit } } }, cfg, false);
      writes.push({ collection: 'ownerAlerts', record: d }, ...held.map((x) => ({ collection: 'ownerAlerts', record: { ...x, digestedAt: ctx.now } })));
      if (cfg.channels.inapp) notify.push(...notifyOwners(repo, d));
      sent += 1;
    }
    return { noop: !writes.length, writes, notify, silent: true, entityType: 'ownerAlerts', entityId: 'evaluate', summary: { key: 'audit.oa.evaluate', params: { n: sent } }, result: { sent } };
  },
};

export const setRules = {
  cap: 'configure',
  validate(ctx, { rules } = {}) {
    if (!rules || typeof rules !== 'object') return 'invalid_field';
    // Only known settings, with the right types (a stray key would be stored and silently ignored).
    const TOP = ['kinds', 'downMinutes', 'quiet', 'digest', 'channels', 'email', 'viberPhone'];
    const SUB = { kinds: ALERT_KINDS, channels: CHANNELS, quiet: ['on', 'from', 'to', 'critical'], digest: ['on', 'at'] };
    if (Object.keys(rules).some((k) => !TOP.includes(k))) return 'invalid_field';
    for (const [k, allowed] of Object.entries(SUB)) {
      if (rules[k] === undefined) continue;
      if (typeof rules[k] !== 'object' || rules[k] === null || Object.keys(rules[k]).some((x) => !allowed.includes(x))) return 'invalid_field';
      for (const [x, v] of Object.entries(rules[k])) if (!['from', 'to', 'at'].includes(x) && typeof v !== 'boolean') return 'invalid_field';
    }
    if ((rules.email !== undefined && typeof rules.email !== 'string') || (rules.viberPhone !== undefined && typeof rules.viberPhone !== 'string')) return 'invalid_field';
    const r = { ...alertSettings(ctx.settings), ...rules };
    if (rules.kinds && Object.keys(rules.kinds).some((k) => !ALERT_KINDS.includes(k))) return 'invalid_field';
    if (rules.channels && Object.keys(rules.channels).some((k) => !CHANNELS.includes(k))) return 'invalid_field';
    if (!Number.isInteger(r.downMinutes) || r.downMinutes < 5 || r.downMinutes > 1440) return 'invalid_field';
    if (![r.quiet?.from, r.quiet?.to, r.digest?.at].every(validTime)) return 'invalid_time';
    if (r.email && !EMAIL.test(r.email)) return 'invalid_email';
    if (r.viberPhone && !PHONE.test(r.viberPhone)) return 'invalid_phone';
    return null;
  },
  apply(ctx, { rules }) {
    const before = alertSettings(ctx.settings);
    const cur = ctx.settings.ownerAlerts || {};
    const next = { ...cur, ...rules, kinds: { ...(cur.kinds || {}), ...(rules.kinds || {}) }, channels: { ...(cur.channels || {}), ...(rules.channels || {}) },
      quiet: { ...(cur.quiet || {}), ...(rules.quiet || {}) }, digest: { ...(cur.digest || {}), ...(rules.digest || {}) } };
    if (typeof next.email === 'string') next.email = next.email.trim().slice(0, 120);
    if (typeof next.viberPhone === 'string') next.viberPhone = next.viberPhone.trim().slice(0, 20);
    return {
      noop: JSON.stringify(alertSettings({ ownerAlerts: next })) === JSON.stringify(before),
      writes: [{ collection: 'orgs', record: { ...ctx.org, settings: { ...ctx.org.settings, ownerAlerts: next } } }],
      entityType: 'org', entityId: ctx.org.id, before, after: alertSettings({ ownerAlerts: next }), summary: { key: 'audit.oa.rules', params: {} },
    };
  },
};

// A test alert through every switched-on channel, ignoring quiet hours.
export const test = {
  cap: 'configure',
  validate() { return null; },
  apply(ctx) {
    const cfg = alertSettings(ctx.settings);
    const a = alertRecord(ctx, { key: `test|${ctx.now}`, kind: 'test', at: ctx.now, link: '#/owner-alerts', title: { key: 'oa.t.test', params: {} } }, cfg, false);
    // Written directly: the notification planner leaves out the person who acted, and the test is for the Owner pressing it.
    const rows = cfg.channels.inapp ? owners(ctx.repo).map((u) => ({ id: ctx.newId('ntf'), orgId: ctx.actor.orgId, userId: u.id, event: 'owner.test', category: 'system', title: a.title, link: a.link,
      at: ctx.now, readAt: null, channel: 'inapp', actorId: ctx.actor.id, dedupeKey: `owner.test|${a.id}|${u.id}`, count: 1 })) : [];
    return { writes: [{ collection: 'ownerAlerts', record: a }, ...rows.map((r) => ({ collection: 'notifications', record: r }))], entityType: 'ownerAlerts', entityId: a.id, summary: { key: 'audit.oa.test', params: {} }, result: { id: a.id } };
  },
};
