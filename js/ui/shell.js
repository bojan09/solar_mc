import { html } from './html.js';
import { icon } from './icons.js';
import { compile, matchRoute } from './router.js';
import { ROUTES, NAV, BOTTOM } from './routes.js';
import { toast, formDialog, confirmDialog } from './overlay.js';
import { prefs } from './prefs.js';

export function startShell(app) {
  const compiled = compile(ROUTES);
  const root = document.getElementById('app');
  let current = null;

  app.toast = toast;
  app.form = (opts) => formDialog(app, opts);
  app.confirm = (opts) => confirmDialog(app, opts);
  app.navigate = (hash) => { if (location.hash === hash) renderMain(); else location.hash = hash; };

  function applyTheme() {
    const saved = prefs.get('theme');
    const theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  }

  const closeMenus = () => {
    root.querySelectorAll('.menu-pop').forEach((p) => { p.hidden = true; });
    root.querySelectorAll('[data-action="toggleMenu"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };
  const closeNav = () => root.querySelector('.app')?.setAttribute('data-nav-open', 'false');

  function renderShell() {
    document.documentElement.lang = app.i18n.lang;
    root.innerHTML = String(shellHtml(app));
    current = null;
    renderMain();
  }

  function renderMain() {
    const m = matchRoute(compiled, location.hash);
    const key = JSON.stringify([m.route.path, m.params, m.query]);
    const sameRoute = current?.key === key;
    current = { ...m, key, view: m.route.view };
    const main = document.getElementById('main');
    const active = document.activeElement;
    const focusId = active && active.id && main.contains(active) ? active.id : null;
    const sel = focusId && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    let out;
    try {
      out = current.view.render(app, m.params, m.query);
    } catch (err) {
      console.error(err);
      out = html`<div class="empty-state" role="alert">${app.t('err.render')}</div>`;
    }
    main.innerHTML = String(out);
    const title = current.view.title ? current.view.title(app, m.params, m.query) : '';
    document.title = title ? `${title} · SolarOps` : 'SolarOps';
    root.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === m.route.nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (focusId && document.getElementById(focusId)) {
      const el = document.getElementById(focusId);
      el.focus();
      if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch { /* not a text input */ } }
    } else if (!sameRoute) {
      main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    closeNav();
  }
  app.renderMain = renderMain;
  app.renderShell = renderShell;

  const actions = {
    skip: () => document.getElementById('main').focus(),
    openNav: () => root.querySelector('.app').setAttribute('data-nav-open', 'true'),
    closeNav,
    toggleMenu(_, el) {
      const pop = document.getElementById(`menu-${el.dataset.menu}`);
      const open = pop.hidden;
      closeMenus();
      pop.hidden = !open;
      el.setAttribute('aria-expanded', String(open));
    },
    setLang(_, el) { app.i18n.setLang(el.dataset.lang); prefs.set('lang', el.dataset.lang); renderShell(); },
    setTheme(_, el) { prefs.set('theme', el.dataset.theme); applyTheme(); renderShell(); },
    setUser(_, el) {
      prefs.set('userId', el.dataset.user);
      renderShell();
      toast(app.t('user.switched', { name: app.user.name }));
    },
    async resetData() {
      closeMenus();
      const ok = await app.confirm({ title: app.t('user.reset'), body: app.t('user.resetConfirm'), confirmLabel: app.t('user.reset'), danger: true });
      if (!ok) return;
      await app.reseed();
      renderShell();
      toast(app.t('user.resetDone'));
    },
    tsort(_, el) {
      const s = app.tableState(el.dataset.table);
      if (s.sort === el.dataset.key) s.dir = s.dir === 'asc' ? 'desc' : 'asc';
      else { s.sort = el.dataset.key; s.dir = 'asc'; }
      renderMain();
    },
    tpage(_, el) { app.tableState(el.dataset.table).page = Number(el.dataset.page); renderMain(); },
  };
  const inputs = {
    tsearch(_, el) { const s = app.tableState(el.dataset.table); s.q = el.value; s.page = 1; renderMain(); },
  };
  const submits = {
    search(_, form) {
      const q = form.elements.q.value.trim();
      if (q) app.navigate(`#/search?q=${encodeURIComponent(q)}`);
    },
  };
  const find = (table, name) => current?.view.actions?.[name] || table[name] || app.extraActions?.[name];

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !root.contains(el)) {
      if (!e.target.closest('.menu')) closeMenus();
      return;
    }
    const fn = find(actions, el.dataset.action);
    if (fn) { e.preventDefault(); fn(app, el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el || !root.contains(el)) return;
    const fn = find(inputs, el.dataset.change);
    if (fn) fn(app, el, e);
  });
  let debounce;
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (!el || !root.contains(el)) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => { const fn = find(inputs, el.dataset.input); if (fn) fn(app, el, e); }, 200);
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-submit]');
    if (!form || !root.contains(form)) return;
    e.preventDefault();
    const fn = find(submits, form.dataset.submit);
    if (fn) fn(app, form, e);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenus(); closeNav(); } });
  window.addEventListener('hashchange', renderMain);
  app.bus.on('change', () => renderMain());

  applyTheme();
  renderShell();
}

