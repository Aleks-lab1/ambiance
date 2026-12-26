// Wordle et Morpion & Puissance 4 au style de l'accueil (js/grille-vue.js) : la course, la grille, les touches, le duel, à 320 × 568 ;
// la télé (tout tient, aucune lettre avant la fin) ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], JEU = '/js/online/mots.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; if (H.G.action(H.room, H.s, p, x, H.api)) H.push(); }, [pid, a]);
const S = (t) => t.get(() => window.__h.s);
const pret = (t, k = '__h') => t.page.waitForFunction((q) => window[q].s.phase === 'play', k, { timeout: 20000 });
const cible = (t, w, k = '__h') => t.page.evaluate(([m, q]) => { const H = window[q]; H.s.target = m; H.s.targetShown = m; H.push(); }, [w, k]);
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
async function jeu(ex, st = {}) {
  const t = await mp(JEU, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(500);
  return { t, A: t.at('A'), B: t.at('B'), async lisible(nom) {
    const d = await t.page.evaluate(defauts, ['#v-A .jn', MENTHE]); check(!d.filter((x) => !/mm-adv|mm-mini|jn-tete|dépasse : I|dépasse : B|absent|good|near/.test(x)).length, `${nom} : tout se lit à 320 px`, d);
    const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}

async function wordle() {
  const { t, A, B, lisible, fin } = await jeu('motmystereOnline', { rounds: 2 }); await pret(t); await cible(t, 'pomme');
  const lig = (r) => A.locator('.mm-place .mm-row').nth(r), cls = (r) => lig(r).evaluate((e) => [...e.children].map((c) => ['good', 'near', 'absent'].find((x) => c.classList.contains(x)) || '-').join());
  const cle = (k) => A.locator('.mm-kb').getByRole('button', { name: k, exact: true }), tape = async (w) => { for (const c of w) await cle(c.toUpperCase()).click(); }; // (le clavier de l'ordinateur taperait chez les 4 joueurs simulés)
  await tape('monde'); check(await cle('OK').evaluate((e) => e.classList.contains('pret')), 'Wordle : OK s\'allume quand le mot est complet');
  await cle('OK').click(); await W(1500);
  check(await cls(0) === 'near,good,absent,absent,good' && await cle('O').evaluate((e) => e.classList.contains('good')) && await cle('N').evaluate((e) => e.classList.contains('absent')), 'Wordle : la ligne et les touches prennent leurs couleurs', await cls(0));
  await t.page.evaluate(() => { document.querySelector('#v-A .mm-place .mm-cell').dataset.garde = '1'; });
  await tape('po'); await act(t, 'B', { type: 'guess', w: 'homme' }); await act(t, 'C', { type: 'guess', w: 'pomme' }); await W(300);
  check(await lig(1).innerText().then((x) => x.replace(/\s/g, '')) === 'PO' && await A.locator('[data-garde]').count() === 1, 'Wordle : quand un autre joue, ma saisie reste et la grille n\'est pas refaite');
  check(await A.locator('.mm-adv').count() === 3 && await A.locator('.mm-adv[data-pid=B] i.good').count() === 4 && await A.locator('.mm-adv[data-etat=ok]').count() === 1 && /1er/.test(await A.locator('.mm-adv[data-pid=C]').innerText()), 'Wordle : la course des autres, en couleurs');
  check(!/homme/i.test(JSON.stringify(await t.get(() => window.__h.G.view(window.__h.room, window.__h.s, 'A')))), 'Wordle : jamais les lettres des autres');
  await lisible('Wordle, en jeu');
  await cle('OK').click(); await W(200); check(/Il faut 5 lettres/.test(await A.locator('.mm-info.non').innerText()), 'Wordle : mot trop court, la raison est dite');
  await tape('mme'); await cle('OK').click(); await W(1700);
  check(/Trouvé, 2e/.test(await A.locator('.mm-fin').innerText()) && !(await A.locator('.mm-kb').isVisible()) && !(await A.locator('.host-dock').isVisible()), 'Wordle : trouvé, on attend les autres'); await lisible('Wordle, trouvé');
  for (const w of ['table', 'livre', 'sucre', 'monde', 'pluie', 'route']) await act(t, 'D', { type: 'guess', w }); await W(200);
  check(await A.locator('.mm-adv[data-pid=D][data-etat=non]').count() === 1, 'Wordle : plus d\'essais chez David');
  await t.page.evaluate(() => { window.__h.s.deadline = Date.now() - 1; }); await W(900);
  check(/Chloé a trouvé en premier/.test(await A.locator('.mm-fin').innerText()) && await A.locator('.mm-mot .mm-cell').allInnerTexts().then((x) => x.join('')) === 'POMME' && !(await B.locator('.host-dock').isVisible()), 'Wordle : qui a trouvé, le mot ; seul le chef continue'); await lisible('Wordle, la fin');
  await A.getByRole('button', { name: 'Mot suivant' }).click(); await W(400); check(await A.locator('.mm-kb').isVisible() && await A.locator('.mm-place .filled').count() === 0 && !(await A.locator('.mm-fin').isVisible()), 'Wordle : mot suivant, grille neuve');
  await t.page.evaluate(() => { window.__h.s.deadline = Date.now() - 1; }); await W(800); check(/Personne n'a trouvé/.test(await A.locator('.mm-fin').innerText()), 'Wordle : personne n\'a trouvé');
  await A.getByRole('button', { name: 'Classement final' }).click(); await W(500); check(await A.locator('.podium').count() === 1, 'Wordle : le podium'); await fin('Wordle');
}

async function morpion() {
  const { t, A, B, lisible, fin } = await jeu('morpionOnline'); const j = (k, v = A) => v.locator(`.mo-j[data-k="${k}"]`), joue = async (l) => { for (const i of l) { const s = await S(t); await act(t, s.duo[s.turn], { type: 'play', i }); } };
  check(/À toi de jouer/.test(await j(0).innerText()) && /Réfléchit/.test(await j(0, B).innerText()) && await A.locator('.mo-j.actif').count() === 1, 'Morpion : c\'est à moi, les autres voient que je réfléchis');
  check(/Ensuite\s*Chloé\s*David/.test(await A.locator('.mo-bas').innerText()), 'Morpion : ceux qui attendent'); await lisible('Morpion, en jeu');
  await t.page.evaluate(() => { document.querySelector('#v-A .mo-place svg').dataset.garde = '1'; });
  await joue([0, 3, 1, 4]); await W(2200); check(await A.locator('[data-garde]').count() === 1 && await A.locator('.ttt-c .mk').count() === 4, 'Morpion : les personnages restent d\'un coup à l\'autre');
  await joue([2]); await W(1000);
  check(await j(0).getAttribute('data-etat') === 'ok' && /Prend 1 /.test(await j(1).innerText()) && /Tu prends 1 /.test(await j(1, B).innerText()) && await j(0).locator('.mo-pts').innerText() === '1', 'Morpion : gagné, un point, le perdant prend une gorgée'); await lisible('Morpion, gagné');
  check(!(await t.at('C').locator('.host-dock').isVisible()), 'Morpion : ceux qui attendent n\'ont pas le bouton');
  await A.getByRole('button', { name: 'Au suivant !' }).click(); await W(900); check(/Chloé/.test(await j(1).innerText()) && /David\s*Bob/.test(await A.locator('.mo-bas').innerText()), 'Morpion : Chloé prend la place, Bob passe à la fin de la file');
  await joue([0, 1, 2, 4, 3, 5, 7, 6, 8]); await W(3600); check(await A.locator('.mo-dit').allInnerTexts().then((x) => x.every((y) => /Match nul/.test(y))) && await A.getByRole('button', { name: 'Revanche' }).isVisible(), 'Morpion : match nul, revanche'); await fin('Morpion');
}

async function quatre() {
  const { t, A, lisible, fin } = await jeu('morpionOnline', { game: 'quatre' }); await lisible('Puissance 4');
  for (const [w, h] of [[390, 664], [1280, 600], [750, 342]]) { await t.page.setViewportSize({ width: w, height: h }); await W(300); const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `Puissance 4 : tient en ${w} × ${h}`, o); }
  await A.locator('.c4-col').nth(3).click(); await W(1300); check(await A.locator('.c4-discs .c4-disc.p0').count() === 1 && await A.locator('.mo-j.actif').getAttribute('data-k') === '1', 'Puissance 4 : le jeton tombe, c\'est à Bob'); await fin('Puissance 4');
}

async function tele() {
  const t = await tvSim(), libre = () => t.page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), a = [...document.querySelectorAll('.mm-adv')].map((e) => e.getBoundingClientRect()); return Math.min(...a.map((x) => x.top)) >= r('.mm-haut h2').bottom && Math.max(...a.map((x) => x.bottom)) <= r('.mm-fin').top; });
  for (const n of [4, 6]) {
    await t.load(JEU, 'motmystereOnline', { len: 7 }, n); await pret(t, '__tv'); await cible(t, 'fromage', '__tv'); await t.act('B', { type: 'guess', w: 'fromage' }); await t.act('A', { type: 'guess', w: 'voiture' }); await W(700);
    check(await t.fits() && !/fromage|voiture/i.test(await t.page.locator('.mm-tv').innerText()) && /1er/.test(await t.page.locator('.mm-adv[data-pid=B]').innerText()), `Télé, Wordle à ${n} : la course sans aucune lettre`);
    await t.page.evaluate(() => { window.__tv.s.deadline = Date.now() - 1; }); await W(900); check(await t.fits() && await libre() && /Bob a trouvé/.test(await t.page.locator('.mm-fin').innerText()), `Télé, Wordle à ${n} : le mot, sans rien recouvrir`);
  }
  for (const game of ['morpion', 'quatre']) {
    await t.load(JEU, 'morpionOnline', { game }, 6); await W(500); check(await t.fits() && await t.page.locator('.mo-suiv').count() === 4 && !(await t.page.locator('.mo .host-dock').isVisible()), `Télé, ${game} : le duel tient, sans bouton`);
    for (const i of game === 'quatre' ? [3, 2, 3, 2, 3, 2, 3] : [0, 3, 1, 4, 2]) { const s = await t.get(() => [window.__tv.s.duo, window.__tv.s.turn]); await t.act(s[0][s[1]], { type: 'play', i }); }
    await W(game === 'quatre' ? 8000 : 2800); check(await t.fits() && /Alice\s+Gagné/.test(await t.page.locator('.mo').innerText()), `Télé, ${game} : Alice gagne`);
  }
  check(!t.errors.length && !(await t.state()).log.length, 'Télé : aucune erreur', t.errors); await t.browser.close();
}

