// Shared UI helpers: escaping, icons, option lists, entry descriptions and the pain chart.
import * as L from './logic.js';

export const VERSION = '2.0';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const I = {
  back: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  pulse: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  plusbox: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 9v6M9 12h6"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16l4-5 3 3 5-7"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 14v6h14v-6"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  pill: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="M9.5 8.5l6 6" />',
  hosp: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  finger: '<path d="M12 4a6 6 0 0 0-6 6v3M12 8a2 2 0 0 0-2 2v7M16 10v3a8 8 0 0 1-2 5M18 12a6 6 0 0 0-1-4M9 20c1-2 1-4 1-6"/>',
};
export const icon = (n, s = 22) =>
  `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[n] || ''}</svg>`;

export const SIDES = [['left', 'Left'], ['right', 'Right'], ['both', 'Both'], ['central', 'Central']];
export const AREAS = [['lower', 'Lower'], ['upper', 'Upper'], ['pelvis', 'Pelvis'], ['back', 'Back'], ['hip', 'Hip or groin']];
export const FEELS = [['sharp', 'Sharp'], ['stabbing', 'Stabbing'], ['twisting', 'Twisting'], ['cramping', 'Cramping'], ['dull', 'Dull'], ['pinching', 'Pinching'], ['burning', 'Burning'], ['pulling', 'Pulling']];
export const WORSE = [['urine', 'Passing urine'], ['movement', 'Movement'], ['bowel', 'Bowel movement'], ['intercourse', 'Intercourse'], ['lying', 'Lying down']];
export const EXTRAS = [['nausea', 'Nausea'], ['vomiting', 'Vomiting'], ['fever', 'Fever'], ['dizziness', 'Dizziness'], ['bloating', 'Bloating'], ['bleeding', 'Bleeding']];
export const LEVELS = [['spotting', 'Spotting'], ['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy'], ['veryheavy', 'Very heavy']];
export const CLOTS = [['none', 'None'], ['small', 'Small'], ['large', 'Large']];
export const COLORS = [['brightred', 'Bright red', '#E0443E'], ['darkred', 'Dark red', '#7A1F2B'], ['brown', 'Brown', '#8A5A3C'], ['pink', 'Pink', '#F2B6C0'], ['dark', 'Black or grey', '#4A4448']];
export const PROTECTION = [['protected', 'Protected'], ['unprotected', 'Unprotected']];
export const OV_KINDS = [['lh', 'Positive LH test'], ['temp', 'Temperature rise'], ['mucus', 'Egg-white mucus'], ['other', 'Other sign']];
export const VISIT_KINDS = [['A&E', 'A&E'], ['GP', 'GP'], ['Specialist', 'Specialist'], ['Scan or test', 'Scan or test'], ['Other', 'Other']];
export const HIST_KINDS = [['Diagnosis', 'Diagnosis'], ['Test or scan', 'Test or scan'], ['Procedure', 'Procedure'], ['Other', 'Other']];
export const SUGGESTED_SYMPTOMS = ['Bloating', 'Fatigue', 'Acne', 'Hair growth', 'Hair thinning', 'Mood', 'Cravings', 'Sleep quality', 'Headache', 'Back pain', 'Nausea'];

export const label = (list, v) => (list.find((x) => x[0] === v) || [v, v])[1];
export const labels = (list, vs) => (vs || []).map((v) => label(list, v)).join(', ');

export const painColors = (i) => (i >= 7 ? ['var(--plum)', '#fff'] : ['var(--plum-bg)', 'var(--plum)']);

