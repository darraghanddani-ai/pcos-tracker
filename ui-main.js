// Main screens: Today, Calendar, Patterns, Health, Reports and the full report.
import * as L from './logic.js';
import { esc, icon, chips, tabs, syncPill, entryRow, describe, chartSvg, hdrBack, label, labels, WORSE, FEELS, EXTRAS, SIDES, painColors } from './ui-core.js';

const sortT = (a, b) => (a.time || '').localeCompare(b.time || '');
const ep = (n) => `${n} ${n === 1 ? 'episode' : 'episodes'}`;

function roleBar(x) {
  if (x.role !== 'viewer') return '';
  return x.canEdit
    ? `<div class="pill info" style="align-self:flex-start">Editing unlocked</div>`
    : `<div class="row between card tight"><span class="row small">${icon('eye', 18)} View only</span><button class="btn small sec" style="width:auto" data-a="unlockedit">Unlock editing</button></div>`;
}

// ---------------- Today ----------------
export function todayView(x) {
  const d = x.data, t = L.today(), p = L.predict(d, t);
  const todays = L.live(d.entries).filter((e) => e.date === t && ['pain', 'flow', 'symptom', 'ovulation'].includes(e.type)).sort(sortT);
  let cycle;
  if (!p.lastStart) {
    cycle = `<div class="card"><div class="label">CYCLE</div><p style="font-size:15px;line-height:1.5">Log the first day of a period to start predictions. Until then the app uses a typical range of ${p.min} to ${p.max} days.</p>
      <div style="margin-top:12px"><button class="btn sec" data-a="new" data-t="flow">Log a period</button></div></div>`;
  } else {
    const total = Math.max(p.max, p.cycleDay, 28);
    const per = Math.min(p.periodLen, total);
    const a = Math.max(per + 1, L.diffDays(p.ovulation.window[0], p.lastStart) + 1);
    const b = Math.max(a, L.diffDays(p.ovulation.window[1], p.lastStart) + 1);
    const pos = Math.min(99, Math.max(1, ((p.cycleDay - 0.5) / total) * 100));
    const ovTxt = p.ovulation.confirmed
      ? `Ovulation around ${L.fmtDate(p.ovulation.date)} (confirmed by a sign you logged)`
      : `Ovulation window ${L.fmtRange(p.ovulation.window[0], p.ovulation.window[1])}. Estimated, not confirmed.`;
    cycle = `<div class="card">
      <div class="row between" style="align-items:flex-start">
        <div><div class="small muted" style="font-weight:600;letter-spacing:.06em">CYCLE DAY</div><div class="big" style="color:var(--plum);margin-top:4px">${p.cycleDay}</div></div>
        <div style="text-align:right;font-size:14px;line-height:1.5">
          <div class="small muted">Next period likely</div>
          <div style="font-weight:600">${esc(L.fmtRange(p.nextStart[0], p.nextStart[1]))}</div>
          <div class="small muted" style="margin-top:4px">Usual cycle ${p.min} to ${p.max} days${p.basis === 'default' ? ' (typical range)' : ''}</div>
        </div>
      </div>
      <div style="position:relative;margin-top:16px"><div class="bar">
        <div style="flex:${per};background:var(--red)"></div>
        <div style="flex:${Math.max(0, a - 1 - per)};background:#D9C6D3"></div>
        <div style="flex:${b - a + 1};background:var(--teal)"></div>
        <div style="flex:${Math.max(0, total - b)};background:#D9C6D3"></div>
      </div><div style="position:absolute;left:${pos}%;top:-4px;width:4px;height:18px;border-radius:2px;background:var(--ink)"></div></div>
      <div class="legend" style="margin-top:10px"><span>Period</span><span>Estimated ovulation window</span></div>
      <p class="small muted" style="margin-top:8px">${esc(ovTxt)}</p>
      ${p.late ? `<div class="pill warn" style="margin-top:10px">Period is ${p.daysLate} day${p.daysLate === 1 ? '' : 's'} later than the expected range</div>` : ''}
    </div>`;
  }
  return `<div class="hdr"><div><div class="sub">${esc(L.fmtLong(t))}</div><h1>Today</h1></div>
    <div class="row">${syncPill(x.sync)}<button class="icon-btn" data-a="go" data-v="settings" aria-label="Settings">${icon('gear')}</button><button class="icon-btn" data-a="lock" aria-label="Lock app">${icon('lock')}</button></div></div>
  <div class="scroll">
    ${roleBar(x)}
    ${cycle}
    <div class="grid2">
      <button class="tile" data-a="new" data-t="pain"><span class="ti plum">${icon('pulse')}</span><span><b>Log pain</b><span class="s">0 to 10, side, type</span></span></button>
      <button class="tile" data-a="new" data-t="flow"><span class="ti red">${icon('drop')}</span><span><b>Log flow</b><span class="s">Heaviness, clots</span></span></button>
      <button class="tile" data-a="new" data-t="symptom"><span class="ti teal">${icon('list')}</span><span><b>Symptoms</b><span class="s">Her own list</span></span></button>
      <button class="tile" data-a="go" data-v="health"><span class="ti plum">${icon('plusbox')}</span><span><b>Meds and notes</b><span class="s">Medication, A&amp;E</span></span></button>
    </div>
    <button class="btn sec small" data-a="new" data-t="ovulation">Log ovulation test or sign</button>
    <div><div class="row between" style="margin-bottom:8px"><h2 style="font-size:16px">Logged today</h2><span class="small muted">${todays.length} ${todays.length === 1 ? 'entry' : 'entries'}</span></div>
      <div class="list">${todays.length ? todays.map((e) => entryRow(e, d)).join('') : '<p class="muted" style="font-size:14px">Nothing logged yet today.</p>'}</div></div>
    <button class="btn red" data-a="go" data-v="reports" style="background:var(--red-bg);color:var(--red);border:1.5px solid var(--red);justify-content:flex-start;font-size:14px;min-height:52px">${icon('alert')}<span class="grow" style="text-align:left">Emergency summary</span>${icon('next', 20)}</button>
  </div>${tabs('today')}`;
}

