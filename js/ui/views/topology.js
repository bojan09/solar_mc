import { html, raw } from '../html.js';
import { docsOf, visibleDocs } from '../../domain/documents.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { statusBadge, pill } from '../components/badge.js';
import * as H from '../../domain/hierarchy.js';
import { ALLOWED_CHILDREN, CONNECTION_KINDS, outgoing, incoming, locationLink, locationPath, upstreamPath } from '../../domain/topology.js';
import { typeName } from '../../domain/catalog.js';
import { hrefFor, userName } from './common.js';

const open = new Set();          // expanded nodes in the hierarchy / electrical views (per session)
const SEV = { not_working: 0, out_of_service: 1, in_maintenance: 2, warning: 3, operational: 4 };
const KIND_ICON = { site: 'map-pin', block: 'layers', inverter: 'zap', mppt: 'sliders', string: 'grid', module: 'grid', device: 'cpu' };

function worst(repo, ids) {
  let w = null;
  for (const id of ids) { const e = H.currentEquipment(repo, id); if (e && (w === null || (SEV[e.status] ?? 9) < (SEV[w] ?? 9))) w = e.status; }
  return w;
}
const toggle = (id) => html`<button type="button" class="tree-toggle" data-action="topoToggle" data-id="${id}" aria-expanded="${open.has(id)}" aria-label="${open.has(id) ? '−' : '+'}">${icon(open.has(id) ? 'chevron-down' : 'chevron-right', 14)}</button>`;

// ---- Hierarchy (asset structure), rendered lazily: only open nodes render children ----
function node(app, p, depth) {
  const { repo, t, i18n } = app;
  const kids = H.childrenOf(repo, p.id);
  const eq = H.currentEquipment(repo, p.id);
  const label = p.kind === 'device' ? typeName(repo.get('equipmentTypes', p.typeId), i18n.lang) : t(`kind.${p.kind}`);
  const count = kids.length ? html`<span class="muted small">${i18n.num(kids.length)}</span>` : '';
  const row = html`<div class="tree-row">${kids.length ? toggle(p.id) : html`<span class="tree-spacer"></span>`}${icon(KIND_ICON[p.kind] || 'cpu', 14)}
    <a class="mono" href="${hrefFor(p)}">${p.code}</a><span class="muted small">${label}</span>${count}${eq ? statusBadge(app, eq.status) : ''}</div>`;
  const body = kids.length && open.has(p.id) ? html`<ul class="tree">${kids.slice(0, 200).map((k) => html`<li>${node(app, k, depth + 1)}</li>`)}${kids.length > 200 ? html`<li class="muted small">+${kids.length - 200}</li>` : ''}</ul>` : '';
  return html`${row}${body}`;
}

