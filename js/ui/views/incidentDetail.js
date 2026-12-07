import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { downtimesOf, minutesBetween, needsRootCause } from '../../domain/incidents.js';
import { documentsPanel } from './documents.js';
import { userName, hrefFor } from './common.js';
import { hours } from './incidents.js';
import { incidentLoss } from '../../domain/energyLoss.js';
import { lossRow } from '../lossUi.js';

export const title = (app, { id }) => app.repo.get('incidents', id)?.number || app.t('inc.title');
const SEV = { minor: 'neutral', major: 'warn', critical: 'danger' };
const localIso = (v) => (v ? new Date(v).toISOString() : '');

export function render(app, { id }) {
  const { t, repo, i18n } = app;
  const i = repo.get('incidents', id);
  if (!i) return html`<div class="empty-state" role="alert">${t('notfound.title')}</div>`;
  const edit = app.can('editRecords') && i.status !== 'closed';
  const pos = repo.get('positions', i.positionId), site = repo.get('positions', i.siteId), eq = i.equipmentId && repo.get('equipment', i.equipmentId);
  const dts = downtimesOf(repo, i.id);
  const now = app.clock.nowIso();
  const total = dts.reduce((n, d) => n + minutesBetween(d.startAt, d.endAt || now), 0);
  const dl = html`<dl class="dl"><dt>${t('inc.class')}</dt><dd>${t(`inc.classes.${i.classification}`)}</dd><dt>${t('inc.severity')}</dt><dd>${pill(t(`inc.sev.${i.severity}`), SEV[i.severity])}</dd><dt>${t('common.position')}</dt><dd>${pos ? html`<a class="mono" href="${hrefFor(pos)}">${pos.code}</a>` : '—'} ${site && site.id !== pos?.id ? html`· <a href="${hrefFor(site)}">${site.code}</a>` : ''}</dd>
    <dt>${t('profile.unit')}</dt><dd>${eq ? html`<a class="mono" href="#/units/${eq.id}">${eq.assetCode || eq.serial}</a>` : '—'}</dd><dt>${t('inc.started')}</dt><dd>${i18n.dateTime(i.startedAt)}</dd><dt>${t('inc.resolved')}</dt><dd>${i.resolvedAt ? i18n.dateTime(i.resolvedAt) : '—'}</dd><dt>${t('inc.duration')}</dt><dd>${hours(total, i18n)}</dd>${lossRow(app, incidentLoss(repo, app.settings(), i.id, now))}</dl>`;
  const wos = i.workOrderIds.map((w) => repo.get('workOrders', w)).filter(Boolean);
  const linkable = repo.where('workOrders', (w) => w.positionId === i.positionId && !i.workOrderIds.includes(w.id));
  const fields = edit ? html`<form class="stack" data-submit="incSave" data-id="${i.id}"><div class="field"><label for="d-rc">${t('inc.rootCause')}${needsRootCause(i) ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label><textarea class="input" id="d-rc" name="rootCause" rows="3">${i.rootCause}</textarea></div>
    <div class="field"><label for="d-ca">${t('inc.actions')}${needsRootCause(i) ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label><textarea class="input" id="d-ca" name="correctiveActions" rows="3">${i.correctiveActions}</textarea></div>
    <div class="btn-row"><button class="btn" type="submit">${t('common.save')}</button>${i.status === 'resolved' ? html`<button class="btn btn-primary" type="button" data-action="incClose" data-id="${i.id}">${t('inc.close')}</button>` : html`<button class="btn btn-primary" type="button" data-action="incResolve" data-id="${i.id}">${icon('check', 16)}${t('inc.resolve')}</button>`}</div></form>`
    : html`<dl class="dl"><dt>${t('inc.rootCause')}</dt><dd>${i.rootCause || '—'}</dd><dt>${t('inc.actions')}</dt><dd>${i.correctiveActions || '—'}</dd></dl>`;
  const dtRows = dts.map((d) => html`<tr data-downtime="${d.id}"><td>${d.scope === 'plant' ? t('inc.scope.plant') : t('inc.scope.equipment')}</td><td class="nowrap">${i18n.dateTime(d.startAt)}</td><td class="nowrap">${d.endAt ? i18n.dateTime(d.endAt) : pill(t('inc.ongoing'), 'warn')}</td><td class="num">${hours(minutesBetween(d.startAt, d.endAt || now), i18n)}</td><td>${d.cause}</td><td>${edit && !d.endAt ? html`<button class="btn btn-sm" type="button" data-action="dtEnd" data-id="${d.id}">${t('inc.endNow')}</button>` : ''}</td></tr>`);
  const dtForm = edit ? html`<form class="form-grid" data-submit="dtRecord" data-inc="${i.id}" data-pos="${i.positionId}"><div class="field"><label for="dt-scope">${t('inc.scopeCol')}</label><select class="select" id="dt-scope" name="scope"><option value="equipment" ${eq ? '' : 'disabled'}>${t('inc.scope.equipment')}</option><option value="plant">${t('inc.scope.plant')}</option></select></div>
    <div class="field"><label for="dt-s">${t('inc.started')}</label><input class="input" id="dt-s" name="startAt" type="datetime-local" required></div><div class="field"><label for="dt-e">${t('inc.endOptional')}</label><input class="input" id="dt-e" name="endAt" type="datetime-local"></div>
    <div class="field"><label for="dt-c">${t('inc.cause')}</label><input class="input" id="dt-c" name="cause" required></div><div class="field"><button class="btn" type="submit">${t('inc.addDowntime')}</button></div></form>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/incidents">${t('inc.title')}</a>${icon('chevron-right', 12)}<span aria-current="page">${i.number}</span></nav>
    <div class="page-head"><div><h1>${i.title}</h1><div class="sub"><span class="mono">${i.number}</span> · ${pill(t(`inc.status.${i.status}`), i.status === 'open' ? 'warn' : 'info')}</div></div></div>
    ${i.description ? html`<p>${i.description}</p>` : ''}
    <div class="grid-2">${card({ title: t('inc.details'), icon: 'info', body: dl })}${card({ title: t('inc.analysis'), icon: 'search', body: fields })}</div>
    ${card({ title: t('inc.downtime'), icon: 'clock', flush: true, body: html`${dts.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('inc.scopeCol')}</th><th>${t('inc.started')}</th><th>${t('inc.resolved')}</th><th class="num">${t('inc.duration')}</th><th>${t('inc.cause')}</th><th></th></tr></thead><tbody>${dtRows}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('inc.noDowntime')}</p>`}<div style="padding:0 16px 16px">${dtForm}</div>` })}
    ${card({ title: t('inc.relatedWo'), icon: 'wrench', body: html`${wos.length ? html`<ul class="plain-list">${wos.map((w) => html`<li><a class="mono" href="#/work-orders/${w.id}">${w.number}</a> ${w.title}</li>`)}</ul>` : html`<p class="muted">${t('inc.noWo')}</p>`}${edit && linkable.length ? html`<form class="toolbar" data-submit="incLink" data-id="${i.id}"><select class="select" name="woId">${linkable.map((w) => html`<option value="${w.id}">${w.number} · ${w.title}</option>`)}</select><button class="btn btn-sm" type="submit">${t('inc.linkWo')}</button></form>` : ''}` })}
    ${card({ title: t('inc.history'), icon: 'history', body: html`<ol class="plain-list">${i.history.map((h) => html`<li>${i18n.dateTime(h.at)} · ${userName(app, h.by)} · ${t(`inc.hist.${h.action}`)}${h.note ? ` — ${h.note}` : ''}</li>`)}</ol>` })}
    ${documentsPanel(app, 'incident', i.id)}`;
}

export const actions = {
  incSave(app, form) { const fd = new FormData(form); if (app.run('incident.update', { incidentId: form.dataset.id, changes: { rootCause: fd.get('rootCause'), correctiveActions: fd.get('correctiveActions') } }).ok) app.toast(app.t('profile.saved')); },
  async incResolve(app, el) {
    const form = el.closest('form'); const fd = new FormData(form);
    const v = await app.form({ title: app.t('inc.resolve'), submitLabel: app.t('inc.resolve'), fields: [{ name: 'at', label: app.t('inc.resolved'), type: 'datetime-local', value: new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16), required: true }] });
    if (v) app.run('incident.resolve', { incidentId: el.dataset.id, resolvedAt: localIso(v.at), rootCause: fd.get('rootCause'), correctiveActions: fd.get('correctiveActions') });
  },
  incClose(app, el) { app.run('incident.close', { incidentId: el.dataset.id }); },
  incLink(app, form) { app.run('incident.linkWo', { incidentId: form.dataset.id, woId: new FormData(form).get('woId') }); },
  dtRecord(app, form) {
    const fd = new FormData(form);
    const r = app.run('downtime.record', { scope: fd.get('scope'), positionId: fd.get('scope') === 'plant' ? app.repo.get('incidents', form.dataset.inc).siteId : form.dataset.pos, startAt: localIso(fd.get('startAt')), endAt: fd.get('endAt') ? localIso(fd.get('endAt')) : undefined, cause: fd.get('cause'), incidentId: form.dataset.inc });
    if (r.ok) app.toast(app.t('profile.saved'));
  },
  dtEnd(app, el) { app.run('downtime.end', { downtimeId: el.dataset.id, endAt: new Date().toISOString() }); },
};
