// V5.2 browser notifications for Owner alerts on this device. In the prototype they appear while the app is open or in a
// background tab; a notification to a closed app needs Web Push from the production server.
import { ntfText } from './components/bell.js';

const KEY = 'solarops.pushedAlerts';
const read = () => { try { return new Set(JSON.parse(sessionStorage.getItem(KEY) || '[]')); } catch { return new Set(); } };
const write = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify([...s].slice(-200))); } catch { /* private mode */ } };

export function startAlertPush(app) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  const shown = read();
  // Alerts that existed before this page opened are not shown again.
  for (const a of app.repo.all('ownerAlerts')) shown.add(a.id);
  write(shown);
  app.bus.on('change', ({ action }) => {
    if (!['alerts.evaluate', 'alerts.test'].includes(action)) return;
    if (app.user?.role !== 'admin' || Notification.permission !== 'granted') return;
    const fresh = app.repo.all('ownerAlerts').filter((a) => !shown.has(a.id) && a.deliveries?.some((d) => d.channel === 'push' && d.status === 'sent'));
    for (const a of fresh) {
      shown.add(a.id);
      const title = 'SolarOps';
      const opts = { body: ntfText(app, a), tag: a.key, icon: 'assets/logo.svg', data: { link: a.link || '#/' } };
      navigator.serviceWorker?.getRegistration?.().then((reg) => (reg ? reg.showNotification(title, opts) : new Notification(title, opts))).catch(() => { try { new Notification(title, opts); } catch { /* blocked */ } });
    }
    write(shown);
  });
}