// ---- Physical: zones → tables, neutral schematic coloured by the worst unit status ----
function physical(app, site, query) {
  const { repo, t, i18n } = app;
  const locs = repo.where('locations', (l) => l.siteId === site.id);
  const at = new Map();
  for (const l of repo.all('positionLocations')) if (!l.to) { if (!at.has(l.locationId)) at.set(l.locationId, []); at.get(l.locationId).push(l.positionId); }
  const kids = (id) => locs.filter((l) => l.parentId === id).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  const cell = (l) => {
    const ids = at.get(l.id) || [];
    const w = worst(repo, ids);
    return html`<a class="loc-cell s-${w || 'none'}" href="#/sites/${site.id}?tab=topology&view=physical&loc=${l.id}" title="${l.name} · ${ids.length}">${l.code.replace(`${site.code}-`, '')}</a>`;
  };
  const roots = locs.filter((l) => !l.parentId).sort((a, b) => a.code.localeCompare(b.code));
  const sel = repo.get('locations', query.loc);
  const located = locs.filter((l) => Array.isArray(l.shape) && l.shape.length >= 3);
  const mode = located.length && query.plan !== '0' ? 'plan' : 'schematic';
  const base = `#/sites/${site.id}?tab=topology&view=physical`;
  const toggle = located.length ? html`<div class="chips" role="group" aria-label="${t('topo.planMode')}">
    <a class="chip-link" href="${base}" aria-current="${mode === 'plan' ? 'page' : 'false'}">${icon('map-pin', 14)}${t('topo.plan')}</a>
    <a class="chip-link" href="${base}&plan=0" aria-current="${mode === 'schematic' ? 'page' : 'false'}">${icon('grid', 14)}${t('topo.schematic')}</a></div>` : '';
  const selBody = sel ? card({ title: `${sel.name} · ${sel.code}`, icon: 'map-pin', body: html`<ul class="plain-list">${(at.get(sel.id) || []).map((id) => { const p = repo.get('positions', id); const l = locationLink(repo, id); const e = H.currentEquipment(repo, id); return html`<li>${l?.slot ? html`<span class="mono muted">${l.slot}</span> ` : ''}<a class="mono" href="${hrefFor(p)}">${p.code}</a> ${e ? statusBadge(app, e.status) : pill(t('status.empty'), 'neutral')}</li>`; })}</ul>` }) : '';
  if (mode === 'plan') return html`${toggle}<p class="muted small">${t('topo.planNote', { n: i18n.num(located.length) })}</p>${planSvg(app, site, located, at, sel)}${selBody}`;
  return html`${toggle}<p class="warn-note">${icon('alert-triangle', 14)}${t('topo.schematicNote')}</p>
  <div class="loc-zones">${roots.map((z) => {
    const ids = at.get(z.id) || [];
    const tables = kids(z.id);
    return html`<section class="card loc-zone"><div class="card-head"><h2>${icon(z.kind === 'building' ? 'home' : 'layers', 16)}${z.name}</h2><span class="muted small">${t(`topo.locKinds.${z.kind}`)} · ${i18n.num(ids.length + tables.length)}</span></div>
      ${ids.length ? html`<div class="loc-items">${ids.map((id) => { const p = repo.get('positions', id); const e = H.currentEquipment(repo, id); return html`<a class="loc-chip s-${e?.status || 'none'}" href="${hrefFor(p)}">${p.code.replace(`${site.code}-`, '')}</a>`; })}</div>` : ''}
      ${tables.length ? html`<div class="loc-grid">${tables.map(cell)}</div>` : ''}</section>`;
  })}</div>${selBody}`;
}

