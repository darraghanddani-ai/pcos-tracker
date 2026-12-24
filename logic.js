// Pure logic: dates, cycle prediction, pain statistics, merging, exports.
// No DOM access here so it can be unit-tested in Node.

export const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids daylight-saving edge cases
};
export const today = () => toISO(new Date());
export const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const addDays = (s, n) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const diffDays = (a, b) => Math.round((fromISO(a) - fromISO(b)) / 864e5);
export const fmtDate = (s, o = { day: 'numeric', month: 'short' }) => fromISO(s).toLocaleDateString('en-IE', o);
export const fmtLong = (s) => fromISO(s).toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtFull = (s) => fromISO(s).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
export function fmtRange(a, b) {
  if (!a || !b) return '';
  if (a === b) return fmtDate(a);
  const da = fromISO(a), db = fromISO(b);
  if (da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear()) {
    return `${da.getDate()} to ${fmtDate(b)}`;
  }
  return `${fmtDate(a)} to ${fmtDate(b)}`;
}

export const uid = () =>
  globalThis.crypto && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const FLOW_RANK = { spotting: 0, light: 1, medium: 2, heavy: 3, veryheavy: 4 };
export const FLOW_LABEL = { spotting: 'Spotting', light: 'Light', medium: 'Medium', heavy: 'Heavy', veryheavy: 'Very heavy' };

export const emptyData = () => ({
  v: 1,
  entries: {},
  settings: {
    name: '',
    dob: '',
    allergies: '',
    emergencyContact: '',
    careTeam: [],
    symptoms: [],
    cycleRange: { min: 28, max: 35 },
    reportIntercourse: false,
    reportIntercourseAt: 0,
    updatedAt: 0,
  },
});

export const live = (entries) => Object.values(entries).filter((e) => !e.deleted);

// ---------- validation of data that comes from Drive or an imported file ----------
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const realDate = (d) => ISO.test(d) && toISO(fromISO(d)) === d; // rejects 2026-13-45
export function validEntry(e, id) {
  return !!e && typeof e === 'object' && !Array.isArray(e) && e.id === id && typeof id === 'string' && id.length > 0 && id.length <= 80 &&
    typeof e.type === 'string' && e.type.length <= 20 &&
    (realDate(e.date) || (e.type === 'history' && e.date === '')) && Number.isFinite(Number(e.updatedAt || 0));
}
export function sanitizeEntries(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [id, e] of Object.entries(obj)) {
    if (!validEntry(e, id)) continue;
    const c = { ...e };
    for (const k of ['feels', 'worse', 'extras']) if (c[k] !== undefined && !Array.isArray(c[k])) c[k] = [];
    for (const k of ['planned', 'blockOpen', 'auto', 'between', 'soaked', 'faint', 'ongoing']) if (c[k] !== undefined) c[k] = c[k] === true;
    if (c.type === 'flow' && !Object.hasOwn(FLOW_RANK, c.level)) c.level = 'medium';
    if (c.type === 'intercourse' && !['protected', 'unprotected'].includes(c.protection)) c.protection = '';
    out[id] = c;
  }
  return out;
}
export function normSettings(s) {
  const d = emptyData().settings, o = { ...d, ...(s && typeof s === 'object' ? s : {}) };
  for (const k of ['name', 'dob', 'allergies', 'emergencyContact']) if (typeof o[k] !== 'string') o[k] = '';
  o.careTeam = Array.isArray(o.careTeam) ? o.careTeam.filter((c) => c && typeof c === 'object') : [];
  o.symptoms = Array.isArray(o.symptoms) ? o.symptoms.filter((q) => q && typeof q.id === 'string' && typeof q.name === 'string') : [];
  const r = o.cycleRange || {};
  const mn = Number(r.min), mx = Number(r.max);
  o.cycleRange = Number.isFinite(mn) && Number.isFinite(mx) && mn >= 15 && mx >= mn && mx <= 90 ? { min: mn, max: mx } : d.cycleRange;
  o.reportIntercourse = o.reportIntercourse === true;
  o.reportIntercourseAt = Number(o.reportIntercourseAt) || 0;
  o.updatedAt = Number(o.updatedAt) || 0;
  return o;
}
const byDateTime = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

// ---------- cycles ----------

// A day planned by a period block that has not arrived yet (planned: true, date after today) is a plan, not a log.
const isPlan = (e, t) => !!e.planned && e.date > t;

