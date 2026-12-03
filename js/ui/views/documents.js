import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { userName } from './common.js';
import { DOC_KINDS, MAX_DOC_BYTES, docCap, docsOf } from '../../domain/documents.js';
import { readImage } from '../photo.js';

const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp';

export function fileSize(app, bytes) {
  const { i18n } = app;
  return bytes >= 1024 * 1024 ? `${i18n.num(bytes / 1048576, { maximumFractionDigits: 1 })} MB` : `${i18n.num(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

// Documents card for a position (site, block, inverter, …) or a physical unit (ownerType 'equipment').
export function documentsPanel(app, ownerType, ownerId) {
  const { t, i18n, repo } = app;
  const docs = docsOf(repo, ownerType, ownerId);
  const kinds = DOC_KINDS.filter((k) => app.can(docCap(k)));
  const canDel = app.can('delete');
  const btn = (action, d, ic, label) => html`<button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="${action}" data-id="${d.id}" aria-label="${label}: ${d.name}" title="${label}">${icon(ic, 16)}</button>`;
  const list = docs.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.name')}</th><th>${t('docs.kind')}</th><th class="num">${t('docs.size')}</th><th>${t('docs.uploaded')}</th><th><span class="sr-only">${t('common.actions')}</span></th></tr></thead>
      <tbody>${docs.map((d) => html`<tr>
        <td><button class="link-btn" type="button" data-action="docOpen" data-id="${d.id}">${icon(d.mime === 'application/pdf' ? 'file-text' : 'image', 14)}${d.name}</button></td>
        <td>${t(`docs.kinds.${d.kind}`)}</td><td class="num nowrap">${fileSize(app, d.size)}</td>
        <td class="nowrap">${i18n.date(d.createdAt)}<br><span class="muted small">${userName(app, d.createdBy)}</span></td>
        <td class="nowrap">${btn('docDownload', d, 'download', t('docs.download'))}${canDel ? btn('docRemove', d, 'trash', t('docs.remove')) : ''}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('docs.none')}</div>`;
  const upload = kinds.length
    ? html`<div class="doc-upload"><div class="field"><label for="doc-kind">${t('docs.kind')}</label><select class="select" id="doc-kind">${kinds.map((k) => html`<option value="${k}" ${k === (kinds.find((x) => x !== 'photo') || 'photo') ? 'selected' : ''}>${t(`docs.kinds.${k}`)}</option>`)}</select></div>
      <label class="btn btn-primary file-btn">${icon('upload', 16)}${t('docs.upload')}<input type="file" accept="${ACCEPT}" data-change="docFile" data-owner-type="${ownerType}" data-owner-id="${ownerId}" hidden></label>
      <small class="muted">${t('docs.help')}</small></div>`
    : html`<p class="muted small">${t('docs.readOnly')}</p>`;
  return card({ title: t('docs.title'), icon: 'file-text', actions: pill(i18n.num(docs.length), 'neutral'), body: html`${list}${upload}` });
}

function toBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
}
function save(d) {
  const url = URL.createObjectURL(toBlob(d.dataUrl));
  const a = document.createElement('a');
  a.href = url;
  a.download = d.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const readFile = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});

// Global actions (registered via app.extraActions) so any view can host a documents panel.
export const docActions = {
  docOpen(app, el) {
    const d = app.repo.get('documents', el.dataset.id);
    if (!d) return;
    const url = URL.createObjectURL(toBlob(d.dataUrl));
    if (!window.open(url, '_blank')) save(d);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  docDownload(app, el) {
    const d = app.repo.get('documents', el.dataset.id);
    if (d) save(d);
  },
  async docRemove(app, el) {
    const d = app.repo.get('documents', el.dataset.id);
    if (!d) return;
    const ok = await app.confirm({ title: app.t('docs.remove'), body: app.t('docs.removeConfirm', { name: d.name }), confirmLabel: app.t('docs.remove'), danger: true });
    if (ok && app.run('doc.remove', { docId: d.id }).ok) app.toast(app.t('docs.removed'));
  },
  async docFile(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    const kind = document.getElementById('doc-kind')?.value || 'other';
    try {
      if (file.size > MAX_DOC_BYTES && !(kind === 'photo' && file.type.startsWith('image/'))) { app.toast(app.t('err.file_too_large'), 'err'); return; }
      const dataUrl = kind === 'photo' && file.type.startsWith('image/') ? (await readImage(file)).dataUrl : await readFile(file);
      const r = app.run('doc.upload', { ownerType: el.dataset.ownerType, ownerId: el.dataset.ownerId, kind, name: file.name, dataUrl });
      if (r.ok) app.toast(app.t('docs.uploadedToast'));
    } catch {
      app.toast(app.t('err.invalid_doc'), 'err');
    } finally {
      el.value = '';
    }
  },
};
