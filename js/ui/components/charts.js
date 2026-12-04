import { raw, esc } from '../html.js';

// SVG donut. segments: [{label, value, tone}] where tone maps to a CSS colour token.
export function donut(segments, { size = 160, thickness = 22, center = '', sub = '' } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const c = size / 2, r = (size - thickness) / 2, C = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total ? segments.filter((s) => s.value > 0).map((s) => {
    const len = (s.value / total) * C;
    const arc = `<circle r="${r}" cx="${c}" cy="${c}" fill="none" stroke="var(--${esc(s.tone)})" stroke-width="${thickness}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${c} ${c})"><title>${esc(s.label)}: ${s.value}</title></circle>`;
    offset += len;
    return arc;
  }).join('') : '';
  const aria = esc(segments.map((s) => `${s.label} ${s.value}`).join(', '));
  return raw(`<svg class="donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${aria}"><circle r="${r}" cx="${c}" cy="${c}" fill="none" stroke="var(--surface-2)" stroke-width="${thickness}"/>${arcs}<text x="50%" y="50%" text-anchor="middle" class="donut-num">${esc(center)}</text><text x="50%" y="64%" text-anchor="middle" class="donut-sub">${esc(sub)}</text></svg>`);
}

// V2.16 stacked monthly bars. months: [{label, parts:[{key, value}]}], series: [{key, label, tone}]. Accessible via a title per bar and a text summary.
export function stackedBars(months, series, { height = 200, fmt = (n) => String(n), empty = '' } = {}) {
  const W = 640, padL = 8, padB = 2, padT = 8;
  const max = Math.max(1, ...months.map((m) => m.parts.reduce((s, p) => s + Math.max(0, p.value), 0)));
  if (!months.length || max <= 1 && months.every((m) => m.parts.every((p) => !p.value))) return raw(`<p class="muted chart-empty">${esc(empty)}</p>`);
  const bw = (W - padL) / months.length;
  const ih = height - padB - padT;
  const bars = months.map((m, i) => {
    let y = height - padB;
    const x = padL + i * bw + bw * 0.18;
    const segs = m.parts.map((p) => {
      const h = (Math.max(0, p.value) / max) * ih;
      y -= h;
      const s = series.find((x2) => x2.key === p.key);
      return h > 0 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${h.toFixed(1)}" fill="var(--${esc(s.tone)})"><title>${esc(m.label)} · ${esc(s.label)}: ${esc(fmt(p.value))}</title></rect>` : '';
    }).join('');
    return segs;
  }).join('');
  const aria = esc(months.map((m) => `${m.label}: ${fmt(m.parts.reduce((s, p) => s + Math.max(0, p.value), 0))}`).join('; '));
  const legend = series.map((s) => `<span class="legend-i"><i style="background:var(--${esc(s.tone)})"></i>${esc(s.label)}</span>`).join('');
  return raw(`<div class="chart-wrap"><svg class="bars" viewBox="0 0 ${W} ${height}" role="img" aria-label="${aria}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${height - padB}" y2="${height - padB}" stroke="var(--border)"/>${bars}</svg><div class="bar-ticks" aria-hidden="true">${months.map((m) => `<span>${esc(m.short || m.label)}</span>`).join('')}</div><div class="chart-legend">${legend}</div></div>`);
}

// Round axis maximum and step for a 0..max scale (about 3 intervals).
export function niceScale(max, intervals = 3) {
  if (!(max > 0)) return { top: 1, step: 1 / intervals };
  const raw = max / intervals;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw);
  return { top: Math.ceil(max / step - 1e-9) * step, step };
}
const compact = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : String(+n.toFixed(1)));

// V2.19 monthly bars with their own y-axis and gridlines (HTML, so text never stretches).
// months: [{label, short, value}] or, for grouped bars, [{label, short, values:[...]}] with `series: [{tone, label}]`.
export function barChart(months, { tone = 'info', series = null, fmt = (n) => String(n), tick = compact, empty = '', height = 140 } = {}) {
  const vals = (m) => (series ? m.values : [m.value]).map((v) => Math.max(0, v || 0));
  if (!months.length || months.every((m) => !vals(m).some(Boolean))) return raw(`<p class="muted chart-empty">${esc(empty)}</p>`);
  const { top, step } = niceScale(Math.max(...months.flatMap(vals)));
  const n = Math.round(top / step);
  const ticks = Array.from({ length: n + 1 }, (_, i) => i * step);
  const axis = ticks.map((v) => `<span style="bottom:${((v / top) * 100).toFixed(2)}%">${esc(tick(v))}</span>`).join('');
  const grid = ticks.map((v) => `<i style="bottom:${((v / top) * 100).toFixed(2)}%"></i>`).join('');
  const tones = series ? series.map((x) => x.tone) : [tone];
  const cols = months.map((m) => {
    const title = series ? `${m.label}: ${series.map((x, i) => `${x.label} ${fmt(vals(m)[i])}`).join(', ')}` : `${m.label}: ${fmt(m.value)}`;
    const bars = vals(m).map((v, i) => (v > 0 ? `<b style="height:${((v / top) * 100).toFixed(2)}%;background:var(--${esc(tones[i])})"></b>` : `<b class="bc-nil"></b>`)).join('');
    return `<div class="bc-col" title="${esc(title)}">${bars}</div>`;
  }).join('');
  const labels = months.map((m) => `<span>${esc(m.short || m.label)}</span>`).join('');
  const aria = esc(months.map((m) => (series ? `${m.label}: ${series.map((x, i) => `${x.label} ${fmt(vals(m)[i])}`).join(', ')}` : `${m.label}: ${fmt(m.value)}`)).join('; '));
  const legend = series ? `<div class="chart-legend bc-legend">${series.map((x) => `<span class="legend-i"><i style="background:var(--${esc(x.tone)})"></i>${esc(x.label)}</span>`).join('')}</div>` : '';
  return raw(`<div class="bc-wrap"><div class="bc" style="--bc-tone:var(--${esc(tone)});--bc-h:${height}px" role="img" aria-label="${aria}"><div class="bc-axis" aria-hidden="true">${axis}</div><div class="bc-plot"><div class="bc-grid" aria-hidden="true">${grid}</div><div class="bc-cols">${cols}</div></div><div class="bc-x" aria-hidden="true">${labels}</div></div>${legend}</div>`);
}
