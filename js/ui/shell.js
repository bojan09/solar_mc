import { logoMark } from './logo.js';
import { initPlantMaps } from './plantMap.js';
import { isStaleError, recoverFromStaleFiles } from '../core/staleRecovery.js';
import { DEMO_PIN } from '../domain/auth.js';
import { labelTables, foldCards, foldActions } from './phone.js';
import { tabsLabels } from './components/tabs.js';
import { html } from './html.js';
import { icon } from './icons.js';
import { compile, matchRoute, access } from './router.js';
import { loginHtml } from './login.js';
import { session } from './session.js';
import { PIN_RE } from '../domain/auth.js';
import { rules } from '../core/validate.js';
import { applyContextHelp } from './contextHelp.js';
import { updateNewsDot } from './views/news.js';
import { trainingBannerHtml, trainingPanelHtml, updateTrainingPanel } from './trainingPanel.js';
import { ROUTES, NAV, NAV5, FIELD_KEYS, BOTTOM, BOTTOM_FIELD, FIELD_NAV } from './routes.js';
import { adminItems } from './views/adminHub.js';
import { isFieldRole } from '../domain/workbench.js';
import { toast, formDialog, confirmDialog } from './overlay.js';
import { prefs } from './prefs.js';
import { bell } from './components/bell.js';

