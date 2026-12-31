// Jeux d'ambiance en ligne (js/online/soiree.js) avec 3 joueurs simulés.
const { mp } = require('../lib/mp.cjs');
const { shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');
const { sortByDrag, shownOrder } = require('../lib/sort.cjs');
const P = ['A', 'B', 'C'];
const clean = async (t, name) => { const s = await t.state(); check(!s.log.length && !t.errors.length, `${name} : aucune erreur`, [s.log, t.errors]); };

run(async () => {
  console.log('Wavelength');
  let t = await mp('/js/online/soiree.js', 'curseurOnline', { rounds: 2 });
  const giver = await t.get(() => window.__h.s.giver);
  await t.at(giver).locator('.chat-form input').fill('Soupe'); await t.at(giver).locator('.chat-form button').click(); await W(150);
  const [g1, g2] = P.filter((x) => x !== giver);
  // g1 est en train de placer son curseur quand g2 pose le sien : le curseur de g1 n'est pas recréé, il garde sa place.
  await t.at(g1).locator('.wl-range').fill('30');
  await t.page.evaluate((p) => { document.querySelector(`#v-${p} .wl-range`).dataset.mark = '1'; }, g1);
  await t.at(g2).locator('.wl-range').fill('70'); await t.at(g2).getByRole('button', { name: /Poser/ }).click(); await W(150);
  check(await t.page.evaluate((p) => { const r = document.querySelector(`#v-${p} .wl-range`); return r.dataset.mark === '1' && r.value === '30'; }, g1), 'Curseur : un autre joueur pose le sien, mon curseur ne bouge pas (pas recréé)');
  check(/Aiguille posée/.test(await t.txt(g2)) || /Déplacer mon aiguille/.test(await t.txt(g2)), 'Wavelength : aiguille posée chez celui qui a posé', await t.txt(g2));
  await t.at(g1).getByRole('button', { name: /Poser/ }).click(); await W(100);
  await W(200);
  check((await t.state()).phase === 'reveal', 'révélation après les 2 curseurs');
  await shot(t.page, 'mp-curseur'); await clean(t, 'Curseur'); await t.browser.close();

  console.log('Dans sa tête');
  t = await mp('/js/online/soiree.js', 'danssateteOnline', { rounds: 2 });
  await t.page.setViewportSize({ width: 1200, height: 1300 }); await W(200); // debout : trois téléphones côte à côte
  check(await t.at('A').locator('.sort-item').count() === 5 && !(await t.at('A').locator('.rank-item').count()), 'Dans sa tête : 5 cartes à glisser (plus de numéros à toucher)');
  const wantA = [4, 3, 2, 1, 0];
  check(JSON.stringify(await sortByDrag(t.page, t.at('A'), wantA)) === JSON.stringify(wantA), 'Dans sa tête : classement remis dans l\'ordre voulu en glissant');
  check((await t.at('A').locator('.sort-item .rk').allInnerTexts()).join('') === '12345', 'Dans sa tête : numéros 1 à 5 de haut en bas');
  for (const p of P) { await t.at(p).getByRole('button', { name: /Valider/ }).click(); await W(100); }
  await W(200);
  check((await t.state()).phase === 'reveal', 'révélation après les 3 classements');
  check(JSON.stringify(await t.get(() => window.__h.s.ranks.A)) === JSON.stringify(wantA), 'Dans sa tête : classement glissé bien envoyé');
  await W(1200);
  const judgeRank = await t.get(() => window.__h.s.ranks[window.__h.s.judge]);
  check(JSON.stringify(await shownOrder(t.at('C'))) === JSON.stringify(judgeRank), 'Dans sa tête : les cartes glissent dans l\'ordre du joueur désigné');
  await clean(t, 'Dans sa tête'); await t.browser.close();

  console.log('Dans l\'ordre !');
  t = await mp('/js/online/soiree.js', 'ordreOnline', { rounds: 1 });
  await t.page.setViewportSize({ width: 1200, height: 1300 }); await W(200); // debout : trois téléphones côte à côte, sans la mise en page « écran couché »
  const sol = await t.get(() => window.__h.s.sol);
  check(JSON.stringify(await sortByDrag(t.page, t.at('A'), sol)) === JSON.stringify(sol), 'Dans l\'ordre : A remet les cartes dans le bon ordre en glissant');
  await t.at('A').getByRole('button', { name: 'Valider' }).click();
  await t.at('B').getByRole('button', { name: 'Valider' }).click();
  await W(300);
  check(!(await t.at('A').locator('.sort-wrap:not(.locked)').count()), 'Dans l\'ordre : liste bloquée après l\'envoi');
  const scoreA = await t.get(() => window.__h.s.answers.A.pts);
  check(scoreA >= 6 && await t.get(() => window.__h.room.players[0].score) === 0, 'ordre parfait = au moins 4 + 2 points, ajoutés seulement à la révélation', scoreA);
  // C n'a pas validé : son ordre actuel part tout seul juste avant la fin du temps.
  await t.page.evaluate(() => { window.__h.s.deadline = Date.now() + 1500; window.__h.push(); });
  await W(2600);
  check((await t.state()).phase === 'reveal' && !!(await t.get(() => window.__h.s.answers.C)), 'Dans l\'ordre : réponse envoyée automatiquement à la fin du temps', await t.get(() => window.__h.s.answers));
  await W(1200);
  check(JSON.stringify(await shownOrder(t.at('B'))) === JSON.stringify(sol) && /\d{3,4}/.test(await t.txt('B')), 'Dans l\'ordre : les cartes glissent à leur place, dates affichées');
  await shot(t.page, 'mp-ordre');
  await clean(t, 'Dans l\'ordre'); await t.browser.close();

  console.log('Qui suis-je ?');
  t = await mp('/js/online/soiree.js', 'quisuisjeOnline', {});
  await t.page.setViewportSize({ width: 1200, height: 1300 }); await W(200); // debout : trois téléphones côte à côte
  const who = await t.get(() => window.__h.s.who);
  check(!(await t.txt('A')).includes(who.A) && (await t.txt('B')).includes(who.A), 'A ne voit pas son personnage, B le voit');
  await t.at('A').locator('.chat-form input').fill(who.A.toLowerCase()); await t.at('A').locator('.chat-form button').click(); await W(150);
  await t.at('B').getByRole('button', { name: /abandonne/ }).click(); await W(100);
  await t.at('C').locator('.chat-form input').fill(who.C); await t.at('C').locator('.chat-form button').click(); await W(200);
  check(/end|over/.test((await t.state()).phase), 'fin de partie quand tout le monde a fini', (await t.state()).phase);
  await clean(t, 'Qui suis-je'); await t.browser.close();

  console.log('Chifoumi');
  t = await mp('/js/online/soiree.js', 'chifoumiOnline', { rounds: 5 });
  await t.at('A').locator('.ch-choix').nth(0).click(); await t.at('B').locator('.ch-choix').nth(2).click(); await t.at('C').locator('.ch-choix').nth(1).click(); await W(300);
  check((await t.state()).phase === 'reveal', 'révélation après 3 choix');
  await clean(t, 'Chifoumi'); await t.browser.close();
});
