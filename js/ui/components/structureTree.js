import { html } from '../html.js';
import { icon } from '../icons.js';
import * as H from '../../domain/hierarchy.js';
import { statusBadge } from './badge.js';

// Plant structure explorer: site > block > inverter > MPPT/string > panel. Children are built when a node is opened,
// so a plant with thousands of panels stays fast. An MPPT with a single string is shown as one line (MPPT › string).
const kidsOf = (repo, id) => H.childrenOf(repo, id);
const sole = (repo, p) => { if (p.kind !== 'mppt') return null; const k = kidsOf(repo, p.id); return k.length === 1 && k[0].kind === 'string' ? k[0] : null; };

function meta(app, p, src) {
  const { repo, t, i18n } = app;
  if (p.kind === 'module') {
    const e = H.currentEquipment(repo, p.id), m = e && repo.get('models', e.modelId);
    return html`${e ? html`<span class="muted small mono">${e.serial}</span>` : ''}${m?.wp ? html`<span class="muted small">${i18n.num(m.wp)} Wp</span>` : ''}`;
  }
  const c = H.countByKind(repo, src.id);
  if (p.kind === 'site') return html`<span class="muted small">${t('tree.blocks', { n: i18n.num(c.block) })} · ${t('tree.inverters', { n: i18n.num(c.inverter) })}</span>`;
  if (p.kind === 'block') return html`<span class="muted small">${t('tree.inverters', { n: i18n.num(c.inverter) })}${c.module ? html` · ${t('tree.panels', { n: i18n.num(c.module) })}` : ''}</span>`;
  if (p.kind === 'inverter' && !c.module) return html`<span class="muted small">${t('tree.notTracked')}</span>`;
  return c.module ? html`<span class="muted small">${t('tree.panels', { n: i18n.num(c.module) })}</span>` : '';
}

// Short code inside its parent: SK01-A-INV01-S01-07 under SK01-A-INV01-S01 reads as 07 (full code in the tooltip).
const short = (code, parentCode) => (parentCode && String(code).startsWith(`${parentCode}-`) ? String(code).slice(parentCode.length + 1) : code);

function node(app, p) {
  const { repo, t } = app;
  const s = sole(repo, p);
  const src = s || p; // whose children are shown when opened
  const has = kidsOf(repo, src.id).length > 0;
  const e = ['inverter', 'module'].includes(p.kind) ? H.currentEquipment(repo, p.id) : null;
  const parentCode = ['site', 'block'].includes(p.kind) ? '' : repo.get('positions', p.parentId)?.code;
  const label = html`<a class="mono" href="#/positions/${p.id}" title="${p.code}">${short(p.code, parentCode)}</a>${s ? html` <span class="muted">›</span> <a class="mono" href="#/positions/${s.id}" title="${s.code}">${short(s.code, parentCode)}</a>` : ''}`;
  return html`<li class="tree-node tree-${p.kind}" data-id="${p.id}" data-src="${src.id}"><div class="tree-row">
    ${has ? html`<button class="tree-btn" type="button" data-action="treeToggle" aria-expanded="false" aria-label="${t('tree.toggle', { name: p.code })}">${icon('chevron-right', 16)}</button>` : html`<span class="tree-btn tree-gap"></span>`}
    <span class="badge badge-info tree-kind">${t(`kind.${p.kind}`)}</span>${label}${p.kind !== 'module' && p.name && p.name !== p.code ? html`<span class="tree-name">${p.name}</span>` : ''}${meta(app, p, src)}${e ? statusBadge(app, e.status) : ''}</div></li>`;
}

export const treeList = (app, parentId) => html`<ul class="tree">${kidsOf(app.repo, parentId).map((p) => node(app, p))}</ul>`;

export function structureTree(app, rootId) {
  const roots = rootId ? kidsOf(app.repo, rootId) : app.repo.all('positions').filter((p) => p.kind === 'site').sort((a, b) => String(a.code).localeCompare(String(b.code)));
  return html`<div class="tree-root" data-tree>${html`<ul class="tree">${roots.map((p) => node(app, p))}</ul>`}</div>`;
}

export const treeActions = {
  treeToggle(app, btn) {
    const li = btn.closest('li');
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    li.classList.toggle('is-open', open);
    let ul = li.querySelector(':scope > ul');
    if (open && !ul) { const holder = document.createElement('div'); holder.innerHTML = String(treeList(app, li.dataset.src)); ul = holder.firstElementChild; li.appendChild(ul); }
    if (ul) ul.hidden = !open;
  },
};
