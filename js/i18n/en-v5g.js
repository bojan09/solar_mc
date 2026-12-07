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
  scan: {
    torch: 'Torch', hint: 'Hold the label inside the frame. It opens by itself.', starting: 'Starting the camera…', reading: 'Reading the photo…',
    photo: 'Scan from a photo', photoNone: 'No QR code found in the photo. Take it closer, straight on and in focus.',
    denied: 'Camera access is blocked. Allow the camera for this site in the browser settings (iPhone: Settings → Safari → Camera), then try again.',
    noCamera: 'No camera found on this device. Scan from a photo or enter the code.', decoderError: 'The QR reader could not load. Check the connection once, then it also works offline.',
    unsupported: 'This browser cannot open the camera here. Scan from a photo or enter the code.', insecure: 'The camera only works over a secure (https) address. Scan from a photo or enter the code.',
  },
};
