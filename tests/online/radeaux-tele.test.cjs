// La course des radeaux à la télé : essai des deux façons de dessiner (traits / images gardées), même image à l'écran,
// mémoire bornée, et mouvement régulier quand l'écran ne va pas au rythme de la physique (télé à 50 images/s).
const { tvSim } = require('../lib/tv-sim.cjs');
const { check, run } = require('../lib/check.cjs');
const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  const t = await tvSim({ width: 960, height: 540, dpr: 2 });
  await t.get(() => document.documentElement.classList.add('lite'));
  await t.load('/js/online/radeaux.js', 'radeauxOnline', {}, 4);
  await W(300);
  await t.act('A', { type: 'go' });
  await W(2500);
  const e = await t.get(() => document.querySelector('.rdx-cv').__piste.etat());
  check(e.essai && e.essai.traits > 0 && e.essai.images > 0 && e.methode === (e.essai.images < e.essai.traits ? 'images' : 'traits'), 'La télé essaie les deux façons de dessiner et garde la plus rapide', e.essai);
  check(e.cols.length === 4 && e.lanes.every((l) => l.cam), 'Les 4 colonnes sont dessinées après l\'essai', e.cols);

  // Les deux façons donnent la même image, tout le long du parcours ; les carreaux gardés restent bornés.
  const r = await t.get(async () => {
    const C = await import('/js/radeaux-core.js'), A = await import('/js/radeaux-art.js'), c = C.course();
    const toile = () => { const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:270px;opacity:0'; document.body.append(cv); return cv; };
    const w = C.creerMonde([['a', 'b'], ['c', 'd']]); w.goAt = 0;
    const info = { lite: true, places: [0, 0], equipes: w.lanes.map((l, k) => ({ titre: 'E' + k, couleur: k, joueurs: [{ nom: 'Alice', hippo: 0 }, { nom: 'Bob', hippo: 1 }] })) };
    const vues = ['traits', 'images'].map((m) => { const cv = toile(), p = A.createPiste(cv, { opaque: true }); p.methode(m); return { cv, p }; });
    let pire = 0, ou = 0, tuiles = 0;
    for (let s = 6; s < c.arrivee + 5; s += 9) {
      w.t = s;
      w.lanes.forEach((l, k) => { const p = c.chemin.a(Math.min(c.longueur - 1, s + k * 20)); l.x = p.x; l.z = p.z; l.a = p.cap + 0.4; l.s = p.s; l.idx = p.i; l.cp = c.points.filter((q) => q < l.s).length; });
      const px = vues.map(({ cv, p }) => { for (let i = 0; i < 40; i++) p.draw(w, info, 0.05); return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; });
      let n = 0;
      for (let i = 0; i < px[0].length; i += 4) if (Math.abs(px[0][i] - px[1][i]) + Math.abs(px[0][i + 1] - px[1][i + 1]) + Math.abs(px[0][i + 2] - px[1][i + 2]) > 240) n++;
      const part = n / (px[0].length / 4);
      if (part > pire) { pire = part; ou = s; }
      tuiles = Math.max(tuiles, vues[1].p.etat().cache.tuiles);
    }
    // Les autres parcours, sur les mêmes toiles : elles changent de tracé et de décor, et les deux façons donnent encore la même image.
    const P = await import('/js/radeaux-parcours.js'), autres = {};
    for (const { id } of P.PARCOURS.filter((x) => x.id !== 'canyon')) {
      const c2 = C.course(id), w2 = C.creerMonde([['a', 'b'], ['c', 'd']], id); w2.goAt = 0;
      let p2 = 0;
      for (let s = 10; s < c2.arrivee + 5; s += 31) {
        w2.t = s;
        w2.lanes.forEach((l, k) => { const p = c2.chemin.a(Math.min(c2.longueur - 1, s + k * 16)); l.x = p.x; l.z = p.z; l.a = p.cap + 0.4; l.s = p.s; l.idx = p.i; });
        const px = vues.map(({ cv, p }) => { for (let i = 0; i < 40; i++) p.draw(w2, info, 0.05); return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; });
        let n = 0;
        for (let i = 0; i < px[0].length; i += 4) if (Math.abs(px[0][i] - px[1][i]) + Math.abs(px[0][i + 1] - px[1][i + 1]) + Math.abs(px[0][i + 2] - px[1][i + 2]) > 240) n++;
        p2 = Math.max(p2, n / (px[0].length / 4));
      }
      autres[id] = [p2, vues.every((v) => v.p.etat().parcours === id), vues[1].p.etat().cache.tuiles];
    }
    vues.forEach(({ p }) => p.draw(w, info, 0.05)); // et retour au canyon
    // Télé à 50 images/s : un radeau lancé à vitesse constante avance d'autant à chaque image.
    const l = w.lanes[0], p0 = c.chemin.a(20); l.x = p0.x; l.z = p0.z; l.s = 20; l.idx = p0.i; l.vx = 5; l.vz = 0; l.w = 1; w.acc = 0;
    const pas = [], brut = []; let av = null, avB = l.x;
    for (let i = 0; i < 60; i++) {
      w.acc += 0.02;
      while (w.acc >= 1 / 60) { w.acc -= 1 / 60; w.t += 1 / 60; l.x += l.vx / 60; l.a += l.w / 60; }
      vues[0].p.draw(w, info, 0.02);
      const v = vues[0].p.etat().lanes[0].vu;
      if (av) { pas.push(v.x - av.x); brut.push(l.x - avB); }
      av = v; avB = l.x;
    }
    vues.forEach(({ cv }) => cv.remove());
    const ecart = (a) => Math.max(...a) - Math.min(...a);
    return { autres, pire, ou, tuiles, pas: ecart(pas), brut: ecart(brut), moyen: pas.reduce((a, b) => a + b) / pas.length };
  });
  check(r.pire < 0.004, 'Traits ou images : la même course à l\'écran, du départ à l\'arrivée', r);
  check(Object.keys(r.autres).length === 15 && Object.values(r.autres).every(([p, bon, n]) => p < 0.006 && bon && n <= 40), 'Les 15 autres parcours : leur tracé et leur décor, la même image des deux façons', r.autres);
  check(r.tuiles > 4 && r.tuiles <= 40, 'Paysage gardé en mémoire : borné', r.tuiles);
  check(Math.abs(r.moyen - 0.1) < 1e-6 && r.pas < 1e-6 && r.brut > 0.05, 'À 50 images/s, le radeau avance d\'autant à chaque image (sans lissage : une image sur cinq double)', r);

  // Toute une course avec les images gardées : aucune erreur.
  await t.get(() => document.querySelector('.rdx-cv').__piste.methode('images'));
  await W(2500);
  const f = await t.get(() => { const p = document.querySelector('.rdx-cv').__piste.etat(); return { m: p.methode, c: p.cache }; });
  check(f.m === 'images' && f.c.tuiles > 0 && f.c.images > 3, 'La course tourne avec les images gardées', f);
  check(!t.errors.length && !(await t.state()).log.length, 'Aucune erreur', [t.errors, (await t.state()).log]);
  await t.browser.close();
});
