import { sha256 } from '../core/sha256.js';

// PROTOTYPE sign-in. PINs are stored only as salted SHA-256. Production replaces this with server authentication.
export const DEMO_PIN = '1234';
export const PIN_RE = /^\d{4,8}$/;
export const SESSION_MS = 12 * 3600 * 1000;
export const LOCK_ATTEMPTS = 5;
export const LOCK_MS = 60 * 1000;

export const pinHash = (salt, pin) => sha256(`${salt}:${pin}`);
export const verifyPin = (user, pin) => !!user?.pinHash && pinHash(user.pinSalt, String(pin ?? '')) === user.pinHash;
// Seed/migration salt: stable per user id so demo data stays deterministic.
export const seedSalt = (userId) => sha256(`solar-om:salt:${userId}`).slice(0, 16);
export const withDemoPin = (u) => ({ ...u, pinSalt: seedSalt(u.id), pinHash: pinHash(seedSalt(u.id), DEMO_PIN) });

export const newSession = (userId, nowMs) => ({ userId, startedAt: new Date(nowMs).toISOString(), expiresAt: new Date(nowMs + SESSION_MS).toISOString() });
// A session counts only for an existing, active user and before expiry.
export const sessionValid = (s, user, nowMs) => !!s && !!user && user.active && s.userId === user.id && nowMs < Date.parse(s.expiresAt);

// Failed-attempt bookkeeping (device-local). fails: { [userId]: { n, until } }.
export function registerFailure(fails, userId, nowMs) {
  const prev = fails[userId] || { n: 0, until: 0 };
  const n = (prev.until && prev.until <= nowMs ? 0 : prev.n) + 1; // a past lock starts a fresh count
  const locked = n >= LOCK_ATTEMPTS;
  return { ...fails, [userId]: { n: locked ? 0 : n, until: locked ? nowMs + LOCK_MS : 0 } };
}
export const lockedFor = (fails, userId, nowMs) => Math.max(0, (fails[userId]?.until || 0) - nowMs);