// Sidebar groups fold: the everyday ones start open, the rest on demand; the group of the current page is always open.
const NAV_DEFAULT_OPEN = []; // V5: areas start folded; the area of the current page opens by itself
const railOn = () => prefs.get('navRail') === true;
function navHtml(app, field) {
  const { t } = app;
  const ok = (it) => it && (!it.cap || app.can(it.cap)) && (field ? FIELD_KEYS.includes(it.key) && it.key !== 'myWork' : !it.fieldOnly);
  const link = (it, top = false) => { const label = t(`nav.${it.key}`); return html`<a class="nav-item${top ? ' nav-top' : ''}" href="${it.href}" data-nav="${it.nav || it.key}" title="${label}">${icon(it.icon, 18)}<span>${label}</span></a>`; };
  return NAV5.map((g) => {
    if (!g.items) return field ? link({ key: 'myWork', href: '#/my', icon: 'clipboard-check' }, true) : link(g, true);
    const items = g.items.filter(ok);
    if (!items.length) return '';
    const open = navOpen(g.key), label = t(`nav.${g.key}`);
    return html`<div class="nav-group" data-group="${g.key}"><button class="nav-group-label nav-top" type="button" data-action="navGroup" data-group="${g.key}" aria-expanded="${open}" title="${label}">${icon(g.icon, 18)}<span>${label}</span>${icon('chevron-right', 14)}</button><div class="nav-items" ${open ? '' : 'hidden'}>${items.map((it) => link(it))}</div></div>`;
  });
}
const navOpen = (g) => { const saved = prefs.get('navOpen'); return saved && g in saved ? !!saved[g] : NAV_DEFAULT_OPEN.includes(g); };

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
    const theme = saved || 'light'; // V5: light by default; dark and sunlight stay available in the language/theme menu
    document.documentElement.dataset.theme = theme;
  }

  const closeMenus = () => {
    root.querySelectorAll('.menu-pop').forEach((p) => { p.hidden = true; });
    root.querySelectorAll('[data-action="toggleMenu"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };
  const closeNav = () => root.querySelector('.app')?.setAttribute('data-nav-open', 'false');

  function renderShell(loginError = '') {
    document.documentElement.lang = app.i18n.lang;
    if (!app.user) {
      current = null;
      root.innerHTML = String(loginHtml(app, loginError));
      document.title = `${app.t('auth.title')} · SolarOps`;
      return;
    }
    root.innerHTML = String(shellHtml(app));
    current = null;
    renderMain();
  }

  const main_tabsLeft = () => document.querySelector('#main .tabs')?.scrollLeft || 0;

  function renderMain() {
    const t0 = performance.now();
    if (!app.user || !document.getElementById('main') || document.querySelector('.login')) { renderShell(); return; }
    const m = matchRoute(compiled, location.hash);
    const key = JSON.stringify([m.route.path, m.params, m.query]);
    const sameRoute = current?.key === key;
    const samePage = current?.m_path === m.route.path && JSON.stringify(current?.m_params) === JSON.stringify(m.params); // only tab/filter changed
    const tabsLeft = samePage ? main_tabsLeft() : 0;
    current = { ...m, key, view: m.route.view, m_path: m.route.path, m_params: m.params };
    const main = document.getElementById('main');
    const active = document.activeElement;
    const focusId = active && active.id && main.contains(active) ? active.id : null;
    const sel = focusId && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    tabsLabels.more = app.t('common.moreTabs');
    let out;
    try {
      out = access(m.route, app.user, (c) => app.can(c)) === 'forbidden' ? noAccess(app) : current.view.render(app, m.params, m.query);
    } catch (err) {
      console.error(err);
      if (isStaleError(err) && recoverFromStaleFiles()) return; // mixed old/new app files: reload once with fresh files
      out = html`<div class="empty-state" role="alert">${app.t('err.render')}</div>`;
    }
    main.innerHTML = String(out);
    try { initPlantMaps(app, main); } catch (e) { console.error(e); }
    const title = current.view.title ? current.view.title(app, m.params, m.query) : '';
    document.title = title ? `${title} · SolarOps` : 'SolarOps';
    labelTables(main); foldCards(main, m.route.path); foldActions(main, app.t);
    applyContextHelp(app, m.route.path);
    updateTrainingPanel(app);
    updateNewsDot(app);
    const navEls = [...root.querySelectorAll('[data-nav]')];
    const exact = navEls.find((a) => a.classList.contains('nav-item') && a.getAttribute('href') === location.hash);
    const pick = exact || navEls.find((a) => a.classList.contains('nav-item') && a.dataset.nav === m.route.nav);
    navEls.forEach((a) => {
      const on = a.closest('.sidebar') ? a === pick : a.dataset.nav === m.route.nav;
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (focusId && document.getElementById(focusId)) {
      const el = document.getElementById(focusId);
      el.focus();
      if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch { /* not a text input */ } }
    } else if (!sameRoute) {
      main.focus({ preventScroll: true });
      if (!samePage) window.scrollTo(0, 0); // switching a tab or filter on the same page keeps the reader where they were
    }
    // keep the tab strip where it was and make sure the active tab is visible
    main.querySelectorAll('.tabs').forEach((strip, i) => { if (samePage && i === 0) strip.scrollLeft = tabsLeft; const a = strip.querySelector('[aria-current="page"]'); if (a && (a.offsetLeft < strip.scrollLeft || a.offsetLeft + a.offsetWidth > strip.scrollLeft + strip.clientWidth)) strip.scrollLeft = a.offsetLeft - 16; });
    // Accordion: the area of the current page is open, plus any area the person opened themselves.
    const saved = prefs.get('navOpen') || {};
    root.querySelectorAll('.sidebar .nav-group').forEach((g) => {
      const items = g.querySelector('.nav-items');
      const open = saved[g.dataset.group] === true || !!items.querySelector('.nav-item[aria-current="page"]');
      items.hidden = !open;
      g.querySelector('.nav-group-label')?.setAttribute('aria-expanded', String(open));
    });
    closeNav();
    const ms = performance.now() - t0;
    app.metrics.render.push(ms); if (app.metrics.render.length > 300) app.metrics.render.shift();
    if (ms > 400) app.logEvent('slow', `render ${m.route.path} ${Math.round(ms)} ms`, { ms });
  }
  app.renderMain = renderMain;
  app.renderShell = renderShell;

  const actions = {
    navRail() { prefs.set('navRail', !railOn()); renderShell(); },
    navGroup(_, el) {
      const g = el.dataset.group, open = el.getAttribute('aria-expanded') !== 'true';
      el.setAttribute('aria-expanded', String(open));
      el.parentElement.querySelector('.nav-items').hidden = !open;
      prefs.set('navOpen', { ...(prefs.get('navOpen') || {}), [g]: open });
    },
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
    setTheme(_, el) { prefs.set('theme', el.dataset.theme); applyTheme(); renderShell(); },
    landScroll(_, el) {
      const target = document.getElementById(el.dataset.target);
      if (!target) return;
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      if (/^(INPUT|SELECT)$/.test(target.tagName)) target.focus({ preventScroll: true });
    },
    demoSignIn(_, el) { doLogin(el.dataset.user, DEMO_PIN); },
    setLang(_, el) { app.i18n.setLang(el.dataset.lang); prefs.set('lang', el.dataset.lang); renderShell(); },
    signOut() {
      closeMenus();
      if (app.sandbox) app.leaveSandbox();
      if (app.user) app.dispatcher.dispatch('auth.logout', {}, app.user);
      session.end();
      renderShell();
    },
    async changePin() {
      closeMenus();
      const { t } = app;
      const pinRule = rules.pattern(PIN_RE, 'invalid_pin_format');
      const v = await app.form({ title: t('auth.changePin'), submitLabel: t('common.save'), fields: [
        { name: 'current', label: t('auth.currentPin'), type: 'password', required: true },
        { name: 'next', label: t('auth.newPin'), type: 'password', required: true, rules: [pinRule], help: t('auth.pinHelp') },
        { name: 'confirm', label: t('auth.confirmPin'), type: 'password', required: true, rules: [pinRule] },
      ] });
      if (!v) return;
      if (v.next !== v.confirm) { toast(t('err.pin_mismatch'), 'err'); return; }
      if (app.run('auth.changePin', { current: v.current, next: v.next }).ok) toast(t('auth.pinChanged'));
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
    login(_, form) { doLogin(form.elements.userId.value, form.elements.pin.value.trim()); },
    search(_, form) {
      const q = form.elements.q.value.trim();
      if (q) app.navigate(`#/search?q=${encodeURIComponent(q)}`);
    },
  };
  // One sign-in path for the form and the demo account cards.
  function doLogin(userId, pin) {
      const { t } = app;
      const user = userId && app.repo.get('users', userId);
      if (!user || !pin) { renderShell(t('auth.missing')); return; }
      const wait = session.lockedFor(userId);
      if (wait) { renderShell(t('err.locked', { s: Math.ceil(wait / 1000) })); return; }
      const r = app.dispatcher.dispatch('auth.login', { pin }, user);
      if (!r.ok) {
        session.fail(userId);
        app.logEvent('auth_fail', 'sign-in failed', { user });
        const w = session.lockedFor(userId);
        renderShell(w ? t('err.locked', { s: Math.ceil(w / 1000) }) : t(`err.${r.error}`));
        const sel = document.getElementById('login-user');
        if (sel) sel.value = userId;
        document.getElementById('login-pin')?.focus();
        return;
      }
      session.clearFails(userId);
      session.start(userId);
      if (location.hash.startsWith('#/signin')) history.replaceState(null, '', '#/');
      renderShell();
      toast(t('auth.welcome', { name: user.name }));
  }
  const find = (table, name) => current?.view.actions?.[name] || table[name] || app.extraActions?.[name];

  document.addEventListener('click', (e) => {
    // V5 list template: a click anywhere on a table row opens its record (its data-href, else the row's first record link).
    const row = e.target.closest('table.dt tbody tr');
    if (row && root.contains(row) && !e.target.closest('a, button, input, select, textarea, label, summary, details') && !window.getSelection()?.toString()) {
      const href = row.dataset.href || row.querySelector('td a[href^="#/"]')?.getAttribute('href');
      if (href) { location.hash = href.replace(/^#/, ''); return; }
    }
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
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenus(); closeNav(); }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && document.getElementById('gsearch')) { e.preventDefault(); document.getElementById('gsearch').focus(); }
  });
  const net = () => { const c = document.getElementById('net-chip'); if (c) c.hidden = navigator.onLine; };
  window.addEventListener('online', () => { net(); toast(app.t('sys.backOnline')); });
  window.addEventListener('offline', () => { net(); toast(app.t('sys.nowOffline'), 'err'); });
  window.addEventListener('hashchange', renderMain);
  app.bus.on('change', () => {
    // The bell follows every change; it is left alone while its popover is open.
    const slot = document.getElementById('bell-slot');
    if (slot && app.user && document.getElementById('menu-notif')?.hidden) slot.outerHTML = String(bell(app));
    renderMain();
  });

  applyTheme();
  renderShell();
}

// Field roles (V2.11): one short group in work order, My work first.
function fieldNav(app) {
  const all = NAV.flatMap((g) => g.items);
  return [{ group: 'field', items: FIELD_NAV.map((k) => all.find((it) => it.key === k)).filter((it) => it && (!it.cap || app.can(it.cap))) }];
}

function shellHtml(app) {
  const { t } = app;
  const u = app.user;
  const field = isFieldRole(app.settings(), u.role);
  const initials = u.name.split(' ').map((s) => s[0]).join('').slice(0, 2);
  const theme = document.documentElement.dataset.theme;
  return html`<div class="app" data-nav-open="false" data-rail="${railOn()}">
  <button class="skip-link" type="button" data-action="skip">${t('nav.skip')}</button>
  <aside class="sidebar" aria-label="${t('nav.main')}">
    <div class="brand-row"><a class="brand" href="#/" aria-label="SolarOps — ${t('nav.dashboard')}">${logoMark(30)}<span>Solar<b>Ops</b></span></a><button class="btn btn-ghost btn-icon rail-btn" type="button" data-action="navRail" aria-label="${t(railOn() ? 'nav.expand' : 'nav.collapse')}" title="${t(railOn() ? 'nav.expand' : 'nav.collapse')}">${icon('panel-left', 18)}</button></div>
    <nav>${navHtml(app, field)}</nav>
    <div class="sidebar-foot">SolarOps V5.2 · ${t('app.prototype')}</div>
  </aside>
  <div class="scrim" data-action="closeNav"></div>
  <div class="main-col">
    ${trainingBannerHtml(app)}
    <header class="topbar">
      <button class="btn btn-ghost btn-icon menu-btn" type="button" data-action="openNav" aria-label="${t('nav.open')}">${icon('menu', 20)}</button>
      <form class="search" role="search" data-submit="search">
        <label class="sr-only" for="gsearch">${t('common.globalSearch')}</label>${icon('search', 16)}
        <input id="gsearch" name="q" type="search" placeholder="${t('common.globalSearch')}" autocomplete="off">
      </form>
      <span class="chip hide-sm" title="${t('app.syntheticHelp')}">${icon('database', 14)}${t('app.synthetic')}</span>
      ${simChip(app)}
      <span class="chip net-chip" id="net-chip" role="status" ${typeof navigator !== 'undefined' && navigator.onLine === false ? '' : 'hidden'}>${icon('circle-x', 14)}${t('sys.offlineChip')}</span>
      <span class="spacer"></span>
      ${bell(app)}
      <div class="menu">
        <button class="btn btn-ghost btn-icon" type="button" data-action="toggleMenu" data-menu="help" aria-haspopup="menu" aria-expanded="false" aria-label="${t('tour.help')}">${icon('circle-help', 20)}<span class="news-dot" id="news-dot" hidden></span></button>
        <div class="menu-pop" id="menu-help" role="menu" hidden>
          <div class="lbl">${t('tour.help')}</div>
          <div id="help-context"></div>
          <hr>
          <button class="mi" type="button" data-action="tourHere">${icon('play', 16)}${t('tour.thisPage')}</button>
          <a class="mi" href="#/kb">${icon('book-open', 16)}${t('kb.helpTitle')}</a>
          <a class="mi" href="#/academy">${icon('graduation-cap', 16)}${t('nav.academy')}</a>
          <a class="mi" href="#/news">${icon('megaphone', 16)}${t('news.title')}</a>
          <a class="mi" href="#/support">${icon('send', 16)}${t('sup.title')}</a>
          <a class="mi" href="#/tours">${icon('compass', 16)}${t('tour.all')}</a>
          <a class="mi" href="#/onboarding">${icon('graduation-cap', 16)}${t('onb.title')}</a>
        </div>
      </div>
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
          <div class="lbl">${u.email || ''}</div>
          ${adminItems(app).length ? html`<a class="mi" href="#/admin" data-nav="admin">${icon('sliders', 16)}${t('nav.admin')}</a><hr>` : ''}
          <a class="mi" href="#/onboarding">${icon('graduation-cap', 16)}${t('onb.title')}</a>
          <button class="mi" type="button" data-action="changePin">${icon('shield-check', 16)}${t('auth.changePin')}</button>
          <button class="mi" type="button" data-action="signOut">${icon('arrow-right-left', 16)}${t('auth.signOut')}</button>
          ${app.can('configure') && !app.sandbox ? html`<hr><button class="mi" type="button" data-action="resetData">${icon('rotate-ccw', 16)}${t('user.reset')}</button>` : ''}
        </div>
      </div>
    </header>
    <main id="main" class="main" tabindex="-1"></main>
  </div>
  ${trainingPanelHtml(app)}
  <nav class="bottomnav" aria-label="${t('nav.mobile')}">${(field ? BOTTOM_FIELD : BOTTOM).filter((b) => !b.cap || app.can(b.cap)).map((b) => (b.action
    ? html`<button type="button" data-action="${b.action}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></button>`
    : html`<a href="${b.href}" data-nav="${b.nav || b.key}">${icon(b.icon, 22)}<span>${t(`nav.${b.key}`)}</span></a>`))}</nav>
</div>`;
}

// Visible everywhere while a simulated date is active, so nobody mistakes it for the real date.
function simChip(app) {
  const sim = app.repo.get('meta', 'simToday')?.value;
  return sim ? html`<a class="chip warn" href="#/maintenance" title="${app.t('pm.simHelp')}">${icon('calendar', 14)}${app.t('app.simulated', { date: app.i18n.date(sim) })}</a>` : '';
}

function noAccess(app) {
  const { t } = app;
  return html`<div class="empty-state" role="alert">${icon('shield-check', 28)}<h1>${t('auth.noAccess')}</h1><p>${t('auth.noAccessBody', { role: t(`role.${app.user.role}`) })}</p><a class="btn" href="#/">${t('notfound.home')}</a></div>`;
}
