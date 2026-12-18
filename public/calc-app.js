// Late fee and interest calculator page. Runs locally.
import { lateFee, gstInterest, due3b, due1, AATO_LABELS } from '/gstcalc.js';
import { fmtINR, fmtDate } from '/recon.js';
import { track } from '/track.js';

const $ = (s) => document.getElementById(s);
const today = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`; };
let tracked = false;
const once = (what) => { if (!tracked) { track('calc_use', { what }); tracked = true; } };

function setDue() {
  const p = $('feePeriod').value;
  const d = p ? ($('feeRet').value === '1' ? due1(p) : due3b(p)) : null;
  if (d) $('feeDue').value = fmtDate(d);
}
function fee() {
  const r = lateFee({ dueDate: $('feeDue').value, filedDate: $('feeFiled').value, nil: $('feeNil').checked, aato: $('feeAato').value });
  if (!r) { $('feeOut').innerHTML = '<span class="muted">Enter the due date and the filing date.</span>'; return; }
  $('feeOut').innerHTML = r.days === 0 ? '<span class="pill pass">On time</span> No late fee.'
    : `<b>${r.days}</b> day${r.days === 1 ? '' : 's'} late × ₹${r.perDay} = ${fmtINR(r.days * r.perDay)}${r.capped ? `, capped at <b>${fmtINR(r.cap)}</b> (${$('feeNil').checked ? 'nil return' : AATO_LABELS[$('feeAato').value]})` : ''}.<br>
      Late fee: <b>${fmtINR(r.fee)}</b> (CGST ${fmtINR(r.cgst)} + SGST ${fmtINR(r.sgst)}).`;
  once('fee');
}
function interest() {
  const r = gstInterest({ amount: $('intAmt').value, dueDate: $('intDue').value, paidDate: $('intPaid').value, rate: +$('intRate').value || 0 });
  if (!r) { $('intOut').innerHTML = '<span class="muted">Enter the due date and the payment date.</span>'; return; }
  $('intOut').innerHTML = r.days === 0 ? '<span class="pill pass">Paid on time</span> No interest.'
    : `${fmtINR(r.amount)} × ${r.rate}% × ${r.days}/365 days = <b>${fmtINR(r.interest, 2)}</b> interest.`;
  once('interest');
}

const now = new Date();
const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
$('feePeriod').value = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
setDue();
$('feeFiled').value = today();
$('intDue').value = fmtDate(due3b($('feePeriod').value));
$('intPaid').value = today();
['feeRet', 'feePeriod'].forEach((id) => $(id).addEventListener('input', () => { setDue(); fee(); }));
['feeAato', 'feeNil', 'feeDue', 'feeFiled'].forEach((id) => $(id).addEventListener('input', fee));
['intAmt', 'intDue', 'intPaid', 'intRate'].forEach((id) => $(id).addEventListener('input', interest));
tracked = true; fee(); interest(); tracked = false;
