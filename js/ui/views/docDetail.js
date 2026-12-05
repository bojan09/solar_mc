import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { notFound, userName } from './common.js';
import { ownerInfo, expiryBadge, lockBadge, fileSize, ACCEPT, readFile, docActions } from './documents.js';
import { rolesField } from './docNew.js';
import { DOC_KINDS, MAX_DOC_BYTES, canSee, seriesOf, docCap, isDxfName } from '../../domain/documents.js';
import { readImage } from '../photo.js';
import { diagramSection, diagramActions } from './diagramPanel.js';

// V2.14 document page: current version, preview, metadata (editable), version history.
export const title = (app, { id }) => { const d = app.repo.get('documents', id); return d && canSee(d, app.user) ? d.title || d.name : app.t('docs.title'); };

export function render(app, { id }, query = {}) {
  const { t, repo, i18n } = app;
  const any = repo.get('documents', id);
  if (!any || !canSee(any, app.user)) return notFound(app);
  const series = seriesOf(repo, any);
  const d = series.find((x) => x.current !== false) || series[0];
  const o = ownerInfo(app, d.ownerType, d.ownerId);
  const canEdit = app.can('uploadDocs') && app.can(docCap(d.kind));
  const isImg = /^image\/(png|jpeg|webp)$/.test(d.mime);
  // V5: opened from a site's Diagrams tab → the breadcrumb leads back to that site.
  const fromSite = query?.from && repo.get('positions', query.from);
  const head = html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}">${fromSite ? html`<a href="#/sites/${fromSite.id}">${fromSite.name}</a>${icon('chevron-right', 12)}<a href="#/sites/${fromSite.id}?tab=diagrams">${t('conn.diagrams')}</a>` : html`<a href="#/documents">${t('docs.library')}</a>`}${icon('chevron-right', 12)}<span aria-current="page">${d.title}</span></nav>
  <div class="page-head"><div><h1>${d.title}</h1><div class="sub doc-sub">${pill(t(`docs.kinds.${d.kind}`), 'info')}${d.number ? html`<span class="mono">${d.number}</span>` : ''}${d.revision ? html`<span>${t('docs.rev', { rev: d.revision })}</span>` : ''}<span>v${d.version || 1}</span>${expiryBadge(app, d)}${lockBadge(app, d)}</div></div>
    <div class="page-actions">
      <button class="btn" type="button" data-action="docOpen" data-id="${d.id}">${icon(isDxfName(d.name) ? 'download' : 'eye', 16)}${t(isDxfName(d.name) ? 'docs.download' : 'docs.open')}</button>
      <button class="btn" type="button" data-action="docDownload" data-id="${d.id}">${icon('download', 16)}${t('docs.download')}</button>
      ${app.can(docCap(d.kind)) ? html`<label class="btn btn-primary file-btn" style="margin:0">${icon('upload', 16)}${t('docs.newVersion')}<input type="file" accept="${ACCEPT}" data-change="docVersionFile" data-id="${d.id}" hidden></label>` : ''}
    </div></div>`;
  const diagram = diagramSection(app, d, query);
  const preview = diagram ? '' : isImg ? card({ title: t('docs.preview'), icon: 'image', body: html`<img class="doc-preview" src="${d.dataUrl}" alt="${d.title}">` }) : '';
  const tags = (d.tags || []).join(', ');
  const info = canEdit
    ? html`<form class="stack" data-submit="docSave" data-id="${d.id}">
      <div class="form-grid">
        <div class="field"><label for="dd-title">${t('docs.docTitle')}</label><input class="input" id="dd-title" name="title" value="${d.title}" required></div>
        <div class="field"><label for="dd-kind">${t('docs.kind')}</label><select class="select" id="dd-kind" name="kind">${DOC_KINDS.filter((k) => app.can(docCap(k))).map((k) => html`<option value="${k}" ${k === d.kind ? 'selected' : ''}>${t(`docs.kinds.${k}`)}</option>`)}</select></div>
        <div class="field"><label for="dd-number">${t('docs.number')}</label><input class="input" id="dd-number" name="number" value="${d.number || ''}"></div>
        <div class="field"><label for="dd-revision">${t('docs.revision')}</label><input class="input" id="dd-revision" name="revision" value="${d.revision || ''}"></div>
        <div class="field"><label for="dd-valid">${t('docs.validUntil')}</label><input class="input" type="date" id="dd-valid" name="validUntil" value="${d.validUntil || ''}"></div>
        <div class="field"><label for="dd-tags">${t('docs.tags')}</label><input class="input" id="dd-tags" name="tags" value="${tags}"></div>
      </div>
      <div class="field"><label for="dd-note">${t('docs.note')}</label><textarea class="input" id="dd-note" name="note" rows="2">${d.note || ''}</textarea></div>
      ${rolesField(app, d.roles || [])}
      <div><button class="btn btn-primary" type="submit">${icon('check', 16)}${t('common.save')}</button></div></form>`
    : html`<dl class="dl"><dt>${t('docs.number')}</dt><dd>${d.number || '—'}</dd><dt>${t('docs.revision')}</dt><dd>${d.revision || '—'}</dd>
      <dt>${t('docs.validUntil')}</dt><dd>${d.validUntil ? i18n.date(d.validUntil) : '—'}</dd><dt>${t('docs.tags')}</dt><dd>${tags || '—'}</dd><dt>${t('docs.note')}</dt><dd>${d.note || '—'}</dd>
      <dt>${t('docs.access')}</dt><dd>${(d.roles || []).length ? d.roles.map((r) => t(`role.${r}`)).join(', ') : t('docs.everyone')}</dd></dl>`;
  const links = d.links || [];
  const owner = card({ title: t('docs.attachedTo'), icon: 'link', body: html`<p>${o.href ? html`<a href="${o.href}">${o.label}</a>` : o.label}</p><p class="muted small">${t(`docs.owners.${d.ownerType}`)}</p>
    <h3 class="sub-h">${t('docs.linkedTo')}</h3>
    ${links.length ? html`<ul class="plain-list">${links.map((l) => { const li = ownerInfo(app, l.type, l.id); return html`<li>${li.href ? html`<a href="${li.href}">${li.label}</a>` : li.label}
      ${canEdit ? html` <button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="docUnlink" data-id="${d.id}" data-type="${l.type}" data-target="${l.id}" aria-label="${t('docs.unlink')}: ${li.label}">${icon('x', 14)}</button>` : ''}</li>`; })}</ul>` : html`<p class="muted small">${t('docs.linkNone')}</p>`}
    ${canEdit ? html`<button class="btn btn-sm" type="button" data-action="docLink" data-id="${d.id}">${icon('plus', 14)}${t('docs.linkAdd')}</button>` : ''}` });
  const canDel = app.can('delete');
  const versions = card({ title: t('docs.versions'), icon: 'history', flush: true, body: html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('docs.version')}</th><th>${t('docs.file')}</th><th>${t('docs.revision')}</th><th>${t('docs.uploaded')}</th><th class="num">${t('docs.size')}</th><th><span class="sr-only">${t('common.actions')}</span></th></tr></thead><tbody>
    ${series.map((v) => html`<tr class="${v.current !== false ? 'row-current' : ''}"><td>v${v.version || 1}${v.current !== false ? html` ${pill(t('docs.current'), 'ok')}` : ''}</td><td>${v.name}${v.versionNote ? html`<br><span class="muted small">${v.versionNote}</span>` : ''}</td><td>${v.revision || '—'}</td>
      <td class="nowrap">${i18n.date(v.createdAt)}<br><span class="muted small">${userName(app, v.createdBy)}</span></td><td class="num">${fileSize(app, v.size)}</td>
      <td class="nowrap"><button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="docDownload" data-id="${v.id}" aria-label="${t('docs.download')}: v${v.version || 1}">${icon('download', 16)}</button>${canDel ? html`<button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="docRemove" data-id="${v.id}" aria-label="${t('docs.remove')}: v${v.version || 1}">${icon('trash', 16)}</button>` : ''}</td></tr>`)}</tbody></table></div>` });
  return html`${head}<div class="wo-layout"><div class="wo-main">${diagram ? diagram.viewer : ''}${preview}${diagram ? diagram.marked : ''}${card({ title: t('common.details'), icon: 'file-text', body: info })}${versions}</div><aside class="wo-side">${diagram ? diagram.side : ''}${owner}</aside></div>`;
}

