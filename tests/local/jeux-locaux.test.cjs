// Jeux sur un seul téléphone, dans un iPhone simulé : Quiz (réponse en touchant), Curseur, Dans l'ordre, Chifoumi,
// Bataille, Memory, Yam's, le bandeau « en ligne » et le bouton « Info » sur tous les jeux, le filtre « Nouveaux ».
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
  check(/Sport/.test(await page.locator('.qcard .badge').first().innerText()), 'Quiz : la question vient du thème choisi (Sport)');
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
  await page.getByRole('button', { name: /cacher/ }).click(); await W(150); await page.locator('.scale-range').fill('40'); await page.getByRole('button', { name: /Révéler/ }).click(); await W(200);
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
  check(await page.locator('.c4-hand img').count() === 1 && /4 en ligne/.test(await scr()), '4 en ligne : plateau avec la main (et le bon nom)');
  await page.locator('.c4-col').nth(3).click(); await W(2600);
  check(await page.locator('.c4-discs .c4-disc.p0').count() === 1 && await page.locator('.c4-discs .c4-disc.p1').count() === 1, '4 en ligne : mon jeton puis celui du téléphone', await page.locator('.c4-discs .c4-disc').count());
  await shot(page, 'local-quatre');
  await page.evaluate(() => localStorage.setItem('ambiance:morpion', JSON.stringify({ game: 'morpion', vs: 'deux', level: 'normal' })));
  await go('morpion'); await big().click(); await W(500);
  for (const i of [0, 3, 1, 4, 2]) { await page.locator('.ttt-c').nth(i).click(); await W(450); }
  check(/Alice gagne/.test(await scr()) && await page.locator('.ttt-line path').count() === 1, 'Morpion à deux : Alice gagne, ligne barrée', await scr());
  await page.getByRole('button', { name: /Revanche/ }).click(); await W(600);
  check(!(await page.locator('.ttt-c .mk').count()) && /Bob de jouer/.test(await scr()), 'Morpion : revanche sur une grille propre, Bob commence', await scr());

  await go('chifoumi'); await big().click(); await W(200);
  check(await page.locator('.chi-btn').count() === 3, 'Chifoumi : 3 boutons');
  await page.locator('.chi-btn').first().click(); await W(400);
  check(/Chi|Fou|Mi/.test(await page.locator('.chi-word').innerText()) && !(await page.locator('.chi-arena.done').count()), 'Chifoumi : « Chi… Fou… Mi ! » avant le résultat');
  await W(1000);
  check(await page.locator('.chi-arena.done').count() === 1 && /Gagné|Perdu|Égalité/.test(await scr()), 'Chifoumi : les deux choix révélés, puis le résultat');

  await go('outils'); await page.getByRole('button', { name: /Lancer/ }).click(); await W(150);
  check(await page.locator('.dice-row .die.tumble').count() > 0, 'Outils : les dés roulent');
  await W(900);
  const dice = await page.$$eval('.dice-row .die', (els) => els.map((e) => [Number(e.dataset.v), e.querySelectorAll('i.on').length]));
  check(dice.length && dice.every(([v, n]) => v === n), 'Outils : chaque dé retombe sur sa valeur', dice);

  await go('plusmoins'); await big().click(); await W(300);
  await page.getByRole('button', { name: /Plus/ }).click(); await W(100);
  check(await page.locator('.pc-table .flip3 .f3-back').count() === 1 && await page.locator('.pc-table .flip3 .f3-front').count() === 1, 'Plus ou moins : la carte tirée se retourne (dos puis face)');

  await go('bataille'); await big().click(); await W(200); await page.getByRole('button', { name: /Remélanger/ }).click(); await page.getByRole('button', { name: /attaque/ }).click(); await W(200);
  const free = page.locator('.bn-grid').first().locator('.bn-cell:not([disabled])');
  check(await free.count() === 64, 'Bataille : 64 cases à viser');
  await free.first().click(); await W(1200);

  await go('memory'); await big().click(); await W(300);
  check(await page.locator('.mc').count() > 0 && /Alice|Bob/.test(await scr()), 'Memory : cartes + prénom du joueur (on se passe le téléphone)');
  check(!/\bToi\b/.test(await scr()), 'Memory : pas de « Toi » en mode téléphone partagé');

  await go('yams'); await big().click(); await W(300);
  await page.getByRole('button', { name: /Lancer/ }).click(); await W(150); await page.locator('.ys-pick').nth(5).click(); await W(150);
  check(/Bob/.test(await scr()), 'Yam\'s : au tour de Bob');

  for (const id of ['quiaecrit', 'danssatete', 'quisuisje']) { await go(id); check(/en ligne/i.test(await scr()), `${id} : propose le jeu en ligne`); }
  // Jeu réservé au TV Mode : sa fiche propose de lancer la télé (ou de la rejoindre comme joueur).
  await go('foule');
  check(/Se joue en TV Mode/.test(await scr()) && await page.getByRole('button', { name: 'Lancer la télé' }).count() === 1 && await page.getByRole('button', { name: 'Je suis un joueur' }).count() === 1, 'Dans la foule : « Se joue en TV Mode », Lancer la télé / Je suis un joueur', await scr());
  await page.getByRole('button', { name: 'Lancer la télé' }).click(); await W(600);
  check(/#\/tv$/.test(page.url()), 'Dans la foule : « Lancer la télé » ouvre le TV Mode', page.url());
  // Tous les jeux se jouent en ligne : chaque écran de réglages propose de créer une partie.
  const ids = await page.evaluate(async () => (await import('/js/games/index.js')).GAMES.map((g) => g.id));
  const games = await page.evaluate(async () => (await import('/js/online/games.js')).ONLINE_GAMES.length);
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

  // Accueil : 3 grandes cases Local / Online / TV Mode, de haut en bas.
  await go('');
  const modes = await page.locator('.mode-card .mode-name').allInnerTexts();
  const ys = await page.locator('.mode-card').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  check(JSON.stringify(modes) === '["Local","Online","TV Mode"]' && ys[0] < ys[1] && ys[1] < ys[2], 'accueil : Local, Online, TV Mode, de haut en bas', modes);
  check(!(await page.locator('.tile').count()), 'accueil : pas de liste de jeux (elle est dans « Local »)');
  // Chaque case a sa scène dessinée (plus d'image) et s'enfonce sous le doigt : appuyer puis glisser hors de la case
  // la fait remonter sans ouvrir le mode.
  check((await page.locator('.mode-card .mode-scene svg .m-pawn').count()) === 9, 'accueil : 3 scènes de 3 pions');
  const face = page.locator('.mode-online .mode-face');
  const mbox = await page.locator('.mode-online').boundingBox();
  await page.mouse.move(mbox.x + 40, mbox.y + 40); await page.mouse.down(); await W(120);
  // Milieu de la face (elle bascule aussi un peu du côté de l'appui : le haut de sa boîte bouge moins).
  const mid = async () => { const f = await face.boundingBox(); return f.y + f.height / 2; };
  const downY = await mid();
  await page.mouse.move(mbox.x + 40, mbox.y - 60); await page.mouse.up(); await W(400);
  const upY = await mid();
  check(downY - upY >= 5 && /#?\/?$/.test(new URL(page.url()).hash || '/'), `accueil : la case s'enfonce puis remonte (${(downY - upY).toFixed(1)} px)`, page.url());
  // Détails marrants : doigt gardé appuyé = les pions trépignent (puis s'arrêtent) ; chapeau, palmier, chat ; logo qui saute.
  await page.mouse.move(mbox.x + 40, mbox.y + 40); await page.mouse.down(); await W(850);
  const held = await page.locator('.mode-online.is-held').count();
  await page.mouse.move(mbox.x + 40, mbox.y - 60); await page.mouse.up(); await W(200);
  check(held === 1 && !(await page.locator('.mode-card.is-held').count()), 'accueil : doigt gardé appuyé, les pions trépignent puis s\'arrêtent');
  const fun = await page.evaluate(() => ['.m-hat', '.m-die', '.m-palm', '.m-cat', '.m-zz'].map((c) => document.querySelectorAll(c).length));
  check(fun.every((n) => n === 1), 'accueil : chapeau de fête, dé, palmier, chat qui dort sur la télé', fun);
  await page.locator('.logo-wave').click(); await W(900);
  check(/#?\/?$/.test(new URL(page.url()).hash || '/') && (await page.locator('.home-foot').count()) === 1, 'accueil : le logo saute (on reste sur l\'accueil), petit mot en bas');
  const localIds = await page.evaluate(async () => (await import('/js/games/index.js')).LOCAL_GAMES.map((g) => g.id));
  check(localIds.length === ids.length - 11 && !['quiaecrit', 'danssatete', 'quisuisje', 'punchlines', 'telephone', 'dico', 'menteur', 'foule', 'radeaux', 'conquete', 'course'].some((x) => localIds.includes(x)), `Local : ${localIds.length} jeux, sans les 9 jeux qui n'existent qu'en ligne (dont La course des radeaux et La conquête) ni les 2 jeux du TV Mode`);
  await page.locator('.mode-card', { hasText: 'Local' }).click(); await W(600);
  check(/#\/local$/.test(page.url()), 'Local : adresse #/local');
  check(!(await page.locator('.chip', { hasText: /En ligne/ }).count()), 'plus de filtre « En ligne »');
  check(!(await page.locator('.tile .badge', { hasText: /En ligne/ }).count()), 'plus de badge « En ligne » sur les jeux');
  // Les prénoms (Alice, Bob) règlent le nombre de joueurs tout seul ; « Peu importe » montre tous les jeux, et reste choisi.
  check((await page.locator('.loc-count').innerText()).includes('2'), 'Local : 2 prénoms → « 👥 2 » tout seul');
  await page.locator('.loc-count').click(); await W(400);
  await page.locator('.loc-sheet .chip-n', { hasText: 'Peu importe' }).click(); await W(500);
  check((await page.locator('.loc-count').innerText()).includes('?'), '« Peu importe » : plus de nombre dans la barre');

  // Local : tous les jeux de A à Z ; chaque case montre l'image du jeu et son nom (en bas à gauche), sans la description.
  await page.locator('.loc-az button', { hasText: /de A à Z/ }).click(); await W(400);
  const tiles = await page.locator('.loc-az .tile').count();
  const az = await page.locator('.loc-az .tile .name').allInnerTexts();
  check(tiles === localIds.length && !(await page.locator('.tile .desc').count()), `Local : ${tiles} cases de A à Z, sans description`);
  check(az.every((n, i) => !i || az[i - 1].localeCompare(n, 'fr') <= 0), 'Local : liste dans l\'ordre alphabétique');
  for (let y = 0; y < 40000; y += 700) { await page.evaluate((v) => window.scrollTo(0, v), y); await W(30); }
  await W(400);
  const art = await page.evaluate(() => {
    const l = [...document.querySelectorAll('.loc-az .tile img.tile-art')];
    return { n: l.length, ok: l.filter((i) => i.complete && i.naturalWidth > 0).length, emo: document.querySelectorAll('.loc-az .tile .tile-emo').length };
  });
  check(art.n === tiles && art.ok === tiles && !art.emo, `Local : l'image de chaque jeu s'affiche (${art.ok}/${tiles})`, art);
  const box = await page.locator('.loc-az .tile').first().boundingBox();
  const name = await page.locator('.loc-az .tile .name').first().boundingBox();
  check(box.width / box.height > 1.4, `Local : cases rectangulaires (${Math.round(box.width)} × ${Math.round(box.height)})`);
  check(name.x - box.x < 20 && box.y + box.height - (name.y + name.height) < 20, 'Local : nom du jeu en bas à gauche de la case');
  await page.evaluate(() => localStorage.setItem('ambiance:favs', JSON.stringify(['quiz', 'roi'])));
  await go('local'); await page.reload(); await W(500);
  check(await page.locator('.rg-rangee[data-groupe="favs"] .tile img.tile-art').count() === 2, 'favoris : une rangée en haut, avec leur image');
  const recent = await page.locator('.rg-rangee[data-groupe="recents"] .tile .name').allInnerTexts();
  check(recent.length > 0 && recent.length <= 8 && !recent.includes('Le Quiz') && !recent.includes('Le Roi'), 'joués récemment : les derniers jeux ouverts (sans répéter les favoris)', recent);

  // Recherche, « On est combien ? ».
  const names = () => page.locator('.loc-results .tile .name').allInnerTexts();
  await page.locator('.loc-bar .search-box input').fill('loup'); await W(200);
  check(JSON.stringify(await names()) === '["Loup-garou"]', 'recherche « loup » → Loup-garou', await names());
  check(await page.locator('.rg-rows').isHidden(), 'recherche : les rangées laissent la place aux résultats');
  await page.locator('.loc-bar .search-box input').fill('dés'); await W(200);
  check((await names()).includes('Yam\'s') && !(await names()).includes('Je dessine, tu devines'), 'recherche « dés » → jeux de dés', await names());
  await page.locator('.loc-bar .search-box input').fill('boire'); await W(200);
  check((await names()).includes('Le Roi'), 'recherche « boire » → les jeux de la rangée « Pour boire un coup »', await names());
  await page.locator('.search-clear').click(); await W(200);
  check(await page.locator('.rg-rows').isVisible() && !(await page.locator('.loc-results .tile').count()), 'recherche effacée : les rangées reviennent');
  await page.locator('.loc-count').click(); await W(400);
  await page.locator('.loc-sheet .chip-n', { hasText: /^2$/ }).click(); await W(500);
  await page.locator('.loc-az button', { hasText: /de A à Z/ }).click(); await W(300);
  const two = await page.locator('.loc-az .tile').count();
  const badges = await page.locator('.loc-az .tile .badge', { hasText: '👤' }).allInnerTexts();
  const fits = badges.every((b) => { const m = b.match(/(\d+)(?:-(\d+)|(\+))?/); const a = +m[1], z = m[2] ? +m[2] : m[3] ? 99 : a; return a <= 2 && z >= 2; });
  check(two > 5 && two < ids.length && fits && (await page.locator('.loc-count').innerText()).includes('2'), `« On est 2 » : ${two} jeux, tous jouables à 2`);
  await page.locator('.loc-bar .search-box input').fill('loup'); await W(200);
  check(/Loup-garou \(6-20 joueurs\)/.test(await page.locator('.empty-find').innerText()), 'Loup-garou à 2 : expliqué (6-20 joueurs)');
  await page.locator('.empty-find button', { hasText: 'Voir sans le nombre de joueurs' }).click(); await W(200);
  check(JSON.stringify(await names()) === '["Loup-garou"]', '« Voir sans le nombre de joueurs » → Loup-garou');
  await page.locator('.search-clear').click(); await W(200);

  // Badge « Nouveau » : uniquement le dernier lot. Si ce lot n'a pas de jeu dans Local (ex. un jeu TV Mode seulement),
  // pas de rangée « Nouveaux » dans Local.
  const lot = await page.evaluate(async () => { const m = await import('/js/games/index.js'); return { all: m.GAMES.filter((g) => g.new).map((g) => g.id), local: m.LOCAL_GAMES.filter((g) => g.new).length }; });
  await go('local');
  const rangeeNew = page.locator('.rg-rangee[data-groupe="nouveaux"]');
  if (lot.local) check(await rangeeNew.locator('.tile').count() === lot.local, 'rangée « Nouveaux » : uniquement le dernier lot', lot);
  else check(!(await rangeeNew.count()) && lot.all.length > 0 && lot.all.length <= 12, `dernier lot sans jeu local (${lot.all.join(', ')}) : pas de rangée « Nouveaux » dans Local`, lot);
  check(!(await page.locator('.tile .badge.new').count()) || lot.local > 0, 'Local : badge « Nouveau » seulement sur le dernier lot');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