// ---- Plan: real outlines from an imported DXF layout (drawing units, y axis flipped) ----
function planSvg(app, site, located, at, sel) {
  const { repo, t } = app;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of located) for (const [x, y] of l.shape) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const w = Math.max(x1 - x0, 1e-6), h = Math.max(y1 - y0, 1e-6), pad = Math.max(w, h) * 0.02;
  const f = (v) => Math.round(v * 100) / 100;
  const pts = (shape) => shape.map(([x, y]) => `${f(x - x0 + pad)},${f(y1 - y + pad)}`).join(' ');
  const tables = located.filter((l) => l.kind !== 'zone');
  const sizes = tables.map((l) => { const xs = l.shape.map((p) => p[0]), ys = l.shape.map((p) => p[1]); return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); }).sort((a, b) => a - b);
  const fs = f(Math.max((sizes[Math.floor(sizes.length / 2)] || 1) * 0.35, 1e-3));
  const showLabels = tables.length <= 600;
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const parts = [];
  for (const z of located.filter((l) => l.kind === 'zone')) {
    parts.push(`<polygon class="pz" points="${pts(z.shape)}"/>`);
    const top = Math.max(...z.shape.map((p) => p[1]));
    const zfs = f(Math.max(fs * 1.6, Math.max(w, h) * 0.018));
    parts.push(`<text class="pzl" x="${f(Math.min(...z.shape.map((p) => p[0])) - x0 + pad + zfs * 0.4)}" y="${f(y1 - top + pad + zfs * 1.2)}" font-size="${zfs}">${esc(z.name)}</text>`);
  }
  for (const l of tables) {
    const ids = at.get(l.id) || [];
    const st = worst(repo, ids) || 'none';
    const label = l.code.replace(`${site.code}-`, '');
    parts.push(`<a href="#/sites/${esc(site.id)}?tab=topology&amp;view=physical&amp;loc=${esc(l.id)}" aria-label="${esc(`${l.name} · ${label}`)}"><title>${esc(`${label} · ${ids.length}`)}</title><polygon class="pt s-${esc(st)}${sel?.id === l.id ? ' sel' : ''}" points="${pts(l.shape)}"/>`
      + (showLabels ? `<text x="${f(l.x - x0 + pad)}" y="${f(y1 - l.y + pad)}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle">${esc(label)}</text>` : '') + '</a>');
  }
  return html`<figure class="plan" aria-label="${t('topo.plan')}">${raw(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(w + 2 * pad)} ${f(h + 2 * pad)}" role="img">${parts.join('')}</svg>`)}</figure>`;
}

// ---- Electrical: grid point ← meter ← transformer ← inverters ← MPPT ← strings ----
function eNode(app, p, depth = 0) {
  const { repo, t } = app;
  const feeders = incoming(repo, p.id).filter((c) => c.kind !== 'comm').map((c) => ({ c, p: repo.get('positions', c.fromId) })).filter((x) => x.p)
    .sort((a, b) => a.p.code.localeCompare(b.p.code, undefined, { numeric: true }));
  const mppts = p.kind === 'inverter' ? H.childrenOf(repo, p.id).filter((k) => k.kind === 'mppt') : [];
  const kids = [...feeders.map((x) => ({ p: x.p, kind: x.c.kind })), ...mppts.map((m) => ({ p: m, kind: 'internal' }))];
  const eq = H.currentEquipment(repo, p.id);
  return html`<div class="tree-row">${kids.length ? toggle(p.id) : html`<span class="tree-spacer"></span>`}${icon(KIND_ICON[p.kind] || 'cpu', 14)}<a class="mono" href="${hrefFor(p)}${p.kind === 'site' ? '' : '?tab=topology'}">${p.code}</a>
    ${kids.length ? html`<span class="muted small">${t('topo.feeders', { n: kids.length })}</span>` : ''}${eq ? statusBadge(app, eq.status) : ''}</div>
    ${kids.length && open.has(p.id) ? html`<ul class="tree">${kids.slice(0, 120).map((k) => html`<li><span class="conn-kind k-${k.kind}">${t(`topo.kinds.${k.kind}`)}</span>${eNode(app, k.p, depth + 1)}</li>`)}</ul>` : ''}`;
}

export function plantTopology(app, site, query) {
  const { t } = app;
  const view = ['hierarchy', 'physical', 'electrical'].includes(query.view) ? query.view : 'hierarchy';
  const sub = html`<div class="chips" role="group" aria-label="${t('topo.views')}">${['hierarchy', 'physical', 'electrical'].map((v) => html`<a class="chip-link" href="#/sites/${site.id}?tab=topology&view=${v}" aria-current="${v === view ? 'page' : 'false'}">${icon(v === 'hierarchy' ? 'layers' : v === 'physical' ? 'map-pin' : 'zap', 14)}${t(`topo.view.${v}`)}</a>`)}</div>`;
  const builder = app.can('editRecords') ? html`<div class="btn-row" style="margin-top:0"><button class="btn btn-sm" type="button" data-action="topoAdd" data-id="${site.id}" data-kind="block">${icon('plus', 14)}${t('topo.addBlock')}</button><button class="btn btn-sm" type="button" data-action="topoAdd" data-id="${site.id}" data-kind="device">${icon('plus', 14)}${t('topo.addDevice')}</button></div>` : '';
  if (!open.has(site.id)) open.add(site.id);
  let body;
  if (view === 'physical') body = physical(app, site, query);
  else if (view === 'electrical') body = html`<p class="muted small">${t('topo.electricalHelp')}</p><section class="card"><ul class="tree root"><li>${eNode(app, site)}</li></ul></section>`;
  else body = html`${builder}<section class="card"><ul class="tree root"><li>${node(app, site, 0)}</li></ul></section>`;
  return html`${sub}${body}`;
}

// ---- Position profile: location, electrical path, connections ----
export function positionTopology(app, p) {
  const { repo, t, i18n } = app;
  const edit = app.can('editRecords');
  const link = locationLink(repo, p.id);
  const lp = link ? locationPath(repo, link.locationId) : [];
  const locHist = repo.where('positionLocations', (l) => l.positionId === p.id).sort((a, b) => b.from.localeCompare(a.from));
  const locCard = card({ title: t('topo.location'), icon: 'map-pin', actions: edit ? html`<button class="btn btn-sm" type="button" data-action="topoLocate" data-id="${p.id}">${icon('pencil', 14)}${t('topo.setLocation')}</button>` : '', body: html`
    ${link ? html`<p><strong>${lp.map((l) => l.name).join(' › ')}</strong> <span class="mono muted small">${lp.at(-1)?.code}</span>${link.slot ? html` · ${t('topo.slot')} <span class="mono">${link.slot}</span>` : ''}</p>` : html`<p class="muted">${t('topo.noLocation')}</p>`}
    ${locHist.length > 1 ? html`<ul class="plain-list small">${locHist.slice(1).map((h) => html`<li class="muted">${repo.get('locations', h.locationId)?.code} · ${i18n.date(h.from)} – ${i18n.date(h.to)}${h.endReason ? ` · ${h.endReason}` : ''}</li>`)}</ul>` : ''}` });
  const path = upstreamPath(repo, p.id);
  const pathCard = card({ title: t('topo.path'), icon: 'zap', body: path.length ? html`<ol class="path">${path.map((s) => html`<li><span class="conn-kind k-${s.via}">${t(`topo.kinds.${s.via}`)}</span><a class="mono" href="${hrefFor(s.position)}">${s.position.code}</a>${s.slot ? html` <span class="muted small">${t('topo.seriesSlot', { n: s.slot, of: s.of })}</span>` : ''}</li>`)}</ol>` : html`<p class="muted">${t('topo.noPath')}</p>` });
  const all = repo.where('connections', (c) => c.fromId === p.id || c.toId === p.id).sort((a, b) => (a.to ? 1 : 0) - (b.to ? 1 : 0) || b.from.localeCompare(a.from));
  const rows = all.map((c) => {
    const other = repo.get('positions', c.fromId === p.id ? c.toId : c.fromId);
    return html`<tr class="${c.to ? 'ended' : ''}"><td><span class="conn-kind k-${c.kind}">${t(`topo.kinds.${c.kind}`)}</span></td><td>${c.fromId === p.id ? '→' : '←'} <a class="mono" href="${hrefFor(other)}">${other?.code}</a></td>
      <td class="mono small">${[c.fromPort, c.toPort].filter(Boolean).join(' → ') || '—'}</td><td class="nowrap small">${i18n.date(c.from)}${c.to ? ` – ${i18n.date(c.to)}` : ''}</td>
      <td class="small">${c.to ? c.endReason || '' : c.reason || ''}<br><span class="muted">${userName(app, c.updatedBy)}</span></td>
      <td class="nowrap">${connDocs(app, c)}${!c.to && edit ? html`<button class="btn btn-sm btn-ghost" type="button" data-action="topoDisconnect" data-id="${c.id}">${t('topo.disconnect')}</button>` : c.to ? pill(t('topo.ended'), 'neutral') : ''}</td></tr>`;
  });
  const conCard = card({ title: t('topo.connections'), icon: 'arrow-right-left', actions: edit ? html`<button class="btn btn-sm" type="button" data-action="topoConnect" data-id="${p.id}">${icon('plus', 14)}${t('topo.connect')}</button>` : '', body: all.length
    ? html`<div class="table-wrap"><table class="dt conns"><thead><tr><th>${t('common.type')}</th><th>${t('topo.with')}</th><th>${t('topo.ports')}</th><th>${t('topo.period')}</th><th>${t('common.reason')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
    : html`<p class="muted">${t('topo.noConnections')}</p>` });
  const add = edit && ALLOWED_CHILDREN[p.kind] ? html`<div class="btn-row" style="margin-top:0">${p.kind === 'inverter' && !H.childrenOf(repo, p.id).length ? html`<button class="btn btn-sm btn-primary" type="button" data-action="topoBulk" data-id="${p.id}">${icon('plus', 14)}${t('topo.addDc')}</button>` : ''}</div>` : '';
  return html`${add}<div class="grid-2">${locCard}${pathCard}</div>${conCard}`;
}

