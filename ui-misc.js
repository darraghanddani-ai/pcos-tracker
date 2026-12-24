// Settings, first-time setup, lock screen and dialogs.
import * as L from './logic.js';
import { esc, icon, hdrBack, SUGGESTED_SYMPTOMS, VERSION } from './ui-core.js';

const dots = (n) => `<div class="pinrow" aria-label="${n} of 6 digits entered">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div>`;
export const pad = (hasBio) => `<div class="pad" role="group" aria-label="PIN keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-a="digit" data-v="${n}" aria-label="${n}">${n}</button>`).join('')}
  ${hasBio ? `<button class="ghost" data-a="bio" aria-label="Use fingerprint">${icon('finger', 26)}</button>` : '<button class="ghost" disabled></button>'}<button data-a="digit" data-v="0" aria-label="0">0</button><button class="ghost" data-a="del" aria-label="Delete last digit">Delete</button></div>`;

export function lockView(x) {
  return `<div class="center"><div style="text-align:center"><div class="ti plum" style="width:56px;height:56px;border-radius:16px;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;background:var(--plum-bg);color:var(--plum)">${icon('lock', 28)}</div>
    <h1 style="font-size:24px">PCOS Tracker</h1><p class="muted" style="margin-top:4px;font-size:14px">${x.p.wait ? `Too many wrong attempts. Try again in ${Math.ceil(x.p.wait / 60) > 1 ? Math.ceil(x.p.wait / 60) + ' minutes' : x.p.wait + ' seconds'}.` : 'Enter your 6-digit PIN'}</p></div>
    ${dots(x.p.len || 0)}${x.p.err ? `<p role="alert" style="text-align:center;color:var(--red);font-size:14px">${esc(x.p.err)}</p>` : ''}
    ${pad(x.p.bio)}<button class="btn sec small" data-a="forgotpin" style="max-width:300px;margin:0 auto">Forgot PIN?</button></div>`;
}

export function modalPin(x) {
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="Enter PIN to edit"><div class="sheet">
    <h2 style="font-size:18px">Enter PIN to unlock editing</h2><p class="muted small">Editing locks again after 5 minutes.</p>
    ${dots(x.p.len || 0)}${x.p.err ? `<p role="alert" style="text-align:center;color:var(--red);font-size:14px">${esc(x.p.err)}</p>` : ''}
    ${pad(false)}<button class="btn sec small" data-a="closemodal">Cancel</button></div></div>`;
}

