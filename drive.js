// Google Drive access through the browser. Only encrypted files are uploaded.
import { CLIENT_ID, DATA_FILE, FOLDER_NAME } from './config.js';

const SCOPE = 'https://www.googleapis.com/auth/drive';
let token = null;
let tokenExp = 0;
let tokenClient = null;
let gisPromise = null;

export const configured = () => !!CLIENT_ID;
export const hasToken = () => !!token && Date.now() < tokenExp - 30000;

function loadGIS() {
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    if (window.google && google.accounts && google.accounts.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisPromise = null; reject(new Error('offline')); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

// interactive=true shows Google's sign-in popup (must come from a tap). false only uses a token already held.
export async function signIn(interactive) {
  if (!CLIENT_ID) throw new Error('not-configured');
  if (hasToken()) return token;
  // Background attempts must never open Google's window: on a phone it steals focus, and when it
  // closes the app sees itself return and tries again, which loops. Only a tap may open it.
  if (!interactive) throw new Error('needs-signin');
  if (!navigator.onLine) throw new Error('offline');
  await loadGIS();
  return new Promise((resolve, reject) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error));
        token = r.access_token;
        tokenExp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
        resolve(token);
      },
      error_callback: (e) => reject(new Error((e && e.type) || 'signin-failed')),
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  if (token && window.google && google.accounts) google.accounts.oauth2.revoke(token, () => {});
  token = null; tokenExp = 0;
}

async function api(url, opts = {}) {
  if (!hasToken()) throw new Error('needs-signin');
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (r.status === 401) { token = null; throw new Error('needs-signin'); }
  if (!r.ok) throw new Error('drive-' + r.status);
  return r;
}

const Q = (s) => encodeURIComponent(s);

export async function findFile(name = DATA_FILE) {
  const r = await api(
    `https://www.googleapis.com/drive/v3/files?q=${Q(`name='${name}' and trashed=false`)}&fields=files(id,name,parents,modifiedTime)&orderBy=modifiedTime desc&pageSize=5`
  );
  const j = await r.json();
  return (j.files || [])[0] || null;
}

async function ensureFolder() {
  const r = await api(
    `https://www.googleapis.com/drive/v3/files?q=${Q(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)}&fields=files(id)&pageSize=1`
  );
  const j = await r.json();
  if (j.files && j.files[0]) return j.files[0].id;
  const c = await api('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return (await c.json()).id;
}

export async function download(id) {
  const r = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
  return r.json();
}

function multipart(meta, obj) {
  const b = 'pcosb' + Math.random().toString(36).slice(2);
  const body =
    `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(obj)}\r\n--${b}--`;
  return { body, type: `multipart/related; boundary=${b}` };
}

export async function create(obj, name = DATA_FILE, parents) {
  const folder = parents && parents.length ? parents : [await ensureFolder()];
  const m = multipart({ name, mimeType: 'application/json', parents: folder }, obj);
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,parents', {
    method: 'POST', headers: { 'Content-Type': m.type }, body: m.body,
  });
  return r.json();
}

export async function update(id, obj) {
  const r = await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&fields=id`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj),
  });
  return r.json();
}
