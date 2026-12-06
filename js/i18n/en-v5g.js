// V5.2: QR quick actions (header menu + reworked QR panel), recorded downloads, QR permissions.
export default {
  qr: {
    view: 'View QR code', downloadImage: 'Download image (PNG)', downloadVector: 'Download vector (SVG)', printLabel: 'Print label (PDF)',
    quickTitle: 'Save this QR code', quickHelp: 'Download it now and print or share it later. Each download is recorded with your name.',
    details: 'Details', downloaded: 'QR code {code} downloaded', downloads: 'Download history', noDownloads: 'Nobody has downloaded this code yet',
    role: 'Role', noDownloadRight: 'You do not have permission to download QR codes. Ask the owner.',
  },
  perm: { caps: { downloadQr: 'Download QR codes (PNG, SVG; recorded)', printQrLabels: 'Print QR labels (PDF, print history)' } },
  audit: { qr: { download: 'QR code {code} downloaded ({format})' } },
  hub: { d: { roles: 'Set what each role and each person may do' } },
};
