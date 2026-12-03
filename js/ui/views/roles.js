import { html } from '../html.js';
import { icon } from '../icons.js';
import { CAPABILITIES, ROLE_IDS, DEFAULT_ROLES } from '../../domain/permissions.js';

export const title = (app) => app.t('nav.roles');

// Permission matrix: capabilities (rows, grouped by module) × roles (columns).
export function render(app) {
  const { t, repo } = app;
  const roles = app.settings().roles || DEFAULT_ROLES;
  const edit = app.can('manageRoles');
  const count = (r) => repo.where('users', (u) => u.active && u.role === r).length;
  const head = html`<tr><th scope="col">${t('perm.capability')}</th>${ROLE_IDS.map((r) => html`<th scope="col" class="role-col">${t(`role.${r}`)}<br><span class="muted small">${t('perm.users', { n: count(r) })}</span></th>`)}</tr>`;
  const body = Object.entries(CAPABILITIES).map(([mod, caps]) => html`<tr class="group"><th colspan="${ROLE_IDS.length + 1}" scope="colgroup">${t(`perm.modules.${mod}`)}</th></tr>${caps.map((c) => html`<tr><th scope="row">${t(`perm.caps.${c}`)}</th>${ROLE_IDS.map((r) => {
    const on = roles[r]?.caps.includes(c);
    const locked = !edit || roles[r]?.locked;
    return html`<td class="cell-check"><input type="checkbox" id="rc-${r}-${c}" data-change="roleCap" data-role="${r}" data-cap="${c}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''} aria-label="${t(`role.${r}`)}: ${t(`perm.caps.${c}`)}"></td>`;
  })}</tr>`)}`);
  return html`<nav class="crumbs" aria-label="${t('common.breadcrumb')}"><a href="#/employees">${t('nav.employees')}</a>${icon('chevron-right', 12)}<span aria-current="page">${t('nav.roles')}</span></nav>
  <div class="page-head"><div><h1>${t('nav.roles')}</h1><div class="sub">${t(edit ? 'perm.sub' : 'perm.subReadOnly')}</div></div></div>
  <section class="card flush"><div class="table-wrap"><table class="dt perm matrix"><thead>${head}</thead><tbody>${body}</tbody></table></div></section>`;
}

export const actions = {
  roleCap(app, el) {
    const r = app.run('role.setCap', { roleId: el.dataset.role, cap: el.dataset.cap, granted: el.checked });
    if (r.ok) app.toast(app.t('perm.saved'));
    else app.renderMain();
  },
};
