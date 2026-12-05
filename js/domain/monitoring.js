// V4.20 local monitoring. Events are written by the app itself (errors, failed sign-ins, failed actions, slow operations) and kept
// to the latest MAX_EVENTS. Messages are trimmed and never carry PINs, payloads or file contents.
export const KINDS = ['error', 'auth_fail', 'action_error', 'slow', 'integrity', 'storage'];
export const MAX_EVENTS = 500;
export const SLOW_MS = 250;
export const clean = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').replace(/(pin|password|passphrase|token|secret)\s*[:=]\s*\S+/gi, '$1=[hidden]').slice(0, n);

export function summarize(events, nowIso, hours = 24) {
  const since = Date.parse(nowIso) - hours * 3600000;
  const recent = events.filter((e) => Date.parse(e.at) >= since);
  const by = Object.fromEntries(KINDS.map((k) => [k, recent.filter((e) => e.kind === k).length]));
  return { total: recent.length, by, last: events.sort((a, b) => b.at.localeCompare(a.at))[0] || null };
}
export function stats(samples) {
  if (!samples.length) return { n: 0, avg: null, p95: null, max: null };
  const s = [...samples].sort((a, b) => a - b);
  return { n: s.length, avg: Math.round(s.reduce((a, b) => a + b, 0) / s.length), p95: Math.round(s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]), max: Math.round(s.at(-1)) };
}
export const backupAge = (repo, today) => {
  const last = repo.all('backups').filter((b) => b.type === 'backup' || !b.type).map((b) => b.at || b.createdAt).filter(Boolean).sort().at(-1) || null;
  return { last, days: last ? Math.round((Date.parse(today) - Date.parse(String(last).slice(0, 10))) / 86400000) : null };
};
