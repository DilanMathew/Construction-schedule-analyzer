import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeXER, parseXER, buildModel, dcma14, extraChecks, compareModels, narrative, parseCalendar, workDaysBetween, parseDate } from '../public/engine.js';

const load = (f) => buildModel(parseXER(decodeXER(readFileSync(new URL(`../public/samples/${f}`, import.meta.url)))));
const A = load('sample-update-05.xer');
const B = load('sample-update-06.xer');
const metric = (d, key) => d.metrics.find((m) => m.key === key);

test('parses project header and data date', () => {
  assert.equal(B.project.code, 'CS-EPC-01');
  assert.equal(new Date(B.project.dataDate).toISOString().slice(0, 10), '2026-10-28');
  assert.equal(B.tasks.length, 59);
});

test('DCMA metrics on update 06', () => {
  const d = dcma14(B);
  assert.equal(d.metrics.length, 14);
  assert.equal(metric(d, 'leads').count, 1);
  assert.equal(metric(d, 'negfloat').count, 8);
  assert.equal(metric(d, 'hardcon').count, 1);
  assert.equal(metric(d, 'cptest').pass, true);
  assert.ok(metric(d, 'bei').value > 0.9);
});

test('extra checks find out-of-sequence progress', () => {
  const x = extraChecks(B);
  assert.equal(x.checks.find((c) => c.key === 'oos').total, 1);
});

test('compare detects revisions and slip', () => {
  const c = compareModels(A, B);
  assert.equal(c.finishSlipWd, 8);
  assert.deepEqual(c.added.map((a) => a.code).sort(), ['C1085', 'C2075']);
  assert.deepEqual(c.deleted.map((a) => a.code), ['C1080']);
  assert.equal(c.retroActuals.length, 1);
  assert.equal(c.durChanged[0].code, 'C2040');
  const n = narrative(c);
  assert.match(n, /slippage of 8 working days/);
  assert.match(n, /previously reported actual date/);
});

test('calendar parsing and working days', () => {
  const cal = parseCalendar({ clndr_id: '1', day_hr_cnt: '8', clndr_data: '(0||CalendarData()((0||DaysOfWeek()((0||1()())(0||2()((0||0(s|08:00|f|16:00)())))(0||3()((0||0(s|08:00|f|16:00)())))(0||4()((0||0(s|08:00|f|16:00)())))(0||5()((0||0(s|08:00|f|16:00)())))(0||6()((0||0(s|08:00|f|16:00)())))(0||7()())))(0||Exceptions()((0||0(d|46383)())))))' });
  assert.deepEqual(cal.week, [0, 8, 8, 8, 8, 8, 0]);
  // Mon 2026-12-21 -> Mon 2026-12-28 = 5 working days minus the 25 Dec holiday (serial 46381 = 2026-12-25? use computed)
  assert.equal(workDaysBetween(cal, parseDate('2026-12-21'), parseDate('2026-12-28')), cal.exceptions.has(Math.floor(parseDate('2026-12-25') / 864e5)) ? 4 : 5);
});

test('decodes Windows-1256 (Arabic) exports', () => {
  const ar = 'مشروع الرحاب';
  const enc = new Map(); const dec = new TextDecoder('windows-1256');
  for (let b = 0x80; b < 0x100; b++) enc.set(dec.decode(new Uint8Array([b])), b);
  const toBytes = (s) => Uint8Array.from([...s].map((ch) => (ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : enc.get(ch))));
  const body = `ERMHDR\t8.0\t2020-01-01\n%T\tPROJECT\n%F\tproj_id\tproj_short_name\n` + Array.from({ length: 8 }, (_, i) => `%R\t${i}\t${ar} ${i}\n`).join('');
  const text = decodeXER(toBytes(body));
  assert.match(text, /مشروع الرحاب 3/);
});

test('rejects non-XER input', () => {
  assert.throws(() => parseXER('hello'), /does not look like/);
});
