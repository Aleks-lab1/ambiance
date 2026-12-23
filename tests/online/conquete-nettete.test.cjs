// La conquête (Paper.io) : la carte autour de son personnage reste nette sur grand écran, quel que soit le nombre de joueurs
// (avant : une image de toute la carte, de taille limitée, était agrandie : de plus en plus floue à plusieurs).
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('', { viewport: { width: 1600, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await page.waitForTimeout(500);
  const r = await page.evaluate(async () => {
    const K = await import('/js/conquete-core.js'), A = await import('/js/conquete-art.js');
    const boite = document.createElement('div');
    boite.style.cssText = 'position:fixed;inset:0;z-index:99'; document.body.append(boite);
    const res = {};
    const monter = (n) => {
      const w = K.creerMonde(Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, nom: 'J' + i, couleur: ['rouge', 'vert', 'ciel', 'jaune'][i % 4] })), 0, { hasard: () => 0.37 });
      const info = { persos: w.e.map((e) => ({ nom: e.nom, couleur: e.couleur, perso: { couleur: e.couleur } })), suivre: 0, vue: 16, lite: false };
      return { w, info, c: A.creerCarte(boite) };
    };
    const pixels = (c) => c.cv.getContext('2d').getImageData(0, 0, c.cv.width, c.cv.height).data;
    const pareil = (a, b) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 90) k++; return k / (a.length / 4); };
    for (const n of [2, 8, 16]) {
      const { w, info, c } = monter(n);
      for (let i = 0; i < 10; i++) c.draw(w, info, 0.016);
      const e = c.etat(), d = pixels(c), W = c.cv.width;
      // Netteté : au milieu de sa zone, en travers des bords de cases, plus grand saut de couleur entre deux pixels voisins.
      let saut = 0;
      const y = Math.round(c.cv.height / 2);
      for (let x = 1; x < W; x++) { const i = (y * W + x) * 4; saut = Math.max(saut, Math.abs(d[i] - d[i - 4]) + Math.abs(d[i + 1] - d[i - 3]) + Math.abs(d[i + 2] - d[i - 2])); }
      const p0 = c.etat().finesse.tuiles.peintes;
      for (let i = 0; i < 30; i++) c.draw(w, info, 0.016);
      res[n] = { ecart: Math.abs(e.finesse.carte / e.finesse.ecran - 1), saut, repeints: c.etat().finesse.tuiles.peintes - p0 };
      if (n === 8) {
        // Une case prise et une traînée, repeintes sur les carreaux gardés = même image qu'une carte neuve.
        const moi = w.e[0], pris = [];
        for (let i = 0; i < w.own.length; i++) { const l = (i / w.W) | 0; if (Math.hypot(K.centreX(i - l * w.W, l) - moi.x, K.centreY(l) - moi.y) < 14) pris.push(i); }
        pris.forEach((i, q) => { if (q % 3) return; if (q % 2) w.own[i] = 1 + (q % 5); else w.tr[i] = 2; w.jr.push(i, w.own[i], w.tr[i]); w.jv++; });
        const p1 = c.etat().finesse.tuiles.peintes;
        for (let i = 0; i < 60; i++) c.draw(w, info, 0.05);
        res.retouche = c.etat().finesse.tuiles.peintes - p1;
        const neuve = A.creerCarte(boite);
        for (let i = 0; i < 10; i++) neuve.draw(w, info, 0.05);
        res.diff = pareil(pixels(c), pixels(neuve)); neuve.destroy();
        // On se promène, le champ de vision change : jamais plus de 6 % d'écart, exact une fois stable, mémoire bornée.
        let pire = 0, max = 0;
        for (let i = 0; i < 240; i++) {
          moi.x = 10 + i * 0.6; info.vue = Math.min(34, 16 + i * 0.1); c.draw(w, info, 0.05);
          const f = c.etat().finesse; pire = Math.max(pire, Math.abs(f.carte / f.ecran - 1)); max = Math.max(max, f.tuiles.tuiles);
        }
        const f = c.etat().finesse;
        res.zoom = { pire, max, fin: Math.abs(f.carte / f.ecran - 1) };
        // Toute la carte (spectateur), puis de nouveau son personnage.
        info.suivre = -1; c.draw(w, info, 0.05); const s1 = c.etat().finesse;
        info.suivre = 0; for (let i = 0; i < 8; i++) c.draw(w, info, 0.05);
        const s2 = c.etat().finesse;
        res.bascule = [Math.abs(s1.carte / s1.ecran - 1), Math.abs(s2.carte / s2.ecran - 1)];
      }
      c.destroy();
    }
    return res;
  });
  for (const n of [2, 8, 16]) check(r[n].ecart < 1e-6 && r[n].saut > 60, `à ${n} : la carte est peinte à la finesse exacte de l'écran, bords nets`, r[n]);
  check([2, 8, 16].every((n) => r[n].repeints <= 12), 'immobile : rien n\'est repeint (à part quelques carreaux préparés à côté)', r);
  check(r.diff < 0.002 && r.retouche <= 12, 'cases prises et traînées : repeintes sur place, même image qu\'une carte neuve', [r.diff, r.retouche]);
  check(r.zoom.pire < 0.07 && r.zoom.fin < 1e-6 && r.zoom.max <= 24, 'champ de vision qui change : au plus 6 % d\'écart, puis exact ; mémoire bornée', r.zoom);
  check(r.bascule.every((x) => x < 1e-3), 'toute la carte puis son personnage : nette dans les deux cas', r.bascule);
  check(!errors.length, 'aucune erreur', errors);
  await browser.close();
});
