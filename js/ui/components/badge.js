import { html } from '../html.js';
import { icon } from '../icons.js';

const TONE_ICON = { ok: 'circle-check', warn: 'wrench', danger: 'circle-x', neutral: 'circle-pause', info: 'circle-check' };

export function statusInfo(app, status) {
  const st = app.settings().statuses.find((s) => s.id === status);
  return { tone: st?.tone || 'neutral', label: st?.label || app.t(`status.${status}`) };
}

// Status = icon + text + colour (never colour alone).
export function statusBadge(app, status) {
  if (!status) return html`<span class="badge badge-neutral">${app.t('common.none')}</span>`;
  const { tone, label } = statusInfo(app, status);
  return html`<span class="badge badge-${tone}">${icon(TONE_ICON[tone], 12)}${label}</span>`;
}

export const pill = (text, tone = 'neutral') => html`<span class="badge badge-${tone}">${text}</span>`;

// Counts in configured status order; 'empty' (position without a unit) last.
export function orderedCounts(app, counts) {
  const out = app.settings().statuses.map((s) => [s.id, counts[s.id] || 0]);
  if (counts.empty) out.push(['empty', counts.empty]);
  return out;
}

export function statusBar(app, entries) {
  const total = entries.reduce((a, [, v]) => a + v, 0) || 1;
  const label = entries.map(([k, v]) => `${statusInfo(app, k).label}: ${v}`).join(', ');
  return html`<div class="statusbar" role="img" aria-label="${label}" title="${label}">${entries.filter(([, v]) => v > 0).map(([k, v]) =>
    html`<span style="width:${((v / total) * 100).toFixed(2)}%;background:var(--${statusInfo(app, k).tone})"></span>`)}</div>`;
}
