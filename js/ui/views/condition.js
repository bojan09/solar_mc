import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { currentConditions, abnormal } from '../../domain/condition.js';
import { parseCsv } from '../../core/csv.js';

// V4.8 condition-based maintenance: current readings against thresholds. Nothing here is live telemetry.
export const title = (app) => app.t('cond.title');
const TONE = { normal: 'ok', warning: 'warn', critical: 'danger' };
const L = (app, o) => o?.[app.i18n.lang] || o?.mk || '';
const TABS = ['current', 'indicators', 'record'];

export function render(app, _p, q = {}) {
  const { t, repo, i18n } = app;
  const tab = TABS.includes(q.tab) ? q.tab : 'current';
  const rows = currentConditions(repo, app.clock.todayIso());
  const abn = abnormal(rows);
  const nav = html`<nav class="tabs" aria-label="${t('cond.title')}">${TABS.map((k) => html`<a href="#/condition?tab=${k}" ${k === tab ? 'aria-current="page"' : ''}>${t(`cond.tab.${k}`)}</a>`)}</nav>`;
  const notice = html`<p class="notice" role="note">${icon('info', 14)} ${t('cond.noTelemetry')}</p>`;
  let body = '';
  if (tab === 'current') {
    const tr = (r) => html`<tr data-cond="${r.measurement.id}"><td><a class="mono" href="#/units/${r.equipment.id}">${r.equipment.assetCode || r.equipment.serial}</a></td><td>${L(app, r.indicator.name)}</td><td class="num">${i18n.num(r.measurement.value, 1)} ${r.indicator.unit}</td><td>${pill(t(`cond.level.${r.level}`), TONE[r.level])}${r.stale ? html` ${pill(t('cond.stale'), 'neutral')}` : ''}</td><td class="nowrap">${i18n.dateTime(r.measurement.at)}</td><td>${t(`cond.source.${r.measurement.source}`)}</td>
      <td>${r.measurement.faultId ? html`<a href="#/faults/${r.measurement.faultId}">${t('cond.fault')}</a>` : app.can('editRecords') && r.level !== 'normal' ? html`<button class="btn btn-sm" type="button" data-action="condFault" data-id="${r.measurement.id}">${t('cond.raise')}</button>` : ''}</td></tr>`;
    body = html`${card({ title: t('cond.abnormal', { n: abn.length }), icon: 'alert-triangle', flush: true, body: abn.length ? html`<div class="table-wrap"><table class="dt"><tbody>${abn.map(tr)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('cond.noneAbnormal')}</p>` })}
      ${card({ title: t('cond.latest'), icon: 'activity', flush: true, body: rows.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('catalog.assetId')}</th><th>${t('cond.indicator')}</th><th class="num">${t('cond.value')}</th><th>${t('cond.level.label')}</th><th>${t('cond.at')}</th><th>${t('cond.sourceCol')}</th><th></th></tr></thead><tbody>${rows.map(tr)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('cond.noReadings')}</p>` })}`;
  } else if (tab === 'indicators') {
    const inds = repo.all('conditionIndicators').sort((a, b) => a.key.localeCompare(b.key));
    const manage = app.can('manageCatalog');
    const th = (i) => ['warnLow', 'warnHigh', 'critLow', 'critHigh'].map((k) => i[k] == null ? '' : `${t(`cond.thr.${k}`)} ${i[k]}`).filter(Boolean).join(' · ');
    body = html`${card({ title: t('cond.tab.indicators'), icon: 'sliders', flush: true, body: inds.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('cond.indicator')}</th><th>${t('cond.unit')}</th><th>${t('cond.thresholds')}</th><th>${t('cond.limitSource')}</th><th></th></tr></thead><tbody>${inds.map((i) => html`<tr data-ind="${i.key}"><td>${L(app, i.name)} <span class="muted small mono">${i.key}</span> ${i.active ? '' : pill(t('acad.hidden'), 'warn')}</td><td>${i.unit}</td><td>${th(i)}</td><td>${i.source || '—'}</td><td>${manage ? html`<button class="btn btn-sm" type="button" data-action="condToggle" data-id="${i.id}" data-active="${i.active ? '0' : '1'}">${i.active ? t('cond.disable') : t('cond.enable')}</button>` : ''}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('cond.noIndicators')}</p>` })}
      ${manage ? card({ title: t('cond.addIndicator'), icon: 'plus', body: html`<form class="form-grid" data-submit="condIndicator"><div class="field"><label for="ci-k">${t('cond.key')}</label><input class="input mono" id="ci-k" name="key" required placeholder="inverter_temp"></div><div class="field"><label for="ci-mk">${t('cond.nameMk')}</label><input class="input" id="ci-mk" name="mk" required></div><div class="field"><label for="ci-en">${t('cond.nameEn')}</label><input class="input" id="ci-en" name="en" required></div><div class="field"><label for="ci-u">${t('cond.unit')}</label><input class="input" id="ci-u" name="unit" maxlength="12"></div>
        ${['warnHigh', 'critHigh', 'warnLow', 'critLow'].map((k) => html`<div class="field"><label for="ci-${k}">${t(`cond.thr.${k}`)}</label><input class="input" id="ci-${k}" name="${k}" type="number" step="any"></div>`)}<div class="field"><label for="ci-s">${t('cond.limitSource')}</label><input class="input" id="ci-s" name="limitSource" placeholder="${t('cond.limitSourceHelp')}"></div><div class="field"><button class="btn btn-primary" type="submit">${t('common.save')}</button></div></form>` }) : ''}`;
  } else {
    const inds = repo.all('conditionIndicators').filter((i) => i.active);
    const units = repo.all('equipment').filter((e) => e.assetCode).sort((a, b) => a.assetCode.localeCompare(b.assetCode));
    body = html`${inds.length ? card({ title: t('cond.record'), icon: 'plus', body: html`<form class="form-grid" data-submit="condRecord"><div class="field"><label for="cr-e">${t('catalog.assetId')}</label><input class="input mono" id="cr-e" name="asset" list="cr-units" required autocomplete="off"><datalist id="cr-units">${units.map((u) => html`<option value="${u.assetCode}"></option>`)}</datalist></div>
      <div class="field"><label for="cr-i">${t('cond.indicator')}</label><select class="select" id="cr-i" name="indicatorId">${inds.map((i) => html`<option value="${i.id}">${L(app, i.name)} (${i.unit})</option>`)}</select></div><div class="field"><label for="cr-v">${t('cond.value')}</label><input class="input" id="cr-v" name="value" type="number" step="any" required></div>
      <div class="field"><label for="cr-a">${t('cond.at')}</label><input class="input" id="cr-a" name="at" type="datetime-local" required></div><div class="field"><label for="cr-s">${t('cond.sourceCol')}</label><select class="select" id="cr-s" name="source"><option value="manual">${t('cond.source.manual')}</option><option value="inspection">${t('cond.source.inspection')}</option></select></div><div class="field"><button class="btn btn-primary" type="submit">${t('common.save')}</button></div></form>` }) : html`<p class="muted">${t('cond.noIndicators')}</p>`}
      ${app.can('editRecords') && inds.length ? card({ title: t('cond.import'), icon: 'upload', body: html`<form class="stack" data-submit="condImport"><p class="muted small">${t('cond.importHelp')}</p><textarea class="input mono" name="csv" rows="6" placeholder="asset_id,indicator,value,time"></textarea><div class="btn-row"><button class="btn" type="submit">${t('cond.import')}</button></div></form>` }) : ''}`;
  }
  return html`<div class="page-head"><div><h1>${t('cond.title')}</h1><div class="sub">${t('cond.sub')}</div></div></div>${notice}${nav}${body}`;
}

const iso = (v) => new Date(v).toISOString();
export const actions = {
  condToggle(app, el) { app.run('condition.indicatorActive', { id: el.dataset.id, active: el.dataset.active === '1' }); },
  condIndicator(app, form) {
    const fd = new FormData(form);
    const r = app.run('condition.indicatorSave', { key: fd.get('key'), name: { mk: fd.get('mk'), en: fd.get('en') }, unit: fd.get('unit'), warnHigh: fd.get('warnHigh'), critHigh: fd.get('critHigh'), warnLow: fd.get('warnLow'), critLow: fd.get('critLow'), limitSource: fd.get('limitSource') });
    if (r.ok) { app.toast(app.t('profile.saved')); form.reset(); }
  },
  condRecord(app, form) {
    const fd = new FormData(form);
    const eq = app.repo.all('equipment').find((e) => e.assetCode === String(fd.get('asset')).trim().toUpperCase());
    if (!eq) { app.toast(app.t('err.not_found'), 'err'); return; }
    const r = app.run('measurement.record', { equipmentId: eq.id, indicatorId: fd.get('indicatorId'), value: Number(fd.get('value')), at: iso(fd.get('at')), source: fd.get('source') });
    if (r.ok) { app.toast(app.t(`cond.level.${r.result.level}`)); form.reset(); }
  },
  condImport(app, form) {
    const text = new FormData(form).get('csv');
    const [head, ...lines] = parseCsv(String(text || '').trim());
    if (!head || !lines.length) { app.toast(app.t('err.invalid_field'), 'err'); return; }
    const units = new Map(app.repo.all('equipment').map((e) => [String(e.assetCode).toUpperCase(), e.id]));
    const inds = new Map(app.repo.all('conditionIndicators').map((i) => [i.key, i.id]));
    const rows = lines.filter((l) => l.some(Boolean)).map(([asset, ind, value, at]) => ({ equipmentId: units.get(String(asset).trim().toUpperCase()), indicatorId: inds.get(String(ind).trim()), value: Number(value), at: Number.isNaN(Date.parse(at)) ? '' : iso(at) }));
    const r = app.run('measurement.import', { rows });
    if (r.ok) { app.toast(app.t('cond.imported', { n: r.result.imported })); form.reset(); }
  },
  async condFault(app, el) {
    const m = app.repo.get('measurements', el.dataset.id); const ind = app.repo.get('conditionIndicators', m.indicatorId);
    const f = app.run('fault.report', { positionId: m.positionId, title: `${L(app, ind.name)}: ${m.value} ${ind.unit}`, description: app.t('cond.faultBody', { name: L(app, ind.name), value: m.value, unit: ind.unit, at: app.i18n.dateTime(m.at) }), category: 'electrical', severity: 'minor' });
    if (f.ok) app.run('measurement.link', { measurementId: m.id, faultId: f.result.id });
  },
};
