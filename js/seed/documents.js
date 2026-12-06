import { layoutDoc } from './layout.js';
import { normaliseDoc } from '../domain/documents.js';
// SYNTHETIC placeholder documents: a valid one-page PDF per file, so open/download works offline.
// Standard PDF fonts have no Cyrillic, so the page text is transliterated.
export function tinyPdf(lines) {
  const esc = (s) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const text = lines.map((l, i) => `BT /F1 ${i ? 12 : 18} Tf 56 ${780 - i * 28} Td (${esc(l)}) Tj ET`).join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

const pdfUrl = (lines) => `data:application/pdf;base64,${btoa(tinyPdf(lines))}`;
const DOCS = [
  ['single_line', 'Еднополна шема (SLD)', 'Ednopolna shema (SLD)'],
  ['contract', 'Договор за одржување', 'Dogovor za odrzhuvanje'],
  ['certificate', 'Записник од пуштање во работа', 'Zapisnik od pushtanje vo rabota'],
];
const size = (dataUrl) => Math.floor((dataUrl.length - 28) * 3 / 4);
const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// V2.14 (seed v17): categories, versions, access, validity, company library and model manuals.
export function addDocuments({ C, ORG_ID, today = new Date().toISOString().slice(0, 10) }) {
  C.documents = [];
  const doc = (id, f) => normaliseDoc({ id, orgId: ORG_ID, note: '', siteId: null, createdBy: 'usr_admin', mime: 'application/pdf', ...f, size: size(f.dataUrl) });
  for (const site of C.positions.filter((p) => p.kind === 'site')) {
    DOCS.forEach(([kind, name, latin], i) => {
      const dataUrl = pdfUrl([`${latin} - ${site.code}`, 'SINTETICHKI DEMO DOKUMENT', 'Zamenete so vistinskiot dokument od klientot.']);
      const at = `${site.commissionedAt}T1${i}:00:00Z`;
      const base = { ownerType: 'position', ownerId: site.id, kind, name: `${name} – ${site.code}.pdf`, title: `${name} – ${site.code}`, dataUrl, siteId: site.id, createdAt: at };
      if (kind === 'single_line') Object.assign(base, { number: `${site.code}-EL-001`, revision: 'A', tags: ['sld', 'електро'] });
      if (kind === 'contract') Object.assign(base, { number: `ДОГ-${site.code}-01`, validUntil: '2027-12-31' });
      const id = `doc_${site.code.toLowerCase()}_${kind === 'single_line' ? 'layout' : kind}`;
      C.documents.push(doc(id, base));
      // SK01's single-line diagram was revised after the 2025 extension: Rev B is current, Rev A kept in history.
      if (kind === 'single_line' && site.code === 'SK01') {
        C.documents[C.documents.length - 1].current = false;
        C.documents.push(doc(`${id}_v2`, { ...base, seriesId: id, version: 2, current: true, revision: 'B', name: `${name} – ${site.code} Rev B.pdf`,
          versionNote: 'Проширување 2025: нов блок E', dataUrl: pdfUrl([`${latin} - ${site.code} Rev B`, 'SINTETICHKI DEMO DOKUMENT']), createdAt: '2025-09-15T10:00:00Z' }));
      }
    });
  }
  // V5: one layout drawing per site, generated from the recorded blocks and inverters, with a marker per inverter.
  for (const site of C.positions.filter((p) => p.kind === 'site')) C.documents.push(normaliseDoc(layoutDoc(C.positions, site, ORG_ID, `${site.commissionedAt}T09:00:00Z`)));
  // Model manuals and datasheets (inverters).
  for (const m of C.models.filter((x) => x.type === 'inverter' || x.typeId === 'type_inverter')) {
    for (const [kind, label] of [['manual', 'Упатство за инсталација и одржување'], ['datasheet', 'Технички лист']]) {
      C.documents.push(doc(`doc_${m.id}_${kind}`, { ownerType: 'model', ownerId: m.id, kind, title: `${m.manufacturer} ${m.model} – ${label}`, name: `${m.model} ${kind}.pdf`,
        tags: [m.manufacturer.toLowerCase(), kind], dataUrl: pdfUrl([`${m.manufacturer} ${m.model}`, kind.toUpperCase(), 'SINTETICHKI DEMO DOKUMENT']), createdAt: '2024-01-10T09:00:00Z' }));
    }
  }
  // Company library: internal procedures.
  for (const [n, title, latin, tags] of [['PR-001', 'Процедура за заклучување и означување (LOTO)', 'Procedura LOTO', ['loto', 'безбедност']], ['PR-002', 'Процедура за чистење на фотоволтаични панели', 'Procedura chistenje moduli', ['чистење', 'панели']]]) {
    C.documents.push(doc(`doc_org_${n.toLowerCase()}`, { ownerType: 'org', ownerId: ORG_ID, kind: 'procedure', title, number: n, revision: '2', tags, name: `${n} ${latin}.pdf`,
      dataUrl: pdfUrl([`${n} ${latin}`, 'Interna procedura', 'SINTETICHKI DEMO DOKUMENT']), createdAt: '2025-03-01T09:00:00Z' }));
  }
}

// Certificate with a near expiry on the SK01 transformer (after devices exist).
export function addCertificates({ C, ORG_ID, today }) {
  const trf = C.positions.find((p) => p.id === 'pos_dev_sk01_tr1');
  if (!trf) return;
  const dataUrl = pdfUrl(['Sertifikat - ispituvanje na transformatorsko maslo', 'SK01-TR1', 'SINTETICHKI DEMO DOKUMENT']);
  C.documents.push(normaliseDoc({ id: 'doc_sk01_tr1_cert', orgId: ORG_ID, ownerType: 'position', ownerId: trf.id, kind: 'certificate', title: 'Сертификат за испитување на трансформаторско масло – SK01-TR1',
    number: 'CERT-TR-2025-114', name: 'SK01-TR1 oil test certificate.pdf', mime: 'application/pdf', size: size(dataUrl), dataUrl, siteId: trf.parentId, note: '',
    validUntil: plus(today, 40), tags: ['трансформатор', 'масло'], createdAt: '2025-01-20T09:00:00Z', createdBy: 'usr_admin' }));
}