export function describe(e, data) {
  const sym = (data.settings.symptoms || []).find((s) => s.id === e.symptomId);
  const sub = (a) => a.filter(Boolean).join(' · ');
  switch (e.type) {
    case 'pain':
      return {
        badge: esc(String(e.intensity)), kind: 'pain',
        title: `Pain ${e.intensity}/10${e.side ? ', ' + e.side : ''}${e.area ? ' ' + e.area : ''}`,
        sub: sub([labels(FEELS, e.feels), e.worse && e.worse.length ? 'worse: ' + labels(WORSE, e.worse) : '', labels(EXTRAS, e.extras)]),
      };
    case 'flow':
      return {
        badge: icon('drop', 20), kind: 'flow',
        title: `${e.between ? 'Bleeding between periods, ' : ''}${L.FLOW_LABEL[e.level] || 'Flow'}${e.between ? '' : ' flow'}${e.clots && e.clots !== 'none' ? ', ' + e.clots + ' clots' : ''}`,
        sub: sub([e.color ? label(COLORS, e.color) : '', e.products ? e.products + ' products' : '', e.soaked ? 'soaked through' : '', e.faint ? 'felt faint' : '']),
      };
    case 'symptom':
      return { badge: sym && sym.kind === 'yesno' ? icon('list', 18) : esc(String(e.value ?? '')), kind: 'sym', title: sym ? sym.name : 'Symptom', sub: sub([sym && sym.kind === 'yesno' ? (e.value ? 'Yes' : 'No') : '', e.notes]) };
    case 'ovulation':
      return { badge: icon('pulse', 20), kind: 'ov', title: 'Ovulation sign: ' + label(OV_KINDS, e.kind), sub: e.notes || '' };
    case 'intercourse':
      return { badge: icon('heart', 20), kind: 'ic', title: `Intercourse, ${e.protection === 'unprotected' ? 'unprotected' : e.protection === 'protected' ? 'protected' : 'not stated'}`, sub: e.notes || '' };
    case 'med':
      return { badge: icon('pill', 20), kind: 'med', title: `${e.name || 'Medication'} ${e.dose || ''}`.trim(), sub: sub([e.freq, e.reason, e.stop ? 'stopped ' + L.fmtFull(e.stop) : e.date ? 'since ' + L.fmtFull(e.date) : '']) };
    case 'visit':
      return { badge: icon('hosp', 20), kind: 'visit', title: `${e.kind || 'Visit'}${e.place ? ' · ' + e.place : ''}`, sub: sub([e.reason]) };
    case 'history':
      return { badge: icon('doc', 20), kind: 'hist', title: e.title || 'History', sub: sub([e.kind, e.date ? L.fmtFull(e.date) : '', e.notes]) };
    default:
      return { badge: icon('doc', 20), kind: 'note', title: 'Note', sub: e.text || '' };
  }
}

export function entryRow(e, data, withDate) {
  const d = describe(e, data);
  const [bg, fg] = d.kind === 'pain' ? painColors(Number(e.intensity)) : d.kind === 'flow' ? ['var(--red-bg)', 'var(--red)'] : d.kind === 'visit' ? ['var(--ink)', '#fff'] : d.kind === 'ov' ? ['var(--teal-bg)', 'var(--teal)'] : ['var(--plum-bg)', 'var(--plum)'];
  return `<button class="item" data-a="edit" data-id="${esc(e.id)}"><span class="badge" style="background:${bg};color:${fg}">${d.badge}</span>
  <span class="grow"><b>${esc(d.title)}</b><span class="s">${esc(d.sub)}</span></span>
  <span class="small muted">${withDate ? esc(L.fmtDate(e.date)) : esc(e.time || '')}</span></button>`;
}

export const chips = (field, opts, sel, multi, cls = '') =>
  `<div class="chips">${opts.map(([v, l, c]) => {
    const on = multi ? (sel || []).includes(v) : sel === v;
    return `<button type="button" class="chip ${cls}" aria-pressed="${on}" data-a="${multi ? 'chip' : 'pick'}" data-f="${field}" data-v="${esc(v)}">${c ? `<span class="swatch" style="background:${c}"></span>` : ''}${esc(l)}</button>`;
  }).join('')}</div>`;

export const hdrBack = (title) =>
  `<div class="hdr back"><button class="icon-btn plain" data-a="back" aria-label="Back">${icon('back', 24)}</button><h1>${esc(title)}</h1></div>`;

export const tabs = (view) => {
  const t = [['today', 'Today', 'clock'], ['calendar', 'Calendar', 'cal'], ['patterns', 'Patterns', 'chart'], ['reports', 'Reports', 'doc']];
  return `<nav class="tabs" aria-label="Main">${t.map(([v, n, i]) => `<button class="tab" data-a="tab" data-v="${v}" ${v === view ? 'aria-current="page"' : ''}>${icon(i)}${n}</button>`).join('')}</nav>`;
};

export function syncPill(sync) {
  const c = sync.status === 'synced' ? 'ok' : sync.status === 'local' ? 'info' : sync.status === 'error' ? 'bad' : 'warn';
  return `<button class="pill ${c}" data-a="syncnow" aria-label="Sync status: ${esc(sync.msg)}"><span class="dot"></span>${esc(sync.msg)}</button>`;
}

