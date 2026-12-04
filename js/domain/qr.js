// QR identity (V2.13). A QR encodes `<base>#/q/<token>`: units use their permanent asset ID, positions their record ID.
// Only the token is read back, so the host part can change without invalidating printed labels.
export const qrHash = (id) => `#/q/${encodeURIComponent(id)}`;
export const qrUrl = (pageUrl, id) => `${String(pageUrl).split('#')[0]}${qrHash(id)}`;

export const QR_POSITION_KINDS = ['site', 'block', 'inverter', 'device', 'string'];
export const REPRINT_REASONS = ['damaged', 'lost', 'data_changed', 'other'];
export const MAX_LABELS = 1000;

export function extractId(text) {
  const s = String(text || '').trim();
  const m = s.match(/#\/q\/([^?#\s]+)/);
  return m ? decodeURIComponent(m[1]) : s;
}

// Token for a position or a unit (asset ID when it has one; old units fall back to the record id).
export const tokenFor = (type, rec) => (type === 'equipment' ? rec.assetCode || rec.id : rec.id);

// Base address: configured qrBaseUrl, else the current page (without hash/query).
export const qrBase = (settings, pageUrl) => String(settings?.qrBaseUrl || pageUrl || '').split('#')[0].split('?')[0];
export const qrTargetUrl = (settings, pageUrl, type, rec) => qrUrl(qrBase(settings, pageUrl), tokenFor(type, rec));

export function validQrBase(v) {
  const s = String(v || '').trim();
  if (!s) return true;
  if (s.includes('#') || s.length > 200) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname));
  } catch { return false; }
}

export function resolveQr(repo, raw) {
  const id = String(raw || '').trim();
  if (!id) return null;
  const p = repo.get('positions', id);
  if (p) return { type: 'position', record: p };
  const e = repo.get('equipment', id);
  if (e) return { type: 'equipment', record: e };
  const code = id.toUpperCase();
  const byCode = repo.all('equipment').find((x) => x.assetCode && x.assetCode.toUpperCase() === code);
  return byCode ? { type: 'equipment', record: byCode } : null;
}

// Print history per target: { count, last } keyed by `${type}:${id}`.
export function printIndex(repo) {
  const m = new Map();
  for (const g of repo.all('qrPrints')) for (const it of g.items) {
    const k = `${it.type}:${it.id}`;
    const cur = m.get(k) || { count: 0, last: null };
    cur.count++;
    if (!cur.last || g.createdAt > cur.last) cur.last = g.createdAt;
    m.set(k, cur);
  }
  return m;
}
export const printsOf = (repo, type, id) => repo.all('qrPrints').filter((g) => g.items.some((it) => it.type === type && it.id === id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
