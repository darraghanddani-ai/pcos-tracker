// Encryption. A random data key encrypts everything. That key is stored "wrapped" (encrypted)
// twice: once under the passphrase and once under a recovery code. Only wrapped copies and
// ciphertext ever leave the phone.

const enc = new TextEncoder();
const dec = new TextDecoder();
const ITER = 600000;

export const toB64 = (buf) => {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

async function kek(secret, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']
  );
}

async function wrap(dataKey, secret, iter) {
  const salt = rand(16), iv = rand(12);
  const k = await kek(secret, salt, iter);
  const ct = await crypto.subtle.wrapKey('raw', dataKey, k, { name: 'AES-GCM', iv });
  return { salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}

export const normaliseRecovery = (s) => String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');

export function makeRecoveryCode() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = rand(24);
  let out = '';
  for (const b of bytes) out += alphabet[b % 32];
  return out.match(/.{1,4}/g).join('-');
}

export async function createVault(passphrase, iter = ITER) {
  const extractable = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const recovery = makeRecoveryCode();
  const header = {
    v: 1, iter,
    pass: await wrap(extractable, passphrase, iter),
    rec: await wrap(extractable, normaliseRecovery(recovery), iter),
  };
  const key = await openVault(header, passphrase, 'pass'); // non-extractable copy for daily use
  return { key, header, recovery };
}

export async function openVault(header, secret, which = 'pass') {
  const w = header && header[which];
  if (!w || !Number.isInteger(header.iter) || header.iter < 1000 || header.iter > 2000000) throw new Error('Unreadable data header');
  const s = which === 'rec' ? normaliseRecovery(secret) : secret;
  const k = await kek(s, fromB64(w.salt), header.iter);
  try {
    return await crypto.subtle.unwrapKey(
      'raw', fromB64(w.ct), k, { name: 'AES-GCM', iv: fromB64(w.iv) },
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  } catch {
    throw new Error('Wrong passphrase or recovery code');
  }
}

export async function encryptJSON(key, obj) {
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { iv: toB64(iv), ct: toB64(ct) };
}

export async function decryptJSON(key, blob) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(blob.iv) }, key, fromB64(blob.ct));
  return JSON.parse(dec.decode(pt));
}

// App PIN (device-local lock). Not an encryption key.
export async function hashPin(pin, saltB64) {
  const salt = saltB64 ? fromB64(saltB64) : rand(16);
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, base, 256);
  return { salt: toB64(salt), hash: toB64(bits) };
}
export async function verifyPin(pin, stored) {
  if (!stored) return false;
  const { hash } = await hashPin(pin, stored.salt);
  return hash === stored.hash;
}

// Wait time after wrong PINs: none for 4 tries, then 1 minute, 5 minutes, 30 minutes, 2 hours.
export function lockoutSeconds(failCount) {
  if (failCount < 5 || failCount % 5 !== 0) return 0;
  const tier = Math.min(Math.floor(failCount / 5) - 1, 3);
  return [60, 300, 1800, 7200][tier];
}
