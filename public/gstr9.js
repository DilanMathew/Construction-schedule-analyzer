// GSTR-9 annual return worksheet: Tables 4 to 9 built from a year of GSTR-1, GSTR-3B and GSTR-2B JSON files,
// with every row open to a typed override. Pure functions, no DOM.
//
// Where each row comes from (the portal fills several of these itself; this is a cross-check before you file):
//   4A B2C (B2CS + B2CL), 4B B2B, 4C exports with tax, 4D SEZ with tax, 4E deemed exports, 4F advances (net of
//   adjustments), 4I/4J credit and debit notes, all from GSTR-1. 4G inward reverse charge from GSTR-3B 3.1(d).
//   5A exports without tax, 5B SEZ without tax, 5C outward reverse charge, 5D-5F exempt, nil and non-GST from
//   GSTR-1. 6A and 6B-6G from GSTR-3B Table 4(A); 7 from GSTR-3B Table 4(B). 8A from GSTR-2B. 9 from GSTR-3B 3.1.
import { r2 } from './recon.js';
import { returnKind, fpToMonth, gstr2bItc, fyOf, fyMonths, monthName } from './returns.js';

const HEADS = ['txval', 'igst', 'cgst', 'sgst', 'cess'];
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const zero = () => ({ txval: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 });
const amt = (x, tx = 'txval') => { const d = x?.itm_det || x || {}; return { txval: num(d[tx] ?? d.txval), igst: num(d.iamt ?? d.igst), cgst: num(d.camt ?? d.cgst), sgst: num(d.samt ?? d.sgst), cess: num(d.csamt ?? d.cess) }; };
const add = (acc, t, s = 1) => { for (const k of HEADS) acc[k] = r2(acc[k] + s * (t[k] || 0)); return acc; };
const sum = (...ts) => ts.reduce((a, t) => add(a, t), zero());
const diff = (a, b) => add(add(zero(), a), b, -1);
export const taxTotal = (t) => r2(t.igst + t.cgst + t.sgst + t.cess);

export const ROWS = [
  ['4', 'Details of advances, inward and outward supplies on which tax is payable'],
  ['4A', 'Supplies made to unregistered persons (B2C)'],
  ['4B', 'Supplies made to registered persons (B2B)'],
  ['4C', 'Zero-rated supply (export) on payment of tax (except supplies to SEZs)'],
  ['4D', 'Supply to SEZs on payment of tax'],
  ['4E', 'Deemed exports'],
  ['4F', 'Advances on which tax has been paid but invoice has not been issued'],
  ['4G', 'Inward supplies on which tax is to be paid on reverse charge basis'],
  ['4H', 'Sub-total (A to G)', 'calc'],
  ['4I', 'Credit notes issued for (B) to (E) (-)'],
  ['4J', 'Debit notes issued for (B) to (E) (+)'],
  ['4K', 'Supplies / tax declared through amendments (+)'],
  ['4L', 'Supplies / tax reduced through amendments (-)'],
  ['4M', 'Sub-total (I to L)', 'calc'],
  ['4N', 'Supplies and advances on which tax is to be paid (H + M)', 'calc'],
  ['5', 'Details of outward supplies on which tax is not payable'],
  ['5A', 'Zero-rated supply (export) without payment of tax'],
  ['5B', 'Supply to SEZs without payment of tax'],
  ['5C', 'Supplies on which tax is to be paid by the recipient on reverse charge basis'],
  ['5D', 'Exempted'],
  ['5E', 'Nil rated'],
  ['5F', 'Non-GST supply (includes no supply)'],
  ['5G', 'Sub-total (A to F)', 'calc'],
  ['5H', 'Credit notes issued for (A) to (F) (-)'],
  ['5I', 'Debit notes issued for (A) to (F) (+)'],
  ['5J', 'Supplies declared through amendments (+)'],
  ['5K', 'Supplies reduced through amendments (-)'],
  ['5L', 'Sub-total (H to K)', 'calc'],
  ['5M', 'Turnover on which tax is not to be paid (G + L)', 'calc'],
  ['5N', 'Total turnover, including advances (4N + 5M - 4G)', 'calc'],
  ['6', 'Details of ITC availed during the financial year'],
  ['6A', 'Total ITC availed through GSTR-3B (Table 4(A))'],
  ['6B', 'Inward supplies other than imports and reverse charge (inputs, capital goods, input services)'],
  ['6C', 'Reverse charge inward supplies (6C unregistered + 6D registered: split them yourself)'],
  ['6E', 'Import of goods (including supplies from SEZs)'],
  ['6F', 'Import of services (excluding inward supplies from SEZs)'],
  ['6G', 'ITC received from ISD'],
  ['6H', 'ITC reclaimed (other than B above)'],
  ['6I', 'Sub-total (B to H)', 'calc'],
  ['6J', 'Difference (I - A): should be nil', 'calc'],
  ['6O', 'Total ITC availed', 'calc'],
  ['7', 'Details of ITC reversed and ineligible ITC'],
  ['7C', 'Rules 38, 42, 43 and section 17(5) (GSTR-3B 4(B)(1): split into 7A-7E yourself)'],
  ['7H', 'Other reversals (GSTR-3B 4(B)(2))'],
  ['7I', 'Total ITC reversed', 'calc'],
  ['7J', 'Net ITC available for utilisation (6O - 7I)', 'calc'],
  ['8', 'Other ITC related information'],
  ['8A', 'ITC as per GSTR-2B'],
  ['8B', 'ITC as per 6(B) and 6(H) above', 'calc'],
  ['8C', 'ITC on this year\'s inward supplies availed in the next financial year (up to 30 November)'],
  ['8D', 'Difference [A - (B + C)]', 'calc'],
  ['8E', 'ITC available but not availed'],
  ['8F', 'ITC available but ineligible'],
  ['8G', 'IGST paid on import of goods (including supplies from SEZ)'],
  ['8H', 'IGST credit availed on import of goods (6(E) above)', 'calc'],
  ['8I', 'Difference (G - H)', 'calc'],
  ['8K', 'Total ITC to be lapsed in current financial year (E + F + I)', 'calc'],
  ['9', 'Details of tax paid as declared in returns filed during the financial year'],
  ['9', 'Tax payable as per GSTR-3B 3.1 (a), (b) and (d)', 'input'],
].map(([key, label, kind]) => ({ key, label, kind: kind || (key.length === 1 ? 'head' : 'input') }));

