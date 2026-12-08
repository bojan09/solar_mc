// V5.2 inverter alarms from monitoring-portal exports (FusionSolar, SMA Sunny Portal) → faults.
//
// Neither vendor publishes the exact header list of its alarm/event export, and headers follow the portal language and
// the columns shown. So the file is read by header synonyms (English, Spanish, German, Macedonian), the person checks the
// mapping before importing, and the format is labelled "unverified" until a real export has been tested.
// Sources: Huawei SmartPVMS manual (alarm list export; columns follow the list), SMA "Sunny Portal powered by ennexOS"
// manual (event report). Nothing is read that is not in the file.
import * as H from './hierarchy.js';

export const ALARM_SEVERITIES = ['critical', 'major', 'minor', 'warning'];
export const ALARM_STATUSES = ['review', 'fault', 'dismissed'];
export const SOURCES = ['fusionsolar', 'sma', 'file', 'demo'];
export const AUTO_FAULT_DEFAULT = ['critical', 'major'];
export const MAX_ROWS = 5000;

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKC').replace(/[_\-.:()/]+/g, ' ').replace(/\s+/g, ' ').trim();

// Field → header synonyms (exact match first, then "contains" for synonyms longer than 3 letters).
export const ALARM_FIELDS = [
  { key: 'occurredAt', required: true, syn: ['occurrence time', 'occurred', 'occurred at', 'alarm time', 'start time', 'raised', 'time', 'date time', 'date', 'timestamp', 'fecha y hora en que ha ocurrido', 'hora de ocurrencia', 'zeitpunkt', 'datum uhrzeit', 'auftreten', 'време', 'настанат', 'време на настанување'] },
  { key: 'clearedAt', syn: ['clearance time', 'cleared', 'cleared at', 'clear time', 'recovery time', 'recovered', 'end time', 'fecha y hora de eliminación', 'hora de eliminación', 'behoben', 'gegangen', 'исчистен', 'време на исчистување'] },
  { key: 'serial', syn: ['sn', 'esn', 'device sn', 'serial number', 'serial no', 'serial', 'número de serie', 'seriennummer', 'сериски број'] },
  { key: 'device', syn: ['device name', 'device', 'alarm source', 'source', 'managed object', 'dispositivo', 'gerät', 'geraet', 'уред'] },
  { key: 'code', syn: ['alarm id', 'alarm code', 'event number', 'event no', 'event id', 'event code', 'code', 'id de alarma', 'ereignisnummer', 'код на аларм', 'код'] },
  { key: 'name', required: true, syn: ['alarm name', 'name', 'message', 'event message', 'event', 'description', 'nombre de alarma', 'meldung', 'ereignis', 'порака', 'аларм', 'опис'] },
  { key: 'severity', syn: ['severity', 'alarm severity', 'level', 'alarm level', 'importance', 'event type', 'type', 'severidad', 'nivel', 'schweregrad', 'typ', 'тежина', 'ниво'] },
  { key: 'plant', syn: ['plant', 'plant name', 'station', 'station name', 'pv system', 'system', 'planta', 'anlage', 'централа'] },
];

// Header row: the first of the top ten rows with the required columns and at least three known ones (exports often
// start with a title line).
export function findHeader(rows) {
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const m = guessAlarmMapping(rows[i] || []);
    const hits = Object.values(m).filter((v) => v !== null).length;
    if (m.occurredAt !== null && m.name !== null && hits >= 3) return i;
  }
  return -1;
}

export function guessAlarmMapping(headers) {
  const hs = headers.map(norm);
  const used = new Set();
  const out = {};
  for (const fd of ALARM_FIELDS) {
    const syn = fd.syn.map(norm);
    let i = hs.findIndex((h, k) => !used.has(k) && syn.includes(h));
    if (i < 0) i = hs.findIndex((h, k) => !used.has(k) && h && syn.some((s) => s.length > 3 && h.includes(s)));
    out[fd.key] = i >= 0 ? i : null;
    if (i >= 0) used.add(i);
  }
  return out;
}

// Which portal the file most likely came from (a label; the mapping is what counts).
export function detectSource(headers) {
  const hs = headers.map(norm);
  if (hs.some((h) => ['esn', 'alarm id', 'alarm name', 'managed object'].includes(h) || h.includes('fecha y hora en que ha ocurrido'))) return 'fusionsolar';
  if (hs.some((h) => ['event number', 'event no', 'ereignisnummer', 'meldung'].includes(h))) return 'sma';
  return 'file';
}

// Severity words in the portals' languages → our four levels (unknown → warning, so it waits for review).
const SEV_WORDS = {
  critical: ['critical', 'crítica', 'critica', 'kritisch', 'критичен', 'критично', 'fatal'],
  major: ['major', 'error', 'fault', 'mayor', 'fehler', 'störung', 'stoerung', 'главен', 'голем', 'грешка', 'дефект', 'disturbance'],
  minor: ['minor', 'menor', 'gering', 'помал', 'мал'],
  warning: ['warning', 'warnung', 'advertencia', 'information', 'info', 'hinweis', 'notice', 'предупредување', 'информација'],
};
export function parseSeverity(v) {
  const s = norm(v);
  if (!s) return 'warning';
  for (const sev of ALARM_SEVERITIES) if (SEV_WORDS[sev].some((w) => s === w || s.includes(w))) return sev;
  return 'warning';
}