export function periodStarts(entries, t = today()) {
  const days = [
    ...new Set(
      live(entries)
        .filter((e) => e.type === 'flow' && !e.between && e.level !== 'spotting' && !isPlan(e, t))
        .map((e) => e.date)
    ),
  ].sort();
  const starts = [];
  let prev = null;
  for (const d of days) {
    // a gap of more than 3 days starts a new period only if at least 15 days have passed since the last start,
    // so a few forgotten days of logging do not split one period into two
    if (prev === null || (diffDays(d, prev) > 3 && diffDays(d, starts[starts.length - 1]) >= 15)) starts.push(d);
    prev = d;
  }
  return starts;
}

export function cycleLengths(starts) {
  const out = [];
  for (let i = 1; i < starts.length; i++) {
    const n = diffDays(starts[i], starts[i - 1]);
    if (n >= 15 && n <= 90) out.push(n);
  }
  return out;
}

export const avgCycleLen = (starts) => {
  const l = cycleLengths(starts);
  return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
};

export function dayMap(entries, t = today(), showPlans = false) {
  const m = {};
  const get = (d) => m[d] || (m[d] = { flow: -1, spot: false, plan: false, pain: null, visit: false, sym: 0, ov: false });
  for (const e of live(entries)) {
    const x = get(e.date);
    if (e.type === 'flow') {
      if (e.between || e.level === 'spotting') x.spot = true;
      else if (isPlan(e, t)) { if (showPlans) x.plan = true; }
      else x.flow = Math.max(x.flow, Object.hasOwn(FLOW_RANK, e.level) ? FLOW_RANK[e.level] : 1);
    } else if (e.type === 'pain') x.pain = Math.max(x.pain ?? 0, Number(e.intensity) || 0);
    else if (e.type === 'visit') x.visit = true;
    else if (e.type === 'symptom') x.sym++;
    else if (e.type === 'ovulation') x.ov = true;
  }
  return m;
}

export function typicalPeriodLen(entries, starts) {
  const dm = dayMap(entries);
  const lens = starts.map((s) => {
    let n = 0;
    while (n < 12 && dm[addDays(s, n)] && dm[addDays(s, n)].flow >= 0) n++;
    return n;
  }).filter((n) => n > 0);
  return lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 5;
}

// ---------- period blocks ----------
// A "block" fills in a whole period at once: heavy at the start, lighter towards the end. Days are saved as
// ordinary flow entries, so predictions, the calendar and reports treat them like any other logged day.
const isRealFlow = (e) => e.type === 'flow' && !e.between && e.level !== 'spotting';

// The run of consecutive flow days (logged or planned) that includes `date`, or null.
export function periodRun(entries, date, t = today()) {
  const dm = dayMap(entries, t, true);
  const has = (d) => !!dm[d] && (dm[d].flow >= 0 || dm[d].plan);
  if (!has(date)) return null;
  let a = date, b = date, guard = 0;
  while (guard++ < 60 && has(addDays(a, -1))) a = addDays(a, -1);
  guard = 0;
  while (guard++ < 60 && has(addDays(b, 1))) b = addDays(b, 1);
  return { start: a, end: b };
}

// The nearest run that ended before `date` (which has no flow itself), at most maxGap days earlier.
export const EXTEND_GAP = 4; // how many days after a period ends it can still be extended
export function runBefore(entries, date, maxGap = EXTEND_GAP, t = today()) {
  for (let i = 1; i <= maxGap; i++) {
    const r = periodRun(entries, addDays(date, -i), t);
    if (r) return r;
  }
  return null;
}

// How many days a new block covers: her usual period length from the last six finished periods, 5 if none yet.
export function blockLength(entries, t = today()) {
  const dm = dayMap(entries, t);
  const lens = [];
  for (const s of periodStarts(entries, t)) {
    let n = 0;
    while (n < 12 && dm[addDays(s, n)] && dm[addDays(s, n)].flow >= 0) n++;
    if (n > 0 && addDays(s, n - 1) < addDays(t, -1)) lens.push(n); // skip a period that may still be going on
  }
  const recent = lens.slice(-6);
  if (!recent.length) return 5;
  return Math.min(10, Math.max(2, Math.round(recent.reduce((a, b) => a + b, 0) / recent.length)));
}