// ---------------- Setup ----------------
export function setupView(x) {
  const s = x.setup;
  const wrapC = (inner) => `<div class="center">${inner}</div>`;
  const err = s.err ? `<p role="alert" style="color:var(--red);font-size:14px">${esc(s.err)}</p>` : '';
  const busy = s.busy ? 'disabled' : '';
  switch (s.step) {
    case 'welcome':
      return wrapC(`<div><h1 style="font-size:28px">PCOS Tracker</h1><p class="muted" style="margin-top:8px;line-height:1.5">A private tracker for periods, ovulation, pain and PCOS symptoms. Data is encrypted before it leaves this phone.</p></div>
        <button class="btn" data-a="setup" data-v="owner">Set up on her phone</button>
        <button class="btn sec" data-a="setup" data-v="viewer">Connect a second phone (view only)</button>`);
    case 'pass':
      return wrapC(`${hdrBack('Create a passphrase')}<p style="line-height:1.5">This passphrase encrypts everything. You will need it to connect another phone. Choose something long that you can remember, such as four unrelated words.</p>
        <div><label class="label" for="pp1">Passphrase (at least 12 characters)</label><input class="field" id="pp1" type="password" autocomplete="new-password" data-in="pp1" value="${esc(s.pp1 || '')}"></div>
        <div><label class="label" for="pp2">Type it again</label><input class="field" id="pp2" type="password" autocomplete="new-password" data-in="pp2" value="${esc(s.pp2 || '')}"></div>${err}
        <button class="btn" data-a="setup-pass" ${busy}>${s.busy ? 'Creating, please wait' : 'Continue'}</button>`);
    case 'recovery':
      return wrapC(`<h1 style="font-size:22px">Your recovery code</h1><p style="line-height:1.5">If the passphrase is ever forgotten, this code is the only way to get the data back. Write it down and keep it somewhere safe, away from the phone. It will not be shown again.</p>
        <div class="code">${esc(s.recovery)}</div>
        <label class="check"><input type="checkbox" data-chk="saved" ${s.saved ? 'checked' : ''}>I have written it down</label>
        <button class="btn" data-a="setup-recovery" ${s.saved ? '' : 'disabled'}>Continue</button>`);
    case 'resetpin':
      return wrapC(`${hdrBack('Reset your PIN')}<p style="line-height:1.5">Enter the passphrase, or the recovery code, to choose a new PIN. Nothing is deleted.</p>
        <div class="chips"><button class="chip" aria-pressed="${s.which !== 'rec'}" data-a="setup-which" data-v="pass">Passphrase</button><button class="chip" aria-pressed="${s.which === 'rec'}" data-a="setup-which" data-v="rec">Recovery code</button></div>
        <input class="field" type="password" autocomplete="off" aria-label="${s.which === 'rec' ? 'Recovery code' : 'Passphrase'}" data-in="secret" value="${esc(s.secret || '')}">${err}
        <button class="btn" data-a="setup-resetpin" ${busy}>${s.busy ? 'Checking, please wait' : 'Continue'}</button>`);
    case 'connect':
      return wrapC(`${hdrBack('Connect to the shared data')}<p style="line-height:1.5">Sign in with your own Google account. It needs access to the shared PCOS Tracker file in Google Drive.</p>${err}
        <button class="btn" data-a="setup-connect" ${busy}>${s.busy ? 'Connecting' : 'Sign in with Google'}</button>`);
    case 'secret':
      return wrapC(`${hdrBack('Unlock the data')}<p style="line-height:1.5">Enter the passphrase, or the recovery code if the passphrase is lost.</p>
        <div class="chips"><button class="chip" aria-pressed="${s.which !== 'rec'}" data-a="setup-which" data-v="pass">Passphrase</button><button class="chip" aria-pressed="${s.which === 'rec'}" data-a="setup-which" data-v="rec">Recovery code</button></div>
        <input class="field" type="password" autocomplete="off" aria-label="${s.which === 'rec' ? 'Recovery code' : 'Passphrase'}" data-in="secret" value="${esc(s.secret || '')}">${err}
        <button class="btn" data-a="setup-secret" ${busy}>${s.busy ? 'Unlocking, please wait' : 'Unlock'}</button>`);
    case 'pin':
      return wrapC(`<div style="text-align:center"><h1 style="font-size:22px">${s.pinFirst ? 'Confirm your PIN' : 'Choose a 6-digit PIN'}</h1><p class="muted" style="font-size:14px;margin-top:4px">${x.role === 'viewer' ? 'Used to open the app and to unlock editing.' : 'Used to open the app on this phone.'}</p></div>${dots(s.len || 0)}${err}${pad(false)}`);
    case 'bio':
      return wrapC(`<div style="text-align:center">${icon('finger', 48)}<h1 style="font-size:22px;margin-top:8px">Use your fingerprint?</h1><p class="muted" style="margin-top:6px;line-height:1.5">Open the app with the fingerprint you already use to unlock this phone. The PIN stays as the backup.</p></div>${err}
        <button class="btn" data-a="setup-bio">Turn on fingerprint</button><button class="btn sec" data-a="setup-skipbio">Not now</button>`);
    case 'drive':
      return wrapC(`<div><h1 style="font-size:22px">Back up to Google Drive?</h1><p class="muted" style="margin-top:6px;line-height:1.5">Syncs encrypted data to your Drive so it is backed up and can be shared with a second phone. You can do this later in Settings.</p></div>${err}
        <button class="btn" data-a="setup-drive" ${busy}>${s.busy ? 'Connecting' : 'Sign in with Google'}</button><button class="btn sec" data-a="setup-finish">Skip for now</button>`);
    default:
      return wrapC('<p>Loading</p>');
  }
}

