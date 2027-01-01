// La course des radeaux (TV Mode et Online, js/online/radeaux.js + js/radeaux-core.js + js/radeaux-art.js) :
// 1. la logique (parcours, pet, jauge, glisse, piques, berges, équipes) ;
// 2. une course sur l'écran télé simulé (tests/lib/tv-sim.cjs) : équipes formées par le chef, compte à rebours,
//    commandes, éclatement et retour au point, arrivée, délai pour les autres, podium des équipes, points ;
// 3. les téléphones en ligne, sans télé (tests/lib/mp.cjs, A = l'hôte) : équipes (le chef les forme, les autres voient),
//    la course dessinée sur chaque téléphone (l'hôte lit son monde, les autres reçoivent le flux : leur ligne en entier,
//    les autres en bref), compte à rebours, « Partez ! », chrono, sons, joystick, bouton « Péter » et sa jauge, arrivée
//    (toutes les colonnes), spectateur, fin de la course, équipes gardées pour « Rejouer » ;
// 4. les téléphones en TV Mode : de simples manettes (aucun flux, rien de dessiné).
// Avec SHOTS=1 : captures dans tests/out/.
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  const t = await tvSim();

  // ---------- 1. Logique ----------
  const core = await t.get(async () => {
    const K = await import('/js/radeaux-core.js');
    const c = K.course(), R = K.REGLAGES, out = {};
    out.longueur = c.longueur; out.depart = c.depart; out.points = c.points; out.arrivee = c.arrivee;
    out.types = [...new Set(c.obstacles.map((o) => o.type))].sort();
    // Un monde, un pas de physique « à la main ».
    const pas = (w, n, cmds, go = true) => { for (let k = 0; k < n; k++) { for (const l of w.lanes) K.pasRadeau(w, l, R.pas, (pid) => cmds[pid] || { x: 0, pete: false, appuis: 0 }, go); w.t += R.pas; } };
    // Joueur seul à l'arrière : pas de pet avant le départ, puis il pousse le radeau vers l'avant.
    let w = K.creerMonde([['A']]); w.goAt = 0;
    const l = w.lanes[0];
    out.angle0 = l.joueurs[0].angle;
    pas(w, 60, { A: { x: 0, pete: true, appuis: 1 } }, false);
    const p0 = c.chemin.a(c.depart);
    out.avantGo = Math.hypot(l.x - p0.x, l.z - p0.z);
    out.rougeAvantGo = l.joueurs[0].rouge;
    const s0 = l.s;
    pas(w, 120, { A: { x: 0, pete: true, appuis: 1 } });
    out.avance2s = l.s - s0; out.rouge2s = l.joueurs[0].rouge; out.tourne = Math.abs(l.w);
    pas(w, 70, { A: { x: 0, pete: true, appuis: 1 } });
    out.bloque = l.joueurs[0].bloque;
    pas(w, 100, { A: { x: 0, pete: false, appuis: 1 } });
    out.debloque = !l.joueurs[0].bloque && l.joueurs[0].rouge === 0;
    // Glisse : 1 s vers la droite = vitesseGlisse / place radians.
    const a0 = l.joueurs[0].angle;
    pas(w, 60, { A: { x: 1, pete: false, appuis: 1 } });
    out.glisse = Math.abs(Math.atan2(Math.sin(l.joueurs[0].angle - a0), Math.cos(l.joueurs[0].angle - a0)));
    out.glisseAttendue = R.joueurs.vitesseGlisse / R.joueurs.place;
    // Piques : radeau posé sur une bouée → il éclate, puis revient au dernier point de passage (ici le 1er).
    w = K.creerMonde([['A']]); w.goAt = 0;
    const l2 = w.lanes[0], b = c.obstacles.find((o) => o.type === 'bouee' && o.s > c.points[0]);
    l2.cp = 1; Object.assign(l2, { x: b.x, z: b.z, idx: c.chemin.a(b.s).i, s: b.s });
    pas(w, 1, {});
    out.boom = l2.boom && l2.boom.type; out.morts = l2.morts;
    out.evBoom = w.ev.some((e) => e.k === 'boom');
    pas(w, Math.ceil(R.explosion / R.pas) + 2, {});
    out.revenu = !l2.boom && Math.abs(l2.s - c.points[0]) < 0.6 && Math.hypot(l2.vx, l2.vz) < 0.01;
    out.plouf = w.ev.some((e) => e.k === 'plouf');
    // Berge : radeau lancé vers le côté, il reste dans l'eau (sans éclater).
    w = K.creerMonde([['A']]); w.goAt = 0;
    const l3 = w.lanes[0], p3 = c.chemin.a(c.depart + 5);
    Object.assign(l3, { x: p3.x, z: p3.z, vx: p3.nx * 6, vz: p3.nz * 6 });
    pas(w, 120, {});
    const L = c.chemin.localiser(l3.x, l3.z, l3.idx, 12, {});
    out.berge = Math.abs(L.d - L.dc) <= L.largeur / 2 - R.radeau.rayon + 0.05 && !l3.boom;
    out.choc = w.ev.some((e) => e.k === 'choc');
    // Deux joueurs face à face qui pètent ensemble : les poussées s'annulent.
    w = K.creerMonde([['A', 'B']]); w.goAt = 0;
    const l4 = w.lanes[0], x4 = l4.x, z4 = l4.z;
    pas(w, 90, { A: { x: 0, pete: true, appuis: 1 }, B: { x: 0, pete: true, appuis: 1 } });
    out.faceAFace = Math.hypot(l4.x - x4, l4.z - z4);
    // Un appui très court (entre deux pas) compte quand même : coup de pouce.
    w = K.creerMonde([['A']]); w.goAt = 0;
    pas(w, 1, { A: { x: 0, pete: false, appuis: 1 } });
    out.pouce = w.lanes[0].joueurs[0].rouge > 0;
    // Équipes.
    out.possibles = [K.equipesPossibles(1), K.equipesPossibles(5), K.equipesPossibles(16)];
    out.defaut = [1, 3, 4, 6, 16].map(K.equipesParDefaut);
    out.repartir = K.repartir(['a', 'b', 'c', 'd', 'e'], 2);
    return out;
  });
  check(core.longueur > 280 && core.longueur < 360 && core.points.length === 3 && core.depart < core.points[0] && core.points[0] < core.points[1] && core.points[1] < core.points[2] && core.points[2] < core.arrivee && core.arrivee < core.longueur,
    `parcours : ${Math.round(core.longueur)} m, 3 points de passage dans l'ordre, puis l'arrivée`, core);
  check(['anneau', 'barriere', 'bouee', 'croix', 'ilot', 'plaque', 'rondin', 'rouleaux'].every((k) => core.types.includes(k)), 'obstacles : bouées, rouleaux, croix, îlots, plaques, rondin, demi-anneau, barrières', core.types);
  check(core.avantGo < 0.01 && core.rougeAvantGo === 0, 'avant « Partez ! » : pas de pet (le radeau ne bouge pas, les fesses restent normales)', core);
  check(core.avance2s > 1.5 && core.tourne < 0.05, `joueur seul à l'arrière : le pet pousse le radeau vers l'avant (${core.avance2s.toFixed(1)} m en 2 s) sans le faire tourner`, core);
  check(Math.abs(core.rouge2s - 2 / 3) < 0.03 && core.bloque && core.debloque, 'jauge : les fesses rougissent (2/3 en 2 s), bloqué à fond, puis débloqué une fois revenues', core);
  check(Math.abs(core.glisse - core.glisseAttendue) < 0.06, 'glisse : le hippo fait le tour du bord à la vitesse du radeau 3D', core);
  check(core.boom === 'bouee' && core.morts === 1 && core.evBoom, 'piques : le radeau éclate sur une bouée (une mort)', core);
  check(core.revenu && core.plouf, 'éclaté : il revient au dernier point de passage, immobile (plouf)', core);
  check(core.berge && core.choc, 'berge : le radeau rebondit et reste dans l\'eau, sans éclater (choc)', core);
  check(core.faceAFace < 0.1, 'deux joueurs face à face qui pètent : les poussées s\'annulent', core.faceAFace);
  check(core.pouce, 'appui très court : il compte quand même (coup de pouce)');
  check(JSON.stringify(core.possibles) === '[[1],[2,3,4],[4]]' && JSON.stringify(core.defaut) === '[1,3,4,3,4]' && JSON.stringify(core.repartir) === '[["a","c","e"],["b","d"]]',
    'équipes : 4 joueurs par radeau et 4 radeaux au plus, chacun seul jusqu\'à 4 joueurs', core);

  // Un joueur part pendant le choix des équipes : son radeau vide disparaît ; un nouveau venu rejoint le radeau le moins rempli.
  const depart = await t.get(async () => {
    const { radeauxOnline: G } = await import('/js/online/radeaux.js');
    const room = { host: 'A', players: ['A', 'B', 'C'].map((pid) => ({ pid, name: pid, score: 0, on: true })) };
    const s = G.init(room, {});
    const out = { avant: JSON.stringify(s.equipes) };
    room.players[2].on = false; G.onLeave(room, s, 'C');
    out.apres = JSON.stringify(s.equipes);
    room.players.push({ pid: 'D', name: 'D', score: 0, on: true }); G.onJoin(room, s, 'D');
    out.arrive = JSON.stringify(s.equipes);
    return out;
  });
  check(depart.avant === '[["A"],["B"],["C"]]' && depart.apres === '[["A"],["B"]]' && depart.arrive === '[["A","D"],["B"]]',
    'équipes : un joueur parti ne laisse pas de radeau vide, un nouveau venu trouve une place', depart);

  // ---------- 2. Une course sur la télé ----------
  await t.load('/js/online/radeaux.js', 'radeauxOnline', {}, 3);
  await W(500);
  check(/Le chef forme les équipes/.test(await t.txt()) && await t.page.locator('.rdx-tv-team').count() === 3, 'télé : les équipes (un radeau chacun à 3)', await t.txt());
  check(await t.fits(), 'télé : l\'écran des équipes tient dans l\'écran');
  await t.shot('radeaux-equipes');
  await t.act('B', { type: 'nb', n: 1 });
  check(await t.get(() => window.__tv.s.equipes.length) === 3, 'seul le chef forme les équipes');
  // Le parcours : le chef le choisit, la télé le montre.
  await t.act('B', { type: 'parcours', id: 'volcan' }); await t.act('A', { type: 'parcours', id: 'inconnu' });
  check(await t.get(() => window.__tv.s.choix) === 'canyon' && /Le canyon/.test(await t.txt()), 'parcours : seul le chef choisit, un parcours inconnu est refusé (télé : Le canyon)', await t.txt());
  await t.act('A', { type: 'parcours', id: 'jungle' }); await W(150);
  check(/La jungle/.test(await t.txt()) && await t.page.locator('.rdx-tv-parcours svg path').count() >= 2, 'parcours : la télé montre La jungle et son plan', await t.txt());
  await t.act('A', { type: 'parcours', id: 'canyon' });
  await t.act('A', { type: 'nb', n: 2 });
  let eq = await t.get(() => window.__tv.s.equipes);
  check(eq.length === 2 && eq.flat().length === 3, '2 radeaux pour 3 joueurs', eq);
  await t.act('A', { type: 'move', pid: eq[1][0] });
  eq = await t.get(() => window.__tv.s.equipes);
  check(eq[0].length === 3 && eq[1].length === 0, 'le chef déplace un joueur d\'une équipe à l\'autre', eq);
  await t.act('A', { type: 'go' });
  check(await t.get(() => window.__tv.s.phase) === 'equipes', 'pas de départ avec un radeau vide');
  await t.act('A', { type: 'move', pid: 'C' });
  await t.act('A', { type: 'mix' });
  eq = await t.get(() => window.__tv.s.equipes);
  check(eq.length === 2 && eq.every((e) => e.length) && eq.flat().sort().join() === 'A,B,C', '« Mélanger au hasard » : 2 radeaux, personne d\'oublié', eq);
  await t.act('A', { type: 'go' });
  await W(400);
  check(await t.get(() => window.__tv.s.phase) === 'ready' && await t.page.locator('.rdx-tv:not(.hidden) canvas.rdx-cv').count() === 1, 'départ : compte à rebours, les colonnes des radeaux');
  // Chaque joueur glisse vers l'arrière de son radeau et pète (commandes comme celles des téléphones) : à 2 sur un
  // radeau, ils sont face à face au départ, leurs pets s'annulent tant qu'ils ne sont pas tous les deux derrière.
  for (let k = 0; k < 40 && await t.get(() => window.__tv.s.phase) !== 'course'; k++) await W(150);
  check(await t.get(() => window.__tv.s.phase) === 'course', '« Partez ! » : la course commence');
  const hold = await t.get(() => {
    const H = window.__tv;
    return setInterval(() => {
      const w = H.s.world;
      for (const l of w.lanes) {
        for (const j of l.joueurs) {
          const e = Math.atan2(Math.sin(Math.PI - j.angle), Math.cos(Math.PI - j.angle));
          H.G.action(H.room, H.s, j.pid, { type: 'c', x: Math.abs(e) > 0.15 ? Math.sign(e) : 0, p: 1, n: 1 });
        }
      }
    }, 100);
  });
  await W(4500);
  const run1 = await t.get(() => window.__tv.s.world.lanes.map((l) => ({ s: l.s, rouge: l.joueurs.map((j) => j.rouge) })));
  check(run1.every((l) => l.s > 6.5), 'les radeaux avancent quand on pète', run1);
  await t.shot('radeaux-course');
  check(await t.fits(), 'télé : tout tient dans l\'écran');
  // Le radeau 0 éclate sur une bouée : il revient au départ (aucun point passé).
  await t.get(async () => {
    const K = await import('/js/radeaux-core.js');
    const c = K.course(), l = window.__tv.s.world.lanes[0], b = c.obstacles.find((o) => o.type === 'bouee');
    Object.assign(l, { x: b.x, z: b.z, idx: c.chemin.a(b.s).i });
  });
  await W(400);
  const boom = await t.get(() => { const l = window.__tv.s.world.lanes[0]; return { boom: !!l.boom, morts: l.morts }; });
  check(boom.boom && boom.morts === 1, 'éclatement sur la télé (une mort)', boom);
  await t.shot('radeaux-eclate');
  await W(2200);
  const back = await t.get(async () => { const K = await import('/js/radeaux-core.js'); const l = window.__tv.s.world.lanes[0]; return { boom: !!l.boom, d: Math.abs(l.s - K.course().depart) }; });
  check(!back.boom && back.d < 8, 'retour au départ après l\'éclatement', back);
  // Le radeau 1 franchit la ligne : il est 1er, les autres ont encore 45 s.
  await t.get(async () => {
    const K = await import('/js/radeaux-core.js');
    const c = K.course(), l = window.__tv.s.world.lanes[1], p = c.chemin.a(c.arrivee - 1.2, 0, {});
    Object.assign(l, { x: p.x, z: p.z, vx: p.tx * 3, vz: p.tz * 3, a: p.cap, w: 0, idx: p.i, cp: 3, boom: null });
  });
  await W(800);
  const arr = await t.get(() => { const s = window.__tv.s; return { fin: s.world.lanes[1].fin, place: s.places[1], reste: s.limit - s.world.t, say: s.say && s.say.text }; });
  check(arr.fin > 0 && arr.place === 1 && arr.reste > 40 && arr.reste <= 45 && /arrive en premier/.test(arr.say), 'arrivée du 1er radeau : 1er, encore 45 s pour les autres', arr);
  await W(400);
  check(/Fin dans \d+ s/.test(await t.txt()), 'télé : « Fin dans … s »', await t.txt());
  await t.page.evaluate((id) => clearInterval(id), hold);
  // L'autre radeau, à mi-parcours : il sera 2e d'après son avancée.
  await t.get(async () => {
    const K = await import('/js/radeaux-core.js');
    const c = K.course(), l = window.__tv.s.world.lanes[0], p = c.chemin.a(c.points[1] + 3, 0, {});
    Object.assign(l, { x: p.x, z: p.z, vx: 0, vz: 0, idx: p.i, cp: 2 });
    window.__tv.s.limit = window.__tv.s.world.t + 0.3;
  });
  for (let k = 0; k < 30 && await t.get(() => window.__tv.s.phase) !== 'end'; k++) await W(150);
  await W(5500);
  const fin = await t.get(() => ({ res: window.__tv.s.results.map((r) => [r.k, r.place, r.fin != null]), scores: window.__tv.room.players.map((p) => [p.pid, p.score]), eq: window.__tv.s.equipes }));
  check(JSON.stringify(fin.res) === '[[1,1,true],[0,2,false]]', 'classement : le radeau arrivé 1er, l\'autre 2e (à l\'avancée)', fin);
  check(fin.scores.every(([pid, sc]) => sc === (fin.eq[1].includes(pid) ? 3 : 2)), 'points : 3 pour chaque joueur du 1er radeau, 2 pour le 2e', fin);
  check(/Fin de la course/.test(await t.txt()) && await t.page.locator('.tv-end:not(.hidden) .podium').count() === 1, 'télé : podium des équipes', await t.txt());
  await t.shot('radeaux-fin');
  const st = await t.state();
  check(!st.log.length, 'aucune erreur du jeu (télé)', st.log);
  check(!t.errors.length, 'aucune erreur JS (télé)', t.errors);
  await t.browser.close();

  // ---------- 3. Les téléphones ----------
  const m = await mp('/js/online/radeaux.js', 'radeauxOnline', {}, 4, { isMobile: true, hasTouch: true });
  const M = (fn, arg) => m.get(fn, arg);
  await W(500);
  check(/Touche un joueur pour le déplacer/.test(await m.txt('A')) && await m.at('A').getByRole('button', { name: "C'est parti !" }).count() === 1, 'chef : il forme les équipes');
  check(/Tu es dans l'équipe violette/.test(await m.txt('B')) && !(await m.at('B').getByRole('button').count()), 'les autres : leur équipe, aucun bouton', await m.txt('B'));
  check(!/\p{Extended_Pictographic}/u.test(await m.txt('A') + await m.txt('B')), 'aucun emoji affiché (icônes)', await m.txt('B'));
  await m.at('A').getByRole('radio', { name: '2', exact: true }).click(); await W(200);
  check(JSON.stringify(await M(() => window.__h.s.equipes)) === '[["A","C"],["B","D"]]', 'chef : 2 radeaux');
  await m.at('A').getByRole('button', { name: "Changer Bob d'équipe" }).click(); await W(200);
  check(JSON.stringify(await M(() => window.__h.s.equipes)) === '[["A","C","B"],["D"]]', 'chef : il touche Bob, qui change d\'équipe');
  await m.at('A').getByRole('button', { name: "Changer Bob d'équipe" }).click(); await W(200);
  // Messages du milieu de la manette de Bob (compte à rebours, « Partez ! ») : notés au passage.
  await M(() => {
    window.__msgs = [];
    const el = document.querySelector('#v-B .mt-msg');
    new MutationObserver(() => { const t = el.className + '|' + el.textContent; if (window.__msgs[window.__msgs.length - 1] !== t) window.__msgs.push(t); })
      .observe(el, { childList: true, characterData: true, subtree: true, attributes: true });
  });
  await m.at('A').getByRole('button', { name: "C'est parti !" }).click(); await W(300);
  const parti = await M(() => window.__h.s.equipes);
  check((await m.state()).phase === 'ready' && /Prépare-toi/.test(await m.txt('B')), 'départ : la manette s\'affiche (« Prépare-toi »)', await m.txt('B'));
  // Manette plein écran (js/online/manette.js) : elle couvre tout l'écran du téléphone. Dans le simulateur, chaque
  // joueur a sa colonne : `contain: layout` y garde la manette (position: fixed) comme le ferait un vrai téléphone.
  await m.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' }); await W(100);
  const couvre = await m.at('A').evaluate((col) => {
    const mt = col.querySelector('.mt'), a = col.getBoundingClientRect(), b = mt.getBoundingClientRect();
    return !mt.classList.contains('hidden') && b.height > 600 && Math.abs(a.width - b.width) < 3 && Math.abs(a.height - b.height) < 3 && document.documentElement.classList.contains('manette-on');
  });
  check(couvre, 'manette : elle couvre tout l\'écran du joueur, la page ne défile plus');
  check(await m.at('A').getByRole('button', { name: 'Menu de la partie' }).count() === 1, 'manette : bouton du menu de la partie (la barre du salon est cachée)');
  check(!/\p{Extended_Pictographic}/u.test(await m.txt('A') + await m.txt('B')) && /Équipe/.test(await m.txt('B')), 'manette : l\'équipe en haut, aucun emoji affiché (icônes)', await m.txt('B'));
  // En ligne (sans télé) : chaque téléphone dessine sa course derrière la manette.
  await W(300);
  const kA = parti.findIndex((e) => e.includes('A')), kB = parti.findIndex((e) => e.includes('B'));
  const vueA = await M(() => window.__h.views.A.course()), vueB = await M(() => window.__h.views.B.course());
  check(vueA.local && JSON.stringify(vueA.piste.cols) === JSON.stringify([kA]) && vueA.piste.W > 200 && vueA.piste.lanes[kA] && vueA.piste.lanes[kA].cam,
    'en ligne : le chef (l\'hôte) dessine sa course lui-même, son radeau seul en grand', vueA);
  check(!vueB.local && vueB.lecteur.paquets > 0 && JSON.stringify(vueB.piste.cols) === JSON.stringify([kB]) && vueB.piste.W > 200,
    'en ligne : Bob reçoit le monde de l\'hôte (flux) et dessine son radeau en grand', vueB);
  const flux = await M(() => ({ n: { ...window.__h.flux }, pk: window.__h.fluxDernier.B, t: window.__h.s.world.t }));
  check(!flux.n.A && flux.n.B > 8 && flux.n.C > 8 && flux.n.D > 8, 'flux : envoyé 20 fois par seconde aux autres téléphones, rien à l\'hôte', flux.n);
  check(flux.pk && flux.pk.t === 'rdx-w' && flux.pk.m.l[kB].length === 14 && flux.pk.m.l[kA].length === 4,
    'flux de Bob : sa ligne en entier, l\'autre en bref (barre d\'avancée)', flux.pk && flux.pk.m.l.map((x) => x.length));
  check(vueB.lecteur.t != null && flux.t - vueB.lecteur.t > 0 && flux.t - vueB.lecteur.t < 0.5, 'Bob voit la course avec un petit retard (lissée)', [flux.t, vueB.lecteur]);
  // Joystick (moitié gauche) : il apparaît sous le pouce, n'importe où ; seule la part gauche / droite compte.
  const zone = await m.at('A').locator('.mt-gauche').boundingBox();
  const px = zone.x + zone.width * 0.5, py = zone.y + zone.height * 0.25; // en haut de la moitié gauche, loin du joystick au repos
  await m.page.mouse.move(px, py); await m.page.mouse.down(); await W(100);
  const sous = await m.at('A').locator('.mt-base').evaluate((b, p) => { const r = b.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - p[0], r.top + r.height / 2 - p[1]) < 4; }, [px, py]);
  check(sous, 'joystick : il apparaît sous le pouce', await m.at('A').locator('.mt-base').evaluate((b) => [b.getBoundingClientRect().toJSON(), b.parentElement.getBoundingClientRect().toJSON()]));
  await m.page.mouse.move(px + 70, py, { steps: 4 }); await W(200);
  const x1 = await M(() => window.__h.s.input.A.x);
  await m.page.mouse.move(px + 70, py + 90, { steps: 4 }); await W(200);
  const x1b = await M(() => window.__h.s.input.A.x);
  await m.page.mouse.move(px - 40, py + 90, { steps: 6 }); await W(200);
  const x2 = await M(() => window.__h.s.input.A.x);
  await m.page.mouse.up(); await W(200);
  const x3 = await M(() => window.__h.s.input.A.x);
  check(x1 === 1 && x1b === 1 && x2 === -1 && x3 === 0, 'joystick : droite, toujours à droite en descendant le pouce, gauche, lâché', [x1, x1b, x2, x3]);
  await W(300);
  const r = await m.at('A').locator('.mt-gauche').evaluate((el) => { const a = el.getBoundingClientRect(), b = el.querySelector('.mt-base').getBoundingClientRect(); return b.left >= a.left - 1 && b.right <= a.right + 1 && b.bottom <= a.bottom + 1 && b.top > a.top + a.height / 2; });
  check(r, 'joystick : revenu en bas, il tient dans sa moitié (écran étroit)', await m.at('A').locator('.mt-base').evaluate((b) => [b.getBoundingClientRect().toJSON(), b.parentElement.getBoundingClientRect().toJSON(), b.style.transform]));
  for (let k = 0; k < 40 && (await m.state()).phase !== 'course'; k++) await W(150);
  await W(600);
  const msgs = await M(() => window.__msgs);
  const ordre = msgs.filter((x) => /num/.test(x)).map((x) => x.split('|')[1]);
  check(ordre.join() === '3,2,1' && msgs.some((x) => /good/.test(x) && /Partez/.test(x)), 'téléphone : compte à rebours 3, 2, 1, puis « Partez ! »', msgs);
  // Chrono et point de passage dans la pastille, sons du radeau prêts (sans musique : un seul téléphone en joue).
  await W(1200);
  const pastille = await m.at('B').locator('.mt-chip-t small').innerText();
  check(/^0:0[1-9] · Point 0 \/ 3$/.test(pastille.trim()), 'pastille : chrono et point de passage', pastille);
  const sonsB = await M(() => window.__h.views.B.course().sons);
  check(sonsB && !sonsB.musique, 'sons : ceux de son radeau, sans musique', sonsB);
  // « Péter » maintenu (toute la moitié droite répond : ici tout en haut, loin du bouton rond) : la jauge du
  // téléphone suit les fesses, puis « Bloqué ! ».
  const pz = await m.at('B').locator('.mt-droite').boundingBox();
  await m.page.mouse.move(pz.x + pz.width * 0.3, pz.y + pz.height * 0.15); await m.page.mouse.down(); await W(1600);
  const inB = await M(() => window.__h.s.input.B);
  const k1 = Number(await m.at('B').locator('.mt-bouton').evaluate((e) => e.style.getPropertyValue('--mt-k')));
  check(inB.p && inB.n === 1 && k1 > 0.2 && k1 < 0.8, 'bouton « Péter » maintenu (n\'importe où à droite) : la jauge monte sur le téléphone', { inB, k1 });
  check(await m.at('B').locator('.mt-bouton.appui').count() === 1, 'bouton « Péter » : enfoncé pendant l\'appui');
  await W(2200);
  check(await m.at('B').locator('.mt-bouton.bloque').count() === 1 && /Bloqué/.test(await m.at('B').locator('.mt-bouton-t').innerText()), 'fesses toutes rouges : « Bloqué ! »');
  await m.page.mouse.up(); await W(300);
  check(!(await M(() => window.__h.s.input.B.p)), 'bouton lâché : il ne pète plus');
  // Prédiction du joueur (téléphone qui n'est pas l'hôte) : l'hôte accuse les commandes de Bob dans son flux, Bob dessine son radeau
  // tout de suite (et les obstacles au temps où ses commandes agiront) ; l'hôte, lui, lit sa partie : rien à prédire.
  const pre = await M(() => { const vb = window.__h.views.B.course(), va = window.__h.views.A.course(); return { b: vb.prediction, a: va.prediction, vuB: vb.vu, trB: vb.lecteur.t, pkB: window.__h.fluxDernier.B, pkC: window.__h.fluxDernier.C }; });
  check(pre.pkB.a && Number.isFinite(pre.pkB.a.q) && pre.pkB.a.d >= 0 && pre.pkB.a.d < 5 && !pre.pkC.a, 'hôte : le flux de Bob porte l\'accusé de ses commandes (q, d) ; Chloé, qui n\'a rien envoyé, n\'en a pas', [pre.pkB.a, pre.pkC.a]);
  check(pre.b.actif && pre.b.ackVu && pre.b.utile && pre.b.recalages > 5 && pre.b.sauts === 0, 'Bob : son radeau est prédit (recalages à chaque paquet, aucun saut)', pre.b);
  check(pre.vuB.t - pre.trB > 0.03, `Bob : les obstacles sont dessinés au temps où ses commandes agiront, en avance sur le lecteur (+${((pre.vuB.t - pre.trB) * 1000).toFixed(0)} ms)`, [pre.vuB.t, pre.trB]);
  check(!pre.a.utile && pre.a.recus === 0, 'l\'hôte (Alice) ne prédit rien : il lit sa partie', pre.a);
  // Interrupteur de secours : prédiction coupée = on dessine le lecteur, comme avant.
  await M(() => { window.__prediction = false; }); await W(500);
  const sans = await M(() => { const vb = window.__h.views.B.course(); return { vu: vb.vu.t, tr: vb.lecteur.t }; });
  await M(() => { delete window.__prediction; }); await W(500);
  const avec = await M(() => { const vb = window.__h.views.B.course(); return { vu: vb.vu.t, tr: vb.lecteur.t }; });
  check(Math.abs(sans.vu - sans.tr) < 0.05 && avec.vu - avec.tr > 0.03, 'interrupteur : prédiction coupée → le lecteur (temps du monde retardé) ; remise → la prédiction reprend', [sans, avec]);
  // À la verticale : « Tourne ton téléphone » couvre la manette, et ce qu'on tenait est relâché.
  await m.page.mouse.move(pz.x + pz.width * 0.5, pz.y + pz.height * 0.5); await m.page.mouse.down(); await W(300);
  const tenu = await M(() => window.__h.s.input.B.p);
  await m.page.setViewportSize({ width: 700, height: 1000 }); await W(400);
  const tourne = await m.at('B').locator('.mt-tourne').isVisible();
  const lache = !(await M(() => window.__h.s.input.B.p));
  await m.page.mouse.up();
  await m.page.setViewportSize({ width: 1200, height: 900 }); await W(400);
  check(tenu && tourne && lache && /Tourne ton téléphone/.test(await m.at('B').locator('.mt-tourne').innerText().catch(() => 'Tourne ton téléphone')), 'à la verticale : « Tourne ton téléphone », commandes relâchées', { tenu, tourne, lache });
  check(!(await m.at('B').locator('.mt-tourne').isVisible()), 'à l\'horizontale : la manette revient');
  // Clavier (ordinateur) : flèche droite = glisser à droite.
  await m.page.keyboard.down('ArrowRight'); await W(200);
  const kx = await M(() => window.__h.s.input.A.x);
  const bouleK = await m.at('A').locator('.mt-boule').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
  await m.page.keyboard.up('ArrowRight'); await W(200);
  check(kx === 1 && await M(() => window.__h.s.input.A.x) === 0, 'clavier : flèche droite tenue puis lâchée', kx);
  check(bouleK > 10, 'clavier : la boule du joystick part à droite avec la flèche', bouleK);
  // Mobile : pas de touches du clavier écrites ; les commandes tactiles sont masquées sur PC (vérifié dans tvm ci-dessous).
  const touches = await m.at('A').locator('.mt-touches').evaluateAll((l) => l.map((e) => getComputedStyle(e).display !== 'none' ? e.innerText.replace(/\s+/g, ' ').trim() : ''));
  check(touches.join('') === '', 'pas de touches du clavier écrites sur les commandes', touches);
  // Éclatement vu par Bob (prédit) : l'hôte fait éclater son radeau sur une bouée ; Bob le voit éclater (celui de l'hôte, jamais le sien),
  // sans erreur, puis le radeau revient au départ et la prédiction reprend.
  const cb = await M(async () => {
    const K = await import('/js/radeaux-core.js');
    const c = K.course(), l = window.__h.s.world.lanes[1], o = c.obstacles.find((x) => x.type === 'bouee');
    Object.assign(l, { x: o.x, z: o.z, vx: 0, vz: 0, idx: c.chemin.localiser(o.x, o.z, 0, 400, {}).indice });
    return { x: o.x, z: o.z };
  });
  let vBoom = null;
  for (let k = 0; k < 30 && !(vBoom && vBoom.p.hote); k++) { await W(100); vBoom = await M(() => ({ p: window.__h.views.B.course().prediction, img: window.__h.views.B.course().vu.images })); }
  check(vBoom && vBoom.p.hote && (await M(() => window.__h.s.world.lanes[1].morts)) >= 1, 'Bob voit éclater son radeau (l\'éclatement de l\'hôte, dessiné)', vBoom);
  await W(300);
  const img1 = await M(() => window.__h.views.B.course().vu.images); await W(300);
  check(await M(() => window.__h.views.B.course().vu.images) > img1, 'l\'éclatement se dessine image après image, sans erreur');
  for (let k = 0; k < 40 && (await M(() => window.__h.s.world.lanes[1].boom)); k++) await W(100);
  await W(500);
  const apresBoom = await M(() => ({ p: window.__h.views.B.course().prediction, s: window.__h.s.world.lanes[1].s, vu: window.__h.views.B.course().vu.s }));
  check(!apresBoom.p.hote && apresBoom.p.utile && Math.abs(apresBoom.vu - apresBoom.s) < 1 && apresBoom.s < 12, 'après l\'éclatement : le radeau est revenu au départ chez Bob comme chez l\'hôte, la prédiction reprend', apresBoom);
  // Fin de la course.
  await M(async () => {
    const K = await import('/js/radeaux-core.js');
    const c = K.course(), l = window.__h.s.world.lanes[1], p = c.chemin.a(c.arrivee - 1.2, 0, {});
    Object.assign(l, { x: p.x, z: p.z, vx: p.tx * 3, vz: p.tz * 3, idx: p.i, cp: 3 });
  });
  await W(1200);
  check(/Arrivés 1re/.test(await m.txt('B')) && /1re place/.test(await m.txt('B')), 'Bob : « Arrivés 1re en … », « 1re place » dans la pastille', await m.txt('B'));
  await W(600);
  const apres = await M(() => ({ b: window.__h.views.B.course(), pk: window.__h.fluxDernier.B }));
  check(apres.b.piste.cols.length === 2 && apres.pk.m.l.every((x) => x.length === 14), 'arrivé : Bob voit toutes les colonnes (toutes les lignes en entier)', [apres.b.piste.cols, apres.pk.m.l.map((x) => x.length)]);
  check(/fin dans \d+ s/.test(await m.at('B').locator('.mt-chip-t small').innerText()) && /Fin dans \d+ s/.test(await m.at('A').locator('.mt-centre').innerText()),
    'arrivé : « fin dans … s » dans la pastille de Bob, « Fin dans … s » au milieu chez Alice (pas encore arrivée)', [await m.at('B').locator('.mt-chip-t small').innerText(), await m.at('A').locator('.mt-centre').innerText()]);
  // David n'est plus dans une équipe (comme un joueur arrivé pendant la course) : il regarde toutes les colonnes.
  await M(() => { const s = window.__h.s; s.equipes = s.equipes.map((e) => e.filter((p) => p !== 'D')); window.__h.push(); });
  await W(800);
  const spectD = await M(() => window.__h.views.D.course());
  check(await m.at('D').locator('.rdx-spect').isVisible() && spectD.spect && spectD.spect.cols.length === 2 && /Tu joueras à la prochaine course/.test(await m.txt('D')) && !/télé/.test(await m.txt('D')),
    'spectateur : toutes les colonnes dans la page (pas de « Regarde la télé »)', [spectD.spect, await m.txt('D')]);
  if (process.env.SHOTS) await m.page.screenshot({ path: require('path').join(__dirname, '..', 'out', 'radeaux-telephones.png') });
  await M(() => { window.__h.s.limit = window.__h.s.world.t; });
  for (let k = 0; k < 30 && (await m.state()).phase !== 'end'; k++) await W(150);
  await W(500);
  check(/Fin de la course/.test(await m.txt('A')) && /HOSTBAR/.test(await m.txt('A')), 'fin : podium des équipes et boutons du chef', await m.txt('A'));
  check(await m.page.locator('.mt:not(.hidden)').count() === 0 && !(await m.page.evaluate(() => document.documentElement.classList.contains('manette-on'))), 'fin : la manette disparaît, la page défile de nouveau');
  const keep = await M(() => window.__h.s.st.equipes);
  check(JSON.stringify(keep) === JSON.stringify(parti) && parti.length === 2, 'équipes gardées pour « Rejouer »', [keep, parti]);
  const st2 = await m.state();
  check(!st2.log.length, 'aucune erreur du jeu (téléphones)', st2.log);
  check(!m.errors.length, 'aucune erreur JS (téléphones)', m.errors);
  await m.browser.close();

  // ---------- 3 bis. Un autre parcours, choisi sur le téléphone du chef, puis « Au hasard » ----------
  const p = await mp('/js/online/radeaux.js', 'radeauxOnline', {}, 2, { isMobile: true, hasTouch: true });
  await W(400);
  check(await p.at('A').locator('button.rdx-carte').count() === 1 && await p.at('B').locator('button.rdx-carte').count() === 0 && /Le canyon/.test(await p.txt('B')), 'parcours : le chef a la carte du parcours choisi (« Changer »), les autres la voient sans pouvoir la toucher', await p.txt('B'));
  await p.at('A').locator('button.rdx-carte').click(); await W(300);
  const liste = await p.get(() => { const m = document.querySelector('.modal'), c = [...m.querySelectorAll('.rdx-carte')]; return { n: c.length, plans: m.querySelectorAll('.rdx-plan svg').length, on: c.filter((x) => x.classList.contains('on')).map((x) => x.dataset.id), large: m.scrollWidth <= m.clientWidth, coupe: c.filter((x) => [...x.querySelectorAll('b, small')].some((y) => y.scrollWidth > y.clientWidth + 1)).map((x) => x.dataset.id) }; });
  check(liste.n === 17 && liste.plans === 17 && liste.on.join() === 'canyon' && liste.large && !liste.coupe.length, 'parcours : la fenêtre montre les 16 parcours et « Au hasard », avec leur plan, rien de coupé', liste);
  await p.page.locator('.modal').getByRole('radio', { name: /La banquise/ }).click(); await W(200);
  check(await p.page.locator('.modal').count() === 0, 'parcours : la fenêtre se ferme quand on choisit');
  check(/La banquise/.test(await p.txt('B')) && await p.at('A').locator('.rdx-carte.on').getAttribute('data-id') === 'banquise', 'parcours : le chef touche La banquise, Bob la voit', await p.txt('B'));
  await p.at('A').getByRole('button', { name: "C'est parti !" }).click(); await W(400);
  check(/Prépare-toi.*La banquise/.test(await p.txt('B')), 'départ : le nom du parcours sur la manette', await p.txt('B'));
  for (let k = 0; k < 40 && (await p.state()).phase !== 'course'; k++) await W(150);
  await W(700);
  const glace = await p.get(() => ({ w: window.__h.s.world.parcours, m: window.__h.fluxDernier.B.m.p, a: window.__h.views.A.course().piste, b: window.__h.views.B.course().piste, garde: [window.__h.s.st.parcours, window.__h.s.st.avant] }));
  check(glace.w === 'banquise' && glace.m === 'banquise' && glace.a.parcours === 'banquise' && glace.b.parcours === 'banquise', 'La banquise : la même course chez l\'hôte, dans le flux et sur les deux téléphones', [glace.w, glace.m, glace.a.parcours, glace.b.parcours]);
  check(glace.garde.join() === 'banquise,banquise', 'parcours gardé pour « Rejouer »', glace.garde);
  if (process.env.SHOTS) await p.page.screenshot({ path: require('path').join(__dirname, '..', 'out', 'radeaux-banquise.png') });
  const hasard = await p.get(async () => {
    const { radeauxOnline: G } = await import('/js/online/radeaux.js');
    const room = { host: 'A', players: [{ pid: 'A', name: 'A', score: 0, on: true }], game: { settings: {} } }, vus = []; let st = { parcours: 'hasard' };
    for (let i = 0; i < 12; i++) { const s = G.init(room, st); const avant = G.view(room, s, 'A'); G.action(room, s, 'A', { type: 'go' }); vus.push([avant.choix, avant.parcours, s.world.parcours]); st = JSON.parse(JSON.stringify(room.game.settings)); }
    return vus;
  });
  check(hasard.every(([c, avant, x], i) => c === 'hasard' && avant === null && x && (!i || x !== hasard[i - 1][2])), '« Au hasard » : inconnu avant le départ, gardé pour « Rejouer », jamais deux fois de suite le même', hasard);
  check(!p.errors.length && !(await p.state()).log.length, 'parcours : aucune erreur', [p.errors, (await p.state()).log]);
  await p.browser.close();

  // ---------- 4. Les téléphones en TV Mode : de simples manettes ----------
  const tvm = await mp('/js/online/radeaux.js', 'radeauxOnline', {}, 2);
  await tvm.get(() => { window.__h.room.tvHost = true; window.__h.push(); });
  await W(300);
  await tvm.at('A').getByRole('button', { name: "C'est parti !" }).click(); await W(1500);
  const enTv = await tvm.get(() => ({ flux: { ...window.__h.flux }, b: window.__h.views.B.course(), enLigne: document.querySelectorAll('.mt.rdx-en-ligne').length }));
  check(!Object.keys(enTv.flux).length && !enTv.enLigne && !enTv.b.piste.cols.length && !enTv.b.lecteur.paquets && /Prépare-toi|Point 0/.test(await tvm.txt('B')),
    'TV Mode : aucun flux, rien de dessiné sur les téléphones (on regarde la télé)', enTv);
  check(!tvm.errors.length && !(await tvm.state()).log.length, 'TV Mode : aucune erreur', tvm.errors);
  await tvm.browser.close();
});
