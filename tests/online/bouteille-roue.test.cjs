// La Bouteille et La roue des gages au style de l'accueil (js/tourne-vue.js) : à 320 × 568, l'objet s'arrête bien sur la bonne
// personne ou la bonne case, on le lance du doigt ; la télé (tout tient) ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], JEU = '/js/online/hasard.js';
async function jeu(ex, qui) {
  const t = await mp(JEU, ex, {}, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate((k) => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; const me = document.getElementById('v-A'), corps = document.createElement('div'); corps.className = 'col grow'; corps.append(...me.childNodes); me.append(corps); const H = window.__h; H.s[k] = 'A'; H.push(); }, qui);
  await W(500);
  return { t, A: t.at('A'), B: t.at('B'), S: () => t.get(() => window.__h.s), async lisible(nom) {
    const d = await t.page.evaluate(defauts, ['#v-A .jn', MENTHE]); check(!d.length, `${nom} : tout se lit, rien ne dépasse à 320 px`, d);
    check(await t.page.evaluate(() => document.documentElement.scrollHeight - innerHeight) <= 1, `${nom} : rien à faire défiler`);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}
/** La tête la plus proche du goulot (le bas de la bouteille → son bouchon), dans la page. */
const visee = (sel) => { const r = document.querySelector(sel + ' .bt-ring').getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(document.querySelector(sel + ' .bt-bottle')).transform), a = Math.atan2(m.b, m.a);
  const R = r.width * 0.375, x = r.left + r.width / 2 + R * Math.sin(a), y = r.top + r.height / 2 - R * Math.cos(a);
  return [...document.querySelectorAll(sel + ' .bt-name')].map((e) => { const b = e.querySelector('.jn-tete').getBoundingClientRect(); return [Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y), e.dataset.pid]; }).sort((p, q) => p[0] - q[0])[0][1]; };
/** La case sous la languette. */
const caseVisee = (sel) => { const e = document.querySelector(sel + ' .wheel-pointer').getBoundingClientRect(), r = document.querySelector(sel + ' .wheel-wrap').getBoundingClientRect();
  const g = document.elementsFromPoint(e.left + e.width / 2, r.top + r.height * 0.16).map((x) => x.closest('.ro-disque g')).find(Boolean); return g && g.querySelector('text').textContent; };

async function bouteille() {
  const { t, A, B, S, lisible, fin } = await jeu('bouteilleOnline', 'spinner');
  await lisible('Bouteille, à moi');
  check(!(await B.locator('.host-dock .btn').count()) && /Alice va lancer/.test(await B.innerText()), 'Bouteille : les autres regardent');
  await B.locator('.bt-ring').dispatchEvent('click'); await W(150);
  check((await S()).phase === 'idle', 'Bouteille : un spectateur qui touche ne lance rien');
  await t.page.evaluate(() => { const v = document.querySelector('#v-A'); window.__b = v.querySelector('.bt-bottle'); window.__t = v.querySelector('.bt-name[data-pid=B]'); });
  const r = await A.locator('.bt-ring').boundingBox();
  await t.page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await t.page.mouse.down(); await t.page.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.3, { steps: 4 }); await t.page.mouse.up(); await W(300);
  let s = await S();
  check(s.phase === 'spin' && s.n === 1, 'Bouteille : lancée d\'un geste du doigt, une seule fois', [s.phase, s.n]);
  check(!(await A.locator('.qcard, .host-dock .btn').count()), 'Bouteille : rien de dévoilé pendant qu\'elle tourne');
  await W(4400); s = await S();
  check(await t.page.evaluate(visee, '#v-A') === s.target && await t.page.evaluate(visee, '#v-B') === s.target, 'Bouteille : elle pointe la personne désignée, sur tous les téléphones', s.target);
  check(await A.locator('.bt-name.hit').getAttribute('data-pid') === s.target && await A.locator('.bt-name.duo').getAttribute('data-pid') === 'A', 'Bouteille : les deux têtes concernées ressortent');
  check(/ et toi/.test(await A.locator('.qcard .jn-theme').innerText()) && /Refuser = /.test(await A.locator('.tn-refus').innerText()), 'Bouteille : le défi, pour qui, le prix du refus');
  check(/C'est toi/.test(await t.at(s.target).locator('h2').innerText()), 'Bouteille : la personne désignée le voit en grand');
  await lisible('Bouteille, défi');
  check(await t.page.evaluate(() => { const v = document.querySelector('#v-A'); return window.__b === v.querySelector('.bt-bottle') && window.__t === v.querySelector('.bt-name[data-pid=B]'); }), 'Bouteille : la bouteille et les têtes sont gardées');
  if (s.target !== 'A') { await t.at(s.target).locator('.host-dock .btn').dispatchEvent('click'); await W(200); check((await S()).phase === 'spin', 'Bouteille : la personne désignée relance'); }
  await fin('Bouteille');
}

