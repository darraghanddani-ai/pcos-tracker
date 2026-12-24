// App controller: routing, events, setup, lock and forms.
import * as L from './logic.js';
import * as V from './vault.js';
import { S, init, onChange, saveEntry, saveEntries, deleteEntry, deleteEntries, saveSettings, importData, createNew, joinWith, connectDrive, disconnectDrive, fetchRemoteHeader, sync, kvSet } from './store.js';
import * as A from './auth.js';
import * as D from './drive.js';
import { esc, describe } from './ui-core.js';
import { todayView, calendarView, patternsView, healthView, reportsView, reportView } from './ui-main.js';
import { formView, blankDraft, validate, cleanDraft, alertsHtml } from './ui-forms.js';
import { lockView, modalPin, setupView, settingsView } from './ui-misc.js';

const ST = {
  view: 'boot', stack: [], vp: { calendar: {}, patterns: {}, reports: {}, report: {} },
  form: null, setup: { step: 'welcome' }, modal: null, buf: '', lockp: {}, toast: '',
  bioAvail: false, bioOn: false, lastView: '', afterEdit: null,
};
const app = document.getElementById('app');
const uid = () => L.uid();

const ctx = () => ({
  data: S.data, role: S.role, sync: S.sync, drive: S.drive, canEdit: A.canEdit(),
  p: ST.vp[ST.view] || {}, form: ST.form, setup: ST.setup, driveConfigured: D.configured(),
  bioAvail: ST.bioAvail, bioOn: ST.bioOn,
});

function modalDetail() {
  const e = S.data.entries[ST.modal.id];
  if (!e) return '';
  const q = describe(e, S.data);
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="Entry details"><div class="sheet">
    <h2 style="font-size:18px">${esc(q.title)}</h2><p class="muted small">${esc(L.fmtFull(e.date))} ${esc(e.time || '')}</p>
    ${q.sub ? `<p>${esc(q.sub)}</p>` : ''}${e.notes || e.text ? `<p>${esc(e.notes || e.text)}</p>` : ''}
    <button class="btn" data-a="unlockedit">Unlock editing</button><button class="btn sec small" data-a="closemodal">Close</button></div></div>`;
}

function render() {
  const sc = app.querySelector('.scroll');
  const top = sc ? sc.scrollTop : 0;
  if (ST.lastView === 'calendar' && sc) ST.calTop = top;
  const x = ctx();
  let html = '';
  if (ST.view === 'boot') html = '<div class="center"><p class="muted">Loading</p></div>';
  else if (ST.view === 'broken') html = `<div class="center"><h1 style="font-size:22px">Saved data could not be read</h1><p style="line-height:1.5">The data stored on this phone could not be decrypted. If it is also on Google Drive, you can start again and reconnect. Otherwise nothing has been deleted until you choose to.</p><button class="btn danger" data-a="resetall">Erase this phone's copy and start again</button></div>`;
  else if (ST.view === 'setup') html = setupView(x);
  else if (A.A.locked) html = lockView({ p: ST.lockp });
  else {
    switch (ST.view) {
      case 'today': html = todayView(x); break;
      case 'calendar': html = calendarView(x); break;
      case 'patterns': html = patternsView(x); break;
      case 'health': html = healthView(x); break;
      case 'reports': html = reportsView(x); break;
      case 'report': html = reportView(x); break;
      case 'settings': html = settingsView(x); break;
      case 'form': html = formView(x); break;
      default: html = todayView(x);
    }
    if (ST.modal) html += ST.modal.type === 'editpin' ? modalPin({ p: ST.modal }) : modalDetail();
  }
  if (ST.toast) html += `<div class="toast" role="status">${esc(ST.toast)}</div>`;
  app.innerHTML = html;
  const sc2 = app.querySelector('.scroll');
  if (sc2 && ST.lastView === ST.view) sc2.scrollTop = top;
  if (ST.view === 'calendar' && sc2) {
    if (ST.lastView === 'form' && ST.calTop != null && !ST.calJump) sc2.scrollTop = ST.calTop; // back from a form: same place
    else if (ST.lastView !== 'calendar' || ST.calJump) {
      const m = sc2.querySelector('.mon[data-cur="1"]');
      if (m) sc2.scrollTop += m.getBoundingClientRect().top - sc2.getBoundingClientRect().top - 2;
    }
    ST.calJump = false;
    const selEl = ST.vp.calendar.sel && sc2.querySelector(`.d[data-v="${ST.vp.calendar.sel}"]`);
    if (selEl) {
      selEl.classList.add('sel'); selEl.setAttribute('aria-pressed', 'true');
      if (ST.selScroll) selEl.scrollIntoView({ block: 'center' });
    }
    ST.selScroll = false;
  }
  ST.lastView = ST.view;
}

