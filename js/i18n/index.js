const LOCALES = { en: 'en-GB', mk: 'mk-MK' };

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
      v = v[new Intl.PluralRules(loc()).select(n)] ?? v.other;
    }
    return interp(String(v), params);
  }

  return {
    t,
    get lang() { return cur; },
    setLang(l) { if (dicts[l]) cur = l; },
    locale: loc,
    num: (n, opts) => new Intl.NumberFormat(loc(), opts).format(n ?? 0),
    date: (d, opts = { dateStyle: 'medium' }) => (d ? new Intl.DateTimeFormat(loc(), { timeZone: 'UTC', ...opts }).format(new Date(d)) : '—'),
    dateTime: (d) => (d ? new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Skopje' }).format(new Date(d)) : '—'),
    money: (amount, currency = 'MKD') => new Intl.NumberFormat(loc(), {
      style: 'currency', currency, maximumFractionDigits: currency === 'MKD' ? 0 : 2,
    }).format(amount ?? 0),
  };
}
