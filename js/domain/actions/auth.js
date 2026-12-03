import { verifyPin, pinHash, PIN_RE } from '../auth.js';
import { sha256 } from '../../core/sha256.js';

const userAudit = (ctx, key) => ({ entityType: 'user', entityId: ctx.actor.id, summary: { key, params: { name: ctx.actor.name } } });

// The actor is the user signing in; the PIN is checked here so every sign-in is audited the same way.
export const login = {
  cap: 'view',
  validate(ctx, { pin }) { return verifyPin(ctx.repo.get('users', ctx.actor.id), pin) ? null : 'invalid_pin'; },
  apply(ctx) { return { writes: [], ...userAudit(ctx, 'audit.auth.login') }; },
};

export const logout = {
  cap: 'view',
  apply(ctx) { return { writes: [], ...userAudit(ctx, 'audit.auth.logout') }; },
};

export const changePin = {
  cap: 'view',
  validate(ctx, { current, next }) {
    if (!verifyPin(ctx.repo.get('users', ctx.actor.id), current)) return 'invalid_pin';
    if (!PIN_RE.test(String(next || ''))) return 'invalid_pin_format';
    return String(next) === String(current) ? 'no_change' : null;
  },
  apply(ctx, { next }) {
    const u = ctx.repo.get('users', ctx.actor.id);
    const salt = sha256(`${ctx.newId('salt')}:${ctx.now}`).slice(0, 16);
    return {
      writes: [{ collection: 'users', record: { ...u, pinSalt: salt, pinHash: pinHash(salt, String(next)), updatedAt: ctx.now, updatedBy: u.id } }],
      ...userAudit(ctx, 'audit.auth.changePin'),
    };
  },
};
