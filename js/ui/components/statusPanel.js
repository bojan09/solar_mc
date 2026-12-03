import { html } from '../html.js';
import { donut } from './charts.js';
import { statusInfo } from './badge.js';

export function statusPanel(app, entries, sub) {
  const total = entries.reduce((a, [, v]) => a + v, 0);
  const segs = entries.map(([k, v]) => ({ ...statusInfo(app, k), value: v }));
  return html`<div class="donut-wrap">${donut(segs, { center: app.i18n.num(total), sub })}<ul class="legend">${segs.map((s) =>
    html`<li><span class="sw" style="background:var(--${s.tone})"></span>${s.label}<span class="v">${app.i18n.num(s.value)}</span></li>`)}</ul></div>`;
}
