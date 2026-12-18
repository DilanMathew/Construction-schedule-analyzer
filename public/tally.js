// Tally XML reader: turns a TallyPrime / Tally.ERP 9 voucher export (Day Book or a register exported as XML)
// into the same documents the spreadsheet reader produces. Pure functions, no DOM; runs in the browser.
// Built from Tally's documented XML data-interchange format (ENVELOPE > TALLYMESSAGE > VOUCHER).
import { makeRecord, cleanGstin, validateGstin } from './recon.js';

const unxml = (s) => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1));
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k];
}).replace(/&#4;\s*/g, '').trim();

// Text of the first <TAG>…</TAG> directly in this block (nested *.LIST blocks removed first).
const tag = (block, name) => { const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return m ? unxml(m[1]) : ''; };
const stripLists = (block) => {
  let prev;
  do { prev = block; block = block.replace(/<([A-Z0-9_.]+\.LIST)(?:\s[^>]*)?>(?:(?!<\1[\s>])[\s\S])*?<\/\1>/g, ''); } while (block !== prev);
  return block;
};
const tallyDate = (d) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d);
const num = (v) => { const n = parseFloat(String(v).replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? n : 0; };

export const isTallyXml = (text) => /<ENVELOPE[\s>]/i.test(text.slice(0, 4000)) && /<(VOUCHER|TALLYMESSAGE)[\s>]/i.test(text);

/**
 * Returns { records, skipped, types, cancelled } for 'purchase' (purchases, debit notes, GST journals) or
 * 'sales' (sales, credit notes). Amounts come from the voucher's own ledger entries.
 */
export function parseTallyXml(text, { mode = 'purchase', file = 'tally.xml' } = {}) {
  const records = []; const types = {}; const cancelled = []; let skipped = 0;
  const want = mode === 'sales' ? /sales|credit ?note/i : /purchase|debit ?note|journal/i;
  const re = /<VOUCHER\b([^>]*)>([\s\S]*?)<\/VOUCHER>/g;
  let m, n = 0;
  while ((m = re.exec(text))) {
    n++;
    const attrs = m[1], body = m[2];
    const own = stripLists(body);
    const vtype = tag(own, 'VOUCHERTYPENAME') || (attrs.match(/VCHTYPE="([^"]*)"/) || [])[1] || '';
    types[vtype] = (types[vtype] || 0) + 1;
    if (!want.test(vtype) || /^yes$/i.test(tag(own, 'ISCANCELLED')) || /^yes$/i.test(tag(own, 'ISOPTIONAL'))) {
      // Cancelled sales vouchers still use up a number: the invoice series check reports them as cancelled.
      if (want.test(vtype) && /^yes$/i.test(tag(own, 'ISCANCELLED'))) {
        cancelled.push({ inv: tag(own, 'VOUCHERNUMBER'), date: tag(own, 'DATE'), kind: /credit/i.test(vtype) ? 'CN' : /debit/i.test(vtype) ? 'DN' : 'INV' });
      }
      skipped++; continue;
    }
    const party = tag(own, 'PARTYLEDGERNAME') || tag(own, 'PARTYNAME');
    let gstin = cleanGstin(tag(own, 'PARTYGSTIN') || tag(own, 'GSTREGISTRATIONNUMBER'));
    if (!validateGstin(gstin).ok) { const g = own.match(/<[A-Z]*GSTIN[A-Z]*>\s*([0-9A-Z]{15})\s*</); if (g) gstin = g[1]; }
    // Voucher-level ledger entries: name and signed amount (Tally: debits negative, credits positive).
    const entries = [];
    const le = /<(ALLLEDGERENTRIES|LEDGERENTRIES)\.LIST(?:\s[^>]*)?>([\s\S]*?)<\/\1\.LIST>/g;
    let e;
    while ((e = le.exec(body))) {
      const inner = stripLists(e[2]);
      const name = tag(inner, 'LEDGERNAME');
      if (name) entries.push({ name, amount: num(tag(inner, 'AMOUNT')) });
    }
    const heads = { igst: 0, cgst: 0, sgst: 0, cess: 0 };
    let partyAmt = null, taxSigned = 0, roundSigned = 0, other = 0, hasTax = false;
    for (const x of entries) {
      const nm = x.name.toLowerCase();
      if (party && x.name === party && partyAmt === null) { partyAmt = x.amount; continue; }
      const h = /\bcess\b/.test(nm) ? 'cess' : /\bigst\b|integrated/.test(nm) ? 'igst' : /\bcgst\b|central tax/.test(nm) ? 'cgst' : /\b(sgst|utgst)\b|state tax/.test(nm) ? 'sgst' : null;
      if (h) { heads[h] += Math.abs(x.amount); taxSigned += x.amount; hasTax = true; continue; }
      if (/round/.test(nm)) { roundSigned += x.amount; continue; }
      other += Math.abs(x.amount);
    }
    // Journals without GST ledgers are not purchases.
    if (/journal/i.test(vtype) && (!hasTax || !gstin)) { skipped++; continue; }
    const total = partyAmt !== null ? Math.abs(partyAmt) : null;
    // Every voucher balances to zero, so taxable value = |party + tax + round-off| (signed).
    const taxable = partyAmt !== null ? Math.abs(partyAmt + taxSigned + roundSigned) : other;
    const kind = /debit ?note/i.test(vtype) ? 'DN' : /credit ?note/i.test(vtype) ? 'CN' : 'INV';
    const sale = mode === 'sales';
    const inv = sale ? tag(own, 'VOUCHERNUMBER') : (tag(own, 'REFERENCE') || tag(own, 'SUPPLIERINVOICENO') || tag(own, 'VOUCHERNUMBER'));
    const date = tallyDate(sale ? tag(own, 'DATE') : (tag(own, 'REFERENCEDATE') || tag(own, 'DATE')));
    if (!inv) { skipped++; continue; }
    records.push(makeRecord('books', {
      gstin, name: party, inv, date, kind, igst: heads.igst, cgst: heads.cgst, sgst: heads.sgst, cess: heads.cess, taxable, total,
      pos: tag(own, 'PLACEOFSUPPLY') || tag(own, 'STATENAME'), section: vtype, file, row: n, mode,
    }));
  }
  return { records, skipped, types, cancelled };
}