// Documents on a connection (V2.14): count + link to the library filtered to it.
function connDocs(app, c) {
  const n = visibleDocs(docsOf(app.repo, 'connection', c.id), app.user).length;
  return html`<a class="btn btn-sm btn-ghost" href="#/documents?owner=connection:${c.id}" title="${app.t('docs.title')}" aria-label="${app.t('docs.title')} (${n})">${icon('file-text', 14)}${n || ''}</a>`;
}

// ---- Actions (registered globally through app.extraActions) ----
export const topoActions = {
  topoToggle(app, el) { const id = el.dataset.id; if (open.has(id)) open.delete(id); else open.add(id); app.renderMain(); },
  async topoAdd(app, el) {
    const { t, repo, i18n } = app;
    const parent = repo.get('positions', el.dataset.id);
    const kind = el.dataset.kind;
    const fields = [{ name: 'name', label: t('common.name'), required: true, value: kind === 'block' ? t('topo.newBlockName') : '' }, { name: 'code', label: t('common.code'), help: t('topo.codeHelp') }];
    if (kind === 'device') fields.unshift({ name: 'typeId', label: t('common.type'), type: 'select', required: true, placeholder: t('common.choose'), options: repo.where('equipmentTypes', (x) => x.positionKind === 'device').map((x) => ({ value: x.id, label: typeName(x, i18n.lang) })) });
    if (kind === 'inverter') fields.push({ name: 'ratedKw', label: `${t('profile.ratedKw')} (kW)`, type: 'number' });
    const v = await app.form({ title: t(`topo.add.${kind}`), fields });
    if (!v) return;
    const r = app.run('position.create', { parentId: parent.id, kind, ...v, code: v.code || undefined });
    if (r.ok) { app.toast(t('topo.created')); open.add(parent.id); }
  },
  async topoBulk(app, el) {
    const { t } = app;
    const v = await app.form({ title: t('topo.addDc'), body: html`<p class="muted small">${t('topo.bulkHelp')}</p>`, fields: [
      { name: 'mppts', label: t('topo.mppts'), type: 'number', required: true, value: '2' },
      { name: 'stringsPerMppt', label: t('topo.stringsPerMppt'), type: 'number', required: true, value: '2' },
      { name: 'modulesPerString', label: t('topo.modulesPerString'), type: 'number', required: true, value: '22' },
    ] });
    if (!v) return;
    const r = app.run('position.bulkDc', { inverterId: el.dataset.id, mppts: Number(v.mppts), stringsPerMppt: Number(v.stringsPerMppt), modulesPerString: Number(v.modulesPerString) });
    if (r.ok) app.toast(t('topo.bulkDone', { strings: r.result.strings, modules: r.result.modules }));
  },
  async topoLocate(app, el) {
    const { t, repo } = app;
    const p = repo.get('positions', el.dataset.id);
    const site = H.siteOf(repo, p.id);
    const cur = locationLink(repo, p.id);
    const locs = repo.where('locations', (l) => l.siteId === site.id).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    const v = await app.form({ title: t('topo.setLocation'), fields: [
      { name: 'locationId', label: t('topo.location'), type: 'select', required: true, value: cur?.locationId || '', placeholder: t('common.choose'), options: locs.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })) },
      { name: 'slot', label: t('topo.slot'), value: cur?.slot || '' },
      ...(cur ? [{ name: 'reason', label: t('common.reason'), type: 'textarea', required: true }] : []),
    ] });
    if (v && app.run('position.setLocation', { positionId: p.id, ...v }).ok) app.toast(t('topo.saved'));
  },
  async topoConnect(app, el) {
    const { t, repo } = app;
    const p = repo.get('positions', el.dataset.id);
    const site = H.siteOf(repo, p.id);
    const targets = H.subtree(repo, site.id).filter((x) => x.id !== p.id && ['site', 'inverter', 'mppt', 'device'].includes(x.kind)).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    const v = await app.form({ title: t('topo.connect'), body: html`<p class="muted small">${t('topo.connectHelp', { code: p.code })}</p>`, fields: [
      { name: 'kind', label: t('common.type'), type: 'select', required: true, value: p.kind === 'string' ? 'dc' : 'ac', options: CONNECTION_KINDS.map((k) => ({ value: k, label: t(`topo.kinds.${k}`) })) },
      { name: 'toId', label: t('topo.to'), type: 'select', required: true, placeholder: t('common.choose'), options: targets.map((x) => ({ value: x.id, label: x.code })) },
      { name: 'fromPort', label: t('topo.fromPort') }, { name: 'toPort', label: t('topo.toPort') },
      { name: 'reason', label: t('common.reason'), type: 'textarea', required: true },
    ] });
    if (v && app.run('connection.create', { fromId: p.id, ...v }).ok) app.toast(t('topo.saved'));
  },
  async topoDisconnect(app, el) {
    const { t } = app;
    const v = await app.form({ title: t('topo.disconnect'), danger: true, submitLabel: t('topo.disconnect'), body: html`<p class="muted small">${t('topo.disconnectHelp')}</p>`, fields: [{ name: 'reason', label: t('common.reason'), type: 'textarea', required: true }] });
    if (v && app.run('connection.end', { connectionId: el.dataset.id, reason: v.reason }).ok) app.toast(t('topo.saved'));
  },
};
