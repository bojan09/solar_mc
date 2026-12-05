import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { userName, hrefFor } from './common.js';
import { DOC_KINDS, MAX_DOC_BYTES, docCap, docsOf, visibleDocs, docExpiry, isDxfName } from '../../domain/documents.js';
import { readImage } from '../photo.js';

export const ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp,.dxf';

// Where a document is attached: label + link (V2.14).
export function ownerInfo(app, type, id) {
  const { repo, t } = app;
  const p = (pid) => repo.get('positions', pid);
  switch (type) {
    case 'position': { const x = p(id); return { label: x ? `${x.code} · ${x.name}` : '—', code: x?.code || '', href: x ? hrefFor(x) : null }; }
    case 'equipment': { const e = repo.get('equipment', id); return { label: e?.assetCode || e?.serial || '—', code: e?.assetCode || '', href: `#/units/${id}` }; }
    case 'model': { const m = repo.get('models', id); return { label: m ? `${m.manufacturer} ${m.model}` : '—', code: m?.model || '', href: `#/models/${id}` }; }
    case 'fault': { const f = repo.get('faults', id); return { label: f?.number || '—', code: f?.number || '', href: `#/faults/${id}` }; }
    case 'condition': { const c = repo.get('conditionReports', id); return { label: c?.number || '—', code: c?.number || '', href: c ? `#/units/${c.equipmentId}?tab=condition` : null }; }
    case 'connection': { const c = repo.get('connections', id); const a = c && p(c.fromId), b = c && p(c.toId); return { label: c ? `${a?.code || '?'} → ${b?.code || '?'}` : '—', code: a?.code || '', href: a ? hrefFor(a) : null }; }
    case 'plan': { const x = repo.get('pmTemplates', id); return { label: x?.name || '—', code: x?.name || '', href: `#/maintenance/plans/${id}` }; }
    case 'incident': { const i = repo.get('incidents', id); return { label: i ? `${i.number} · ${i.title}` : '—', code: i?.number || '', href: `#/incidents/${id}` }; }
    case 'workOrder': { const w = repo.get('workOrders', id); return { label: w ? `${w.number} · ${w.title}` : '—', code: w?.number || '', href: `#/work-orders/${id}` }; }
    case 'inspection': { const i = repo.get('inspections', id); return { label: i ? `${i.number} · ${i.templateName}` : '—', code: i?.number || '', href: `#/inspections/${id}` }; }
    case 'org': return { label: t('docs.companyLibrary'), code: '', href: '#/documents?owner=org' };
    default: return { label: '—', code: '', href: null };
  }
}

