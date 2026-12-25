// Petit bac et Le Pendu au style de l'accueil (js/lettres-vue.js) : la feuille à remplir et sa correction, la feuille de cahier et les
// touches, à 320 × 568 ; la télé (tout tient, aucun mot écrit avant la correction) ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], JEU = '/js/online/mots.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; if (H.G.action(H.room, H.s, p, x, H.api)) H.push(); }, [pid, a]);
const S = (t) => t.get(() => window.__h.s);
/** Impose le mot du Pendu et le joueur dont c'est le tour. */
const mot = (t, w, cur, k = '__h') => t.page.evaluate(async ([m, c, q]) => { const { normWord } = await import('/js/bonmot-core.js'), H = window[q]; Object.assign(H.s, { word: m, target: normWord(m), cur: c, tried: [], errors: 0, last: null }); H.s.round++; H.push(); }, [w, cur, k]);
const pret = (t, k = '__h') => t.page.waitForFunction((q) => window[q].s.phase !== 'loading', k, { timeout: 20000 });
async function jeu(ex, st = {}) {
  const t = await mp(JEU, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(500);
  return { t, A: t.at('A'), B: t.at('B'), async lisible(nom, entier = true) {
    const d = await t.page.evaluate(defauts, ['#v-A .jn', MENTHE]); check(!d.length, `${nom} : tout se lit, rien ne dépasse à 320 px`, d);
    if (entier) check(await t.page.evaluate(() => document.documentElement.scrollHeight - innerHeight) <= 1, `${nom} : rien à faire défiler`);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}

async function bac() {
  const { t, A, B, lisible, fin } = await jeu('petitbacOnline', { count: 4, rounds: 2 });
  await t.page.evaluate(() => { const H = window.__h; H.s.letter = 'B'; H.s.round = 9; H.s.st.rounds = 10; H.push(); }); // manche neuve : l'écran est refait
  const ins = A.locator('.pb-form input'), stop = A.locator('.bac-stop'), faits = () => A.locator('.jn-rang .fait').count();
  check(/Encore 4 cases/.test(await stop.innerText()) && await stop.isDisabled(), 'Petit bac : pas de STOP tant que tout n\'est pas rempli');
  await ins.nth(0).fill('Baleine'); await ins.nth(1).fill('Italie'); await W(700);
  check(await A.locator('.bac-ligne[data-etat=ok]').count() === 1 && /Ça commence par B/.test(await A.locator('.bac-ligne[data-etat=non]').innerText()) && /Encore 2 cases/.test(await stop.innerText()), 'Petit bac : la ligne se coche, la mauvaise lettre est signalée');
  await lisible('Petit bac, la feuille');
  await ins.nth(2).focus(); await t.page.keyboard.type('Ba');
  await act(t, 'B', { type: 'save', list: ['Bouc', 'Belgique', 'Banane', 'Brest'] }); await W(200);
  check(await faits() === 1, 'Petit bac : la tête de Bob se lève, il a tout rempli'); await t.page.keyboard.type('nane'); await t.page.keyboard.press('Enter'); await t.page.keyboard.type('Bern');
  check(await ins.nth(2).inputValue() === 'Banane' && await ins.nth(3).inputValue() === 'Bern', 'Petit bac : quand un autre écrit, ma saisie n\'est pas coupée ; Entrée passe à la suite'); await W(600);
  check(await faits() === 2 && !(await t.get(() => JSON.stringify(window.__h.G.view(window.__h.room, window.__h.s, 'C')))).includes('Baleine'), 'Petit bac : les autres voient combien de cases, jamais les mots');
  await stop.click(); await W(600);
  const rep = (c, i) => A.locator('.bac-papier').nth(c).locator('.pb-ans').nth(i);
  check(/Tu as dit STOP/.test(await A.locator('h2').innerText()) && /STOP d'Alice/.test(await B.locator('h2').innerText()), 'Petit bac : qui a dit STOP');
  check(await A.locator('.pb-ans.uniq').count() === 5 && await A.locator('.pb-ans.shared').count() === 2 && await A.locator('.pb-ans.bad').count() === 1, 'Petit bac : unique 2 points, partagée 1, refusée 0', await A.locator('.pb-cats').innerText());
  await lisible('Petit bac, la correction', false);
  check(!(await B.locator('button.pb-ans').count()) && !(await B.locator('.host-dock').count()), 'Petit bac : seul le chef corrige');
  await rep(0, 0).click(); await W(200); check((await S(t)).invalid['0:A'] && await rep(0, 0).evaluate((e) => e.classList.contains('bad')), 'Petit bac : le chef refuse une réponse');
  await rep(0, 0).click(); await W(200); check(await rep(0, 0).evaluate((e) => e.classList.contains('uniq')), 'puis l\'accepte à nouveau');
  await A.getByRole('button', { name: 'Manche suivante' }).click(); await W(300); check(await ins.count() === 4 && await ins.nth(0).inputValue() === '', 'Petit bac : manche suivante, feuille vide');
  await act(t, 'B', { type: 'save', list: ['x', 'y', 'z', 'w'] }); await act(t, 'B', { type: 'stop' }); await W(300); await A.getByRole('button', { name: 'Classement final' }).click(); await W(500);
  check(await A.locator('.podium').count() === 1, 'Petit bac : le podium'); await fin('Petit bac');
}

async function pendu() {
  const { t, A, B, lisible, fin } = await jeu('penduOnline', { rounds: 3 }); await pret(t); await mot(t, 'anticonstitué', 'A'); await W(700);
  const touche = (v, k) => v.getByRole('button', { name: k, exact: true });
  check(/À toi/.test(await A.locator('.df-dit').innerText()) && await touche(A, 'E').isEnabled() && await touche(B, 'E').isDisabled(), 'Le Pendu : seul le joueur du tour touche une lettre');
  await touche(A, 'E').click(); await W(200); check(await A.locator('.pd-mot i.la').count() === 1 && /É/.test(await A.locator('.pd-mot').innerText()) && /\+1/.test(await A.locator('.df-dit').innerText()), 'Le Pendu : la lettre trouvée se pose avec son accent');
  await t.page.evaluate(() => { document.querySelector('#v-A .pd-mot i.la').dataset.garde = '1'; }); await t.page.keyboard.press('t'); await W(200);
  check(await A.locator('.pd-mot i.la').count() === 4 && await A.locator('[data-garde]').count() === 1, 'Le Pendu : le clavier de l\'ordinateur marche, les lettres déjà là ne sont pas refaites');
  await touche(A, 'Z').click(); await W(300);
  check(await A.locator('.pd-rates s').count() === 1 && /6/.test(await A.locator('.pd-reste').innerText()) && !/À toi/.test(await A.locator('.df-dit').innerText()) && await touche(A, 'O').isDisabled(), 'Le Pendu : ratée, la lettre est barrée et le tour passe');
  await lisible('Le Pendu, un mot long');
  for (const k of ['W', 'K', 'X', 'Y', 'J', 'Q']) await act(t, (await S(t)).cur, { type: 'letter', k }); await W(900);
  check(/Pendu !/.test(await A.locator('.sus-tampon').first().innerText() + await A.locator('.pd-cote .sus-tampon').innerText()) && await A.locator('.pd-mot i.rate').count() > 3 && !(await A.locator('.pd-kb').isVisible()), 'Le Pendu : perdu, le mot est montré, les lettres manquées en rouge'); await lisible('Le Pendu, perdu');
  await A.getByRole('button', { name: 'Mot suivant' }).click(); await W(300); check(await A.locator('.pd-kb').isVisible() && !(await A.locator('.pd-rates s').count()), 'Le Pendu : mot suivant, feuille neuve');
  await mot(t, 'aa', 'B'); await act(t, 'B', { type: 'letter', k: 'A' }); await W(500); check(/Bob a trouvé/.test(await A.locator('.df-dit').innerText()) && /Trouvé/.test(await A.locator('.pd-cote .sus-tampon').innerText()), 'Le Pendu : trouvé');
  await fin('Le Pendu');
}

async function secret() {
  const { t, A, B, lisible, fin } = await jeu('penduOnline', { mode: 'secret' });
  await t.page.evaluate(() => { const H = window.__h; H.s.chooser = 'A'; H.push(); }); await W(200); await lisible('Le Pendu, choisir le mot');
  const input = A.locator('input'); await input.fill('a1'); await A.getByRole('button', { name: /C'est parti/ }).click(); await W(200);
  check(/au moins 3 lettres/.test(await A.locator('.pd-raison').innerText()) && await input.inputValue() === 'a1', 'Le Pendu : mot refusé, la raison est dite et la saisie reste');
  await input.fill('Pomme de terre'); await A.getByRole('button', { name: /C'est parti/ }).click(); await W(400); await act(t, (await S(t)).cur, { type: 'letter', k: 'E' }); await W(600);
  check(await A.locator('.pd-mot-la').count() === 3 && await A.locator('.pd-mot i.cache').count() === 8 && await B.locator('.pd-mot i.la').count() === 4 && !/P/.test(await B.locator('.pd-mot').innerText()), 'Le Pendu : celui qui a choisi voit son mot en pâle, les autres seulement les lettres trouvées');
  await lisible('Le Pendu, mon mot'); await fin('Le Pendu, mot secret');
}

async function tele() {
  const tv = await tvSim();
  const ok = async (nom) => { await W(900); const d = await tv.page.evaluate(() => { const c = document.querySelector('.tv-side').getBoundingClientRect().left, l = document.querySelector('.bac-liste, .pd-papier, .tv-pb').getBoundingClientRect(); return [...document.querySelectorAll('.bac-liste li, .pd-mot i, .pd-cote *, .tv-pb > *, .bac-tv .sus, .df-dit h2, .tv-letter')].filter((e) => { const r = e.getBoundingClientRect(), dans = e.closest('.bac-liste, .pd-papier, .tv-pb'); return r.width && (r.bottom > innerHeight || r.right > c + 1 || (dans && (r.top < l.top - 1 || r.bottom > l.bottom + 1 || r.left < l.left))); }).map((e) => e.className + e.textContent); }); check(await tv.fits() && !d.length, `${nom}, télé : tout tient`, d); };
  await tv.load(JEU, 'penduOnline', {}, 6); await pret(tv, '__tv'); await tv.get(() => { window.__tv.room.players[0].name = 'Maximilienne-Anne'; }); await mot(tv, 'anticonstitues', 'A', '__tv');
  for (const k of ['T', 'A', 'Z', 'W', 'K', 'X']) await tv.act(await tv.get(() => window.__tv.s.cur), { type: 'letter', k }); await ok('Le Pendu, mot long');
  for (const k of ['Y', 'J', 'Q']) await tv.act(await tv.get(() => window.__tv.s.cur), { type: 'letter', k }); await ok('Le Pendu, perdu');
  await tv.load(JEU, 'petitbacOnline', { count: 8 }, 6);
  await tv.get(() => { const T = window.__tv, s = T.s; s.round++; s.letter = 'W'; s.cats = ['Chose qu\'on trouve dans une salle de bain', 'Truc qu\'on fait en soirée', 'Personnage de Disney', 'Montagne ou volcan', 'Chose qu\'on cache à ses parents', 'Instrument de musique', 'Pays', 'Marque de vêtements']; T.room.players[1].name = 'Maximilienne-Anne'; T.push(); });
  await tv.act('C', { type: 'save', list: ['Wagonnet', 'Wapiti'] }); await ok('Petit bac');
  check(/2 sur 8/.test(await tv.page.locator('.sus-j[data-pid=C]').innerText()) && !/Wapiti/.test(await tv.txt()), 'Petit bac, télé : où en est chacun, sans ses mots');
  for (const p of await tv.get(() => window.__tv.room.players.map((x) => x.pid))) await tv.act(p, { type: 'save', list: ['Wagon de train électrique', 'Wapiti', 'wa' + p, 'non', 'Washington', 'Waterpolo', 'Wallis', 'Wa wa'] }); await W(400);
  check(await tv.page.locator('.bac-tv .sus-tampon.bon:visible').count() === 6, 'Petit bac, télé : tampon quand tout est rempli'); await tv.act('C', { type: 'stop' }); await ok('Petit bac, la correction');
  check(!tv.errors.length && !(await tv.state()).log.length, 'à la télé : aucune erreur', [tv.errors, (await tv.state()).log]); await tv.browser.close();
}

async function local() {
  const o = await open('#/pendu', { viewport: { width: 320, height: 568 } }), page = o.page, lis = async (n) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `Un seul téléphone, ${n} : tout se lit`, d); };
  await page.evaluate(() => { localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob'])); localStorage.setItem('ambiance:pendu', JSON.stringify({ mode: 'secret', len: 'moyen' })); });
  const dit = () => page.locator('.df-dit').innerText(), choisir = async (m) => { await page.locator('.pd-choix input').fill(m); await page.getByRole('button', { name: /C'est parti/ }).click(); await W(500); };
  await page.reload(); await page.getByRole('button', { name: 'Jouer', exact: true }).click(); await W(300); await lis('choisir le mot'); await choisir('Pomme');
  check(/À toi, Alice/.test(await dit()) && !/P/.test(await page.locator('.pd-mot').innerText()), 'Le Pendu, un seul téléphone : à Alice, le mot est caché'); await page.keyboard.press('z'); await W(300); check(/À toi, Bob/.test(await dit()), 'raté : à Bob'); await lis('Le Pendu');
  for (const k of 'pome') await page.keyboard.press(k); await W(500); check(/Bob a trouvé/.test(await dit()) && await page.locator('.pd-mot i.la').count() === 5, 'le mot est trouvé'); await lis('Le Pendu, trouvé');
  await page.getByRole('button', { name: 'Nouveau mot' }).click(); await choisir('Oui'); for (const k of 'azertyp') await page.keyboard.press(k); await W(500); check(/Perdu/.test(await dit()) && /Alice prend/.test(await dit()), 'perdu : la dernière erreur prend', await dit());
  await page.goto('http://app.test/#/petitbac'); await page.reload(); await page.getByRole('button', { name: /Tirer une lettre/ }).click(); await W(2700); await lis('Petit bac');
  check(await page.locator('.bac-liste li').count() === 6 && await page.locator('.jn-temps').isVisible(), 'Petit bac, un seul téléphone : la lettre, les catégories, le temps'); await page.getByRole('button', { name: /STOP/ }).click(); await W(300); await lis('Petit bac, les points');
  await page.getByRole('button', { name: 'Nouvelle lettre' }).click(); await W(300); await page.locator('.topbar .icon-btn').first().click(); await W(2500); check(await page.locator('.ap-pied').isVisible(), 'revenir aux réglages pendant le tirage : on y reste');
  check(!o.errors.length, 'un seul téléphone : aucune erreur', o.errors); await o.browser.close();
}

run(async () => { await Promise.all([bac(), pendu(), secret()]); await Promise.all([tele(), local()]); });
