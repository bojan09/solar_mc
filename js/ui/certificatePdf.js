import { PdfDoc } from '../core/pdfDoc.js';
import { fonts } from './kbPdf.js';
import { save } from './exportFile.js';

// Certificate of completion (internal training record). Built with the same PDF writer and fonts as reports.
export async function buildCertificatePdf(app, cert, f = fonts) {
  const { t, i18n } = app;
  const lang = i18n.lang;
  const path = cert.pathTitle?.[lang] || cert.pathTitle?.mk || '';
  const doc = new PdfDoc({ ...(await f()), orientation: 'landscape', title: t('cert.title'), company: app.org()?.name || '', footerLeft: `${cert.number} · ${i18n.date(cert.issuedAt)}`, pageLabel: (n, total) => `${n} / ${total}` });
  doc.spacer(30);
  doc.title(t('cert.title'), t('cert.subtitle'));
  doc.spacer(16);
  doc.paragraph(t('cert.certifies'), { size: 11 });
  doc.title(cert.userName, '');
  doc.paragraph(t('cert.completed', { path }), { size: 12 });
  doc.spacer(10);
  doc.kv([
    [t('cert.number'), cert.number], [t('cert.issued'), i18n.date(cert.issuedAt)],
    [t('cert.role'), t(`role.${cert.role}`)], [t('cert.lessons'), String(cert.lessons)],
    [t('cert.time'), `${cert.minutes} ${t('acad.min')}`], [t('cert.score'), cert.quizPct ? `${cert.quizPct}%` : '—'],
  ], { cols: 2 });
  doc.spacer(14);
  doc.paragraph(t('cert.notice'), { size: 8, color: [0.4, 0.4, 0.4] });
  if (cert.revokedAt) doc.paragraph(`${t('cert.revoked')}: ${i18n.date(cert.revokedAt)} — ${cert.revokeReason || ''}`, { size: 10 });
  return doc.build();
}

export const certActions = {
  async certPdf(app, el) {
    const c = app.repo.get('lrnCertificates', el.dataset.id);
    if (!c || (c.userId !== app.user.id && !app.can('manageKnowledge'))) return;
    try {
      const bytes = await buildCertificatePdf(app, c);
      save(`solarops-certificate-${c.number}.pdf`, bytes, 'application/pdf');
    } catch (e) { app.toast(app.t(e?.code === 'font_missing' ? 'rep.fontMissing' : 'err.internal_error'), 'err'); }
  },
};
