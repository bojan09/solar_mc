import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { ownerInfo, ACCEPT, readFile } from './documents.js';
import { DOC_KINDS, DOC_OWNERS, MAX_DOC_BYTES, RESTRICTED_DEFAULT, docCap } from '../../domain/documents.js';
import { ROLE_IDS } from '../../domain/permissions.js';
import { childrenOf } from '../../domain/hierarchy.js';
import { readImage } from '../photo.js';

// V2.14 upload with metadata. The owner comes from ?owner=type:id, or is chosen here
// (company library, a plant, a model or a maintenance plan).
export const title = (app) => app.t('docs.newTitle');

export function rolesField(app, selected) {
  const { t } = app;
  return html`<fieldset class="field role-checks"><legend>${t('docs.access')}</legend><small class="muted">${t('docs.accessHelp')}</small>
    <div class="check-list">${ROLE_IDS.map((r) => html`<label class="check"><input type="checkbox" name="roles" value="${r}" ${selected.includes(r) ? 'checked' : ''}><span>${t(`role.${r}`)}</span></label>`)}</div></fieldset>`;
}

export function render(app, _, query) {
  const { t, repo } = app;
  const kinds = DOC_KINDS.filter((k) => app.can(docCap(k)));
  if (!kinds.length) return html`<div class="empty-state" role="alert">${t('err.forbidden')}</div>`;
  const [oType, oId] = String(query.owner || '').split(':');
  const fixed = DOC_OWNERS[oType] && (oType === 'org' || repo.get(DOC_OWNERS[oType], oId));
  const org = app.org();
  const ownerBlock = fixed
    ? html`<p><strong>${t('docs.attachedTo')}:</strong> ${ownerInfo(app, oType, oType === 'org' ? org.id : oId).label}</p><input type="hidden" name="owner" value="${oType}:${oType === 'org' ? org.id : oId}">`
    : html`<div class="field"><label for="dn-owner">${t('docs.attachedTo')}<span class="req" aria-hidden="true">*</span></label><select class="select" id="dn-owner" name="owner" required>
      <option value="org:${org.id}">${t('docs.companyLibrary')}</option>
      <optgroup label="${t('docs.owners.position')}">${childrenOf(repo, null).map((s) => html`<option value="position:${s.id}">${s.code} · ${s.name}</option>`)}</optgroup>
      <optgroup label="${t('docs.owners.model')}">${repo.all('models').map((m) => html`<option value="model:${m.id}">${m.manufacturer} ${m.model}</option>`)}</optgroup>
      <optgroup label="${t('docs.owners.plan')}">${repo.all('pmTemplates').map((p) => html`<option value="plan:${p.id}">${p.name}</option>`)}</optgroup></select>
      <small class="muted">${t('docs.ownerHelp')}</small></div>`;
  const back = query.back ? decodeURIComponent(query.back) : '#/documents';
  const def = kinds.includes(query.kind) ? query.kind : kinds.includes('manual') ? 'manual' : kinds[0];
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/documents">${t('docs.library')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('docs.newTitle')}</span></nav>
  <div class="page-head"><div><h1>${t('docs.newTitle')}</h1><div class="sub">${t('docs.help')}</div></div></div>
  <form class="card stack" id="doc-new" data-submit="docCreate" data-back="${back}">
    ${ownerBlock}
    <div class="field"><label for="dn-file">${t('docs.file')}<span class="req" aria-hidden="true">*</span></label><input class="input" type="file" id="dn-file" name="file" accept="${ACCEPT}" required></div>
    <div class="form-grid">
      <div class="field"><label for="dn-kind">${t('docs.kind')}</label><select class="select" id="dn-kind" name="kind" data-change="dnKind">${kinds.map((k) => html`<option value="${k}" ${k === def ? 'selected' : ''}>${t(`docs.kinds.${k}`)}</option>`)}</select></div>
      <div class="field"><label for="dn-title">${t('docs.docTitle')}</label><input class="input" id="dn-title" name="title" placeholder="${t('docs.titleFromFile')}"></div>
      <div class="field"><label for="dn-number">${t('docs.number')}</label><input class="input" id="dn-number" name="number"></div>
      <div class="field"><label for="dn-revision">${t('docs.revision')}</label><input class="input" id="dn-revision" name="revision" placeholder="A"></div>
      <div class="field"><label for="dn-valid">${t('docs.validUntil')}</label><input class="input" type="date" id="dn-valid" name="validUntil"><small class="muted">${t('docs.validHelp')}</small></div>
      <div class="field"><label for="dn-tags">${t('docs.tags')}</label><input class="input" id="dn-tags" name="tags" placeholder="sld, ${t('docs.tagsExample')}"><small class="muted">${t('docs.tagsHelp')}</small></div>
    </div>
    <div class="field"><label for="dn-note">${t('docs.note')}</label><textarea class="input" id="dn-note" name="note" rows="2"></textarea></div>
    ${rolesField(app, RESTRICTED_DEFAULT[def] || [])}
    <div class="btn-row"><button class="btn btn-primary" type="submit">${icon('upload', 16)}${t('docs.upload')}</button><a class="btn" href="${back}">${t('common.cancel')}</a></div>
  </form>`;
}

export const actions = {
  dnKind(app, el) {
    const def = RESTRICTED_DEFAULT[el.value] || [];
    document.querySelectorAll('#doc-new input[name="roles"]').forEach((c) => { c.checked = def.includes(c.value); });
  },
  async docCreate(app, form) {
    const { t } = app;
    const fd = new FormData(form);
    const file = fd.get('file');
    if (!file || !file.size) { app.toast(t('docs.fileRequired'), 'err'); return; }
    const kind = fd.get('kind');
    if (file.size > MAX_DOC_BYTES && !(kind === 'photo' && file.type.startsWith('image/'))) { app.toast(t('err.file_too_large'), 'err'); return; }
    let dataUrl;
    try { dataUrl = kind === 'photo' && file.type.startsWith('image/') ? (await readImage(file)).dataUrl : await readFile(file); } catch { app.toast(t('err.invalid_doc'), 'err'); return; }
    const [ownerType, ownerId] = String(fd.get('owner')).split(':');
    const p = { ownerType, ownerId, kind, name: file.name, dataUrl, number: fd.get('number'), revision: fd.get('revision'), note: fd.get('note'),
      validUntil: fd.get('validUntil') || null, tags: String(fd.get('tags') || '').split(','), roles: fd.getAll('roles') };
    if (String(fd.get('title') || '').trim()) p.title = fd.get('title');
    const r = app.run('doc.upload', p);
    if (!r.ok) return;
    app.toast(t('docs.uploadedToast'));
    app.navigate(`#/documents/${r.result.id}`);
  },
};
