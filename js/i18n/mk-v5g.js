// V5.2: QR брзи дејства, запишани преземања и дозволи за QR.
export default {
  qr: {
    view: 'Прикажи QR код', downloadImage: 'Преземи слика (PNG)', downloadVector: 'Преземи векторска слика (SVG)', printLabel: 'Печати етикета (PDF)',
    quickTitle: 'Зачувај го QR кодот', quickHelp: 'Преземете го сега и печатете го или споделете го подоцна. Секое преземање се запишува со вашето име.',
    details: 'Детали', downloaded: 'QR кодот {code} е преземен', downloads: 'Историја на преземања', noDownloads: 'Никој сè уште не го преземал овој код',
    role: 'Улога', noDownloadRight: 'Немате дозвола да преземате QR кодови. Обратете се до сопственикот.',
  },
  perm: { caps: { downloadQr: 'Преземање QR кодови (PNG, SVG; се запишува)', printQrLabels: 'Печатење QR етикети (PDF, историја на печатење)' } },
  audit: { qr: { download: 'Преземен QR код {code} ({format})' } },
  hub: { d: { roles: 'Одредете што смее секоја улога и секој вработен' } },
};
