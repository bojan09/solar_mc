import { html } from '../html.js';
import { icon } from '../icons.js';

export function kpiTile({ label, value, icon: ic, href, tone, sub }) {
  const cls = `kpi${tone ? ` tone-${tone}` : ''}`;
  const inner = html`<span class="kpi-label">${ic ? icon(ic, 16) : ''}${label}</span><span class="kpi-value">${value}</span>${sub ? html`<span class="kpi-sub">${sub}</span>` : ''}`;
  return href ? html`<a class="${cls}" href="${href}">${inner}</a>` : html`<div class="${cls}">${inner}</div>`;
}

export function card({ title, icon: ic, actions = '', body, flush = false }) {
  return html`<section class="card${flush ? ' flush' : ''}"><div class="card-head"><h2>${ic ? icon(ic, 18) : ''}${title}</h2>${actions}</div>${body}</section>`;
}