function toast(msg) {
  ST.toast = msg;
  render();
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { ST.toast = ''; render(); }, 2600);
}

function go(view) { ST.stack.push(ST.view); ST.view = view; render(); window.scrollTo(0, 0); }
function back() { ST.view = ST.stack.pop() || 'today'; ST.form = ST.view === 'form' ? ST.form : null; render(); }
function tab(v) { ST.stack = []; ST.view = v; ST.form = null; render(); }

// ---------- editing permission ----------
function requireEdit(then) {
  if (A.canEdit()) return true;
  ST.modal = { type: 'editpin', len: 0, err: '' };
  ST.buf = '';
  ST.afterEdit = then || null;
  render();
  return false;
}

// ---------- forms ----------
function openForm(type, o = {}) {
  if (!requireEdit(() => openForm(type, o))) return;
  let draft, id = null;
  if (o.id) {
    const e = S.data.entries[o.id];
    if (!e) return;
    id = o.id; draft = { ...blankDraft(e.type, e.date), ...e }; type = e.type;
  } else draft = blankDraft(type, o.date);
  if (type === 'symptom' && !draft.symptomId && S.data.settings.symptoms.length === 1) draft.symptomId = S.data.settings.symptoms[0].id;
  ST.form = { type, id, draft };
  ST.modal = null;
  go('form');
}

function updateAlert() {
  const slot = document.getElementById('alert-slot');
  if (slot && ST.form) slot.innerHTML = alertsHtml(ST.form.type, ST.form.draft);
}

async function submitForm() {
  if (ST.saving) return;
  if (!requireEdit()) return;
  const { type, draft } = ST.form;
  if (!ST.form.id && !ST.form.newId) ST.form.newId = uid();
  const id = ST.form.id || ST.form.newId;
  const err = validate(type, draft);
  if (err) return toast(err);
  const o = cleanDraft(type, draft);
  o.id = id;
  ST.saving = true;
  try { await saveEntry(o); } finally { ST.saving = false; }
  ST.form = null;
  ST.view = ST.stack.pop() || 'today';
  if (type === 'pain' && L.painAlert(draft)) { toast('Saved. Severe pain can need urgent care.'); return; }
  toast('Saved');
}

// ---------- period blocks ----------
const flowDay = (q, blockId) => ({
  id: `blk-${q.date}`, type: 'flow', date: q.date, level: q.level, clots: 'none', color: '', products: 0,
  soaked: false, faint: false, between: false, notes: '', planned: q.planned, auto: true, blockId, blockOpen: true,
});
let blockBusy = false;
const guarded = (fn) => async (...a) => { if (blockBusy) return; blockBusy = true; try { await fn(...a); } finally { blockBusy = false; } };
const blockStart = guarded(async (date) => {
  if (!requireEdit(() => blockStart(date))) return;
  const t = L.today();
  if (date > t) return toast('A period can only start today or earlier');
  const days = L.planBlock(S.data.entries, date, L.blockLength(S.data.entries, t), t);
  if (!days.length) return;
  const blockId = uid();
  await saveEntries(days.map((q) => flowDay(q, blockId)));
  if (!L.periodStarts(S.data.entries, t).includes(date)) {
    toast('Saved. This is less than 15 days after the last period started, so it counts as part of that cycle.');
    return;
  }
  toast(`Period added for ${days.length} days. Tap a day to change when it ended.`);
});
const blockExtend = guarded(async (date) => {
  if (!requireEdit(() => blockExtend(date))) return;
  const t = L.today();
  const run = L.runBefore(S.data.entries, date, L.EXTEND_GAP, t);
  if (!run) return;
  const days = L.planExtend(S.data.entries, run.end, date, t);
  if (!days.length) return;
  const last = L.flowEntriesBetween(S.data.entries, run.end, run.end)[0];
  await saveEntries(days.map((q) => flowDay(q, (last && last.blockId) || uid())));
  toast(`Period extended by ${days.length} ${days.length === 1 ? 'day' : 'days'}`);
});
const blockEnd = guarded(async (date) => {
  if (!requireEdit(() => blockEnd(date))) return;
  const t = L.today(), E = S.data.entries;
  const run = L.periodRun(E, date, t);
  if (!run) return;
  const later = L.flowEntriesBetween(E, L.addDays(date, 1), run.end);
  const manual = later.filter((e) => !e.auto && e.date <= t);
  if (manual.length && !confirm(`Remove the flow you logged on ${manual.length} ${manual.length === 1 ? 'day' : 'days'} after this one?`)) return;
  const open = L.flowEntriesBetween(E, run.start, date).filter((e) => e.blockOpen).map((e) => ({ ...e, blockOpen: false }));
  if (later.length) await deleteEntries(later.map((e) => e.id));
  if (open.length) await saveEntries(open);
  toast('Period end saved');
});
const blockDone = guarded(async () => {
  if (!requireEdit(() => blockDone())) return;
  const ob = L.openBlock(S.data.entries, L.today());
  if (!ob) return;
  await saveEntries(ob.ids.map((id) => ({ ...S.data.entries[id], blockOpen: false })));
  toast('Period marked as finished');
});
const blockMore = guarded(async () => {
  if (!requireEdit(() => blockMore())) return;
  const t = L.today();
  const ob = L.openBlock(S.data.entries, t);
  if (!ob) return;
  const to = ob.run.end < t ? t : L.addDays(t, 1);
  const days = L.planExtend(S.data.entries, ob.run.end, to, t);
  const last = L.flowEntriesBetween(S.data.entries, ob.run.end, ob.run.end)[0];
  if (days.length) await saveEntries(days.map((q) => flowDay(q, (last && last.blockId) || uid())));
  toast('Day added. You will be asked again on the last day.');
});

