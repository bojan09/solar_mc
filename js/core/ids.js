// ULID-style ids: 10 chars of time + 16 chars of randomness, Crockford base32.
// Ids are immutable and are what QR codes encode; never derive them from names or serials.
const ENC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulid(time = Date.now(), rand = Math.random) {
  let t = Math.floor(time);
  let ts = '';
  for (let i = 0; i < 10; i++) { ts = ENC[t % 32] + ts; t = Math.floor(t / 32); }
  let r = '';
  for (let i = 0; i < 16; i++) r += ENC[Math.floor(rand() * 32)];
  return ts + r;
}

export function createIdGen(rand = Math.random, now = () => Date.now()) {
  return (prefix) => `${prefix}_${ulid(now(), rand)}`;
}
