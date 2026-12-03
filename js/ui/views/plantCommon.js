import { html } from '../html.js';
import { icon } from '../icons.js';
import { PLANT_STATUSES, MOUNTING } from '../../domain/plants.js';
import { rules } from '../../core/validate.js';

const TONE = { commissioning: 'info', operational: 'ok', limited: 'warn', out_of_service: 'danger', decommissioned: 'neutral' };
const ICON = { commissioning: 'wrench', operational: 'circle-check', limited: 'alert-triangle', out_of_service: 'circle-x', decommissioned: 'ban' };
export const plantStatusBadge = (app, s) => html`<span class="badge badge-${TONE[s] || 'neutral'}">${icon(ICON[s] || 'circle-pause', 12)}${app.t(`plant.statuses.${s}`)}</span>`;

// Create (id empty) or edit a plant. The code can only change with system permission.
export async function plantDialog(app, id = null) {
  const { t, repo } = app;
  const p = id ? repo.get('positions', id) : null;
  const fields = [
    ...(!p || app.can('configure') ? [{ name: 'code', label: t('plant.code'), required: true, value: p?.code || '', help: t('plant.codeHelp'), rules: [rules.pattern(/^[A-Za-z0-9-]{2,12}$/, 'invalid_code_format')] }] : []),
    { name: 'name', label: t('common.name'), required: true, value: p?.name || '', rules: [rules.minLen(3)] },
    { name: 'city', label: t('common.city'), required: true, value: p?.city || '' },
    { name: 'address', label: t('common.address'), value: p?.address || '' },
    { name: 'lat', label: t('plant.lat'), type: 'number', value: p?.lat ?? '', rules: [rules.number({ min: -90, max: 90 })] },
    { name: 'lng', label: t('plant.lng'), type: 'number', value: p?.lng ?? '', rules: [rules.number({ min: -180, max: 180 })] },
    { name: 'commissionedAt', label: t('common.commissioned'), type: 'date', value: p?.commissionedAt || '' },
    { name: 'status', label: t('plant.status'), type: 'select', value: p?.status || 'commissioning', options: PLANT_STATUSES.map((s) => ({ value: s, label: t(`plant.statuses.${s}`) })) },
    { name: 'mounting', label: t('plant.mounting'), type: 'select', value: p?.mounting || 'ground', options: MOUNTING.map((m) => ({ value: m, label: t(`plant.mountings.${m}`) })) },
    { name: 'gridPoint', label: t('plant.gridPoint'), value: p?.gridPoint || '' },
    { name: 'voltageLevel', label: t('plant.voltageLevel'), value: p?.voltageLevel || '' },
    { name: 'exportLimitKw', label: t('plant.exportLimit'), type: 'number', value: p?.exportLimitKw ?? '', rules: [rules.number({ min: 0 })] },
    { name: 'dso', label: t('plant.dso'), value: p?.dso || '' },
    { name: 'description', label: t('common.description'), type: 'textarea', value: p?.description || '' },
  ];
  const v = await app.form({ title: p ? `${t('common.edit')} · ${p.code}` : t('plant.new'), body: p ? '' : html`<p class="muted small">${t('plant.newHelp')}</p>`, fields });
  if (!v) return;
  const r = p ? app.run('plant.update', { plantId: p.id, changes: v }) : app.run('plant.create', v);
  if (!r.ok) return;
  app.toast(t(p ? 'profile.saved' : 'plant.created'));
  if (!p) app.navigate(`#/sites/${r.result.id}`);
}