// ---------- PIN handling ----------
async function onDigit(d) {
  if (ST.view === 'setup' && ST.setup.step === 'pin') return setupDigit(d);
  if (ST.modal && ST.modal.type === 'editpin') return modalDigit(d);
  return lockDigit(d);
}
async function lockDigit(d) {
  if (ST.buf.length >= 6) return;
  ST.buf += d; ST.lockp = { ...ST.lockp, len: ST.buf.length, err: '', wait: 0 };
  if (ST.buf.length < 6) return render();
  const pin = ST.buf; ST.buf = '';
  const r = await A.tryPin(pin);
  if (r.ok) { A.unlock(); ST.lockp = {}; ST.view = 'today'; ST.stack = []; syncOnTap(); }
  else ST.lockp = { len: 0, bio: ST.bioOn, wait: r.wait, err: r.wait ? '' : `Wrong PIN. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left before a short wait.` };
  render();
}
async function modalDigit(d) {
  if (ST.buf.length >= 6) return;
  ST.buf += d; ST.modal.len = ST.buf.length; ST.modal.err = '';
  if (ST.buf.length < 6) return render();
  const pin = ST.buf; ST.buf = '';
  const r = await A.tryPin(pin);
  if (r.ok) {
    A.allowEditing(); const f = ST.afterEdit; ST.modal = null; ST.afterEdit = null; render();
    if (f) f();
    return;
  }
  ST.modal.len = 0; ST.modal.err = r.wait ? `Too many wrong attempts. Try again in ${Math.ceil(r.wait / 60)} min.` : `Wrong PIN. ${r.left} tries left before a short wait.`;
  render();
}
async function setupDigit(d) {
  const s = ST.setup;
  if (ST.buf.length >= 6) return;
  ST.buf += d; s.len = ST.buf.length; s.err = '';
  if (ST.buf.length < 6) return render();
  const pin = ST.buf; ST.buf = ''; s.len = 0;
  if (!s.first) { s.first = pin; s.pinFirst = true; return render(); }
  if (s.first !== pin) { s.first = ''; s.pinFirst = false; s.err = 'The PINs did not match. Start again.'; return render(); }
  await A.setPin(pin);
  s.first = ''; s.pinFirst = false;
  s.step = ST.bioAvail ? 'bio' : afterBio();
  if (s.step === 'done') return finishSetup();
  render();
}
const afterBio = () => (S.role === 'owner' && D.configured() ? 'drive' : 'done');

function lockApp() {
  if (ST.view === 'setup' || ST.view === 'boot') return;
  A.lock(); ST.buf = ''; ST.modal = null; ST.form = null; ST.stack = []; ST.view = 'today';
  ST.lockp = { len: 0, bio: ST.bioOn };
  render();
  autoBio();
}
// After a tap-to-unlock, a Google sign-in is allowed if the saved sign-in has run out.
function syncOnTap() {
  if (S.drive.connected) sync(!D.hasToken()).catch(() => {});
}
async function autoBio() {
  if (!ST.bioOn || !A.A.locked) return;
  if (await A.tryBiometric()) { A.unlock(); ST.lockp = {}; render(); }
}

