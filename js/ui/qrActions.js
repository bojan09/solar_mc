import { html } from './html.js';
import { qrUrl, qrBase, resolveQr, tokenFor, REPRINT_REASONS } from '../domain/qr.js';
import { labelFor } from '../domain/labels.js';
import { downloadPng, downloadSvg, download } from './components/qr.js';
import { labelsPdf, labelsZip } from './labelRender.js';

// Label content + encoded URL for each generated item.
export function labelsFor(app, items) {
  const settings = app.settings();
  const base = qrBase(settings, location.href);
  const company = app.org()?.name || '';
  return items.map((it) => {
    const r = resolveQr(app.repo, it.id);
    return { ...labelFor(app.repo, it.type, r.record, { lang: app.i18n.lang, company, kindLabel: (k) => app.t(`kind.${k}`) }), url: qrUrl(base, it.token) };
  });
}

// Records the generation (asking for a reprint reason when needed), then builds the file.
export async function printFlow(app, targets, { format, layout = null }) {
  const { t } = app;
  const payload = { targets: targets.map(({ type, id }) => ({ type, id })), format, layout };
  let r = app.dispatcher.dispatch('qr.generate', payload, app.user);
  if (!r.ok && r.error === 'reprint_reason_required') {
    const v = await app.form({
      title: t('qr.reprintTitle'), submitLabel: t('qr.reprintSubmit'),
      body: html`<p>${t('qr.reprintBody', { n: r.details.length })}</p>`,
      fields: [
        { name: 'code', label: t('qr.reason'), type: 'select', required: true, placeholder: t('common.choose'), options: REPRINT_REASONS.map((c) => ({ value: c, label: t(`qr.reasons.${c}`) })) },
        { name: 'note', label: t('qr.note') },
      ],
    });
    if (!v) return null;
    r = app.run('qr.generate', { ...payload, reason: v });
  } else if (!r.ok) app.toast(t(`err.${r.error}`), 'err');
  if (!r.ok) return null;
  const labels = labelsFor(app, r.result.items);
  const num = r.result.number;
  try {
    if (format === 'pdf') download(`${num}.pdf`, await labelsPdf(labels, layout, num));
    else if (format === 'zip') download(`${num}.zip`, await labelsZip(labels));
    else if (format === 'png') await downloadPng(`qr-${labels[0].title}`, labels[0].url, labels[0].title);
    else downloadSvg(`qr-${labels[0].title}`, labels[0].url, labels[0].title);
  } catch (e) {
    console.error(e);
    app.toast(t('err.render'), 'err');
    return null;
  }
  app.toast(t('qr.generated', { number: num }));
  return r.result;
}

// Global actions available on any view (registered via app.extraActions).
export const qrActions = {
  qrPng(app, el) { printFlow(app, [{ type: el.dataset.type, id: el.dataset.id }], { format: 'png' }); },
  qrSvg(app, el) { printFlow(app, [{ type: el.dataset.type, id: el.dataset.id }], { format: 'svg' }); },
  // Untracked image for roles that cannot print labels: the same code they already see on screen.
  async qrImage(app, el) {
    const r = resolveQr(app.repo, el.dataset.id);
    if (!r) return;
    const title = r.type === 'equipment' ? r.record.assetCode || r.record.serial : r.record.code;
    try { await downloadPng(`qr-${title}`, qrUrl(qrBase(app.settings(), location.href), tokenFor(r.type, r.record)), title); } catch (e) { console.error(e); app.toast(app.t('err.render'), 'err'); }
  },
  qrLabel(app, el) { printFlow(app, [{ type: el.dataset.type, id: el.dataset.id }], { format: 'pdf', layout: document.getElementById('qr-layout')?.value || 'single_50x30' }); },
};
