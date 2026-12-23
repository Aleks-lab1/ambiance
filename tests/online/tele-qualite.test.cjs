// Netteté et fluidité de l'écran télé (js/online/tele-qualite.js) sur les 6 jeux en temps réel, avec une télé qui annonce
// 960 × 540 points à 2× (dalle 1080p) et que l'appli reconnaît (`html.lite`) : dessinée en 1080 lignes, et non plus en 540.
const { tvSim } = require('../lib/tv-sim.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
const JEUX = [
  ['slither', 'slitherOnline', { bots: 3 }], ['conquete', 'conqueteOnline', { bots: 3 }], ['diep', 'diepOnline', { mode: 'ffa', bots: 3 }],
  ['radeaux', 'radeauxOnline', {}], ['foule', 'fouleOnline', {}], ['course', 'courseOnline', {}],
];
/** Le plus grand canvas de la scène : pixels dessinés par pixel affiché, et s'il y a bien une image dedans. */
const lire = (t) => t.get(() => {
  const c = [...document.querySelectorAll('.tv-stage canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  if (!c || !c.clientWidth) return null;
  const g = c.getContext('2d'); let n = 0;
  for (const x of [0.2, 0.5, 0.8]) for (const y of [0.3, 0.6]) if (g.getImageData(Math.floor(c.width * x), Math.floor(c.height * y), 1, 1).data[3]) n++;
  return { r: c.width / c.clientWidth, rh: c.height / c.clientHeight, n, lite: document.documentElement.classList.contains('lite') };
});
const pres = (a, r) => a && Math.abs(a.r - r) < 0.02 && Math.abs(a.rh - r) < 0.02 && a.n >= 3;
async function lancer(t, [f, exp, st]) {
  await t.load(`/js/online/${f}.js`, exp, st, 3);
  if (f === 'radeaux') { await W(300); await t.act('A', { type: 'go' }); }
  await W(1500);
}

run(async () => {
  {
    const t = await tvSim({ width: 960, height: 540, dpr: 2 });
    await t.get(() => document.documentElement.classList.add('lite'));
    for (const j of JEUX) {
      await t.get(() => { delete window.__teleEssai; });
      await lancer(t, j);
      let a = await lire(t);
      check(pres(a, 2), `${j[0]} : télé reconnue, dessinée en 1080 lignes`, a);
      check(await t.fits(), `${j[0]} : tout tient dans l'écran`);
      await t.shot('net-' + j[0]);
    }
    await t.get(() => window.__tv.ui.destroy());
    check(await t.get(() => document.documentElement.classList.contains('lite')), 'télé reconnue : elle reste allégée après le jeu');
    check(!t.errors.length && !(await t.state()).log.length, 'aucune erreur', [t.errors, (await t.state()).log]);
    await t.browser.close();
  }
  // Appareil trop lent (seuils d'essai) : les crans descendent pendant la partie, l'image continue, jamais sous 720 lignes.
  for (const j of JEUX) {
    const t = await tvSim({ width: 960, height: 540, dpr: 2 });
    await t.get(() => { window.__teleEssai = { bas: 1e4, haut: 1e5, fenetreMs: 150, chauffe: 0, pause: 50, gain: 0 }; });
    await lancer(t, j);
    let a = null;
    for (let k = 0; k < 40 && !pres(a, 4 / 3); k++) { await W(300); a = await lire(t); }
    check(pres(a, 4 / 3) && a.lite, `${j[0]} : télé lente, effets coupés puis 720 lignes, le jeu reste dessiné`, a);
    await t.shot('lent-' + j[0]);
    await t.get(() => window.__tv.ui.destroy());
    check(!(await t.get(() => document.documentElement.classList.contains('lite'))), `${j[0]} : les effets reviennent hors du jeu`);
    check(!t.errors.length && !(await t.state()).log.length, `${j[0]} : aucune erreur`, [t.errors, (await t.state()).log]);
    await t.browser.close();
  }
  // Diagnostic : caché au départ, bouton et touche D, rien hors des jeux en temps réel.
  {
    const t = await tvSim();
    await lancer(t, JEUX[1]);
    const b = t.page.getByRole('button', { name: 'Diagnostic de l\'image' });
    check(await b.isVisible() && !(await t.page.locator('.tv-diag').count()), 'diagnostic : un bouton, rien d\'affiché au départ');
    await b.click(); await W(1300);
    const txt = await t.page.locator('.tv-diag').innerText();
    check(/images par seconde/.test(txt) && /Image 1280 × 720/.test(txt), 'diagnostic : images par seconde et netteté', txt);
    await t.shot('diagnostic');
    await t.page.keyboard.press('d');
    check(!(await t.page.locator('.tv-diag').count()), 'diagnostic : la touche D le referme');
    await t.page.keyboard.press('d');
    await t.load('/js/online/vote.js', 'voteTP', {}, 3); await W(400);
    check(!(await b.isVisible()) && !(await t.page.locator('.tv-diag').count()), 'diagnostic : absent d\'un jeu qui n\'est pas en temps réel');
    check(!t.errors.length, 'diagnostic : aucune erreur', t.errors);
    await t.browser.close();
  }
});
