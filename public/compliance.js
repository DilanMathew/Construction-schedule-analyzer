// Compliance calendar for a CA practice: which returns fall due for each client in a month, from the standard
// GST due dates. Pure functions, no DOM. Extensions notified by CBIC or the CBDT override these dates.
//
// GST (CGST Act and Rules): monthly GSTR-1 on the 11th and GSTR-3B on the 20th of the next month. QRMP:
// GSTR-1 on the 13th after the quarter (IFF optional on the 13th for the first two months), GSTR-3B on the 22nd
// (state codes 22-37 except 28) or the 24th (other states) after the quarter, PMT-06 on the 25th for the first
// two months. Composition: CMP-08 on the 18th after the quarter, GSTR-4 on 30 April. GSTR-9 and 9C: 31 December.
import { cleanGstin } from './recon.js';

const pad = (n) => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (ym) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const addMonths = (ym, n) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };
const QEND = new Set([3, 6, 9, 12]);
const qLabel = (ym) => { const m = +ym.slice(5, 7), y = +ym.slice(0, 4); const q = m <= 3 ? 4 : Math.ceil((m - 3) / 3); const fy = m <= 3 ? y - 1 : y; return `Q${q} ${fy}-${String(fy + 1).slice(2)}`; };
const fyLabel = (y) => `${y}-${String(y + 1).slice(2)}`;
const lastDay = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const STATE_22 = new Set(['22', '23', '24', '25', '26', '27', '29', '30', '31', '32', '33', '34', '35', '36', '37']);
export const qrmp3bDay = (gstin) => (STATE_22.has(cleanGstin(gstin).slice(0, 2)) ? 22 : 24);

export const GST_TYPES = { monthly: 'Monthly', qrmp: 'Quarterly (QRMP)', composition: 'Composition', none: 'Not registered' };

/**
 * Tasks due in calendar month `ym` (YYYY-MM) for one client.
 * client: { id, name, gstin, gst, annual (GSTR-9 applies), audit9c (GSTR-9C applies), custom: [{ name, day }] }
 */
export function tasksFor(client, ym) {
  const t = [];
  const prev = addMonths(ym, -1), m = +ym.slice(5, 7), y = +ym.slice(0, 4), pm = +prev.slice(5, 7);
  const add = (key, form, period, day, note = '', optional = false) => t.push({ client: client.id, key: `${key}|${period}`, form, period, due: `${ym}-${pad(Math.min(day, lastDay(ym)))}`, note, optional });
  if (client.gst === 'monthly') {
    add('gstr1', 'GSTR-1', monthName(prev), 11);
    add('gstr3b', 'GSTR-3B', monthName(prev), 20);
  } else if (client.gst === 'qrmp') {
    if (QEND.has(pm)) {
      add('gstr1', 'GSTR-1 (quarterly)', qLabel(prev), 13);
      add('gstr3b', 'GSTR-3B (quarterly)', qLabel(prev), qrmp3bDay(client.gstin));
    } else {
      add('iff', 'IFF (optional)', monthName(prev), 13, 'B2B invoices for the month, if the client wants them in buyers\' GSTR-2B now', true);
      add('pmt06', 'PMT-06 tax payment', monthName(prev), 25, 'Fixed sum or self-assessed tax for the month');
    }
  } else if (client.gst === 'composition') {
    if (QEND.has(pm)) add('cmp08', 'CMP-08', qLabel(prev), 18);
    if (m === 4) add('gstr4', 'GSTR-4 (annual)', `FY ${fyLabel(y - 1)}`, 30);
  }
  if ((client.gst === 'monthly' || client.gst === 'qrmp') && m === 12) {
    if (client.annual !== false) add('gstr9', 'GSTR-9', `FY ${fyLabel(y - 1)}`, 31, 'Optional where turnover was up to ₹2 crore: check the current notification');
    if (client.audit9c) add('gstr9c', 'GSTR-9C', `FY ${fyLabel(y - 1)}`, 31);
  }
  for (const c of client.custom || []) if (c.name && +c.day) add(`custom:${c.name}`, c.name, monthName(prev), +c.day);
  return t;
}

/** All tasks of the month, with status from `done` ({ [client|key]: { status, on } }) and lateness at `today`. */
export function monthBoard(clients, ym, done = {}, today = '') {
  const rows = [];
  for (const c of clients) for (const task of tasksFor(c, ym)) {
    const st = done[`${c.id}|${task.key}`] || {};
    const status = st.status || 'pending';
    rows.push({ ...task, name: c.name, gstin: c.gstin, status, on: st.on || '', late: status === 'pending' && !task.optional && today && task.due < today, missed: status === 'pending' && task.optional && today && task.due < today, lateFiled: status !== 'pending' && st.on && st.on > task.due });
  }
  rows.sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  const count = (f) => rows.filter(f).length;
  return { rows, total: rows.length, pending: count((r) => r.status === 'pending'), late: count((r) => r.late), done: count((r) => r.status !== 'pending') };
}

export function boardSheets(board, ym) {
  return [{ name: `Due ${monthName(ym)}`, rows: [['Client', 'GSTIN', 'Return', 'Period', 'Due date', 'Status', 'Done on', 'Note'],
    ...board.rows.map((r) => [r.name, r.gstin, r.form, r.period, r.due.split('-').reverse().join('-'), r.late ? 'Overdue' : r.status === 'pending' ? 'Pending' : r.status === 'nil' ? 'Filed (nil)' : 'Filed', r.on ? r.on.split('-').reverse().join('-') : '', r.note])] }];
}