// Heavy first, then medium, then light. Five days gives heavy, heavy, medium, light, light.
export function blockLevels(n) {
  n = Math.max(1, Math.min(14, Math.round(n) || 1));
  if (n === 1) return ['heavy'];
  const h = Math.max(1, Math.round(n * 0.4));
  let m = Math.round(n * 0.2);
  if (h + m > n - 1) m = Math.max(0, n - 1 - h);
  return Array.from({ length: n }, (_, i) => (i < h ? 'heavy' : i < h + m ? 'medium' : 'light'));
}

// Days a new block would add, skipping any day that already has flow logged or planned.
export function planBlock(entries, start, n = blockLength(entries), t = today()) {
  const dm = dayMap(entries, t, true);
  const out = [];
  blockLevels(n).forEach((level, i) => {
    const date = addDays(start, i);
    if (dm[date] && (dm[date].flow >= 0 || dm[date].plan)) return;
    out.push({ date, level, planned: date > t });
  });
  return out;
}

// Days added when a period runs on: every day after the run up to `toDate`, kept light.
export function planExtend(entries, runEnd, toDate, t = today()) {
  const dm = dayMap(entries, t, true);
  const out = [];
  for (let d = addDays(runEnd, 1), i = 0; d <= toDate && i < 14; d = addDays(d, 1), i++) {
    if (dm[d] && (dm[d].flow >= 0 || dm[d].plan)) continue;
    out.push({ date: d, level: 'light', planned: d > t });
  }
  return out;
}

// Real flow entries between two dates, to remove when a period is ended early.
export function flowEntriesBetween(entries, from, to) {
  return live(entries).filter((e) => isRealFlow(e) && e.date >= from && e.date <= to);
}

// A block that has reached its last day and has not been confirmed yet (the "has it finished?" prompt).
export function openBlock(entries, t = today()) {
  const open = live(entries).filter((e) => isRealFlow(e) && e.blockOpen && !isPlan(e, t)).sort((a, b) => b.date.localeCompare(a.date));
  if (!open.length) return null;
  const run = periodRun(entries, open[0].date, t);
  if (!run || run.end > t || run.end < addDays(t, -3)) return null;
  const ids = flowEntriesBetween(entries, run.start, run.end).filter((e) => e.blockOpen).map((e) => e.id);
  return { run, ids };
}

// Only a positive LH test or a temperature rise confirms ovulation. Mucus and other signs are kept as notes.
const CONFIRMING = ['lh', 'temp'];
function ovulationDateFor(entries, start, end, pool) {
  const ovs = (pool || live(entries).filter((e) => e.type === 'ovulation' && CONFIRMING.includes(e.kind)))
    .filter((e) => e.date >= start && e.date <= end)
    .sort(byDateTime);
  if (!ovs.length) return null;
  const e = ovs[0];
  const d = e.kind === 'lh' ? addDays(e.date, 1) : addDays(e.date, -1); // ovulation follows a positive LH test and precedes the temperature rise
  return d < start ? start : d;
}

export function predict(data, t = today()) {
  const entries = data.entries;
  const def = (data.settings && data.settings.cycleRange) || { min: 28, max: 35 };
  const starts = periodStarts(entries);
  const last = starts.filter((s) => s <= t).pop();
  if (!last) return { lastStart: null, cycleDay: null, min: def.min, max: def.max, basis: 'default' };
  const lens = cycleLengths(starts).slice(-6);
  let min = def.min, max = def.max, basis = 'default';
  // Irregular cycles: keep the typical range until six cycles are logged, then use what was observed plus a margin
  if (lens.length >= 6) { min = Math.max(15, Math.min(...lens) - 2); max = Math.min(90, Math.max(...lens) + 2); basis = 'history'; }
  else if (lens.length) { min = Math.min(def.min, ...lens); max = Math.max(def.max, ...lens); basis = 'history'; }
  const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : (min + max) / 2;
  const cycleDay = diffDays(t, last) + 1;
  const ovDate = ovulationDateFor(entries, last, addDays(last, 70));
  let ovulation, nextStart;
  if (ovDate) {
    ovulation = { confirmed: true, date: ovDate, window: [ovDate, ovDate] };
    nextStart = [addDays(ovDate, 12), addDays(ovDate, 16)];
  } else {
    ovulation = {
      confirmed: false,
      date: null,
      window: (() => { const a = addDays(last, Math.max(8, min - 16)), b = addDays(last, max - 12); return [a, b < a ? a : b]; })(),
    };
    nextStart = [addDays(last, min), addDays(last, max)];
  }
  const late = t > nextStart[1];
  return {
    lastStart: last, cycleDay, min, max, avg, basis, ovulation, nextStart,
    late, daysLate: late ? diffDays(t, nextStart[1]) : 0,
    periodLen: typicalPeriodLen(entries, starts),
  };
}

