// QR payloads encode an immutable record id, never a name or serial.
// Positions (blocks, inverter slots) and physical units each have their own identity.
export const qrHash = (id) => `#/q/${encodeURIComponent(id)}`;
export const qrUrl = (pageUrl, id) => `${String(pageUrl).split('#')[0]}${qrHash(id)}`;

export function extractId(text) {
  const s = String(text || '').trim();
  const m = s.match(/#\/q\/([^?#\s]+)/);
  return m ? decodeURIComponent(m[1]) : s;
}

export function resolveQr(repo, id) {
  const p = repo.get('positions', id);
  if (p) return { type: 'position', record: p };
  const e = repo.get('equipment', id);
  if (e) return { type: 'equipment', record: e };
  return null;
}