/** Values from one GSTR-1 file by GSTR-9 row. */
export function gstr1Rows(json) {
  const d = json?.data || json;
  const o = {}; let amend = 0;
  const put = (k, t, s = 1) => add(o[k] || (o[k] = zero()), t, s);
  for (const c of d.b2b || []) for (const inv of c.inv || []) {
    const typ = String(inv.inv_typ || 'R').toUpperCase();
    const rc = String(inv.rchrg ?? '').toUpperCase() === 'Y';
    for (const it of inv.itms || []) {
      const t = amt(it);
      if (rc) put('5C', { ...t, igst: 0, cgst: 0, sgst: 0, cess: 0 });
      else if (typ === 'SEWP') put('4D', t);
      else if (typ === 'SEWOP') put('5B', t);
      else if (typ === 'DE') put('4E', t);
      else put('4B', t);
    }
  }
  for (const p of d.b2cl || []) for (const inv of p.inv || []) for (const it of inv.itms || []) put('4A', amt(it));
  for (const x of d.b2cs || []) put('4A', amt(x));
  for (const e of d.exp || []) {
    const wp = String(e.exp_typ || '').toUpperCase() !== 'WOPAY';
    for (const inv of e.inv || []) for (const it of inv.itms || []) put(wp ? '4C' : '5A', amt(it));
  }
  const note = (n, typHint = '') => {
    const cn = String(n.ntty ?? n.typ ?? '').toUpperCase() === 'C';
    const typ = String(n.inv_typ || typHint || '').toUpperCase();
    const noTax = String(n.rchrg ?? '').toUpperCase() === 'Y' || typ === 'SEWOP' || typ === 'EXPWOP';
    for (const it of n.itms || []) put(noTax ? (cn ? '5H' : '5I') : (cn ? '4I' : '4J'), amt(it));
  };
  for (const c of d.cdnr || []) for (const n of c.nt || []) note(n);
  for (const n of d.cdnur || []) note({ ...n, ntty: n.ntty }, n.typ);
  for (const a of d.at || []) for (const it of a.itms || []) put('4F', amt(it, 'ad_amt'));
  for (const a of d.txpd || []) for (const it of a.itms || []) put('4F', amt(it, 'ad_amt'), -1);
  const nil = d.nil?.inv || (Array.isArray(d.nil) ? d.nil : []);
  for (const x of nil) { put('5D', { txval: num(x.expt_amt) }); put('5E', { txval: num(x.nil_amt) }); put('5F', { txval: num(x.ngsup_amt) }); }
  for (const k of ['b2ba', 'b2cla', 'b2csa', 'cdnra', 'cdnura', 'expa', 'ata', 'txpda']) for (const x of d[k] || []) amend += (x.inv || x.nt || x.itms || [x]).length;
  return { rows: o, amendments: amend };
}