// ---------- setup ----------
async function finishSetup() {
  A.unlock(); ST.setup = { step: 'welcome' }; ST.view = 'today'; ST.stack = [];
  render();
  if (S.drive.connected) sync(false);
}
async function setupStep(a, v) {
  const s = ST.setup;
  s.err = '';
  try {
    if (a === 'setup') {
      if (v === 'owner') s.step = 'pass';
      else if (!D.configured()) s.err = 'Drive sync is not set up in this copy of the app. See the setup guide.';
      else s.step = 'connect';
      if (s.err) { s.step = 'welcome'; toast(s.err); return; }
    } else if (a === 'setup-pass') {
      const p1 = (s.pp1 || '').trim(), p2 = (s.pp2 || '').trim();
      if (p1.length < 12) s.err = 'Use at least 12 characters, not counting spaces at the start or end.';
      else if (p1 !== p2) s.err = 'The two passphrases do not match.';
      else {
        s.busy = true; render();
        s.recovery = await createNew(p1);
        s.pp1 = s.pp2 = ''; s.busy = false; s.step = 'recovery';
      }
    } else if (a === 'setup-recovery') { s.recovery = ''; s.step = 'pin'; }
    else if (a === 'setup-connect') {
      s.busy = true; render();
      await D.signIn(true);
      const h = await fetchRemoteHeader();
      s.busy = false;
      if (!h) s.err = 'No data file found in Drive. Set up her phone first, let it sync, and share the PCOS Tracker folder with this Google account.';
      else { s.header = h; s.step = 'secret'; }
    } else if (a === 'setup-resetpin') {
      s.busy = true; render();
      await V.openVault(S.header, (s.secret || '').trim(), s.which === 'rec' ? 'rec' : 'pass');
      await kvSet('fails', { count: 0, until: 0 });
      s.secret = ''; s.busy = false; s.step = 'pin';
    } else if (a === 'setup-which') s.which = v;
    else if (a === 'setup-secret') {
      s.busy = true; render();
      await joinWith(s.header, (s.secret || '').trim(), s.which === 'rec' ? 'rec' : 'pass');
      await connectDrive();
      if (S.sync.status === 'error') throw new Error('first-sync');
      s.secret = ''; s.busy = false; s.step = 'pin';
    } else if (a === 'setup-bio') {
      try { await A.enableBiometric(); ST.bioOn = true; s.step = afterBio(); }
      catch { s.err = 'Fingerprint could not be turned on for this phone. You can try again later in Settings.'; }
    } else if (a === 'setup-skipbio') s.step = afterBio();    else if (a === 'setup-drive') {
      s.busy = true; render();
      try { await connectDrive(); s.busy = false; return finishSetup(); }
      catch { s.busy = false; s.err = 'Could not connect to Google. Check the connection and try again, or skip for now.'; }
    } else if (a === 'setup-finish') return finishSetup();
    if (s.step === 'done') return finishSetup();
  } catch (e) {
    s.busy = false;
    const m = String(e.message || e);
    s.err = m.includes('Wrong') ? 'Wrong passphrase or recovery code.' : m === 'offline' ? 'No internet connection. Try again when online.' : m === 'first-sync' ? 'Could not read the data from Drive. Check the PCOS Tracker folder is shared with this account, then try again.' : 'Something went wrong. Please try again.';
  }
  render();
}

// ---------- downloads and sharing ----------
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function share() {
  const text = L.summaryText(S.data);
  try {
    if (navigator.share) await navigator.share({ title: 'PCOS summary', text });
    else { await navigator.clipboard.writeText(text); toast('Summary copied'); }
  } catch (e) { if (e && e.name !== 'AbortError') { try { await navigator.clipboard.writeText(text); toast('Summary copied'); } catch { toast('Could not share'); } } }
}

