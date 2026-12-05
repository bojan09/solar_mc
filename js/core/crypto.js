// Passphrase encryption for backup files (V2.5 P5): PBKDF2-SHA-256 → AES-256-GCM through WebCrypto. No dependencies.
// Layout: "SOBK1" | salt(16) | iv(12) | ciphertext+tag. A wrong passphrase or a modified file fails authentication.
const MAGIC = new TextEncoder().encode('SOBK1');
export const KDF = { iterations: 310000 };
const fail = (code) => Object.assign(new Error(code), { code });

export const isEncrypted = (bytes) => bytes.length > MAGIC.length + 28 && MAGIC.every((v, i) => bytes[i] === v);

async function key(pass, salt, usage) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: KDF.iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, usage);
}
export async function encryptBytes(bytes, passphrase) {
  if (String(passphrase || '').length < 8) throw fail('weak_passphrase');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: MAGIC }, await key(passphrase, salt, ['encrypt']), bytes));
  const out = new Uint8Array(MAGIC.length + 28 + ct.length);
  out.set(MAGIC, 0); out.set(salt, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(ct, MAGIC.length + 28);
  return out;
}
export async function decryptBytes(bytes, passphrase) {
  if (!isEncrypted(bytes)) throw fail('not_encrypted');
  const salt = bytes.subarray(MAGIC.length, MAGIC.length + 16), iv = bytes.subarray(MAGIC.length + 16, MAGIC.length + 28);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: MAGIC }, await key(String(passphrase || ''), salt, ['decrypt']), bytes.subarray(MAGIC.length + 28)));
  } catch { throw fail('bad_passphrase'); }
}
