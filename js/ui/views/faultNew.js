import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { SEVERITIES, FAULT_POSITION_KINDS } from '../../domain/faults.js';
import { FAULT_CATEGORIES } from '../../domain/workorders.js';
import { statusBadge, statusInfo, pill } from '../components/badge.js';
import { readImage } from '../photo.js';

// Fault report form (V2.10): any level from plant to single panel.
const EMPTY = () => ({ siteId: '', blockId: '', positionId: '', title: '', description: '', severity: 'major', category: '', problemCode: '', recommendedAction: '', markNotWorking: '', createWo: '', assigneeId: '', photos: [] });
let draft = null;
let lastKey = null;

export const title = (app) => app.t('flt.report');

function setPosition(app, p) {
  const path = H.positionPath(app.repo, p.id);
  draft.siteId = path[0]?.id || '';
  draft.blockId = path.find((x) => x.kind === 'block')?.id || '';
  draft.positionId = p.kind === 'site' ? '' : p.kind === 'block' ? '' : p.id;
  if (p.kind === 'site') draft.blockId = '';
}
function capture(form) {
  if (!form) return;
  const fd = new FormData(form);
  for (const k of ['title', 'description', 'severity', 'category', 'problemCode', 'recommendedAction', 'assigneeId']) if (fd.has(k)) draft[k] = String(fd.get(k));
  draft.markNotWorking = fd.get('markNotWorking') ? 'yes' : '';
  draft.createWo = fd.get('createWo') ? 'yes' : '';
}

export function render(app, _, query) {
  const { repo, t, i18n } = app;
  const key = JSON.stringify(query);
  if (!draft || key !== lastKey) { draft = EMPTY(); const p = query.position && repo.get('positions', query.position); if (p) setPosition(app, p); lastKey = key; }
  const sites = H.childrenOf(repo, null);
  const blocks = draft.siteId ? H.childrenOf(repo, draft.siteId).filter((b) => b.kind === 'block') : [];
  const invs = draft.blockId ? H.childrenOf(repo, draft.blockId) : [];
  const targetId = draft.positionId || draft.blockId || draft.siteId;
  const target = targetId ? repo.get('positions', targetId) : null;
  const deep = target && !['site', 'block', 'inverter', 'device'].includes(target.kind);
  const eq = target ? H.currentEquipment(repo, target.id) : null;
  const problems = repo.where('failureCodes', (c) => c.kind === 'problem').sort((a, b) => a.code.localeCompare(b.code));
  const opt = (v, label, sel) => html`<option value="${v}" ${String(sel) === String(v) ? 'selected' : ''}>${label}</option>`;
  const picker = deep
    ? html`<p>${pill(t(`kind.${target.kind}`), 'info')} <span class="mono">${target.code}</span> <button type="button" class="btn btn-sm btn-ghost" data-action="fClearDeep">${icon('pencil', 14)}${t('common.edit')}</button></p>`
    : html`<div class="grid-3c">
        <div class="field"><label for="fr-site">${t('wo.pickSite')}</label><select class="select" id="fr-site" name="siteId" data-change="fPick">${opt('', t('common.choose'), draft.siteId)}${sites.map((s) => opt(s.id, `${s.code} · ${s.name}`, draft.siteId))}</select></div>
        <div class="field"><label for="fr-block">${t('wo.pickBlock')}</label><select class="select" id="fr-block" name="blockId" data-change="fPick" ${draft.siteId ? '' : 'disabled'}>${opt('', t('flt.wholePlant'), draft.blockId)}${blocks.map((b) => opt(b.id, `${b.code} · ${b.name}`, draft.blockId))}</select></div>
        <div class="field"><label for="fr-inv">${t('flt.pickEquipment')}</label><select class="select" id="fr-inv" name="positionId" data-change="fPick" ${draft.blockId ? '' : 'disabled'}>${opt('', t('wo.wholeBlock'), draft.positionId)}${invs.map((p) => {
          const e = H.currentEquipment(repo, p.id);
          return opt(p.id, `${p.code}${e ? ` · ${statusInfo(app, e.status).label}` : ''}`, draft.positionId);
        })}</select></div></div>
      <div class="field"><label for="fr-code">${t('flt.byCode')}</label><input class="input mono" id="fr-code" data-change="fCode" placeholder="SK01-A-INV01-S03-07" autocomplete="off"><small class="muted">${t('flt.byCodeHelp')}</small></div>`;
  const sevOpts = SEVERITIES.map((s) => html`<label class="check"><input type="radio" name="severity" value="${s}" ${draft.severity === s ? 'checked' : ''}><span>${t(`flt.sev.${s}`)}</span></label>`);
  return html`<div class="page-head"><div><h1>${t('flt.report')}</h1><div class="sub">${t('flt.reportSub')}</div></div></div>
  <form class="card stack form-page" id="fault-form" data-submit="fCreate" novalidate>
    <fieldset><legend>${t('flt.where')}</legend>${picker}
      ${eq ? html`<p class="muted">${t('profile.unit')}: <span class="mono">${eq.assetCode || eq.serial}</span> ${statusBadge(app, eq.status)}</p>` : ''}</fieldset>
    <div class="field"><label for="fr-title">${t('flt.titleLabel')}<span class="req" aria-hidden="true">*</span></label><input class="input" id="fr-title" name="title" required value="${draft.title}"></div>
    <div class="field"><label for="fr-desc">${t('wo.description')}</label><textarea class="input" id="fr-desc" name="description" rows="3">${draft.description}</textarea></div>
    <fieldset><legend>${t('flt.severity')}</legend><div class="chips-inline">${sevOpts}</div><small class="muted">${t('flt.severityHelp')}</small></fieldset>
    <div class="grid-2" style="margin:0">
      <div class="field"><label for="fr-problem">${t('wo.problem')}</label><select class="select" id="fr-problem" name="problemCode">${opt('', t('common.choose'), draft.problemCode)}${problems.map((c) => opt(c.id, `${c.code} · ${c.label[i18n.lang] || c.label.en}`, draft.problemCode))}</select></div>
      <div class="field"><label for="fr-cat">${t('wo.faultCategory')}</label><select class="select" id="fr-cat" name="category">${opt('', t('flt.catFromCode'), draft.category)}${FAULT_CATEGORIES.map((c) => opt(c, t(`wo.categories.${c}`), draft.category))}</select></div>
    </div>
    <div class="field"><label for="fr-rec">${t('flt.recommended')}</label><input class="input" id="fr-rec" name="recommendedAction" value="${draft.recommendedAction}"></div>
    ${eq ? html`<label class="check"><input type="checkbox" name="markNotWorking" ${draft.markNotWorking ? 'checked' : ''}>${t('wo.markNotWorking')}</label>` : ''}
    ${app.can('assignWO') ? html`<label class="check"><input type="checkbox" name="createWo" id="fr-createwo" ${draft.createWo ? 'checked' : ''}>${t('flt.createWoNow')}</label>
      <div class="field"><label for="fr-assignee">${t('wo.assignee')}</label><select class="select" id="fr-assignee" name="assigneeId">${opt('', t('wo.unassigned'), draft.assigneeId)}${repo.where('users', (u) => u.active).map((u) => opt(u.id, u.name, draft.assigneeId))}</select></div>` : ''}
    ${app.can('woAttachments') || app.can('uploadPhotos') ? html`<div class="field"><span>${t('wo.photos')}</span>
      ${draft.photos.length ? html`<div class="thumbs">${draft.photos.map((p, i) => html`<div class="thumb"><img src="${p.dataUrl}" alt="${p.name}"><button type="button" class="btn btn-sm btn-icon" data-action="fRemovePhoto" data-i="${i}" aria-label="${t('common.remove')}">${icon('x', 14)}</button></div>`)}</div>` : ''}
      <label class="btn btn-sm file-btn" style="justify-self:start">${icon('camera', 14)}${t('wo.addPhoto')}<input type="file" accept="image/*" capture="environment" multiple data-change="fPhoto" hidden></label></div>` : ''}
    <div class="btn-row"><button class="btn btn-primary" type="submit" ${targetId ? '' : 'disabled'}>${icon('check', 16)}${t('flt.submit')}</button><a class="btn" href="#/faults">${t('common.cancel')}</a></div>
  </form>`;
}

