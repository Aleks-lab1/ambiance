// Et si… ?, Cap ou pas cap ?, Action ou vérité au style de l'accueil (js/defi-vue.js) : la scène, la carte, le tampon, à 320 × 568 ;
// Et si écrit (sans parler) ; la télé (tout tient, textes les plus longs) ; Action ou vérité sur un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115];
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; if (H.G.action(H.room, H.s, p, x, H.api)) H.push(); }, [pid, a]);
const S = (t) => t.get(() => window.__h.s);
/** Une seule vue, à la taille d'un petit téléphone. */
async function seul(t, voir = 'A') {
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate((v) => {
    const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1';
    for (const e of wrap.children) e.style.cssText = e.id === 'v-' + v ? '' : 'position:absolute;left:-9999px;width:390px';
  }, voir);
  await W(500);
}
const lisible = async (t, nom) => { const d = await t.page.evaluate(defauts, ['#v-A .jn', MENTHE]); check(!d.length, `${nom} : tout se lit, rien ne dépasse à 320 px`, d); };
const enVue = (t, sel) => t.page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === e; });

const sansErreur = async (t, nom) => { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); };

/** Et si, Cap, Action ou vérité : celui dont c'est le tour sur la scène, la carte, le tampon, puis au suivant. */
async function defis(ex) {
  const t = await mp('/js/online/cartes.js', ex, {}, 4), A = t.at('A'), choix = ex === 'actionOnline', defi = ex !== 'etsiOnline';
  await act(t, (await S(t)).who, {}); await seul(t);
  for (let i = 0; i < 4 && (await S(t)).who !== 'B'; i++) { // jusqu'au tour de Bob
    const w = (await S(t)).who;
    if (choix) await act(t, w, { type: 'choose', kind: 'action' });
    if (defi) await act(t, w, { type: 'done', ok: false });
    await act(t, w, { type: 'next' });
  }
  await W(800);
  const suiv = await t.get(() => { const s = window.__h.s; return s.order[(s.order.indexOf(s.who) + 1) % s.order.length]; });
  check(/Au tour de Bob/.test(await A.locator('.df-dit').innerText()) && await A.locator('.df-suiv').innerText().then((x) => x.includes(suiv === 'A' ? 'Toi' : { C: 'Chloé', D: 'David' }[suiv])), `${ex} : qui joue, qui vient ensuite`);
  if (choix) {
    await lisible(t, 'Action ou vérité, le choix');
    check(await t.at('C').locator('button.df-choix').count() === 0 && await t.at('C').locator('.df-choix').count() === 2 && !(await t.at('C').locator('.df-suite button').count()), 'le choix : un spectateur regarde seulement');
    await t.page.evaluate(() => document.querySelector('#v-B .df-choix[data-k=verite]').click()); await W(700);
    check((await S(t)).kind === 'verite' && /Vérité/.test(await A.locator('.df-carte .jn-theme').innerText()), 'toucher « Vérité » : la carte se retourne');
  }
  await lisible(t, `${ex}, la carte`);
  check(await enVue(t, '#v-A .host-dock .btn') && !(await t.at('C').locator('.host-dock .btn').count()), `${ex} : le chef a les boutons, pas un spectateur`);
  await t.page.evaluate(() => { document.querySelector('#v-A .df-place > *').dataset.garde = '1'; document.querySelector('#v-A .df-carte').dataset.garde = '1'; window.__h.push(); });
  check(await A.locator('.df-place > [data-garde]').count() === 1 && await A.locator('.df-carte[data-garde]').count() === 1, `${ex} : une mise à jour ne refait ni le personnage ni la carte`);
  if (defi) {
    await act(t, 'B', { type: 'done', ok: false }); await W(900);
    check(/Refusé|Pas cap/.test(await A.locator('.df-lumiere .sus-tampon').innerText()) && await A.locator('.df-place [data-triste="1"]').count() === 1, `${ex} : refusé, le tampon et il fait la tête`);
    await lisible(t, `${ex}, le résultat`);
  }
  await A.getByRole('button', { name: /Joueur suivant/ }).click(); await W(700);
  check(!(await A.locator('[data-garde]').count()) && !(await A.locator('.sus-tampon:not(:empty)').count()) && !/Bob/.test(await A.locator('.df-dit').innerText()), `${ex} : au suivant, tout repart`);
  await sansErreur(t, ex);
}

