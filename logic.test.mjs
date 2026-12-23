import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import * as V from '../vault.js';

const mk = (over) => ({ id: L.uid(), updatedAt: 1, createdAt: 1, deleted: false, ...over });
function dataWith(list) {
  const d = L.emptyData();
  for (const e of list) { const x = mk(e); d.entries[x.id] = x; }
  return d;
}
const flowDays = (start, n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({ type: 'flow', date: L.addDays(start, i), level: 'medium', ...extra }));

test('date helpers', () => {
  assert.equal(L.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(L.diffDays('2026-12-21', '2026-12-20'), 1);
  assert.equal(L.diffDays('2026-03-30', '2026-03-28'), 2); // across a DST change
  assert.equal(L.fmtRange('2027-01-17', '2027-01-24'), '17 to 24 Jan');
  assert.equal(L.rangesText([1, 2, 3, 13, 14, 16]), '1 to 3, 13 to 14, 16');
});

test('period starts ignore spotting and between-period bleeding', () => {
  const d = dataWith([
    ...flowDays('2026-11-18', 5),
    { type: 'flow', date: '2026-12-07', level: 'spotting' },
    { type: 'flow', date: '2026-12-09', level: 'heavy', between: true },
    ...flowDays('2026-12-20', 2),
  ]);
  assert.deepEqual(L.periodStarts(d.entries), ['2026-11-18', '2026-12-20']);
});

test('prediction with one cycle of history widens the default range', () => {
  const d = dataWith([...flowDays('2026-11-18', 5), ...flowDays('2026-12-20', 2)]);
  const p = L.predict(d, '2026-12-21');
  assert.equal(p.lastStart, '2026-12-20');
  assert.equal(p.cycleDay, 2);
  assert.equal(p.min, 28);
  assert.equal(p.max, 35);
  assert.deepEqual(p.nextStart, ['2027-01-17', '2027-01-24']);
  assert.equal(p.ovulation.confirmed, false);
  assert.deepEqual(p.ovulation.window, ['2027-01-01', '2027-01-12']);
});

test('prediction keeps the typical range until six cycles are logged', () => {
  const d = dataWith([
    ...flowDays('2026-08-01', 4), ...flowDays('2026-09-02', 4), ...flowDays('2026-10-05', 4),
    ...flowDays('2026-11-08', 4), ...flowDays('2026-12-10', 4),
  ]);
  const p = L.predict(d, '2026-12-12');
  assert.equal(p.basis, 'history');
  assert.equal(p.min, 28); // observed 32 to 34 is still inside the typical 28 to 35
  assert.equal(p.max, 35);
});

test('prediction uses observed range plus a margin from six cycles', () => {
  const starts = ['2026-01-01', '2026-02-02', '2026-03-05', '2026-04-06', '2026-05-08', '2026-06-09', '2026-07-12'];
  const d = dataWith(starts.flatMap((s) => flowDays(s, 4)));
  const p = L.predict(d, '2026-07-14');
  const lens = L.cycleLengths(L.periodStarts(d.entries)).slice(-6);
  assert.equal(p.min, Math.min(...lens) - 2);
  assert.equal(p.max, Math.max(...lens) + 2);
});

test('a few forgotten days do not create a false period start', () => {
  const d = dataWith([
    { type: 'flow', date: '2026-12-01', level: 'medium' },
    { type: 'flow', date: '2026-12-02', level: 'medium' },
    { type: 'flow', date: '2026-12-06', level: 'light' }, // days 3 to 5 not logged
  ]);
  assert.deepEqual(L.periodStarts(d.entries), ['2026-12-01']);
});

test('data from Drive or an imported file is validated', () => {
  const good = { id: 'a', type: 'note', date: '2026-12-01', updatedAt: 3, text: 'ok' };
  const clean = L.sanitizeEntries({
    a: good,
    b: { id: 'zzz', type: 'note', date: '2026-12-01', updatedAt: 1 }, // id does not match key
    c: { id: 'c', type: 'note', date: 'not a date', updatedAt: 1 },
    d: { id: 'd', type: 'pain', date: '2026-12-02', updatedAt: 1, feels: 'sharp' },
    e: null,
  });
  assert.deepEqual(Object.keys(clean).sort(), ['a', 'd']);
  assert.deepEqual(clean.d.feels, []);
  assert.deepEqual(L.sanitizeEntries([1, 2]), {});
  const s = L.normSettings({ symptoms: 'x', careTeam: null, cycleRange: { min: 5, max: 1 } });
  assert.deepEqual(s.symptoms, []);
  assert.deepEqual(s.cycleRange, { min: 28, max: 35 });
  const merged = L.merge(L.emptyData(), { entries: { bad: { id: 'bad', type: 'x' }, a: good }, settings: null });
  assert.deepEqual(Object.keys(merged.data.entries), ['a']);
});

test('confirmed ovulation (LH positive) narrows the next period', () => {
  const d = dataWith([
    ...flowDays('2026-12-20', 4),
    { type: 'ovulation', kind: 'lh', date: '2027-01-02' },
  ]);
  const p = L.predict(d, '2027-01-04');
  assert.equal(p.ovulation.confirmed, true);
  assert.equal(p.ovulation.date, '2027-01-03');
  assert.deepEqual(p.nextStart, ['2027-01-15', '2027-01-19']);
});

test('late period is flagged', () => {
  const d = dataWith([...flowDays('2026-10-01', 4)]);
  const p = L.predict(d, '2026-11-20');
  assert.equal(p.late, true);
  assert.ok(p.daysLate > 0);
});

test('pain alerts', () => {
  assert.equal(L.painAlert({ intensity: 5, side: 'left', feels: ['sharp'], extras: [] }), null);
  assert.equal(L.painAlert({ intensity: 7, side: 'left', feels: [], extras: ['nausea'] }), 'urgent');
  assert.equal(L.painAlert({ intensity: 9, side: 'right', feels: ['twisting'], extras: [] }), 'urgent');
  assert.equal(L.painAlert({ intensity: 8, side: 'both', feels: ['dull'], extras: [] }), 'high');
  assert.equal(L.bleedAlert({ soaked: true }), true);
  assert.equal(L.bleedAlert({}), false);
});

test('pain series and stats', () => {
  const d = dataWith([
    ...flowDays('2026-11-18', 4),
    { type: 'pain', date: '2026-11-18', intensity: 7, side: 'left', worse: ['urine'], feels: ['sharp'], extras: [] },
    { type: 'pain', date: '2026-11-18', intensity: 5, side: 'left', worse: [], feels: [], extras: [] },
    { type: 'pain', date: '2026-12-01', intensity: 8, side: 'right', worse: ['urine'], feels: [], extras: ['nausea'] },
    ...flowDays('2026-12-20', 2),
    { type: 'pain', date: '2026-12-21', intensity: 6, side: 'left', worse: [], feels: [], extras: [] },
    { type: 'visit', date: '2026-12-12', kind: 'A&E' },
  ]);
  const s = L.painSeries(d, 'start', 3, '2026-12-21');
  assert.equal(s.length, 2);
  assert.equal(s[0].current, true);
  assert.deepEqual(s[0].points, [{ x: 2, y: 6 }]);
  assert.deepEqual(s[1].points, [{ x: 1, y: 7 }, { x: 14, y: 8 }]);
  const o = L.painSeries(d, 'ovulation', 3, '2026-12-21');
  assert.equal(o[1].points.length, 2);
  const st = L.painStats(d, '2026-11-01', '2026-12-31');
  assert.equal(st.total, 4);
  assert.equal(st.severe, 2);
  assert.equal(st.sidePct.left, 75);
  assert.equal(st.triggers[0][0], 'urine');
  assert.equal(st.visits.length, 1);
});

test('calendar day map', () => {
  const d = dataWith([
    { type: 'flow', date: '2026-12-20', level: 'heavy' },
    { type: 'pain', date: '2026-12-20', intensity: 8 },
    { type: 'flow', date: '2026-12-07', level: 'spotting' },
  ]);
  const m = L.dayMap(d.entries);
  assert.equal(m['2026-12-20'].flow, 3);
  assert.equal(m['2026-12-20'].pain, 8);
  assert.equal(m['2026-12-07'].spot, true);
});

test('merge keeps the newest edit and flags what changed', () => {
  const a = dataWith([{ id: 'x', type: 'note', date: '2026-12-01', text: 'old', updatedAt: 1 }]);
  const b = dataWith([
    { id: 'x', type: 'note', date: '2026-12-01', text: 'new', updatedAt: 5 },
    { id: 'y', type: 'note', date: '2026-12-02', text: 'other', updatedAt: 2 },
  ]);
  const r = L.merge(a, b);
  assert.equal(r.data.entries.x.text, 'new');
  assert.ok(r.data.entries.y);
  assert.equal(r.changedLocal, true);
  assert.equal(L.merge(r.data, b).changedLocal, false);
  const c = JSON.parse(JSON.stringify(b)); c.entries.x.updatedAt = 1;
  assert.equal(L.merge(b, c).changedRemote, true);
  const del = dataWith([{ id: 'x', type: 'note', date: '2026-12-01', text: 'gone', updatedAt: 9, deleted: true }]);
  assert.equal(L.merge(a, del).data.entries.x.deleted, true);
});

test('csv and summary text', () => {
  const d = dataWith([{ type: 'pain', date: '2026-12-21', time: '08:15', intensity: 6, side: 'left', notes: 'said "ouch", twice' }]);
  const csv = L.toCSV(d);
  assert.match(csv, /"said ""ouch"", twice"/);
  d.settings.name = 'Test';
  assert.match(L.summaryText(d, '2026-12-21'), /PCOS summary for Test/);
});

test('vault: passphrase, recovery code, wrong secret', async () => {
  const { key, header, recovery } = await V.createVault('a long passphrase here', 1000);
  const blob = await V.encryptJSON(key, { hello: 'world' });
  assert.deepEqual(await V.decryptJSON(key, blob), { hello: 'world' });
  const k2 = await V.openVault(header, 'a long passphrase here', 'pass');
  assert.deepEqual(await V.decryptJSON(k2, blob), { hello: 'world' });
  const k3 = await V.openVault(header, recovery.toLowerCase(), 'rec');
  assert.deepEqual(await V.decryptJSON(k3, blob), { hello: 'world' });
  await assert.rejects(() => V.openVault(header, 'wrong', 'pass'), /Wrong/);
  await assert.rejects(() => V.openVault({ ...header, iter: 999999999 }, 'a long passphrase here', 'pass'), /Unreadable/);
  await assert.rejects(() => crypto.subtle.exportKey('raw', key)); // not extractable
  const tampered = { ...blob, ct: V.toB64(new Uint8Array(40)) };
  await assert.rejects(() => V.decryptJSON(key, tampered));
});

test('pin hashing and lockout schedule', async () => {
  const stored = await V.hashPin('123456');
  assert.equal(await V.verifyPin('123456', stored), true);
  assert.equal(await V.verifyPin('654321', stored), false);
  assert.equal(V.lockoutSeconds(3), 0);
  assert.equal(V.lockoutSeconds(5), 60);
  assert.equal(V.lockoutSeconds(6), 0);
  assert.equal(V.lockoutSeconds(10), 300);
  assert.equal(V.lockoutSeconds(15), 1800);
  assert.equal(V.lockoutSeconds(40), 7200);
});
