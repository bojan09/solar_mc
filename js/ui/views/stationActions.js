import { html } from '../html.js';
import * as H from '../../domain/hierarchy.js';
import { stationTypes, unassignedInverters, blockOf } from '../../domain/stations.js';

// Register a transformer station: position, installed unit and asset ID in one step.
export async function registerStationDialog(app, siteId = null) {
  const { repo, t } = app;
  const models = repo.all('models').filter((m) => stationTypes(repo).some((x) => x.id === m.typeId)).sort((a, b) => `${a.manufacturer} ${a.model}`.localeCompare(`${b.manufacturer} ${b.model}`));
  const places = H.childrenOf(repo, null).flatMap((s) => [s, ...H.childrenOf(repo, s.id).filter((p) => p.kind === 'block')]);
  const locations = repo.all('locations').filter((l) => !siteId || l.siteId === siteId).sort((a, b) => a.code.localeCompare(b.code));
  const v = await app.form({
    title: t('stn.register'),
    body: html`<p class="muted small">${t('stn.registerHelp')}</p>`,
    fields: [
      { name: 'parentId', label: t('stn.place'), type: 'select', required: true, value: siteId || '', placeholder: t('common.choose'), options: places.map((p) => ({ value: p.id, label: `${p.kind === 'site' ? '' : '  '}${p.code} · ${p.name}` })) },
      { name: 'name', label: t('stn.designation'), required: true },
      { name: 'code', label: t('stn.code'), placeholder: t('stn.codeAuto') },
      { name: 'modelId', label: t('common.model'), type: 'select', required: true, placeholder: t('common.choose'), options: models.map((m) => ({ value: m.id, label: `${m.manufacturer} ${m.model}` })) },
      { name: 'serial', label: t('common.serial'), required: true },
      { name: 'date', label: t('stn.installDate'), type: 'date', required: true, value: app.clock.todayIso() },
      { name: 'locationId', label: t('stn.location'), type: 'select', placeholder: t('common.none'), options: locations.map((l) => ({ value: l.id, label: `${repo.get('positions', l.siteId)?.code || ''} · ${l.code} ${l.name || ''}`.trim() })) },
      { name: 'notes', label: t('common.notes'), type: 'textarea' },
    ],
  });
  if (!v) return;
  const r = app.run('station.register', { parentId: v.parentId, name: v.name, code: v.code, modelId: v.modelId, serial: v.serial, date: v.date, locationId: v.locationId || null, notes: v.notes });
  if (r.ok) { app.toast(t('stn.registered')); app.navigate(`#/stations/${r.result.id}`); }
}

// Link inverters to the station: one inverter or every unlinked one of its block (or plant).
export async function associateDialog(app, stationId) {
  const { repo, t } = app;
  const block = blockOf(repo, stationId);
  const free = unassignedInverters(repo, stationId);
  if (!free.length) { app.toast(t('stn.noFree')); return; }
  const scoped = block ? free.filter((p) => p.parentId === block.id) : free;
  const v = await app.form({
    title: t('stn.associate'),
    body: html`<p class="muted small">${t('stn.associateHelp')}</p>`,
    fields: [
      { name: 'pick', label: t('kind.inverter'), type: 'select', required: true, placeholder: t('common.choose'), options: [...(scoped.length > 1 ? [{ value: '*', label: t('stn.allFree', { n: scoped.length }) }] : []), ...free.map((p) => ({ value: p.id, label: p.code }))] },
      { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    ],
  });
  if (!v) return;
  const inverterIds = v.pick === '*' ? scoped.map((p) => p.id) : [v.pick];
  const r = app.run('station.associate', { stationId, inverterIds, reason: v.reason });
  if (r.ok) app.toast(t('stn.associated', { n: inverterIds.length }));
}

export async function dissociate(app, connectionId) {
  const { t } = app;
  const v = await app.form({ title: t('stn.dissociate'), fields: [{ name: 'reason', label: t('common.reason'), type: 'textarea', required: true }] });
  if (!v) return;
  if (app.run('connection.end', { connectionId, reason: v.reason }).ok) app.toast(t('stn.dissociated'));
}
