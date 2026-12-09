// V5.2 recovery from a mixed set of app files. The service worker serves its cached copy of a file when the network
// request fails, so on a weak connection right after a deploy a page can load some new files and some old ones (seen on
// iOS: sign-in failed with "something went wrong" until a manual refresh). When the errors that only such a mix causes
// appear, the cached files are dropped and the page reloads once, which is what the manual refresh did.
const FLAG = 'solarops.staleReload';
export const STALE = /unknown collection|does not provide an export|Importing a module script failed|Failed to fetch dynamically imported module/i;

export function isStaleError(e) {
  const msg = typeof e === 'string' ? e : e?.message || '';
  return STALE.test(msg);
}

// Returns true when a reload was started (at most once per 60 s, so a real bug cannot cause a reload loop).
export function recoverFromStaleFiles() {
  try {
    const last = Number(sessionStorage.getItem(FLAG) || 0);
    if (Date.now() - last < 60000) return false;
    sessionStorage.setItem(FLAG, String(Date.now()));
  } catch { /* storage blocked: still try once */ }
  const clear = typeof caches !== 'undefined' ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {}) : Promise.resolve();
  clear.then(() => location.reload());
  return true;
}
