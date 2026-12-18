// Monthly payroll: PF (EPF, EPS, EDLI), ESI, professional tax and net pay from an employee sheet, plus the EPFO
// ECR text file. Pure functions, no DOM. Rates are the long-standing ones and can be changed in the options:
// PF 12% of PF wages (basic + DA), wage ceiling ₹15,000 for EPS and EDLI; EPS 8.33%; EDLI 0.5%; EPF admin
// charges 0.5% (at least ₹500 a month); ESI 0.75% employee and 3.25% employer on gross up to ₹21,000.
import { parseAmount, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const PAY_EMP_FIELDS = [['name', 'Employee name', true], ['code', 'Employee code'], ['uan', 'UAN'], ['ip', 'ESI IP number'], ['gross', 'Gross earned', true],
  ['basic', 'Basic'], ['da', 'DA'], ['pfwages', 'PF wages'], ['ncp', 'LOP / NCP days'], ['pt', 'Professional tax'], ['tds', 'TDS'], ['other', 'Other deductions'], ['eps', 'EPS member (Y/N)']];
export const PAYROLL_PATTERNS = {
  name: [[/^(employee|emp|staff|member)? ?name$/, 10], [/name/, 6]], code: [[/^(employee|emp|staff)\.? ?(code|id|no|number)$/, 10]],
  uan: [[/\buan\b/, 10]], ip: [[/\bip ?(no|number)\b|\besic? ?(no|number|ip)\b|insurance no/, 10]],
  gross: [[/^(gross|gross salary|gross wages|gross earned|gross pay|total earnings|earned gross)$/, 10], [/gross/, 8]],
  basic: [[/^basic( salary| pay)?$/, 10], [/basic/, 7]], da: [[/^(da|d\.a\.|dearness allowance)$/, 10], [/dearness/, 8]],
  pfwages: [[/pf ?wages|epf ?wages|pf ?basic/, 10]], ncp: [[/\bncp\b|lop|loss of pay|absent ?days|leave without pay|lwp/, 10]],
  pt: [[/^(pt|p\.t\.|professional tax|prof tax)$/, 10], [/professional ?tax/, 9]], tds: [[/^(tds|income tax|it)$/, 10], [/\btds\b/, 9]],
  other: [[/other ded|advance|loan|recovery/, 8]], eps: [[/\beps\b|pension (member|scheme)/, 9]],
};
export const detectEmployees = (rows) => detectBy(rows, PAY_EMP_FIELDS, PAYROLL_PATTERNS, { name: /code|id|no\b/, gross: /net/, pfwages: /net/ });

export const DEFAULTS = { pfRate: 12, epsRate: 8.33, edliRate: 0.5, adminRate: 0.5, adminMin: 500, ceiling: 15000, capEE: true, esiLimit: 21000, esiEE: 0.75, esiER: 3.25, pt: 0 };

export function employeesFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = String(get(r, 'name') ?? '').trim();
    const gross = parseAmount(get(r, 'gross'));
    if (!name || gross === null || /^(grand )?total/i.test(name)) continue;
    const n = (f) => parseAmount(get(r, f));
    const epsRaw = String(get(r, 'eps') ?? '').trim().toLowerCase();
    out.push({ name, code: String(get(r, 'code') ?? '').trim(), uan: String(get(r, 'uan') ?? '').replace(/\D/g, ''), ip: String(get(r, 'ip') ?? '').replace(/\D/g, ''),
      gross, basic: n('basic'), da: n('da'), pfwages: n('pfwages'), ncp: Math.round(n('ncp') || 0), pt: n('pt'), tds: n('tds') || 0, other: n('other') || 0,
      eps: !/^(n|no|0|false|excluded)$/.test(epsRaw), row: i + 1 });
  }
  return out;
}