// ---------------- Calendar ----------------
export function calendarView(x) {
  const d = x.data, t = L.today();
  const month = x.p.month || t.slice(0, 7);
  const [Y, M] = month.split('-').map(Number);
  const first = `${month}-01`;
  const dowFirst = (L.fromISO(first).getDay() + 6) % 7; // Monday = 0
  const dm = L.dayMap(d.entries), pred = L.predict(d, t);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const iso = L.addDays(first, i - dowFirst);
    if (i >= 35 && iso.slice(0, 7) !== month) break;
    cells.push(iso);
  }
  const inRange = (iso, r) => r && iso >= r[0] && iso <= r[1];
  const future = (iso) => iso > t;
  const sel = x.p.sel || t;
  const grid = cells.map((iso) => {
    const m = dm[iso] || {};
    const cls = ['day'];
    if (iso.slice(0, 7) !== month) cls.push('out');
    if (m.flow >= 0) cls.push('per');
    if (future(iso) && pred.lastStart && inRange(iso, pred.nextStart)) cls.push('pp');
    if (pred.lastStart && pred.ovulation && inRange(iso, pred.ovulation.window) && (future(iso) || pred.ovulation.confirmed)) cls.push(pred.ovulation.confirmed ? 'ovc' : 'ov');
    if (iso === t) cls.push('today');
    if (iso === sel) cls.push('sel');
    const aria = `${L.fmtLong(iso)}${m.flow >= 0 ? ', period' : ''}${m.pain != null ? ', pain ' + m.pain : ''}${m.visit ? ', hospital or appointment' : ''}`;
    return `<button class="${cls.join(' ')}" data-a="seldate" data-v="${iso}" aria-label="${esc(aria)}">${Number(iso.slice(8))}${m.pain != null ? `<span class="pn ${m.pain >= 7 ? 'hi' : ''}">${m.pain}</span>` : ''}${m.visit ? '<span class="vt"></span>' : ''}</button>`;
  }).join('');
  const selEntries = L.live(d.entries).filter((e) => e.date === sel && e.type !== 'med' && e.type !== 'history').sort(sortT);
  const cd = L.periodStarts(d.entries).filter((s) => s <= sel).pop();
  const monthName = new Date(Y, M - 1, 1).toLocaleDateString('en-IE', { month: 'long', year: 'numeric' });
  const prev = M === 1 ? `${Y - 1}-12` : `${Y}-${L.pad(M - 1)}`, next = M === 12 ? `${Y + 1}-01` : `${Y}-${L.pad(M + 1)}`;
  return `<div class="hdr"><h1>Calendar</h1><div class="row" style="gap:2px">
    <button class="icon-btn plain" data-a="month" data-v="${prev}" aria-label="Previous month">${icon('back')}</button>
    <span style="font-weight:600;font-size:15px;min-width:110px;text-align:center">${esc(monthName)}</span>
    <button class="icon-btn plain" data-a="month" data-v="${next}" aria-label="Next month">${icon('next')}</button></div></div>
  <div class="scroll">
    <div><div class="cal" style="margin-bottom:4px">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((n) => `<span class="dow">${n}</span>`).join('')}</div><div class="cal">${grid}</div></div>
    <div class="legend"><span><i style="background:var(--red-bg);border:1px solid #E8B5B9"></i>Period</span><span><i style="background:var(--plum-bg)"></i>Pain, peak of day</span><span><i style="background:var(--ink);width:8px;height:8px"></i>Hospital or appointment</span><span><i style="border:1.5px dashed var(--red)"></i>Expected period</span><span><i style="border:1.5px dashed var(--teal)"></i>Estimated ovulation</span></div>
    <div class="card"><div class="row between"><h2 style="margin:0">${esc(L.fmtLong(sel))}</h2><span class="small" style="color:var(--plum);font-weight:600">${cd ? 'Cycle day ' + (L.diffDays(sel, cd) + 1) : ''}</span></div>
      <div class="list" style="margin-top:10px">${selEntries.length ? selEntries.map((e) => entryRow(e, d)).join('') : '<p class="muted" style="font-size:14px">Nothing logged on this day.</p>'}</div>
      <div class="chips" style="margin-top:12px">
        <button class="chip" data-a="new" data-t="pain" data-date="${sel}">+ Pain</button><button class="chip" data-a="new" data-t="flow" data-date="${sel}">+ Flow</button>
        <button class="chip" data-a="new" data-t="symptom" data-date="${sel}">+ Symptom</button><button class="chip" data-a="new" data-t="visit" data-date="${sel}">+ Visit</button><button class="chip" data-a="new" data-t="note" data-date="${sel}">+ Note</button></div></div>
    ${pred.lastStart ? `<div class="card"><h2>Coming up</h2>
      <div class="kv"><span>Ovulation ${pred.ovulation.confirmed ? '' : '(estimated)'}</span><span>${esc(L.fmtRange(pred.ovulation.window[0], pred.ovulation.window[1]))}</span></div>
      <div class="kv" style="margin-top:8px"><span>Next period likely</span><span>${esc(L.fmtRange(pred.nextStart[0], pred.nextStart[1]))}</span></div>
      <p class="small muted" style="margin-top:10px">Estimates only. They tighten as more cycles and ovulation signs are logged.</p></div>` : ''}
  </div>${tabs('calendar')}`;
}

