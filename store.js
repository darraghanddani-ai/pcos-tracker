// App state, encrypted local storage (IndexedDB) and Drive sync.
import { emptyData, uid, merge, today, sanitizeEntries, normSettings } from './logic.js';
import * as V from './vault.js';
import * as D from './drive.js';

// ---------- tiny key-value store ----------
let dbp;
const open = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open('pcos-tracker', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
const db = () => dbp || (dbp = open());
export async function kvGet(k) {
  const d = await db();
  return new Promise((res, rej) => {
    const q = d.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
export async function kvSet(k, v) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', 'readwrite');
    t.objectStore('kv').put(v, k);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}
export async function kvDel(k) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', 'readwrite');
    t.objectStore('kv').delete(k);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

// ---------- state ----------
export const S = {
  data: emptyData(),
  key: null,
  header: null,
  role: null, // 'owner' (her) or 'viewer' (partner)
  drive: { connected: false, fileId: null, parents: null, lastSyncAt: 0, lastBackupAt: 0 },
  sync: { status: 'local', msg: '' },
};
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const notify = () => listeners.forEach((f) => f());
const who = () => (S.role === 'viewer' ? 'partner' : 'her');

export async function init() {
  S.role = (await kvGet('role')) || null;
  S.header = (await kvGet('header')) || null;
  S.key = (await kvGet('key')) || null;
  S.drive = { ...S.drive, ...((await kvGet('drive')) || {}) };
  if (!S.role || !S.header || !S.key) return 'setup';
  const blob = await kvGet('blob');
  if (blob) {
    try {
      const d = await V.decryptJSON(S.key, blob);
      S.data = { v: 1, entries: sanitizeEntries(d.entries), settings: normSettings(d.settings) };
    } catch { return 'broken'; }
  }
  refreshStatus();
  return 'ready';
}

let chain = Promise.resolve();
const persist = () => {
  const run = chain.catch(() => {}).then(async () => {
    await kvSet('blob', await V.encryptJSON(S.key, S.data));
  });
  chain = run;
  return run;
};
const persistDrive = () => kvSet('drive', S.drive);

export async function createNew(passphrase) {
  const { key, header, recovery } = await V.createVault(passphrase);
  S.key = key; S.header = header; S.role = 'owner'; S.data = emptyData();
  await kvSet('header', header); await kvSet('key', key); await kvSet('role', 'owner');
  await persist();
  refreshStatus();
  return recovery;
}

export async function joinWith(header, secret, which) {
  const key = await V.openVault(header, secret, which);
  S.key = key; S.header = header; S.role = 'viewer'; S.data = emptyData();
  await kvSet('header', header); await kvSet('key', key); await kvSet('role', 'viewer');
  await persist();
}

async function commit() {
  await persist();
  refreshStatus();
  notify();
  scheduleSync();
}

export function saveEntry(e) {
  const now = Date.now();
  const id = e.id || uid();
  const prev = S.data.entries[id];
  S.data.entries[id] = { ...prev, ...e, id, createdAt: (prev && prev.createdAt) || now, updatedAt: Math.max(now, ((prev && prev.updatedAt) || 0) + 1), deleted: false, by: (prev && prev.by) || who() };
  return commit();
}
// Save several entries with a single write (used when a whole period block is added).
export function saveEntries(list) {
  const now = Date.now();
  list.forEach((e, i) => {
    const id = e.id || uid();
    const prev = S.data.entries[id];
    S.data.entries[id] = { ...prev, ...e, id, createdAt: (prev && prev.createdAt) || now, updatedAt: Math.max(now + i, ((prev && prev.updatedAt) || 0) + 1), deleted: false, by: (prev && prev.by) || who() };
  });
  return commit();
}
export function deleteEntries(ids) {
  const now = Date.now();
  ids.forEach((id, i) => {
    const p = S.data.entries[id];
    if (!p) return;
    S.data.entries[id] = { id, type: p.type, date: p.date, createdAt: p.createdAt, updatedAt: Math.max(now + i, (p.updatedAt || 0) + 1), deleted: true };
  });
  return commit();
}
export function deleteEntry(id) {
  const p = S.data.entries[id];
  if (!p) return Promise.resolve();
  S.data.entries[id] = { id, type: p.type, date: p.date, createdAt: p.createdAt, updatedAt: Math.max(Date.now(), (p.updatedAt || 0) + 1), deleted: true };
  return commit();
}
export function saveSettings(patch) {
  S.data.settings = { ...S.data.settings, ...patch, updatedAt: Date.now() };
  return commit();
}
export async function importData(obj) {
  const clean = sanitizeEntries(obj && obj.entries);
  if (!Object.keys(clean).length) throw new Error('empty');
  const r = merge(S.data, { entries: clean, settings: obj.settings ? normSettings(obj.settings) : S.data.settings });
  S.data = r.data;
  await commit();
}

export function pendingCount() {
  const since = S.drive.lastSyncAt || 0;
  let n = Object.values(S.data.entries).filter((e) => (e.updatedAt || 0) > since).length;
  if ((S.data.settings.updatedAt || 0) > since) n++;
  return n;
}

function refreshStatus() {
  if (!D.configured() || !S.drive.connected) { S.sync = { status: 'local', msg: 'Phone only' }; return; }
  const n = pendingCount();
  if (S.sync.status === 'syncing') return;
  if (!navigator.onLine) S.sync = { status: 'offline', msg: n ? `Offline, ${n} waiting to sync` : 'Offline' };
  else if (!D.hasToken() && n) S.sync = { status: 'signin', msg: `${n} waiting. Sign in to sync` };
  else if (n) S.sync = { status: 'pending', msg: `${n} waiting to sync` };
  else S.sync = { status: 'synced', msg: 'All synced' };
}

// ---------- Drive sync ----------
let timer = null;
export function scheduleSync() {
  if (!D.configured() || !S.drive.connected) return;
  clearTimeout(timer);
  timer = setTimeout(() => sync(false).catch(() => {}), 2500);
}

export async function connectDrive() {
  await D.signIn(true);
  S.drive.connected = true;
  await persistDrive();
  return sync(true);
}

export async function disconnectDrive() {
  D.signOut();
  S.drive.connected = false;
  S.drive.fileId = null;
  await persistDrive();
  refreshStatus();
  notify();
}

const envelope = async () => ({ v: 1, header: S.header, blob: await V.encryptJSON(S.key, S.data) });

export async function fetchRemoteHeader() {
  const f = await D.findFile();
  if (!f) return null;
  const env = await D.download(f.id);
  S.drive.fileId = f.id; S.drive.parents = f.parents || null;
  return env.header || null;
}

let syncing = false;
let syncAgain = false;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

export async function sync(interactive) {
  if (!D.configured() || !S.drive.connected) return;
  if (syncing) { syncAgain = true; return; } // an edit made during a sync is picked up straight after
  syncing = true;
  const startedAt = Date.now();
  S.sync = { status: 'syncing', msg: 'Syncing' };
  notify();
  try {
    try { await withTimeout(D.signIn(!!interactive), interactive ? 120000 : 20000); } catch (e) {
      S.sync = { status: navigator.onLine ? 'signin' : 'offline', msg: navigator.onLine ? 'Sign in to sync' : 'Offline' };
      return;
    }
    const attempt = async () => {
      if (!S.drive.fileId) {
        const f = await D.findFile();
        if (f) { S.drive.fileId = f.id; S.drive.parents = f.parents || null; }
      }
      if (!S.drive.fileId) {
        if (S.role !== 'owner') throw new Error('no-file');
        const c = await D.create(await envelope());
        S.drive.fileId = c.id; S.drive.parents = c.parents || null;
        return;
      }
      const remote = await D.download(S.drive.fileId);
      let remoteData;
      try { remoteData = await V.decryptJSON(S.key, remote.blob); } catch { throw new Error('key-mismatch'); }
      const r = merge(S.data, remoteData);
      S.data = r.data;
      if (r.changedLocal) await persist();
      if (r.changedRemote) await D.update(S.drive.fileId, await envelope());
    };
    try { await attempt(); } catch (e) {
      if (String(e.message) === 'drive-404') { S.drive.fileId = null; await attempt(); } else throw e; // file was deleted or replaced
    }
    S.drive.lastSyncAt = startedAt;
    // dated backup copy about once a week
    if (Date.now() - (S.drive.lastBackupAt || 0) > 7 * 864e5) {
      try {
        await D.create(await envelope(), `pcos-tracker-backup-${today()}.json`, S.drive.parents);
        S.drive.lastBackupAt = Date.now();
      } catch { /* backup is best effort */ }
    }
    await persistDrive();
    refreshStatusAfterSync();
  } catch (e) {
    const m = String(e.message || e);
    S.sync = {
      status: m === 'needs-signin' ? 'signin' : 'error',
      msg: m === 'key-mismatch' ? 'Data on Drive was made with a different passphrase' :
        m === 'no-file' ? 'No data file found on Drive yet. Ask her to sync first' :
        m === 'needs-signin' ? 'Sign in to sync' : 'Could not sync. Will retry',
    };
  } finally {
    syncing = false;
    notify();
    if (syncAgain) { syncAgain = false; setTimeout(() => sync(false).catch(() => {}), 500); }
  }
}
function refreshStatusAfterSync() {
  S.sync = { status: 'synced', msg: 'All synced' };
  const n = pendingCount();
  if (n) S.sync = { status: 'pending', msg: `${n} waiting to sync` };
}

window.addEventListener('online', () => { refreshStatus(); notify(); scheduleSync(); });
window.addEventListener('offline', () => { refreshStatus(); notify(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(); });
setInterval(() => { if (S.drive.connected) sync(false); }, 5 * 60 * 1000);