async function defisEcrits() {
  const t = await mp('/js/online/cartes.js', 'etsiOnline', { silent: true }, 4), A = t.at('A');
  await seul(t); await lisible(t, 'Et si écrit, la réponse');
  await A.locator('.df .input').fill('Je pars en Islande'); await act(t, 'B', { type: 'write', t: 'Je dors' }); await W(200);
  check(await A.locator('.df .input').inputValue() === 'Je pars en Islande', 'Et si écrit : le texte tapé reste quand un autre répond');
  await A.getByRole('button', { name: 'Envoyer' }).click();
  for (const p of ['C', 'D']) await act(t, p, { type: 'write', t: 'Réponse de ' + p }); await W(700);
  await lisible(t, 'Et si écrit, le vote');
  const i = (await S(t)).list.indexOf('B'); await A.locator(`.df-rep[data-i="${i}"]`).click(); await W(200);
  await act(t, 'C', { type: 'vote', i }); await W(200);
  check(await A.locator(`.df-rep.on[data-i="${i}"]`).count() === 1 && await A.locator('button.df-rep').count() === 3, 'Et si écrit : mon vote se voit, pas de vote pour moi-même');
  await act(t, 'A', { type: 'results' }); await W(700); await lisible(t, 'Et si écrit, les résultats');
  check(/Bob\s+2 votes/.test(await A.locator('.df-rep').first().innerText()), 'Et si écrit : la plus votée en premier');
  await sansErreur(t, 'Et si écrit');
}

async function defisTele() {
  const tv = await tvSim(), s = () => tv.get(() => window.__tv.s);
  const cadre = () => tv.page.evaluate(() => { const z = document.querySelector('.df-tv').getBoundingClientRect(); return [...document.querySelectorAll('.df-tv :is(.df-carte, .df-carte .big, .df-dit h2, .df-coin, .df-choix, .df-rep, .df-place .jn-perso)')].filter((e) => e.offsetParent).every((e) => { const r = e.getBoundingClientRect(); return r.top >= z.top - 12 && r.bottom <= z.bottom + 12 && r.left >= z.left - 12 && r.right <= z.right + 12 && e.scrollHeight <= e.clientHeight + 6; }); });
  for (const ex of ['actionOnline', 'capOnline', 'etsiOnline']) {
    await tv.load('/js/online/cartes.js', ex, {}, 6); await W(900);
    check(await tv.fits() && await cadre() && (await tv.page.locator('.tv-main > .tv-side').isVisible()) === (ex !== 'etsiOnline'), `${ex}, télé : tout tient, classement seulement s'il y a des points`);
    if (ex === 'actionOnline') await tv.act((await s()).who, { type: 'choose', kind: 'action' });
    // Le texte le plus long du jeu et un long prénom.
    await tv.get(() => { const t = window.__tv, x = t.s; x.card.t = 'Cap de raconter ton pire souvenir de vacances en imitant la personne assise à ta gauche pendant deux minutes ?'; t.room.players.find((p) => p.pid === x.who).name = 'Maximilienne-Anne'; x.n++; }); await tv.act('A', { type: 'rien' }); await tv.act((await s()).who, { type: ex === 'etsiOnline' ? 'rien' : 'done', ok: false }); await W(900);
    check(await tv.fits() && await cadre(), `${ex}, télé : texte et prénom les plus longs`);
  }
  await tv.load('/js/online/cartes.js', 'etsiOnline', { silent: true }, 6);
  for (const p of (await tv.get(() => window.__tv.room.players.map((x) => x.pid)))) await tv.act(p, { type: 'write', t: 'Je fais croire à tout le monde que je suis devenu invisible et je vide les placards des voisins ' + p });
  await W(900); check(await tv.fits() && await cadre(), 'Et si écrit, télé : toutes les réponses tiennent');
  await tv.act((await s()).who, { type: 'results' }); await W(900); check(await tv.fits() && await cadre(), 'Et si écrit, télé : les résultats tiennent');
  check(!tv.errors.length && !(await tv.state()).log.length, 'défis à la télé : aucune erreur', [tv.errors, (await tv.state()).log]);
  await tv.browser.close();
}

async function actionLocal() {
  const o = await open('#/action', { viewport: { width: 320, height: 568 } }), page = o.page, lis = async (n) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `Action ou vérité, un seul téléphone, ${n} : tout se lit`, d); };
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob']))); await page.reload();
  await page.locator('.ap-pied .btn').first().click(); await W(700); await lis('le choix');
  const qui = () => page.locator('.df-dit h2').innerText(), q0 = await qui();
  await page.locator('.df-choix[data-k=action]').click(); await W(600); await lis('la carte');
  await page.getByRole('button', { name: 'Je refuse' }).click(); await W(400);
  check(/refuse/.test(await qui()) && /Refusé/.test(await page.locator('.sus-tampon').innerText()), 'refus : le tampon');
  await page.locator('.df-choix').first().waitFor({ timeout: 4000 });
  check(/À toi/.test(await qui()) && await qui() !== q0, 'puis au suivant, tout seul');
  await page.locator('.df-choix').first().click(); await W(300); await page.getByRole('button', { name: 'Fait !' }).click();
  await page.locator('.topbar .icon-btn').first().click(); await W(1900);
  check(await page.locator('.ap-pied').isVisible(), 'revenir aux réglages pendant le tampon : on y reste');
  check(!o.errors.length, 'action : aucune erreur', o.errors); await o.browser.close();
}

run(async () => {
  await Promise.all([defis('etsiOnline'), defis('capOnline'), defis('actionOnline')]);
  await Promise.all([defisEcrits(), defisTele(), actionLocal()]);
});