export const actions = {
  ...diagramActions,
  async docLink(app, el) {
    const { t, repo } = app;
    const v = await app.form({ title: t('docs.linkAdd'), submitLabel: t('docs.linkAdd'), fields: [
      { name: 'type', label: t('docs.linkType'), type: 'select', value: 'position', options: ['position', 'equipment'].map((x) => ({ value: x, label: t(`docs.linkTypes.${x}`) })) },
      { name: 'code', label: t('docs.linkCode'), required: true }] });
    if (!v) return;
    const code = String(v.code).trim().toLowerCase();
    const target = v.type === 'equipment' ? repo.all('equipment').find((e) => String(e.assetCode || '').toLowerCase() === code) : repo.all('positions').find((p) => String(p.code).toLowerCase() === code);
    if (!target) { app.toast(t('docs.linkNotFound'), 'err'); return; }
    const r = app.run('doc.link', { docId: el.dataset.id, ownerType: v.type, ownerId: target.id });
    if (r.ok) app.toast(t('docs.linkAdded'));
  },
  docUnlink(app, el) {
    const r = app.run('doc.unlink', { docId: el.dataset.id, ownerType: el.dataset.type, ownerId: el.dataset.target });
    if (r.ok) app.toast(app.t('docs.linkRemoved'));
  },
  async docVersionFile(app, el) {
    const { t } = app;
    const file = el.files?.[0];
    if (!file) return;
    const d = app.repo.get('documents', el.dataset.id);
    try {
      if (file.size > MAX_DOC_BYTES && !(d.kind === 'photo' && file.type.startsWith('image/'))) { app.toast(t('err.file_too_large'), 'err'); return; }
      const dataUrl = d.kind === 'photo' && file.type.startsWith('image/') ? (await readImage(file)).dataUrl : await readFile(file);
      const v = await app.form({ title: t('docs.newVersion'), submitLabel: t('docs.upload'), body: html`<p class="muted small">${file.name}</p>`, fields: [
        { name: 'revision', label: t('docs.revision'), value: '' }, { name: 'note', label: t('docs.versionNote'), type: 'text' }] });
      if (!v) return;
      const r = app.run('doc.newVersion', { docId: d.id, name: file.name, dataUrl, revision: v.revision || undefined, note: v.note });
      if (r.ok) { app.toast(t('docs.versionAdded')); app.navigate(`#/documents/${r.result.id}`); }
    } catch { app.toast(t('err.invalid_doc'), 'err'); } finally { el.value = ''; }
  },
  docSave(app, form) {
    const fd = new FormData(form);
    const changes = { title: fd.get('title'), kind: fd.get('kind'), number: fd.get('number'), revision: fd.get('revision'), validUntil: fd.get('validUntil') || null,
      tags: String(fd.get('tags') || '').split(','), note: fd.get('note'), roles: fd.getAll('roles') };
    const r = app.run('doc.update', { docId: form.dataset.id, changes });
    if (r.ok) app.toast(r.noop ? app.t('docs.noChange') : app.t('wo.saved'));
  },
  async docRemove(app, el) {
    const d = app.repo.get('documents', el.dataset.id);
    const series = d && seriesOf(app.repo, d);
    await docActions.docRemove(app, el);
    if (series && !app.repo.get('documents', d.id)) {
      const rest = series.filter((x) => x.id !== d.id);
      app.navigate(rest.length ? `#/documents/${rest[0].id}` : '#/documents');
    }
  },
};
