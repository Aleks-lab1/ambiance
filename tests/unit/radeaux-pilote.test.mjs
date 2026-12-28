// La course des radeaux : chaque parcours est fini par un pilote automatique, avec le vrai moteur (≈ 1 min 30, une course par cœur).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { course } from '../../js/radeaux-core.js';
import { PARCOURS } from '../../js/radeaux-parcours.js';
const { check, run } = createRequire(import.meta.url)('../lib/check.cjs');

run(async () => {
  // Faisables : un pilote automatique seul arrive au bout de chacun (jusqu'à 3 essais, départs différents).
  const outil = fileURLToPath(new URL('../outils/parcours-radeaux.mjs', import.meta.url));
  const course1 = (id, g) => new Promise((ok) => { let o = ''; const x = spawn(process.execPath, [outil, '--une', id, String(g), '1'], { stdio: ['ignore', 'pipe', 'inherit'] }); x.stdout.on('data', (d) => { o += d; }); x.on('close', () => ok(JSON.parse(o))); });
  const essais = [], file = PARCOURS.map((p, i) => [p, i]).sort((a, b) => course(b[0].id).longueur - course(a[0].id).longueur);
  await Promise.all(Array.from({ length: Math.max(2, cpus().length) }, async () => { for (let x = file.shift(); x; x = file.shift()) { let r = null; for (let g = 1; g <= 3 && !(r && r.temps); g++) r = await course1(x[0].id, g); essais[x[1]] = r; } }));
  for (const [i, p] of PARCOURS.entries()) {
    const r = essais[i];
    check(r.temps > 30 && r.temps < 420, `${p.nom} : le pilote arrive au bout (${r.temps ? r.temps.toFixed(0) : '?'} s, ${r.morts} éclatements)`, r);
  }
});