/** Values from one GSTR-3B file. */
export function gstr3bRows(json) {
  const d = json?.data || json;
  const s = d.sup_details || {}, e = d.itc_elg || {};
  const by = (list, ty) => sum(...(list || []).filter((x) => String(x.ty).toUpperCase() === ty).map((x) => amt(x)));
  const itcAll = sum(...(e.itc_avl || []).map((x) => amt(x)));
  return {
    out: sum(amt(s.osup_det), amt(s.osup_zero)), rcm: amt(s.isup_rev), zero: amt(s.osup_zero), det: amt(s.osup_det),
    nilTx: num(s.osup_nil_exmp?.txval), nongstTx: num(s.osup_nongst?.txval),
    itc: { all: itcAll, IMPG: by(e.itc_avl, 'IMPG'), IMPS: by(e.itc_avl, 'IMPS'), ISRC: by(e.itc_avl, 'ISRC'), ISD: by(e.itc_avl, 'ISD'), OTH: by(e.itc_avl, 'OTH') },
    rev: { RUL: by(e.itc_rev, 'RUL'), OTH: by(e.itc_rev, 'OTH') },
  };
}

/**
 * files: [{ name, json }]. opts: { fy: '2025-26' (else the year most files fall in), overrides: { '8C': { igst, ... } } }.
 * Returns { fy, gstin, rows: [{ key, label, kind, val, source, overridden }], months, checks, warnings }.
 */