// What the calendar marks for fertility. Each day maps to one of:
//   peakc  confirmed ovulation day (from a logged LH test, temperature rise or sign)
//   fertc  fertile days around a confirmed ovulation (5 before, 1 after)
//   peak   estimated most likely ovulation day
//   fert   estimated fertile window
// Finished cycles are estimated backwards from the next period (ovulation usually comes about 14 days before it),
// the current cycle uses the forward estimate from predict(). These are estimates, not a way to avoid pregnancy.
const FERT_RANK = { fert: 1, fertc: 2, peak: 3, peakc: 4 };
const midDay = (a, b) => addDays(a, Math.floor(diffDays(b, a) / 2));
export function fertileMarks(data, t = today()) {
  const entries = data.entries, marks = {};
  const put = (a, b, kind) => {
    for (let d = a; d <= b; d = addDays(d, 1)) if (!marks[d] || FERT_RANK[kind] > FERT_RANK[marks[d]]) marks[d] = kind;
  };
  const pred = predict(data, t);
  const pool = live(entries).filter((e) => e.type === 'ovulation' && CONFIRMING.includes(e.kind));
  for (const c of cycleList(entries, t)) {
    const conf = ovulationDateFor(entries, c.start, c.current ? addDays(c.start, 70) : c.end, pool);
    if (conf) { put(addDays(conf, -5), addDays(conf, 1), 'fertc'); put(conf, conf, 'peakc'); continue; }
    if (c.current) {
      if (pred.lastStart === c.start && pred.ovulation) {
        const [a, b] = pred.ovulation.window;
        if (a <= b) { const pk = midDay(a, b); put(a, b, 'fert'); put(pk, pk, 'peak'); }
      }
      continue;
    }
    const early = addDays(c.start, 6);
    let a = addDays(c.next, -19);
    if (a < early) a = early;
    const b = addDays(c.next, -13);
    let pk = addDays(c.next, -14);
    if (pk < a) pk = a;
    if (a <= b) { put(a, b, 'fert'); put(pk, pk, 'peak'); }
  }
  return marks;
}

export function cycleList(entries, t = today()) {
  const starts = periodStarts(entries);
  return starts.map((s, i) => ({
    start: s,
    next: starts[i + 1] || null,
    end: starts[i + 1] ? addDays(starts[i + 1], -1) : t,
    length: starts[i + 1] ? diffDays(starts[i + 1], s) : null,
    current: !starts[i + 1],
  }));
}

// ---------- pain by cycle day ----------

export function painSeries(data, mode = 'start', nCycles = 3, t = today()) {
  const entries = data.entries;
  const starts = periodStarts(entries);
  const avgLen = avgCycleLen(starts) || 31;
  const pains = live(entries).filter((e) => e.type === 'pain');
  const out = [];
  for (let i = starts.length - 1; i >= 0 && out.length < nCycles; i--) {
    const s = starts[i], nxt = starts[i + 1];
    const end = nxt ? addDays(nxt, -1) : t;
    let ref = s;
    if (mode === 'ovulation') {
      ref = ovulationDateFor(entries, s, end) || (nxt ? addDays(nxt, -14) : addDays(s, Math.round(avgLen) - 14));
    }
    const byDay = new Map();
    for (const p of pains) {
      if (p.date < s || p.date > end) continue;
      const x = diffDays(p.date, ref) + (mode === 'start' ? 1 : 0);
      byDay.set(x, Math.max(byDay.get(x) || 0, Number(p.intensity) || 0));
    }
    out.push({
      start: s, end, current: !nxt,
      points: [...byDay].sort((a, b) => a[0] - b[0]).map(([x, y]) => ({ x, y })),
    });
  }
  return out;
}

