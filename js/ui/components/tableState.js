// Pure search → sort → paginate. Columns: {key, text?(row), sortValue?(row), searchable?}.
export function applyTableState(rows, columns, { q = '', sort = null, dir = 'asc', page = 1, pageSize = 25 } = {}) {
  const valueOf = (c, r) => (c.text ? c.text(r) : r[c.key]);
  let out = rows;
  const needle = String(q).trim().toLowerCase();
  if (needle) {
    const searchCols = columns.filter((c) => c.searchable !== false);
    out = out.filter((r) => searchCols.map((c) => valueOf(c, r) ?? '').join(' ').toLowerCase().includes(needle));
  }
  if (sort) {
    const col = columns.find((c) => c.key === sort);
    if (col) {
      const val = col.sortValue || ((r) => valueOf(col, r));
      out = [...out].sort((a, b) => {
        const x = val(a), y = val(b);
        const cmp = typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true });
        return dir === 'desc' ? -cmp : cmp;
      });
    }
  }
  const total = out.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(1, Number(page) || 1), pages);
  return {
    rows: out.slice((p - 1) * pageSize, p * pageSize),
    total, page: p, pages,
    from: total ? (p - 1) * pageSize + 1 : 0,
    to: Math.min(p * pageSize, total),
  };
}