// ---------------- Settings ----------------
export function settingsView(x) {
  const d = x.data, s = d.settings, drive = x.drive;
  const own = x.role === 'owner' || x.canEdit;
  const dis = own ? '' : 'disabled';
  const inp = (lbl, name, v, ph = '', type = 'text') => `<div><label class="label" for="s-${name}">${lbl}</label><input class="field" id="s-${name}" type="${type}" data-set="${name}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" ${dis}></div>`;
  const have = new Set((s.symptoms || []).map((q) => q.name.toLowerCase()));
  const sugg = SUGGESTED_SYMPTOMS.filter((n) => !have.has(n.toLowerCase()));
  return `${hdrBack('Settings')}<div class="scroll">
    ${x.role === 'viewer' && !x.canEdit ? `<div class="row between card tight"><span class="small">View only. Unlock editing to change settings.</span><button class="btn small sec" style="width:auto" data-a="unlockedit">Unlock</button></div>` : ''}
    <div class="card"><h2>Profile</h2><div class="list">${inp('Name', 'name', s.name)}${inp('Date of birth', 'dob', s.dob, '', 'date')}${inp('Allergies', 'allergies', s.allergies, 'Write none known if there are none')}${inp('Emergency contact', 'emergencyContact', s.emergencyContact, 'Name and phone')}</div></div>
    <div class="card"><h2>Care team</h2><div class="list">${(s.careTeam || []).map((c, i) => `<div class="row between card tight"><span style="font-size:14px"><b>${esc(c.role)}</b><br>${esc(c.name)}${c.phone ? ', ' + esc(c.phone) : ''}</span><button class="btn small danger" style="width:auto" data-a="rmcare" data-v="${i}" ${dis}>Remove</button></div>`).join('')}
      <div class="grid2"><input class="field" id="c-role" placeholder="GP, specialist, hospital" aria-label="Role" ${dis}><input class="field" id="c-name" placeholder="Name" aria-label="Name" ${dis}></div>
      <input class="field" id="c-phone" placeholder="Phone" aria-label="Phone" ${dis}><button class="btn sec small" data-a="addcare" ${dis}>Add to care team</button></div></div>
    <div class="card"><h2>Symptoms she tracks</h2><div class="list">${(s.symptoms || []).map((q) => `<div class="row between card tight"><span style="font-size:14px"><b>${esc(q.name)}</b> <span class="muted small">${q.kind === 'yesno' ? 'yes or no' : '0 to 10'}</span></span><button class="btn small danger" style="width:auto" data-a="rmsym" data-v="${esc(q.id)}" ${dis}>Remove</button></div>`).join('') || '<p class="muted" style="font-size:14px">None yet. Add her own below. Past entries are kept if a symptom is removed.</p>'}</div>
      <div class="row" style="margin-top:10px"><input class="field grow" id="sym-new" placeholder="New symptom" aria-label="New symptom name" ${dis}><button class="btn small sec" style="width:auto" data-a="addsym2" ${dis}>Add</button></div>
      ${sugg.length ? `<p class="small muted" style="margin:12px 0 8px">Suggestions to confirm with her</p><div class="chips">${sugg.map((n) => `<button class="chip" data-a="suggest" data-v="${esc(n)}" ${dis}>+ ${esc(n)}</button>`).join('')}</div>` : ''}</div>
    <div class="card"><h2>Typical cycle length</h2><p class="small muted" style="margin-bottom:10px">Used for predictions until enough cycles are logged.</p><div class="grid2">${inp('Shortest (days)', 'cmin', s.cycleRange.min, '', 'number')}${inp('Longest (days)', 'cmax', s.cycleRange.max, '', 'number')}</div></div>
    <div class="card"><h2>Google Drive sync</h2>
      ${!x.driveConfigured ? '<p class="small muted" style="line-height:1.5">Drive sync is not set up in this copy of the app yet. Follow the setup guide to add a Google client ID. Until then data is saved on this phone only.</p>'
      : drive.connected ? `<div class="kv"><span>Status</span><span>${esc(x.sync.msg)}</span></div><div class="kv" style="margin-top:6px"><span>Last sync</span><span>${drive.lastSyncAt ? esc(new Date(drive.lastSyncAt).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : 'never'}</span></div>
        <div class="grid2" style="margin-top:12px"><button class="btn small" data-a="syncnow">Sync now</button><button class="btn small danger" data-a="disconnect">Disconnect</button></div>`
      : '<p class="small muted" style="margin-bottom:10px">Not connected.</p><button class="btn small" data-a="connect">Sign in with Google</button>'}</div>
    <div class="card"><h2>Security</h2><div class="list">
      <button class="btn sec small" data-a="chpin">Change PIN</button>
      ${x.bioAvail ? `<button class="btn sec small" data-a="togglebio">${x.bioOn ? 'Turn off fingerprint' : 'Turn on fingerprint'}</button>` : ''}
      <button class="btn sec small" data-a="lock">Lock now</button></div>
      <p class="small muted" style="margin-top:10px;line-height:1.5">This phone is set up as <b>${x.role === 'owner' ? 'the main phone (full access)' : 'a view-only phone'}</b>. The app locks after a minute away. Everything is encrypted with the passphrase before it is stored or uploaded.</p></div>
    <div class="card"><h2>Doctor reports</h2>
      <label class="check"><input type="checkbox" data-set="reportIntercourse" ${s.reportIntercourse ? 'checked' : ''} ${dis}>Include intercourse entries in reports and CSV</label>
      <p class="small muted" style="margin-top:10px;line-height:1.5">Off by default. The backup file always includes everything.</p></div>
    <div class="card"><h2>Backup and export</h2><div class="list">
      <button class="btn sec small" data-a="csv">Download CSV</button><button class="btn sec small" data-a="exportjson">Download backup file</button>
      <label class="btn sec small" style="cursor:pointer" ${own ? '' : 'aria-disabled="true"'}>Import backup file<input type="file" accept=".json,application/json" data-a="import" hidden ${dis}></label></div>
      <p class="small muted" style="margin-top:10px;line-height:1.5">The backup file is readable by anyone who has it. Keep it somewhere safe.</p></div>
    <p class="small muted" style="text-align:center">PCOS Tracker version ${VERSION}</p>
  </div>`;
}
