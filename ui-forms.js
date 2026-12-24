// Entry forms. Each form edits a draft object held in app.js.
import * as L from './logic.js';
import { esc, icon, chips, hdrBack, SIDES, AREAS, FEELS, WORSE, EXTRAS, LEVELS, CLOTS, COLORS, OV_KINDS, PROTECTION, VISIT_KINDS, HIST_KINDS } from './ui-core.js';

const field = (lbl, name, v, type = 'text', ph = '') =>
  `<div><label class="label" for="f-${name}">${lbl}</label><input class="field" id="f-${name}" type="${type}" data-in="${name}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" ${type === 'text' ? 'autocomplete="off"' : ''}></div>`;
const area = (lbl, name, v, ph) =>
  `<div><label class="label" for="f-${name}">${lbl}</label><textarea class="field" id="f-${name}" data-in="${name}" placeholder="${esc(ph)}">${esc(v ?? '')}</textarea></div>`;
const check = (name, lbl, v) => `<label class="check"><input type="checkbox" data-chk="${name}" ${v ? 'checked' : ''}>${lbl}</label>`;
const group = (lbl, inner) => `<div><span class="label">${lbl}</span>${inner}</div>`;
const dtRow = (f) =>
  `<div class="grid2"><div><label class="label" for="f-date">Date</label><input class="field" id="f-date" type="date" data-in="date" value="${esc(f.date)}" max="${L.addDays(L.today(), 1)}"></div>
   <div><label class="label" for="f-time">Time</label><input class="field" id="f-time" type="time" data-in="time" value="${esc(f.time || '')}"></div></div>`;

const TITLES = { pain: 'pain episode', flow: 'flow', symptom: 'symptom', ovulation: 'ovulation sign', intercourse: 'intercourse', med: 'medication', visit: 'hospital or appointment', history: 'history item', note: 'note' };

export function alertsHtml(type, f) {
  if (type === 'pain') {
    const a = L.painAlert(f);
    if (!a) return '';
    return `<div class="alert red" role="alert"><div class="t">${icon('alert')}<span>${esc(L.PAIN_ALERT_TEXT[a])}</span></div>
      <button type="button" class="btn red" data-a="go" data-v="reports" style="min-height:48px;font-size:15px">Open emergency summary</button></div>`;
  }
  if (type === 'flow' && L.bleedAlert(f)) {
    return `<div class="alert amber" role="alert"><div class="t">${icon('alert')}<span>${esc(L.BLEED_ALERT_TEXT)}</span></div></div>`;
  }
  return '';
}

