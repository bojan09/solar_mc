import { SEVERITIES } from '../../domain/faults.js';
import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { notFound } from './common.js';
import { INS_TARGET_KINDS , INS_KINDS } from '../../domain/inspections.js';
import { codeLabel } from '../../domain/taxonomy.js';

export const title = (app, { id }) => app.repo.get('inspectionTemplates', id)?.name || app.t('notfound.title');

export function render(app, { id }) {
  const { repo, t, i18n } = app;
  const tpl = repo.get('inspectionTemplates', id);
  if (!tpl) return notFound(app);
  const can = app.can('managePlans');
  const used = repo.where('inspections', (i) => i.templateId === tpl.id).length;
  const codes = repo.where('failureCodes', (c) => c.kind === 'problem').sort((a, b) => a.code.localeCompare(b.code));
  const rows = tpl.items.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>#</th><th>${t('ins.item')}</th><th>${t('ins.reference')}</th><th>${t('ins.onFail')}</th><th>${t('flt.severity')}</th><th>${t('flt.recommended')}</th>${can ? html`<th><span class="sr-only">${t('common.actions')}</span></th>` : ''}</tr></thead>
      <tbody>${tpl.items.map((it, i) => html`<tr><td class="mono">${i + 1}</td><td>${it.text}</td><td>${it.ref || '—'}</td><td>${it.failProblemCode ? codeLabel(repo, it.failProblemCode, i18n.lang) : '—'}</td><td>${t(`flt.sev.${it.failSeverity || 'major'}`)}</td><td class="small">${it.recommendation || '—'}</td>
        ${can ? html`<td><button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="removeItem" data-id="${tpl.id}" data-item="${it.id}" aria-label="${t('ins.removeItem')}: ${it.text}" title="${t('ins.removeItem')}">${icon('trash', 16)}</button></td>` : ''}</tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('ins.noItems')}</div>`;
  const add = can ? html`<form class="form-grid" data-submit="addItem" data-id="${tpl.id}" style="margin-top:var(--sp-4)">
      <div class="field"><label for="it-text">${t('ins.item')}<span class="req" aria-hidden="true">*</span></label><input class="input" id="it-text" name="text" required></div>
      <div class="field"><label for="it-ref">${t('ins.reference')}</label><input class="input" id="it-ref" name="ref" placeholder="IEC 62446-2"></div>
      <div class="field"><label for="it-code">${t('ins.onFail')}</label><select class="select" id="it-code" name="failProblemCode"><option value="">—</option>${codes.map((c) => html`<option value="${c.id}">${c.code} · ${c.label[i18n.lang] || c.label.en}</option>`)}</select></div>
      <div class="field"><label for="it-sev">${t('flt.severity')}</label><select class="select" id="it-sev" name="failSeverity">${SEVERITIES.map((s) => html`<option value="${s}" ${s === 'major' ? 'selected' : ''}>${t(`flt.sev.${s}`)}</option>`)}</select></div>
      <div class="field"><label for="it-rec">${t('flt.recommended')}</label><input class="input" id="it-rec" name="recommendation"></div>
      <div class="field" style="align-self:end"><button class="btn btn-primary" type="submit">${icon('plus', 16)}${t('ins.addItem')}</button></div></form>` : '';
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/inspections?tab=templates">${t('ins.tabs.templates')}</a>${icon('chevron-right', 12)}<span aria-current="page">${tpl.name}</span></nav>
  <div class="page-head"><div><h1>${tpl.name}</h1><div class="sub">${pill(t(`ins.kinds.${tpl.kind || 'preventive'}`), 'neutral')}${pill(t(`kind.${tpl.targetKind}`), 'info')}${pill(t(tpl.active ? 'pm.active' : 'pm.inactive'), tpl.active ? 'ok' : 'neutral')}<span class="muted">${t('ins.usedBy', { n: used })}</span></div></div>
    <div class="page-actions">${can ? html`<button class="btn" type="button" data-action="editTemplate" data-id="${tpl.id}">${icon('pencil', 16)}${t('common.edit')}</button>` : ''}</div></div>
  ${card({ title: t('ins.checklist'), icon: 'list-checks', actions: pill(String(tpl.items.length), 'neutral'), body: html`${rows}${add}<p class="muted small" style="margin-top:var(--sp-3)">${t('ins.snapshotHelp')}</p>` })}`;
}

export const actions = {
  async editTemplate(app, el) {
    const { t, repo } = app;
    const tpl = repo.get('inspectionTemplates', el.dataset.id);
    const yesNo = [{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }];
    const v = await app.form({ title: t('common.edit'), fields: [
      { name: 'name', label: t('common.name'), required: true, value: tpl.name },
      { name: 'targetKind', label: t('ins.targetKind'), type: 'select', value: tpl.targetKind, options: INS_TARGET_KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) })) },
      { name: 'kind', label: t('ins.kindLabel'), type: 'select', value: tpl.kind || 'preventive', options: INS_KINDS.map((k) => ({ value: k, label: t(`ins.kinds.${k}`) })) },
      { name: 'active', label: t('pm.activeLabel'), type: 'select', value: tpl.active ? 'yes' : 'no', options: yesNo },
    ] });
    if (v && app.run('insTemplate.update', { templateId: tpl.id, changes: { name: v.name, targetKind: v.targetKind, kind: v.kind, active: v.active === 'yes' } }).ok) app.toast(t('pm.saved'));
  },
  addItem(app, form) {
    const fd = new FormData(form);
    if (app.run('insTemplate.addItem', { templateId: form.dataset.id, text: fd.get('text'), ref: fd.get('ref'), failProblemCode: fd.get('failProblemCode') || null, failSeverity: fd.get('failSeverity'), recommendation: fd.get('recommendation') }).ok) app.toast(app.t('pm.saved'));
  },
  removeItem(app, el) { if (app.run('insTemplate.removeItem', { templateId: el.dataset.id, itemId: el.dataset.item }).ok) app.toast(app.t('pm.saved')); },
};
