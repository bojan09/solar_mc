const LOCALES = { en: 'en-GB', mk: 'mk-MK' };
// Browsers often ship without Macedonian number/date data (Chromium prints "2025 M06 4"), so mk is formatted by hand:
// numbers 1.234,5 (same separators as de-DE), dates 04.06.2025, money "12.346 ден.", CLDR plural rule one/other.
const MK_NUM = 'de-DE';
const mkPlural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'one' : 'other');
const pad = (v) => String(v).padStart(2, '0');
function parts(d, timeZone, withTime) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}) });
  return Object.fromEntries(f.formatToParts(new Date(d)).map((p) => [p.type, p.value]));
}

export function createI18n(dicts, lang = 'en') {
  let cur = dicts[lang] ? lang : 'en';
  const lookup = (l, key) => key.split('.').reduce((o, p) => (o == null ? undefined : o[p]), dicts[l]);
  const interp = (s, params) => s.replace(/\{(\w+)\}/g, (_, k) => (params && params[k] != null ? params[k] : `{${k}}`));
  const loc = () => LOCALES[cur] || 'en-GB';

  function t(key, params) {
    let v = lookup(cur, key);
    if (v == null) v = lookup('en', key);
    if (v == null) return key;
    if (typeof v === 'object') {
      const n = Number(params?.n ?? 0);
      v = v[cur === 'mk' ? mkPlural(n) : new Intl.PluralRules(loc()).select(n)] ?? v.other;
    }
    return interp(String(v), params);
  }

  // A list of strings stored under one key (steps, bullets); falls back to English.
  const list = (key) => { const v = lookup(cur, key) ?? lookup('en', key); return Array.isArray(v) ? v : []; };

  return {
    t,
    list,
    get lang() { return cur; },
    setLang(l) { if (dicts[l]) cur = l; },
    locale: loc,
    num: (n, opts) => new Intl.NumberFormat(cur === 'mk' ? MK_NUM : loc(), opts).format(n ?? 0),
    date(d, opts = { dateStyle: 'medium' }) {
      if (!d) return '—';
      if (cur === 'mk') { const p = parts(d, 'UTC', false); return `${p.day}.${p.month}.${p.year}`; }
      return new Intl.DateTimeFormat(loc(), { timeZone: 'UTC', ...opts }).format(new Date(d));
    },
    dateTime(d) {
      if (!d) return '—';
      if (cur === 'mk') { const p = parts(d, 'Europe/Skopje', true); return `${p.day}.${p.month}.${p.year} ${pad(p.hour)}:${p.minute}`; }
      return new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Skopje' }).format(new Date(d));
    },
    money(amount, currency = 'MKD') {
      const digits = currency === 'MKD' ? 0 : 2;
      if (cur === 'mk') {
        const v = new Intl.NumberFormat(MK_NUM, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount ?? 0);
        return currency === 'MKD' ? `${v} ден.` : `${v} ${currency === 'EUR' ? '€' : currency}`;
      }
      return new Intl.NumberFormat(loc(), { style: 'currency', currency, maximumFractionDigits: digits }).format(amount ?? 0);
    },
  };
}
