// Quiz Royal (js/online/royal.js) : règles (vies, sauvés, fantômes qui misent, points, manches, retard, départs, reprise),
// téléphones (4 joueurs simulés) et écran télé (rien ne dépasse, jetons gardés, jusqu'à 16 joueurs).
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const regles = () => (async () => {
  const { royalOnline: G } = await import('/js/online/royal.js');
  const { pack, unpack } = await import('/js/online/save.js');
  const o = {};
  const salle = (n) => ({ host: 'a', players: 'abcdefghijklmnop'.slice(0, n).split('').map((pid) => ({ pid, name: pid.toUpperCase(), score: 0, on: true })) });
  const R = (s, pid, juste) => ({ type: 'answer', v: juste ? s.q.ans.i : (s.q.ans.i + 1) % 4 });
  const tour = (room, s, justes) => { for (const p of Object.keys(s.vies).filter((x) => s.vies[x] > 0)) G.action(room, s, p, R(s, p, justes.includes(p))); };
  const pts = (room) => room.players.map((p) => p.score).join(',');
  const next = (room, s) => G.action(room, s, 'a', { type: 'next' });

  let room = salle(5), s = G.init(room, { ...G.defaults, rounds: 2 });
  o.intro = [s.phase, Object.values(s.vies).join('')];
  o.pasChef = G.action(room, s, 'b', { type: 'next' });
  next(room, s);
  o.secret = JSON.stringify(G.view(room, s, 'b')).includes('"ans"');
  o.nextPendantQ = next(room, s); // le chef ne peut pas couper la question
  o.pariVivant = G.action(room, s, 'b', { type: 'pari', sur: 'a' });
  G.action(room, s, 'a', R(s, 'a', true));
  o.double = G.action(room, s, 'a', R(s, 'a', false));
  o.abime = [-1, 4, 1.5, '1', null].some((v) => G.action(room, s, 'b', { type: 'answer', v }));
  const vb = G.view(room, s, 'b'); o.vu = [vb.repondu.join(), vb.mine, vb.res];
  tour(room, s, ['a', 'b', 'c']); // d et e tombent
  o.q1 = [s.phase, s.res.tombes.join(), pts(room), room.players[3].oups];
  o.pari = G.action(room, s, 'd', { type: 'pari', sur: 'a' });
  o.pariMort = G.action(room, s, 'e', { type: 'pari', sur: 'd' });
  o.pariB = G.action(room, s, 'e', { type: 'pari', sur: 'b' });
  o.pariDeux = G.action(room, s, 'd', { type: 'pari', sur: 'b' });
  o.mises = JSON.stringify(s.paris);
  next(room, s); o.mortRepond = G.action(room, s, 'd', R(s, 'd', true));
  tour(room, s, []); o.sauves = [s.res.sauves, Object.values(s.vies).join('')];
  next(room, s); tour(room, s, ['a', 'c']); o.perdue = [JSON.stringify(s.paris), s.res.perdus.join()];
  o.repari = [G.action(room, s, 'e', { type: 'pari', sur: 'a' }), s.paris.e.pts];
  next(room, s); tour(room, s, ['a']); o.fini = [s.res.fini, G.action(room, s, 'c', { type: 'pari', sur: 'a' })];
  next(room, s); o.fin = [s.phase, s.bilan.gagnants.join(), pts(room)]; // a : 1+1+1+5 ; d : +2 ; e : +1
  next(room, s); o.m2 = [s.phase, s.manche, Object.values(s.vies).join(''), JSON.stringify(s.paris)];
  G.action(room, s, 'a', { type: 'stop' }); o.stop = s.phase;

  // Vies, retard accepté, puis chrono fini.
  room = salle(3); s = G.init(room, { ...G.defaults, vies: 2, rounds: 1 }); next(room, s);
  G.action(room, s, 'a', R(s, 'a', true)); s.deadline = Date.now() - 500;
  o.tickRetard = G.tick(room, s); G.action(room, s, 'b', R(s, 'b', true)); s.deadline = Date.now() - 2000; G.tick(room, s);
  o.vies = [s.phase, JSON.stringify(s.vies), s.res.touches.join(), s.res.tombes.join()];
  // Reprise : même vue, et la partie continue.
  const s2 = unpack(JSON.parse(JSON.stringify(pack(s)))); G.restore(room, s2);
  o.reprise = JSON.stringify(G.view(room, s, 'b')) === JSON.stringify(G.view(room, s2, 'b')) && next(room, s2) && s2.phase === 'q';
  // Départs : la question n'attend plus celui qui part ; arrivé en cours de route = fantôme.
  room = salle(3); s = G.init(room, { ...G.defaults, rounds: 1 });
  room.players.push({ pid: 'x', name: 'X', score: 0, on: true }); G.onJoin(room, s, 'x'); o.intro4 = s.vies.x;
  next(room, s); room.players.push({ pid: 'y', name: 'Y', score: 0, on: true }); G.onJoin(room, s, 'y');
  o.fantomeTardif = [s.vies.y === undefined, G.action(room, s, 'y', { type: 'pari', sur: 'a' })];
  for (const p of ['a', 'b', 'x']) G.action(room, s, p, R(s, p, true));
  room.players[2].on = false; G.onLeave(room, s, 'c'); o.depart = [s.phase, s.res && s.res.tombes.join()];
  for (const p of room.players) p.on = false;
  next(room, s); s.deadline = Date.now() - 5000; G.tick(room, s); s.until = 0; G.tick(room, s); o.vide = [s.phase, s.bilan && s.bilan.gagnants.length];
  // Deux joueurs imbattables : la manche s'arrête et se partage.
  room = salle(2); s = G.init(room, { ...G.defaults, rounds: 1, themes: ['sport'] }); const vus = new Set(), themes = new Set();
  for (let k = 0; k < 40 && s.phase !== 'fin'; k++) { if (s.phase === 'q') { vus.add(s.q.pub.q); themes.add(s.q.pub.theme); tour(room, s, ['a', 'b']); } else next(room, s); }
  o.partage = [vus.size, themes.size, pts(room)]; next(room, s); o.partageFin = s.phase;
  return o;
})();