// ---------------- Patterns ----------------
export function patternsView(x) {
  const d = x.data, t = L.today();
  const mode = x.p.mode || 'start', n = Number(x.p.n || 3);
  const pred = L.predict(d, t);
  const series = L.painSeries(d, mode, n, t);
  const ch = chartSvg(series, mode, pred);
  const from = L.addDays(t, -180);
  const st = L.painStats(d, from, t, t);
  const ss = L.symptomStats(d, from, t);
  const cycles = L.cycleList(d.entries, t).filter((c) => !c.current).slice(-6).reverse();
  const stat = (lbl, val, sub, color) => `<div class="card tight"><div class="small muted">${lbl}</div><div class="stat" style="${color ? 'color:' + color : ''}">${val}</div><div class="small muted">${sub}</div></div>`;
  return `<div class="hdr"><div><div class="sub">Last ${n} cycles, stats from the last 6 months</div><h1>Patterns</h1></div></div>
  <div class="scroll">
    <div class="seg"><button aria-pressed="${mode === 'start'}" data-a="pmode" data-v="start">From period start</button><button aria-pressed="${mode === 'ovulation'}" data-a="pmode" data-v="ovulation">From ovulation</button></div>
    <div class="card"><h2>Pain by ${mode === 'start' ? 'cycle day' : 'day around ovulation'}</h2>${ch.svg}
      ${ch.empty ? '<p class="muted" style="font-size:14px;margin-top:8px">Log pain episodes and at least one period to see this chart fill in.</p>' : ''}
      <div class="legend" style="margin-top:10px">${ch.legend}</div>
      <div class="legend" style="margin-top:6px"><span><i style="border-top:2px dashed var(--red);height:0;border-radius:0"></i>Pain of 7 or more</span>${mode === 'start' ? '<span><i style="background:rgba(31,111,106,.18)"></i>Ovulation window (estimate)</span>' : '<span>0 is estimated ovulation</span>'}</div>
      <div class="row" style="margin-top:12px"><button class="chip" aria-pressed="${n === 3}" data-a="pn" data-v="3">3 cycles</button><button class="chip" aria-pressed="${n === 6}" data-a="pn" data-v="6">6 cycles</button></div>
    </div>
    <div class="grid2">
      ${stat('Episodes at 7 or more', st.severe, `of ${ep(st.total)}`, 'var(--red)')}
      ${stat('Peak days', st.peakDays.length ? esc(L.rangesText(st.peakDays)) : 'None yet', 'cycle days averaging 5+', 'var(--plum)')}
      ${stat('Most common trigger', st.triggers[0] ? esc(label(WORSE, st.triggers[0][0])) : 'None yet', st.triggers[0] ? `in ${st.triggers[0][1]} of ${ep(st.total)}` : '')}
      ${stat('Hospital visits', st.visits.length, st.visits.length ? 'last on ' + esc(L.fmtDate(st.visits[st.visits.length - 1].date)) : 'none logged')}
    </div>
    <div class="card"><div class="row between" style="margin-bottom:10px"><h2 style="margin:0">Which side</h2><span class="small muted">${ep(st.sideTotal)}</span></div>
      ${st.sideTotal ? `<div class="bar" style="height:14px;border-radius:7px"><div style="flex:${st.sides.left || 0};background:var(--plum)"></div><div style="flex:${st.sides.right || 0};background:var(--teal)"></div><div style="flex:${(st.sides.both || 0) + (st.sides.central || 0)};background:#9A8F97"></div></div>
      <div class="row wrap" style="gap:14px;margin-top:10px;font-size:13px;font-weight:600"><span style="color:var(--plum)">Left ${st.sidePct.left}%</span><span style="color:var(--teal)">Right ${st.sidePct.right}%</span><span>Both ${st.sidePct.both}%</span><span>Central ${st.sidePct.central}%</span></div>` : '<p class="muted" style="font-size:14px">Add a side when logging pain to see this.</p>'}
    </div>
    ${st.feels.length || st.extras.length ? `<div class="card"><h2>What comes with the pain</h2>
      ${st.feels.length ? `<div class="kv"><span>Feels like</span><span>${esc(st.feels.slice(0, 3).map(([v, c]) => label(FEELS, v) + ' (' + c + ')').join(', '))}</span></div>` : ''}
      ${st.extras.length ? `<div class="kv" style="margin-top:8px"><span>Also had</span><span>${esc(st.extras.slice(0, 3).map(([v, c]) => label(EXTRAS, v) + ' (' + c + ')').join(', '))}</span></div>` : ''}</div>` : ''}
    ${ss.length ? `<div class="card"><h2>Other symptoms</h2><div class="list">${ss.map((s) => `<div class="kv"><span>${esc(s.name)}</span><span>${s.kind === 'yesno' ? s.count + ' days' : 'avg ' + s.avg.toFixed(1) + ', worst ' + s.max}</span></div>`).join('')}</div></div>` : ''}
    <div class="card"><h2>Recent cycles</h2>${cycles.length ? `<table class="rep"><tr><th>Started</th><th>Length</th><th>Period days</th></tr>${cycles.map((c) => `<tr><td>${esc(L.fmtFull(c.start))}</td><td>${c.length} days</td><td>${periodDays(d, c.start)}</td></tr>`).join('')}</table>` : '<p class="muted" style="font-size:14px">Cycle lengths appear after two periods are logged.</p>'}</div>
  </div>${tabs('patterns')}`;
}

