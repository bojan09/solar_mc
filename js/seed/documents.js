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
  ['layout', 'Еднополна шема (SLD)', 'Ednopolna shema (SLD)'],
  ['contract', 'Договор за одржување', 'Dogovor za odrzhuvanje'],
  ['certificate', 'Записник од пуштање во работа', 'Zapisnik od pushtanje vo rabota'],
];

export function addDocuments({ C, ORG_ID }) {
  C.documents = [];
  for (const site of C.positions.filter((p) => p.kind === 'site')) {
    DOCS.forEach(([kind, name, latin], i) => {
      const dataUrl = pdfUrl([`${latin} - ${site.code}`, 'SINTETICHKI DEMO DOKUMENT', 'Zamenete so vistinskiot dokument od klientot.']);
      const at = `${site.commissionedAt}T1${i}:00:00Z`;
      C.documents.push({
        id: `doc_${site.code.toLowerCase()}_${kind}`, orgId: ORG_ID, ownerType: 'position', ownerId: site.id, kind,
        name: `${name} – ${site.code}.pdf`, mime: 'application/pdf', size: Math.floor((dataUrl.length - 28) * 3 / 4), note: '',
        dataUrl, siteId: site.id, createdAt: at, createdBy: 'usr_admin',
      });
    });
  }
}
