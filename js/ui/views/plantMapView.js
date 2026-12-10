// V5.3 Plant map page (Локации → Мапа на централи): the map, the plants as a list (works without network), and for the
// Owner "Set location": tap the map or drag the pin, paste coordinates or a map link, or search a street or place.
import { html } from '../html.js';
import { icon } from '../icons.js';
import { mapBox, stateLegend, editing, startEditing, stopEditing, setPickHandler, outsideMk } from '../plantMap.js';
import { plantMarkers } from '../../domain/plantMap.js';
import { parseCoordinates, directionsUrl } from '../../domain/geo.js';
import { plantStatusBadge } from './plantCommon.js';

export const title = (app) => app.t('map.title');
const DOT = { ok: 'ok', warn: 'warn', down: 'danger', idle: 'neutral' };
const fmt = (v) => (v == null ? '' : Number(v).toFixed(6).replace(/0+$/, '').replace(/\.$/, ''));

function locationPanel(app, site) {
  const { t } = app;
  const has = editing.lat != null;
  return html`<section class="card loc-panel" id="loc-panel" aria-labelledby="loc-h">
    <div class="card-head"><h2 id="loc-h">${icon('map-pin', 18)}${t('map.setFor', { name: `${site.code} · ${site.name}` })}</h2></div>
    <p class="muted small">${t('map.setHelp')}</p>
    <div class="loc-grid">
      <form class="field" data-submit="locSearch"><label for="loc-q">${t('map.searchLabel')}</label>
        <div class="loc-row"><input class="input" id="loc-q" name="q" autocomplete="off" placeholder="${t('map.searchPh')}" value="${site.address || ''}"><button class="btn" type="submit">${icon('search', 16)}${t('map.search')}</button></div>
        <ul class="loc-results" id="loc-results" hidden></ul>
        <small class="muted">${t('map.searchNote')}</small></form>
      <form class="field" data-submit="locApply"><label for="loc-coords">${t('map.coordsLabel')}</label>
        <div class="loc-row"><input class="input" id="loc-coords" name="c" autocomplete="off" placeholder="41.7335, 22.1948" value="${has ? `${fmt(editing.lat)}, ${fmt(editing.lng)}` : ''}"><button class="btn" type="submit">${t('map.apply')}</button></div>
        <small class="muted">${t('map.coordsNote')}</small></form>
    </div>
  </section>`;
}

// Under the map, so after tapping the map the person saves without scrolling back.
function saveBar(app) {
  const { t } = app;
  const has = editing.lat != null;
  return html`<div class="loc-save">
    <p class="loc-pending" id="loc-pending" role="status" aria-live="polite">${has ? t('map.pendingAt', { c: `${fmt(editing.lat)}, ${fmt(editing.lng)}` }) : t('map.pendingNone')}</p>
    <p class="warn-note small" id="loc-warn" ${has && outsideMk(editing) ? '' : 'hidden'}>${t('map.outside')}</p>
    <label class="oa-check" id="loc-addr-wrap" ${editing.address ? '' : 'hidden'}><input type="checkbox" id="loc-addr" checked><span>${t('map.saveAddress')}: <span id="loc-addr-text">${editing.address}</span></span></label>
    <div class="btn-row"><button class="btn btn-primary" type="button" data-action="locSave" ${has ? '' : 'disabled'}>${icon('check', 16)}${t('common.save')}</button><button class="btn" type="button" data-action="locCancel">${t('common.cancel')}</button></div></div>`;
}