function periodDays(d, start) {
  const dm = L.dayMap(d.entries);
  let n = 0;
  while (n < 14 && dm[L.addDays(start, n)] && dm[L.addDays(start, n)].flow >= 0) n++;
  return n || '';
}

// ---------------- Health ----------------
export function healthView(x) {
  const d = x.data, t = L.today();
  const cur = L.currentMeds(d.entries, t), past = L.pastMeds(d.entries, t);
  const visits = L.live(d.entries).filter((e) => e.type === 'visit').sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  const hist = L.live(d.entries).filter((e) => e.type === 'history').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const sec = (title, items, type, addLabel, empty) => `<div><div class="row between" style="margin-bottom:8px"><h2 style="font-size:16px">${title}</h2><button class="chip" data-a="new" data-t="${type}">${addLabel}</button></div>
    <div class="list">${items.length ? items.map((e) => entryRow(e, d, true)).join('') : `<p class="muted" style="font-size:14px">${empty}</p>`}</div></div>`;
  return `${hdrBack('Meds, visits and history')}<div class="scroll">
    ${roleBar(x)}
    ${sec('Current medication and supplements', cur, 'med', '+ Add', 'Nothing recorded yet.')}
    ${past.length ? sec('Past medication', past, 'med', '+ Add', '') : ''}
    ${sec('Hospital and appointments', visits, 'visit', '+ Add visit', 'No visits logged. Record A&amp;E visits here with the date and what was said.')}
    ${sec('Diagnoses, tests and procedures', hist, 'history', '+ Add', 'Add past diagnoses, scans, bloods and procedures with dates.')}
    <button class="btn sec" data-a="go" data-v="settings">Allergies and care team</button>
  </div>`;
}

