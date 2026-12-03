import { newSession, registerFailure, lockedFor } from '../domain/auth.js';

// Device-local session and failed-attempt counters (prototype; production uses server sessions).
const KEY = 'solar-om.session';
const FAILS = 'solar-om.pinFails';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

export const session = {
  get: () => read(KEY, null),
  start(userId) { const s = newSession(userId, Date.now()); write(KEY, s); return s; },
  end() { write(KEY, null); },
  lockedFor: (userId) => lockedFor(read(FAILS, {}), userId, Date.now()),
  fail(userId) { write(FAILS, registerFailure(read(FAILS, {}), userId, Date.now())); },
  clearFails(userId) { const f = read(FAILS, {}); delete f[userId]; write(FAILS, f); },
};
