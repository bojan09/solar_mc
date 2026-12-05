export default {
  exp: { scopeTitle: 'This export will contain', scopeFilters: 'Filters', scopeAll: 'No filters: all records you may see.', scopeNone: 'Choose at least one data set.',
    scopeF: { site: 'Site', block: 'Block', type: 'Type', status: 'Status', installFrom: 'Installed from', installTo: 'Installed to', maintFrom: 'Maintenance from', maintTo: 'Maintenance to' },
    qrNote: 'Each created item has a permanent QR identity from its internal ID (it does not change when the name or serial changes).', qrPrint: 'Print QR labels' },
  pkg: {
    title: 'Import several files', entry: 'Upload several files together — e.g. an Excel list of serial numbers, a FusionSolar device export and the PDF drawing. Each file is recognised and goes through the right step.',
    sub: 'Choose the site and the files. Spreadsheets are recognised and opened in the guided import; PDF drawings are attached to the site.',
    step1: 'Site and files', step2: 'Check what was recognised', step3: 'Review, validate, confirm each import',
    filesTitle: 'Files', files: 'Files', filesHelp: 'Excel, CSV, DXF or PDF; up to {n} at once.', siteFromFiles: 'Recognise from the file names', siteHelp: 'A site code in a file name (e.g. SK01) selects the site; you can change it.',
    detected: 'Recognised files', type: 'Recognised as', next: 'Next step', rows: '{n} rows', review: 'Review and import', attach: 'Attach to the site',
    reference: 'Reference drawing (PDF)', unknownSheet: 'Unknown table', unknownHelp: 'No import type matches its columns. Open the import yourself and map the columns.', unsupported: 'Not supported',
    fusionNote: 'Looks like a FusionSolar device list. Columns are matched by name — check the mapping before importing.',
    pdfNote: 'Its content is not read. It is attached to the site for reference; markers can be added by hand.',
    pdfDocNote: 'Attached from an import package. Content not read automatically.',
    attachN: 'Attach {n} PDF to the site', attachedN: '{n} PDF attached to the site', needSite: 'Choose the site first.', clear: 'Clear',
    opened: 'Opened in the import', attached: 'Attached',
    honest: 'Nothing is created until you confirm each import. Missing or uncertain relationships are never filled in automatically; they are listed for review.',
  },
};
