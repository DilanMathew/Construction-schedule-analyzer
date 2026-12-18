// GST calculator page: tax on an amount, inclusive or exclusive, with the amount in words. Runs locally.
import { gstSplit, amountInWords } from '/invoice.js';
import { $, inr } from '/ui.js';
import { track } from '/track.js';

let tracked = false;
function calc() {
  const amount = +$('#gcAmount').value || 0, rate = +$('#gcRate').value || 0;
  const inclusive = $('#gcMode').value === 'inc', inter = $('#gcSupply').value === 'inter';
  if (!amount) { $('#gcOut').innerHTML = '<span class="muted">Enter an amount.</span>'; return; }
  const r = gstSplit(amount, rate, { inclusive, inter });
  $('#gcOut').innerHTML = `<table class="kv" style="width:100%"><tbody>
    <tr><td>Value before GST</td><td class="num"><b>${inr(r.base, 2)}</b></td></tr>
    ${inter ? `<tr><td>IGST @ ${rate}%</td><td class="num">${inr(r.igst, 2)}</td></tr>` : `<tr><td>CGST @ ${rate / 2}%</td><td class="num">${inr(r.cgst, 2)}</td></tr><tr><td>SGST/UTGST @ ${rate / 2}%</td><td class="num">${inr(r.sgst, 2)}</td></tr>`}
    <tr><td>Total GST</td><td class="num">${inr(r.tax, 2)}</td></tr><tr><td><b>Total with GST</b></td><td class="num"><b>${inr(r.total, 2)}</b></td></tr></tbody></table>
    <p class="small" style="margin:10px 0 0"><span class="muted">In words:</span> ${amountInWords(r.total)}</p>`;
  if (!tracked) { track('calc_use', { what: 'gst' }); tracked = true; }
}
['#gcAmount', '#gcRate', '#gcMode', '#gcSupply'].forEach((id) => $(id).addEventListener('input', calc));
tracked = true; calc(); tracked = false;
