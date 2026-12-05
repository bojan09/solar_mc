import { html } from '../html.js';
import { icon } from '../icons.js';
import { ADMIN } from '../routes.js';

// V5: administration lives here (reached from the user menu), not in the everyday sidebar.
export const title = (app) => app.t('nav.admin');
const allowed = (app, it) => !it.cap || app.can(it.cap);
export const adminItems = (app) => ADMIN.flatMap((g) => g.items).filter((it) => allowed(app, it));

export function render(app) {
  const { t } = app;
  const groups = ADMIN.map((g) => ({ ...g, items: g.items.filter((it) => allowed(app, it)) })).filter((g) => g.items.length);
  if (!groups.length) return html`<div class="page-head"><div><h1>${t('nav.admin')}</h1></div></div><div class="empty-state">${t('hub.noAdmin')}</div>`;
  return html`<div class="page-head"><div><h1>${t('nav.admin')}</h1><div class="sub">${t('hub.adminSub')}</div></div></div>
  ${groups.map((g) => html`<section class="hub-group"><h2 class="section-title">${t(`hub.group.${g.group}`)}</h2><div class="hub-grid">${g.items.map((it) => html`<a class="hub-card" href="${it.href}" data-hub="${it.key}"><span class="hub-ic">${icon(it.icon, 20)}</span><span class="hub-tx"><strong>${t(`nav.${it.key}`)}</strong><span>${t(`hub.d.${it.key}`)}</span></span>${icon('chevron-right', 16)}</a>`)}</div></section>`)}`;
}
