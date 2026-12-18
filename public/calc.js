const box = document.getElementById('calc'); const kind = box.dataset.kind;
const a = document.getElementById('a'), b = document.getElementById('b'), out = document.getElementById('out');
function run() {
  const A = parseFloat(a.value), B = parseFloat(b.value);
  if (kind === 'cpli') {
    if (!(A > 0)) { out.textContent = 'Enter a critical path length above zero.'; return; }
    const v = (A + (B || 0)) / A;
    out.innerHTML = `CPLI = <b>${v.toFixed(2)}</b> — ${v >= 0.95 ? '<span class="pill pass">meets 0.95</span> the remaining path looks achievable.' : `<span class="pill fail">below 0.95</span> the project must recover ${Math.round(-(B || 0))} working days (${(100 * (1 - v)).toFixed(0)}% of the remaining critical path) to finish on time.`}`;
  } else {
    if (!(B > 0)) { out.textContent = 'Enter the number of activities due (above zero).'; return; }
    const v = A / B;
    out.innerHTML = `BEI = <b>${v.toFixed(2)}</b> — ${v >= 0.95 ? '<span class="pill pass">meets 0.95</span> work is being completed at or near the planned rate.' : `<span class="pill fail">below 0.95</span> ${Math.round(B - A)} activities are behind; at this rate ${(100 * (1 - v)).toFixed(0)}% of planned completions are slipping.`}`;
  }
}
a.addEventListener('input', run); b.addEventListener('input', run); run();
