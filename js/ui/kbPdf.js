import { loadFont, PdfDoc } from '../core/pdfDoc.js';
import { parseBlocks } from '../domain/markdown.js';
import { localized, publishedRevision, revisionOf } from '../domain/knowledge.js';
import { readable } from '../domain/kbSearch.js';
import { save } from './exportFile.js';

// Documentation PDFs are help text, not data exports: any reader may save the articles they can read. No operation log entry.
let fontBytes = null;
export async function fonts() {
  if (!fontBytes) {
    const get = async (n) => { const r = await fetch(`fonts/${n}`); if (!r.ok) throw Object.assign(new Error('font_missing'), { code: 'font_missing' }); return new Uint8Array(await r.arrayBuffer()); };
    fontBytes = [await get('LiberationSans-Regular.ttf'), await get('LiberationSans-Bold.ttf')];
  }
  return { regular: loadFont(fontBytes[0], 'Regular'), bold: loadFont(fontBytes[1], 'Bold') };
}
const inlineText = (s) => String(s).replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/`([^`]+)`/g, '$1');

function writeArticle(doc, c, { first }) {
  if (first) doc.title(c.title, c.summary || ''); else { doc.newPage(); doc.heading(c.title); if (c.summary) doc.paragraph(c.summary); }
  for (const b of parseBlocks(c.body)) {
    if (b.t === 'h') doc.heading(inlineText(b.text));
    else if (b.t === 'p') doc.paragraph(inlineText(b.text));
    else if (b.t === 'q') doc.paragraph(`${inlineText(b.text)}`);
    else b.items.forEach((x, i) => doc.paragraph(`${b.t === 'ol' ? `${i + 1}.` : '•'} ${inlineText(x)}`));
  }
}

// One article, or a whole manual (every published article the person may read, in category order).
export async function buildManualPdf(app, articles, { title, subtitle = '' }, f = fonts) {
  const { t, i18n, repo } = app;
  const doc = new PdfDoc({ ...(await f()), title, company: app.org()?.name || '', footerLeft: `${title} · ${i18n.date(app.clock.todayIso())}`, pageLabel: (n, total) => t('rep.page', { n, total }) });
  const contents = articles.map((a) => localized(publishedRevision(repo, a) || revisionOf(repo, a, a.lastRev), i18n.lang));
  if (articles.length > 1) { doc.title(title, subtitle); contents.forEach((c, i) => doc.paragraph(`${i + 1}. ${c.title}`)); }
  contents.forEach((c, i) => writeArticle(doc, c, { first: articles.length === 1 && i === 0 }));
  return doc.build();
}

export const kbPdfActions = {
  async kbPdfArticle(app, el) {
    const a = app.repo.get('kbArticles', el.dataset.id);
    if (!a || !(a.status === 'published' || app.can('manageKnowledge'))) return;
    await download(app, [a], localized(publishedRevision(app.repo, a) || revisionOf(app.repo, a, a.lastRev), app.i18n.lang).title, `solarops-${a.id.replace(/^kba_(man_)?/, '')}-${app.i18n.lang}`);
  },
  async kbPdfManual(app) {
    const list = readable(app.repo, app.user, false);
    const cats = new Map(app.repo.all('kbCategories').map((c) => [c.id, c.order]));
    list.sort((x, y) => (cats.get(x.categoryId) || 99) - (cats.get(y.categoryId) || 99));
    await download(app, list, app.t('kb.manualName', { role: app.t(`role.${app.user.role}`) }), `solarops-manual-${app.user.role}-${app.i18n.lang}`);
  },
};
// File names stay ASCII so every browser and device accepts them; the title inside the PDF is in the reader's language.
async function download(app, articles, title, file) {
  try {
    const bytes = await buildManualPdf(app, articles, { title, subtitle: app.org()?.name || '' });
    save(`${file}.pdf`, bytes, 'application/pdf');
  } catch (e) { app.toast(app.t(e?.code === 'font_missing' ? 'rep.fontMissing' : 'err.internal_error'), 'err'); }
}