export function render(app, _, query) {
  const { t, i18n, repo } = app;
  const canSet = app.can('editRecords');
  if (canSet && query.set && editing.siteId !== query.set && repo.get('positions', query.set)?.kind === 'site') startEditing(repo.get('positions', query.set));
  if (!canSet || (editing.siteId && !repo.get('positions', editing.siteId))) stopEditing();
  const site = editing.siteId ? repo.get('positions', editing.siteId) : null;
  const list = plantMarkers(repo, app.settings(), app.clock.nowIso());
  if (site) setPickHandler((ll, source) => pick(app, ll, source));
  return html`<div class="page-head"><div><h1>${t('map.title')}</h1><div class="sub">${t('map.sub')}</div></div></div>
  ${site ? locationPanel(app, site) : ''}
  <section class="card">${mapBox(app, { height: site ? 420 : 460 })}${stateLegend(app)}${site ? html`<p class="muted small">${t('map.tapHint')}</p>${saveBar(app)}` : ''}</section>
  <section class="card flush"><div class="table-wrap"><table class="dt" id="map-list"><thead><tr><th>${t('common.site')}</th><th>${t('map.stateCol')}</th><th class="p2">${t('plant.status')}</th><th class="num">${t('map.stoppedCol')}</th><th class="num p2">${t('map.criticalCol')}</th><th>${t('map.coords')}</th><th><span class="sr-only">${t('common.actions')}</span></th></tr></thead><tbody>
    ${list.map((m) => html`<tr><td><a href="#/sites/${m.site.id}">${m.site.code} · ${m.site.name}</a></td><td><span class="badge badge-${DOT[m.state]}">${t(`map.state.${m.state}`)}</span></td><td class="p2">${plantStatusBadge(app, m.site.status || 'operational')}</td>
      <td class="num mono">${m.stoppedKwp ? `${i18n.num(m.stoppedKwp)} kWp` : '—'}</td><td class="num p2">${m.openCritical || '—'}</td><td class="mono small">${m.lat != null ? `${fmt(m.lat)}, ${fmt(m.lng)}` : html`<span class="muted">${t('map.noCoordsShort')}</span>`}</td>
      <td><div class="btn-row nowrap">${m.lat != null ? html`<a class="btn btn-sm" href="${directionsUrl(m)}" target="_blank" rel="noopener">${icon('compass', 14)}${t('map.directions')}</a>` : ''}${canSet ? html`<button class="btn btn-sm" type="button" data-action="locStart" data-id="${m.site.id}">${icon('map-pin', 14)}${t('map.setLocation')}</button>` : ''}</div></td></tr>`)}</tbody></table></div></section>`;
}

// The pending position changed (map tap, drag, my location, search result, pasted coordinates).
function pick(app, ll, source, address = '') {
  Object.assign(editing, { lat: Math.round(ll.lat * 1e6) / 1e6, lng: Math.round(ll.lng * 1e6) / 1e6, source, address: source === 'search' ? address : editing.address && source === 'map' ? editing.address : address });
  const c = `${fmt(editing.lat)}, ${fmt(editing.lng)}`;
  const q = (id) => document.getElementById(id);
  if (q('loc-coords')) q('loc-coords').value = c;
  if (q('loc-pending')) q('loc-pending').textContent = app.t('map.pendingAt', { c });
  if (q('loc-warn')) q('loc-warn').hidden = !outsideMk(editing);
  if (q('loc-addr-wrap')) { q('loc-addr-wrap').hidden = !editing.address; q('loc-addr-text').textContent = editing.address; }
  document.querySelector('[data-action="locSave"]')?.removeAttribute('disabled');
}

let lastSearch = 0;
export const actions = {
  locStart(app, el) { startEditing(app.repo.get('positions', el.dataset.id)); app.navigate(`#/map?set=${el.dataset.id}`); window.scrollTo?.(0, 0); },
  locCancel(app) { stopEditing(); app.navigate('#/map'); },
  locApply(app, form) {
    const ll = parseCoordinates(new FormData(form).get('c'));
    if (!ll) { app.toast(app.t('map.badCoords'), 'err'); return; }
    pick(app, ll, 'typed');
    document.getElementById('plant-map')?._setPending?.(ll);
  },
  async locSearch(app, form) {
    const { t } = app;
    const q = String(new FormData(form).get('q') || '').trim();
    const box = document.getElementById('loc-results');
    if (q.length < 3 || !box) return;
    // Nominatim usage policy: at most one request per second, only on an explicit search (no search-as-you-type).
    const wait = 1100 - (Date.now() - lastSearch);
    if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
    lastSearch = Date.now();
    box.hidden = false; box.innerHTML = `<li class="muted small">${t('map.searching')}</li>`;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=mk&accept-language=${app.i18n.lang === 'mk' ? 'mk' : 'en'}&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(String(res.status));
      const list = (await res.json()).slice(0, 5);
      if (!list.length) { box.innerHTML = `<li class="muted small">${t('map.noResults')}</li>`; return; }
      box.innerHTML = '';
      for (const r of list) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'loc-result'; b.textContent = r.display_name;
        b.addEventListener('click', () => {
          const ll = { lat: Number(r.lat), lng: Number(r.lon) };
          pick(app, ll, 'search', r.display_name);
          document.getElementById('plant-map')?._setPending?.(ll);
          box.hidden = true;
        });
        li.appendChild(b); box.appendChild(li);
      }
    } catch { box.innerHTML = `<li class="muted small">${t('map.searchFailed')}</li>`; }
  },
  locSave(app) {
    const { t } = app;
    if (editing.lat == null || !editing.siteId) return;
    const changes = { lat: editing.lat, lng: editing.lng };
    if (editing.address && document.getElementById('loc-addr')?.checked) changes.address = editing.address.slice(0, 300);
    const r = app.run('plant.update', { plantId: editing.siteId, changes });
    if (r.ok) { app.toast(t('map.saved')); stopEditing(); app.navigate('#/map'); }
  },
};