export function formView(x) {
  const { type, draft: f, id } = x.form;
  const d = x.data;
  const cd = (() => {
    const s = L.periodStarts(d.entries).filter((q) => q <= f.date).pop();
    return s && L.diffDays(f.date, s) < 70 ? L.diffDays(f.date, s) + 1 : null;
  })();
  let body = '';
  if (type === 'pain') {
    const i = Number(f.intensity);
    body = `${dtRow(f)}
    <div class="card"><div class="row between"><span class="label" style="margin:0">Intensity</span><b id="pain-word" style="color:var(--red);font-size:14px">${i >= 7 ? 'Severe' : i >= 4 ? 'Moderate' : i > 0 ? 'Mild' : 'None'}</b></div>
      <div class="row" style="align-items:baseline;gap:6px"><span class="big" id="pain-num" style="color:${i >= 7 ? 'var(--red)' : 'var(--plum)'}">${i}</span><span class="muted" style="font-size:18px">/ 10</span></div>
      <input type="range" min="0" max="10" step="1" value="${i}" data-range="intensity" aria-label="Pain intensity from 0 to 10">
      <div class="row between small muted"><span>0 None</span><span>5 Moderate</span><span>10 Worst</span></div></div>
    <div id="alert-slot">${alertsHtml('pain', f)}</div>
    ${group('Side', chips('side', SIDES, f.side))}
    ${group('Where', chips('area', AREAS, f.area))}
    ${group('What it feels like', chips('feels', FEELS, f.feels, true))}
    ${group('Worse with', chips('worse', WORSE, f.worse, true))}
    ${group('Also had', chips('extras', EXTRAS, f.extras, true))}
    ${check('ongoing', 'Still ongoing', f.ongoing)}
    ${area('Notes', 'notes', f.notes, 'What helped, or anything else, for example went to A&E at 14:20')}`;
  } else if (type === 'flow') {
    body = `${dtRow(f)}
    ${group('How heavy', chips('level', LEVELS, f.level, false, 'red'))}
    ${group('Clots', chips('clots', CLOTS, f.clots, false, 'red') + '<p class="small muted" style="margin-top:8px">Small is smaller than a coin. Large is bigger than a coin.</p>')}
    ${group('Colour', chips('color', COLORS, f.color))}
    <div class="row between card tight"><div><b style="font-size:14px">Products used today</b><div class="small muted">Pads, tampons or cup changes</div></div>
      <div class="stepper"><button type="button" data-a="step" data-f="products" data-v="-1" aria-label="Fewer products">&#8722;</button><b id="prod-num">${Number(f.products) || 0}</b><button type="button" data-a="step" data-f="products" data-v="1" aria-label="More products">+</button></div></div>
    <div class="list">${check('soaked', 'Soaked through a product in under an hour', f.soaked)}${check('faint', 'Felt faint or dizzy', f.faint)}${check('between', 'Bleeding between periods', f.between)}</div>
    <div id="alert-slot">${alertsHtml('flow', f)}</div>
    ${area('Notes', 'notes', f.notes, "Anything else about today's flow")}`;
  } else if (type === 'symptom') {
    const syms = d.settings.symptoms || [];
    const sym = syms.find((s) => s.id === f.symptomId);
    body = `${dtRow(f)}
    ${syms.length ? group('Symptom', `<div class="chips">${syms.map((s) => `<button type="button" class="chip" aria-pressed="${f.symptomId === s.id}" data-a="pick" data-f="symptomId" data-v="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div>`) : '<p class="muted" style="font-size:14px">No symptoms yet. Add the ones to track below, or choose from the suggestions in Settings.</p>'}
    ${sym && sym.kind === 'yesno' ? group('Today', chips('value', [[1, 'Yes'], [0, 'No']].map(([v, l]) => [String(v), l]), String(f.value ?? '1'))) : sym ? `<div class="card"><div class="row" style="align-items:baseline;gap:6px"><span class="big" id="sym-num" style="color:var(--plum)">${Number(f.value) || 0}</span><span class="muted" style="font-size:18px">/ 10</span></div><input type="range" min="0" max="10" step="1" value="${Number(f.value) || 0}" data-range="value" aria-label="${esc(sym.name)} from 0 to 10"></div>` : ''}
    <div class="card"><span class="label">Add a new symptom to track</span><input class="field" id="f-newsym" data-in="newName" value="${esc(f.newName || '')}" placeholder="For example Bloating" aria-label="New symptom name">
      <div class="chips" style="margin:10px 0">${chips('newKind', [['scale', 'Rate 0 to 10'], ['yesno', 'Yes or no']], f.newKind || 'scale')}</div>
      <button type="button" class="btn sec small" data-a="addsym">Add symptom</button></div>
    ${area('Notes', 'notes', f.notes, 'Optional')}`;
  } else if (type === 'ovulation') {
    body = `${dtRow(f)}${group('Sign', chips('kind', OV_KINDS, f.kind))}${area('Notes', 'notes', f.notes, 'For example test brand or temperature reading')}
    <p class="small muted" style="line-height:1.5">A positive LH test or a temperature rise confirms ovulation on the calendar. Egg-white mucus and other signs are saved as notes only.</p>`;
  } else if (type === 'intercourse') {
    body = `${dtRow(f)}${group('Protection', chips('protection', PROTECTION, f.protection))}${area('Notes', 'notes', f.notes, 'Optional')}
    <p class="small muted" style="line-height:1.5">Only shown in doctor reports and the CSV if you turn that on in Settings.</p>`;
  } else if (type === 'med') {
    body = `${field('Medication or supplement', 'name', f.name, 'text', 'For example Metformin')}
    ${field('Dose', 'dose', f.dose, 'text', 'For example 500 mg')}${field('How often', 'freq', f.freq, 'text', 'For example twice a day with food')}
    ${field('What it is for', 'reason', f.reason, 'text', '')}${field('Prescribed by', 'prescriber', f.prescriber, 'text', '')}
    <div class="grid2"><div><label class="label" for="f-date">Started</label><input class="field" id="f-date" type="date" data-in="date" value="${esc(f.date)}"></div>
    <div><label class="label" for="f-stop">Stopped</label><input class="field" id="f-stop" type="date" data-in="stop" value="${esc(f.stop || '')}"></div></div>
    <p class="small muted">Leave Stopped empty while she is still taking it. When a dose changes, stop the old entry and add a new one so the history is kept.</p>
    ${area('Side effects and notes', 'notes', f.notes, 'Why it was stopped, reactions, anything useful for a doctor')}`;
  } else if (type === 'visit') {
    body = `${dtRow(f)}${group('Type', chips('kind', VISIT_KINDS, f.kind))}${field('Where', 'place', f.place, 'text', 'Hospital or clinic name')}${field('Reason', 'reason', f.reason, 'text', '')}
    ${area('What was said or done, and follow-up', 'notes', f.notes, 'Tests, treatment, advice, next steps')}`;
  } else if (type === 'history') {
    body = `${group('Type', chips('kind', HIST_KINDS, f.kind))}${field('Title', 'title', f.title, 'text', 'For example PCOS diagnosed, pelvic ultrasound')}
    <div><label class="label" for="f-date">Date</label><input class="field" id="f-date" type="date" data-in="date" value="${esc(f.date)}"></div>${area('Details and results', 'notes', f.notes, '')}`;
  } else {
    body = `${dtRow(f)}${area('Note', 'text', f.text, 'Anything worth remembering')}`;
  }
  const showCd = ['pain', 'flow', 'symptom', 'ovulation'].includes(type) && cd;
  return `${hdrBack((id ? 'Edit ' : 'Log ') + TITLES[type])}
  <form class="scroll" data-form="1" novalidate>
    ${showCd ? `<div class="row between card tight" style="font-size:14px"><span>${esc(L.fmtLong(f.date))}</span><span style="color:var(--plum);font-weight:600">Cycle day ${cd}</span></div>` : ''}
    ${body}
    <button type="submit" class="btn">Save</button>
    ${id ? '<button type="button" class="btn danger" data-a="delete">Delete this entry</button>' : ''}
  </form>`;
}

export const blankDraft = (type, date) => {
  const base = { date: date || L.today() };
  switch (type) {
    case 'pain': return { ...base, time: L.nowTime(), intensity: 5, side: '', area: '', feels: [], worse: [], extras: [], ongoing: false, notes: '' };
    case 'flow': return { ...base, level: 'medium', clots: 'none', color: '', products: 0, soaked: false, faint: false, between: false, notes: '' };
    case 'symptom': return { ...base, time: L.nowTime(), symptomId: '', value: 5, notes: '' };
    case 'ovulation': return { ...base, kind: 'lh', notes: '' };
    case 'intercourse': return { ...base, time: L.nowTime(), protection: '', notes: '' };
    case 'med': return { ...base, name: '', dose: '', freq: '', reason: '', prescriber: '', stop: '', notes: '' };
    case 'visit': return { ...base, time: L.nowTime(), kind: 'A&E', place: '', reason: '', notes: '' };
    case 'history': return { date: '', kind: 'Diagnosis', title: '', notes: '' };
    default: return { ...base, text: '' };
  }
};

// returns an error message, or null when the draft can be saved
export function validate(type, f) {
  if (!f.date && type !== 'history') return 'Choose a date';
  if (type === 'med' && !String(f.name || '').trim()) return 'Enter the medication name';
  if (type === 'history' && !String(f.title || '').trim()) return 'Enter a title';
  if (type === 'note' && !String(f.text || '').trim()) return 'Write a note';
  if (type === 'symptom' && !f.symptomId) return 'Choose a symptom first';
  if (type === 'intercourse' && !['protected', 'unprotected'].includes(f.protection)) return 'Choose protected or unprotected';
  if (type === 'pain' && f.date > L.addDays(L.today(), 1)) return 'Date is in the future';
  return null;
}

export function cleanDraft(type, f) {
  const o = { ...f, type };
  delete o.newName; delete o.newKind;
  if (type === 'med') o.date = o.date || L.today();
  if (type === 'history') o.date = o.date || '';
  if (type === 'pain') o.intensity = Number(o.intensity) || 0;
  if (type === 'flow') { o.products = Number(o.products) || 0; o.auto = false; } // a day she has edited is no longer an untouched block day
  if (type === 'symptom') o.value = Number(o.value) || 0;
  return o;
}
