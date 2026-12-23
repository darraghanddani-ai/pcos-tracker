// App lock: 6-digit PIN with lockouts, optional fingerprint, view-only mode for the partner.
import * as V from './vault.js';
import { kvGet, kvSet, S } from './store.js';

export const A = { locked: true, editUntil: 0 };
export const EDIT_MINUTES = 5;
export const canEdit = () => S.role === 'owner' || Date.now() < A.editUntil;

export const hasPin = async () => !!(await kvGet('pin'));
export const setPin = async (pin) => kvSet('pin', await V.hashPin(pin));

export async function waitLeft() {
  const f = (await kvGet('fails')) || { count: 0, until: 0 };
  return Math.max(0, Math.ceil((f.until - Date.now()) / 1000));
}

export async function tryPin(pin) {
  const w = await waitLeft();
  if (w > 0) return { ok: false, wait: w };
  const f = (await kvGet('fails')) || { count: 0, until: 0 };
  if (await V.verifyPin(pin, await kvGet('pin'))) {
    await kvSet('fails', { count: 0, until: 0 });
    return { ok: true };
  }
  const count = f.count + 1;
  const secs = V.lockoutSeconds(count);
  await kvSet('fails', { count, until: secs ? Date.now() + secs * 1000 : 0 });
  return { ok: false, wait: secs, left: secs ? 0 : 5 - (count % 5) };
}

export function unlock() { A.locked = false; }
export function lock() { A.locked = true; A.editUntil = 0; }
export function allowEditing() { A.editUntil = Date.now() + EDIT_MINUTES * 60 * 1000; }

// ----- fingerprint (WebAuthn platform authenticator, checked on this phone only) -----
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
export async function biometricAvailable() {
  try {
    return !!(window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()));
  } catch { return false; }
}
export const biometricEnabled = async () => !!(await kvGet('cred'));
export async function enableBiometric() {
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: rand(32),
      rp: { name: 'PCOS Tracker' },
      user: { id: rand(16), name: 'pcos-tracker', displayName: 'PCOS Tracker' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
    },
  });
  await kvSet('cred', V.toB64(cred.rawId));
}
export async function disableBiometric() { await kvSet('cred', null); }
export async function tryBiometric() {
  const id = await kvGet('cred');
  if (!id) return false;
  try {
    const r = await navigator.credentials.get({
      publicKey: {
        challenge: rand(32),
        allowCredentials: [{ type: 'public-key', id: V.fromB64(id) }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return !!r;
  } catch { return false; }
}
