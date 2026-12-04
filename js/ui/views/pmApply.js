import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { addDays, isoDate } from '../../core/dates.js';
import { planCandidates } from '../../domain/pm.js';
import { planTarget } from './pmCommon.js';

export const title = (app) => app.t('pm.applyTitle');

const qs = (q) => `#/maintenance/apply?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`;

// Bulk apply: one template → many positions of its target kind, optionally filtered by site.
export function render(app, _, query) {
  const { repo, t } = app;
  const crumbs = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/maintenance?tab=schedules">${t('nav.pm')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('pm.applyTitle')}</span></nav>`;
  if (!app.can('managePlans')) return html`${crumbs}<div class="empty-state">${t('err.forbidden')}</div>`;
  const tpls = repo.where('pmTemplates', (x) => x.active).sort((a, b) => a.name.localeCompare(b.name));
  const tpl = repo.get('pmTemplates', query.template);
  const sites = H.childrenOf(repo, null);
  const site = sites.find((s) => s.id === query.site) || null;
  const existing = tpl ? new Set(repo.where('pmSchedules', (s) => s.templateId === tpl.id && s.active).map((s) => s.positionId)) : new Set();
  const cands = tpl ? planCandidates(repo, tpl, site?.id || null).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })) : [];
  const free = cands.filter((p) => !existing.has(p.id));
  const users = repo.where('users', (u) => u.active);
  const pre = query.select === 'new';
  const pickers = html`<div class="form-grid">
    <div class="field"><label for="ap-template">${t('pm.template')}</label><select class="select" id="ap-template" data-change="pickTemplate"><option value="">${t('common.choose')}</option>${tpls.map((x) =>
      html`<option value="${x.id}" ${x.id === tpl?.id ? 'selected' : ''}>${x.name} · ${planTarget(app, x)}</option>`)}</select></div>
    <div class="field"><label for="ap-site">${t('common.site')}</label><select class="select" id="ap-site" data-change="pickSite"><option value="">${t('dash.allSites')}</option>${sites.map((s) =>
      html`<option value="${s.id}" ${s.id === site?.id ? 'selected' : ''}>${s.code} · ${s.name}</option>`)}</select></div></div>`;
  if (!tpl) return html`${crumbs}<div class="page-head"><div><h1>${t('pm.applyTitle')}</h1><div class="sub">${t('pm.applySub')}</div></div></div>${card({ title: t('pm.template'), icon: 'calendar-check', body: html`${pickers}<p class="muted">${t('pm.pickTemplate')}</p>` })}`;
  const list = cands.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th><label class="check"><input type="checkbox" id="ap-all" data-change="selectAll" ${free.length ? '' : 'disabled'}><span class="sr-only">${t('pm.selectAll')}</span></label></th><th>${t('common.code')}</th><th>${t('common.name')}</th><th>${t('common.site')}</th><th>${t('common.status')}</th></tr></thead>
      <tbody>${cands.map((p) => html`<tr><td><label class="check"><input type="checkbox" name="pos" value="${p.id}" data-change="countSel" ${existing.has(p.id) ? 'disabled' : pre ? 'checked' : ''}><span class="sr-only">${p.code}</span></label></td>
        <td class="mono">${p.code}</td><td>${p.name}</td><td>${H.siteOf(repo, p.id)?.code || ''}</td><td>${existing.has(p.id) ? pill(t('pm.alreadyScheduled'), 'neutral') : '—'}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('pm.noTargets')}</div>`;
  return html`${crumbs}<div class="page-head"><div><h1>${t('pm.applyTitle')}</h1><div class="sub">${t('pm.applySub')}</div></div></div>
  ${card({ title: t('pm.template'), icon: 'calendar-check', body: html`${pickers}<ol class="tpl-tasks">${(tpl.tasks || []).map((x) => html`<li>${x}</li>`)}</ol>` })}
  <form class="card" data-submit="apply" data-template="${tpl.id}" id="ap-form">
    <div class="card-head"><h2>${icon('layers', 18)}${t("pm.targets", { kind: planTarget(app, tpl) })}</h2><span class="badge badge-info" data-role="sel-count">${t('pm.selected', { n: pre ? free.length : 0 })}</span></div>
    ${list}
    <div class="form-grid" style="margin-top:var(--sp-4)">
      <div class="field"><label for="ap-anchor">${t('pm.firstDue')}<span class="req" aria-hidden="true">*</span></label><input class="input" type="date" id="ap-anchor" name="anchor" required value="${isoDate(addDays(app.clock.today(), 7))}"><small class="muted">${t('pm.firstDueHelp')}</small></div>
      <div class="field"><label for="ap-tech">${t('pm.technician')}</label><select class="select" id="ap-tech" name="assigneeId"><option value="">${t('wo.unassigned')}</option>${users.map((u) => html`<option value="${u.id}">${u.name}</option>`)}</select><small class="muted">${t(tpl.planType === 'inspection' ? 'pm.techHelpIns' : 'pm.techHelp')}</small></div>
    </div>
    <div class="btn-row"><button class="btn btn-primary" type="submit">${icon('check', 16)}${t('pm.applySubmit')}</button><a class="btn" href="#/maintenance?tab=schedules">${t('common.cancel')}</a></div>
  </form>`;
}

function updateCount(app) {
  const n = document.querySelectorAll('#ap-form input[name="pos"]:checked').length;
  const el = document.querySelector('[data-role="sel-count"]');
  if (el) el.textContent = app.t('pm.selected', { n });
}

export const actions = {
  pickTemplate(app, el) { app.navigate(qs({ template: el.value, site: document.getElementById('ap-site')?.value })); },
  pickSite(app, el) { app.navigate(qs({ template: document.getElementById('ap-template')?.value, site: el.value })); },
  selectAll(app, el) {
    document.querySelectorAll('#ap-form input[name="pos"]:not(:disabled)').forEach((c) => { c.checked = el.checked; });
    updateCount(app);
  },
  countSel: (app) => updateCount(app),
  apply(app, form) {
    const fd = new FormData(form);
    const r = app.run('pm.apply', { templateId: form.dataset.template, positionIds: fd.getAll('pos'), anchorDate: fd.get('anchor'), assigneeId: fd.get('assigneeId') || null });
    if (!r.ok) return;
    app.toast(app.t('pm.applied', { n: r.result.created }));
    app.navigate(`#/maintenance/plans/${form.dataset.template}`);
  },
};
