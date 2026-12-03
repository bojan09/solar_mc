export function compile(routes) {
  return routes.map((r) => ({
    ...r,
    re: r.path === '*' ? /^.*$/ : new RegExp(`^${r.path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
  }));
}

// Route guard: signed out → sign-in screen; route capability missing → "No access" page.
export function access(route, user, can) {
  if (!user) return 'login';
  if (route?.cap && !can(route.cap)) return 'forbidden';
  return 'ok';
}

export function matchRoute(compiled, hash) {
  const rawHash = String(hash || '').replace(/^#/, '') || '/';
  const [path, qs = ''] = rawHash.split('?');
  for (const r of compiled) {
    const m = path.match(r.re);
    if (m) {
      const params = Object.fromEntries(Object.entries(m.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]));
      return { route: r, params, query: Object.fromEntries(new URLSearchParams(qs)) };
    }
  }
  return null;
}
