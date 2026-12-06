// QR label generation history (V2.13) and the QR address setting.
import { resolveQr, printIndex, REPRINT_REASONS, MAX_LABELS, tokenFor, validQrBase } from '../qr.js';
import { LAYOUT_IDS } from '../labels.js';

const FORMATS = ['pdf', 'png', 'svg', 'zip'];
const meta = (ctx) => ({ orgId: ctx.actor.orgId, createdAt: ctx.now, createdBy: ctx.actor.id });

export const generate = {
  cap: 'printQrLabels',
  validate(ctx, { targets, format, layout, reason }) {
    if (!Array.isArray(targets) || !targets.length) return 'qr_empty';
    if (targets.length > MAX_LABELS) return 'qr_too_many';
    if (!FORMATS.includes(format)) return 'invalid_field';
    if (layout && !LAYOUT_IDS.includes(layout)) return 'invalid_field';
    const seen = new Set();
    for (const t of targets) {
      const r = resolveQr(ctx.repo, t.id);
      if (!r || r.type !== t.type) return 'not_found';
      if (seen.has(`${t.type}:${t.id}`)) return 'duplicate';
      seen.add(`${t.type}:${t.id}`);
    }
    const idx = printIndex(ctx.repo);
    const again = targets.filter((t) => idx.has(`${t.type}:${t.id}`));
    if (again.length) {
      if (!REPRINT_REASONS.includes(reason?.code)) return { code: 'reprint_reason_required', details: again.map((t) => t.id) };
      if (reason.code === 'other' && !String(reason.note || '').trim()) return 'reason_required';
    }
    return null;
  },
  apply(ctx, { targets, format, layout, reason }) {
    const idx = printIndex(ctx.repo);
    const n = (ctx.org.counters?.qr || 0) + 1;
    ctx.org = { ...ctx.org, counters: { ...(ctx.org.counters || {}), qr: n } };
    const items = targets.map((t) => {
      const r = resolveQr(ctx.repo, t.id);
      return { type: t.type, id: t.id, token: tokenFor(t.type, r.record), reprint: idx.has(`${t.type}:${t.id}`) };
    });
    const reprints = items.filter((x) => x.reprint).length;
    const rec = {
      id: ctx.newId('qrp'), number: `QR-${String(n).padStart(6, '0')}`, format, layout: layout || null, items, count: items.length, reprints,
      reason: reprints ? { code: reason.code, note: String(reason.note || '').trim() || null } : null, ...meta(ctx),
    };
    const single = items.length === 1 ? items[0] : null;
    return {
      writes: [{ collection: 'orgs', record: ctx.org }, { collection: 'qrPrints', record: rec }],
      entityType: single ? single.type : 'qrPrint', entityId: single ? single.id : rec.id,
      reason: rec.reason ? [rec.reason.code, rec.reason.note].filter(Boolean).join(': ') : null,
      after: { number: rec.number, count: rec.count, reprints, format, layout: rec.layout },
      summary: { key: reprints ? 'audit.qr.reprint' : 'audit.qr.generate', params: { number: rec.number, n: rec.count, format: format.toUpperCase() } },
      result: { id: rec.id, number: rec.number, items },
    };
  },
};

// V5.2: a QR image saved by anyone allowed; recorded in the audit log (who, when, which code, format). Not a label print.
export const download = {
  cap: 'downloadQr',
  validate(ctx, { type, id, format }) {
    if (!['png', 'svg'].includes(format)) return 'invalid_field';
    const r = resolveQr(ctx.repo, id);
    return !r || r.type !== type ? 'not_found' : null;
  },
  apply(ctx, { type, id, format }) {
    const r = resolveQr(ctx.repo, id);
    const code = type === 'equipment' ? r.record.assetCode || r.record.serial : r.record.code;
    return {
      writes: [], entityType: type, entityId: id, positionId: type === 'position' ? id : null,
      after: { format, token: tokenFor(type, r.record) },
      summary: { key: 'audit.qr.download', params: { code, format: format.toUpperCase() } },
      result: { token: tokenFor(type, r.record), code },
    };
  },
};

export const setBase = {
  cap: 'configure',
  validate(ctx, { url }) { return validQrBase(url) ? null : 'invalid_url'; },
  apply(ctx, { url }) {
    const v = String(url || '').trim().replace(/\/+$/, '/');
    const before = ctx.org.settings.qrBaseUrl || '';
    return {
      noop: before === v,
      writes: [{ collection: 'orgs', record: { ...ctx.org, settings: { ...ctx.org.settings, qrBaseUrl: v } } }],
      entityType: 'org', entityId: ctx.org.id, before: { qrBaseUrl: before }, after: { qrBaseUrl: v },
      summary: { key: 'audit.qr.base', params: { url: v || '—' } },
    };
  },
};

// V4.4 how many items one technician can have due on the same day before the schedule shows a conflict.
export const setCapacity = {
  cap: 'configure',
  validate(ctx, { capacity } = {}) { return Number.isInteger(capacity) && capacity >= 1 && capacity <= 20 ? null : 'invalid_number'; },
  apply(ctx, { capacity }) {
    const before = ctx.org.settings.workloadCapacity ?? null;
    return { noop: before === capacity, writes: [{ collection: 'orgs', record: { ...ctx.org, settings: { ...ctx.org.settings, workloadCapacity: capacity } } }], entityType: 'org', entityId: ctx.org.id, before: { workloadCapacity: before }, after: { workloadCapacity: capacity }, summary: { key: 'audit.workload.capacity', params: { n: capacity } } };
  },
};
