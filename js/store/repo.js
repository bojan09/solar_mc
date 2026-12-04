import { COLLECTIONS } from './collections.js';

// In-memory cache with optional write-through persistence adapter.
// Domain code depends only on this interface, so it can be swapped for an HTTP API later.
export function createRepo(adapter = null, { onError = (e) => console.error(e) } = {}) {
  const data = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()]));
  const col = (c) => {
    const m = data[c];
    if (!m) throw new Error(`unknown collection: ${c}`);
    return m;
  };
  const repo = {
    version: 0,
    async load() {
      if (!adapter) return;
      for (const c of COLLECTIONS) for (const rec of await adapter.getAll(c)) data[c].set(rec.id, rec);
      repo.version++;
    },
    get: (c, id) => col(c).get(id) ?? null,
    all: (c) => [...col(c).values()],
    where: (c, pred) => repo.all(c).filter(pred),
    count: (c) => col(c).size,
    put(c, rec) {
      col(c).set(rec.id, rec);
      repo.version++;
      if (adapter) Promise.resolve(adapter.put(c, rec)).catch(onError);
      return rec;
    },
    // Many records in one persistence transaction (bulk imports). Memory is updated synchronously.
    putMany(c, recs) {
      if (!recs.length) return;
      const m = col(c);
      for (const r of recs) m.set(r.id, r);
      repo.version++;
      if (adapter) Promise.resolve(adapter.bulkPut(c, recs)).catch(onError);
    },
    remove(c, id) {
      col(c).delete(id);
      repo.version++;
      if (adapter) Promise.resolve(adapter.delete(c, id)).catch(onError);
    },
    async bulkPut(c, recs) {
      const m = col(c);
      for (const r of recs) m.set(r.id, r);
      repo.version++;
      if (adapter) await adapter.bulkPut(c, recs);
    },
    async clear() {
      for (const c of COLLECTIONS) data[c].clear();
      repo.version++;
      if (adapter) await adapter.clearAll();
    },
  };
  return repo;
}
