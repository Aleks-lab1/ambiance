// Mise en page selon la taille de l'écran (demande de l'utilisateur, décembre 2026 : « sur un petit écran de PC, il faut
// faire défiler en plein jeu », « on ne voit presque plus les pièces quand la couleur s'ajoute », « en grand écran, des
// bords sont coupés et toute la place n'est pas utilisée ») : petit PC 1280 × 600, grand écran 1920 × 1000, téléphone.
const { mp } = require('../lib/mp.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const PC = { viewport: { width: 1280, height: 600 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };
const GRAND = { viewport: { width: 1920, height: 1000 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };

/** Une seule vue du simulateur (joueur `voir`), rangée comme dans le salon (barre du haut + jeu), à la taille de l'écran. */
async function seul(t, w, hh, voir = 'A') {
  await t.page.setViewportSize({ width: w, height: hh });
  await t.page.evaluate((voir) => {
    const H = window.__h;
    window.__act = (pid, a) => { let ok = false; try { ok = H.G.action(H.room, H.s, pid, a, H.api); } catch (e) { H.log.push('ERR ' + e.message); } if (ok) H.push(); return ok; };
    const wrap = document.querySelector('#app > div');
    wrap.style.cssText = 'display:flex;flex-direction:column;flex:1';
    for (const el of wrap.children) el.style.cssText = el.id === 'v-' + voir ? '' : 'position:absolute;left:-9999px;width:390px';
    const me = document.getElementById('v-' + voir);
    const bar = document.createElement('div'); bar.className = 'topbar'; bar.style.cssText = 'height:44px;flex:none';
    const body = document.createElement('div'); body.className = 'col grow'; body.style.gap = '14px';
    body.append(...me.childNodes); me.append(bar, body);
  }, voir);
  await W(400);
}
/** Ce qu'il faudrait faire défiler (px). */
const deborde = (page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const boite = (page, sel) => page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
const affichage = (page, sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).display);

run(async () => {
  console.log('Quiz en ligne sur un petit écran de PC (1280 × 600)');
  let t = await mp('/js/online/race.js', 'raceQuiz', { count: 5 }, 4);
  await seul(t, 1280, 600);
  check(await deborde(t.page) <= 2, 'la question tient dans l\'écran', await deborde(t.page));
  await t.page.evaluate(() => { window.__act('A', { type: 'answer', v: 0 }); window.__act('B', { type: 'answer', v: 1 }); window.__act('A', { type: 'next' }); });
  await W(900);
  check(await deborde(t.page) <= 2, 'la réponse révélée et les scores tiennent aussi (rien à faire défiler)', await deborde(t.page));
  check(await affichage(t.page, '#v-A .jeu-cote') === 'grid', 'deux colonnes sur un écran couché');
  const q = await boite(t.page, '#v-A .jeu-main'), side = await boite(t.page, '#v-A .jeu-side');
  check(side.l >= q.r, 'la question à gauche, les résultats à droite', [q, side]);
  console.log('… et sur un téléphone (390 × 664) : rangé comme avant, l\'un sous l\'autre');
  await t.page.setViewportSize({ width: 390, height: 664 }); await W(300);
  check(await affichage(t.page, '#v-A .jeu-cote') === 'contents' && await affichage(t.page, '#v-A .jeu-side') === 'contents', 'pas de colonnes sur un téléphone debout');
  check(await t.at('A').locator('.quiz-opts.fini').count() === 1 && await t.at('A').locator('.quiz-opts.fini .quiz-opt:visible').count() <= 2, 'après la réponse, seules la bonne réponse (et la sienne) restent : moins à faire défiler');
  await t.browser.close();

  console.log('4 en ligne (1280 × 600)');
  t = await mp('/js/online/mots.js', 'morpionOnline', { game: 'quatre' }, 3);
  await seul(t, 1280, 600);
  await t.page.evaluate(() => { const H = window.__h; for (const i of [3, 3, 4]) window.__act(H.s.duo[H.s.turn], { type: 'play', i }); });
  await W(2600);
  check(await deborde(t.page) <= 2, 'le plateau tient dans l\'écran', await deborde(t.page));
  const pl = await boite(t.page, '#v-A .c4'), txt = await boite(t.page, '#v-A .mo-j[data-k="1"]'), g = await boite(t.page, '#v-A .mo-j[data-k="0"]');
  check(g.r <= pl.l && txt.l >= pl.r && pl.h >= 360, 'plateau en grand au milieu, un joueur de chaque côté', [g, pl, txt]);
  await t.browser.close();

  console.log('Et si… sans parler (1280 × 600) : la carte à gauche, la réponse à droite');
  t = await mp('/js/online/cartes.js', 'etsiOnline', { silent: true }, 3);
  await seul(t, 1280, 600);
  check(await deborde(t.page) <= 2, 'rien à faire défiler', await deborde(t.page));
  const carte = await boite(t.page, '#v-A .qcard'), champ = await boite(t.page, '#v-A form.chat-form');
  check(champ.l >= carte.r, 'le champ de réponse est à côté de la carte', [carte, champ]);
  await t.at('A').locator('form.chat-form .input').fill('Je pars en Islande');
  await t.at('A').locator('form.chat-form .input').focus();
  await t.page.evaluate(() => window.__act('B', { type: 'write', t: 'Je dors' })); await W(300);
  check(await t.at('A').locator('form.chat-form .input').inputValue() === 'Je pars en Islande'
    && await t.page.evaluate(() => document.activeElement && document.activeElement.matches('form.chat-form .input')), 'un autre répond : le texte tapé et le clavier restent');
  await t.browser.close();

  console.log('Memory, 8 paires (1280 × 600)');
  t = await mp('/js/online/plateau.js', 'memoryOnline', { pairs: 8 }, 4);
  await seul(t, 1280, 600);
  check(await deborde(t.page) <= 2, 'toutes les cartes tiennent dans l\'écran', await deborde(t.page));
  const cols = await t.at('A').locator('.mem-grid').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  check(cols === 8, '8 colonnes sur 2 lignes sur un écran couché', cols);
  await t.browser.close();

  console.log('Ton personnage, petit écran de PC (1280 × 600)');
  let o = await open('#/perso', PC);
  let page = o.page;
  await page.waitForSelector('.pe-onglet'); await W(500);
  await page.locator('.pe-onglet[data-onglet="tete"]').click(); await W(400);
  await page.locator('.pe-piece[data-piece="casquette"]').click(); await W(500);
  check(await page.locator('.pe-teintes:not([hidden])').count() === 1, '« Couleur » de la casquette affichée');
  const grille = await boite(page, '.pe-pieces'), teintes = await boite(page, '.pe-teintes'), contenu = await boite(page, '.pe-contenu');
  check(teintes.l >= grille.r - 1, '« Couleur » à droite des pièces, plus en dessous', [grille, teintes]);
  const vues = await page.locator('.pe-piece').evaluateAll((l, c) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.top >= c.t - 1 && r.bottom <= c.b + 1; }).length, contenu);
  check(vues >= 10, 'on voit encore au moins 2 rangées de pièces en entier', vues);
  check(await deborde(page) <= 2, 'la page elle-même ne défile pas', await deborde(page));
  const perso = await boite(page, '.pe-perso'), feuille = await boite(page, '.pe-feuille');
  check(perso.r <= feuille.l && perso.h >= 200, 'le personnage à gauche, les choix à droite', [perso, feuille]);
  await o.browser.close();

  console.log('Local et accueil en grand écran (1920 × 1000)');
  o = await open('#/local', GRAND);
  page = o.page;
  await page.waitForSelector('.nv-carte'); await W(900);
  const cartes = await page.locator('.nv-feuille[data-m=local] .nv-carte .nv-pli').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).filter((r) => r.right > 0 && r.left < innerWidth).map((r) => Math.round(r.width)));
  check(cartes.length >= 5 && Math.max(...cartes) >= 340, 'grandes cartes, l\'éventail va d\'un bord à l\'autre', cartes);
  await page.setViewportSize({ width: 1280, height: 600 }); await W(300);
  await page.goto('http://app.test/#/online'); await W(900);
  const dedans = await page.evaluate(() => { const d = document.querySelector('.nv-dock').getBoundingClientRect(), b = document.querySelector('.nv-salon-in .nv-jouer').getBoundingClientRect(), c = document.querySelector('.nv-code-salon').getBoundingClientRect(); return [c.top, b.bottom, d.top]; });
  check(dedans[0] > 0 && dedans[1] < dedans[2], 'Online sur un petit PC : code, « Créer le salon » et barre des modes sans défiler', dedans);
  check(await deborde(page) <= 2, 'Online : rien à faire défiler sur un petit écran de PC', await deborde(page));
  check(!o.errors.length, 'aucune erreur', o.errors);
  await o.browser.close();
});
