// Payroll variance: this month's salary register against last month's. Joiners, leavers, pay changes above a
// threshold, two employees paid into one bank account, missing PAN, UAN or bank details, net pay above gross,
// staff paid after their exit date, and a bridge from last month's gross to this month's. Pure functions, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const PV_FIELDS = [['id', 'Employee code', true], ['name', 'Name'], ['pan', 'PAN'], ['uan', 'UAN'], ['account', 'Bank account no.'], ['dept', 'Department'], ['gross', 'Gross pay', true], ['net', 'Net pay'], ['exit', 'Exit / last working date']];
const PATTERNS = {
  id: [[/^(employee code|emp code|employee id|emp id|emp no|employee no|staff id|code|id)$/, 10], [/emp(loyee)? (code|id|no)|staff id/, 9]],
  name: [[/^(name|employee name|emp name|staff name)$/, 10], [/name/, 6]],
  pan: [[/^(pan|pan no|pan number)$/, 10], [/\bpan\b/, 8]],
  uan: [[/^(uan|uan no|uan number|pf uan)$/, 10], [/\buan\b/, 9]],
  account: [[/^(bank account|account no|account number|bank a c no|bank account no|salary account|a c no)$/, 10], [/account|a c no/, 7]],
  dept: [[/^(department|dept|division|cost centre|cost center|function)$/, 9], [/depart|dept|cost cent/, 7]],
  gross: [[/^(gross|gross pay|gross salary|gross earnings|total earnings|earned gross)$/, 10], [/gross|total earn/, 8]],
  net: [[/^(net|net pay|net salary|take home|net payable|amount paid)$/, 10], [/net/, 8]],
  exit: [[/^(exit date|date of exit|last working day|lwd|relieving date|date of leaving|doe)$/, 10], [/exit|leaving|relieving|last working/, 8]],
};
export const detectPayroll = (rows) => detectBy(rows, PV_FIELDS, PATTERNS, { id: /name|uan|pan|account/, name: /code|id\b/, account: /type|name/, net: /gross/ });

export function staffFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const id = String(get(r, 'id') ?? '').trim();
    const gross = parseAmount(get(r, 'gross'));
    if (!id || /^(grand )?total\b/i.test(id) || !Number.isFinite(gross)) continue;
    out.push({ row: i + 1, id, key: id.toUpperCase().replace(/\s/g, ''), name: String(get(r, 'name') ?? '').trim(), pan: String(get(r, 'pan') ?? '').toUpperCase().trim(), uan: String(get(r, 'uan') ?? '').replace(/\D/g, ''),
      account: String(get(r, 'account') ?? '').replace(/[^0-9A-Za-z]/g, '').replace(/^0+/, ''), dept: String(get(r, 'dept') ?? '').trim(), gross: r2(gross), net: r2(parseAmount(get(r, 'net')) || 0), exit: parseDate(get(r, 'exit')) });
  }
  return out;
}

export const PV_CHECKS = {
  sharedBank: { label: 'Bank account shared with another employee', tone: 'fail' },
  paidAfterExit: { label: 'Paid after the exit date', tone: 'fail' },
  dupId: { label: 'Employee code twice in the register', tone: 'fail' },
  netOverGross: { label: 'Net pay above gross, or not positive', tone: 'fail' },
  change: { label: 'Gross pay changed beyond the threshold', tone: 'warn' },
  missingId: { label: 'No PAN, UAN or bank account', tone: 'warn' },
  joiner: { label: 'Joined (not in last month)', tone: 'info' },
  leaver: { label: 'Left (not in this month)', tone: 'info' },
};

