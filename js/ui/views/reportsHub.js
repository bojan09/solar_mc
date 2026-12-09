import { html } from '../html.js';
import { icon } from '../icons.js';

// V5: one place for reports; each opens the existing report screen with its own filters.
export const title = (app) => app.t('nav.reportsArea');
const REPORTS = [
  { key: 'overview', href: '#/overview', icon: 'layers' },
  { key: 'production', href: '#/production', icon: 'zap' },
  { key: 'reliability', href: '#/reliability', icon: 'activity' },
  { key: 'downtime', href: '#/incidents?tab=downtime', icon: 'clock' },
  { key: 'costs', href: '#/costs', icon: 'clipboard-list', cap: 'viewCosts' },
  { key: 'condition', href: '#/condition', icon: 'activity' },
  { key: 'warranty', href: '#/warranty', icon: 'shield-check' },
  { key: 'workload', href: '#/workload', icon: 'calendar', cap: 'assignWO' },
  { key: 'activity', href: '#/activity', icon: 'history', cap: 'viewAudit' },
  { key: 'export', href: '#/export', icon: 'download', cap: ['exportData', 'exportReports'] },
];
const can = (app, cap) => !cap || [].concat(cap).some((c) => app.can(c));

export function render(app) {
  const { t } = app;
  return html`<div class="page-head"><div><h1>${t('nav.reportsArea')}</h1><div class="sub">${t('hub.reportsSub')}</div></div></div>
  <div class="hub-grid">${REPORTS.filter((r) => can(app, r.cap)).map((r) => html`<a class="hub-card" href="${r.href}" data-hub="${r.key}"><span class="hub-ic">${icon(r.icon, 20)}</span><span class="hub-tx"><strong>${t(`hub.r.${r.key}.t`)}</strong><span>${t(`hub.r.${r.key}.d`)}</span></span>${icon('chevron-right', 16)}</a>`)}</div>`;
}
