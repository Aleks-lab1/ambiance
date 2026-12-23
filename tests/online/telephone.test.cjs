// Téléphone dessiné en ligne (js/online/telephone.js + planche js/canvas.js) avec 3 joueurs simulés :
// écrire, dessiner à la souris avec les outils (annuler, refaire, formes, remplir, pipette, plein écran),
// écran d'attente (pastilles, « Plus que… », « Part chez… »), dessin rejoué trait par trait chez celui qui devine,
// révélation (étapes gardées, la nouvelle seule animée), réactions qui s'envolent chez tous, image de la chaîne,
// défis (éclair, une couleur, un seul trait, à l'aveugle, miroir, gros pinceau), envois refusés,
// envoi qui glisse jusqu'à la pastille du joueur suivant, idées par thèmes (bouton « Une idée », choix du chef).
const fs = require('fs');
const { mp } = require('../lib/mp.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const P = ['A', 'B', 'C'];
const NAMES = { A: 'Alice', B: 'Bob', C: 'Chloé' };

// Points encrés (pas blancs) d'un canvas de la vue d'un joueur.
const ink = (t, pid, sel = '.tel-draw canvas.board') => t.page.evaluate(([pid, sel]) => {
  const c = document.querySelector('#v-' + pid + ' ' + sel);
  if (!c) return -1;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++;
  return n;
}, [pid, sel]);
// Points encrés dans une moitié (gauche / droite) du canvas.
const inkHalf = (t, pid, right) => t.page.evaluate(([pid, right]) => {
  const c = document.querySelector('#v-' + pid + ' .tel-draw canvas.board');
  const x0 = right ? c.width / 2 : 0;
  const d = c.getContext('2d').getImageData(x0, 0, c.width / 2, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++;
  return n;
}, [pid, right]);
// Trait à la souris : points en fractions de la planche (0…1).
async function stroke(t, pid, pts) {
  const b = await t.at(pid).locator('.tel-draw canvas.board').boundingBox();
  const at = ([x, y]) => [b.x + x * b.width, b.y + y * b.height];
  await t.page.mouse.move(...at(pts[0]));
  await t.page.mouse.down();
  for (const p of pts.slice(1)) await t.page.mouse.move(...at(p), { steps: 6 });
  await t.page.mouse.up();
  await W(60);
}
const tap = async (t, pid, x, y) => stroke(t, pid, [[x, y]]);
const tool = (t, pid, name) => t.at(pid).getByRole('button', { name, exact: true }).click();
const step = () => (window.__h.s.phase === 'reveal' ? `${window.__h.s.rc}:${window.__h.s.rs}` : window.__h.s.phase);

run(async () => {
  let t = await mp('/js/online/telephone.js', 'default', { defis: 'non', drawTime: 60, writeTime: 30 }, 3);
  await t.page.evaluate(() => { window.__noShare = true; delete Navigator.prototype.canShare; delete Navigator.prototype.share; });
  const plan = await t.get(() => window.__h.s.plan);
  const senderOf = (pid, r) => { const c = plan[r].indexOf(pid); return plan[r - 1][c]; };

  console.log('Manche 1 : écrire');
  check(await t.at('A').locator('input.input').count() === 1 && /1\/3 .*Écris une phrase/.test(await t.txt('A')), 'chacun a un champ pour écrire sa phrase', await t.txt('A'));
  const phrases = { A: 'Un chat qui fait du ski', B: 'Une girafe au cinéma', C: 'Un robot qui pleure' };
  check(await t.at('A').locator('.tel-theme').count() === 0, 'thème « Tout mélanger » : pas de ligne « Idées : … »');
  await t.at('A').locator('input.input').fill(phrases.A);
  await t.at('A').getByRole('button', { name: 'Envoyer', exact: true }).click();
  // La phrase envoyée glisse vers l'attente (sans révéler de destinataire).
  const flyA = await t.page.evaluate(() => {
    const gh = document.querySelector('.tel-ghost');
    return gh && { text: gh.textContent, anims: gh.getAnimations().length };
  });
  check(flyA && flyA.text.includes('Un chat qui fait du ski') && flyA.anims === 1, 'envoi : la phrase part en glissant', flyA);
  await W(1000);
  const gotA = await t.page.evaluate(() => ({
    ghosts: document.querySelectorAll('.tel-ghost').length,
    chipGot: document.querySelectorAll('#v-A .tel-chip.got').length,
    heroGot: document.querySelectorAll('#v-A .tel-wait .hero-emo.got').length,
  }));
  check(gotA.ghosts === 0 && gotA.chipGot === 0 && gotA.heroGot === 1, 'elle arrive dans l\'attente sans révéler la pastille d\'un joueur', gotA);
  const waitA = await t.txt('A');
  check(/C'est envoyé/.test(waitA) && !waitA.includes('Part chez') && /au hasard/.test(waitA), 'attente : destination secrète (aucun nom de destinataire)', waitA);
  check(await t.at('A').locator('.tel-chip').count() === 3 && await t.at('A').locator('.tel-chip.done').count() === 1, 'attente : 3 pastilles, celle d\'Alice en vert');
  check(/Plus que (Bob et Chloé|Chloé et Bob)/.test(waitA), 'attente : « Plus que Bob et Chloé… »', waitA);
  check(waitA.includes(phrases.A), 'attente : la phrase envoyée est rappelée');
  await t.at('B').locator('input.input').fill(phrases.B);
  await t.at('B').locator('input.input').press('Enter');
  await W(200);
  check(/Plus que Chloé/.test(await t.txt('A')) && await t.at('A').locator('.tel-chip.done').count() === 2, 'la pastille de Bob passe au vert chez Alice, « Plus que Chloé… »', await t.txt('A'));
  await t.at('C').locator('input.input').fill(phrases.C);
  await t.at('C').getByRole('button', { name: 'Envoyer', exact: true }).click();
  await W(400);

  console.log('Manche 2 : dessiner');
  check(await t.get(() => window.__h.s.round) === 1, 'tout le monde a écrit : manche de dessin');
  for (const p of P) {
    const prev = senderOf(p, 1);
    const txt = await t.txt(p);
    check(txt.includes(phrases[prev]) && !txt.includes(NAMES[prev]) && await t.at(p).locator('.tel-draw canvas.board').count() === 1, `${NAMES[p]} dessine la phrase anonyme reçue`);
  }
  const missing = [];
  for (const n of ['Crayon', 'Gomme', 'Remplir', 'Pipette', 'Formes', 'Zoom', 'Annuler', 'Refaire', 'Feutre', 'Plume', 'Bombe', 'Néon', 'Miroir', 'Tout effacer', 'Agrandir']) {
    if (await t.at('A').getByRole('button', { name: n, exact: true }).count() !== 1) missing.push(n);
  }
  for (const n of ['Taille', 'Opacité']) if (await t.at('A').getByRole('slider', { name: n }).count() !== 1) missing.push(n);
  check(!missing.length, 'tous les outils sont là (6 outils, annuler / refaire, 4 pinceaux, miroir, tout effacer, agrandir, taille, opacité)', missing);
  const fitsRow = await t.at('A').locator('.tool-main, .tool-sub').evaluateAll((els) => els.every((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().height < 60));
  check(fitsRow, 'barre d\'outils : chaque rangée tient sur une ligne');
  check(await t.at('A').locator('.tool-colors .swatch:not(.swatch-any)').count() === 24 && await t.at('A').locator('.swatch-any input[type=color]').count() === 1, '24 couleurs + toutes les couleurs (sélecteur)');
  check(await t.at('A').getByRole('button', { name: 'Annuler', exact: true }).isDisabled(), 'rien à annuler au départ');
  await stroke(t, 'A', [[0.1, 0.2], [0.4, 0.25], [0.45, 0.5]]);
  const i1 = await ink(t, 'A');
  check(i1 > 50, 'un trait à la souris se dessine', i1);
  await tool(t, 'A', 'Annuler'); await W(100);
  check(await ink(t, 'A') === 0, 'Annuler efface le trait');
  await tool(t, 'A', 'Refaire'); await W(100);
  check(Math.abs(await ink(t, 'A') - i1) < i1 * 0.05, 'Refaire le remet', [await ink(t, 'A'), i1]);
  await t.page.keyboard.press('Control+z'); await W(100);
  check(await ink(t, 'A') === 0, 'Ctrl+Z annule aussi');
  await t.page.keyboard.press('Control+Shift+z'); await W(100);
  check(await ink(t, 'A') > 50, 'Ctrl+Maj+Z refait');
  // Couleur, calligraphie, forme pleine, remplissage, pipette.
  await t.at('A').getByRole('button', { name: 'Couleur #e53935' }).click();
  await tool(t, 'A', 'Plume');
  await stroke(t, 'A', [[0.6, 0.1], [0.9, 0.3]]);
  await tool(t, 'A', 'Formes'); await tool(t, 'A', 'Rectangle'); await tool(t, 'A', 'Contour');
  check(await t.at('A').getByRole('button', { name: 'Pleine', exact: true }).count() === 1, 'forme : bascule contour → pleine');
  await t.at('A').getByRole('button', { name: 'Couleur #1e63d6' }).click();
  await tool(t, 'A', 'Formes');
  await stroke(t, 'A', [[0.55, 0.6], [0.85, 0.9]]);
  await tool(t, 'A', 'Ellipse');
  await stroke(t, 'A', [[0.1, 0.65], [0.3, 0.9]]);
  await t.at('A').getByRole('button', { name: 'Couleur #ffd23f' }).click();
  await tool(t, 'A', 'Remplir');
  await tap(t, 'A', 0.5, 0.03);
  await tool(t, 'A', 'Pipette');
  check((await t.txt('A')).includes('Touche le dessin'), 'pipette : consigne affichée');
  await tap(t, 'A', 0.7, 0.75); await W(100);
  const cur = await t.at('A').locator('.tool-current').evaluate((e) => getComputedStyle(e).backgroundColor);
  check(cur === 'rgb(30, 99, 214)', 'la pipette prend le bleu du rectangle', cur);
  check(await t.at('A').getByRole('button', { name: 'Remplir', exact: true }).getAttribute('aria-pressed') === 'true', 'après la pipette, retour à l\'outil d\'avant (Remplir)');
  // Plein écran.
  const small = (await t.at('A').locator('.tel-draw canvas.board').boundingBox()).width;
  await tool(t, 'A', 'Agrandir'); await W(200);
  const big = await t.at('A').locator('.tel-draw canvas.board').boundingBox();
  check(await t.at('A').locator('.tel-draw.draw-full').count() === 1 && await t.page.evaluate(() => document.documentElement.classList.contains('drawing-full')), 'Agrandir : la zone de dessin passe en plein écran');
  check(big.width > small * 1.5 && big.y + big.height <= 900 + 1, 'plein écran : la planche est bien plus grande et tient dans l\'écran', [small, big]);
  await stroke(t, 'A', [[0.3, 0.4], [0.5, 0.45]]);
  await tool(t, 'A', 'Réduire'); await W(200);
  check(await t.at('A').locator('.tel-draw.draw-full').count() === 0 && !(await t.page.evaluate(() => document.documentElement.classList.contains('drawing-full'))), 'Réduire : retour à la normale');
  // Zoom (molette) puis 100 %.
  const cv = t.at('A').locator('.tel-draw canvas.board');
  const bb = await cv.boundingBox();
  await t.page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await t.page.mouse.wheel(0, -400); await W(150);
  check(await t.at('A').locator('.board-wrap.zoomed').count() === 1 && await t.at('A').locator('.board-zoom:not(.hidden)').count() === 1, 'molette : zoom, pastille « 100 % » visible');
  await t.at('A').locator('.board-zoom').click(); await W(100);
  check(await t.at('A').locator('.board-wrap.zoomed').count() === 0, 'la pastille ramène à 100 %');

  await t.at('A').getByRole('button', { name: 'Envoyer mon dessin' }).click();
  const flyD = await t.page.evaluate(() => {
    const c = document.querySelector('.tel-ghost.draw canvas');
    if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++;
    return n;
  });
  check(flyD > 500, 'envoi : le dessin part en glissant vers l\'attente', flyD);
  await W(200);
  const logA = await t.get(() => { const s = window.__h.s; return s.chains.map((c) => c.items[1]).find((it) => it && it.by === 'A').content; });
  const kinds = logA.map((e) => e.k + (e.t || '') + (e.b || '') + (e.fl ? 'P' : ''));
  check(Array.isArray(logA) && ['s', 'scal', 'hrP', 'heP', 'f', 's'].every((k) => kinds.includes(k)), 'le dessin part en traits (journal) : trait, calligraphie, rectangle et ellipse pleins, remplissage', kinds);
  check(JSON.stringify(logA).length < 20000, 'journal compact', JSON.stringify(logA).length);
  check(await t.at('A').locator('.tel-mine canvas').count() === 1 && await ink(t, 'A', '.tel-mine canvas') > 500, 'attente : « Ton dessin » est affiché');
  // Bob dessine ; Chloé ne dessine rien et le chef passe.
  await t.at('B').getByRole('button', { name: 'Couleur #43a047' }).click();
  await tool(t, 'B', 'Bombe');
  await stroke(t, 'B', [[0.2, 0.2], [0.8, 0.3], [0.5, 0.8]]);
  await tool(t, 'B', 'Néon');
  await stroke(t, 'B', [[0.1, 0.9], [0.9, 0.9]]);
  await t.at('B').getByRole('button', { name: 'Envoyer mon dessin' }).click();
  await W(200);
  await t.at('A').getByRole('button', { name: /Passer à la manche suivante/ }).click();
  await W(120);

  console.log('Manche 3 : deviner');
  check(await t.get(() => window.__h.s.round) === 2, 'le chef passe : manche pour deviner');
  const drewFor = (p) => senderOf(p, 2);
  const early = {};
  for (const p of P) early[p] = await ink(t, p, '.board-wrap canvas.board');
  await W(4600);
  let guessP = null, lateInk = 0;
  for (const p of P) {
    const from = drewFor(p);
    const txt = await t.txt(p);
    check(!txt.includes(NAMES[from]), `${NAMES[p]} : ne sait pas de qui vient le dessin`);
    if (from === 'C') { check(txt.includes('rien dessiné'), `${NAMES[p]} : « n'a rien dessiné » (Chloé n'a pas dessiné)`); continue; }
    const late = await ink(t, p, '.board-wrap canvas.board');
    check(late > 300 && early[p] < late * 0.9, `${NAMES[p]} : le dessin reçu se retrace trait par trait`, [early[p], late]);
    check(await t.at(p).getByRole('button', { name: 'Revoir le dessin' }).count() === 1, `${NAMES[p]} : bouton « Revoir le dessin »`);
    guessP = p; lateInk = late;
  }
  await t.at(guessP).getByRole('button', { name: 'Revoir le dessin' }).click();
  await W(120);
  const again = await ink(t, guessP, '.board-wrap canvas.board');
  check(again < lateInk * 0.9, 'Revoir le dessin : il se retrace depuis le début', [again, lateInk]);
  for (const p of P) { await t.at(p).locator('input.input').fill('Ma réponse de ' + NAMES[p]); await t.at(p).locator('input.input').press('Enter'); await W(100); }
  await W(400);

  console.log('Révélation');
  check((await t.state()).phase === 'reveal', 'tout le monde a deviné : révélation', (await t.state()).phase);
  const owner0 = await t.get(() => window.__h.s.chains[0].owner);
  check((await t.txt('B')).includes('Chaîne de ' + NAMES[owner0]) && (await t.txt('B')).includes('Le chef dévoile'), 'les autres suivent la chaîne en direct');
  check(await t.at('B').locator('.tel-step .tel-tete svg.perso').count() === 1, 'chaque étape dévoilée montre le personnage de son auteur');
  check(await t.at('A').getByRole('button', { name: /Étape suivante/ }).count() === 1 && await t.at('B').getByRole('button', { name: /Étape suivante/ }).count() === 0, 'seul le chef avance');
  await W(1800);
  check((await t.txt('C')).includes(phrases[owner0]), 'étape 1 : la phrase de départ s\'écrit');
  await t.page.evaluate(() => document.querySelectorAll('.tel-step').forEach((e) => { e.dataset.keep = '1'; }));
  await t.at('A').getByRole('button', { name: /Étape suivante/ }).click();
  await W(300);
  for (const p of P) check(await t.at(p).locator('.tel-step').count() === 2 && await t.at(p).locator('.tel-step[data-keep]').count() === 1, `${NAMES[p]} : l'étape 1 est gardée (pas refaite), la 2e s'ajoute`);
  const drew0 = await t.get(() => window.__h.s.chains[0].items[1]);
  if (drew0 && Array.isArray(drew0.content) && drew0.content.length) {
    const a = await ink(t, 'B', '.tel-step:last-child canvas.board');
    await W(4500);
    const b = await ink(t, 'B', '.tel-step:last-child canvas.board');
    check(a < b * 0.9 && b > 300, 'révélation : le dessin se retrace sous les yeux de tous', [a, b]);
  } else check((await t.txt('B')).includes('rien dessiné'), 'révélation : dessin vide annoncé');
  check(await t.at('A').locator('.tel-save:not(.hidden)').count() === 0, 'pas encore de bouton « Enregistrer » au milieu de la chaîne');

  console.log('Réactions');
  const pushes = await t.page.evaluate(() => { const H = window.__h; let n = 0; const old = H.views.A.update; H.views.A.update = (...x) => { n++; return old(...x); }; window.__n = () => n; return 0; });
  await t.at('B').locator('.tel-react').nth(0).click();
  await t.at('C').locator('.tel-react').nth(2).click();
  await W(150);
  check(await t.at('A').locator('.tel-fly .tel-r').count() === 2, 'les réactions de Bob et Chloé s\'envolent chez Alice', await t.at('A').locator('.tel-fly .tel-r').count());
  check((await t.at('A').locator('.tel-fly').innerText()).includes('Bob'), 'chaque réaction porte le prénom de son auteur');
  check(await t.at('B').locator('.tel-fly .tel-r').count() === 2, 'Bob voit la sienne et celle de Chloé');
  check(await t.page.evaluate(() => window.__n()) === pushes, 'une réaction ne renvoie pas l\'écran (les dessins ne repartent pas)');
  for (let k = 0; k < 6; k++) await t.at('B').locator('.tel-react').nth(1).click();
  await W(100);
  check(await t.at('A').locator('.tel-fly .tel-r').count() < 8, 'les réactions en rafale sont freinées', await t.at('A').locator('.tel-fly .tel-r').count());
  await W(2500);
  check(await t.at('A').locator('.tel-fly .tel-r').count() === 0, 'les réactions disparaissent après leur envol');

  console.log('Fin de chaîne : image à enregistrer');
  await t.at('A').getByRole('button', { name: /Étape suivante/ }).click();
  await W(300);
  check(await t.at('A').getByRole('button', { name: /Chaîne suivante/ }).count() === 1, 'dernière étape : « Chaîne suivante »');
  check(await t.at('C').locator('.tel-save:not(.hidden)').count() === 1, 'bouton « Enregistrer la chaîne » chez tous à la fin de la chaîne');
  const [dl] = await Promise.all([t.page.waitForEvent('download', { timeout: 8000 }), t.at('C').locator('.tel-save').click()]);
  const file = await dl.path();
  const buf = fs.readFileSync(file);
  const isPng = buf.slice(1, 4).toString() === 'PNG';
  const wpx = buf.readUInt32BE(16), hpx = buf.readUInt32BE(20);
  // Chloé n'a rien dessiné : si c'était le dessin de cette chaîne (ordre tiré au hasard), l'image n'a que du texte.
  const drawn = await t.get(() => { const it = window.__h.s.chains[window.__h.s.rc].items[1]; return !!(it && Array.isArray(it.content) && it.content.length); });
  check(isPng && /^chaine-de-.+\.png$/.test(dl.suggestedFilename()) && wpx === 900 && hpx > (drawn ? 900 : 500), 'image PNG de la chaîne (900 px de large, toutes les étapes)', [dl.suggestedFilename(), wpx, hpx, drawn]);
  await t.at('A').getByRole('button', { name: /Chaîne suivante/ }).click();
  await W(400);
  check(await t.at('B').locator('.tel-step').count() === 1 && (await t.txt('B')).includes('2/3'), 'chaîne suivante : on repart d\'une page blanche');
  // Jusqu'à la fin.
  for (let k = 0; k < 20 && (await t.state()).phase !== 'end'; k++) {
    await t.at('A').locator('.tel-foot .btn-primary').click();
    await W(150);
  }
  check((await t.state()).phase === 'end', 'fin après les 3 chaînes');
  await W(300);
  check(await t.at('B').locator('.tel-recap').count() === 3 && await t.at('B').locator('.tel-save-btn').count() === 3 && (await t.txt('A')).includes('HOSTBAR'), 'fin : 3 chaînes affichées avec enregistrement et boutons du chef');
  check(await t.at('B').locator('.tel-recap .tel-perso svg.perso').count() === 9 && await t.at('B').locator('.tel-recap .tel-node-name').count() === 9, 'fin : chaque chaîne affiche les noms et personnages de tous les participants');
  check(!(await t.txt('A')).includes('Vote') && await t.at('A').locator('.podium').count() === 0, 'pas de vote ni de podium (demande de l\'utilisateur)');

  console.log('Envois refusés');
  const bad = await t.page.evaluate(() => {
    const { G, room } = window.__h;
    const s = G.init(room, { ...G.defaults, defis: 'non' }, window.__h.api);
    for (const p of s.order) G.action(room, s, p, { type: 'submit', round: 0, content: 'x' }, window.__h.api);
    const p = s.order[0];
    const r = [
      G.action(room, s, p, { type: 'submit', round: 1, content: [{ k: 's', id: 1, c: 'red', w: 5, p: [0, 0] }] }, window.__h.api),
      G.action(room, s, p, { type: 'submit', round: 1, content: [{ k: 's', id: 1, c: '#000000', w: 5, p: new Array(50000).fill(1) }] }, window.__h.api),
      G.action(room, s, p, { type: 'submit', round: 1, content: 'javascript:alert(1)' }, window.__h.api),
      G.action(room, s, p, { type: 'submit', round: 0, content: 'trop tard' }, window.__h.api),
      G.action(room, s, p, { type: 'react', r: 'feu' }, window.__h.api),
    ];
    const ok = G.action(room, s, p, { type: 'submit', round: 1, content: [{ k: 's', id: 1, c: '#000000', w: 5, p: [0, 0, 10, 10], evil: '<img>' }] }, window.__h.api);
    const it = s.chains.find((c) => c.items[1]).items[1];
    return { r, ok, stored: JSON.stringify(it.content) };
  });
  check(bad.r.every((x) => x === false), 'refusés : couleur invalide, dessin trop gros, faux lien, mauvaise manche, réaction hors révélation', bad.r);
  check(bad.ok && !bad.stored.includes('evil'), 'dessin accepté et nettoyé (champs inconnus retirés)', bad.stored);
  const st = await t.state();
  check(!st.log.length && !t.errors.length, 'partie : aucune erreur', [st.log, t.errors]);
  await t.browser.close();

  console.log('Idées par thèmes');
  t = await mp('/js/online/telephone.js', 'default', { defis: 'non', theme: 'animaux' }, 3);
  const T = await t.page.evaluate(async () => {
    const m = await import('/js/data/telephone.js');
    return { animaux: m.THEMES.find((x) => x.id === 'animaux').ideas, n: m.THEMES.length, total: m.default.length };
  });
  check(T.n >= 8 && T.total >= 300 && T.animaux.length >= 30, `${T.n} thèmes, ${T.total} idées`, T);
  check(/Idées :\s+Animaux/.test(await t.txt('A')), 'le thème choisi est rappelé sous le champ', await t.txt('A'));
  check(T.animaux.includes((await t.at('A').locator('input.input').getAttribute('placeholder')).replace('Ex. : ', '')), 'exemple du champ tiré du thème');
  const ideas = [];
  for (let k = 0; k < 6; k++) { await t.at('A').getByRole('button', { name: 'Une idée' }).click(); ideas.push(await t.at('A').locator('input.input').inputValue()); }
  check(ideas.every((x) => T.animaux.includes(x)) && new Set(ideas).size === ideas.length, '« Une idée » : 6 idées du thème, sans répétition', ideas);
  check(await t.at('A').locator('input.input.tel-flash').count() === 1, '« Une idée » : le champ s\'illumine');
  // Bob envoie un champ vide, Chloé ne répond pas : le chef passe. Les phrases ajoutées viennent du thème.
  await t.at('B').getByRole('button', { name: 'Envoyer', exact: true }).click();
  await W(150);
  await t.at('A').getByRole('button', { name: 'Envoyer', exact: true }).click();
  await W(150);
  await t.at('A').getByRole('button', { name: /Passer à la manche suivante/ }).click();
  await W(300);
  const filled = await t.get(() => window.__h.s.chains.map((c) => c.items[0]).filter((it) => it.by !== 'A'));
  check(filled.length === 2 && filled.every((it) => T.animaux.includes(it.content)) && filled.some((it) => it.missing && it.by === 'C'), 'champ vide et joueur absent : idées du thème', filled);
  // Réglages (fenêtre ⚙️) et choix au lancement (« Quel thème ? »).
  const form = await t.page.evaluate(async () => {
    const { G } = window.__h;
    const st = { ...G.defaults };
    const box = document.createElement('div');
    box.id = 'reglages';
    document.body.append(box);
    box.append(G.settingsForm(st, (ns) => Object.assign(st, ns)));
    const tiles = [...box.querySelectorAll('.theme-tile')].map((b) => b.textContent);
    box.querySelectorAll('.theme-tile')[3].click();
    const res = { tiles, theme: st.theme, def: G.defaults.theme };
    box.remove();
    return res;
  });
  check(form.def === 'all' && form.tiles.length === T.n + 1 && /Tout mélanger.*\d+ idées/.test(form.tiles[0]) && form.theme !== 'all', 'réglages : « Tout mélanger » + un thème par case, avec le nombre d\'idées', form);
  const chose = t.page.evaluate(async () => {
    const { G } = window.__h;
    const st = { ...G.defaults };
    const ok = await G.choose(st, (ns) => Object.assign(st, ns));
    return { ok, theme: st.theme };
  });
  await W(300);
  check(/Quel thème/.test(await t.page.locator('.modal').innerText()), 'au lancement : fenêtre « Quel thème ? »');
  await t.page.locator('.modal .theme-tile', { hasText: 'Sport' }).click();
  const ch = await chose;
  check(ch.ok === true && ch.theme === 'sport', 'toucher un thème le choisit et lance', ch);
  check(!t.errors.length, 'thèmes : aucune erreur', t.errors);
  await t.browser.close();

  console.log('Défis');
  t = await mp('/js/online/telephone.js', 'default', { defis: 'toujours', drawTime: 80 }, 3);
  const DEFIS = ['eclair', 'couleur', 'trait', 'aveugle', 'miroir', 'gros'];
  // Nouvelle partie dont la manche de dessin a le défi voulu (tirage forcé).
  const forceDefi = async (id) => {
    await t.page.evaluate((k) => {
      const H = window.__h; const { G, room } = H;
      H.s = G.init(room, { ...G.defaults, defis: 'toujours', drawTime: 80 }, H.api);
      for (const p of H.s.order.slice(0, -1)) G.action(room, H.s, p, { type: 'submit', round: 0, content: 'Un chat' }, H.api);
      const rnd = Math.random;
      Math.random = () => (k + 0.5) / 6;
      try { G.action(room, H.s, H.s.order[H.s.order.length - 1], { type: 'submit', round: 0, content: 'Un chat' }, H.api); } finally { Math.random = rnd; }
      H.push();
    }, DEFIS.indexOf(id));
    await W(300);
    return t.get(() => window.__h.s.defi);
  };
  let d = await forceDefi('eclair');
  const left = await t.get(() => window.__h.s.deadline - Date.now());
  check(d.id === 'eclair' && left > 17000 && left <= 20000 && (await t.txt('B')).includes('Éclair'), 'Éclair : 20 secondes, bandeau du défi', [d, left]);
  d = await forceDefi('couleur');
  check(d.id === 'couleur' && /^#/.test(d.c) && await t.at('B').locator('.tool-colors .swatch:not(.swatch-any)').count() === 1 && await t.at('B').locator('.swatch-any').count() === 0, 'Une seule couleur : une seule pastille, pas de sélecteur', d);
  await stroke(t, 'B', [[0.2, 0.2], [0.6, 0.6]]);
  await t.at('B').getByRole('button', { name: 'Envoyer mon dessin' }).click(); await W(150);
  const colB = await t.get(() => [...new Set(window.__h.s.chains.map((c) => c.items[1]).filter((x) => x && x.by === 'B')[0].content.map((e) => e.c))]);
  check(colB.length === 1 && colB[0] === d.c, 'Une seule couleur : le dessin n\'a que cette couleur', [colB, d.c]);
  d = await forceDefi('trait');
  await stroke(t, 'C', [[0.2, 0.2], [0.6, 0.6]]);
  await stroke(t, 'C', [[0.7, 0.2], [0.9, 0.6]]);
  check(d.id === 'trait' && (await t.txt('C')).includes('Annule pour recommencer') && await t.at('C').locator('.board-wrap.nope').count() === 1, 'D\'un seul trait : le 2e trait est refusé (la planche tremble, message)');
  await t.at('C').getByRole('button', { name: 'Envoyer mon dessin' }).click(); await W(150);
  check(await t.get(() => window.__h.s.chains.map((c) => c.items[1]).filter((x) => x && x.by === 'C')[0].content.length) === 1, 'D\'un seul trait : un seul trait envoyé');
  d = await forceDefi('aveugle');
  await stroke(t, 'A', [[0.2, 0.2], [0.6, 0.6]]);
  const hidden = await t.at('A').locator('.tel-draw canvas.board').evaluate((c) => getComputedStyle(c).opacity);
  check(d.id === 'aveugle' && await t.at('A').locator('.tel-draw .board-wrap.blind').count() === 1 && hidden === '0' && await ink(t, 'A') > 50, 'À l\'aveugle : le dessin se fait mais reste caché', hidden);
  await t.at('A').getByRole('button', { name: 'Envoyer mon dessin' }).click(); await W(200);
  check((await t.txt('A')).includes('à l\'aveugle') && await ink(t, 'A', '.tel-mine canvas') > 50, 'À l\'aveugle : on découvre son dessin après l\'envoi');
  d = await forceDefi('miroir');
  await stroke(t, 'B', [[0.1, 0.2], [0.3, 0.5]]);
  check(d.id === 'miroir' && await inkHalf(t, 'B', false) > 30 && await inkHalf(t, 'B', true) > 30 && await t.at('B').getByRole('button', { name: 'Miroir' }).isDisabled(), 'Miroir : le trait à gauche apparaît aussi à droite');
  d = await forceDefi('gros');
  const minW = await t.at('C').locator('input[aria-label="Taille"]').getAttribute('min');
  await stroke(t, 'C', [[0.2, 0.2], [0.6, 0.6]]);
  await t.at('C').getByRole('button', { name: 'Envoyer mon dessin' }).click(); await W(150);
  const wC = await t.get(() => window.__h.s.chains.map((c) => c.items[1]).filter((x) => x && x.by === 'C')[0].content[0].w);
  check(d.id === 'gros' && minW === '30' && wC >= 30, 'Gros pinceau : taille 30 au minimum', [minW, wC]);
  // Tirage « de temps en temps » : au moins un défi par partie, jamais deux fois le même de suite.
  const draws = await t.page.evaluate(() => {
    const { G, room, api } = window.__h;
    const out = [];
    for (let k = 0; k < 40; k++) {
      const big = { ...room, players: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((pid) => ({ pid, name: pid, on: true, score: 0 })) };
      const s = G.init(big, { ...G.defaults, defis: 'parfois' }, api);
      const got = [];
      while (s.phase === 'play') { for (const p of s.order) G.action(big, s, p, { type: 'submit', round: s.round, content: s.kind === 'draw' ? [] : 'x' }, api); if (s.kind === 'draw' || s.phase !== 'play') got.push(s.defi && s.defi.id); }
      out.push(got);
    }
    return out;
  });
  const withDefi = draws.filter((g) => g.some(Boolean)).length;
  const repeat = draws.some((g) => g.some((x, i) => x && x === g[i - 1]));
  check(withDefi === 40 && !repeat, '« De temps en temps » : au moins un défi par partie, jamais deux fois le même de suite', [withDefi, repeat]);
  const s2 = await t.state();
  check(!s2.log.length && !t.errors.length, 'défis : aucune erreur', [s2.log, t.errors]);
  await t.browser.close();
});
