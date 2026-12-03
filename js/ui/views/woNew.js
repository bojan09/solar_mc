import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { suggestPriority } from '../../domain/workorders.js';
import { PRIORITIES } from '../../domain/priority.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { readImage } from '../photo.js';

const EMPTY = () => ({ siteId: '', blockId: '', positionId: '', title: '', description: '', problemCode: '', priority: '', priorityOverrideReason: '', assigneeId: '', markNotWorking: '', photos: [] });
let draft = null;
let lastKey = null;

export const title = (app) => app.t('wo.report');

function init(app, query) {
  draft = EMPTY();
  const p = query.position && app.repo.get('positions', query.position);
  if (!p) return;
  const path = H.positionPath(app.repo, p.id);
  draft.siteId = path[0]?.id || '';
  draft.blockId = path.find((x) => x.kind === 'block')?.id || '';
  if (!['site', 'block'].includes(p.kind)) draft.positionId = p.id;
  if (H.currentEquipment(app.repo, p.id)?.status === 'not_working') draft.markNotWorking = 'yes';
}

function capture(form) {
  if (!form) return;
  const fd = new FormData(form);
  for (const k of ['title', 'description', 'problemCode', 'priority', 'priorityOverrideReason', 'assigneeId']) if (fd.has(k)) draft[k] = String(fd.get(k));
  draft.markNotWorking = fd.get('markNotWorking') ? 'yes' : '';
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const key = JSON.stringify(query);
  if (!draft || key !== lastKey) { init(app, query); lastKey = key; }
  const lang = i18n.lang;
  const sites = H.childrenOf(repo, null);
  const blocks = draft.siteId ? H.childrenOf(repo, draft.siteId) : [];
  const invs = draft.blockId ? H.childrenOf(repo, draft.blockId) : [];
  const targetId = draft.positionId || draft.blockId;
  const target = targetId ? repo.get('positions', targetId) : null;
  const deep = target && !['site', 'block', 'inverter'].includes(target.kind);
  const eq = target ? H.currentEquipment(repo, target.id) : null;
  const sug = target ? suggestPriority(repo, app.settings(), target.id, app.clock.nowIso()) : null;
  const problems = repo.where('failureCodes', (c) => c.kind === 'problem').sort((a, b) => a.code.localeCompare(b.code));
  const opt = (v, label, sel) => html`<option value="${v}" ${String(sel) === String(v) ? 'selected' : ''}>${label}</option>`;
  const picker = deep
    ? html`<p>${pill(t(`kind.${target.kind}`), 'info')} <span class="mono">${target.code}</span> <button type="button" class="btn btn-sm btn-ghost" data-action="clearDeep">${icon('pencil', 14)}${t('common.edit')}</button></p>`
    : html`<div class="grid-3c">
        <div class="field"><label for="nw-site">${t('wo.pickSite')}</label><select class="select" id="nw-site" name="siteId" data-change="pick">${opt('', t('common.choose'), draft.siteId)}${sites.map((s) => opt(s.id, `${s.code} · ${s.name}`, draft.siteId))}</select></div>
        <div class="field"><label for="nw-block">${t('wo.pickBlock')}</label><select class="select" id="nw-block" name="blockId" data-change="pick" ${draft.siteId ? '' : 'disabled'}>${opt('', t('common.choose'), draft.blockId)}${blocks.map((b) => opt(b.id, `${b.code} · ${b.name}`, draft.blockId))}</select></div>
        <div class="field"><label for="nw-inv">${t('wo.pickInverter')}</label><select class="select" id="nw-inv" name="positionId" data-change="pick" ${draft.blockId ? '' : 'disabled'}>${opt('', t('wo.wholeBlock'), draft.positionId)}${invs.map((p) => {
          const e = H.currentEquipment(repo, p.id);
          return opt(p.id, `${p.code}${e ? ` · ${statusInfo(app, e.status).label}` : ''}`, draft.positionId);
        })}</select></div></div>`;
  return html`<div class="page-head"><div><h1>${t('wo.report')}</h1><div class="sub">${t('wo.new')}</div></div></div>
  <form class="card stack form-page" id="wo-form" data-submit="create" novalidate>
    <fieldset><legend>${t('wo.position')}</legend>${picker}
      ${eq ? html`<p class="muted">${t('profile.unit')}: <span class="mono">${eq.serial}</span> ${statusBadge(app, eq.status)}</p>` : ''}</fieldset>
    <div class="field"><label for="nw-title">${t('wo.title')}<span class="req" aria-hidden="true">*</span></label><input class="input" id="nw-title" name="title" required value="${draft.title}"></div>
    <div class="field"><label for="nw-desc">${t('wo.description')}</label><textarea class="input" id="nw-desc" name="description" rows="3">${draft.description}</textarea></div>
    <div class="field"><label for="nw-problem">${t('wo.problem')}</label><select class="select" id="nw-problem" name="problemCode">${opt('', t('common.choose'), draft.problemCode)}${problems.map((c) => opt(c.id, `${c.code} · ${c.label[lang] || c.label.en}`, draft.problemCode))}</select></div>
    <div class="grid-2" style="margin:0">
      <div class="field"><label for="nw-priority">${t('wo.priority')}</label><select class="select" id="nw-priority" name="priority">${opt('', t('wo.autoPriority', { priority: sug ? t(`priority.${sug.priority}`) : '—' }), draft.priority)}${PRIORITIES.map((p) => opt(p, t(`priority.${p}`), draft.priority))}</select>
        ${sug ? html`<small class="muted">${t('wo.lossHint', { kwh: i18n.num(sug.kwh), value: i18n.money(sug.value) })}</small>` : ''}</div>
      <div class="field"><label for="nw-reason">${t('wo.overrideReason')}</label><input class="input" id="nw-reason" name="priorityOverrideReason" value="${draft.priorityOverrideReason}"><small class="muted">${t('wo.overrideHelp')}</small></div>
    </div>
    ${eq ? html`<label class="check"><input type="checkbox" name="markNotWorking" ${draft.markNotWorking ? 'checked' : ''}>${t('wo.markNotWorking')}</label>` : ''}
    ${app.can('assignWO') ? html`<div class="field"><label for="nw-assignee">${t('wo.assignee')}</label><select class="select" id="nw-assignee" name="assigneeId">${opt('', t('wo.unassigned'), draft.assigneeId)}${repo.where('users', (u) => u.active).map((u) => opt(u.id, u.name, draft.assigneeId))}</select></div>` : ''}
    ${app.can('woAttachments') ? html`<div class="field"><span>${t('wo.photos')}</span>
      ${draft.photos.length ? html`<div class="thumbs">${draft.photos.map((p, i) => html`<div class="thumb"><img src="${p.dataUrl}" alt="${p.name}"><button type="button" class="btn btn-sm btn-icon" data-action="removePhoto" data-i="${i}" aria-label="${t('common.remove')}">${icon('x', 14)}</button></div>`)}</div>` : ''}
      <label class="btn btn-sm file-btn" style="justify-self:start">${icon('camera', 14)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" multiple data-change="photo" hidden></label></div>` : ''}
    <div class="btn-row"><button class="btn btn-primary" type="submit" ${targetId ? '' : 'disabled'}>${icon('check', 16)}${t('wo.create')}</button><a class="btn" href="#/work-orders">${t('common.cancel')}</a></div>
  </form>`;
}

export const actions = {
  pick(app, el) {
    capture(el.form);
    draft[el.name] = el.value;
    if (el.name === 'siteId') { draft.blockId = ''; draft.positionId = ''; }
    if (el.name === 'blockId') draft.positionId = '';
    app.renderMain();
  },
  clearDeep(app) { capture(document.getElementById('wo-form')); draft.positionId = ''; app.renderMain(); },
  async photo(app, el) {
    capture(el.form);
    for (const f of el.files) {
      try { draft.photos.push(await readImage(f)); } catch { app.toast(app.t('err.invalid_file'), 'err'); }
    }
    app.renderMain();
  },
  removePhoto(app, el) { capture(document.getElementById('wo-form')); draft.photos.splice(Number(el.dataset.i), 1); app.renderMain(); },
  create(app, form) {
    capture(form);
    const r = app.run('wo.create', {
      positionId: draft.positionId || draft.blockId, title: draft.title, description: draft.description,
      problemCode: draft.problemCode || undefined, priority: draft.priority || undefined, priorityOverrideReason: draft.priorityOverrideReason,
      assigneeId: draft.assigneeId || undefined, markNotWorking: draft.markNotWorking === 'yes', photos: draft.photos,
    });
    if (!r.ok) return;
    draft = null;
    lastKey = null;
    app.toast(app.t('wo.created', { number: r.result.number }));
    app.navigate(`#/work-orders/${r.result.id}`);
  },
};
