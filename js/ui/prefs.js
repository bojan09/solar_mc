// Per-viewer conveniences only (language, theme, demo user). Never business data.
const KEY = 'solar-om.prefs';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export const prefs = {
  get: (k) => read()[k],
  set(k, v) {
    const p = read();
    p[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable: keep in-session only */ }
  },
};