function shellHtml(app) {
  const { t } = app;
  const u = app.user;
  const initials = u.name.split(' ').map((s) => s[0]).join('').slice(0, 2);
  const theme = document.documentElement.dataset.theme;
  return html`<div class="app" data-nav-open="false">
  <button class="skip-link" type="button" data-action="skip">${t('nav.skip')}</button>
  <aside class="sidebar" aria-label="${t('nav.main')}">
    <div class="brand">${icon('sun', 26, 'logo')}<span>SolarOps</span></div>
    <nav>${NAV.map((g) => html`<div class="nav-group"><div class="nav-group-label">${t(`nav.group.${g.group}`)}</div>${g.items.map((it) =>
      html`<a class="nav-item" href="${it.href}" data-nav="${it.key}">${icon(it.icon, 18)}<span>${t(`nav.${it.key}`)}</span></a>`)}</div>`)}</nav>
    <div class="sidebar-foot">SolarOps V1 · ${t('app.prototype')}</div>
  </aside>
  <div class="scrim" data-action="closeNav"></div>
  <div class="main-col">
    <header class="topbar">
      <button class="btn btn-ghost btn-icon menu-btn" type="button" data-action="openNav" aria-label="${t('nav.open')}">${icon('menu', 20)}</button>
      <form class="search" role="search" data-submit="search">
        <label class="sr-only" for="gsearch">${t('common.globalSearch')}</label>${icon('search', 16)}
        <input id="gsearch" name="q" type="search" placeholder="${t('common.globalSearch')}" autocomplete="off">
      </form>
      <span class="chip hide-sm" title="${t('app.syntheticHelp')}">${icon('database', 14)}${t('app.synthetic')}</span>
      ${simChip(app)}
      <span class="spacer"></span>
      <div class="menu">
        <button class="btn btn-ghost btn-icon" type="button" data-action="toggleMenu" data-menu="prefs" aria-haspopup="menu" aria-expanded="false" aria-label="${t('prefs.title')}">${icon('globe', 20)}</button>
        <div class="menu-pop" id="menu-prefs" role="menu" hidden>
          <div class="lbl">${t('prefs.language')}</div>
          ${['mk', 'en'].map((l) => html`<button class="mi" type="button" role="menuitemradio" aria-checked="${app.i18n.lang === l}" data-action="setLang" data-lang="${l}">${t(`lang.${l}`)}</button>`)}
          <hr><div class="lbl">${t('prefs.theme')}</div>
          ${[['light', 'sun'], ['dark', 'moon'], ['sunlight', 'contrast']].map(([th, ic]) =>
            html`<button class="mi" type="button" role="menuitemradio" aria-checked="${theme === th}" data-action="setTheme" data-theme="${th}">${icon(ic, 16)}${t(`theme.${th}`)}</button>`)}
        </div>
      </div>
      <div class="menu">
        <button class="userbtn" type="button" data-action="toggleMenu" data-menu="user" aria-haspopup="menu" aria-expanded="false" aria-label="${u.name}">
          <span class="avatar" aria-hidden="true">${initials}</span><span class="who"><span>${u.name}</span><small>${t(`role.${u.role}`)}</small></span>${icon('chevron-down', 14)}
        </button>
        <div class="menu-pop" id="menu-user" role="menu" hidden>
          <div class="lbl">${t('user.switch')}</div>
          ${app.repo.all('users').filter((x) => x.active).map((x) =>
            html`<button class="mi" type="button" role="menuitemradio" aria-checked="${x.id === u.id}" data-action="setUser" data-user="${x.id}">${icon('user', 16)}<span>${x.name} <small class="muted">· ${t(`role.${x.role}`)}</small></span></button>`)}
          <hr><button class="mi" type="button" data-action="resetData">${icon('rotate-ccw', 16)}${t('user.reset')}</button>
        </div>
      </div>
    </header>
    <main id="main" class="main" tabindex="-1"></main>
  </div>
  <nav class="bottomnav" aria-label="${t('nav.mobile')}">${BOTTOM.map((b) => (b.action
    ? html`<button type="button" data-action="${b.action}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></button>`
    : html`<a href="${b.href}" data-nav="${b.nav || b.key}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></a>`))}</nav>
</div>`;
}

// Visible everywhere while a simulated date is active, so nobody mistakes it for the real date.
function simChip(app) {
  const sim = app.repo.get('meta', 'simToday')?.value;
  return sim ? html`<a class="chip warn" href="#/maintenance" title="${app.t('pm.simHelp')}">${icon('calendar', 14)}${app.t('app.simulated', { date: app.i18n.date(sim) })}</a>` : '';
}