run(async () => {
  console.log('Règles');
  const b = await open(''); await b.page.waitForTimeout(400);
  const o = await b.page.evaluate(regles);
  const eq = (k, v, msg) => check(JSON.stringify(o[k]) === JSON.stringify(v), msg, o[k]);
  eq('intro', ['intro', '11111'], 'annonce de la manche, tout le monde a sa vie');
  check(!o.pasChef && !o.nextPendantQ, 'seul le chef passe à la suite, et jamais pendant une question');
  check(!o.secret, 'la réponse n\'est pas envoyée pendant la question');
  check(!o.pariVivant && !o.double && !o.abime, 'refusés : mise d\'un vivant, deuxième réponse, réponse abîmée');
  eq('vu', ['a', null, null], 'on voit qui a répondu, pas quoi');
  eq('q1', ['reveal', 'd,e', '1,1,1,0,0', 1], 'ceux qui se trompent tombent, +1 aux autres');
  check(o.pari && !o.pariMort && o.pariB && !o.pariDeux, 'un fantôme mise une fois, sur un survivant');
  eq('mises', '{"d":{"sur":"a","pts":2},"e":{"sur":"b","pts":2}}', 'mise à 3 debout = 2 points');
  check(!o.mortRepond, 'un fantôme ne répond plus');
  eq('sauves', [true, '11100'], 'personne n\'a trouvé : tout le monde est sauvé');
  eq('perdue', ['{"d":{"sur":"a","pts":2}}', 'e'], 'le favori tombe : mise perdue');
  eq('repari', [true, 1], 'le fantôme mise à nouveau, pour moins');
  eq('fini', [true, false], 'plus de mise quand la manche est jouée');
  eq('fin', ['fin', 'a', '8,1,2,2,1'], 'dernier debout +5, mises gagnantes payées');
  eq('m2', ['intro', 2, '11111', '{}'], 'manche suivante : tout le monde revient');
  eq('stop', 'end', '« Terminer » arrête la partie');
  check(!o.tickRetard, 'une réponse un peu en retard (connexion lente) est encore acceptée');
  eq('vies', ['reveal', '{"a":2,"b":2,"c":1}', 'c', ''], '2 vies : pas de réponse = une vie en moins');
  check(o.reprise, 'partie reprise : même vue, elle continue');
  eq('intro4', 1, 'arrivé pendant l\'annonce : il joue');
  eq('fantomeTardif', [true, true], 'arrivé plus tard : fantôme, il peut miser');
  eq('depart', ['reveal', 'c'], 'un joueur parti ne bloque pas la question');
  eq('vide', ['fin', 0], 'plus personne de connecté : la manche s\'arrête');
  eq('partage', [15, 1, '18,18'], '15 questions différentes du thème choisi, puis manche partagée (+3)');
  eq('partageFin', 'end', 'dernière manche → fin de la partie');
  await b.browser.close();

  console.log('Téléphones');
  const t = await mp('/js/online/royal.js', 'royalOnline', { rounds: 1 }, 4);
  await W(400);
  check(/Manche 1/.test(await t.txt('B')) && /4 joueurs debout/.test(await t.txt('B')), 'annonce de la manche', await t.txt('B'));
  await t.at('A').getByRole('button', { name: /Première question/ }).click(); await W(300);
  const rep = async (p, juste) => t.at(p).locator('.quiz-opt').nth(await t.page.evaluate((j) => { const i = window.__h.s.q.ans.i; return j ? i : (i + 1) % 4; }, juste)).click();
  await t.page.evaluate(() => { window.__opt = document.querySelector('#v-D .quiz-opt'); });
  await rep('A', true); await rep('B', true); await rep('C', false); await W(150);
  check(await t.page.evaluate(() => window.__opt.isConnected), 'les boutons restent les mêmes quand un autre répond');
  check(await t.at('D').locator('.jn-rang .jn-tete.fait').count() === 3 && /3\/4 ont répondu/.test(await t.txt('A')), 'qui a répondu, réponse enregistrée');
  check(!(await t.at('A').getByRole('button', { name: /suivante|Révéler/ }).count()), 'le chef ne peut pas couper la question');
  await rep('D', false); await W(300);
  check(/Tu restes debout/.test(await t.txt('A')) && /Chloé et David tombent/.test(await t.txt('A')), 'A reste debout', await t.txt('A'));
  check(/Tu tombes/.test(await t.txt('C')) && await t.at('C').locator('.qr-choix button').count() === 2, 'C tombe et peut miser sur 2 survivants', await t.txt('C'));
  await t.at('C').getByRole('button', { name: 'Alice' }).click(); await W(200);
  check(/Tu mises sur Alice/.test(await t.txt('C')) && /\+1 point /.test(await t.txt('C')), 'mise enregistrée', await t.txt('C'));
  await t.at('A').getByRole('button', { name: /Question suivante/ }).click(); await W(300);
  check(await t.at('C').locator('.quiz-opt:disabled').count() === 4 && await t.at('D').locator('.qr-choix button').count() === 2, 'fantômes : la question sans pouvoir répondre, ou la mise');
  check(await t.at('D').locator('.quiz-opt').count() === 0, 'D doit d\'abord miser');
  await t.at('D').getByRole('button', { name: 'Bob' }).click(); await W(150);
  await rep('A', true); await rep('B', false); await W(300);
  await t.at('A').getByRole('button', { name: /Voir qui gagne/ }).click(); await W(300);
  check(/Tu es le dernier debout/.test(await t.txt('A')) && /Alice reste debout/.test(await t.txt('B')) && /Bien misé : \+1 point/.test(await t.txt('C')), 'fin de manche chez chacun', [await t.txt('B'), await t.txt('C')]);
  await t.at('A').getByRole('button', { name: /Voir le classement/ }).click(); await W(500);
  check((await t.state()).phase === 'end' && /Fin de la partie/.test(await t.txt('B')), 'classement final', await t.txt('B'));
  let s = await t.state(); check(!s.log.length && !t.errors.length, 'aucune erreur', [s.log, t.errors]);
  await t.browser.close();

  console.log('Téléphone 320 × 568 et petit PC');
  for (const [w, he] of [[320, 568], [1280, 600]]) {
    const p = await mp('/js/online/royal.js', 'royalOnline', { rounds: 1, vies: 1 }, 5, { viewport: { width: w, height: he } });
    await p.page.addStyleTag({ content: '#app > div { display: block !important; padding: 0 !important; } #v-A, #v-B, #v-D, #v-E { display: none !important; }' });
    const larg = async (nom) => { await W(400); const m = await p.page.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('#v-C').scrollHeight]); check(m[0] <= w + 1 && (w < 900 || m[1] <= he - 60), `${w} px (${nom}) : rien ne dépasse`, m); if (w < 900) { const d = await p.page.evaluate(defauts, ['#v-C .jn', [47, 212, 182]]); check(!d.length, `${w} px (${nom}) : tout se lit`, d); } if (process.env.SHOTS) await p.page.screenshot({ path: `out/royal-${w}-${nom}.png` }); };
    await larg('annonce');
    await p.page.evaluate(() => { const H = window.__h; H.G.action(H.room, H.s, 'A', { type: 'next' }); H.push(); });
    await larg('question');
    await p.page.evaluate(() => { const H = window.__h, i = H.s.q.ans.i; for (const x of ['A', 'B', 'D', 'E']) H.G.action(H.room, H.s, x, { type: 'answer', v: i }); H.G.action(H.room, H.s, 'C', { type: 'answer', v: (i + 1) % 4 }); H.push(); });
    await larg('tombe');
    await p.page.evaluate(() => { const H = window.__h; H.G.action(H.room, H.s, 'A', { type: 'next' }); H.push(); });
    await larg('mise');
    await p.browser.close();
  }

  console.log('Télé');
  const tv = await tvSim();
  await tv.load('/js/online/royal.js', 'royalOnline', { rounds: 2, vies: 2 }, 6);
  const vue = async (nom, re) => { await W(700); const x = await tv.txt(); check(re.test(x), `télé (${nom}) : ${re}`, x.slice(0, 250)); check(await tv.fits(), `télé (${nom}) : tout tient dans l'écran`); await tv.shot('royal-' + nom); };
  const tous = (bons, qui = null) => tv.page.evaluate(([bons, qui]) => { const H = window.__tv, i = H.s.q.ans.i; for (const p of Object.keys(H.s.vies)) if (H.s.vies[p] > 0 && (!qui || qui.includes(p))) H.act(p, { type: 'answer', v: bons.includes(p) ? i : (i + 1) % 4 }); }, [bons, qui]);
  await vue('annonce', /Manche 1.*2 vies chacun/);
  await tv.page.evaluate(() => { window.__j = document.querySelector('.qr-j'); });
  await tv.act('A', { type: 'next' }); await vue('question', /Question 1.*6 debout/);
  await tous(['A'], ['A', 'B']); await W(200);
  check(await tv.page.locator('.qr-j.fait').count() === 2 && !(await tv.page.locator('.tv-opt.good').count()), 'télé : 2 joueurs ont répondu, rien n\'est révélé');
  await tous(['A', 'C', 'D']); await vue('une vie', /perdent une vie/);
  await tv.act('A', { type: 'next' }); await tous(['A', 'C', 'D']); await vue('tombent', /Bob, Emma et Farid tombent/);
  check(await tv.page.locator('.qr-j.mort').count() === 3, 'télé : 3 fantômes dans l\'arène');
  await tv.act('B', { type: 'pari', sur: 'A' }); await tv.act('E', { type: 'pari', sur: 'A' }); await W(200);
  check(/2/.test(await tv.page.locator('.qr-j[data-pid="A"] .qr-mises').innerText()), 'télé : 2 mises sur Alice');
  await tv.act('A', { type: 'next' }); await tous(['A']); await tv.act('A', { type: 'next' }); await tous(['A']);
  await tv.act('A', { type: 'next' }); await vue('gagnant', /Alice.*remporte la manche 1.*Bob a bien misé/);
  check(await tv.page.evaluate(() => window.__j.isConnected), 'télé : les jetons des joueurs sont gardés');
  await tv.act('A', { type: 'next' }); check(await tv.page.locator('.qr-j.mort').count() === 0, 'télé : manche 2, tout le monde se relève');
  await tv.act('A', { type: 'stop' }); await vue('fin', /Fin de la partie/);
  // 8 joueurs (jetons les plus hauts), textes longs, 7 qui tombent : télé ordinaire et télé en 960 × 540.
  for (const [w, hh] of [[1280, 720], [960, 540]]) {
    const p = await tvSim({ width: w, height: hh });
    await p.load('/js/online/royal.js', 'royalOnline', { vies: 1 }, 6);
    await p.page.evaluate(() => {
      const H = window.__tv;
      for (const pid of ['y', 'z']) { H.room.players.push({ pid, name: 'Maximilien', score: 0, on: true, perso: { couleur: 'bleu' } }); H.G.onJoin(H.room, H.s, pid); }
      H.act('A', { type: 'next' });
      H.s.q = { pub: { q: 'Quel gouvernement a instauré les premiers congés payés en France, au mois de juin de l\'année 1936 ?', opts: ['Le gouvernement du Front populaire', 'Le Cartel des gauches de 1924', 'Le Conseil national de la Résistance', 'Le gouvernement de Vichy, en 1940'], theme: 'Histoire' }, ans: { i: 0, text: 'x' } }; H.push();
      for (const x of Object.keys(H.s.vies)) H.act(x, { type: 'answer', v: x === 'A' ? 0 : 1 });
    });
    const tient = []; for (const ms of [150, 200, 600]) { await W(ms); tient.push(await p.fits()); }
    check(tient.every(Boolean) && await p.page.locator('.qr-j.mort').count() === 7, `télé ${w} × ${hh} : 7 joueurs tombent sur des textes longs, rien ne dépasse`, tient);
    await p.browser.close();
  }
  // 16 joueurs, la question et les réponses les plus longues.
  await tv.load('/js/online/royal.js', 'royalOnline', { vies: 3 }, 6);
  await tv.page.evaluate(async () => {
    const H = window.__tv, Q = (await import('/js/data/quiz.js')).default.q;
    for (let k = 0; k < 10; k++) { const pid = 'z' + k; H.room.players.push({ pid, name: 'Maximilien' + k, score: 0, on: true, perso: { couleur: 'bleu', tete: 'bonnet' } }); H.G.onJoin(H.room, H.s, pid); }
    H.act('A', { type: 'next' });
    const q = Q.slice().sort((x, y) => y.slice(1, 6).join('').length - x.slice(1, 6).join('').length)[0];
    H.s.q = { pub: { q: q[1], opts: q.slice(2, 6), theme: '🧠 Culture G' }, ans: { i: 0, text: q[2] } }; H.s.i = 9; H.push();
  });
  await vue('16 joueurs', /16 debout/);
  await tous(['A', 'z1']); await vue('16 joueurs révélation', /14 joueurs perdent une vie/);
  s = await tv.state(); check(!s.log.length && !tv.errors.length, 'télé : aucune erreur', [s.log, tv.errors]);
  await tv.browser.close();
});