export const actions = {
  fPick(app, el) {
    capture(el.form);
    draft[el.name] = el.value;
    if (el.name === 'siteId') { draft.blockId = ''; draft.positionId = ''; }
    if (el.name === 'blockId') draft.positionId = '';
    app.renderMain();
  },
  fCode(app, el) {
    capture(el.form);
    const code = el.value.trim().toUpperCase();
    const p = app.repo.all('positions').find((x) => x.code.toUpperCase() === code);
    if (!p || !FAULT_POSITION_KINDS.includes(p.kind)) { app.toast(app.t('flt.codeNotFound'), 'err'); return; }
    setPosition(app, p);
    app.renderMain();
  },
  fClearDeep(app) { capture(document.getElementById('fault-form')); draft.positionId = ''; app.renderMain(); },
  async fPhoto(app, el) {
    capture(el.form);
    for (const f of el.files) { try { draft.photos.push(await readImage(f)); } catch { app.toast(app.t('err.invalid_file'), 'err'); } }
    app.renderMain();
  },
  fRemovePhoto(app, el) { capture(document.getElementById('fault-form')); draft.photos.splice(Number(el.dataset.i), 1); app.renderMain(); },
  fCreate(app, form) {
    capture(form);
    const r = app.run('fault.report', {
      positionId: draft.positionId || draft.blockId || draft.siteId, title: draft.title, description: draft.description, severity: draft.severity,
      category: draft.category || undefined, problemCode: draft.problemCode || undefined, recommendedAction: draft.recommendedAction,
      markNotWorking: draft.markNotWorking === 'yes', createWo: draft.createWo === 'yes', assigneeId: draft.createWo === 'yes' ? draft.assigneeId || undefined : undefined, photos: draft.photos,
    });
    if (!r.ok) return;
    draft = null; lastKey = null;
    app.toast(app.t('flt.reported', { number: r.result.number }));
    app.navigate(r.result.woId ? `#/work-orders/${r.result.woId}` : `#/faults/${r.result.id}`);
  },
};
