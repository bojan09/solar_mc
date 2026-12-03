export function compile(routes) {
  return routes.map((r) => ({
    ...r,
    re: r.path === '*' ? /^.*$/ : new RegExp(`^${r.path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
  }));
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