async function local() {
  const { page, errors, browser } = await open('#/motmystere', { viewport: { width: 320, height: 568 } });
  const go = async (id, noms, op) => { await page.evaluate(([n, i, o]) => { localStorage.setItem('ambiance:players', JSON.stringify(n)); if (o) localStorage.setItem('ambiance:' + i, JSON.stringify(o)); }, [noms, id, op]); await page.goto('http://app.test/#/' + id); await page.reload(); await page.waitForFunction(() => { const b = document.querySelector('.ap-pied .btn'); return b && !b.disabled; }); await page.locator('.ap-pied .btn').first().click(); await W(700); };
  const sain = async (nom) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]), o = await tient(page); check(!d.length && o[0] <= 1 && o[1] <= 0, `Un téléphone, ${nom} : tout se lit et tient`, [d, o]); };
  await go('motmystere', ['Alice', 'Bob']); check(/À toi, Alice/.test(await page.locator('.mm-tour').innerText()), 'Un téléphone, Wordle : à qui le tour');
  await page.keyboard.type('zzzzz'); await page.keyboard.press('Enter'); await W(200); check(/dictionnaire/.test(await page.locator('.mm-info').innerText()), 'Un téléphone, Wordle : mot inconnu'); await sain('Wordle');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
  await page.keyboard.type('table'); await page.keyboard.press('Enter'); await W(200); check(/À toi, Bob/.test(await page.locator('.mm-tour').innerText()), 'Un téléphone, Wordle : au suivant');
  for (const w of ['monde', 'homme', 'pluie', 'sucre', 'livre']) { await page.keyboard.type(w); await page.keyboard.press('Enter'); await W(80); } await W(2000);
  check(await page.locator('.mm-fin').isVisible() && await page.getByRole('button', { name: 'Nouveau mot' }).isVisible() && !(await page.locator('.mm-kb').isVisible()), 'Un téléphone, Wordle : la fin'); await sain('Wordle, la fin');
  await page.getByRole('button', { name: 'Nouveau mot' }).click(); await W(300); await page.keyboard.type('ab'); check(await page.locator('.mm-place .filled').count() === 2, 'Un téléphone, Wordle : nouveau mot, une seule lettre par touche');
  await go('morpion', ['Alice', 'Bob'], { game: 'morpion', vs: 'ia', level: 'normal' }); await page.locator('.ttt-c').nth(0).click(); await W(1600); check(await page.locator('.ttt-c .mk').count() === 2 && /Le téléphone/.test(await page.locator('.mo').innerText()), 'Un téléphone, Morpion : le téléphone répond'); await sain('Morpion');
  await go('morpion', ['Alice', 'Bob'], { game: 'quatre', vs: 'deux' }); await sain('Puissance 4'); check(!errors.length, 'Un téléphone : aucune erreur', errors); await browser.close();
}

run(() => Promise.all([wordle(), morpion(), quatre(), tele(), local()]));
