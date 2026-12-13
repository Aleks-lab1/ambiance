// La balade des personnages dans le salon (js/balade.js) : positions calculées à partir de l'heure et du pid, les mêmes
// sur tous les écrans ; jamais de saut ; « va là » (ordre du joueur) part de là où il est ; ordres abîmés refusés.
import { positionBalade, nouvelOrdre, ordreValide, placeFixe, distance, BALADE } from '../../js/balade.js';
import { check, run } from '../lib/check.cjs';

run(async () => {
  const pids = ['k3h2j1ab4f2', 'p9x8zz01m4n5', 'q0q0q0q0aaaa', 'abc', 'Bob'];
  const T0 = 1765600000; // une date réelle (secondes)
  const dedans = (p) => p.x >= BALADE.marge - 1e-9 && p.x <= 1 - BALADE.marge + 1e-9 && p.y >= BALADE.marge - 1e-9 && p.y <= 1 - BALADE.marge + 1e-9;

  // Toujours dans la pièce, toujours le même endroit pour le même joueur au même moment.
  let ok = true, memes = true;
  for (const pid of pids) for (let t = T0; t < T0 + 600; t += 0.7) {
    const a = positionBalade(pid, null, t), b = positionBalade(pid, null, t);
    if (!dedans(a)) ok = false;
    if (a.x !== b.x || a.y !== b.y) memes = false;
  }
  check(ok, 'balade : toujours dans la pièce (marges comprises)');
  check(memes, 'balade : même joueur, même moment = même endroit (tous les écrans voient la même chose)');

  // Les joueurs ne sont pas tous au même endroit, et ils bougent (pas tous en même temps).
  const ici = pids.map((pid) => positionBalade(pid, null, T0 + 100));
  let ecarts = 0;
  for (let i = 0; i < ici.length; i++) for (let j = i + 1; j < ici.length; j++) if (distance(ici[i], ici[j]) > 0.05) ecarts++;
  check(ecarts >= 8, 'balade : les joueurs sont à des endroits différents', ecarts);
  const xs = [];
  for (let t = T0; t < T0 + 300; t += 3) xs.push(positionBalade('Bob', null, t).x);
  check(Math.max(...xs) - Math.min(...xs) > 0.4, 'balade : il se promène dans toute la pièce', [Math.min(...xs), Math.max(...xs)]);

  // Jamais de saut : la vitesse reste celle d'une promenade, et il s'arrête souvent (il regarde autour de lui).
  let vmax = 0, arret = 0, n = 0;
  const dt = 1 / 30;
  for (const pid of pids) {
    let p = positionBalade(pid, null, T0);
    for (let t = T0 + dt; t < T0 + 400; t += dt) {
      const q = positionBalade(pid, null, t);
      const v = distance(p, q) / dt;
      vmax = Math.max(vmax, v);
      if (v < 1e-6) arret++;
      n++;
      p = q;
    }
  }
  check(vmax < 0.36, 'balade : pas de saut, vitesse de promenade', vmax.toFixed(3));
  check(arret / n > 0.25 && arret / n < 0.8, 'balade : il marche, puis il s\'arrête un moment', (arret / n).toFixed(2));

  // « Va là » : il part de là où il est (pas de saut), arrive, reste un moment, puis repart en douceur.
  const tMs = (T0 + 50) * 1000;
  const avant = positionBalade('Bob', null, T0 + 50);
  const o = nouvelOrdre('Bob', null, 0.9, 0.85, tMs);
  check(Math.abs(o.fx - avant.x) < 1e-9 && Math.abs(o.fy - avant.y) < 1e-9, '« va là » : il part de là où il était');
  const p0 = positionBalade('Bob', o, T0 + 50);
  check(distance(p0, avant) < 1e-9, '« va là » : pas de saut au moment de l\'ordre');
  const duree = distance({ x: o.fx, y: o.fy }, o) / BALADE.vitesseGo;
  const arrive = positionBalade('Bob', o, T0 + 50 + Math.max(0.3, duree) + 0.01);
  check(distance(arrive, o) < 1e-6, '« va là » : il arrive où son joueur a touché', arrive);
  const reste = positionBalade('Bob', o, T0 + 50 + duree + BALADE.reste - 0.5);
  check(distance(reste, o) < 1e-6, `« va là » : il y reste ${BALADE.reste} s`);
  let sautMax = 0;
  let p = positionBalade('Bob', o, T0 + 49);
  for (let t = T0 + 49 + dt; t < T0 + 50 + duree + BALADE.reste + 60; t += dt) {
    const q = positionBalade('Bob', o, t);
    sautMax = Math.max(sautMax, distance(p, q) / dt);
    p = q;
  }
  check(sautMax < 0.45, '« va là » : aucun saut, ni à l\'ordre, ni à l\'arrivée, ni quand il repart', sautMax.toFixed(3));
  const plusTard = [];
  for (let t = T0 + 50 + duree + BALADE.reste; t < T0 + 50 + duree + BALADE.reste + 120; t += 4) plusTard.push(positionBalade('Bob', o, t));
  check(plusTard.some((q) => distance(q, o) > 0.1), '« va là » : ensuite, il repart se promener');
  // Deuxième ordre pendant qu'il marche : il part de là où il en est.
  const o2 = nouvelOrdre('Bob', o, 0.1, 0.1, tMs + 1000);
  const ici2 = positionBalade('Bob', o, T0 + 51);
  check(distance({ x: o2.fx, y: o2.fy }, ici2) < 1e-9 && distance(positionBalade('Bob', o2, T0 + 51), ici2) < 1e-9, '« va là » deux fois de suite : il change de direction là où il est');
  // Horloge du téléphone un peu en retard sur celle de l'hôte : il attend au point de départ.
  check(distance(positionBalade('Bob', o, T0 + 49.5), { x: o.fx, y: o.fy }) < 1e-9, '« va là » : horloge en retard = il est encore au départ');

  // Ordres abîmés (réseau, sauvegarde) : refusés ou ramenés dans la pièce.
  check(ordreValide(null) === null && ordreValide({ x: '1', y: 0, fx: 0, fy: 0, t: 1 }) === null && ordreValide({ x: NaN, y: 0, fx: 0, fy: 0, t: 1 }) === null, 'ordre abîmé : refusé');
  const borne = ordreValide({ x: 5, y: -3, fx: 0.5, fy: 0.5, t: 1 });
  check(dedans(borne), 'ordre hors de la pièce : ramené dedans', borne);
  check(dedans(positionBalade('Bob', { x: 'a' }, T0)), 'position avec un ordre abîmé : la promenade normale');
  check(dedans(placeFixe('Bob')) && placeFixe('Bob').x === placeFixe('Bob').x, 'animations réduites : une place fixe dans la pièce');
});
