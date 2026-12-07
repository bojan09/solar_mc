// V5.2: QR quick actions (header menu + reworked QR panel), recorded downloads, QR permissions.
export default {
  qr: {
    view: 'View QR code', downloadImage: 'Download image (PNG)', downloadVector: 'Download vector (SVG)', printLabel: 'Print label (PDF)',
    quickTitle: 'Save this QR code', quickHelp: 'Download it now and print or share it later. Each download is recorded with your name.',
    details: 'Details', downloaded: 'QR code {code} downloaded', downloads: 'Download history', noDownloads: 'Nobody has downloaded this code yet',
    role: 'Role', noDownloadRight: 'You do not have permission to download QR codes. Ask the owner.',
  },
  perm: { caps: { downloadQr: 'Download QR codes (PNG, SVG; recorded)', printQrLabels: 'Print QR labels (PDF, print history)' } },
  audit: { qr: { download: 'QR code {code} downloaded ({format})' }, energy: { set: 'Loss estimate settings changed (price {tariff} ден./MWh)' } },
  hub: { d: { roles: 'Set what each role and each person may do' } },
  scan: {
    torch: 'Torch', hint: 'Hold the label inside the frame. It opens by itself.', starting: 'Starting the camera…', reading: 'Reading the photo…',
    photo: 'Scan from a photo', photoNone: 'No QR code found in the photo. Take it closer, straight on and in focus.',
    denied: 'Camera access is blocked. Allow the camera for this site in the browser settings (iPhone: Settings → Safari → Camera), then try again.',
    noCamera: 'No camera found on this device. Scan from a photo or enter the code.', decoderError: 'The QR reader could not load. Check the connection once, then it also works offline.',
    unsupported: 'This browser cannot open the camera here. Scan from a photo or enter the code.', insecure: 'The camera only works over a secure (https) address. Scan from a photo or enter the code.',
  },
  loss: {
    title: 'Lost production', estimate: 'Estimate', noStop: 'No production stop recorded',
    method: 'Stopped kWp × expected yield for that month and time of day × stopped time. Stops come from downtime records and periods a unit was "Not working". Price: the feed-in tariff set by the owner.',
    settings: 'Estimate settings', settingsHelp: 'Used for every lost-production estimate. Expected yield is energy per installed kWp per day; defaults are typical for North Macedonia.',
    tariff: 'Price per kWh (ден.)', tariffHelp: 'Feed-in tariff or the price you sell at.', yieldSection: 'Expected yield (kWh per kWp per day)', saved: 'Estimate settings saved',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    cardTitle: 'Production loss', stoppedNow: 'Stopped now', units: '{n} unit(s)', day: 'day', allRunning: 'Everything is producing', thisMonth: 'This month', thisYear: 'This year',
    note: 'Counted only from a recorded stop (downtime record, "Not working" status, or the first open fault or work order). Units stopped with no recorded start count from when they are recorded.',
    details: 'Details', period: 'Lost production (period)', formula: 'stopped kWp × expected yield × stopped time',
    dashTitle: 'Estimated loss this month', dashSub: '{kwp} kWp stopped now · ≈ {value} per day',
  },
};
