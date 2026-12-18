// E-way bill validity calculator page. Runs locally.
import { ewbValidity, isValidAt } from '/ewaybill.js';
import { $ } from '/ui.js';
import { track } from '/track.js';

const pad = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const show = (s) => { const [d, t] = s.split('T'); return `${d.split('-').reverse().join('-')} ${t}`; };
let tracked = false;

function calc() {
  const v = ewbValidity({ km: $('#ewbKm').value, from: $('#ewbFrom').value, cargo: $('#ewbCargo').value });
  if (!v) { $('#ewbOut').innerHTML = '<span class="muted">Enter the distance in km and the date and time of generation.</span>'; return; }
  const now = local(new Date());
  const live = isValidAt(v, now);
  $('#ewbOut').innerHTML = `Valid for <b>${v.days} day${v.days === 1 ? '' : 's'}</b>, until <b>${show(v.until)}</b> (midnight).<br>
    ${v.until < now ? '<span class="pill fail">Expired</span>' : live ? '<span class="pill pass">Valid now</span>' : '<span class="pill info">Starts later</span>'}
    <span class="small">The portal lets the generator extend it between ${show(v.extendFrom)} and ${show(v.extendTo)}, if the goods are still in transit.</span>`;
  if (!tracked) { track('calc_use', { what: 'ewb' }); tracked = true; }
}

$('#ewbFrom').value = local(new Date());
['#ewbKm', '#ewbFrom', '#ewbCargo'].forEach((id) => $(id).addEventListener('input', calc));
tracked = true; calc(); tracked = false;
