// Accueil et choix des jeux (js/accueil.js) : trois feuilles (Local, Online, TV Mode) qu'on tire ou qu'on touche, cartes en
// éventail, envies, dé, recherche, nombre de joueurs, favoris, fiche qui grandit, barre des modes, touche Retour.
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const nav = (p) => p.evaluate(() => document.querySelector('.nv')?.__nav());
/** Attend que plus rien ne bouge (ressorts, rangée qui défile) et que `cond(nav)` soit vrai. */
async function calme(p, cond = () => true, ms = 6000) {
  const t0 = Date.now();
  let n;
  while (Date.now() - t0 < ms) { n = await nav(p); if (n && !n.bouge && cond(n)) return n; await W(40); }
  return n;
}
const recouvre = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function telephone() {
  const { browser, page, errors } = await open('');
  await page.evaluate(() => localStorage.setItem('ambiance:installDismissed', 'true'));
  await page.reload();
  await page.waitForSelector('.mode-card'); await calme(page, (n) => n.s.local === 0 && n.s.tv === 0);
  const boites = await page.locator('.mode-card').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top));
  check(boites.length === 3 && boites[0] < boites[1] && boites[1] < boites[2] && (await page.locator('.nv-titre').allInnerTexts()).join() === 'Local,Online,TV Mode', 'accueil : Local, Online, TV Mode, de haut en bas', boites);
  await page.waitForFunction(() => document.querySelectorAll('.nv-pj .perso').length === 9);
  check(true, 'accueil : 3 personnages dans chaque scène');
  const inerte = await page.evaluate(() => document.querySelector('.nv-dock').inert);
  check(inerte, 'accueil : la barre des modes est cachée');

  // Un appui dont le doigt sort de la feuille n'ouvre rien ; tirer une feuille vers le haut l'ouvre.
  const b = await page.locator('.mode-online').boundingBox();
  await page.mouse.move(100, b.y + 60); await page.mouse.down(); await page.mouse.move(100, b.y + 66); await W(200); await page.mouse.up();
  let n = await calme(page, (x) => x.mode === 'online');
  check(n.mode === 'online' && /#\/online$/.test(page.url()), 'toucher Online l\'ouvre (adresse #/online)', page.url());
  await page.goBack(); n = await calme(page, (x) => !x.mode && x.s.online === 0);
  check(n.mode === null && !/#/.test(page.url()), 'touche Retour : l\'accueil', page.url());
  await page.mouse.move(100, b.y + 60); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(100, b.y + 60 - i * 6); await W(16); }
  const pendant = await nav(page);
  check(pendant.s.online > 0.05 && pendant.s.online < 0.6 && pendant.mode === null, `la feuille suit le doigt (${pendant.s.online.toFixed(2)})`);
  for (let i = 1; i <= 10; i++) { await page.mouse.move(100, b.y + 12 - i * 18); await W(12); }
  await page.mouse.up();
  n = await calme(page, (x) => x.mode === 'online' && x.s.online === 1);
  check(n.mode === 'online' && n.s.tv === -1, 'tirée vers le haut : Online ouverte, TV Mode sortie par le bas', n);
  // Tirer la barre du haut vers le bas referme.
  await page.mouse.move(200, 40); await page.mouse.down();
  for (let i = 1; i <= 14; i++) { await page.mouse.move(200, 40 + i * 22); await W(12); }
  await page.mouse.up();
  n = await calme(page, (x) => !x.mode && x.s.online === 0);
  check(n.mode === null && !/#/.test(page.url()), 'tirer la barre du haut vers le bas referme la feuille', page.url());

  // Local : les cartes.
  const ids = await page.evaluate(async () => {
    const { LOCAL_GAMES } = await import('/js/games/index.js'); const { RANGEES, DUREE, jeuxRangee } = await import('/js/rangees.js');
    const dans = new Set(RANGEES.flatMap((r) => jeuxRangee(r, LOCAL_GAMES).map((g) => g.id)));
    return { tous: LOCAL_GAMES.map((g) => g.id), sansRangee: LOCAL_GAMES.filter((g) => !dans.has(g.id)).map((g) => g.id), sansDuree: LOCAL_GAMES.filter((g) => !(g.id in DUREE)).map((g) => g.id) };
  });
  check(!ids.sansRangee.length && !ids.sansDuree.length, 'chaque jeu local est dans une envie et a une durée', ids);
  await page.locator('.mode-local').click();
  n = await calme(page, (x) => x.s.local === 1);
  check(/#\/local$/.test(page.url()) && n.n === ids.tous.length && n.carte === ids.tous[1], `Local : ${n.n} cartes`, n);
  const F = page.locator('.nv-feuille[data-m=local]');
  const milieu = F.locator(`.nv-carte[data-id="${n.carte}"]`);
  check(!recouvre(await milieu.boundingBox(), await page.locator('.nv-dock').boundingBox()), 'la carte du milieu ne passe pas sous la barre des modes');
  const centre = await milieu.locator('img').first().evaluate((i) => { const v = i.parentElement.getBoundingClientRect(), r = i.getBoundingClientRect(), s = getComputedStyle(i); const k = r.width / 540, g = (x) => +s.getPropertyValue(x); return { dx: r.left + (g('--x') + g('--w') / 2) * k - v.left - v.width / 2, dy: r.top + (g('--y') + g('--h') / 2) * k - v.top - v.height / 2, ok: i.naturalWidth > 0, l: g('--w') * k / v.width, h: g('--h') * k / v.height }; });
  check(centre.ok && Math.abs(centre.dx) < 2 && Math.abs(centre.dy) < 2 && Math.abs(Math.max(centre.l, centre.h) - 0.82) < 0.02, 'le dessin du jeu est centré et en grand dans sa carte', centre);
  await page.waitForFunction((id) => document.querySelector(`.nv-feuille[data-m=local] .nv-carte[data-id="${id}"] .nv-fine`)?.naturalWidth === 1620, n.carte, { timeout: 5000 });
  check(await page.locator('.nv-feuille[data-m=local] .nv-fine').count() === 1, 'la carte du milieu, et elle seule, passe en grande image');
  await shot(page, 'accueil-local');
  await F.locator('.nv-rail').evaluate((r) => { r.scrollLeft += r.querySelector('.nv-carte').offsetWidth * 2.1; }); await W(500);
  n = await calme(page);
  check(n.carte === ids.tous[3], 'glisser de côté change de carte (elle se cale au milieu)', n.carte);

  // Nombre de joueurs, envies.
  await F.locator('.nv-nb').click();
  await page.locator('.modal .chip-n', { hasText: /^4$/ }).click(); n = await calme(page);
  const a4 = await page.evaluate(async () => { const { fitsCount } = await import('/js/finder.js'); return (await import('/js/games/index.js')).LOCAL_GAMES.filter((g) => fitsCount(g, 4)).length; });
  check(n.n === a4 && a4 < ids.tous.length && /4/.test(await F.locator('.nv-nb').innerText()), `à 4 : ${n.n} jeux jouables seulement`, { n, a4 });
  check(!(await F.locator('.nv-envies button', { hasText: 'À deux' }).count()), 'à 4 : pas d\'envie « À deux »');
  await F.locator('.nv-envies button', { hasText: 'Bluff' }).click(); await W(600);
  n = await calme(page);
  const bluff = await F.locator('.nv-carte').evaluateAll((l) => l.map((e) => e.dataset.id));
  check(bluff.join() === 'imposteur,deuxverites', 'envie « Bluff » à 4 : ses jeux seulement', bluff);
  await F.locator('.nv-nb').click(); await page.locator('.modal .chip-n', { hasText: 'Peu importe' }).click(); await W(200);
  await F.locator('.nv-envies button', { hasText: 'Tous' }).click(); await W(500);

  // Le dé : un jeu au hasard, jamais un outil ni un des 3 derniers joués.
  await page.evaluate(() => localStorage.setItem('ambiance:recent', JSON.stringify(['dessin', 'imposteur', 'quiz'])));
  const tires = [];
  for (let i = 0; i < 3; i++) { const avant = (await nav(page)).carte; await F.locator('.nv-de').click(); await W(300); const x = await calme(page); tires.push(x.carte); check(x.carte !== avant, `le dé s'arrête sur un autre jeu (${x.carte})`); }
  check(!tires.some((t) => ['dessin', 'imposteur', 'quiz', 'doigt', 'outils'].includes(t)), 'le dé évite les derniers jeux joués et les outils', tires);

  // Tous les jeux d'un coup et recherche.
  await F.locator('.nv-grille').click(); n = await calme(page, (x) => x.vue === 'mosaique');
  check(await F.locator('.nv-tuile').count() === ids.tous.length, 'loupe : tous les jeux d\'un coup');
  const q = F.locator('.nv-cherche input');
  const noms = () => F.locator('.nv-tuile b').allInnerTexts();
  await q.fill('loup'); await W(100); check((await noms()).join() === 'Loup-garou', 'recherche « loup »', await noms());
  await q.fill('equipe'); await W(100); check((await noms()).length > 4, 'recherche par envie, sans accent (« equipe »)', await noms());
  await q.fill('dés'); await W(100); check((await noms()).includes('Yam\'s') && (await noms()).length < 6, 'recherche avec accent (« dés »)', await noms());
  await F.locator('.nv-nb').click(); await page.locator('.modal .chip-n', { hasText: /^4$/ }).click(); await W(300);
  await q.fill('loup'); await W(100);
  check(!(await noms()).length && /pour 4 joueurs/.test(await F.locator('.nv-vide').innerText()) && /Loup-garou/.test(await F.locator('.nv-vide').innerText()), 'jeu trouvé mais pas pour 4 : dit pourquoi');
  await F.locator('.nv-vide button').click(); await W(200);
  check((await noms()).join() === 'Loup-garou', '« Voir sans le nombre de joueurs »');
  await page.goBack(); n = await calme(page, (x) => x.vue === 'cartes');
  check(n.mode === 'local' && n.vue === 'cartes', 'touche Retour : les cartes, toujours dans Local', n);

  // Fiche : grandit, étoile, règles, Retour ; jouer puis Retour la retrouve.
  await F.locator('.nv-envies button', { hasText: 'Réfléchir' }).click(); await W(600); n = await calme(page);
  const jeu = n.carte, avantB = await F.locator(`.nv-carte[data-id="${jeu}"] .nv-pli`).boundingBox();
  await F.locator(`.nv-carte[data-id="${jeu}"] .nv-pli`).click(); await W(60);
  const mid = await page.locator('.nv-fiche').boundingBox();
  n = await calme(page, (x) => x.f === 1);
  const plein = await page.locator('.nv-fiche').boundingBox();
  check(n.fiche === jeu && mid.width < plein.width && mid.width >= avantB.width - 6 && plein.width === 390, 'la carte elle-même grandit en fiche', { avantB, mid, plein });
  await page.waitForFunction(() => document.querySelector('.nv-fiche .nv-fine')?.naturalWidth === 1620, null, { timeout: 5000 }).catch(() => {});
  const net = await page.locator('.nv-fiche .nv-fine').evaluate((i) => i.naturalWidth / (i.getBoundingClientRect().width * devicePixelRatio)).catch(() => 0);
  check(net > 0.9, 'fiche : image nette (autant de points que l\'écran)', net);
  const bas = await page.locator('.nv-fiche .loc-play').boundingBox();
  check(bas.y + bas.height < 664 && (await page.locator('.nv-autres button').allInnerTexts()).join() === 'Chacun son téléphone,Sur la télé', 'fiche : « Jouer » sans défiler, et les autres façons de jouer');
  await page.locator('.nv-etoile').click(); await W(200);
  check((await page.evaluate(() => localStorage.getItem('ambiance:favs'))) === JSON.stringify([jeu]) && await page.locator('.nv-etoile.on').count() === 1, 'étoile : ajouté aux favoris');
  await page.locator('.nv-bregles').click(); await W(500);
  check(await page.locator('.nv-regles').isVisible() && (await page.locator('.nv-regles').innerText()).length > 40, '« Comment on joue » : les règles se déplient');
  await page.goBack(); n = await calme(page, (x) => !x.fiche);
  check(n.mode === 'local' && n.carte === jeu && await F.locator('.nv-envies button', { hasText: 'Favoris' }).count() === 1, 'touche Retour : la fiche redevient la carte ; l\'envie « Favoris » apparaît', n);
  // Diep.io et Slither.io : leur menu plein écran s'ouvre tout de suite en Local, puis Retour ramène aux cartes.
  await F.locator('.nv-grille').click(); await calme(page, (x) => x.vue === 'mosaique');
  await F.locator('.nv-envies button', { hasText: 'Tous' }).click(); await W(300);
  for (const [id, nom, go] of [['diep', 'Diep.io', '.dp-menu-go'], ['slither', 'Slither.io', '.sl-menu-go']]) {
    await F.locator(`.nv-tuile[data-id=${id}]`).click();
    await page.waitForSelector(go, { timeout: 8000 }); await W(700);
    check(page.url().endsWith('#/' + id) && !(await page.locator('.nv-fiche, .nv-flot').count()), `toucher ${nom} en Local ouvre directement son menu`, page.url());
    await page.goBack(); n = await calme(page, (x) => x.vue === 'mosaique');
    check(n.mode === 'local' && !n.fiche, `Retour depuis le menu de ${nom} : les jeux, sans fiche`, n);
  }
  await page.goBack(); await calme(page, (x) => x.vue === 'cartes');
  await F.locator('.nv-envies button', { hasText: 'Réfléchir' }).click(); await W(600);
  while ((n = await calme(page)).carte !== jeu) { await F.locator(`.nv-carte[data-id="${jeu}"] .nv-pli`).click(); await W(500); }
  // Tirer la fiche vers le bas.
  await F.locator(`.nv-carte[data-id="${jeu}"] .nv-pli`).click(); await calme(page, (x) => x.f === 1);
  await page.mouse.move(200, 160); await page.mouse.down(); for (let i = 1; i <= 14; i++) { await page.mouse.move(200, 160 + i * 20); await W(12); } await page.mouse.up();
  n = await calme(page, (x) => !x.fiche); check(!n.fiche && n.mode === 'local', 'tirer la fiche vers le bas la referme');
  await F.locator(`.nv-carte[data-id="${jeu}"] .nv-pli`).click(); await calme(page, (x) => x.f === 1);
  await page.locator('.nv-fiche .loc-play').click();
  await page.waitForSelector('.game-screen .topbar'); await W(700);
  check(page.url().endsWith('#/' + jeu) && !(await page.locator('.nv, .nv-flot').count()), '« Jouer » ouvre le jeu (plus rien par-dessus)', page.url());
  await page.goBack(); n = await calme(page, (x) => x.fiche === jeu); await W(600);
  check(n.fiche === jeu && n.mode === 'local' && await F.locator('.nv-envies button[aria-pressed=true]').innerText() === 'Réfléchir' && !(await page.locator('.nv-flot').count()), 'Retour depuis le jeu : la fiche, dans la même envie', n);
  await page.goBack(); await calme(page, (x) => !x.fiche);
  // Barre des modes : le même jeu reste au milieu, et un seul Retour ramène à l'accueil.
  await page.locator('.nv-dock button', { hasText: 'Online' }).click(); n = await calme(page, (x) => x.s.online === 1);
  check(n.mode === 'online' && n.carte === jeu && /#\/online$/.test(page.url()), 'barre des modes : Online, avec le même jeu au milieu', n);
  await page.locator('.nv-dock button', { hasText: 'TV Mode' }).click(); n = await calme(page, (x) => x.s.tv === 1);
  check(/#\/tv$/.test(page.url()) && await page.getByLabel('Code affiché sur la télé').isVisible(), 'TV Mode sur un téléphone : on tape le code de la télé');
  await page.goBack(); n = await calme(page, (x) => !x.mode && x.s.tv === 0);
  check(n.mode === null && !/#/.test(page.url()), 'un seul Retour ramène à l\'accueil', page.url());
  // Changements très rapides, interrompus : la feuille finale est la bonne.
  await page.locator('.mode-local').click(); await W(60);
  for (const m of ['Online', 'TV Mode', 'Local', 'Online']) { await page.locator('.nv-dock button', { hasText: m }).evaluate((x) => x.click()); await W(70); }
  n = await calme(page, (x) => x.s.online === 1);
  check(n.mode === 'online' && n.s.local === 0 && n.s.tv === -1, 'modes changés très vite : tout finit à sa place', n);
  check((await page.locator('.nv-feuille[data-m=online] .nv-carte').count()) > 50, 'Online : la carte « Créer le salon » et les jeux en ligne');
  check(!errors.length, 'téléphone : aucune erreur JS', errors);
  await browser.close();
}

async function ordinateur() {
  const { browser, page, errors } = await open('', { viewport: { width: 1366, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' });
  await page.waitForSelector('.mode-card'); await calme(page, (n) => n.s.local === 0);
  const xs = await page.locator('.mode-card').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().left)));
  check(xs[0] < xs[1] && xs[1] < xs[2] && (await page.locator('.nv-titre').first().innerText()) === 'TV Mode', 'ordinateur : trois feuilles côte à côte, TV Mode en premier', xs);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  let n = await calme(page, (x) => x.s.local === 1);
  check(n.mode === 'local', 'clavier : flèches et Entrée ouvrent une feuille', n);
  const c0 = n.carte;
  await page.keyboard.press('ArrowRight'); await W(400); n = await calme(page); check(n.carte !== c0, 'clavier : → change de carte');
  await page.locator('.nv-feuille[data-m=local] .nv-cote.g').click(); await W(400); n = await calme(page); check(n.carte === c0, 'bouton ‹ : carte précédente');
  await page.evaluate(() => document.activeElement.blur());
  let c1; // (Diep.io et Slither.io n'ont pas de fiche en Local : on avance jusqu'au jeu suivant)
  do { await page.keyboard.press('ArrowRight'); await W(400); c1 = (await calme(page)).carte; } while (['diep', 'slither'].includes(c1));
  await page.keyboard.press('Enter'); n = await calme(page, (x) => x.f === 1);
  const r = await page.locator('.nv-fiche').boundingBox();
  check(n.fiche === c1 && r.x > 100 && r.width < 1000 && r.y >= 0 && r.y + r.height <= 720, 'Entrée : la fiche s\'ouvre au milieu, entière', r);
  await page.keyboard.press('Escape'); await calme(page, (x) => !x.fiche);
  await page.locator('.nv-feuille[data-m=local] .nv-nb').click(); await page.waitForSelector('.modal .chip-n'); await page.keyboard.press('Escape'); await W(600);
  n = await calme(page); check(n.mode === 'local' && !(await page.locator('.modal').count()), 'Échap ferme la fenêtre « On est combien ? », pas la feuille derrière', n);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('q'); await W(500); await page.keyboard.type('uiz');
  check(await page.locator('.nv-feuille[data-m=local] .nv-cherche input').inputValue() === 'quiz' && (await page.locator('.nv-feuille[data-m=local] .nv-tuile b').first().innerText()) === 'Le Quiz', 'taper des lettres lance la recherche');
  await page.keyboard.press('Escape'); await calme(page, (x) => x.vue === 'cartes'); await page.keyboard.press('Escape');
  n = await calme(page, (x) => !x.mode); check(n.mode === null && !/#/.test(page.url()), 'Échap : cartes, puis accueil', page.url());
  await page.goto('http://app.test/#/tv'); n = await calme(page, (x) => x.s.tv === 1);
  check(await page.getByRole('button', { name: 'Lancer la télé' }).isVisible() && await page.getByLabel('Code du salon à afficher').isVisible(), 'TV Mode sur un ordinateur : lancer la télé, ou afficher un salon');
  check(!errors.length, 'ordinateur : aucune erreur JS', errors);
  await browser.close();
}

/** Petits écrans, téléphone couché : tout tient ; animations réduites et mode allégé. */
async function tailles() {
  for (const [w, hh] of [[320, 568], [750, 342]]) {
    const { browser, page, errors } = await open('#/local', { viewport: { width: w, height: hh } });
    await calme(page, (x) => x.s.local === 1); await W(300);
    for (const m of ['Local', 'Online', 'TV Mode']) {
      await page.locator('.nv-dock button', { hasText: m }).click(); await W(700); await calme(page);
      const hors = await page.evaluate(() => {
        const n = document.querySelector('.nv').__nav(), f = document.querySelector(`.nv-feuille[data-m=${n.mode}]`), d = document.querySelector('.nv-dock').getBoundingClientRect(), out = [];
        for (const e of f.querySelectorAll('.nv-barre > button, .nv-entrer, .nv-tele, .nv-tele *, .nv-carte .nv-salon-in:not([inert]) > *')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > d.top + 1)) out.push(e.className + ' ' + Math.round(r.right) + ' ' + Math.round(r.bottom)); }
        const t = f.querySelector('.nv-titre').getBoundingClientRect(), b = [...f.querySelectorAll('.nv-barre > button')][1]?.getBoundingClientRect(); if (b && t.right > b.left) out.push('titre sous un bouton');
        return out;
      });
      check(!hors.length, `${w} × ${hh}, ${m} : rien ne dépasse`, hors);
    }
    check(!errors.length, `${w} × ${hh} : aucune erreur JS`, errors);
    await browser.close();
  }
  const { browser, page, errors } = await open('', { reducedMotion: 'reduce' });
  await page.waitForSelector('.mode-card'); await page.locator('.mode-local').click(); await W(120);
  let n = await nav(page); check(n.s.local === 1 && !n.bouge, 'animations réduites : la feuille est ouverte tout de suite', n);
  await page.locator('.nv-feuille[data-m=local] .nv-de').click(); await W(60);
  await page.locator(`.nv-feuille[data-m=local] .nv-carte[data-id="${(await nav(page)).carte}"] .nv-pli`).click(); await W(120);
  n = await nav(page); check(n.f === 1, 'animations réduites : la fiche aussi');
  await page.locator('.nv-fiche .loc-play').click(); await page.waitForSelector('.game-screen .topbar, .game-screen button', { timeout: 8000 });
  check(!(await page.locator('.nv-flot').count()) && !errors.length, 'animations réduites : le jeu s\'ouvre sans inondation', errors);
  await browser.close();
}

run(async () => { await Promise.all([telephone(), ordinateur(), tailles()]); });
