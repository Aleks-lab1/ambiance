// Jeux sur un seul téléphone, dans un iPhone simulé : Quiz (réponse en touchant), Curseur, Dans l'ordre, Chifoumi,
// Bataille, Memory, Yam's, le bandeau « en ligne » et le bouton « Info » sur tous les jeux, plus de catégorie « Nouveaux ».
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');
const { dragTo, shownOrder } = require('../lib/sort.cjs');

run(async () => {
  const { browser, page, errors } = await open('');
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob'])));
  const go = async (id) => { await page.goto('http://app.test/#/' + id); await W(700); };
  const big = () => page.locator('.btn-big').last();
  const scr = async () => (await page.locator('.screen').innerText()).replace(/\n+/g, ' | ');

  // Quiz : on choisit son thème (ou « Tout mélanger ») avant de lancer.
  await go('quiz');
  const tilesQ = await page.locator('.theme-tile').allInnerTexts();
  check(tilesQ.length === 10 && /Tout mélanger/.test(tilesQ[0]) && tilesQ.every((t) => /\d+ questions/.test(t)), 'Quiz : choix du thème, « Tout mélanger » + 9 thèmes avec leur nombre de questions', tilesQ);
  check(tilesQ.slice(1).every((t) => Number((t.match(/(\d+) questions/) || [])[1]) >= 195), 'Quiz : environ 200 questions dans chaque thème', tilesQ);
  await page.locator('.theme-tile', { hasText: 'Sport' }).click(); await W(150);
  check(await page.locator('.theme-tile.on').count() === 1 && /Sport/.test(await page.locator('.theme-tile.on').innerText()), 'Quiz : un seul thème choisi à la fois');
  await big().click(); await W(300);
  check(/Sport/.test(await page.locator('.qcard .jn-theme').first().innerText()), 'Quiz : la question vient du thème choisi (Sport)');
  await page.evaluate(() => localStorage.setItem('ambiance:race:quiz', JSON.stringify({ count: 15, themes: [] })));
  await go('quiz'); await big().click(); await W(300);
  check(!(await page.getByRole('button', { name: /Révéler/ }).count()), 'Quiz : plus de bouton « Révéler la réponse »');
  check(await page.locator('button.quiz-opt').count() === 4 && /Au tour de Alice/.test(await scr()), 'Quiz : 4 réponses à toucher, au tour d\'Alice');
  await page.locator('button.quiz-opt').first().click(); await W(200);
  check(await page.locator('.quiz-opt.good').count() === 1 && /Bien joué|Raté/.test(await scr()), 'Quiz : la bonne réponse s\'affiche, point compté', await scr());
  await page.getByRole('button', { name: /Question suivante/ }).click(); await W(200);
  check(/Au tour de Bob/.test(await scr()), 'Quiz : au tour de Bob');
  await shot(page, 'local-quiz');

  // Quiz sans limite : le compteur affiche ∞ et « Terminer la partie » mène au classement.
  await page.evaluate(() => localStorage.setItem('ambiance:race:quiz', JSON.stringify({ count: 0 })));
  await go('quiz'); await big().click(); await W(300);
  check(/1 · ∞/.test(await scr()), 'Quiz ∞ : compteur sans limite', await scr());
  for (let k = 0; k < 3; k++) { await page.locator('button.quiz-opt').first().click(); await W(100); await page.getByRole('button', { name: /Question suivante/ }).click(); await W(150); }
  check(/4 · ∞/.test(await scr()), 'Quiz ∞ : la partie continue après 3 questions');
  await page.getByRole('button', { name: /Terminer la partie/ }).click(); await W(200);
  check(/Fin de la partie/.test(await scr()), 'Quiz ∞ : « Terminer » affiche le classement');

  // Le Bon Mot : les règles sont repliées derrière un petit bouton « Info ».
  await go('bonmot');
  const infoB = page.getByRole('button', { name: 'Info' });
  check(await infoB.count() === 1 && !(await page.locator('.rules-info-panel').isVisible()) && await infoB.getAttribute('aria-expanded') === 'false', 'Bon Mot : règles cachées, petit bouton « Info »');
  await infoB.click(); await W(300);
  check(await page.locator('.rules-info-panel').isVisible() && /Lettres imposées/.test(await page.locator('.rules-info-panel').innerText()) && await infoB.getAttribute('aria-expanded') === 'true', 'Bon Mot : « Info » affiche les règles');
  check(!/Trop ez|C chaud là|C trop là/.test(await page.locator('.rules-info-panel').innerText()), 'Bon Mot : plus de noms de difficulté dans les règles');
  await shot(page, 'local-bonmot-info');
  await infoB.click(); await W(150);
  check(!(await page.locator('.rules-info-panel').isVisible()), 'Bon Mot : « Info » replie les règles');

  await go('curseur'); await big().click(); await W(200); await page.getByRole('button', { name: /Voir la cible/ }).click(); await W(150);
  await page.getByRole('button', { name: /cacher/ }).click(); await W(150); await page.locator('.wl-range').fill('40'); await page.getByRole('button', { name: /Ouvrir le volet/ }).click(); await W(1000);
  check(/Tour suivant|Fin/.test(await scr()), 'Curseur : révélation puis tour suivant', await scr()); await shot(page, 'local-curseur');

  await go('ordre'); await big().click(); await W(200);
  const o1 = await shownOrder(page);
  await dragTo(page, page, 3, 0);
  const o2 = await shownOrder(page);
  check(o2.length === 4 && o2[0] === o1[3] && o2[1] === o1[0], 'Dans l\'ordre : la dernière carte glissée tout en haut', [o1, o2]);
  check((await page.locator('.sort-item .rk').allInnerTexts()).join('') === '1234', 'Dans l\'ordre : numéros à jour après le glissement');
  await page.getByRole('button', { name: /Vérifier/ }).click(); await W(1600);
  check(/\d{3,4}/.test(await scr()) && await page.locator('.sort-item.good, .sort-item.bad').count() === 4, 'Dans l\'ordre : correction en couleurs, années affichées');
  await shot(page, 'local-ordre');

  // 4 en ligne contre le téléphone : la main lâche le jeton, le téléphone répond.
  await page.evaluate(() => localStorage.setItem('ambiance:morpion', JSON.stringify({ game: 'quatre', vs: 'ia', level: 'normal' })));
  await go('morpion'); await big().click(); await W(400);
  check(await page.locator('.c4-hand img').count() === 1 && /Puissance 4/.test(await scr()), 'Puissance 4 : plateau avec la main (et le bon nom)');
  await page.locator('.c4-col').nth(3).click(); await W(2600);
  check(await page.locator('.c4-discs .c4-disc.p0').count() === 1 && await page.locator('.c4-discs .c4-disc.p1').count() === 1, '4 en ligne : mon jeton puis celui du téléphone', await page.locator('.c4-discs .c4-disc').count());
  await shot(page, 'local-quatre');
  await page.evaluate(() => localStorage.setItem('ambiance:morpion', JSON.stringify({ game: 'morpion', vs: 'deux', level: 'normal' })));
  await go('morpion'); await big().click(); await W(500);
  for (const i of [0, 3, 1, 4, 2]) { await page.locator('.ttt-c').nth(i).click(); await W(450); }
  check(/Alice \| Gagné/.test(await scr()) && await page.locator('.ttt-line path').count() === 1, 'Morpion à deux : Alice gagne, ligne barrée', await scr());
  await page.getByRole('button', { name: /Revanche/ }).click(); await W(600);
  check(!(await page.locator('.ttt-c .mk').count()) && /Bob \| À toi/.test(await scr()), 'Morpion : revanche sur une grille propre, Bob commence', await scr());

  await go('chifoumi'); await big().click(); await W(200);
  check(await page.locator('.ch-choix').count() === 3, 'Chifoumi : 3 boutons');
  await page.locator('.ch-choix').first().click(); await W(400);
  check(/Chi|Fou|Mi/.test(await page.locator('.pt-dit h2').innerText()) && !(await page.locator('.ch-j.montre').count()), 'Chifoumi : « Chi… Fou… Mi ! » avant le résultat');
  await W(1000);
  check(await page.locator('.ch-j.montre').count() === 2 && /Gagné|Perdu|Égalité/.test(await scr()), 'Chifoumi : les deux choix révélés, puis le résultat');

  await go('outils'); await page.getByRole('button', { name: /Lancer/ }).click(); await W(150);
  check(await page.locator('.dice-row .die.tumble').count() > 0, 'Outils : les dés roulent');
  await W(900);
  const dice = await page.$$eval('.dice-row .die', (els) => els.map((e) => [Number(e.dataset.v), e.querySelectorAll('i.on').length]));
  check(dice.length && dice.every(([v, n]) => v === n), 'Outils : chaque dé retombe sur sa valeur', dice);

  await go('plusmoins'); await big().click(); await W(300);
  await page.getByRole('button', { name: /Plus/ }).click(); await W(100);
  check(await page.locator('.ct-pm .flip3 .f3-back').count() === 1 && await page.locator('.ct-pm .flip3 .f3-front').count() === 1, 'Plus ou moins : la carte tirée se retourne (dos puis face)');

  await go('bataille'); await big().click(); await W(200); await page.getByRole('button', { name: 'Mélanger' }).click(); await page.getByRole('button', { name: 'Prêt !' }).click(); await W(200);
  const free = page.locator('.bn-mer.tir .bn-cell:not([disabled])');
  check(await free.count() === 64, 'Bataille : 64 cases à viser');
  await free.first().click(); await W(1200);

  await go('memory'); await big().click(); await W(300);
  check(await page.locator('.mc').count() > 0 && /Alice|Bob/.test(await scr()), 'Memory : cartes + prénom du joueur (on se passe le téléphone)');
  check(!/\bToi\b/.test(await scr()), 'Memory : pas de « Toi » en mode téléphone partagé');

  await go('yams'); await big().click(); await W(300);
  await page.locator('.host-dock .btn').click(); await W(150); await page.locator('.ys-pick').nth(5).click(); await W(150);
  check(/Bob/.test(await scr()), 'Yam\'s : au tour de Bob');

  for (const id of ['danssatete', 'quisuisje', 'telephone']) { await go(id); check(/en ligne/i.test(await scr()), `${id} : propose le jeu en ligne`); }
  // Jeu réservé au TV Mode : sa fiche propose de lancer la télé (ou de la rejoindre comme joueur).
  await go('foule');
  check(/Se joue en TV Mode/.test(await scr()) && await page.getByRole('button', { name: 'Lancer la télé' }).count() === 1 && await page.getByRole('button', { name: 'Je suis un joueur' }).count() === 1, 'Dans la foule : « Se joue en TV Mode », Lancer la télé / Je suis un joueur', await scr());
  await page.getByRole('button', { name: 'Lancer la télé' }).click(); await W(600);
  check(/#\/tv$/.test(page.url()), 'Dans la foule : « Lancer la télé » ouvre le TV Mode', page.url());
  // Tous les jeux se jouent en ligne : chaque écran de réglages propose de créer une partie.
  const ids = await page.evaluate(async () => (await import('/js/games/index.js')).GAMES.map((g) => g.id));
  const games = await page.evaluate(async () => (await import('/js/online/games.js')).ONLINE_GAMES.length);
  const vieux = await page.evaluate(async () => (await import('/js/online/games.js')).ONLINE_GAMES.filter((g) => !g.neuf).map((g) => g.id));
  check(!vieux.length, 'tous les écrans télé sont au style de l\'accueil (module.neuf)', vieux);
  check(games === ids.length, `autant de jeux en ligne que de jeux (${games}/${ids.length})`);
  const missing = [], noInfo = [];
  for (const id of ids) {
    await go(id);
    const ok = (await page.getByRole('button', { name: /Créer une partie|Jouer en ligne|Lancer la télé/ }).count()) > 0;
    if (!ok) missing.push(id);
    // Règles repliées derrière un seul petit bouton « Info », aucune règle affichée d'office.
    const info = await page.evaluate(() => {
      const vis = (el) => el.getClientRects().length > 0;
      return { btn: [...document.querySelectorAll('.rules-info-btn')].filter(vis).length, open: [...document.querySelectorAll('.panel.rules')].filter(vis).length };
    });
    if (info.btn !== 1 || info.open) noInfo.push(id);
  }
  check(!missing.length, 'chaque jeu propose le mode en ligne', missing);
  check(!noInfo.length, 'chaque jeu a son bouton « Info » (règles cachées au départ)', noInfo);

  // Accueil (js/accueil.js, détaillé dans local/local.test.cjs) : 3 feuilles, tous les jeux dans « Local » avec leur image.
  await go(''); await W(900);
  const localIds = await page.evaluate(async () => (await import('/js/games/index.js')).LOCAL_GAMES.map((g) => g.id));
  check(localIds.length === ids.length - 9 && !['royal', 'fusee', 'danssatete', 'quisuisje', 'telephone', 'menteur', 'foule', 'radeaux', 'course'].some((x) => localIds.includes(x)) && localIds.includes('conquete'), `Local : ${localIds.length} jeux, sans les 7 jeux qui n'existent qu'en ligne (dont La course des radeaux) ni les 2 jeux du TV Mode ; Paper.io (La conquête) y est, seul contre des robots`);
  await page.locator('.logo-wave').click(); await W(900);
  check(/#?\/?$/.test(new URL(page.url()).hash || '/') && await page.locator('.mode-card').count() === 3, 'accueil : le logo saute (on reste sur l\'accueil)');
  await page.locator('.mode-card', { hasText: 'Local' }).click(); await W(900);
  const F = page.locator('.nv-feuille[data-m=local]');
  check(/#\/local$/.test(page.url()), 'Local : adresse #/local');
  // Les prénoms (Alice, Bob) règlent le nombre de joueurs tout seuls ; « Peu importe » montre tous les jeux.
  check((await F.locator('.nv-nb').innerText()).includes('2'), 'Local : 2 prénoms → « 2 joueurs » tout seul');
  const recents = async () => { await F.locator('.nv-envies button', { hasText: 'Récents' }).click(); await W(500); return F.locator('.nv-carte').evaluateAll((l) => l.map((e) => e.dataset.id)); };
  const deux = await F.locator('.nv-carte').evaluateAll((l) => l.map((e) => e.dataset.id));
  const ok2 = await page.evaluate(async (l) => { const { fitsCount } = await import('/js/finder.js'); const { gameById } = await import('/js/games/index.js'); return l.every((id) => fitsCount(gameById(id), 2)); }, deux);
  check(deux.length > 5 && deux.length < localIds.length && ok2, `« On est 2 » : ${deux.length} jeux, tous jouables à 2`);
  await F.locator('.nv-nb').click(); await W(300);
  await page.locator('.modal .chip-n', { hasText: 'Peu importe' }).click(); await W(500);
  check((await F.locator('.nv-nb').innerText()).includes('?'), '« Peu importe » : plus de nombre dans la barre');
  await F.locator('.nv-grille').click(); await W(600);
  const n = await F.locator('.nv-tuile').count();
  for (let y = 0; y < 6000; y += 300) { await F.locator('.nv-mosaique').evaluate((e, v) => { e.scrollTop = v; }, y); await W(25); }
  await W(400);
  const art = await F.locator('.nv-tuile').evaluateAll((l) => ({ ok: l.filter((t) => { const i = t.querySelector('img'); return i && i.complete && i.naturalWidth > 0 && i.style.getPropertyValue('--w'); }).length }));
  check(n === localIds.length && art.ok === n, `Local : ${art.ok}/${n} jeux avec leur image et sa place (js/cadres.js)`, art);
  await page.evaluate(() => { localStorage.setItem('ambiance:favs', JSON.stringify(['quiz', 'roi'])); });
  await go('local'); await page.reload(); await W(900);
  await F.locator('.nv-envies button', { hasText: 'Favoris' }).click(); await W(500);
  const favs = await F.locator('.nv-carte').evaluateAll((l) => l.map((e) => e.dataset.id));
  check(favs.join() === 'quiz,roi', 'envie « Favoris »', favs);
  const rec = await recents();
  check(rec.length > 0 && rec.length <= 8, 'envie « Récents » : les derniers jeux ouverts', rec);

  // La catégorie « Nouveau » a été supprimée (17 décembre 2026) : plus de badge, plus de rangée, plus de filtre.
  const lot = await page.evaluate(async () => { const m = await import('/js/games/index.js'); return { all: m.GAMES.filter((g) => g.new || (g.badges || []).includes('Nouveau')).map((g) => g.id), filtre: m.FILTERS.some((f) => f.id === 'new') }; });
  await go('local');
  check(!lot.all.length && !lot.filtre && !(await page.locator('.nv-envies button', { hasText: 'Nouveau' }).count()), 'plus de catégorie « Nouveau » : ni badge, ni rangée « Nouveaux », ni filtre', lot);
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
