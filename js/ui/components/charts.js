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
