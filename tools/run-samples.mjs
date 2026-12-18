// Usage: node tests/run-samples.mjs <dir-with-xer-files>
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { decodeXER, parseXER, buildModel, summarize, dcma14, extraChecks, listProjects } from '../public/engine.js';
const dir = process.argv[2];
for (const f of readdirSync(dir).filter((x) => x.toLowerCase().endsWith('.xer'))) {
  const t0 = performance.now();
  try {
    const text = decodeXER(readFileSync(join(dir, f)));
    const parsed = parseXER(text);
    for (const p of listProjects(parsed).slice(0, 2)) {
      const model = buildModel(parsed, p.id);
      const s = summarize(model); const d = dcma14(model, { listLimit: 3 }); const x = extraChecks(model, { listLimit: 2 });
      console.log(`\n== ${f} [${p.code}] ${s.project} | DD ${s.dataDate} | finish ${s.finish} | acts ${s.activities} (NS ${s.notStarted}/IP ${s.inProgress}/C ${s.completed}) rels ${s.relationships} crit ${s.critical} | score ${d.score}% (${d.passed}/${d.scored}) | ${(performance.now() - t0).toFixed(0)}ms`);
      for (const m of d.metrics) console.log(`  ${String(m.id).padStart(2)} ${m.name.padEnd(34)} ${m.value == null ? 'n/a' : m.unit === '%' ? m.value.toFixed(1) + '%' : m.unit === 'ratio' ? m.value.toFixed(2) : m.pass} ${m.info ? '(info)' : m.pass ? 'PASS' : 'FAIL'}  [${m.count}/${m.of}]`);
      console.log('  extra:', x.checks.map((c) => `${c.key}=${c.total}`).join(' '), '| float:', x.floatDistribution.map((b) => `${b.label}:${b.count}`).join(' '));
    }
  } catch (e) { console.log(`\n== ${f} ERROR`, e.stack); }
}
