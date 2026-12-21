// Mode allégé des jeux .io (lot 3.3, vieux téléphones et télés lentes) : Slither.io, La conquête, Diep.io.
// 1. Téléphone à écran 2× (deviceScaleFactor 2) : canvas à 2× normalement, à 1× en mode allégé (`html.lite`), de nouveau à 2×
//    quand la classe part ; le dessin continue (pas de canvas vide), aucune erreur JS ; la bascule se fait EN COURS de partie.
// 2. Mode allégé automatique : porte d'essai `window.__legerEssai` (le navigateur piloté ne déclenche jamais tout seul) → la classe
//    `lite` est posée pendant le menu / la partie de Diep.io, et le canvas passe à 1×.
// 3. Diep.io allégé : on voit toujours les chars, la mini-carte est dessinée, le monde de la partie ne change pas.
const { mp } = require('../lib/mp.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

/** Taille interne et taille affichée du canvas + nombre d'échantillons non transparents sur 9 points. */
const lire = (loc) => loc.evaluate((c) => {
  const g = c.getContext('2d');
  let opaques = 0;
  for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
    if (g.getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data[3] > 0) opaques++;
  }
  return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, opaques };
});

run(async () => {
  // ---------- 1. Bascule normal → allégé → normal, en pleine partie, pour les trois jeux ----------
  for (const [nom, mod, exp, sel] of [
    ['Slither.io', '/js/online/slither.js', 'slitherOnline', '.sl-cv'],
    ['La conquête', '/js/online/conquete.js', 'conqueteOnline', '.cq-cv'],
    ['Diep.io', '/js/online/diep.js', 'diepOnline', '.dp-cv'],
  ]) {
    const m = await mp(mod, exp, nom === 'Diep.io' ? { mode: 'ffa', bots: 3 } : { bots: 3 }, 2, { deviceScaleFactor: 2 });
    for (let k = 0; k < 40 && (await m.state()).phase !== 'jeu'; k++) await W(200);
    check((await m.state()).phase === 'jeu', `${nom} : la partie est lancée`);
    await W(500);
    const cv = m.at('A').locator(sel).first();
    let a = await lire(cv);
    check(Math.abs(a.w / a.cw - 2) < 0.05 && Math.abs(a.h / a.ch - 2) < 0.05 && a.opaques >= 3, `${nom} : sans mode allégé, le dessin est à 2× (${a.w}×${a.h} pour ${a.cw}×${a.ch})`, a);
    await m.page.evaluate(() => document.documentElement.classList.add('lite'));
    await W(600);
    a = await lire(cv);
    check(Math.abs(a.w - a.cw) <= 1 && Math.abs(a.h - a.ch) <= 1 && a.opaques >= 3, `${nom} : en mode allégé (posé en pleine partie), le dessin passe à 1× et continue (${a.w}×${a.h})`, a);
    const f1 = await m.page.evaluate(() => window.__h.s.world.t);
    await W(400);
    const f2 = await m.page.evaluate(() => window.__h.s.world.t);
    check(f2 > f1, `${nom} : la partie avance toujours en mode allégé`, [f1, f2]);
    await m.page.evaluate(() => document.documentElement.classList.remove('lite'));
    await W(600);
    a = await lire(cv);
    check(Math.abs(a.w / a.cw - 2) < 0.05 && a.opaques >= 3, `${nom} : le mode allégé retiré, le dessin revient à 2×`, a);
    check(!m.errors.length, `${nom} : aucune erreur JS`, m.errors);
    await m.browser.close();
  }

  // ---------- 2. Mode allégé automatique (porte d'essai) : Diep.io solo ----------
  {
    const { browser, page, errors } = await open('', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    await W(500);
    check(!(await page.evaluate(() => document.documentElement.classList.contains('lite'))), 'automatique : pas allégé au départ');
    await page.evaluate(() => { window.__legerEssai = { fps: 1000, fenetres: 2, fenetreMs: 200, chauffe: 0 }; location.hash = '#/diep'; });
    for (let k = 0; k < 30 && !(await page.evaluate(() => document.documentElement.classList.contains('lite'))); k++) await W(200);
    check(await page.evaluate(() => document.documentElement.classList.contains('lite')), 'automatique : un appareil lent (seuil d\'essai) passe le site en mode allégé tout seul, dès le menu de Diep.io');
    await page.locator('.dp-menu-go').click();
    await W(900);
    const a = await lire(page.locator('.dp-cv').last());
    check(Math.abs(a.w - a.cw) <= 1 && a.opaques >= 3, 'automatique : l\'arène de Diep.io est dessinée à 1×', a);
    // Les chars sont toujours dessinés et la mini-carte aussi (pas de canvas vide).
    const mini = await page.evaluate(() => {
      const c = document.querySelector('canvas.dp-mini');
      if (!c) return null;
      const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return { w: c.width, cw: c.clientWidth, opaque: n };
    });
    check(mini && mini.opaque > 100 && Math.abs(mini.w - mini.cw) <= 1, 'automatique : la mini-carte de Diep.io est dessinée, à 1×', mini);
    check(!errors.length, 'automatique : aucune erreur JS', errors);
    await browser.close();
  }

  // ---------- 3. Sans la porte d'essai, un navigateur piloté ne passe jamais en mode allégé tout seul ----------
  {
    const { browser, page } = await open('#/diep', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    await W(500);
    await page.locator('.dp-menu-go').click();
    await W(2500);
    check(!(await page.evaluate(() => document.documentElement.classList.contains('lite'))), 'sans porte d\'essai : jamais de mode allégé tout seul dans les tests');
    const a = await lire(page.locator('.dp-cv').last());
    check(Math.abs(a.w / a.cw - 2) < 0.05, 'sans mode allégé : l\'arène reste à 2×', a);
    await browser.close();
  }
});
