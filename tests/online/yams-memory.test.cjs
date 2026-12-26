// Yam's et Memory au style de l'accueil (js/plateau-vue.js) : la tablée, le tapis et les paires qui s'envolent, la piste de dés, la feuille,
// à 320 × 568 ; la télé (tout tient) ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], JEU = '/js/online/plateau.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; if (H.G.action(H.room, H.s, p, x, H.api)) H.push(); }, [pid, a]);
const des = (t, d, k = '__h') => t.page.evaluate(([x, q]) => { const H = window[q]; H.s.dice = x; H.s.anim++; H.push(); }, [d, k]);
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
const lire = (d) => d.filter((x) => !/pt-|jn-tete|dépasse : [IB]$|mc-/.test(x)); // (la tablée défile de côté)
async function jeu(ex, st = {}) {
  const t = await mp(JEU, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(500);
  return { t, A: t.at('A'), B: t.at('B'), async lisible(nom) {
    const d = lire(await t.page.evaluate(defauts, ['#v-A .jn', MENTHE])); check(!d.length, `${nom} : tout se lit à 320 px`, d);
    const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}
const j = (v, pid) => v.locator(`.pt-j[data-pid="${pid}"]`), points = (v, pid) => j(v, pid).locator('.pt-pts').innerText();

async function memory() {
  const { t, A, B, lisible, fin } = await jeu('memoryOnline', { pairs: 15 });
  const deck = await t.get(() => window.__h.s.deck), autre = deck.indexOf(deck[0], 1);
  await lisible('Memory, 30 cartes');
  check(/À toi/.test(await A.locator('.pt-dit').innerText()) && /À Alice/.test(await B.locator('.pt-dit').innerText()) && await B.locator('.mc:not([disabled])').count() === 0, 'Memory : c\'est à moi, les autres regardent');
  check(!(await A.locator('.mc-front').allInnerTexts()).join('').trim(), 'Memory : aucune image dans la page tant que les cartes sont cachées');
  await t.page.evaluate(() => { document.querySelector('#v-A .mc').dataset.garde = '1'; document.querySelector('#v-A .pt-j svg').dataset.garde = '1'; });
  await A.locator('.mc').nth(0).click(); await W(80); await A.locator('.mc').nth(autre).click(); await W(300);
  check(/Paire trouvée/.test(await A.locator('.pt-dit').innerText()) && await points(A, 'A') === '0', 'Memory : paire trouvée, elle n\'est pas encore sur la pile');
  await W(550); check(await t.page.locator('.mc-vol').count() >= 2, 'Memory : la paire s\'envole');
  await W(900);
  check(await t.page.locator('.mc-vol').count() === 0 && await points(A, 'A') === '1' && await points(B, 'A') === '1' && (await j(B, 'A').locator('.pt-pile').textContent()) === deck[0] && await A.locator('.mc.parti').count() === 2, 'Memory : elle est sur ma pile, chez tout le monde ; ses places sont vides');
  check(await A.locator('[data-garde]').count() === 2 && await A.locator('.pt-j.actif').getAttribute('data-pid') === 'A', 'Memory : rien n\'est refait, et je rejoue');
  const a = deck.findIndex((e, i) => i > 0 && i !== autre), b = deck.findIndex((e, i) => i > a && i !== autre && e !== deck[a]);
  await act(t, 'A', { type: 'flip', i: a }); await act(t, 'A', { type: 'flip', i: b }); await W(400);
  check(/Raté/.test(await A.locator('.pt-dit').innerText()) && await j(A, 'A').locator('[data-triste]').count() === 1, 'Memory : raté, mon personnage fait la tête');
  await W(1600); check(await A.locator('.pt-j.actif').getAttribute('data-pid') === 'B' && /À Bob/.test(await A.locator('.pt-dit').innerText()), 'Memory : au tour de Bob'); await lisible('Memory, au tour de Bob');
  // Bob s'en va une carte à la main : elle se recache, au suivant.
  await act(t, 'B', { type: 'flip', i: a }); await t.page.evaluate(() => { const H = window.__h; H.room.players[1].on = false; H.G.onLeave(H.room, H.s, 'B', H.api); H.push(); }); await W(700);
  check(await t.get(() => window.__h.s.cur) === 'C' && await A.locator('.mc.up:not(.done)').count() === 0, 'Memory : celui qui jouait est parti, la partie continue');
  await t.page.evaluate(() => { const s = window.__h.s; for (let i = 0; i < s.deck.length; i++) if (!s.owner[i]) s.owner[i] = 'C'; const [x, y] = [s.deck.length - 1, s.deck.indexOf(s.deck[s.deck.length - 1])]; delete s.owner[x]; delete s.owner[y]; window.__fin = [y, x]; window.__h.push(); });
  for (const i of await t.get(() => window.__fin)) await act(t, 'C', { type: 'flip', i });
  await W(700); check(await A.locator('.podium').count() === 0, 'Memory : on voit la dernière paire avant le podium'); await W(1700); check(await A.locator('.podium').count() === 1, 'Memory : le podium');
  await fin('Memory');
}

async function yams() {
  const { t, A, B, lisible, fin } = await jeu('yamsOnline');
  const kase = (c, v = A) => v.locator(`.yf-l[data-c="${c}"]`), bouton = A.locator('.host-dock .btn');
  await lisible('Yam\'s, au départ'); check(!(await B.locator('.host-dock').isVisible()) && /Feuille d'Alice/.test(await B.locator('.yf').innerText()), 'Yam\'s : les autres suivent ma feuille, sans bouton');
  await A.locator('.ys-die').nth(2).click(); await W(200); check(await t.get(() => window.__h.s.rolls) === 1, 'Yam\'s : toucher les dés posés les lance');
  await des(t, [3, 3, 5, 5, 5]); await W(1300);
  check(/Full !/.test(await A.locator('.ys-piste .sus-tampon').innerText()) && await kase('full').innerText().then((x) => /25/.test(x)) && await kase('carre').evaluate((e) => e.classList.contains('zero')), 'Yam\'s : la belle combinaison est tamponnée, chaque case dit ce qu\'elle rapporte');
  await lisible('Yam\'s, à mon tour');
  await t.page.evaluate(() => { document.querySelector('#v-A .yf-l').dataset.garde = '1'; document.querySelector('#v-A .ys-die').dataset.garde = '1'; });
  await A.locator('.ys-die').nth(4).click(); await W(300);
  check(await A.locator('.ys-die.held').count() === 1 && await B.locator('.ys-die.held').count() === 1 && await kase('n1', B).isDisabled(), 'Yam\'s : le dé gardé descend, les autres le voient sans pouvoir toucher');
  await bouton.click(); await W(200); check(await t.get(() => window.__h.s.dice[4]) === 5 && /encore 1/.test(await bouton.innerText()), 'Yam\'s : il ne roule plus');
  await bouton.click(); await W(900); check(await bouton.isDisabled() && /Choisis une case/.test(await A.locator('.pt-dit').innerText()), 'Yam\'s : après 3 lancers, il faut choisir une case'); await lisible('Yam\'s, 3 lancers');
  await des(t, [3, 3, 5, 5, 5]); await kase('full').click(); await W(400);
  check(await points(A, 'A') === '25' && /Tu inscris 25 au Full/.test(await A.locator('.pt-dit').innerText()) && /Alice inscrit 25 au Full/.test(await B.locator('.pt-dit').innerText()) && /Feuille de Bob/.test(await A.locator('.yf').innerText()), 'Yam\'s : inscrit, puis la feuille de Bob');
  check(await j(A, 'A').locator('[data-joie]').count() === 1, 'Yam\'s : une belle case, mon personnage saute');
  await j(A, 'A').click(); await W(150); check(/Ta feuille/.test(await A.locator('.yf').innerText()) && /25/.test(await kase('full').innerText()) && await kase('n1').isDisabled(), 'Yam\'s : toucher ma tête montre ma feuille');
  await act(t, 'B', { type: 'roll' }); await W(300); check(/Ta feuille/.test(await A.locator('.yf').innerText()) && await A.locator('[data-garde]').count() === 2, 'Yam\'s : elle reste affichée pendant que Bob joue, rien n\'est refait');
  await t.page.evaluate(() => { const H = window.__h; for (const p of 'ABCD') for (const c of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'brelan', 'carre', 'full', 'petite', 'grande', 'yams', 'chance']) if (H.s.sheets[p][c] == null) H.s.sheets[p][c] = 5; delete H.s.sheets.B.chance; H.push(); });
  await act(t, 'B', { type: 'score', c: 'chance' }); await W(400);
  check(await A.locator('.podium').count() === 1 && await A.locator('.yt thead th[data-pid]').count() === 4 && (await tient(t.page))[1] <= 0, 'Yam\'s : le podium et les feuilles de tous'); await fin('Yam\'s');
}

async function tele() {
  const t = await tvSim(); const tout = async (nom) => { const o = await t.fits(); check(o === true || (o && o.ok), `Télé, ${nom} : tout tient dans l'écran`, o); };
  await t.load(JEU, 'memoryOnline', { pairs: 15 }, 6); await W(500); const deck = await t.get(() => window.__tv.s.deck);
  for (const i of [0, deck.indexOf(deck[0], 1)]) await t.act('A', { type: 'flip', i }); await W(1700);
  check(await t.page.locator('.tv .mc.parti').count() === 2 && (await t.page.locator('.tv .pt-j[data-pid=A] .pt-pts').innerText()) === '1' && await t.page.locator('.tv .df-place svg').count() === 1, 'Télé, Memory : la paire est sur la pile d\'Alice'); await tout('Memory');
  await t.load(JEU, 'yamsOnline', {}, 6); await t.act('A', { type: 'roll' }); await des(t, [2, 2, 2, 2, 2], '__tv'); await W(1200);
  check(/Yam's !/.test(await t.page.locator('.tv .ys-piste').innerText()) && await t.page.locator('.tv .yt thead th.cur').getAttribute('data-pid') === 'A', 'Télé, Yam\'s : les dés, la colonne de celui qui joue'); await tout('Yam\'s');
  await t.act('A', { type: 'score', c: 'yams' }); await W(400); check(await t.page.locator('.tv .yt td.ecrit').innerText() === '50' && /Alice inscrit 50 au Yam's/.test(await t.txt()), 'Télé, Yam\'s : la case s\'écrit');
  check(!t.errors.length && !(await t.state()).log.length, 'Télé : aucune erreur', [t.errors, (await t.state()).log]); await t.browser.close();
}

async function local() {
  const { browser, page, errors } = await open('#/memory', { deviceScaleFactor: 1, viewport: { width: 320, height: 568 } });
  const go = async (id) => { await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob']))); await page.goto('http://app.test/#/' + id); await page.reload(); await page.waitForFunction(() => { const b = document.querySelector('.ap-pied .btn'); return b && !b.disabled; }); await page.locator('.ap-pied .btn').first().click(); await W(1100); };
  const ok = async (nom) => { const d = lire(await page.evaluate(defauts, ['.jn', CORAIL])), o = await tient(page); check(!d.length && o[0] <= 1 && o[1] <= 0, `${nom}, un seul téléphone : tout se lit et tient à 320 px`, [d, o]); };
  await go('memory'); check(await page.locator('.jn[data-m=ici]').count() === 1 && /À Alice/.test(await page.locator('.pt-dit').innerText()), 'Memory, un seul téléphone : au tour d\'Alice'); await ok('Memory');
  await go('yams'); await page.locator('.host-dock .btn').click(); await W(900); await ok('Yam\'s'); await page.locator('.yf-l[data-c=chance]').click(); await W(400);
  check(/À Bob/.test(await page.locator('.pt-dit').innerText()) && /Feuille de Bob/.test(await page.locator('.yf').innerText()) && !/\bToi\b/.test(await page.locator('.jn').innerText()), 'Yam\'s, un seul téléphone : on passe à Bob');
  const e = errors.filter((x) => !/WebSocket/.test(String(x))); check(!e.length, 'Un seul téléphone : aucune erreur', e); await browser.close();
}

run(async () => { await Promise.all([memory(), yams(), tele(), local()]); });