// ---------------- Reports (emergency summary) ----------------
export function reportsView(x) {
  const d = x.data, s = d.settings, t = L.today(), p = L.predict(d, t);
  const meds = L.currentMeds(d.entries, t);
  const recent = L.live(d.entries).filter((e) => e.type === 'pain').sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 4);
  const visits = L.live(d.entries).filter((e) => e.type === 'visit').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
  const st = L.painStats(d, L.addDays(t, -180), t, t);
  const updated = Math.max(0, ...Object.values(d.entries).map((e) => e.updatedAt || 0), s.updatedAt || 0);
  const ph = (v, ph2) => (v ? esc(v) : `<span style="color:var(--red)">${ph2}</span>`);
  const range = Number(x.p.range || 90);
  return `<div class="hdr"><h1>Emergency summary</h1></div><div class="scroll">
    <div class="row between card tight" style="background:var(--teal-bg);border-color:transparent;color:#1F5A56;font-size:13px"><span><b>Last updated ${updated ? esc(new Date(updated).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : 'never'}.</b> Works without signal.</span>${syncPill(x.sync)}</div>
    <div class="grid2"><button class="btn small" data-a="share">${icon('share', 20)}Share</button><button class="btn small sec" data-a="report" data-v="30">${icon('print', 20)}Print or PDF</button></div>
    <div class="card"><div style="font-size:18px;font-weight:700">${ph(s.name, 'Add name in Settings')}${s.dob ? ' · born ' + esc(s.dob) : ''}</div>
      <p style="font-size:14px;margin-top:6px;color:#4A4348">PCOS. ${p.lastStart ? `Cycle day ${p.cycleDay}. Last period started ${esc(L.fmtFull(p.lastStart))}. Usual cycle ${p.min} to ${p.max} days.` : 'No periods logged yet.'}</p></div>
    <div class="card" style="background:var(--red-bg);border:1.5px solid var(--red)"><div class="small" style="font-weight:700;letter-spacing:.06em;color:var(--red-ink)">ALLERGIES</div><div style="font-size:16px;font-weight:600;margin-top:4px">${ph(s.allergies, 'Not recorded. Add in Settings')}</div></div>
    <div class="card"><div class="row between" style="margin-bottom:10px"><h2 style="margin:0">Current medication</h2><button class="chip" data-a="go" data-v="health" style="min-height:36px">Edit</button></div>
      ${meds.length ? meds.map((m) => `<div style="padding:6px 0;border-bottom:1px solid #EFE6E1"><div style="font-size:15px;font-weight:600">${esc(m.name)}</div><div class="small muted">${esc([m.dose, m.freq, m.date ? 'since ' + L.fmtFull(m.date) : ''].filter(Boolean).join(' · '))}</div></div>`).join('') : '<p class="muted" style="font-size:14px">None recorded.</p>'}</div>
    <div class="card"><h2>Recent pain episodes</h2><div class="list">${recent.length ? recent.map((e) => entryRow(e, d, true)).join('') : '<p class="muted" style="font-size:14px">No pain logged yet.</p>'}</div>
      ${st.sideTotal ? `<p class="small muted" style="margin-top:10px">Left ${st.sidePct.left}%, right ${st.sidePct.right}% of the last ${ep(st.sideTotal)}.</p>` : ''}</div>
    ${visits.length ? `<div class="card"><h2>Recent hospital and appointments</h2><div class="list">${visits.map((e) => entryRow(e, d, true)).join('')}</div></div>` : ''}
    <div class="card"><h2>Care team</h2>${(s.careTeam || []).length ? (s.careTeam || []).map((c) => `<div class="kv" style="margin-bottom:8px"><span>${esc(c.role)}</span><span>${esc(c.name)}${c.phone ? ', ' + esc(c.phone) : ''}</span></div>`).join('') : '<p class="muted" style="font-size:14px">Add in Settings.</p>'}
      ${s.emergencyContact ? `<div class="kv"><span>Emergency contact</span><span>${esc(s.emergencyContact)}</span></div>` : ''}</div>
    <div class="card"><h2>Full report for a doctor</h2>
      <div class="chips" style="margin-bottom:12px">${[[30, '30 days'], [90, '3 months'], [365, '12 months']].map(([v, l]) => `<button class="chip" aria-pressed="${range === v}" data-a="range" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="small muted" style="line-height:1.5;margin-bottom:12px">Cycle timeline, pain by cycle day, side and trigger summary, flow and clots, medication and hospital visits. Choose Print, then Save as PDF to share it.</p>
      <button class="btn sec" data-a="report" data-v="${range}">Create report</button></div>
    <div class="row wrap"><button class="chip" data-a="csv">Download CSV</button></div>
  </div>${tabs('reports')}`;
}

// ---------------- Full printable report ----------------
export function reportView(x) {
  const d = x.data, s = d.settings, t = L.today();
  const days = Number(x.p.days || 90), from = L.addDays(t, -days);
  const p = L.predict(d, t), st = L.painStats(d, from, t, t), ss = L.symptomStats(d, from, t);
  const series = L.painSeries(d, 'start', 3, t), ch = chartSvg(series, 'start', p);
  const meds = L.currentMeds(d.entries, t), past = L.pastMeds(d.entries, t);
  const hist = L.live(d.entries).filter((e) => e.type === 'history').sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const cycles = L.cycleList(d.entries, t).filter((c) => c.start >= L.addDays(from, -45));
  const rows = L.live(d.entries).filter((e) => ['pain', 'flow', 'symptom', 'ovulation', 'visit', 'note'].includes(e.type) && e.date >= from && e.date <= t)
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  return `<div class="hdr back noprint"><button class="icon-btn plain" data-a="back" aria-label="Back">${icon('back', 24)}</button><h1>Report</h1></div>
  <div class="scroll report">
    <div class="row noprint wrap"><button class="btn small" style="width:auto" data-a="print">${icon('print', 20)}Print or save as PDF</button><button class="btn small sec" style="width:auto" data-a="share">${icon('share', 20)}Share summary</button></div>
    <div><h1>${esc(s.name || 'PCOS report')}${s.dob ? ' <span class="muted" style="font-size:14px;font-weight:400">born ' + esc(s.dob) + '</span>' : ''}</h1>
      <p class="muted" style="font-size:13px;margin-top:4px">Covers ${esc(L.fmtFull(from))} to ${esc(L.fmtFull(t))}. Created ${esc(L.fmtFull(t))}. Recorded by the patient in a personal tracking app. Predictions are estimates, not medical advice.</p></div>
    <div class="card"><div class="kv"><span>Diagnosis</span><span>PCOS</span></div><div class="kv" style="margin-top:6px"><span>Allergies</span><span>${esc(s.allergies || 'Not recorded')}</span></div>
      ${p.lastStart ? `<div class="kv" style="margin-top:6px"><span>Last period started</span><span>${esc(L.fmtFull(p.lastStart))} (cycle day ${p.cycleDay})</span></div><div class="kv" style="margin-top:6px"><span>Usual cycle length</span><span>${p.min} to ${p.max} days</span></div>` : ''}
      ${s.emergencyContact ? `<div class="kv" style="margin-top:6px"><span>Emergency contact</span><span>${esc(s.emergencyContact)}</span></div>` : ''}</div>
    <h2>Medication</h2><table class="rep"><tr><th>Name</th><th>Dose</th><th>How often</th><th>For</th><th>Dates</th></tr>
      ${[...meds, ...past].map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.dose || '')}</td><td>${esc(m.freq || '')}</td><td>${esc(m.reason || '')}</td><td>${m.date ? esc(L.fmtFull(m.date)) : ''}${m.stop ? ' to ' + esc(L.fmtFull(m.stop)) : ' to now'}</td></tr>`).join('') || '<tr><td colspan="5">None recorded</td></tr>'}</table>
    ${hist.length ? `<h2>History</h2><table class="rep"><tr><th>Date</th><th>Type</th><th>Detail</th></tr>${hist.map((h) => `<tr><td>${h.date ? esc(L.fmtFull(h.date)) : ''}</td><td>${esc(h.kind || '')}</td><td>${esc(h.title || '')}${h.notes ? ': ' + esc(h.notes) : ''}</td></tr>`).join('')}</table>` : ''}
    <h2>Cycles</h2>${cycles.length ? `<table class="rep"><tr><th>Started</th><th>Length</th><th>Period days</th></tr>${cycles.map((c) => `<tr><td>${esc(L.fmtFull(c.start))}</td><td>${c.length ? c.length + ' days' : 'current'}</td><td>${periodDays(d, c.start)}</td></tr>`).join('')}</table>` : '<p class="muted">No cycles in this period.</p>'}
    <h2>Pain summary</h2><div class="card"><div class="kv"><span>Pain episodes</span><span>${st.total}</span></div><div class="kv" style="margin-top:6px"><span>Episodes rated 7 or more</span><span>${st.severe}</span></div>
      <div class="kv" style="margin-top:6px"><span>Average intensity</span><span>${st.total ? st.avg.toFixed(1) : '-'}</span></div>
      <div class="kv" style="margin-top:6px"><span>Side</span><span>Left ${st.sidePct.left}%, right ${st.sidePct.right}%, both ${st.sidePct.both}%, central ${st.sidePct.central}%</span></div>
      ${st.triggers.length ? `<div class="kv" style="margin-top:6px"><span>Worse with</span><span>${esc(st.triggers.map(([v, c]) => label(WORSE, v) + ' (' + c + ')').join(', '))}</span></div>` : ''}
      ${st.feels.length ? `<div class="kv" style="margin-top:6px"><span>Feels like</span><span>${esc(st.feels.map(([v, c]) => label(FEELS, v) + ' (' + c + ')').join(', '))}</span></div>` : ''}
      ${st.extras.length ? `<div class="kv" style="margin-top:6px"><span>Also had</span><span>${esc(st.extras.map(([v, c]) => label(EXTRAS, v) + ' (' + c + ')').join(', '))}</span></div>` : ''}
      ${st.peakDays.length ? `<div class="kv" style="margin-top:6px"><span>Peak cycle days</span><span>${esc(L.rangesText(st.peakDays))}</span></div>` : ''}</div>
    <h2>Highest pain by cycle day</h2><div class="card">${ch.svg}<div class="legend" style="margin-top:8px">${ch.legend}</div></div>
    ${ss.length ? `<h2>Other symptoms</h2><table class="rep"><tr><th>Symptom</th><th>Days logged</th><th>Average</th><th>Worst</th></tr>${ss.map((q) => `<tr><td>${esc(q.name)}</td><td>${q.count}</td><td>${q.kind === 'yesno' ? '' : q.avg.toFixed(1)}</td><td>${q.kind === 'yesno' ? '' : q.max}</td></tr>`).join('')}</table>` : ''}
    <h2>Hospital and appointments</h2>${st.visits.length ? `<table class="rep"><tr><th>Date</th><th>Where</th><th>Reason and outcome</th></tr>${st.visits.map((v) => `<tr><td>${esc(L.fmtFull(v.date))} ${esc(v.time || '')}</td><td>${esc((v.kind || '') + (v.place ? ', ' + v.place : ''))}</td><td>${esc([v.reason, v.notes].filter(Boolean).join('. '))}</td></tr>`).join('')}</table>` : '<p class="muted">None in this period.</p>'}
    <h2>Day-by-day log</h2><table class="rep"><tr><th>Date</th><th>Entry</th></tr>
      ${rows.map((e) => { const q = describe(e, d); return `<tr><td>${esc(L.fmtDate(e.date))} ${esc(e.time || '')}</td><td><b>${esc(q.title.replace(/<[^>]+>/g, ''))}</b>${q.sub ? '. ' + esc(q.sub) : ''}${e.notes ? '. ' + esc(e.notes) : ''}</td></tr>`; }).join('') || '<tr><td colspan="2">No entries in this period</td></tr>'}</table>
  </div>`;
}
