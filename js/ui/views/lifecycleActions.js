import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { fitsPosition, typeName } from '../../domain/catalog.js';
import { REMOVE_DISPOSITIONS } from '../../domain/lifecycle.js';
import { specFields, collectSpecs } from './catalogCommon.js';

const reasonField = (t) => ({ name: 'reason', label: t('common.reason'), type: 'textarea', required: true });

export async function registerDialog(app) {
  const { t, repo, i18n } = app;
  const types = new Map(repo.all('equipmentTypes').map((x) => [x.id, x]));
  const v1 = await app.form({ title: t('life.register'), submitLabel: t('ins.continue'), fields: [{ name: 'modelId', label: t('common.model'), type: 'select', required: true, placeholder: t('common.choose'),
    options: repo.all('models').map((m) => ({ value: m.id, label: `${typeName(types.get(m.typeId), i18n.lang)} · ${m.manufacturer} ${m.model}` })) }] });
  if (!v1) return;
  const type = types.get(repo.get('models', v1.modelId).typeId);
  const v = await app.form({ title: t('life.register'), body: html`<p class="muted small">${t('life.registerHelp')}</p>`, fields: [
    { name: 'serial', label: t('common.serial'), required: true },
    { name: 'date', label: t('life.purchaseDate'), type: 'date', value: app.clock.todayIso() },
    { name: 'cost', label: t('common.purchaseCost'), type: 'number' },
    ...(type ? specFields(app, type, 'unit', null) : []),
  ] });
  if (!v) return;
  const r = app.run('equipment.register', { modelId: v1.modelId, serial: v.serial, date: v.date || undefined, cost: v.cost === '' ? undefined : Number(v.cost), specs: collectSpecs(v) });
  if (r.ok) { app.toast(t('life.registered')); app.navigate(`#/units/${r.result.equipmentId}`); }
}

export async function installDialog(app, equipmentId) {
  const { t, repo } = app;
  const eq = repo.get('equipment', equipmentId);
  const model = repo.get('models', eq.modelId);
  const targets = repo.where('positions', (p) => !p.decommissioned && fitsPosition(repo, model, p) && !H.currentEquipment(repo, p.id)).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  if (!targets.length) { app.toast(t('replace.noTargets'), 'err'); return; }
  const v = await app.form({ title: t('life.install'), fields: [
    { name: 'positionId', label: t('replace.target'), type: 'select', required: true, placeholder: t('common.choose'), options: targets.map((p) => ({ value: p.id, label: p.code })) },
    reasonField(t),
  ] });
  if (v && app.run('equipment.install', { equipmentId, ...v }).ok) app.toast(t('life.installed'));
}

export async function removeDialog(app, equipmentId) {
  const { t } = app;
  const v = await app.form({ title: t('life.remove'), danger: true, submitLabel: t('life.remove'), body: html`<p class="muted small">${t('life.removeHelp')}</p>`, fields: [
    { name: 'disposition', label: t('life.disposition'), type: 'select', required: true, value: 'registered', options: REMOVE_DISPOSITIONS.map((d) => ({ value: d, label: t(`life.dispositions.${d}`) })) },
    reasonField(t),
  ] });
  if (v && app.run('equipment.remove', { equipmentId, ...v }).ok) app.toast(t('life.removed'));
}

export async function commissionDialog(app, equipmentId) {
  const { t } = app;
  const eq = app.repo.get('equipment', equipmentId);
  const v = await app.form({ title: t('life.commission'), fields: [{ name: 'date', label: t('catalog.commissioned'), type: 'date', required: true, value: eq.commissionedAt || app.clock.todayIso() }] });
  if (v && app.run('equipment.commission', { equipmentId, date: v.date }).ok) app.toast(t('life.commissioned'));
}

export async function retireDialog(app, equipmentId) {
  const { t } = app;
  const v = await app.form({ title: t('life.retire'), danger: true, submitLabel: t('life.retire'), body: html`<p class="warn-note">${t('life.retireHelp')}</p>`, fields: [reasonField(t)] });
  if (v && app.run('equipment.retire', { equipmentId, reason: v.reason }).ok) app.toast(t('life.retiredToast'));
}
