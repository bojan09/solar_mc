import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pmCompliance } from '../../domain/pm.js';
import { childrenOf } from '../../domain/hierarchy.js';
import { addDays, isoDate } from '../../core/dates.js';

const TYPE = { preventive: ['info', 'calendar-check'], corrective: ['warn', 'wrench'], inspection: ['neutral', 'clipboard-list'] };
const OUT = { on_time: ['ok', 'circle-check'], late: ['warn', 'clock'], skipped: ['neutral', 'skip-forward'], open: ['info', 'calendar'] };
const badge = ([tone, ic], text) => html`<span class="badge badge-${tone}">${icon(ic, 12)}${text}</span>`;

export const planTypeBadge = (app, type) => badge(TYPE[type || 'preventive'], app.t(`pm.types.${type || 'preventive'}`));
export const outcomeBadge = (app, o) => badge(OUT[o], app.t(`pm.outcomes.${o}`));

const typeName = (app, ty) => (app.i18n.lang === 'en' ? ty.nameEn || ty.name : ty.name);

// "Device · Transformer · ABB …" — target kind narrowed by category and model.
export function planTarget(app, tpl) {
  const { t, repo } = app;
  const parts = [t(`kind.${tpl.targetKind}`)];
  const ty = tpl.typeId && repo.get('equipmentTypes', tpl.typeId);
  if (ty) parts.push(typeName(app, ty));
  const m = tpl.modelId && repo.get('models', tpl.modelId);
  if (m) parts.push(`${m.manufacturer} ${m.model}`);
  return parts.join(' · ');
}

// Link to the work an occurrence issued: WO-… or INS-….
export function occWorkLink(app, o) {
  const { repo } = app;
  const wo = o.workOrderId && repo.get('workOrders', o.workOrderId);
  if (wo) return html`<a class="mono" href="#/work-orders/${wo.id}">${wo.number}</a>`;
  const ins = o.inspectionId && repo.get('inspections', o.inspectionId);
  if (ins) return html`<a class="mono" href="#/inspections/${ins.id}">${ins.number}</a>`;
  return '—';
}

// On-time rate per plant over the last 12 months (V2.8).
export function perSiteCompliance(app) {
  const { repo, t, i18n } = app;
  const today = app.clock.todayIso();
  const from = isoDate(addDays(new Date(`${today}T00:00:00Z`), -365));
  const grace = app.settings().pmGraceDays;
  const rows = childrenOf(repo, null).map((s) => ({ s, c: pmCompliance(repo, from, today, grace, (o) => o.siteId === s.id) })).filter((r) => r.c.due);
  if (!rows.length) return '';
  const body = html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.site')}</th><th class="num">${t('pm.settled')}</th><th class="num">${t('pm.onTime')}</th><th class="num">${t('pm.compliance')}</th></tr></thead>
    <tbody>${rows.map(({ s, c }) => html`<tr><td><a href="#/sites/${s.id}">${s.code}</a> · ${s.name}</td><td class="num">${i18n.num(c.due)}</td><td class="num">${i18n.num(c.onTime)}</td>
      <td class="num"><span class="badge badge-${c.rate >= 0.9 ? 'ok' : c.rate >= 0.7 ? 'warn' : 'danger'}">${i18n.num(Math.round(c.rate * 100))} %</span></td></tr>`)}</tbody></table></div>`;
  return card({ title: t('pm.bySite'), icon: 'circle-check', body, flush: true });
}