async function roue() {
  const { t, A, B, S, lisible, fin } = await jeu('roueOnline', 'who');
  await lisible('Roue, à moi');
  await t.page.evaluate(() => { window.__r = document.querySelector('#v-A .ro-disque'); });
  await A.locator('.host-dock .btn').click(); await W(5300);
  const s = await S(), noms = { gage: 'Gage', joker: 'Joker', double: 'Double', tous: 'Tous !', choisis: 'Tu choisis', sip: 'Pénalité' };
  check(await t.page.evaluate(caseVisee, '#v-A') === noms[s.res.kind], 'Roue : la case sous la languette est la bonne', [await t.page.evaluate(caseVisee, '#v-A'), s.res.kind]);
  check(await t.page.evaluate(() => window.__r === document.querySelector('#v-A .ro-disque')), 'Roue : la roue est gardée');
  check(await A.locator('.ro-moyeu .jn-tete:visible').count() === 1, 'Roue : une seule tête au milieu');
  // Chaque sorte de case, vue par celui qui tombe dessus et par les autres.
  for (const [idx, kind, moi, autre] of [[1, 'joker', /Tu échappes/, /Alice échappe/], [3, 'double', /Double gage pour toi/, /Double gage pour Alice/], [5, 'tous', /Tout le monde/, /Tout le monde/], [7, 'choisis', /Choisis ta victime/, /Alice choisit sa victime/], [9, 'sip', /Tu prends 2/, /Alice prend 2/], [0, 'gage', /Un gage pour toi/, /Un gage pour Alice/]]) {
    await t.page.evaluate(([i, k]) => { const H = window.__h, g = ['gage', 'double', 'tous', 'choisis'].includes(k); Object.assign(H.s, { idx: i, victim: 'A', who: 'B', phase: 'result', res: { kind: k, g1: g ? 'Fais une déclaration d\'amour à un objet de la pièce, avec conviction, pendant 30 secondes' : null, g2: k === 'double' ? 'Parle avec un accent inventé jusqu\'à ton prochain tour' : null } }); H.s.n++; H.push(); }, [idx, kind]);
    await W(600);
    const a = (await A.innerText()).replace(/\u00a0/g, ' '), b = (await B.innerText()).replace(/\u00a0/g, ' ');
    check(moi.test(a) && autre.test(b), `Roue, ${kind} : bien dit à chacun`, [a, b]);
    await lisible(`Roue, ${kind}`);
  }
  await fin('Roue');
}

async function tele() {
  const t = await tvSim();
  await t.load(JEU, 'bouteilleOnline', {}, 6); await W(500);
  check(await t.fits() && await t.page.locator('.bt-name').count() === 6, 'Télé, Bouteille : tout le monde autour du tapis, tout tient');
  await t.act(await t.get(() => window.__tv.s.spinner), { type: 'spin' }); await W(4700);
  check(await t.page.evaluate(visee, '.tv') === await t.get(() => window.__tv.s.target), 'Télé, Bouteille : elle pointe la bonne personne');
  check(await t.fits() && await t.page.locator('.qcard').count() === 1 && !(await t.page.locator('.tn button').count()), 'Télé, Bouteille : le défi, aucun bouton');
  await t.load(JEU, 'roueOnline', {}, 6); await W(400);
  await t.act(await t.get(() => window.__tv.s.who), { type: 'spin' }); await W(1500);
  check(await t.fits(), 'Télé, Roue : rien ne dépasse pendant qu\'elle tourne'); await W(3800);
  await t.page.evaluate(() => { const H = window.__tv; H.room.players.find((p) => p.pid === H.s.victim).name = 'Maximilienne-A.'; H.s.idx = 3; H.s.res = { kind: 'double', g1: 'Fais une déclaration d\'amour à un objet de la pièce, avec conviction, pendant 30 secondes', g2: 'Parle avec un accent inventé jusqu\'à ton prochain tour' }; H.s.n++; H.push(); }); await W(500);
  check(await t.fits() && await t.page.locator('.tn-carte .big').count() === 2, 'Télé, Roue : un double gage tient');
  check(!t.errors.length && !(await t.state()).log.length, 'Télé : aucune erreur', [t.errors, (await t.state()).log]);
  await t.browser.close();
}

async function local() {
  const o = await open('', { viewport: { width: 320, height: 568 } }), page = o.page;
  const lance = async (id, noms) => { await page.evaluate((n) => localStorage.setItem('ambiance:players', JSON.stringify(n)), noms); await page.goto('http://app.test/#/' + id); await page.reload(); await page.locator('.ap-pied .btn').first().click(); await page.locator('.tn').waitFor(); await W(500); };
  const lis = async (nom) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `Un seul téléphone, ${nom} : tout se lit`, d); check(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight) <= 1, `Un seul téléphone, ${nom} : rien à faire défiler`); };
  await lance('bouteille', ['Alice', 'Bob', 'Chloé']); await lis('Bouteille');
  await page.locator('.host-dock .btn').click(); await W(4600);
  const hit = await page.locator('.bt-name.hit').getAttribute('data-pid');
  check(await page.evaluate(visee, 'body') === hit && await page.locator('.qcard').count() === 1, 'Un seul téléphone, Bouteille : elle pointe la personne du défi'); await lis('défi');
  await page.locator('.bt-ring').click(); await W(300);
  check(await page.locator('.tn').getAttribute('data-phase') === 'spin' && !(await page.locator('.qcard').count()), 'Un seul téléphone, Bouteille : toucher la bouteille la relance');
  for (const noms of [[], ['Alice', 'Bob']]) {
    await lance('roue', noms);
    await page.locator('.host-dock .btn').click(); await W(5200);
    check(await page.locator('.qcard').count() === 1 && await page.locator('.ro-moyeu .jn-tete:visible').count() === (noms.length ? 1 : 0), `Un seul téléphone, Roue : un résultat ${noms.length ? 'pour quelqu\'un' : 'sans prénoms'}`); await lis('Roue');
  }
  check(!o.errors.length, 'Un seul téléphone : aucune erreur', o.errors);
  await o.browser.close();
}

run(async () => { await Promise.all([bouteille(), roue()]); await Promise.all([tele(), local()]); });