/** opts: { pct (%), min (₹), monthStart (ISO first day of this month, for exit dates) }. */
export function payrollVariance(prev, cur, { pct = 10, min = 0, monthStart = '' } = {}) {
  const found = [];
  const add = (check, x, note = '', delta = 0) => found.push({ check, ...x, note, delta: r2(delta) });
  const P = new Map(prev.map((x) => [x.key, x]));
  const C = new Map();
  for (const x of cur) { if (C.has(x.key)) add('dupId', x, `Also row ${C.get(x.key).row}`, x.gross); else C.set(x.key, x); }
  let joinG = 0, leaveG = 0, chgG = 0;
  for (const x of C.values()) {
    const p = P.get(x.key);
    if (!p) { add('joiner', x, '', x.gross); joinG += x.gross; continue; }
    const d = r2(x.gross - p.gross); chgG += d;
    if (d && Math.abs(d) >= min && (!p.gross || Math.abs(d) / p.gross * 100 >= pct)) add('change', x, `₹${p.gross.toLocaleString('en-IN')} → ₹${x.gross.toLocaleString('en-IN')} (${p.gross ? r2(d / p.gross * 100) : '—'}%)`, d);
  }
  for (const p of P.values()) if (!C.has(p.key)) { add('leaver', p, '', -p.gross); leaveG += p.gross; }
  const byAcc = new Map();
  for (const x of C.values()) if (x.account) { if (!byAcc.has(x.account)) byAcc.set(x.account, []); byAcc.get(x.account).push(x); }
  for (const g of byAcc.values()) if (g.length > 1) for (const x of g) add('sharedBank', x, `Also: ${g.filter((y) => y !== x).map((y) => `${y.id} ${y.name}`).join('; ')}`, x.net);
  for (const x of C.values()) {
    if (x.net && (x.net > x.gross || x.net <= 0)) add('netOverGross', x, `Net ₹${x.net.toLocaleString('en-IN')}, gross ₹${x.gross.toLocaleString('en-IN')}`, x.net);
    else if (!x.net && x.gross <= 0) add('netOverGross', x, 'Gross not positive', 0);
    const miss = [!/^[A-Z]{5}\d{4}[A-Z]$/.test(x.pan) && 'PAN', x.uan.length !== 12 && 'UAN', !x.account && 'bank account'].filter(Boolean);
    if (miss.length) add('missingId', x, `No ${miss.join(', ')}`);
    if (x.exit && monthStart && x.exit < monthStart && x.gross > 0) add('paidAfterExit', x, `Exit ${x.exit}`, x.gross);
  }
  const order = Object.keys(PV_CHECKS);
  found.sort((a, b) => order.indexOf(a.check) - order.indexOf(b.check) || Math.abs(b.delta) - Math.abs(a.delta));
  const counts = Object.fromEntries(order.map((c) => [c, found.filter((f) => f.check === c).length]));
  const prevG = r2(prev.reduce((s, x) => s + x.gross, 0)), curG = r2([...C.values()].reduce((s, x) => s + x.gross, 0));
  const bridge = { prev: prevG, joiners: r2(joinG), leavers: r2(-leaveG), changes: r2(chgG), cur: curG, check: r2(prevG + joinG - leaveG + chgG - curG) };
  const depts = [...new Set([...prev, ...cur].map((x) => x.dept || '—'))].map((dname) => {
    const a = prev.filter((x) => (x.dept || '—') === dname), b = [...C.values()].filter((x) => (x.dept || '—') === dname);
    return { dept: dname, prevHead: a.length, curHead: b.length, prevGross: r2(a.reduce((s, x) => s + x.gross, 0)), curGross: r2(b.reduce((s, x) => s + x.gross, 0)) };
  }).sort((x, y) => y.curGross - x.curGross);
  return { found, counts, bridge, depts, summary: { prevHead: P.size, curHead: C.size, joiners: counts.joiner, leavers: counts.leaver, flagged: new Set(found.filter((f) => PV_CHECKS[f.check].tone !== 'info').map((f) => f.key)).size,
    prevNet: r2(prev.reduce((s, x) => s + x.net, 0)), curNet: r2([...C.values()].reduce((s, x) => s + x.net, 0)) } };
}

export function payrollVarSheets(res) {
  const b = res.bridge;
  return [
    { name: 'Findings', rows: [['Check', 'Code', 'Name', 'Department', 'Gross', 'Net', 'Change', 'Note'], ...res.found.map((f) => [PV_CHECKS[f.check].label, f.id, f.name, f.dept, f.gross, f.net, f.delta, f.note])] },
    { name: 'Gross bridge', rows: [['Last month gross', b.prev], ['Joiners', b.joiners], ['Leavers', b.leavers], ['Pay changes', b.changes], ['This month gross', b.cur], ['Difference (should be 0)', b.check]] },
    { name: 'By department', rows: [['Department', 'Headcount last month', 'Headcount this month', 'Gross last month', 'Gross this month'], ...res.depts.map((x) => [x.dept, x.prevHead, x.curHead, x.prevGross, x.curGross])] },
  ];
}