export function rangesText(days) {
  const d = [...new Set(days)].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < d.length;) {
    let j = i;
    while (j + 1 < d.length && d[j + 1] === d[j] + 1) j++;
    parts.push(j > i ? `${d[i]} to ${d[j]}` : `${d[i]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

export function painStats(data, from, to, t = today()) {
  const entries = data.entries;
  const eps = live(entries).filter((e) => e.type === 'pain' && e.date >= from && e.date <= to);
  const count = (key) => {
    const c = {};
    for (const e of eps) for (const v of e[key] || []) c[v] = (c[v] || 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  };
  const sides = { left: 0, right: 0, both: 0, central: 0 };
  for (const e of eps) if (sides[e.side] !== undefined) sides[e.side]++;
  const sideTotal = Object.values(sides).reduce((a, b) => a + b, 0);
  const sidePct = {};
  for (const k of Object.keys(sides)) sidePct[k] = sideTotal ? Math.round((sides[k] / sideTotal) * 100) : 0;
  // peak cycle days (average of the day's peak pain across cycles)
  const starts = periodStarts(entries);
  const acc = {};
  for (const e of eps) {
    const s = starts.filter((x) => x <= e.date).pop();
    if (!s) continue;
    const cd = diffDays(e.date, s) + 1;
    if (cd > 60) continue;
    const key = `${s}|${cd}`;
    acc[key] = Math.max(acc[key] || 0, Number(e.intensity) || 0);
  }
  const perDay = {};
  for (const [k, v] of Object.entries(acc)) {
    const cd = Number(k.split('|')[1]);
    (perDay[cd] = perDay[cd] || []).push(v);
  }
  const peakDays = Object.entries(perDay)
    .map(([d, v]) => [Number(d), v.reduce((a, b) => a + b, 0) / v.length])
    .filter(([, avg]) => avg >= 5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([d]) => d);
  const visits = live(entries).filter((e) => e.type === 'visit' && e.date >= from && e.date <= to).sort(byDateTime);
  return {
    total: eps.length,
    severe: eps.filter((e) => Number(e.intensity) >= 7).length,
    sides, sidePct, sideTotal,
    triggers: count('worse'), feels: count('feels'), extras: count('extras'),
    peakDays: peakDays.sort((a, b) => a - b),
    visits,
    avg: eps.length ? eps.reduce((a, e) => a + Number(e.intensity || 0), 0) / eps.length : 0,
  };
}

export function symptomStats(data, from, to) {
  const out = [];
  for (const s of data.settings.symptoms || []) {
    const es = live(data.entries).filter((e) => e.type === 'symptom' && e.symptomId === s.id && e.date >= from && e.date <= to);
    if (!es.length) continue;
    const vals = es.map((e) => Number(e.value) || 0);
    out.push({
      id: s.id, name: s.name, kind: s.kind, count: es.length,
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
      max: Math.max(...vals),
    });
  }
  return out;
}

// ---------- safety prompts (never a diagnosis) ----------

export function painAlert(f) {
  const i = Number(f.intensity);
  if (!(i >= 7)) return null;
  const oneSided = f.side === 'left' || f.side === 'right';
  const worrying =
    (f.extras || []).some((x) => ['nausea', 'vomiting', 'fever', 'dizziness'].includes(x)) ||
    (f.feels || []).some((x) => ['sharp', 'stabbing', 'twisting'].includes(x));
  return oneSided && worrying ? 'urgent' : 'high';
}
export const PAIN_ALERT_TEXT = {
  urgent: 'Severe one-sided pain with nausea or sudden sharp or twisting pain can need urgent care. Consider contacting your doctor or going to A&E now.',
  high: 'Pain this high is worth telling a doctor about. If it is sudden, new or getting worse, consider urgent care.',
};
export const bleedAlert = (f) => !!(f.soaked || f.faint);
export const BLEED_ALERT_TEXT =
  'Soaking through products every hour, passing large clots or feeling faint are worth contacting a doctor about.';

// ---------- medicines and health lists ----------

export function currentMeds(entries, t = today()) {
  return live(entries)
    .filter((e) => e.type === 'med' && (!e.stop || e.stop > t))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
export function pastMeds(entries, t = today()) {
  return live(entries)
    .filter((e) => e.type === 'med' && e.stop && e.stop <= t)
    .sort((a, b) => (b.stop || '').localeCompare(a.stop || ''));
}

// ---------- merging (last edit wins, per entry) ----------

export function merge(local, remote) {
  const out = { v: 1, entries: { ...local.entries }, settings: local.settings };
  let changedLocal = false, changedRemote = false;
  remote = { entries: sanitizeEntries(remote && remote.entries), settings: remote && remote.settings ? normSettings(remote.settings) : null };
  for (const [id, r] of Object.entries(remote.entries)) {
    const l = local.entries[id];
    if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { out.entries[id] = r; changedLocal = true; }
    else if ((l.updatedAt || 0) > (r.updatedAt || 0)) changedRemote = true;
  }
  for (const id of Object.keys(local.entries)) if (!remote.entries[id]) changedRemote = true;
  const ru = (remote.settings && remote.settings.updatedAt) || 0;
  const lu = (local.settings && local.settings.updatedAt) || 0;
  if (ru > lu) { out.settings = remote.settings; changedLocal = true; }
  else if (lu > ru) changedRemote = true;
  // The "include intercourse in reports" switch has its own timestamp, so an old copy of the settings
  // on a phone that was offline cannot switch it back on after it was turned off elsewhere.
  if (remote.settings) {
    const rt = remote.settings.reportIntercourseAt || 0, lt = (local.settings && local.settings.reportIntercourseAt) || 0;
    if (rt > lt && out.settings.reportIntercourseAt !== rt) { out.settings = { ...out.settings, reportIntercourse: remote.settings.reportIntercourse, reportIntercourseAt: rt }; changedLocal = true; }
    else if (lt > rt && (remote.settings.reportIntercourseAt || 0) !== lt) { out.settings = { ...out.settings, reportIntercourse: local.settings.reportIntercourse, reportIntercourseAt: lt }; changedRemote = true; }
  }
  return { data: out, changedLocal, changedRemote };
}

// ---------- exports ----------

const csvCell = (v) => {
  const s = Array.isArray(v) ? v.join('; ') : v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCSV(data) {
  const sym = Object.fromEntries((data.settings.symptoms || []).map((s) => [s.id, s.name]));
  const cols = ['date', 'time', 'type', 'summary', 'intensity', 'side', 'area', 'feels', 'worse', 'extras',
    'level', 'clots', 'color', 'products', 'soaked', 'faint', 'between', 'protection', 'notes', 'by'];
  const rows = live(data.entries).filter((e) => (e.type !== 'intercourse' || data.settings.reportIntercourse) && !isPlan(e, today())).sort(byDateTime).map((e) => {
    const summary =
      e.type === 'symptom' ? `${sym[e.symptomId] || 'Symptom'}: ${e.value}` :
      e.type === 'med' ? `${e.name} ${e.dose || ''}` :
      e.type === 'visit' ? `${e.kind || 'Visit'} ${e.place || ''}` :
      e.type === 'history' ? e.title : e.type === 'ovulation' ? `Ovulation sign: ${e.kind}` :
      e.type === 'intercourse' ? `Intercourse (${e.protection || 'not stated'})` :
      e.text || '';
    return cols.map((c) => csvCell(c === 'summary' ? summary : e[c]));
  });
  return [cols.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function summaryText(data, t = today()) {
  const s = data.settings, p = predict(data, t);
  const lines = [];
  lines.push(`PCOS summary${s.name ? ' for ' + s.name : ''}${s.dob ? ' (born ' + s.dob + ')' : ''}`);
  lines.push(`Allergies: ${s.allergies || 'not recorded'}`);
  const meds = currentMeds(data.entries, t);
  lines.push('Current medication: ' + (meds.length ? meds.map((m) => `${m.name} ${m.dose || ''} ${m.freq || ''}`.trim()).join('; ') : 'none recorded'));
  if (p.lastStart) lines.push(`Cycle day ${p.cycleDay}, last period started ${fmtFull(p.lastStart)}. Usual cycle ${p.min} to ${p.max} days.`);
  const recent = live(data.entries).filter((e) => e.type === 'pain').sort(byDateTime).reverse().slice(0, 5);
  if (recent.length) {
    lines.push('Recent pain:');
    for (const e of recent) lines.push(`- ${fmtDate(e.date)} ${e.time || ''} ${e.intensity}/10 ${e.side || ''} ${e.area || ''} ${(e.feels || []).join(', ')}`.replace(/\s+/g, ' ').trim());
  }
  if (s.emergencyContact) lines.push(`Emergency contact: ${s.emergencyContact}`);
  return lines.join('\n');
}
