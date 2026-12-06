// Phone declutter (V4 UI pass). Pure presentation: no data or permissions change.
//  - tables get data-labels so CSS can show each row as a compact card instead of a sideways-scrolling table;
//  - on the dashboard, secondary cards start collapsed (the "needs attention" card stays open) and open on tap.
const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
const opened = new Set();
// the tab strip scrolls sideways, so its "More" list is placed in the viewport under its button
if (typeof document !== 'undefined') document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('tabs-more') || !d.open) return;
  const r = d.querySelector('summary').getBoundingClientRect(), pop = d.querySelector('.tabs-more-pop');
  const w = Math.max(200, pop.offsetWidth);
  pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
  pop.style.top = `${r.bottom + 4}px`;
}, true);
if (typeof window !== 'undefined') window.addEventListener('scroll', () => document.querySelectorAll('details.tabs-more[open]').forEach((d) => { d.open = false; }), { passive: true });
// one listener closes any open "More" menu when the person clicks elsewhere
if (typeof document !== 'undefined') document.addEventListener('click', (e) => document.querySelectorAll('details.act-more[open], details.tabs-more[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('.act-more-pop a, .act-more-pop button')) d.open = false; }));

// Page actions: the main action stays visible, the rest go into one "More" menu (overflow-menu pattern).
export function foldActions(root, t) {
  // Phone: the main action + "More". Wider screens: up to three visible actions, the rest in "More" (V5 detail template).
  const phone = isPhone();
  root.querySelectorAll('.page-head .page-actions').forEach((bar) => {
    const items = [...bar.children].filter((el) => el.matches('a.btn, button.btn') && !el.classList.contains('btn-icon'));
    const limit = phone ? 2 : 4;
    if (items.length <= limit) return;
    const primary = items.find((el) => el.classList.contains('btn-primary')) || items[0];
    const keepN = phone ? 1 : 3;
    const keep = [primary, ...items.filter((el) => el !== primary && !el.classList.contains('btn-danger'))].slice(0, keepN);
    const rest = items.filter((el) => !keep.includes(el));
    rest.sort((a, b) => (a.classList.contains('btn-danger') ? 1 : 0) - (b.classList.contains('btn-danger') ? 1 : 0));
    const more = document.createElement('details');
    more.className = 'act-more';
    more.innerHTML = `<summary class="btn" aria-label="${t('common.moreActions')}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>${t('common.moreActions')}</summary><div class="act-more-pop" role="menu"></div>`;
    const pop = more.querySelector('.act-more-pop');
    rest.forEach((el) => { el.classList.add('act-more-item'); pop.appendChild(el); });
    pop.addEventListener('click', (e) => { if (e.target.closest('a, button')) more.open = false; });
    bar.appendChild(more);
  });
}

export function labelTables(root) {
  root.querySelectorAll('table.dt').forEach((tb) => {
    const heads = [...tb.querySelectorAll('thead th')].map((th) => th.textContent.replace(/[⇅↑↓]/g, '').trim());
    tb.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (heads[i] && td.tagName === 'TD' && !td.dataset.label) td.dataset.label = heads[i]; }));
  });
}

export function foldCards(root, route) {
  if (!isPhone() || route !== '/') return;
  root.querySelectorAll('.card').forEach((card) => {
    if (card.classList.contains('attn-card') || card.closest('.attn-card') || card.querySelector('.kpi')) return; // key figures stay visible
    const head = card.querySelector(':scope > .card-head');
    if (!head) return;
    const key = head.querySelector('h2')?.textContent.trim() || '';
    card.classList.add('phone-fold');
    const open = opened.has(key);
    card.classList.toggle('is-open', open);
    head.setAttribute('role', 'button'); head.tabIndex = 0; head.setAttribute('aria-expanded', String(open));
    const toggle = (e) => {
      if (e.target.closest('a, button, select, input')) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const now = !card.classList.contains('is-open');
      card.classList.toggle('is-open', now); head.setAttribute('aria-expanded', String(now));
      if (now) opened.add(key); else opened.delete(key);
    };
    head.addEventListener('click', toggle); head.addEventListener('keydown', toggle);
  });
}
