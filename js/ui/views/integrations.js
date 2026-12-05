import { html } from '../html.js';
import { icon } from '../icons.js';
import { card } from '../components/cards.js';
import { pill } from '../components/badge.js';
import { CATALOG, statusOf, integrationOf, DEFAULT_MAPPING, OWNER_SETTABLE } from '../../domain/integrations.js';
import { parseCsv } from '../../core/csv.js';

// V4.17 integrations: honest status of each connection category and the one working integration (file import of readings).
export const title = (app) => app.t('int.title');
const TONE = { not_configured: 'neutral', configuration_required: 'warn', connected: 'ok', synchronizing: 'info', error: 'danger', disabled: 'neutral' };

export function render(app) {
  const { t, repo, i18n } = app;
  const logs = repo.all('integrationLogs').sort((a, b) => b.at.localeCompare(a.at));
  const cards = CATALOG.map((c) => {
    const st = statusOf(repo, c.key);
    return html`<article class="card int-card" data-int="${c.key}"><div class="card-head"><h2>${t(`int.cat.${c.key}.name`)}</h2>${pill(t(`int.status.${st}`), TONE[st])}</div><div class="card-body"><p>${t(`int.cat.${c.key}.desc`)}</p>
      ${c.operational ? html`<p>${pill(t('readiness.s.ready'), 'ok')} ${t('int.fileReady')}</p>` : html`<p>${pill(t('readiness.s.integration_required'), 'warn')} ${t('int.needsConnector')}</p>`}
      <div class="btn-row"><label class="inline">${t('int.setStatus')} <select class="select" data-change="intStatus" data-key="${c.key}">${OWNER_SETTABLE.map((s) => html`<option value="${s}" ${st === s ? 'selected' : ''}>${t(`int.status.${s}`)}</option>`)}</select></label></div></div></article>`;
  });
  const map = integrationOf(repo, 'monitoring_file')?.mapping || DEFAULT_MAPPING;
  const importCard = card({ title: t('int.importTitle'), icon: 'upload', body: html`<p class="muted small">${t('int.importHelp')}</p>
    <form class="form-grid" data-submit="intMapping">${Object.keys(DEFAULT_MAPPING).map((k) => html`<div class="field"><label for="im-${k}">${t(`int.col.${k}`)}</label><input class="input mono" id="im-${k}" name="${k}" value="${map[k]}"></div>`)}<div class="field"><button class="btn" type="submit">${t('int.saveMapping')}</button></div></form>
    <form class="stack" data-submit="intImport"><textarea class="input mono" name="csv" rows="6" placeholder="${Object.values(map).join(',')}"></textarea><div class="btn-row"><input type="file" accept=".csv,text/csv" id="int-file" data-change="intFile"><button class="btn btn-primary" type="submit">${t('int.import')}</button></div></form><p id="int-result" class="muted small" role="status"></p>` });
  const logCard = card({ title: t('int.logTitle'), icon: 'history', flush: true, body: logs.length ? html`<div class="table-wrap"><table class="dt"><thead><tr><th>${t('cond.at')}</th><th>${t('int.file')}</th><th class="num">${t('int.rows')}</th><th class="num">${t('int.imported')}</th><th class="num">${t('int.dups')}</th><th class="num">${t('int.rejected')}</th></tr></thead><tbody>${logs.slice(0, 30).map((l) => html`<tr data-log="${l.id}"><td class="nowrap">${i18n.dateTime(l.at)}</td><td>${l.fileName}</td><td class="num">${l.rows}</td><td class="num">${l.imported}</td><td class="num">${l.duplicates}</td><td class="num">${l.rejected}${l.rejectedList.length ? html` <span class="muted small">(${l.rejectedList.slice(0, 3).map((x) => `${x.row}:${t(`int.why.${x.why}`)}`).join(', ')})</span>` : ''}</td></tr>`)}</tbody></table></div>` : html`<p class="muted" style="padding:16px">${t('int.noLogs')}</p>` });
  return html`<div class="page-head"><div><h1>${t('int.title')}</h1><div class="sub">${t('int.sub')}</div></div></div>
    <p class="notice" role="note">${icon('shield-check', 14)} ${t('int.noSecrets')}</p>
    <div class="grid-3 int-grid">${cards}</div>${importCard}${logCard}`;
}

export const actions = {
  intStatus(app, el) { app.run('integration.save', { key: el.dataset.key, status: el.value }); },
  intMapping(app, form) { const fd = new FormData(form); if (app.run('integration.save', { key: 'monitoring_file', mapping: Object.fromEntries(Object.keys(DEFAULT_MAPPING).map((k) => [k, fd.get(k)])) }).ok) app.toast(app.t('profile.saved')); },
  async intFile(app, el) { const f = el.files?.[0]; if (!f) return; const text = await f.text(); const ta = document.querySelector('form[data-submit="intImport"] textarea'); ta.value = text; ta.dataset.name = f.name; },
  intImport(app, form) {
    const ta = form.querySelector('textarea');
    const parsed = parseCsv(String(ta.value || '').trim());
    const [head, ...lines] = parsed;
    if (!head || !lines.length) { app.toast(app.t('err.invalid_field'), 'err'); return; }
    const map = integrationOf(app.repo, 'monitoring_file')?.mapping || DEFAULT_MAPPING;
    const idx = Object.fromEntries(Object.keys(DEFAULT_MAPPING).map((k) => [k, head.map((h) => String(h).trim().toLowerCase()).indexOf(String(map[k]).toLowerCase())]));
    const missing = Object.entries(idx).filter(([, i]) => i < 0).map(([k]) => map[k]);
    if (missing.length) { app.toast(app.t('int.missingCols', { cols: missing.join(', ') }), 'err'); return; }
    const rows = lines.filter((l) => l.some(Boolean)).map((l) => ({ asset: l[idx.asset], indicator: l[idx.indicator], value: l[idx.value], time: l[idx.time] }));
    const r = app.run('integration.importFile', { rows, fileName: ta.dataset.name || 'pasted.csv' });
    if (r.ok) document.getElementById('int-result').textContent = app.t('int.result', { n: r.result.imported, d: r.result.duplicates, r: r.result.rejected });
  },
};