export function buildGstr9(files, { fy = '', overrides = {} } = {}) {
  const warnings = [];
  const seen = { gstr1: new Map(), gstr3b: new Map(), gstr2b: new Map() };
  const gstins = new Set();
  for (const f of files) {
    const kind = returnKind(f.json);
    if (!kind) { warnings.push(`${f.name}: not a GSTR-1, GSTR-3B or GSTR-2B JSON file; skipped.`); continue; }
    const d = f.json?.data || f.json;
    const month = fpToMonth(d.fp || d.ret_period || d.rtnprd);
    if (!month) { warnings.push(`${f.name}: no return period found; skipped.`); continue; }
    if (d.gstin) gstins.add(String(d.gstin).toUpperCase());
    if (seen[kind].has(month)) warnings.push(`Two ${kind.toUpperCase()} files for ${monthName(month)}: used ${f.name}.`);
    seen[kind].set(month, { name: f.name, json: f.json });
  }
  if (gstins.size > 1) warnings.push(`The files belong to ${gstins.size} GSTINs (${[...gstins].join(', ')}). GSTR-9 is filed for one GSTIN.`);
  const all = [...seen.gstr1.keys(), ...seen.gstr3b.keys(), ...seen.gstr2b.keys()];
  if (!fy) {
    const c = {}; for (const m of all) c[fyOf(`${m}-01`)] = (c[fyOf(`${m}-01`)] || 0) + 1;
    fy = Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }
  const months = fy ? fyMonths(fy) : [];
  const inFy = new Set(months);
  for (const k of Object.keys(seen)) for (const m of [...seen[k].keys()]) if (!inFy.has(m)) { warnings.push(`${seen[k].get(m).name} is for ${monthName(m)}, outside FY ${fy}; left out.`); seen[k].delete(m); }

  const v = {}; let amendments = 0;
  const put = (k, t, s = 1) => add(v[k] || (v[k] = zero()), t, s);
  const perMonth = [];
  for (const m of months) {
    const row = { month: m, g1: null, b3out: null, g2b: null, b3itc: null };
    if (seen.gstr1.has(m)) {
      const g = gstr1Rows(seen.gstr1.get(m).json); amendments += g.amendments;
      for (const [k, t] of Object.entries(g.rows)) put(k, t);
      row.g1 = r2(['4A', '4B', '4C', '4D', '4E', '4F', '4J'].reduce((s, k) => s + taxTotal(g.rows[k] || zero()), 0) - taxTotal(g.rows['4I'] || zero()));
    }
    if (seen.gstr3b.has(m)) {
      const b = gstr3bRows(seen.gstr3b.get(m).json);
      put('4G', b.rcm); put('9', sum(b.out, b.rcm)); put('6A', b.itc.all);
      put('6B', b.itc.OTH); put('6C', b.itc.ISRC); put('6E', b.itc.IMPG); put('6F', b.itc.IMPS); put('6G', b.itc.ISD);
      put('7C', b.rev.RUL); put('7H', b.rev.OTH);
      put('_3bOutTx', { txval: r2(b.det.txval + b.zero.txval + b.nilTx + b.nongstTx) });
      row.b3out = taxTotal(b.out); row.b3itc = taxTotal(b.itc.all);
    }
    if (seen.gstr2b.has(m)) {
      const t = gstr2bItc(seen.gstr2b.get(m).json);
      put('8A', { txval: 0, igst: t.tax.igst, cgst: t.tax.cgst, sgst: t.tax.sgst, cess: t.tax.cess });
      row.g2b = t.total;
      if (t.other.length) warnings.push(`GSTR-2B ${monthName(m)} has ${t.other.join(', ').toUpperCase()} sections that are not added to 8A here: check 8A on the portal.`);
    }
    perMonth.push(row);
  }
  if (amendments) warnings.push(`${amendments} amended document(s) in GSTR-1 (B2BA, CDNRA and similar). They are not added: enter the net effect in 4K/4L or 5J/5K.`);

  // Typed overrides replace an input row before the totals are worked out.
  const over = new Set();
  for (const [k, t] of Object.entries(overrides || {})) {
    if (!t || typeof t !== 'object') continue;
    const row = ROWS.find((r) => r.key === k && r.kind === 'input');
    if (!row) continue;
    v[k] = { ...zero(), ...Object.fromEntries(HEADS.map((h) => [h, num(t[h])])) }; over.add(k);
  }
  const g = (k) => v[k] || zero();
  v['4H'] = sum(g('4A'), g('4B'), g('4C'), g('4D'), g('4E'), g('4F'), g('4G'));
  v['4M'] = add(add(diff(g('4J'), g('4I')), g('4K')), g('4L'), -1);
  v['4N'] = sum(g('4H'), g('4M'));
  v['5G'] = sum(g('5A'), g('5B'), g('5C'), g('5D'), g('5E'), g('5F'));
  v['5L'] = add(add(diff(g('5I'), g('5H')), g('5J')), g('5K'), -1);
  v['5M'] = sum(g('5G'), g('5L'));
  v['5N'] = { ...diff(sum(g('4N'), g('5M')), g('4G')), igst: 0, cgst: 0, sgst: 0, cess: 0 };
  v['6I'] = sum(g('6B'), g('6C'), g('6E'), g('6F'), g('6G'), g('6H'));
  v['6J'] = diff(g('6I'), g('6A'));
  v['6O'] = g('6I');
  v['7I'] = sum(g('7C'), g('7H'));
  v['7J'] = diff(g('6O'), g('7I'));
  v['8B'] = sum(g('6B'), g('6H'));
  v['8D'] = diff(g('8A'), sum(g('8B'), g('8C')));
  v['8H'] = g('6E');
  v['8I'] = diff(g('8G'), g('8H'));
  v['8K'] = sum(g('8E'), g('8F'), g('8I'));
  for (const k of ['5A', '5B', '5C', '5D', '5E', '5F', '5G', '5H', '5I', '5J', '5K', '5L', '5M']) if (v[k]) v[k] = { ...v[k], igst: 0, cgst: 0, sgst: 0, cess: 0 };
  for (const k of ['6A', '6B', '6C', '6E', '6F', '6G', '6H', '6I', '6J', '6O', '7C', '7H', '7I', '7J', '8A', '8B', '8C', '8D', '8E', '8F', '8G', '8H', '8I', '8K', '9']) if (v[k]) v[k].txval = 0;

  const SRC = { 4: 'GSTR-1', '4G': 'GSTR-3B 3.1(d)', 5: 'GSTR-1', 6: 'GSTR-3B 4(A)', 7: 'GSTR-3B 4(B)', '8A': 'GSTR-2B', 9: 'GSTR-3B 3.1' };
  const rows = ROWS.map((r) => ({ ...r, val: r.kind === 'head' ? null : g(r.key), overridden: over.has(r.key),
    source: r.kind === 'calc' ? 'worked out' : over.has(r.key) ? 'typed' : ['4K', '4L', '5J', '5K', '6H', '8C', '8E', '8F', '8G'].includes(r.key) ? 'type it' : SRC[r.key] || SRC[r.key[0]] || '' }));

  // Cross-checks the officer will run too.
  const checks = [];
  const tol = 1;
  const g1Tax = taxTotal(diff(g('4N'), g('4G'))), b3Tax = r2(taxTotal(g('9')) - taxTotal(g('4G')));
  if (seen.gstr1.size && seen.gstr3b.size) {
    const dd = r2(g1Tax - b3Tax);
    checks.push({ label: 'Output tax: GSTR-1 (4N less 4G) vs GSTR-3B 3.1(a) and (b)', a: g1Tax, b: b3Tax, diff: dd,
      tone: Math.abs(dd) <= tol ? 'pass' : dd > 0 ? 'fail' : 'warn',
      note: Math.abs(dd) <= tol ? 'Agrees.' : dd > 0 ? 'GSTR-1 shows more tax than GSTR-3B paid. Pay the shortfall with interest through DRC-03 and show it in Table 14.' : 'GSTR-3B paid more than GSTR-1 shows. Check for invoices missing from GSTR-1 or tax paid twice.' });
    const t1 = r2(g('4N').txval - g('4G').txval + g('5M').txval), t3 = g('_3bOutTx').txval;
    const dt = r2(t1 - t3);
    checks.push({ label: 'Turnover: GSTR-1 (4N less 4G, plus 5M) vs GSTR-3B 3.1(a), (b), (c) and (e)', a: t1, b: t3, diff: dt, tone: Math.abs(dt) <= tol ? 'pass' : 'warn',
      note: Math.abs(dt) <= tol ? 'Agrees.' : 'Taxable values differ between the two returns: find the months in the table below.' });
  }
  if (seen.gstr2b.size) {
    const d8 = taxTotal(g('8D'));
    checks.push({ label: 'ITC: GSTR-2B (8A) vs ITC claimed (8B + 8C)', a: taxTotal(g('8A')), b: r2(taxTotal(g('8B')) + taxTotal(g('8C'))), diff: d8,
      tone: Math.abs(d8) <= tol ? 'pass' : d8 < 0 ? 'fail' : 'warn',
      note: Math.abs(d8) <= tol ? 'Agrees.' : d8 < 0 ? 'You claimed more ITC than GSTR-2B shows. Expect a notice unless the extra is explained (imports, ISD, reverse charge, rule 37 re-claims).' : 'GSTR-2B shows ITC you did not claim. Unless it is in 8C, it lapses (8E or 8F).' });
  }
  const j = taxTotal(g('6J'));
  if (Math.abs(j) > tol) checks.push({ label: '6J: Table 6 split vs 6A', a: taxTotal(g('6I')), b: taxTotal(g('6A')), diff: j, tone: 'warn', note: 'The split in 6B to 6H should add up to 6A. Check your overrides.' });
  const missing = { gstr1: months.filter((m) => !seen.gstr1.has(m)), gstr3b: months.filter((m) => !seen.gstr3b.has(m)), gstr2b: months.filter((m) => !seen.gstr2b.has(m)) };
  return { fy, gstin: [...gstins][0] || '', rows, months: perMonth, missing, checks, warnings,
    counts: { gstr1: seen.gstr1.size, gstr3b: seen.gstr3b.size, gstr2b: seen.gstr2b.size } };
}