const round = Math.round;
/** Computes one month. o: DEFAULTS overrides. */
export function runPayroll(emps, o = {}) {
  const c = { ...DEFAULTS, ...o };
  const rows = emps.map((e) => {
    const notes = [];
    let base = e.pfwages ?? (e.basic !== null || e.da !== null ? (e.basic || 0) + (e.da || 0) : null);
    if (base === null) { base = e.gross; notes.push('PF wages taken as gross: add Basic and DA columns'); }
    const pf = e.uan || c.pfAll !== false;
    const epfWages = pf ? (c.capEE ? Math.min(base, c.ceiling) : base) : 0;
    const capped = pf ? Math.min(base, c.ceiling) : 0;
    const epsWages = pf && e.eps ? capped : 0;
    const ee = round(epfWages * c.pfRate / 100);
    const eps = round(epsWages * c.epsRate / 100);
    const erDiff = ee - eps;
    const edli = round(capped * c.edliRate / 100);
    const esiCovered = e.gross <= c.esiLimit;
    const esiEE = esiCovered ? Math.ceil(r2(e.gross * c.esiEE / 100)) : 0;
    const esiER = esiCovered ? Math.ceil(r2(e.gross * c.esiER / 100)) : 0;
    const pt = e.pt ?? c.pt;
    const deductions = ee + esiEE + (pt || 0) + (e.tds || 0) + (e.other || 0);
    if (pf && !e.uan) notes.push('No UAN: left out of the ECR');
    return { ...e, pfBase: base, epfWages, epsWages, edliWages: capped, ee, eps, erDiff, edli, esiCovered, esiEE, esiER, pt: pt || 0, deductions: r2(deductions),
      net: r2(e.gross - deductions), cost: r2(e.gross + eps + erDiff + edli + esiER), notes };
  });
  const s = (k) => r2(rows.reduce((a, x) => a + (+x[k] || 0), 0));
  const epfWagesTotal = s('epfWages');
  const admin = rows.length ? Math.max(c.adminMin, round(epfWagesTotal * c.adminRate / 100)) : 0;
  return { rows, totals: { gross: s('gross'), ee: s('ee'), eps: s('eps'), erDiff: s('erDiff'), edli: s('edli'), esiEE: s('esiEE'), esiER: s('esiER'), pt: s('pt'), tds: s('tds'),
    net: s('net'), cost: s('cost'), epfWages: epfWagesTotal, admin,
    challan: { ac1: r2(s('ee') + s('erDiff')), ac2: admin, ac10: s('eps'), ac21: s('edli'), ac22: 0 } } };
}

/** EPFO ECR 2.0 text: UAN#~#Name#~#Gross#~#EPF wages#~#EPS wages#~#EDLI wages#~#EE#~#EPS#~#ER (diff)#~#NCP days#~#Refund. */
export function ecrText(res) {
  return res.rows.filter((r) => r.uan && r.epfWages > 0)
    .map((r) => [r.uan, r.name.toUpperCase().replace(/[^A-Z .]/g, ' ').replace(/\s+/g, ' ').trim(), round(r.gross), round(r.epfWages), round(r.epsWages), round(r.edliWages), r.ee, r.eps, r.erDiff, r.ncp || 0, 0].join('#~#'))
    .join('\n');
}

export const REGISTER_HEAD = ['Employee', 'Code', 'UAN', 'ESI IP no.', 'Gross', 'PF wages', 'EPF wages', 'EPS wages', 'EDLI wages', 'PF (employee 12%)', 'EPS (8.33%)', 'EPF employer (diff)', 'EDLI',
  'ESI employee', 'ESI employer', 'Professional tax', 'TDS', 'Other deductions', 'Net pay', 'Cost to employer', 'Notes'];
export function payrollSheets(res, { month = '' } = {}) {
  const t = res.totals;
  return [
    { name: 'Register', rows: [REGISTER_HEAD, ...res.rows.map((r) => [r.name, r.code, r.uan, r.ip, r.gross, r.pfBase, r.epfWages, r.epsWages, r.edliWages, r.ee, r.eps, r.erDiff, r.edli, r.esiEE, r.esiER, r.pt, r.tds, r.other, r.net, r.cost, r.notes.join('; ')]),
      ['Total', '', '', '', t.gross, '', t.epfWages, '', '', t.ee, t.eps, t.erDiff, t.edli, t.esiEE, t.esiER, t.pt, t.tds, '', t.net, t.cost]] },
    { name: 'Challans', rows: [[`PF and ESI for ${month || 'the month'}`], [], ['EPF A/c 1 (employee + employer EPF)', t.challan.ac1], ['EPF A/c 2 (admin charges)', t.challan.ac2], ['EPS A/c 10', t.challan.ac10],
      ['EDLI A/c 21', t.challan.ac21], ['EDLI admin A/c 22', t.challan.ac22], ['PF total', r2(t.challan.ac1 + t.challan.ac2 + t.challan.ac10 + t.challan.ac21)], [],
      ['ESI employee', t.esiEE], ['ESI employer', t.esiER], ['ESI total', r2(t.esiEE + t.esiER)], [], ['Check the rates and the ECR format on the EPFO and ESIC portals before you pay. An aid, not advice.']] },
  ];
}
