// De bout en bout : 3 téléphones, PeerJS bloqué → connexion par le faux relais MQTT, vrai salon,
// lancement de « Tu préfères » puis retour au salon et « Bataille navale » (le jeu touché s'ouvre en fiche,
// comme dans Local : le chef le lance depuis la fiche, les autres y votent).
// DOWN=shiftr node relay/lobby-relay.test.cjs : simule la panne du 1er serveur relais.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const { shot } = require('../lib/pw-helper.cjs');
const salon = require('../lib/salon.cjs');

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld({ down: process.env.DOWN });
  const host = await phone(), c1 = await phone(), c2 = await phone();
  await host.goto('http://app.test/#/tupreferes'); await host.waitForTimeout(800);
  await host.getByRole('button', { name: /Jouer en ligne/ }).click();
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  check(/^[A-Z0-9]{4,}$/.test(code), 'code de partie affiché', code);
  for (const [p, n] of [[c1, 'Bob'], [c2, 'Chloé']]) {
    await p.goto('http://app.test/#/join/' + code);
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
  }
  await host.waitForFunction(() => /Bob/.test(document.body.innerText) && /Chloé/.test(document.body.innerText), null, { timeout: 45000 });
  check(true, 'Bob et Chloé ont rejoint par le relais');
  // Le code est suspendu dans la pièce, chez tout le monde ; le toucher ouvre « Inviter » (QR code, lien).
  check((await host.locator('.sal-piece .sal-enseigne .room-code').innerText()).trim() === code && (await c1.locator('.sal-enseigne .room-code').innerText()).trim() === code, 'salon : le code est accroché dans la pièce, chez le chef et chez les joueurs');
  await host.locator('.sal-enseigne').click(); await host.waitForTimeout(500);
  check(await host.locator('.sal-inviter .sal-qr-grand svg').count() === 1 && (await host.locator('.sal-code-grand').innerText()).trim() === code && await host.locator('.sal-inviter .btn', { hasText: 'Partager le lien' }).count() === 1, 'enseigne touchée : QR code et code en grand, « Partager le lien »');
  await host.locator('.modal .btn', { hasText: 'Fermer' }).click();
  // La pièce des personnages est la plus grande chose de l'écran, et rien ne défile.
  const place = await host.evaluate(() => ({ piece: document.querySelector('.sal-piece').offsetHeight, table: document.querySelector('.sal-table').offsetHeight, deborde: document.documentElement.scrollHeight - innerHeight, bas: innerHeight - document.querySelector('.lobby-bar').getBoundingClientRect().bottom }));
  check(place.piece >= 200 && place.deborde <= 0 && place.bas >= 0, 'salon : la pièce est grande, tout tient dans l\'écran', place);
  check(await host.locator('.lobby-players .sal-av').count() === 3, 'joueurs : une pastille (initiale) par joueur');
  // Les jeux rangés par envie, comme dans Local.
  await c1.waitForSelector('.sal-jeux', { timeout: 15000 });
  const uniq = (p) => p.evaluate(() => new Set([...document.querySelectorAll('.sal-jeux .sal-carte')].map((t) => t.dataset.id)).size);
  check(/Touche un jeu pour voter/i.test(await c1.locator('.lobby-bar').innerText()), 'Bob (joueur) : « Touche un jeu pour voter »');
  check(await host.locator('.sal-envies button').count() >= 8 && await host.locator('.sal-envies [data-e="enligne"]').count() === 1, 'salon : jeux rangés par envie, avec « Seulement en ligne »');
  check(!(await c1.locator('.sal-carte', { hasText: 'Dans la foule' }).count()) && !(await host.locator('.sal-carte', { hasText: 'Dans la foule' }).count()), 'salon Online : pas de « Dans la foule » (jeu réservé au TV Mode)');
  // Les joueurs votent pour le jeu qu'ils veulent ; tout le monde voit leurs pastilles sur le jeu.
  // Le jeu touché s'ouvre d'abord en grand (fiche), comme dans Local : on vote depuis la fiche.
  await salon.ouvrirFiche(c1, 'Bataille navale');
  check(await c1.locator('.loc-fiche').count() === 1 && /Bataille navale/.test(await c1.locator('.loc-fiche h2').innerText()), 'Bob : la case touchée s\'ouvre en fiche (Bataille navale en grand)');
  check(/Voter pour ce jeu/.test(await c1.locator('.loc-fiche .loc-play').innerText()) && !(await c1.locator('.loc-fiche', { hasText: /Lancer/ }).count()), 'fiche de Bob (joueur) : « Voter pour ce jeu », pas de « Lancer »');
  check(await c1.locator('.loc-fiche details.loc-rules').count() === 1 && await c1.locator('.loc-fiche .loc-memes .sal-carte').count() > 0, 'fiche : règles repliées et « Dans le même esprit »');
  check(!(await c1.locator('.sal-jeux .sal-carte', { hasText: 'Bataille navale' }).first().locator('.sal-av').count()), 'ouvrir la fiche ne vote pas encore');
  await c1.locator('.loc-fiche .loc-play').click();
  await c1.waitForSelector('.loc-fiche .sal-fiche-ok', { timeout: 10000 }).then(() => check(true, 'Bob vote depuis la fiche : « Tu as voté pour ce jeu »'), () => check(false, 'Bob vote depuis la fiche'));
  check(!(await c1.evaluate(() => !!document.fullscreenElement)) && !(await host.evaluate(() => !!document.fullscreenElement)), 'salon Online (sans télé) : pas de plein écran, même après des touchers');
  await c1.waitForSelector('.loc-fiche .sal-fiche-votes:not(.hidden) .sal-av', { timeout: 10000 }).then(() => check(true, 'fiche : « Demandé par » avec la pastille de Bob'), () => check(false, 'fiche : pastille de Bob'));
  check(/2 à 16 joueurs|2 joueurs et plus/.test(await c1.locator('.loc-fiche .loc-facts').innerText()), 'fiche : nombre de joueurs en ligne (au moins 2)', await c1.locator('.loc-fiche .loc-facts').innerText());
  await shot(c1, 'salon-fiche-vote');
  await salon.fermerFiche(c1);
  await host.waitForFunction(() => { const t = [...document.querySelectorAll('.sal-jeux .sal-carte')].find((x) => /Bataille navale/.test(x.innerText)); return t && [...t.querySelectorAll('.sal-votes .sal-av')].map((a) => a.textContent).join('') === 'B'; }, null, { timeout: 10000 })
    .then(() => check(true, 'l\'hôte voit le vote de Bob (pastille « B » sur Bataille navale)'), () => check(false, 'l\'hôte voit le vote de Bob'));
  check(/Demandés\s*1/.test(await host.locator('.sal-envies [data-e="demandes"]').innerText()) && await host.locator('.lobby-players .pl-bulle [aria-label="Bob demande Bataille navale"]').count() === 1, 'hôte : puce « Demandés 1 », et une bulle Bataille navale au-dessus de la tête de Bob');
  await salon.voter(c2, 'Bataille navale');
  await c1.waitForFunction(() => document.querySelectorAll('.sal-jeux .sal-carte .sal-av').length === 2, null, { timeout: 10000 })
    .then(() => check(true, 'Chloé vote pareil : 2 pastilles chez Bob'), () => check(false, 'Chloé vote pareil : 2 pastilles chez Bob'));
  await salon.ouvrirFiche(c2, 'Bataille navale');
  check(/Retirer mon vote/.test(await c2.locator('.loc-fiche .sal-fiche-act').innerText()), 'Chloé rouvre la fiche : « Retirer mon vote »');
  // La touche Retour du téléphone referme la fiche sans quitter le salon.
  await c2.goBack(); await c2.waitForTimeout(900);
  check(!(await c2.locator('.loc-fiche').count()) && await c2.locator('.sal-jeux').count() === 1 && !(await c2.locator('.modal').count()), 'Retour : la fiche se ferme, on reste dans le salon');
  await salon.voter(c2, 'Bataille navale');
  await c1.waitForFunction(() => document.querySelectorAll('.sal-jeux .sal-carte .sal-av').length === 1, null, { timeout: 10000 })
    .then(() => check(true, '« Retirer mon vote » : la pastille de Chloé disparaît'), () => check(false, 'retirer son vote'));
  await host.waitForTimeout(400);
  await shot(host, 'salon-votes');
  // Puces d'envie, puis tous les jeux d'un coup avec la recherche (loupe), et la touche Retour.
  const cartes = host.locator('.sal-jeux .sal-carte');
  const tous = await cartes.count();
  await host.locator('.sal-envies [data-e="tete"]').click(); await host.waitForTimeout(500);
  const nTete = await cartes.count();
  check(nTete >= 10 && nTete < tous && await host.locator('.sal-envies [data-e="tete"][aria-pressed="true"]').count() === 1, 'salon : la puce « Réfléchir » ne montre que ses jeux', [nTete, tous]);
  await host.locator('.sal-envies [data-e="tout"]').click(); await host.waitForTimeout(300);
  await host.locator('.sal-loupe').click(); await host.waitForTimeout(900);
  await host.locator('.sal-cherche input').fill('bataille');
  check(await cartes.count() === 1 && /Bataille navale/.test(await cartes.first().innerText()) && !(await host.locator('.sal-piece').isVisible()), 'loupe : tous les jeux d\'un coup, la recherche trouve Bataille navale');
  await host.locator('.sal-cherche input').fill('zzzz');
  check(/Aucun jeu/.test(await host.locator('.sal-vide').innerText()), 'recherche sans résultat : c\'est dit');
  await host.keyboard.press('Escape'); await host.waitForTimeout(900);
  check(await host.locator('.sal-piece').isVisible(), 'Échap : retour à la pièce');
  await host.locator('.sal-loupe').click(); await host.waitForTimeout(900);
  await host.goBack(); await host.waitForTimeout(900);
  check(await host.locator('.sal-piece').isVisible() && await cartes.count() === tous && /#\/(online|join)/.test(host.url()) && !(await host.locator('.modal').count()), 'salon : la touche Retour revient à la pièce sans quitter le salon', host.url());
  const picks = await uniq(host);
  console.log('  (jeux proposés dans le salon : ' + picks + ')');
  check(picks === 58, 'le salon propose tous les jeux en ligne (sauf Dans la foule et La Grande Course, TV Mode ; La course des radeaux, Paper.io, Slither.io et Diep.io comprises)', picks);
  await host.getByRole('button', { name: /Lancer Tu préfères/ }).click();
  await c1.waitForSelector('.tp-opt', { timeout: 15000 });
  for (const p of [host, c1, c2]) await p.locator('.tp-opt').first().click();
  await c1.waitForSelector('.bar-res', { timeout: 10000 });
  check(true, 'Tu préfères : les votes circulent');
  await host.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await host.waitForTimeout(250);
  await host.locator('.modal .btn', { hasText: /Retour au salon/ }).click(); await host.waitForTimeout(500);
  // Le chef touche un jeu : il s'ouvre en fiche avec « Lancer » et les réglages ; le jeu est aussi choisi (barre du bas).
  await salon.ouvrirFiche(host, 'Bataille navale');
  check(/Lancer Bataille navale/.test(await host.locator('.loc-fiche .loc-play').innerText()) && await host.locator('.loc-fiche .btn', { hasText: 'Réglages du jeu' }).count() === 1, 'chef : la fiche propose « Lancer Bataille navale » et les réglages');
  await c1.waitForFunction(() => /a choisi : .*Bataille navale/.test(document.querySelector('.pick-info').innerText), null, { timeout: 10000 })
    .then(() => check(true, 'les joueurs voient le jeu choisi par le chef'), () => check(false, 'les joueurs voient le jeu choisi par le chef'));
  await shot(host, 'salon-fiche-chef');
  await host.locator('.loc-fiche .loc-play').click();
  await c1.waitForSelector('.bn-grid', { timeout: 15000 });
  check(!(await host.locator('.loc-fiche').count()) && !(await host.evaluate(() => document.documentElement.classList.contains('loc-lock'))), '« Lancer » : Bataille navale part chez les joueurs, la fiche se ferme');
  // Mode sans parler : l'hôte l'active dans le salon, les jeux où il faut parler disparaissent, Undercover passe à l'écrit.
  await host.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await host.waitForTimeout(250);
  await host.locator('.modal .btn', { hasText: /Retour au salon/ }).click(); await host.waitForTimeout(500);
  await host.locator('.sal-muet').click(); await host.waitForTimeout(600);
  const silentPicks = await uniq(host);
  check(silentPicks === picks - 12 && !(await host.locator('.sal-jeux .sal-carte', { hasText: 'Heads Up!' }).count()), 'sans parler : 12 jeux cachés dans le salon', [picks, silentPicks]);
  await c1.waitForFunction(() => !!document.querySelector('.sal-muet.on:not(.hidden)'), null, { timeout: 10000 });
  check(true, 'les joueurs voient que le mode sans parler est activé');
  await shot(host, 'silent-lobby');
  await salon.lancer(host, 'Undercover');
  await c1.waitForFunction(() => /Les indices/.test(document.body.innerText), null, { timeout: 15000 });
  const writers = [];
  for (const p of [host, c1, c2]) if (await p.locator('form.chat-form').count()) writers.push(p);
  check(writers.length === 1, 'Undercover écrit : un seul joueur a le champ pour écrire son indice', writers.length);
  await writers[0].locator('form.chat-form .input').fill('mystère');
  await writers[0].locator('form.chat-form button').click();
  await c2.waitForFunction(() => /mystère/.test(document.body.innerText), null, { timeout: 10000 });
  check(true, 'l\'indice écrit arrive chez tout le monde');
  // Mot mystère dans un vrai salon : chez l'hôte (son écran reçoit sa vue sans passer par le réseau), le mot tapé
  // reste sur sa ligne après Entrée et la ligne suivante est vide (bug : il fallait l'effacer à chaque essai).
  await host.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await host.waitForTimeout(250);
  await host.locator('.modal .btn', { hasText: /Retour au salon/ }).click(); await host.waitForTimeout(500);
  await salon.lancer(host, 'Wordle');
  await host.waitForSelector('.mm-grid', { timeout: 20000 });
  const words = await host.evaluate(async () => { const { loadDico } = await import('/js/bonmot-core.js'); const d = await loadDico(); return d.playable(5, 5).slice(0, 80).map((x) => x.n).filter((w) => /^[a-z]{5}$/.test(w)).slice(0, 2); });
  const mmRow = (p, r) => p.evaluate((r) => [...document.querySelectorAll('.mm-grid .mm-row')[r].children].map((c) => c.textContent).join(''), r);
  for (const [k, w] of words.entries()) {
    await host.keyboard.type(w); await host.keyboard.press('Enter');
    await host.waitForFunction((k) => document.querySelectorAll('.mm-grid .mm-row')[k].querySelector('.mm-cell.good, .mm-cell.near, .mm-cell.absent, .mm-cell.flip'), k, { timeout: 8000 }).catch(() => {});
    await host.waitForTimeout(300);
    check((await mmRow(host, k)) === w.toUpperCase() && (await mmRow(host, k + 1)) === '', `Mot mystère (hôte, vrai salon) : essai ${k + 1} sur sa ligne, la ligne suivante est vide`, [await mmRow(host, k), await mmRow(host, k + 1)]);
  }
  await c1.keyboard.type(words[0]); await c1.keyboard.press('Enter');
  await c1.waitForFunction(() => document.querySelectorAll('.mm-grid .mm-row')[0].querySelector('.mm-cell.flip'), null, { timeout: 10000 }).catch(() => {});
  check((await mmRow(c1, 0)) === words[0].toUpperCase() && (await mmRow(c1, 1)) === '', 'Mot mystère (joueur, par le relais) : pareil', [await mmRow(c1, 0), await mmRow(c1, 1)]);
  check(broker.stats.published > 0, 'des messages sont passés par le relais', broker.stats.published);
  const real = errors.filter((e) => !/PeerJS|ERR_FAILED/.test(e)); // PeerJS est bloqué exprès
  check(!real.length, 'aucune erreur JS (hors PeerJS bloqué exprès)', real);
  await browser.close();
});