export function expiryBadge(app, d) {
  const e = docExpiry(d, app.clock.todayIso());
  if (!e) return '';
  return pill(`${app.t(`docs.expiry.${e}`)} · ${app.i18n.date(d.validUntil)}`, e === 'expired' ? 'danger' : e === 'expiring' ? 'warn' : 'ok');
}
export const lockBadge = (app, d) => ((d.roles || []).length ? html`<span class="badge badge-neutral" title="${d.roles.map((r) => app.t(`role.${r}`)).join(', ')}">${icon('shield-check', 12)}${app.t('docs.restricted')}</span>` : '');
const docIcon = (d) => icon(d.mime === 'application/pdf' ? 'file-text' : /^image\//.test(d.mime) ? 'image' : 'layers', 14);

export function fileSize(app, bytes) {
  const { i18n } = app;
  return bytes >= 1024 * 1024 ? `${i18n.num(bytes / 1048576, { maximumFractionDigits: 1 })} MB` : `${i18n.num(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

// Documents card for any owner. `exclude` hides kinds shown elsewhere on the page (e.g. photos).
export function documentsPanel(app, ownerType, ownerId, { exclude = [] } = {}) {
  const { t, i18n, repo } = app;
  const docs = visibleDocs(docsOf(repo, ownerType, ownerId), app.user).filter((d) => !exclude.includes(d.kind));
  const kinds = DOC_KINDS.filter((k) => app.can(docCap(k)) && !exclude.includes(k));
  const canDel = app.can('delete');
  const btn = (action, d, ic, label) => html`<button class="btn btn-sm btn-ghost btn-icon" type="button" data-action="${action}" data-id="${d.id}" aria-label="${label}: ${d.title || d.name}" title="${label}">${icon(ic, 16)}</button>`;
  const list = docs.length
    ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('common.name')}</th><th>${t('docs.kind')}</th><th class="num">${t('docs.size')}</th><th>${t('docs.uploaded')}</th><th><span class="sr-only">${t('common.actions')}</span></th></tr></thead>
      <tbody>${docs.map((d) => html`<tr>
        <td><button class="link-btn" type="button" data-action="docOpen" data-id="${d.id}">${docIcon(d)}${d.title || d.name}</button>
          <div class="doc-sub">${d.number ? html`<span class="mono">${d.number}</span>` : ''}${d.revision ? html`<span>${t('docs.rev', { rev: d.revision })}</span>` : ''}${d.ownerType !== ownerType || d.ownerId !== ownerId ? html`<span class="badge badge-neutral">${icon('link', 12)}${t('docs.linkedFrom', { owner: ownerInfo(app, d.ownerType, d.ownerId).label })}</span>` : ''}${(d.version || 1) > 1 ? html`<span>v${d.version}</span>` : ''}${expiryBadge(app, d)}${lockBadge(app, d)}</div></td>
        <td>${t(`docs.kinds.${d.kind}`)}</td><td class="num nowrap">${fileSize(app, d.size)}</td>
        <td class="nowrap">${i18n.date(d.createdAt)}<br><span class="muted small">${userName(app, d.createdBy)}</span></td>
        <td class="nowrap"><a class="btn btn-sm btn-ghost btn-icon" href="#/documents/${d.id}" aria-label="${t('docs.details')}: ${d.title || d.name}" title="${t('docs.details')}">${icon('info', 16)}</a>${btn('docDownload', d, 'download', t('docs.download'))}${canDel ? btn('docRemove', d, 'trash', t('docs.remove')) : ''}</td></tr>`)}</tbody></table></div>`
    : html`<div class="empty-state">${t('docs.none')}</div>`;
  const back = encodeURIComponent(location.hash || '');
  const upload = kinds.length
    ? html`<div class="doc-upload"><div class="field"><label for="doc-kind">${t('docs.kind')}</label><select class="select doc-kind" id="doc-kind">${kinds.map((k) => html`<option value="${k}" ${k === (kinds.find((x) => x !== 'photo') || 'photo') ? 'selected' : ''}>${t(`docs.kinds.${k}`)}</option>`)}</select></div>
      <label class="btn btn-primary file-btn">${icon('upload', 16)}${t('docs.upload')}<input type="file" accept="${ACCEPT}" data-change="docFile" data-owner-type="${ownerType}" data-owner-id="${ownerId}" hidden></label>
      <a class="btn file-btn" href="#/documents/new?owner=${ownerType}:${ownerId}&back=${back}">${icon('plus', 16)}${t('docs.addDetailed')}</a>
      <small class="muted">${t('docs.help')}</small></div>`
    : html`<p class="muted small">${t('docs.readOnly')}</p>`;
  return card({ title: t('docs.title'), icon: 'file-text', actions: pill(i18n.num(docs.length), 'neutral'), body: html`${list}${upload}` });
}

export function toBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
}
export function save(d) {
  const url = URL.createObjectURL(toBlob(d.dataUrl));
  const a = document.createElement('a');
  a.href = url;
  a.download = d.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const readFile = (file) => new Promise((resolve, reject) => {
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
    if (isDxfName(d.name)) { save(d); return; }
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
    const kind = el.closest('.doc-upload')?.querySelector('.doc-kind')?.value || 'other';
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
