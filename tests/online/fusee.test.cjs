// La Fusée (js/online/fusee.js) : règles (sauter, rester, explosion, Lune, dernier à bord, paris, retard, départs, reprise,
// secret de l'explosion), téléphones, 320 px, petit PC et écran télé (jusqu'à 16 joueurs, 960 × 540).
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const regles = () => (async () => {
  const { fuseeOnline: G, POINTS, DANGER } = await import('/js/online/fusee.js');
  const { pack, unpack } = await import('/js/online/save.js');
  const o = {};
  const salle = (n) => ({ host: 'a', players: 'abcdefgh'.slice(0, n).split('').map((pid) => ({ pid, name: pid.toUpperCase(), score: 0, on: true })) });
  const act = (room, s, p, a) => G.action(room, s, p, a);
  const tous = (room, s, sauteurs = []) => { for (const p of [...s.bord]) act(room, s, p, { type: 'choix', v: sauteurs.includes(p) ? 'saute' : 'reste', e: s.etage }); };
  const monte = (room, s) => { s.until = 0; return G.tick(room, s); };
  const pts = (room) => room.players.map((p) => p.score).join(',');

  // Vol 1 : elle explose en quittant l'étage 3.
  let room = salle(4), s = G.init(room, { ...G.defaults, rounds: 2 }); s.rupture = 3;
  o.intro = [s.phase, s.etage, s.bord.join('')];
  o.pasChef = act(room, s, 'b', { type: 'next' });
  act(room, s, 'a', { type: 'next' }); o.e1 = [s.phase, s.etage];
  o.nextPendant = act(room, s, 'a', { type: 'next' });
  o.abime = [{ v: 'x', e: 1 }, { v: 'saute', e: 2 }, { v: null, e: 1 }].some((x) => act(room, s, 'b', { type: 'choix', ...x }));
  o.pariABord = act(room, s, 'b', { type: 'pari', etage: 3 });
  o.avis = [act(room, s, 'b', { type: 'choix', v: 'saute', e: 1 }), act(room, s, 'b', { type: 'choix', v: 'saute', e: 1 }), act(room, s, 'b', { type: 'choix', v: 'reste', e: 1 })];
  const vc = JSON.stringify(G.view(room, s, 'c')), vtv = JSON.stringify(G.tv(room, s));
  o.secret = [/rupture|choix"\s*:/.test(vc) || /rupture/.test(vtv), G.view(room, s, 'c').mine, G.view(room, s, 'c').prets.join('')];
  tous(room, s, ['d']); o.saut = [s.phase, s.sauteurs.join(''), s.bord.join(''), pts(room)];
  o.secretSaut = /rupture/.test(JSON.stringify(G.view(room, s, 'c'))) || act(room, s, 'a', { type: 'next' });
  monte(room, s); o.e2 = [s.phase, s.etage];
  o.pari = [act(room, s, 'd', { type: 'pari', etage: 1 }), act(room, s, 'd', { type: 'pari', etage: 9 }), act(room, s, 'd', { type: 'pari', etage: 3 }), act(room, s, 'd', { type: 'pari', etage: 4 }), s.paris.d.pts];
  tous(room, s, ['b']); monte(room, s); tous(room, s); monte(room, s);
  o.boum = [s.phase, s.bilan.comment, s.bilan.perdus.join(''), s.bilan.rupture, pts(room), room.players[0].oups, room.players[1].oups || 0]; // d : 1 + pari 4
  act(room, s, 'a', { type: 'next' }); o.vol2 = [s.phase, s.manche, s.bord.join(''), Object.keys(s.paris).length, Object.keys(s.sauts).length];
  // Vol 2 : jusqu'à la Lune, a finit seul.
  s.rupture = 8; act(room, s, 'a', { type: 'next' }); tous(room, s, ['b', 'c', 'd']); monte(room, s);
  for (let k = 0; k < 6; k++) { tous(room, s); monte(room, s); }
  o.lune = [s.phase, s.bilan.comment, s.etage, s.bilan.pts, pts(room)];
  act(room, s, 'a', { type: 'next' }); o.fin = s.phase;

  // Dernier à bord qui saute : bonus. Personne à bord : on apprend où elle a explosé.
  room = salle(2); s = G.init(room, { ...G.defaults }); s.rupture = 6; act(room, s, 'a', { type: 'next' }); tous(room, s, ['b']); monte(room, s); tous(room, s, ['a']);
  o.seul = [pts(room), s.sauts.a.seul]; monte(room, s); o.vide = [s.phase, s.bilan.comment, s.bilan.rupture];

  // Pas de choix : on reste. Un choix un peu en retard compte.
  room = salle(3); s = G.init(room, { ...G.defaults }); s.rupture = 8; act(room, s, 'a', { type: 'next' });
  s.deadline = Date.now() - 500; o.tickRetard = G.tick(room, s); act(room, s, 'b', { type: 'choix', v: 'saute', e: 1 });
  s.deadline = Date.now() - 2000; G.tick(room, s); o.retard = [s.phase, s.sauteurs.join(''), s.bord.join('')];
  monte(room, s);
  const s2 = unpack(JSON.parse(JSON.stringify(pack(s))));
  o.reprise = JSON.stringify(G.view(room, s, 'b')) === JSON.stringify(G.view(room, s2, 'b')) && act(room, s2, 'a', { type: 'choix', v: 'reste', e: 2 });
  // Une connexion coupée ne bloque personne, et le joueur saute avec ses points ; un nouveau venu attend au sol, il peut parier.
  act(room, s, 'a', { type: 'choix', v: 'reste', e: 2 }); room.players[2].on = false; G.onLeave(room, s, 'c');
  o.coupe = [s.phase, s.sauteurs.join(''), pts(room)]; monte(room, s);
  room.players.push({ pid: 'z', name: 'Z', score: 0, on: true }); G.onJoin(room, s, 'z');
  o.tardif = [s.bord.includes('z'), act(room, s, 'z', { type: 'choix', v: 'saute', e: s.etage }), act(room, s, 'z', { type: 'pari', etage: 8 })];
  act(room, s, 'a', { type: 'stop' }); o.stop = s.phase;
  // Hasard : la fréquence des explosions suit les risques affichés ; attendre rapporte à peu près autant que sauter tôt.
  const N = 20000, n = Array(9).fill(0), un = salle(2); for (let k = 0; k < N; k++) n[G.init(un, G.defaults).rupture]++;
  let reste = N, pire = 0; for (let e = 1; e < 8; e++) { pire = Math.max(pire, Math.abs(100 * n[e] / reste - DANGER[e - 1])); reste -= n[e]; }
  let p = 1; const moy = POINTS.map((x, k) => { const m = p * x; p *= 1 - (DANGER[k] || 0) / 100; return m; });
  o.hasard = pire < 2.5; o.equilibre = [Math.min(...moy.slice(4)) > 3.7, Math.max(...moy) < 4.3];
  return o;
})();

const H = (page, f, x) => page.evaluate(f, x);
const partieRegles = async () => {
  const b = await open(''); await b.page.waitForTimeout(400);
  const o = await b.page.evaluate(regles); await b.browser.close();
  const eq = (k, v, msg) => check(JSON.stringify(o[k]) === JSON.stringify(v), msg, o[k]);
  eq('intro', ['intro', 0, 'abcd'], 'tout le monde est à bord');
  check(!o.pasChef && !o.nextPendant, 'seul le chef lance, et il ne coupe jamais un choix');
  eq('e1', ['choix', 1], 'décollage : étage 1');
  check(!o.abime && !o.pariABord, 'refusés : choix abîmé ou d\'un autre étage, pari de quelqu\'un à bord');
  eq('avis', [true, false, true], 'on peut changer d\'avis tant que les autres réfléchissent');
  eq('secret', [false, null, 'b'], 'on voit qui a choisi, ni son choix ni l\'étage de l\'explosion');
  eq('saut', ['saut', 'd', 'abc', '0,0,0,1'], 'celui qui saute garde les points de l\'étage');
  check(!o.secretSaut, 'suspense : rien n\'est envoyé, le chef ne le raccourcit pas');
  eq('e2', ['choix', 2], 'elle tient : étage 2');
  eq('pari', [false, false, true, false, 4], 'un seul pari, sur un étage encore possible');
  eq('boum', ['fin', 'boum', 'ac', 3, '0,2,0,5', 1, 0], 'explosion : rien pour ceux qui étaient à bord, pari gagné');
  eq('vol2', ['intro', 2, 'abcd', 0, 0], 'vol suivant : tout le monde remonte');
  eq('lune', ['fin', 'lune', 8, 23, '23,3,1,6'], 'seul jusqu\'à la Lune : 20 + 3');
  eq('fin', 'end', 'dernier vol → fin de la partie');
  eq('seul', ['5,1', true], 'le dernier à bord saute avec 3 points de plus');
  eq('vide', ['fin', 'vide', 6], 'plus personne à bord : on apprend où elle a explosé');
  check(!o.tickRetard, 'un choix un peu en retard (connexion lente) est attendu');
  eq('retard', ['saut', 'b', 'ac'], 'sans choix, on reste à bord');
  check(o.reprise, 'partie reprise : même vue, elle continue');
  eq('coupe', ['saut', 'c', '0,1,2'], 'connexion coupée : il saute avec ses points et ne bloque personne');
  eq('tardif', [false, false, true], 'arrivé en plein vol : au sol, il peut parier');
  eq('stop', 'end', '« Terminer » arrête la partie');
  check(o.hasard, 'les explosions suivent les risques affichés');
  eq('equilibre', [true, true], 'étages 5 à 8 : à peu près le même gain moyen');
};

const telephones = async () => {
  const t = await mp('/js/online/fusee.js', 'fuseeOnline', { rounds: 1 }, 4); await W(400);
  check(/Tout le monde à bord/.test(await t.txt('B')) && !(await t.at('B').getByRole('button', { name: /Décollage/ }).count()), 'annonce, seul le chef lance');
  await H(t.page, () => { window.__h.s.rupture = 2; window.__f = document.querySelector('#v-D .fu-fusee'); });
  await t.at('A').getByRole('button', { name: /Décollage/ }).click(); await W(300);
  await H(t.page, () => { window.__b = document.querySelector('#v-D .fu-btn'); });
  await t.at('A').getByRole('button', { name: /Rester/ }).click(); await t.at('C').getByRole('button', { name: /Sauter/ }).click(); await W(150);
  check(await H(t.page, () => window.__b.isConnected && window.__f.isConnected), 'boutons et fusée gardés quand un autre choisit');
  check(/2\/4 ont choisi/.test(await t.txt('D')) && await t.at('A').locator('.fu-btn.reste.on').count() === 1, 'mon choix se voit, celui des autres non');
  await t.at('C').getByRole('button', { name: /Rester/ }).click(); await t.at('B').getByRole('button', { name: /Rester/ }).click(); await t.at('D').getByRole('button', { name: /Sauter/ }).click(); await W(300);
  check(/Ouf, sauvé ! \+1 point/.test(await t.txt('D')) && /Accroche-toi/.test(await t.txt('A')) && /David saute\./.test(await t.txt('A')), 'le saut chez chacun', await t.txt('A'));
  await W(3600);
  check(/Étage 2/.test(await t.txt('A')) && await t.at('D').locator('.fu-paris button').count() === 7, 'étage 2 tout seul, David peut parier');
  await t.at('D').getByRole('button', { name: 'Étage 2', exact: true }).click(); await W(150);
  check(/Tu paries sur l'étage 2/.test(await t.txt('D')) && /\+4 points/.test(await t.txt('D')), 'pari enregistré', await t.txt('D'));
  for (const p of ['A', 'B', 'C']) await t.at(p).getByRole('button', { name: /Rester/ }).click();
  await H(t.page, () => { window.__h.s.until = 0; }); await W(700);
  check(/Tu étais à bord/.test(await t.txt('A')) && /Tu as sauté à temps : \+1\. Pari gagné : \+4 points/.test(await t.txt('D')), 'explosion chez chacun', [await t.txt('A'), await t.txt('D')]);
  await t.at('A').getByRole('button', { name: /Voir le classement/ }).click(); await W(500);
  check((await t.state()).phase === 'end' && /Fin de la partie/.test(await t.txt('B')), 'classement final');
  const s = await t.state(); check(!s.log.length && !t.errors.length, 'aucune erreur', [s.log, t.errors]);
  await t.browser.close();
};

const petit = async ([w, he]) => {
  const p = await mp('/js/online/fusee.js', 'fuseeOnline', { rounds: 1 }, 5, { viewport: { width: w, height: he } });
  await p.page.addStyleTag({ content: '#app > div { display: block !important; padding: 0 !important; } #v-B, #v-C, #v-D, #v-E { display: none !important; }' });
  const vue = async (nom) => {
    await W(400); const m = await H(p.page, () => [document.documentElement.scrollWidth, document.querySelector('#v-A').scrollHeight]);
    check(m[0] <= w + 1 && (w < 900 || m[1] <= he - 60), `${w} px (${nom}) : rien ne dépasse`, m);
    if (w < 900) { const d = await H(p.page, defauts, ['#v-A .jn', [47, 212, 182]]); check(!d.length, `${w} px (${nom}) : tout se lit`, d); }
    if (process.env.SHOTS) { await W(1300); await p.page.screenshot({ path: `out/fusee-${w}-${nom}.png` }); }
  };
  const tour = (sauteurs) => H(p.page, (q) => { const X = window.__h; for (const x of [...X.s.bord]) X.G.action(X.room, X.s, x, { type: 'choix', v: q.includes(x) ? 'saute' : 'reste', e: X.s.etage }); X.push(); }, sauteurs);
  const monte = () => H(p.page, () => { const X = window.__h; X.s.until = 0; X.G.tick(X.room, X.s); X.push(); });
  await vue('annonce'); await H(p.page, () => { window.__h.s.rupture = 2; }); await monte(); await vue('choix');
  if (w < 900) { const b = await p.at('A').locator('.fu-btn.reste').boundingBox(); check(b.y + b.height < he - 60, `${w} px : les deux boutons sont en vue sans défiler`, b); }
  await tour(['A', 'C']); await vue('saut'); await monte(); await vue('pari'); await tour([]); await monte(); await vue('boum');
  await p.browser.close();
};

const tele = async () => {
  const tv = await tvSim(); await tv.load('/js/online/fusee.js', 'fuseeOnline', { rounds: 2 }, 6);
  const vue = async (nom, re, ms = 700) => { await W(ms); const x = await tv.txt(); check(re.test(x), `télé (${nom}) : ${re}`, x.slice(0, 250)); check(await tv.fits(), `télé (${nom}) : tout tient dans l'écran`); await tv.shot('fusee-' + nom); };
  const tour = (sauteurs) => H(tv.page, (q) => { const X = window.__tv; for (const x of [...X.s.bord]) X.act(x, { type: 'choix', v: q.includes(x) ? 'saute' : 'reste', e: X.s.etage }); }, sauteurs);
  const monte = () => H(tv.page, () => { const X = window.__tv; X.s.until = 0; X.G.tick(X.room, X.s); X.push(); });
  await vue('annonce', /Vol 1\/2.*Tout le monde à bord/);
  await H(tv.page, () => { window.__tv.s.rupture = 2; window.__j = document.querySelector('.fu-tv .qr-j'); window.__f = document.querySelector('.fu-fusee'); });
  await tv.act('A', { type: 'next' }); await vue('choix', /Étage 1\/8.*Sauter : \+1.*risque 8 %/);
  await tv.act('B', { type: 'choix', v: 'saute', e: 1 }); await W(200);
  check(await tv.page.locator('.qr-j.fait').count() === 1 && !(await tv.page.locator('.fu-para').count()) && !/Bob saute/.test(await tv.txt()), 'télé : Bob a choisi, on ne sait pas quoi');
  await tour(['B', 'C']); await vue('saut', /Bob et Chloé sautent ! Va-t-elle tenir/, 500);
  check(await tv.page.locator('.fu-para').count() === 2, 'télé : 2 parachutes');
  await monte(); await tour([]); await monte(); await vue('boum', /BOUM !.*Alice, David, Emma et Farid n'ont pas sauté/);
  check(await tv.page.locator('.qr-j.mort').count() === 4 && await tv.page.locator('.fu-ciel[data-b="boum"]').count() === 1, 'télé : explosion, 4 perdants');
  await tv.act('A', { type: 'next' }); await H(tv.page, () => { window.__tv.s.rupture = 8; }); await tv.act('A', { type: 'next' });
  for (let k = 0; k < 7; k++) { await tour([]); await monte(); }
  await vue('lune', /Sur la Lune !.*6 joueurs arrivent sur la Lune : \+20/, 1800);
  check(await H(tv.page, () => window.__j.isConnected && window.__f.isConnected), 'télé : fusée et joueurs gardés d\'un vol à l\'autre');
  await tv.act('A', { type: 'next' }); await vue('fin', /Fin de la partie/);
  const s = await tv.state(); check(!s.log.length && !tv.errors.length, 'télé : aucune erreur', [s.log, tv.errors]);
  await tv.browser.close();
};
const foule = async ([w, h]) => {
  const p = await tvSim({ width: w, height: h }); await p.load('/js/online/fusee.js', 'fuseeOnline', {}, 6);
  await H(p.page, () => {
    const X = window.__tv;
    for (let k = 0; k < 10; k++) { const pid = 'z' + k; X.room.players.push({ pid, name: 'Maximilien' + k, score: 0, on: true, perso: { couleur: 'bleu', tete: 'bonnet' } }); X.G.onJoin(X.room, X.s, pid); }
    X.s.rupture = 1; X.act('A', { type: 'next' });
  });
  const tient = []; await W(700); tient.push(await p.fits());
  await H(p.page, () => { const X = window.__tv; [...X.s.bord].forEach((q, i) => X.act(q, { type: 'choix', v: i < 4 ? 'saute' : 'reste', e: 1 })); }); await W(700); tient.push(await p.fits());
  await H(p.page, () => { const X = window.__tv; X.s.until = 0; X.G.tick(X.room, X.s); X.push(); }); await W(700); tient.push(await p.fits());
  check(tient.every(Boolean) && /12 joueurs n'ont pas sauté/.test(await p.txt()), `télé ${w} × ${h} : 16 joueurs, rien ne dépasse`, tient);
  await p.browser.close();
};

run(async () => {
  await partieRegles();
  await Promise.all([telephones(), petit([320, 568]), petit([1280, 600])]);
  await Promise.all([tele(), foule([1280, 720]), foule([960, 540])]);
});