// ---------- click actions ----------
app.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || el.tagName === 'INPUT') return;
  const a = el.dataset.a, v = el.dataset.v;
  const f = ST.form && ST.form.draft;
  switch (a) {
    case 'tab': return tab(v);
    case 'go': ST.modal = null; return go(v);
    case 'back':
      if (ST.view === 'setup') { if (S.role) { ST.view = 'today'; ST.setup = { step: 'welcome' }; ST.stack = []; return render(); } ST.setup = { step: 'welcome' }; return render(); }
      return back();
    case 'lock': return lockApp();
    case 'new': return openForm(el.dataset.t, { date: el.dataset.date });
    case 'edit': return A.canEdit() ? openForm(null, { id: el.dataset.id }) : (ST.modal = { type: 'detail', id: el.dataset.id }, render());
    case 'delete':
      if (!requireEdit()) return;
      if (confirm('Delete this entry?')) { await deleteEntry(ST.form.id); ST.form = null; ST.view = ST.stack.pop() || 'today'; toast('Deleted'); }
      return;
    case 'pick': f[el.dataset.f] = f[el.dataset.f] === v && el.dataset.f !== 'level' && el.dataset.f !== 'clots' && el.dataset.f !== 'kind' && el.dataset.f !== 'symptomId' && el.dataset.f !== 'newKind' && el.dataset.f !== 'value' ? '' : v; return render();
    case 'chip': { const k = el.dataset.f; const arr = f[k] || []; f[k] = arr.includes(v) ? arr.filter((q) => q !== v) : [...arr, v]; return render(); }
    case 'step': { f.products = Math.max(0, (Number(f.products) || 0) + Number(v)); const n = document.getElementById('prod-num'); if (n) n.textContent = f.products; return; }
    case 'addsym': {
      if (!requireEdit()) return;
      const name = (f.newName || '').trim();
      if (!name) return toast('Type the symptom name first');
      const id = uid();
      await saveSettings({ symptoms: [...S.data.settings.symptoms, { id, name, kind: f.newKind || 'scale' }] });
      f.symptomId = id; f.newName = ''; return render();
    }
    case 'seldate': ST.vp.calendar.sel = ST.vp.calendar.sel === v ? null : v; ST.selScroll = true; return render();
    case 'selclose': ST.vp.calendar.sel = null; return render();
    case 'caltoday': ST.vp.calendar.sel = null; ST.calJump = true; return render();
    case 'calkey': ST.vp.calendar.key = !ST.vp.calendar.key; return render();
    case 'blockstart': return blockStart(v);
    case 'blockextend': return blockExtend(v);
    case 'blockend': return blockEnd(v);
    case 'blockdone': return blockDone();
    case 'blockmore': return blockMore();
    case 'pmode': ST.vp.patterns.mode = v; return render();
    case 'pn': ST.vp.patterns.n = v; return render();
    case 'range': ST.vp.reports.range = v; return render();
    case 'report': ST.vp.report.days = v; return go('report');
    case 'print': return window.print();
    case 'share': return share();
    case 'csv': return download(`pcos-tracker-${L.today()}.csv`, L.toCSV(S.data), 'text/csv');
    case 'exportjson': return download(`pcos-tracker-backup-${L.today()}.json`, JSON.stringify(S.data), 'application/json');
    case 'syncnow': if (!S.drive.connected) return go('settings'); await sync(true); return;
    case 'connect': try { await connectDrive(); toast('Connected'); } catch { toast('Could not connect to Google'); } return;
    case 'disconnect': if (confirm('Disconnect from Google Drive? Data stays on this phone.')) await disconnectDrive(); return;
    case 'unlockedit': ST.modal = null; return requireEdit(() => {});
    case 'closemodal': ST.modal = null; ST.afterEdit = null; ST.buf = ''; return render();
    case 'digit': return onDigit(v);
    case 'del': ST.buf = ST.buf.slice(0, -1); if (ST.view === 'setup') ST.setup.len = ST.buf.length; else if (ST.modal) ST.modal.len = ST.buf.length; else ST.lockp.len = ST.buf.length; return render();
    case 'forgotpin': ST.setup = { step: 'resetpin' }; ST.view = 'setup'; ST.buf = ''; return render();
    case 'bio': if (await A.tryBiometric()) { A.unlock(); ST.lockp = {}; render(); syncOnTap(); } return;
    case 'chpin': if (!requireEdit()) return; ST.setup = { step: 'pin' }; ST.stack.push('settings'); ST.view = 'setup'; ST.buf = ''; return render();
    case 'togglebio':
      if (ST.bioOn) { await A.disableBiometric(); ST.bioOn = false; }
      else { try { await A.enableBiometric(); ST.bioOn = true; } catch { toast('Fingerprint could not be turned on'); } }
      return render();
    case 'addcare': {
      if (!requireEdit()) return;
      const g = (id) => (document.getElementById(id).value || '').trim();
      if (!g('c-role') && !g('c-name')) return toast('Enter a role or name');
      await saveSettings({ careTeam: [...S.data.settings.careTeam, { role: g('c-role') || 'Contact', name: g('c-name'), phone: g('c-phone') }] }); return;
    }
    case 'rmcare': if (!requireEdit()) return; await saveSettings({ careTeam: S.data.settings.careTeam.filter((_, i) => i !== Number(v)) }); return;
    case 'addsym2': case 'suggest': {
      if (!requireEdit()) return;
      const name = a === 'suggest' ? v : (document.getElementById('sym-new').value || '').trim();
      if (!name) return toast('Type a symptom name');
      await saveSettings({ symptoms: [...S.data.settings.symptoms, { id: uid(), name, kind: 'scale' }] }); return;
    }
    case 'rmsym': if (!requireEdit()) return; if (confirm('Remove this symptom from the list? Past entries are kept.')) await saveSettings({ symptoms: S.data.settings.symptoms.filter((q) => q.id !== v) }); return;
    case 'resetall': if (confirm('Erase everything stored on this phone?')) { indexedDB.deleteDatabase('pcos-tracker'); location.reload(); } return;
    default:
      if (a.startsWith('setup')) return setupStep(a, v);
  }
});

