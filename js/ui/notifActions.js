// Global notification actions (registered through app.extraActions): usable from the bell on any page.
const closePop = () => { const p = document.getElementById('menu-notif'); if (p) p.hidden = true; document.querySelector('[data-menu="notif"]')?.setAttribute('aria-expanded', 'false'); };

export const notifActions = {
  notifOpen(app, el) {
    const n = app.repo.get('notifications', el.dataset.id);
    if (!n) return;
    closePop(); // closed first so the bell can refresh
    if (!n.readAt) app.run('notif.read', { id: n.id });
    if (n.link) app.navigate(n.link);
  },
  notifReadAll(app, el) {
    closePop();
    app.run('notif.readAll', { category: el.dataset.category || undefined });
  },
};