/** GSTR-9 for a financial year is due on 31 December after it ends. */
export const gstr9Due = (fy) => `${+String(fy).slice(0, 4) + 1}-12-31`;

export function gstr9Sheets(res) {
  const H = ['Table', 'Description', 'Taxable value', 'IGST', 'CGST', 'SGST', 'Cess', 'Source'];
  const body = res.rows.map((r) => (r.kind === 'head' ? [r.key, r.label] : [r.key, r.label, r.val.txval, r.val.igst, r.val.cgst, r.val.sgst, r.val.cess, r.source]));
  return [
    { name: 'GSTR-9 worksheet', rows: [[`GSTR-9 worksheet, FY ${res.fy}${res.gstin ? `, GSTIN ${res.gstin}` : ''}`], [], H, ...body, [],
      ['Built from the returns you uploaded. Check each figure against your books and the portal\'s auto-filled values before you file. An aid, not tax advice.']] },
    { name: 'Checks', rows: [['Check', 'Figure A', 'Figure B', 'Difference', 'Note'], ...res.checks.map((c) => [c.label, c.a, c.b, c.diff, c.note])] },
    { name: 'Month by month', rows: [['Month', 'GSTR-1 tax', 'GSTR-3B output tax', 'Difference', 'GSTR-2B ITC', 'GSTR-3B ITC', 'Difference'],
      ...res.months.map((m) => [monthName(m.month), m.g1 ?? 'no file', m.b3out ?? 'no file', m.g1 !== null && m.b3out !== null ? r2(m.g1 - m.b3out) : '', m.g2b ?? 'no file', m.b3itc ?? 'no file', m.g2b !== null && m.b3itc !== null ? r2(m.b3itc - m.g2b) : ''])] },
    { name: 'Notes', rows: [...res.warnings.map((w) => [w]), [], ['Missing GSTR-1', res.missing.gstr1.map(monthName).join(', ')], ['Missing GSTR-3B', res.missing.gstr3b.map(monthName).join(', ')], ['Missing GSTR-2B', res.missing.gstr2b.map(monthName).join(', ')]] },
  ];
}
