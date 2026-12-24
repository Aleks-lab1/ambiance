// Le Roi, Plus ou moins, Le Bus au style de l'accueil (js/cartes-vue.js) : la scène, la table, les cartes qui se retournent, à
// 320 × 568 ; la télé (tout tient, rien ne passe sur le classement) ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], JEU = '/js/online/paquet.js';
const C = (r, v, s) => ({ r, v, s, n: '', red: s === '♥' || s === '♦' });
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; if (H.G.action(H.room, H.s, p, x, H.api)) H.push(); }, [pid, a]);
const S = (t) => t.get(() => window.__h.s);
const pose = (t, c, k = '__h') => t.page.evaluate(([x, y]) => { window[y].s.deck.push(x); }, [c, k]);
async function seul(t) {
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(500);
}
/** Le jeu avec Alice (l'hôte) dont c'est le tour. */
async function jeu(ex, st = {}) {
  const t = await mp(JEU, ex, st, 4);
  await t.page.evaluate(() => { const H = window.__h; H.s.who = 'A'; H.s.n++; H.push(); }); await seul(t);
  return { t, A: t.at('A'), D: t.at('D'), async lisible(nom) {
    const d = await t.page.evaluate(defauts, ['#v-A .jn', MENTHE]); check(!d.length, `${nom} : tout se lit, rien ne dépasse à 320 px`, d);
    check(await t.page.evaluate(() => document.documentElement.scrollHeight - innerHeight) <= 1, `${nom} : rien à faire défiler`);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}

async function roi() {
  const { t, A, D, lisible, fin } = await jeu('roiOnline'); await lisible('Le Roi, le paquet');
  check(/À toi/.test(await A.locator('.df-dit').innerText()) && await D.locator('.ct-paquet').isDisabled() && !(await D.locator('.host-dock .btn').count()), 'Le Roi : un spectateur ne pioche pas');
  await pose(t, C('7', 7, '♣')); await A.locator('.ct-paquet').click(); await W(1100);
  check((await S(t)).n === 2 && await A.locator('.ct-lieu .flip3').count() === 1 && /Ta carte\s*Le 7 interdit/.test(await A.locator('.ct-papier').innerText()), 'Le Roi : toucher le paquet pioche, la carte se retourne, sa règle dessous');
  await lisible('Le Roi, la règle la plus longue');
  await t.page.evaluate(() => { document.querySelector('#v-A .ct-lieu > *').dataset.garde = '1'; window.__h.push(); });
  check(await A.locator('.ct-lieu > [data-garde]').count() === 1, 'Le Roi : une mise à jour ne refait pas la carte');
  let dernier; for (let i = 1; i <= 4; i++) { dernier = (await S(t)).who; await pose(t, C('R', 13, '♥')); await act(t, dernier, { type: 'draw' }); await W(500); check(await A.locator('.ct-coupe .on').count() === i, `Le Roi : ${i} couche(s) dans le verre`); }
  await W(800); check(/4e Roi/.test(await A.locator('.sus-tampon').innerText()) && !(await A.locator('.host-dock .btn-primary').count()), 'Le Roi : au 4e, le tampon, plus de pioche'); await lisible('Le Roi, la fin'); await fin('Le Roi');
}

async function plusMoins() {
  const { t, A, D, lisible, fin } = await jeu('plusmoinsOnline');
  await t.page.evaluate(() => { const H = window.__h; H.s.cur = { r: '2', v: 2, s: '♥', n: '', red: true }; H.push(); }); await lisible('Plus ou moins, au départ');
  await pose(t, C('5', 5, '♠')); await A.getByRole('button', { name: 'Plus' }).click(); await W(120);
  check(await A.locator('.host-dock').evaluate((e) => e.inert) && !/Bien vu/.test(await A.locator('.sus-tampon').innerText()), 'Plus ou moins : pas de verdict avant que la carte soit retournée');
  await W(500); check(/Bien vu/.test(await D.locator('.sus-tampon').textContent()), 'Plus ou moins : puis le tampon, chez tous');
  for (const c of [C('8', 8, '♦'), C('10', 10, '♣')]) { await W(900); await pose(t, c); await act(t, 'A', { type: 'guess', up: true }); await W(500); }
  await W(900); check(await A.locator('.ct-file .pc').count() === 3 && /3 d'affilée/.test(await A.locator('.ct-serie').innerText()) && await A.getByRole('button', { name: /Encaisser 3 points/ }).count() === 1 && !(await D.locator('.host-dock .btn').count()), 'Plus ou moins : la file des cartes gagnées, encaisser dès 3');
  await lisible('Plus ou moins, une série');
  await pose(t, C('10', 10, '♦')); await act(t, 'A', { type: 'guess', up: true }); await W(900);
  check(/Égalité/.test(await A.locator('.df-dit').innerText()) && await A.locator('.host-dock').evaluate((e) => e.inert), 'Plus ou moins : une égalité, c\'est perdu'); await fin('Plus ou moins');
}

async function bus() {
  const { t, A, lisible, fin } = await jeu('busOnline'); await lisible('Le Bus, au départ');
  const place = () => A.locator('.ct-passager').evaluate((e) => getComputedStyle(e).getPropertyValue('--i'));
  for (const [c, x] of [[C('5', 5, '♥'), 'rouge'], [C('9', 9, '♠'), 'plus'], [C('7', 7, '♣'), 'entre']]) { await pose(t, c); await act(t, 'A', { type: 'answer', choice: x }); await W(600); }
  check(await A.locator('.ct-fen .pc.good').count() === 3 && Number(await place()) === 3 && await A.locator('.host-dock .btn').count() === 4, 'Le Bus : trois cartes, la tête à la 4e fenêtre, quatre couleurs'); await W(500); await lisible('Le Bus, la 4e question');
  await pose(t, C('D', 12, '♠')); await act(t, 'A', { type: 'answer', choice: '♠' }); await W(900);
  check(/Tu descends/.test(await A.locator('.df-dit').innerText()) && /Terminus/.test(await A.locator('.sus-tampon').innerText()), 'Le Bus : terminus'); await lisible('Le Bus, terminus');
  await A.getByRole('button', { name: /Joueur suivant/ }).click(); await W(300); const w = (await S(t)).who;
  await pose(t, C('D', 12, '♠')); await act(t, w, { type: 'answer', choice: 'rouge' }); await W(700);
  check(await A.locator('.ct-fen .pc.bad').count() === 1 && /Retour au début/.test(await A.locator('.df-dit').innerText()), 'Le Bus : raté'); await W(2300);
  check(!(await A.locator('.ct-fen .pc:not(.back)').count()) && /Essai n°2/.test(await A.locator('.df-dit').innerText()), 'Le Bus : les cartes repartent, 2e essai'); await fin('Le Bus');
}

async function tele() {
  const tv = await tvSim(), who = () => tv.get(() => window.__tv.s.who);
  const ok = async (nom) => { await W(900); const d = await tv.page.evaluate(() => { const z = document.querySelector('.df-tv').getBoundingClientRect(), c = document.querySelector('.tv-side'), m = c && c.offsetParent ? c.getBoundingClientRect().left : innerWidth; return [...document.querySelectorAll('.df-tv :is(.pc, .ct-caisse, .ct-papier, .ct-q, .ct-verre, .df-dit h2, .df-dit p, .df-coin, .df-place .jn-perso)')].filter((e) => { const r = e.getBoundingClientRect(); return r.top < z.top - 12 || r.bottom > z.bottom + 12 || r.right > m + 1; }).map((e) => e.className); }); check(await tv.fits() && !d.length, `${nom}, télé : tout tient, rien sur le classement`, d); };
  const long = () => tv.get(() => { const t = window.__tv; t.room.players.find((p) => p.pid === t.s.who).name = 'Maximilienne-Anne'; });
  await tv.load(JEU, 'roiOnline', {}, 6); check(!(await tv.page.locator('.tv-main > .tv-side').isVisible()), 'Le Roi, télé : pas de classement (pas de points)'); await ok('Le Roi');
  await pose(tv, C('7', 7, '♣'), '__tv'); await long(); await tv.act(await who(), { type: 'draw' }); await ok('Le Roi, la règle');
  for (let i = 0; i < 4; i++) { await pose(tv, C('R', 13, '♥'), '__tv'); await tv.act(await who(), { type: 'draw' }); } await ok('Le Roi, la fin'); check(/4e Roi/.test(await tv.page.locator('.sus-tampon').innerText()), 'Le Roi, télé : le tampon');
  await tv.load(JEU, 'plusmoinsOnline', {}, 6); await long(); await tv.get(() => { const s = window.__tv.s; s.trail = Array.from({ length: 12 }, () => ({ r: '10', v: 10, s: '♥', red: true })); s.streak = 12; s.cur = { r: '2', v: 2, s: '♥', red: true }; }); await pose(tv, C('9', 9, '♠'), '__tv'); await tv.act(await who(), { type: 'guess', up: true }); await ok('Plus ou moins, longue série');
  await tv.load(JEU, 'busOnline', {}, 6); await long(); await ok('Le Bus');
  for (const [c, x] of [[C('5', 5, '♥'), 'rouge'], [C('9', 9, '♠'), 'plus'], [C('7', 7, '♣'), 'dehors']]) { await pose(tv, c, '__tv'); await tv.act(await who(), { type: 'answer', choice: x }); await W(500); } await ok('Le Bus, raté');
  check(!tv.errors.length && !(await tv.state()).log.length, 'à la télé : aucune erreur', [tv.errors, (await tv.state()).log]); await tv.browser.close();
}

async function local() {
  const o = await open('#/roi', { viewport: { width: 320, height: 568 } }), page = o.page, lis = async (n) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `Un seul téléphone, ${n} : tout se lit`, d); };
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob'])));
  const lancer = async (id) => { await page.goto('http://app.test/#/' + id); await page.reload(); await page.locator('.ap-pied .btn').first().click(); await W(700); };
  const dit = () => page.locator('.df-dit').innerText();
  await lancer('roi'); check(/À toi, Alice/.test(await dit()), 'Le Roi, un seul téléphone : à Alice'); await page.locator('.ct-paquet').click(); await W(1100); await lis('Le Roi');
  check(/Carte de Alice|Carte d.Alice/.test(await page.locator('.ct-de').innerText()) && /À toi, Bob/.test(await dit()), 'puis à Bob, la règle d\'Alice affichée');
  for (let i = 0; i < 60 && !(await page.getByRole('button', { name: 'Nouvelle partie' }).count()); i++) { await page.locator('.ct-paquet').click({ timeout: 300 }).catch(() => {}); await W(30); }
  check(/4e Roi/.test(await dit()), 'Le Roi, un seul téléphone : le 4e Roi arrête la partie'); await page.getByRole('button', { name: 'Nouvelle partie' }).click(); await W(300); check(await page.locator('.ct-trou').count() === 1, 'nouvelle partie : paquet neuf');
  await lancer('plusmoins'); await lis('Plus ou moins'); await page.getByRole('button', { name: 'Plus' }).click(); await W(800); check(/Bien vu|Raté|Égalité/.test(await page.locator('.df-scene').innerText()), 'Plus ou moins : le verdict');
  await page.locator('.topbar .icon-btn').first().click(); await W(2300); check(await page.locator('.ap-pied').isVisible(), 'revenir aux réglages pendant le verdict : on y reste');
  await lancer('bus'); await lis('Le Bus'); await page.getByRole('button', { name: 'Rouge' }).click(); await W(800); check(await page.locator('.ct-fen .flip3').count() === 1, 'Le Bus : la carte se retourne dans sa fenêtre');
  check(!o.errors.length, 'un seul téléphone : aucune erreur', o.errors); await o.browser.close();
}

run(async () => { await Promise.all([roi(), plusMoins(), bus()]); await Promise.all([tele(), local()]); });
