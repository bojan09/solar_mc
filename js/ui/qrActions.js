import { qrUrl } from '../domain/qr.js';
import { downloadPng, downloadSvg } from './components/qr.js';

// Global actions available on any view (registered via app.extraActions).
export const qrActions = {
  qrPng(app, el) {
    downloadPng(`qr-${el.dataset.label || el.dataset.id}`, qrUrl(location.href, el.dataset.id), el.dataset.label)
      .catch(() => app.toast(app.t('err.render'), 'err'));
  },
  qrSvg(app, el) {
    downloadSvg(`qr-${el.dataset.label || el.dataset.id}`, qrUrl(location.href, el.dataset.id), el.dataset.label);
  },
};