// ---------- pain by cycle day ----------
export function chartSvg(series, mode, pred) {
  const x0 = 30, x1 = 340, yT = 10, yB = 170;
  let xmin = 1, xmax = 35;
  if (mode === 'ovulation') { xmin = -16; xmax = 16; }
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  if (xs.length) {
    xmax = Math.max(xmax, ...xs);
    if (mode === 'ovulation') xmin = Math.min(xmin, ...xs);
  }
  const X = (v) => x0 + ((v - xmin) / (xmax - xmin)) * (x1 - x0);
  const Y = (v) => yB - (v / 10) * (yB - yT);
  const ticks = mode === 'ovulation' ? [-14, -7, 0, 7, 14] : [1, 7, 14, 21, 28, 35, 42].filter((t) => t <= xmax);
  let out = '';
  if (mode === 'start' && pred && pred.lastStart && pred.ovulation) {
    const a = L.diffDays(pred.ovulation.window[0], pred.lastStart) + 1, b = L.diffDays(pred.ovulation.window[1], pred.lastStart) + 1;
    if (b >= xmin && a <= xmax) out += `<rect x="${X(Math.max(a, xmin)).toFixed(1)}" y="${yT}" width="${Math.max(4, X(Math.min(b, xmax)) - X(Math.max(a, xmin))).toFixed(1)}" height="${yB - yT}" fill="#1F6F6A" fill-opacity="0.13"/>`;
  }
  if (mode === 'ovulation') out += `<line x1="${X(0)}" y1="${yT}" x2="${X(0)}" y2="${yB}" stroke="#1F6F6A" stroke-width="1.5" stroke-dasharray="3 3"/>`;
  for (const v of [0, 5, 10]) out += `<line x1="${x0}" y1="${Y(v)}" x2="${x1}" y2="${Y(v)}" stroke="${v === 0 ? '#B9AEB5' : '#E9DFD9'}"/><text x="22" y="${Y(v) + 4}" font-size="12" fill="#6B6068" text-anchor="end">${v}</text>`;
  out += `<line x1="${x0}" y1="${Y(7)}" x2="${x1}" y2="${Y(7)}" stroke="#B4363F" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  for (const t of ticks) out += `<text x="${X(t).toFixed(1)}" y="188" font-size="12" fill="#6B6068" text-anchor="middle">${t}</text>`;
  const styles = [
    { c: '#7A3B69', w: 3.5, d: '' },
    { c: '#1F6F6A', w: 2.5, d: 'stroke-dasharray="7 3"' },
    { c: '#9A8F97', w: 2, d: '' },
    { c: '#B26B00', w: 2, d: 'stroke-dasharray="2 3"' },
    { c: '#4A4448', w: 2, d: 'stroke-dasharray="5 2 1 2"' },
    { c: '#C4B8C0', w: 2, d: '' },
  ];
  [...series].reverse().forEach((s, ri) => {
    const st = styles[series.length - 1 - ri] || styles[5];
    if (!s.points.length) return;
    const pts = s.points.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
    if (s.points.length > 1) out += `<polyline points="${pts}" fill="none" stroke="${st.c}" stroke-width="${st.w}" stroke-linejoin="round" stroke-linecap="round" ${st.d}/>`;
    if (series.length - 1 - ri === 0) for (const p of s.points) out += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="4.5" fill="${st.c}"/>`;
    else for (const p of s.points) out += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.5" fill="${st.c}"/>`;
  });
  const peak = xs.length ? Math.max(...series.flatMap((s) => s.points.map((p) => p.y))) : 0;
  const aria = xs.length ? `Line chart of the highest pain each day, from 0 to 10, by ${mode === 'ovulation' ? 'day relative to ovulation' : 'cycle day'}, for ${series.length} cycles. Highest recorded pain ${peak} out of 10.` : 'No pain recorded yet.';
  const legend = series.map((s, i) => {
    const st = styles[i] || styles[5];
    return `<span class="row" style="gap:6px"><span style="width:18px;height:0;border-top:${Math.min(st.w, 3.5)}px ${st.d ? 'dashed' : 'solid'} ${st.c}"></span>${i === 0 ? 'This cycle' : 'From ' + esc(L.fmtDate(s.start))}</span>`;
  }).join('');
  return { svg: `<svg role="img" aria-label="${esc(aria)}" viewBox="0 0 350 196" width="100%" style="display:block">${out}</svg>`, legend, empty: !xs.length };
}
