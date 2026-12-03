// Shared input rules. Each rule returns null (valid) or an error code that has a translation under err.*.
// Used by forms (inline messages) and by domain actions (authoritative check).
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const blank = (v) => v === undefined || v === null || String(v).trim() === '';

export const rules = {
  required: () => (v) => (blank(v) ? 'required' : null),
  minLen: (n) => (v) => (!blank(v) && String(v).trim().length < n ? 'too_short' : null),
  maxLen: (n) => (v) => (!blank(v) && String(v).trim().length > n ? 'too_long' : null),
  int: () => (v) => (!blank(v) && !Number.isInteger(Number(v)) ? 'invalid_number' : null),
  number: ({ min = -Infinity, max = Infinity } = {}) => (v) => {
    if (blank(v)) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? null : 'invalid_number';
  },
  date: () => (v) => {
    if (blank(v)) return null;
    if (!DATE.test(String(v))) return 'invalid_date';
    const d = new Date(`${v}T00:00:00Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? 'invalid_date' : null;
  },
  email: () => (v) => (!blank(v) && !EMAIL.test(String(v).trim()) ? 'invalid_email' : null),
  pattern: (re, code = 'invalid_format') => (v) => (!blank(v) && !re.test(String(v)) ? code : null),
  oneOf: (list) => (v) => (!blank(v) && !list.includes(v) ? 'invalid_field' : null),
};

// First failing rule wins. `checks` is an array of rule functions.
export function check(value, checks = []) {
  for (const r of checks) { const e = r(value); if (e) return e; }
  return null;
}

// { field: [rules] } over a values object → { field: code } for failing fields only.
export function validateAll(values, schema) {
  const out = {};
  for (const [k, checks] of Object.entries(schema)) { const e = check(values[k], checks); if (e) out[k] = e; }
  return out;
}
