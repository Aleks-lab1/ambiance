// TV Mode de bout en bout (faux relais, https) : la télé (1280 × 720) crée le salon elle-même, 3 téléphones
// la rejoignent avec le lien du QR code. Le premier arrivé est le chef 👑 : il choisit et lance les jeux, les
// autres votent (votes affichés chez tous et à la télé). Le chef part : le suivant prend la relève. La page de
// la télé est rechargée en pleine partie : elle reprend, les joueurs reviennent. La télé ferme : tout le monde
// est prévenu.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const txt = (p) => p.locator('body').innerText();
async function until(page, fn, ms = 30000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 300)) if (await fn()) return true;
  return false;
}

run(async () => {
  const { browser, phone, errors } = await relayWorld();
  const tv = await phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  const bob = await phone(), chloe = await phone(), david = await phone();

  // ---- La télé : accueil → TV Mode → Lancer la télé ----
  await tv.goto(URL); await W(tv, 500);
  await tv.locator('.mode-card', { hasText: 'TV Mode' }).click(); await W(tv, 400);
  check(/#\/tv$/.test(tv.url()) && await tv.getByRole('button', { name: 'Lancer la télé' }).count() === 1, 'TV Mode : écran de départ avec « ▶ Lancer la télé »');
  await tv.getByRole('button', { name: 'Lancer la télé' }).click();
  await tv.waitForSelector('.tv-bigcode', { timeout: 30000 });
  const code = (await tv.locator('.tv-bigcode').innerText()).trim();
  check(/^[A-Z]{4}$/.test(code) && await tv.locator('.tv-bigqr svg').count() === 1, `télé : salon ${code} créé, grand QR code`);
  check(/premier joueur arrivé sera le chef/.test(await txt(tv)), 'télé : « le premier joueur arrivé sera le chef »');
  // Le QR code de la télé mène à « #/join/CODE/tv » : le téléphone qui le scanne passe en plein écran.
  const qrTv = await tv.evaluate((c) => {
    const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#/join/' + c + '/tv'); q.make();
    const d = document.createElement('div'); d.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    return d.innerHTML === document.querySelector('.tv-bigqr').innerHTML;
  }, code);
  check(qrTv, 'télé : le QR code mène à « #/join/' + code + '/tv » (lien des manettes)');

  // ---- Les téléphones scannent le QR code (lien #/join/CODE/tv) ; David tape le code (lien #/join/CODE) ----
  const plein = (p) => p.evaluate(() => !!document.fullscreenElement);
  const enPlein = {};
  for (const [p, n, lien] of [[bob, 'Bob', '/tv'], [chloe, 'Chloé', '/tv'], [david, 'David', '']]) {
    await p.goto(URL + '#/join/' + code + lien);
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    check(!(await plein(p)), `${n} : pas de plein écran avant de toucher « Rejoindre »`);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
    await p.waitForSelector('.sal-jeux', { timeout: 40000 });
    enPlein[n] = await plein(p);
  }
  check(enPlein.Bob && enPlein.Chloé, 'QR code de la télé : « Rejoindre » passe le téléphone en plein écran (sans la barre du navigateur)', enPlein);
  check(!enPlein.David && /#\/join\/[A-Z]{4}$/.test(david.url()) && /#\/join\/[A-Z]{4}\/tv$/.test(bob.url()), 'code tapé : pas encore de plein écran (on ne savait pas que c\'était la télé) ; le lien garde « /tv »', [enPlein.David, david.url()]);
  check(await until(tv, async () => /David/.test(await tv.locator('.tv-bubbles').innerText())), 'télé : les 3 joueurs apparaissent');
  check(/Bob choisit le jeu/.test(await txt(tv)), 'télé : Bob, premier arrivé, est le chef 👑');
  check(/pour le lancer/i.test(await txt(bob)) && /pour voter/i.test(await txt(chloe)), 'Bob choisit le jeu, Chloé et David votent');
  check(!(await bob.locator('.room-code').count()), 'les téléphones n\'affichent pas le code (il est sur la télé)');
  await bob.locator('.sal-envies [data-e="tele"]').click(); await W(bob, 400);
  check(await bob.locator('.sal[data-m="tv"]').count() === 1 && /Dans la foule/.test(await bob.locator('.sal-jeux').innerText()), 'salon de la télé : puce « Spécial télé », avec « Dans la foule »');
  await bob.locator('.sal-envies [data-e="tout"]').click(); await W(bob, 400);

  // ---- Votes ----
  // Le jeu touché s'ouvre en fiche (comme dans Local) : on y vote.
  await salon.ouvrirFiche(chloe, 'Le Quiz');
  check(/Voter pour ce jeu/.test(await chloe.locator('.loc-fiche .loc-play').innerText()), 'TV Mode : la case touchée s\'ouvre en fiche avec « Voter pour ce jeu »');
  await chloe.locator('.loc-fiche .loc-play').click(); await W(chloe, 300);
  await salon.fermerFiche(chloe);
  await salon.voter(david, 'Le Quiz');
  check(await plein(david), 'salon du TV Mode : le premier toucher de David le passe en plein écran');
  await W(bob, 800);
  check(await bob.locator('.sal-jeux .sal-carte', { hasText: 'Le Quiz' }).first().locator('.sal-av').count() === 2, 'chez le chef : 2 pastilles (Chloé, David) sur Le Quiz');
  check(/Le Quiz/.test(await tv.locator('.tv-votes').innerText()) && /2/.test(await tv.locator('.tv-vote').first().innerText()), 'télé : les votes s\'affichent (Le Quiz : 2)');
  await salon.voter(david, 'Le Quiz'); await W(bob, 600);
  check(await bob.locator('.sal-jeux .sal-carte', { hasText: 'Le Quiz' }).first().locator('.sal-av').count() === 1, '« Retirer mon vote » dans la fiche');
  check(/Ton vote : .*Le Quiz/.test(await chloe.locator('.lobby-bar').innerText()), 'Chloé voit son vote en bas de l\'écran');

  // ---- Le chef ouvre la fiche du jeu et le lance ----
  await salon.ouvrirFiche(bob, 'Le Quiz');
  check(/Lancer Le Quiz/.test(await bob.locator('.loc-fiche .loc-play').innerText()) && await bob.locator('.loc-fiche .sal-fiche-votes .sal-av').count() === 1, 'chef : fiche avec « Lancer Le Quiz » et le vote de Chloé');
  await tv.waitForFunction(() => /Le Quiz/.test(document.querySelector('.tv-next')?.innerText || ''), null, { timeout: 10000 })
    .then(() => check(true, 'télé : le jeu ouvert par le chef est annoncé'), () => check(false, 'télé : le jeu ouvert par le chef est annoncé'));
  await bob.locator('.loc-fiche .loc-play').click(); await W(bob, 300);
  // Le chef choisit le thème (ou « Tout mélanger ») avant que le Quiz ne commence.
  check(/Quel thème/.test(await bob.locator('.modal').innerText().catch(() => '')) && await bob.locator('.modal .theme-tile').count() === 10, 'Quiz : le chef choisit le thème (Tout mélanger + 9 thèmes)');
  await bob.locator('.modal .theme-tile', { hasText: 'Histoire' }).click();
  await chloe.waitForSelector('.quiz-opt', { timeout: 15000 });
  check(/Histoire/.test(await chloe.locator('.qcard .jn-theme').first().innerText()), 'Quiz : la question est bien du thème choisi (Histoire)');
  await tv.waitForSelector('.tv-opt', { timeout: 15000 });
  check(true, 'Le Quiz lancé : sur les téléphones et en grand sur la télé');
  check(await bob.getByRole('button', { name: /Révéler maintenant/ }).count() === 1 && !(await chloe.getByRole('button', { name: /Révéler maintenant/ }).count()), 'seul le chef a les boutons de l\'hôte');

  // ---- La page de la télé est rechargée en pleine partie : elle reprend ----
  const tctx = tv.context();
  await tv.close();
  const tv2 = await tctx.newPage();
  tv2.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await tv2.goto(URL); await W(tv2, 600);
  check(/n'est pas finie/.test(await tv2.locator('.resume-card').innerText().catch(() => '')), 'télé rechargée : « Ta partie … n\'est pas finie » sur l\'accueil');
  await tv2.locator('.resume-card button', { hasText: 'Reprendre' }).click();
  await tv2.waitForSelector('.tv-opt', { timeout: 20000 });
  check(true, 'télé : la partie reprend sur le Quiz');
  check(await until(tv2, async () => !(await chloe.locator('.conn-banner.live').count()) && !(await bob.locator('.conn-banner.live').count()), 45000), 'les joueurs sont revenus tout seuls');

  // ---- Le chef s'en va : Chloé prend la relève ----
  await bob.close();
  // Départ vu par la télé au bout de ~50 s au plus (page fermée sans prévenir), puis le chef passe au suivant.
  const chef = () => tv2.evaluate(() => { const s = JSON.parse(localStorage.getItem('ambiance:host-save')); return s.room.players.find((p) => p.pid === s.room.host)?.name; });
  check(await until(chloe, async () => (await chef()) === 'Chloé' && await chloe.getByRole('button', { name: /Révéler maintenant|Question suivante|Voir le classement/ }).count() > 0, 75000), 'Bob parti : Chloé devient le chef 👑 (et a les boutons de l\'hôte)', await chef());

  // ---- Dans la foule (jeu réservé au TV Mode, en temps réel) : la chef le lance, les téléphones deviennent des manettes ----
  await chloe.getByRole('button', { name: 'Menu de la partie' }).click(); await W(chloe, 300);
  await chloe.getByRole('button', { name: 'Retour au salon' }).click();
  await chloe.waitForSelector('.sal-jeux', { timeout: 15000 });
  await salon.lancer(chloe, 'Dans la foule');
  await chloe.waitForSelector('.fp-stick', { timeout: 15000 });
  await david.waitForSelector('.fp-stick', { timeout: 15000 });
  await tv2.waitForSelector('.foule-cv', { timeout: 15000 });
  check(/Manche 1 \/ 5/.test(await tv2.locator('.tv-stage').innerText()), 'Dans la foule : la place s\'affiche sur la télé, les téléphones ont leur manette');
  // Jeu en temps réel : la télé espace son enregistrement (15 s après un événement, 30 s au plus entre deux) : lectures de 45 s.
  const hostGs = () => tv2.evaluate(() => { const s = JSON.parse(localStorage.getItem('ambiance:host-save')); return s.game && s.game.gs; });
  const SAUVE = 45000;
  check(await until(tv2, async () => { const g = await hostGs(); return g && g.phase === 'play'; }, SAUVE), 'Dans la foule : la télé fait tourner la partie (compte à rebours, puis « Partez ! »)');
  const st = await chloe.locator('.fp-stick').boundingBox();
  await chloe.mouse.move(st.x + st.width / 2, st.y + st.height / 2); await chloe.mouse.down();
  await chloe.mouse.move(st.x + st.width / 2 + 60, st.y + st.height / 2, { steps: 5 });
  const cpid = await chloe.evaluate(() => JSON.parse(localStorage.getItem('ambiance:seat') || 'null')?.pid);
  check(await until(tv2, async () => { const g = await hostGs(); return g && g.input && Object.entries(g.input).some(([p, v]) => (!cpid || p === cpid) && v.d === 0); }, SAUVE), 'la manette de Chloé arrive à la télé (vers la droite), par le réseau');
  await chloe.mouse.up();

  // ---- La course des radeaux (TV Mode, temps réel, équipes) : la chef lance la course, la jauge arrive en message privé ----
  await chloe.getByRole('button', { name: 'Menu de la partie' }).click(); await W(chloe, 300);
  await chloe.getByRole('button', { name: 'Retour au salon' }).click();
  await chloe.waitForSelector('.sal-jeux', { timeout: 15000 });
  await salon.lancer(chloe, 'La course des radeaux');
  await chloe.getByRole('button', { name: "C'est parti !" }).waitFor({ timeout: 15000 });
  const vuDavid = await until(david, async () => /Tu es dans l'équipe/.test(await txt(david)), 15000);
  // Bob (parti) compte encore pendant son délai de grâce : 2 ou 3 radeaux selon le moment.
  check(vuDavid && await tv2.locator('.rdx-tv-team').count() >= 2,
    'radeaux : la chef forme les équipes, David et la télé les voient', [vuDavid, await tv2.locator('.rdx-tv-team').count(), (await txt(david)).slice(0, 200)]);
  await chloe.getByRole('button', { name: "C'est parti !" }).click();
  await tv2.waitForSelector('.rdx-tv:not(.hidden) canvas.rdx-cv', { timeout: 15000 });
  await david.waitForSelector('.mt:not(.hidden) .mt-droite', { timeout: 15000 });
  check(await until(tv2, async () => { const g = await hostGs(); return g && g.phase === 'course'; }, SAUVE), 'radeaux : la course part sur la télé');
  // Téléphone debout : « Tourne ton téléphone » couvre la manette (elle ne se joue qu'à l'horizontale) ; couché : la manette.
  check(await david.locator('.mt-tourne').isVisible() && await david.evaluate(() => document.documentElement.classList.contains('manette-on')), 'radeaux : téléphone debout → « Tourne ton téléphone »');
  await david.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await W(david, 300);
  await david.setViewportSize({ width: 664, height: 390 }); await W(david, 400);
  check(!(await david.locator('.mt-tourne').isVisible()) && await david.locator('.mt-bouton').isVisible(), 'radeaux : téléphone couché → la manette (joystick, « Péter »)');
  const pet = await david.locator('.mt-droite').boundingBox();
  await david.mouse.move(pet.x + pet.width / 2, pet.y + pet.height / 2); await david.mouse.down();
  const jauge = () => david.locator('.mt-bouton').evaluate((e) => Number(e.style.getPropertyValue('--mt-k')) || 0);
  check(await until(david, async () => (await jauge()) > 0.2, 15000), 'radeaux : David pète, sa jauge revient de la télé sur son téléphone (message privé)', await jauge());
  // Diagnostic de la télé : la liaison de chaque téléphone (js/online/tele-qualite.js).
  await tv2.getByRole('button', { name: 'Diagnostic de l\'image' }).click();
  const diagTxt = await tv2.locator('.tv-diag').innerText();
  check(/David : (relais|direct)/.test(diagTxt) && /Chloé : (relais|direct)/.test(diagTxt) && /images par seconde/.test(diagTxt), 'diagnostic de la télé : images par seconde et liaison de chaque téléphone', diagTxt);
  await david.mouse.up();

  // ---- La télé ferme le salon ----
  const avant = await plein(chloe);
  await tv2.locator('.tv-head button[aria-label="Fermer la télé"]').click(); await W(tv2, 300);
  await tv2.locator('.modal .btn', { hasText: 'Quitter' }).click();
  check(await until(chloe, async () => /L'hôte a fermé la partie/.test(await txt(chloe)), 10000), 'télé fermée : les joueurs sont prévenus');
  await chloe.locator('.modal .btn', { hasText: 'OK' }).click(); await W(chloe, 500);
  check(avant && !(await plein(chloe)) && await chloe.locator('.mode-card').count() === 3 && !(await chloe.locator('.game-screen').count()), 'Chloé revient toute seule à l\'accueil (feuille TV Mode), fin du plein écran', avant);
  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer/.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
