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
