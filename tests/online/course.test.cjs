// La Grande Course (TV Mode seulement, js/online/course.js) :
// 1. sur l'écran télé simulé (tests/lib/tv-sim.cjs) : compte à rebours, faux départ, chacun tape à son rythme, le plus
//    rapide gagne, 10 s pour les autres, points 3-2-1 (rien pour qui n'a pas couru), manche suivante, podium ;
// 2. sur les téléphones (tests/lib/mp.cjs) : gros bouton, faux départ, tapes comptées, arrivée, fin.
// Avec SHOTS=1 : captures dans tests/out/.
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  // ---------- 1. La télé ----------
  const t = await tvSim();
  const S = (fn) => t.get(fn);
  await t.load('/js/online/course.js', 'courseOnline', { rounds: 2 }, 6);
  await W(500);
  check(/Manche 1 \/ 2/.test(await t.txt()) && /dès « Partez ! »/.test(await t.txt()), 'télé : manche 1 / 2, « Tapez dès Partez ! »', await t.txt());
  check(await S(() => window.__tv.s.world.runners.length) === 6, 'un couloir par joueur (6)');
  await t.shot('course-pret');
  // Bob tape trop tôt : faux départ.
  await t.act('B', { type: 'tap', r: 1, n: 1 });
  const faux = await S(() => ({ faux: window.__tv.s.world.runners[1].faux, msg: window.__tv.s.msg.B && window.__tv.s.msg.B.text }));
  check(faux.faux && /Faux départ/.test(faux.msg), 'tape avant « Partez ! » = faux départ (message à Bob)', faux);
  for (let k = 0; k < 40 && (await t.state()).phase !== 'go'; k++) await W(100);
  check((await t.state()).phase === 'go' && /Tapez, tapez, tapez/.test(await t.txt()), '« Partez ! » : la course', await t.txt());
  // Chacun son rythme (tapes par seconde) ; Farid ne tape pas.
  const rates = { A: 9, B: 9, C: 6, D: 12, E: 3 };
  const n = { A: 0, B: 1, C: 0, D: 0, E: 0 };
  const t0 = Date.now();
  let shot = false;
  while ((await t.state()).phase === 'go' && Date.now() - t0 < 30000) {
    for (const [p, r] of Object.entries(rates)) { n[p] += r / 10; if (Math.floor(n[p]) > 0) await t.act(p, { type: 'tap', r: 1, n: Math.floor(n[p]) }); }
    await W(100);
    if (!shot && Date.now() - t0 > 4000) { shot = true; await t.shot('course-go'); check(await t.fits(), 'télé : tout tient dans l\'écran'); }
  }
  const r1 = await S(() => ({ phase: window.__tv.s.phase, res: window.__tv.s.results, scores: Object.fromEntries(window.__tv.room.players.map((p) => [p.pid, p.score])) }));
  check(r1.phase === 'result' && r1.res[0].pid === 'D' && r1.res[0].fin > 4 && r1.res[0].fin < 15, `David (le plus rapide) gagne la manche en ${r1.res[0] && r1.res[0].fin.toFixed(1)} s`, r1);
  const place = Object.fromEntries(r1.res.map((r) => [r.pid, r.place]));
  check(place.A < place.C && place.C < place.E && place.E < place.F, 'classement selon le rythme des tapes', place);
  check(place.B > place.A, 'le faux départ de Bob lui fait perdre du temps (même rythme qu\'Alice, derrière elle)', place);
  const pts = Object.fromEntries(r1.res.map((r) => [r.pid, r.pts]));
  check(r1.scores.D === 3 && pts.F === 0 && r1.scores.F === 0 && Object.values(r1.scores).reduce((a, b) => a + b, 0) === 6, 'points 3-2-1 ; rien pour qui n\'a pas couru', r1);
  await W(300);
  check(/gagne la manche/.test(await t.txt()), 'télé : résultats de la manche', await t.txt());
  await t.shot('course-resultat');
  for (let k = 0; k < 80 && await S(() => window.__tv.s.round) !== 2; k++) await W(100);
  const r2 = await S(() => ({ round: window.__tv.s.round, phase: window.__tv.s.phase, col: window.__tv.s.world.runners.map((r) => r.c) }));
  check(r2.round === 2 && r2.phase === 'ready' && r2.col.join() === '0,1,2,3,4,5', 'manche 2 : chacun garde sa couleur', r2);
  // Manche 2 : personne ne tape → elle s'arrête au bout du temps ; on l'abrège.
  for (let k = 0; k < 40 && (await t.state()).phase !== 'go'; k++) await W(100);
  await t.act('C', { type: 'tap', r: 2, n: 5 });
  await S(() => { window.__tv.s.until = window.__tv.s.world.t; });
  for (let k = 0; k < 20 && (await t.state()).phase !== 'result'; k++) await W(100);
  await S(() => { window.__tv.s.until = window.__tv.s.world.t; });
  for (let k = 0; k < 20 && (await t.state()).phase !== 'end'; k++) await W(100);
  await W(5500);
  check((await t.state()).phase === 'end' && await t.page.locator('.podium').count() >= 1, 'fin des 2 manches : podium à la télé', await t.txt());
  await t.shot('course-fin');
  check(!(await t.state()).log.length, 'aucune erreur du jeu (télé)', (await t.state()).log);
  check(!t.errors.length, 'aucune erreur JS (télé)', t.errors);
  await t.browser.close();

  // ---------- 2. Les téléphones ----------
  const m = await mp('/js/online/course.js', 'courseOnline', { rounds: 1 }, 3);
  const M = (fn) => m.get(fn);
  await W(400);
  check(/Manche 1 \/ 1/.test(await m.txt('A')) && /Couloir 1 : tu es le bonhomme rose/.test(await m.txt('A')) && /Attends « Partez ! »/.test(await m.txt('A')), 'téléphone : couloir, couleur, « Attends Partez ! »', await m.txt('A'));
  check(!/\p{Extended_Pictographic}/u.test(await m.txt('A') + await m.txt('B')), 'aucun emoji affiché (icônes)');
  // Chloé tape trop tôt.
  await m.at('C').locator('.gc-tap').dispatchEvent('pointerdown');
  await W(300);
  check(/Faux départ/.test(await m.txt('C')), 'Chloé : « Faux départ ! »', await m.txt('C'));
  for (let k = 0; k < 40 && (await m.state()).phase !== 'go'; k++) await W(100);
  check(/TAPE !/.test(await m.txt('A')), 'téléphone : « TAPE ! »', await m.txt('A'));
  const box = await m.at('A').locator('.gc-tap').boundingBox();
  for (let i = 0; i < 20; i++) { await m.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await W(35); }
  await W(300);
  const a = await M(() => window.__h.s.world.runners[0]);
  check(a.last === 20 && a.x > 2, `20 tapes reçues, Alice court (${a.x.toFixed(1)} m)`, a);
  check((await m.at('A').locator('.gc-count').innerText()) === '20', 'téléphone : compteur de tapes');
  // Alice arrive.
  await M(() => { const r = window.__h.s.world.runners[0]; r.x = 49.5; r.v = 6; });
  await W(500);
  check(/Arrivé 1er/.test(await m.txt('A')), 'Alice : « Arrivé 1er en … »', await m.txt('A'));
  await M(() => { window.__h.s.until = window.__h.s.world.t; });
  for (let k = 0; k < 20 && (await m.state()).phase !== 'result'; k++) await W(100);
  await M(() => { window.__h.s.until = window.__h.s.world.t; });
  for (let k = 0; k < 20 && (await m.state()).phase !== 'end'; k++) await W(100);
  await W(400);
  check(/HOSTBAR/.test(await m.txt('A')), 'fin : podium et boutons du chef', await m.txt('A'));
  check(!(await m.state()).log.length, 'aucune erreur du jeu (téléphones)', (await m.state()).log);
  check(!m.errors.length, 'aucune erreur JS (téléphones)', m.errors);
  await m.browser.close();
});
