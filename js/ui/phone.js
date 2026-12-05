// Phone declutter (V4 UI pass). Pure presentation: no data or permissions change.
//  - tables get data-labels so CSS can show each row as a compact card instead of a sideways-scrolling table;
//  - on the dashboard, secondary cards start collapsed (the "needs attention" card stays open) and open on tap.
const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
const opened = new Set();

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
