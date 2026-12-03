import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { isActive } from '../../domain/workorders.js';
import { fitsPosition } from '../../domain/catalog.js';

const dispositions = (t) => ['rma', 'removed', 'scrapped'].map((d) => ({ value: d, label: t(`replace.dispositions.${d}`) }));
// Only models whose type fits this position (kind, and device type for device slots).
const modelOptions = (app, pos) => app.repo.where('models', (m) => fitsPosition(app.repo, m, pos)).map((m) => ({ value: m.id, label: `${m.manufacturer} ${m.model}` }));
const cost = (v) => (v === '' || v === undefined ? undefined : Number(v));

async function submit(app, action, type, payload, note, okKey) {
  if (app.can('directEquipment')) {
    if (app.run(action, payload).ok) app.toast(app.t(okKey));
  } else if (app.run('approval.request', { type, payload, note }).ok) app.toast(app.t('approvals.requested'));
}

export async function replaceDialog(app, positionId) {
  const { repo, t } = app;
  const pos = repo.get('positions', positionId);
  const old = H.currentEquipment(repo, pos.id);
  const direct = app.can('directEquipment');
  const wos = repo.where('workOrders', (w) => w.positionId === pos.id && isActive(w));
  const fields = [
    { name: 'modelId', label: t('common.model'), type: 'select', required: true, value: old.modelId, options: modelOptions(app, pos) },
    { name: 'serial', label: t('replace.serial'), type: 'text', required: true },
    { name: 'disposition', label: t('replace.disposition'), type: 'select', required: true, value: 'rma', options: dispositions(t) },
    { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    { name: 'woId', label: t('replace.linkWo'), type: 'select', placeholder: '—', value: wos[0]?.id || '', options: wos.map((w) => ({ value: w.id, label: `${w.number} · ${w.title}` })) },
    { name: 'cost', label: t('replace.cost'), type: 'number', help: t('replace.costHelp') },
  ];
  if (!direct) fields.push({ name: 'note', label: t('common.note'), type: 'textarea' });
  const v = await app.form({
    title: direct ? t('replace.title') : t('replace.requestTitle'),
    body: html`<p class="muted">${t('approvals.current')}: <span class="mono">${old.serial}</span></p>${direct ? '' : html`<p class="warn-note">${t('replace.needsApproval')}</p>`}`,
    fields, submitLabel: direct ? t('replace.title') : t('common.submit'),
  });
  if (!v) return;
  await submit(app, 'equipment.replace', 'replace_equipment', { positionId: pos.id, modelId: v.modelId, serial: v.serial, disposition: v.disposition, reason: v.reason, woId: v.woId || undefined, cost: cost(v.cost) }, v.note, 'replace.done');
}

export async function installDialog(app, positionId) {
  const { repo, t } = app;
  const pos = repo.get('positions', positionId);
  const direct = app.can('directEquipment');
  const fields = [
    { name: 'modelId', label: t('common.model'), type: 'select', required: true, options: modelOptions(app, pos) },
    { name: 'serial', label: t('common.serial'), type: 'text', required: true },
    { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    { name: 'cost', label: t('replace.cost'), type: 'number', help: t('replace.costHelp') },
  ];
  if (!direct) fields.push({ name: 'note', label: t('common.note'), type: 'textarea' });
  const v = await app.form({ title: direct ? t('replace.installTitle') : t('replace.requestInstallTitle'), body: direct ? '' : html`<p class="warn-note">${t('replace.needsApproval')}</p>`, fields, submitLabel: direct ? t('replace.installTitle') : t('common.submit') });
  if (!v) return;
  await submit(app, 'equipment.create', 'create_equipment', { positionId: pos.id, modelId: v.modelId, serial: v.serial, reason: v.reason, cost: cost(v.cost) }, v.note, 'replace.installed');
}

export async function transferDialog(app, equipmentId) {
  const { repo, t } = app;
  const eq = repo.get('equipment', equipmentId);
  const model = repo.get('models', eq.modelId);
  const targets = repo.where('positions', (p) => fitsPosition(repo, model, p) && !H.currentEquipment(repo, p.id));
  if (!targets.length) { app.toast(t('replace.noTargets'), 'err'); return; }
  const direct = app.can('directEquipment');
  const fields = [
    { name: 'toPositionId', label: t('replace.target'), type: 'select', required: true, placeholder: t('common.choose'), options: targets.map((p) => ({ value: p.id, label: p.code })) },
    { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
  ];
  if (!direct) fields.push({ name: 'note', label: t('common.note'), type: 'textarea' });
  const v = await app.form({ title: direct ? t('replace.transferTitle') : t('replace.requestTransferTitle'), body: direct ? '' : html`<p class="warn-note">${t('replace.needsApproval')}</p>`, fields, submitLabel: direct ? t('replace.transferTitle') : t('common.submit') });
  if (!v) return;
  await submit(app, 'equipment.transfer', 'transfer_equipment', { equipmentId, toPositionId: v.toPositionId, reason: v.reason }, v.note, 'replace.transferred');
}
