import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { buildBackup, verifyBackup, restoreDiff, RESTORED, MAX_STORED_COPY } from '../../domain/backup.js';
import { backups, bkChain, verificationOf, fileStateOf, keepSetting } from '../../domain/backups.js';
import { verifyChain } from '../../domain/operations.js';
import { bytesToDataUrl, save, dataUrlToBytes, humanSize } from '../exportFile.js';
import { userName } from './common.js';

export const title = (app) => app.t('bak.title');
const MIME = 'application/octet-stream';
let busy = false;

const stateBadge = (app, s) => pill(app.t(`bak.state.${s}`), { verified: 'ok', findings: 'warn', failed: 'danger', unverified: 'neutral', restored: 'info' }[s] || 'neutral');

export function checksList(app, checks) {
  const { t } = app;
  return html`<ul class="plain-list bak-checks">${checks.map((c) => html`<li>${c.ok ? html`<span class="badge badge-ok">${icon('check', 12)}</span>` : html`<span class="badge badge-danger">${icon('x', 12)}</span>`} ${t(`bak.check.${c.key}`)}${c.detail && (!c.ok || ['schema', 'migrate'].includes(c.key)) ? html` <span class="muted small">· ${c.detail}</span>` : ''}</li>`)}</ul>`;
}

export function render(app) {
  const { t, repo, i18n } = app;
  const canCreate = app.can('createBackup'), canRestore = app.can('restoreBackup');
  const list = backups(repo);
  const chain = verifyChain(repo, 'backups');
  const keep = keepSetting(app.settings());
  const rows = list.map((b) => {
    const v = verificationOf(repo, b);
    const f = fileStateOf(repo, b);
    return html`<tr><td class="mono"><a href="#/backups/${b.id}">${b.number}</a></td><td class="nowrap">${i18n.dateTime(b.at)}</td><td>${b.userName || userName(app, b.userId)}</td><td class="mono small">${b.fileName || '—'}</td>
      <td class="num">${humanSize(b.fileBytes)}</td><td>${b.encrypted ? pill(t('bak.encrypted'), 'info') : pill(t('bak.plain'), 'neutral')}</td><td>${stateBadge(app, v.state)}</td><td>${t(`bak.file.${f}`)}</td>
      <td class="nowrap">${f === 'available' && canCreate ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="bkDownload" data-id="${b.id}">${icon('download', 14)}${t('docs.download')}</button><button class="btn btn-sm btn-ghost" type="button" data-action="bkVerify" data-id="${b.id}">${icon('shield-check', 14)}${t('bak.verify')}</button>` : ''}
        ${f === 'available' && canRestore ? html`<button class="btn btn-sm" type="button" data-action="bkRestoreStored" data-id="${b.id}">${icon('repeat', 14)}${t('bak.restore')}</button>` : ''}</td></tr>`;
  });
  const create = card({ title: t('bak.create'), icon: 'shield-check', body: html`<p class="muted small">${t('bak.createHelp')}</p><div class="btn-row">
    <button class="btn btn-primary" type="button" data-action="bkCreate" ${canCreate && !busy ? '' : 'disabled'}>${icon('download', 16)}${t('bak.createBtn')}</button>
    ${canCreate ? html`<label class="btn file-btn">${icon('upload', 16)}${t('bak.checkFile')}<input type="file" accept=".zip,.sobk" data-change="bkFileVerify" hidden></label>` : ''}
    ${canRestore ? html`<label class="btn file-btn">${icon('repeat', 16)}${t('bak.restoreFile')}<input type="file" accept=".zip,.sobk" data-change="bkFileRestore" hidden></label>` : ''}</div>
    ${canRestore ? '' : html`<p class="muted small">${t('bak.ownerOnlyRestore')}</p>`}
    <p class="warn-note">${t('bak.sensitive')}</p>` });
  const table = card({ title: t('bak.backups'), icon: 'layers', flush: true, actions: canCreate ? html`<label class="inline small">${t('bak.keep')}
    <select class="select select-sm" data-change="bkKeep" aria-label="${t('bak.keep')}">${Array.from({ length: 11 }, (_, n) => html`<option value="${n}" ${n === keep ? 'selected' : ''}>${n}</option>`)}</select></label>` : '',
    body: list.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('bak.number')}</th><th>${t('common.date')}</th><th>${t('common.user')}</th><th>${t('bak.fileName')}</th><th class="num">${t('bak.size')}</th><th>${t('bak.protection')}</th><th>${t('common.status')}</th><th>${t('bak.copy')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted small bak-note">${t('bak.retentionNote', { keep })}</p>`
      : html`<div class="empty-state">${t('bak.none')}</div>` });
  const hist = bkChain(repo).slice().reverse();
  const history = card({ title: t('bak.history'), icon: 'history', flush: true, actions: chain.ok ? pill(t('bak.chainOk', { n: chain.count }), 'ok') : pill(t('bak.chainBroken', { n: chain.brokenAt }), 'danger'),
    body: hist.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('bak.number')}</th><th>${t('common.type')}</th><th>${t('common.date')}</th><th>${t('common.user')}</th><th>${t('common.status')}</th><th>${t('bak.fileName')}</th></tr></thead><tbody>
      ${hist.map((r) => html`<tr><td class="mono"><a href="#/backups/${r.id}">${r.number}</a></td><td>${t(`bak.type.${r.type}`)}</td><td class="nowrap">${i18n.dateTime(r.at)}</td><td>${r.userName}</td><td>${stateBadge(app, r.type === 'restore' ? 'restored' : r.status === 'verified' ? 'verified' : r.status === 'findings' ? 'findings' : 'failed')}</td><td class="mono small">${r.fileName || '—'}</td></tr>`)}</tbody></table></div>` : html`<div class="empty-state">${t('bak.noHistory')}</div>` });
  return html`<div class="page-head"><div><h1>${t('bak.title')}</h1><div class="sub">${t('bak.sub')}</div></div></div>${create}${table}${history}`;
}

// ---- flows ----
async function passphraseFor(app, encrypted, title) {
  if (!encrypted) return '';
  const v = await app.form({ title, fields: [{ name: 'passphrase', label: app.t('bak.passphrase'), type: 'password', required: true }] });
  return v ? v.passphrase : null;
}

// Builds, verifies from its own bytes, records and (optionally) downloads a backup.
export async function makeBackup(app, { passphrase = '', note = '', download = true } = {}) {
  const b = await buildBackup(app.repo, { user: app.user, orgName: app.org()?.name || '', now: new Date().toISOString(), passphrase });
  const v = await verifyBackup(b.bytes, passphrase);
  const dataUrl = b.bytes.length <= MAX_STORED_COPY ? bytesToDataUrl(b.bytes, MIME) : undefined;
  const r = app.run('backup.record', { fileName: b.fileName, dataUrl, fileBytes: b.bytes.length, encrypted: b.encrypted, manifest: b.manifest, manifestHash: b.manifestHash, verification: { ok: v.ok, restorable: v.restorable, checks: v.checks }, note });
  if (r.ok && download) save(b.fileName, b.bytes, MIME);
  return { r, v, b };
}

async function verifyBytes(app, bytes, fileName, backupId) {
  const encrypted = bytes[0] === 0x53 && bytes[1] === 0x4f && bytes[2] === 0x42 && bytes[3] === 0x4b;
  const pass = await passphraseFor(app, encrypted, app.t('bak.passphraseFor', { file: fileName }));
  if (pass === null) return null;
  const v = await verifyBackup(bytes, pass);
  const r = app.run('backup.verifyRecord', { backupId, fileName, encrypted, manifest: v.manifest || undefined, verification: { ok: v.ok, restorable: v.restorable, checks: v.checks } });
  if (r.ok) app.toast(app.t(v.ok ? 'bak.verifiedToast' : 'bak.problemsToast'), v.ok ? 'ok' : 'err');
  return { v, pass, encrypted };
}

async function restoreFlow(app, bytes, fileName, sourceId) {
  const { t, i18n } = app;
  const encrypted = bytes[0] === 0x53 && bytes[1] === 0x4f && bytes[2] === 0x42 && bytes[3] === 0x4b;
  const pass = await passphraseFor(app, encrypted, t('bak.passphraseFor', { file: fileName }));
  if (pass === null) return;
  const v = await verifyBackup(bytes, pass);
  app.run('backup.verifyRecord', { backupId: sourceId, fileName, encrypted, manifest: v.manifest || undefined, verification: { ok: v.ok, restorable: v.restorable, checks: v.checks } });
  if (!v.restorable) { await app.form({ title: t('bak.cannotRestore'), submitLabel: t('common.cancel'), body: html`<p>${t('bak.cannotRestoreHelp')}</p>${checksList(app, v.checks)}`, fields: [] }); return; }
  const diff = restoreDiff(app.repo, v.data);
  const total = diff.reduce((s, d) => ({ added: s.added + d.added, changed: s.changed + d.changed, removed: s.removed + d.removed }), { added: 0, changed: 0, removed: 0 });
  const m = v.manifest;
  const body = html`<p class="warn-note">${t('bak.restoreWarn')}</p>
    <dl class="dl"><dt>${t('bak.fileName')}</dt><dd class="mono small">${fileName}</dd><dt>${t('common.date')}</dt><dd>${i18n.dateTime(m.createdAt)}</dd><dt>${t('bak.createdBy')}</dt><dd>${m.createdBy?.name || '—'}</dd>
      <dt>${t('bak.records')}</dt><dd>${i18n.num(m.totalRecords)}</dd><dt>${t('bak.change')}</dt><dd>${t('bak.changeLine', { added: i18n.num(total.added), changed: i18n.num(total.changed), removed: i18n.num(total.removed) })}</dd></dl>
    ${diff.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('bak.collection')}</th><th class="num">${t('bak.added')}</th><th class="num">${t('bak.changed')}</th><th class="num">${t('bak.removed')}</th></tr></thead><tbody>${diff.slice(0, 12).map((d) => html`<tr><td class="mono">${d.collection}</td><td class="num">${i18n.num(d.added)}</td><td class="num">${i18n.num(d.changed)}</td><td class="num">${i18n.num(d.removed)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">${t('bak.noChange')}</p>`}
    ${checksList(app, v.checks)}${v.ok ? '' : html`<p class="warn-note">${t('bak.findingsWarn')}</p>`}<p class="muted small">${t('bak.safetyNote')}</p>`;
  const f = await app.form({ title: t('bak.restoreTitle'), body, danger: true, submitLabel: t('bak.restoreGo'), fields: [
    { name: 'pin', label: t('bak.pin'), type: 'password', required: true }, { name: 'confirm', label: t('bak.typeRestore'), required: true, placeholder: 'RESTORE' }] });
  if (!f) return;
  if (f.confirm !== 'RESTORE') { app.toast(t('err.confirm_required'), 'err'); return; }
  busy = true; app.toast(t('bak.safetyRunning'));
  try {
    const safety = await makeBackup(app, { note: t('bak.safetyNoteRecord', { file: fileName }), download: true });
    if (!safety.r.ok) return;
    const r = app.run('backup.restore', { collections: Object.fromEntries(RESTORED.map((c) => [c, v.data.get(c)])), manifest: { ...v.manifest, collections: RESTORED.length }, fileName, encrypted, verification: { ok: v.ok, restorable: v.restorable, checks: v.checks }, pin: f.pin, confirm: f.confirm, preRestoreId: safety.r.result.id, sourceBackupId: sourceId });
    if (r.ok) { app.toast(t('bak.restoredToast', { number: r.result.number })); app.navigate('#/backups'); }
  } finally { busy = false; app.renderMain(); }
}

export const actions = {
  async bkCreate(app) {
    if (busy) return;
    const v = await app.form({ title: app.t('bak.createBtn'), body: html`<p class="muted small">${app.t('bak.passphraseHelp')}</p>`, fields: [
      { name: 'passphrase', label: app.t('bak.passphraseOptional'), type: 'password' }, { name: 'again', label: app.t('bak.passphraseAgain'), type: 'password' }, { name: 'note', label: app.t('common.notes') }] });
    if (!v) return;
    if (v.passphrase !== v.again) { app.toast(app.t('err.passphrase_mismatch'), 'err'); return; }
    if (v.passphrase && v.passphrase.length < 8) { app.toast(app.t('err.weak_passphrase'), 'err'); return; }
    busy = true; app.renderMain();
    try {
      const { r, v: ver } = await makeBackup(app, { passphrase: v.passphrase, note: v.note });
      if (r.ok) app.toast(app.t(ver.ok ? 'bak.createdToast' : 'bak.createdFindings', { number: r.result.number }), ver.ok ? 'ok' : 'err');
    } catch (e) { app.toast(app.t(e?.code === 'weak_passphrase' ? 'err.weak_passphrase' : 'err.internal_error'), 'err'); } finally { busy = false; app.renderMain(); }
  },
  bkDownload(app, el) {
    const b = app.repo.get('backups', el.dataset.id);
    const f = b && app.repo.get('backupFiles', b.fileId);
    if (f) save(f.name, dataUrlToBytes(f.dataUrl), MIME);
  },
  async bkVerify(app, el) {
    const b = app.repo.get('backups', el.dataset.id);
    const f = b && app.repo.get('backupFiles', b.fileId);
    if (!f) return;
    await verifyBytes(app, dataUrlToBytes(f.dataUrl), f.name, b.id);
    app.renderMain();
  },
  async bkFileVerify(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    try { const r = await verifyBytes(app, new Uint8Array(await file.arrayBuffer()), file.name, null); if (r) await app.form({ title: file.name, submitLabel: app.t('common.cancel'), body: checksList(app, r.v.checks), fields: [] }); } finally { el.value = ''; app.renderMain(); }
  },
  bkRestoreStored(app, el) {
    const b = app.repo.get('backups', el.dataset.id);
    const f = b && app.repo.get('backupFiles', b.fileId);
    return f ? restoreFlow(app, dataUrlToBytes(f.dataUrl), f.name, b.id) : undefined;
  },
  async bkFileRestore(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    try { await restoreFlow(app, new Uint8Array(await file.arrayBuffer()), file.name, null); } finally { el.value = ''; }
  },
  bkKeep(app, el) { app.run('backup.settings', { keep: Number(el.value) }); app.renderMain(); },
};