// Portal times are local plant time (Europe/Skopje): CET, CEST from the last Sunday of March to the last Sunday of October.
const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return d.getUTCDate() - d.getUTCDay(); };
export function skopjeToUtc(y, mo, d, h, mi, s) {
  const dstStart = Date.UTC(y, 2, lastSunday(y, 2), 1); // 01:00 UTC
  const dstEnd = Date.UTC(y, 9, lastSunday(y, 9), 1);
  const guess = Date.UTC(y, mo - 1, d, h, mi, s) - 3600000;
  const off = guess >= dstStart && guess < dstEnd ? 2 : 1;
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - off * 3600000).toISOString();
}
// "2026-12-07 13:45:10", "2026/12/07 13:45", "07.12.2026 13:45:10", ISO with zone → ISO UTC; null if unreadable.
export function parseDateTime(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))) return new Date(Date.parse(s)).toISOString();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  let y, mo, d, h, mi, sec;
  if (m) [, y, mo, d, h = 0, mi = 0, sec = 0] = m;
  else {
    m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
    if (!m) return null;
    [, d, mo, y, h = 0, mi = 0, sec = 0] = m;
  }
  [y, mo, d, h, mi, sec] = [y, mo, d, h, mi, sec].map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || sec > 59) return null;
  const iso = skopjeToUtc(y, mo, d, h, mi, sec);
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

// Rows → alarm items. Each item: { row, values, issues[] }.
export function readAlarmRows(rows, headerIndex, mapping) {
  const get = (r, k) => (mapping[k] === null || mapping[k] === undefined ? '' : String(r[mapping[k]] ?? '').trim());
  return rows.slice(headerIndex + 1).filter((r) => (r || []).some((c) => String(c ?? '').trim())).map((r, i) => {
    const issues = [];
    const occurredAt = parseDateTime(get(r, 'occurredAt'));
    const clearedRaw = get(r, 'clearedAt');
    const clearedAt = parseDateTime(clearedRaw);
    if (!occurredAt) issues.push('time');
    if (clearedRaw && clearedRaw !== '-' && clearedRaw !== '--' && !clearedAt) issues.push('clearedTime');
    const name = get(r, 'name'); const code = get(r, 'code');
    if (!name && !code) issues.push('name');
    return {
      row: headerIndex + i + 2, issues,
      values: { occurredAt, clearedAt: clearedAt || '', serial: get(r, 'serial'), device: get(r, 'device'), code, name: name || code, severity: parseSeverity(get(r, 'severity')), plant: get(r, 'plant') },
    };
  });
}

// Device → position: serial number of the installed unit first, then device name as a position code or name.
export function matchDevice(repo, { serial, device }) {
  const sn = String(serial || '').trim().toLowerCase();
  if (sn) {
    const e = repo.all('equipment').find((x) => String(x.serial || '').toLowerCase() === sn);
    const p = e && H.currentPosition(repo, e.id);
    if (p) return { positionId: p.id, equipmentId: e.id, by: 'serial' };
  }
  const dn = String(device || '').trim().toLowerCase();
  if (dn) {
    const p = repo.all('positions').find((x) => String(x.code || '').toLowerCase() === dn) || repo.all('positions').find((x) => x.kind === 'inverter' && String(x.name || '').toLowerCase() === dn);
    if (p) return { positionId: p.id, equipmentId: H.currentEquipment(repo, p.id)?.id || null, by: 'name' };
  }
  return null;
}

export const dedupeKey = (v) => [String(v.serial || v.device || '').toLowerCase(), String(v.code || v.name || '').toLowerCase(), v.occurredAt].join('|');
export const autoFaultLevels = (settings) => (Array.isArray(settings?.alarmAutoFault) ? settings.alarmAutoFault : AUTO_FAULT_DEFAULT);
export const isActive = (a) => !a.clearedAt;
export const reviewCount = (repo) => repo.where('alarms', (a) => a.status === 'review').length;

// Sample alarms for the demo button: real inverters of the plant, typical inverter alarm names, labelled as demo.
export function demoRows(repo, nowIso) {
  const invs = repo.all('positions').filter((p) => p.kind === 'inverter').slice(0, 40);
  const unit = (p) => H.currentEquipment(repo, p.id);
  const pick = (n) => invs.filter((p) => unit(p)?.serial && unit(p)?.status === 'operational')[n];
  const at = (minAgo) => new Date(Date.parse(nowIso) - minAgo * 60000).toISOString();
  const rows = [
    [pick(0), 'critical', '2032', 'Grid loss', 95, null],
    [pick(1), 'major', '2062', 'Low insulation resistance', 240, null],
    [pick(2), 'minor', '2086', 'External fan abnormal', 60, null],
    [pick(3), 'warning', '61440', 'Monitoring unit communication interrupted', 30, 10],
    [null, 'major', '2001', 'High string input voltage', 20, null],
  ];
  return rows.map(([p, severity, code, name, ago, clearAgo]) => ({
    occurredAt: at(ago), clearedAt: clearAgo ? at(clearAgo) : '', serial: p ? unit(p).serial : 'UNKNOWN-SN-0001', device: p ? p.code : 'Inverter-X', code, name, severity, plant: '',
  }));
}