// ---------- inputs ----------
app.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.range && ST.form) {
    const f = ST.form.draft, k = t.dataset.range;
    f[k] = Number(t.value);
    const n = document.getElementById(k === 'intensity' ? 'pain-num' : 'sym-num');
    if (n) { n.textContent = t.value; if (k === 'intensity') n.style.color = f[k] >= 7 ? 'var(--red)' : 'var(--plum)'; }
    const w = document.getElementById('pain-word');
    if (w) w.textContent = f.intensity >= 7 ? 'Severe' : f.intensity >= 4 ? 'Moderate' : f.intensity > 0 ? 'Mild' : 'None';
    updateAlert();
  } else if (t.dataset.in) {
    if (ST.view === 'setup') ST.setup[t.dataset.in] = t.value;
    else if (ST.form) ST.form.draft[t.dataset.in] = t.value;
  }
});
app.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.dataset.chk) {
    if (ST.view === 'setup') { ST.setup[t.dataset.chk] = t.checked; return render(); }
    if (ST.form) { ST.form.draft[t.dataset.chk] = t.checked; updateAlert(); }
  } else if (t.dataset.set) {
    if (!requireEdit()) { render(); return; }
    const k = t.dataset.set;
    if (k === 'cmin' || k === 'cmax') {
      const r = { ...S.data.settings.cycleRange }; r[k === 'cmin' ? 'min' : 'max'] = Math.max(15, Math.min(90, Number(t.value) || r[k === 'cmin' ? 'min' : 'max']));
      if (r.min > r.max) return toast('Shortest cannot be longer than longest');
      await saveSettings({ cycleRange: r });
    } else if (k === 'reportIntercourse') await saveSettings({ reportIntercourse: t.checked, reportIntercourseAt: Date.now() });
    else await saveSettings({ [k]: t.type === 'checkbox' ? t.checked : t.value.trim() });
  } else if (t.dataset.a === 'import' && t.files[0]) {
    if (!requireEdit()) return;
    try { const obj = JSON.parse(await t.files[0].text()); if (!obj.entries) throw new Error('bad'); await importData(obj); toast('Backup imported'); }
    catch { toast('That file is not a valid backup'); }
  }
});
app.addEventListener('submit', (ev) => { ev.preventDefault(); submitForm(); });

// ---------- locking when away ----------
let hiddenAt = 0, idle;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 60000) lockApp();
});
const bump = () => { clearTimeout(idle); idle = setTimeout(lockApp, 3 * 60 * 1000); };
['pointerdown', 'keydown'].forEach((e) => document.addEventListener(e, bump, { passive: true }));

onChange(() => {
  const el = document.activeElement;
  if (ST.view === 'form' || ST.view === 'setup' || ST.modal || (el && /INPUT|TEXTAREA/.test(el.tagName))) return;
  render();
});

// ---------- start ----------
(async function start() {
  render();
  ST.bioAvail = await A.biometricAvailable();
  ST.bioOn = await A.biometricEnabled();
  const status = await init();
  if (status === 'broken') ST.view = 'broken';
  else if (status === 'setup') ST.view = 'setup';
  else if (!(await A.hasPin())) { ST.view = 'setup'; ST.setup = { step: 'pin' }; }
  else { ST.view = 'today'; ST.lockp = { len: 0, bio: ST.bioOn }; A.A.locked = true; }
  render();
  if (status === 'ready') { autoBio(); bump(); sync(false).catch(() => {}); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
