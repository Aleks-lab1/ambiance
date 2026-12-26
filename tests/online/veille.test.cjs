// La télé ne se met pas en veille pendant une partie (js/veille.js) : une vidéo muette aussi grande que l'écran tourne sous la
// page de l'écran télé, même sans verrou d'écran (LG webOS 5 = Chrome 68) ; elle ne se voit pas et s'en va avec l'écran.
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
const lire = (p) => p.evaluate(async () => {
  const l = [...document.querySelectorAll('video.veille')], v = l[0], b = v && v.getBoundingClientRect();
  return { n: l.length, joue: !!v && !v.paused, t: v ? v.currentTime : 0, muet: !!v && v.muted, large: b ? b.width / innerWidth : 0, haut: b ? b.height / innerHeight : 0, ...(await import('/js/veille.js')).etatVeille() };
});
const attendre = async (p, fn, ms = 8000) => { let e; for (const t0 = Date.now(); Date.now() - t0 < ms; await W(150)) if (fn(e = await lire(p))) return e; return e; };
const LG = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/68.0.3440.106 Safari/537.36 WebAppManager';

run(async () => {
  {
    const t = await tvSim();
    const p = t.page;
    check((await lire(p)).n === 0, 'accueil : pas de vidéo');
    await t.get(() => { Object.defineProperty(navigator, 'wakeLock', { value: undefined, configurable: true }); delete Navigator.prototype.wakeLock; delete navigator.wakeLock; });
    await t.load('/js/online/vote.js', 'voteTP', {}, 4);
    const a = await attendre(p, (e) => e.video && e.t > 0.3);
    check(a.n === 1 && a.joue && a.muet && a.large >= 1 && a.haut >= 1, 'écran télé sans verrou d\'écran : la vidéo muette tourne, aussi grande que l\'écran', a);
    await W(700);
    check((await lire(p)).t > a.t, 'elle avance');
    // Invisible : même image avec et sans elle (animations figées, thème du fond visible).
    await p.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; } #app { visibility: hidden !important; } #app * { visibility: hidden !important; } #theme-fx { display: none !important; }' });
    await W(300);
    const avec = await p.screenshot();
    await t.get(() => { document.querySelector('video.veille').style.visibility = 'hidden'; }); await W(200);
    const sans = await p.screenshot();
    check(avec.equals(sans), 'elle ne se voit pas : le fond de la page la cache');
    await t.get(() => { const v = document.querySelector('video.veille'); v.style.visibility = ''; v.currentTime = v.duration - 0.5; });
    const b = await attendre(p, (e) => e.joue && e.t > 0.2 && e.t < 20);
    check(b.joue && b.t < 20, 'arrivée au bout, elle recommence', b);
    await t.get(() => document.querySelector('video.veille').pause());
    const c = await attendre(p, (e) => e.joue, 34000);
    check(c.joue, 'arrêtée par la télé : relancée toute seule', c);
    await t.load('/js/online/vote.js', 'voteTP', {}, 3);
    check((await attendre(p, (e) => e.video)).n === 1, 'autre partie : une seule vidéo');
    await t.get(() => window.__tv.ui.destroy());
    check((await lire(p)).n === 0, 'écran télé fermé : plus de vidéo');
    check(!t.errors.length, 'aucune erreur', t.errors);
    await t.browser.close();
  }
  // Un jeu « Local » ouvert dans le navigateur d'une télé, puis sur un téléphone (faux verrou d'écran, compté).
  for (const [nom, ua] of [['télé LG', LG], ['téléphone', null]]) {
    const { browser, page, errors } = await open('', ua ? { userAgent: ua, viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false } : {});
    await page.evaluate(() => {
      const w = window.__w = { pris: 0, rendus: 0 };
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
        w.pris++;
        const f = [], v = { released: false, addEventListener: (_, g) => f.push(g), release: async () => { if (v.released) return; v.released = true; w.rendus++; await 0; f.forEach((g) => g()); } };
        w.dernier = v; return v;
      } } });
      location.hash = '#/pendu';
    });
    await page.waitForSelector('.ap'); await W(800);
    const a = await lire(page);
    check(ua ? a.video : a.n === 0, `${nom}, jeu en Local : ${ua ? 'la vidéo tourne' : 'pas de vidéo'}`, a);
    check(a.verrou, `${nom} : verrou d'écran pris`);
    await page.evaluate(() => { location.hash = '#/quiz'; }); await W(1200);
    check((await lire(page)).verrou, `${nom} : verrou gardé en passant d'un jeu à l'autre`, await page.evaluate(() => window.__w));
    await page.evaluate(() => { location.hash = '#/'; }); await W(1200);
    const z = await lire(page);
    check(!z.verrou && z.n === 0 && await page.evaluate(() => window.__w.pris === window.__w.rendus), `${nom} : retour à l'accueil, tout est rendu`, z);
    check(!errors.length, `${nom} : aucune erreur`, errors);
    await browser.close();
  }
});
