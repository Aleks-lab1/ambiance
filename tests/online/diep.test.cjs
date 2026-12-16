// Diep.io (TV Mode split-screen, Online sans télé + HUD stats auto-repliable/agrandissable, Local solo vrai menu Diep.io)
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  // ---------- 1. TV Mode (3 joueurs -> split-screen 2×2 avec 4e case vue globale) ----------
  const t = await tvSim();
  await t.load('/js/online/diep.js', 'diepOnline', { mode: 'ffa', bots: 6 }, 3);
  await W(500);
  const tvInfo = await t.get(() => ({
    tanks: window.__tv.s.world.tanks.length,
    W: window.__tv.s.world.W,
    ok: document.querySelector('.dp-tv-carte').__diep(),
  }));
  check(tvInfo.tanks === 9 && tvInfo.W >= 10000 && tvInfo.ok.tv && tvInfo.ok.hasWorld, 'TV Mode : grande arène + 3 joueurs + 6 bots en split-screen', tvInfo);
  check(await t.fits(), 'TV Mode : tout tient dans l\'écran télé');
  await t.act('B', { type: 'c', x: 1, y: 0, a: 0.4, f: 1 });
  await W(250);
  await t.shot('diep-tv-jeu');

  await t.act('A', { type: 'stop' });
  await W(350);
  check((await t.get(() => window.__tv.s.phase)) === 'end' && /Fin de FFA/.test(await t.txt()), 'TV Mode : fin de partie -> podium affiché');
  check(!(await t.state()).log.length && !t.errors.length, 'TV Mode : aucune erreur JS', [(await t.state()).log, t.errors]);
  await t.browser.close();

  // ---------- 2. Online sans télé : HUD Stats replié en "STATS" à 0 pt, agrandi + "+" quand pts > 0 ----------
  const m = await mp('/js/online/diep.js', 'diepOnline', { mode: 'domination', bots: 4, xp: 2 }, 2);
  const M = (fn, arg) => m.page.evaluate(fn, arg);
  await m.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await m.page.setViewportSize({ width: 1400, height: 700 });
  await W(600);
  const vA = await M(() => document.querySelector('#v-A .dp-arene').__diep());
  const vB = await M(() => document.querySelector('#v-B .dp-arene').__diep());
  check(vA.local && !vB.local && vB.dist, 'Online : Alice tourne en local, Bob reçoit la carte et le flux');
  check(await m.at('A').locator('.dp-stats-collapsed').isVisible() && !(await m.at('A').locator('.dp-stats').isVisible()),
    'HUD Stats : replié en petit bouton « STATS » quand 0 point disponible');

  // Donner des niveaux à Alice -> le panneau stats s'agrandit, fonce, affiche x17 et les boutons "+" + cartes d'évolution !
  await M(() => {
    const a = window.__h.s.world.tanks.find((x) => x.pid === 'A');
    a.xp = 4000; a.niv = 18;
  });
  await W(500);
  check(await m.at('A').locator('.dp-stats.has-pts').isVisible()
    && await m.at('A').locator('.dp-stat-plus').first().isVisible()
    && !(await m.at('A').locator('.dp-stats-collapsed').isVisible()),
    'HUD Stats : agrandi + plus foncé + boutons "+" visibles quand des points sont disponibles');
  check(await m.at('A').locator('.dp-evo-card').count() >= 4, 'cartes d\'évolution affichées au niveau 18');
  await m.at('A').locator('.dp-evo-card', { hasText: 'Twin' }).click();
  await W(450);
  check((await M(() => window.__h.s.world.tanks.find((x) => x.pid === 'A').tank)) === 'twin', 'clic sur la carte d\'évolution fait passer en Twin');

  await m.at('A').locator('.dp-fin').click();
  await W(400);
  check((await m.state()).phase === 'end' && /Fin de Domination/.test(await m.txt('A')), 'Online : fin de partie et podium');
  await m.browser.close();

  // ---------- 3. Local solo : vrai menu Diep.io + partie mobile paysage ----------
  const { browser, page, errors } = await open('#/diep', { viewport: { width: 844, height: 390 } });
  await W(550);
  check(await page.locator('.dp-menu-logo').isVisible()
    && await page.locator('.dp-mode-btn').count() === 10
    && await page.getByRole('button', { name: /Jouer en ligne/ }).isVisible(),
    'Local solo : vrai menu diep.io avec les 10 boutons de modes et bouton Jouer en ligne');
  await shot(page, 'diep-menu');
  await page.locator('.dp-menu-go').click();
  await W(500);
  check(await page.locator('.dp-fin').isVisible()
    && await page.locator('.dp-stats-collapsed').isVisible()
    && await page.locator('.dp-zone-l').isVisible()
    && await page.locator('.dp-zone-r').isVisible(),
    'Local solo mobile : arène lancée avec double-stick et bouton STATS replié');
  await shot(page, 'diep-local');
  await page.locator('.dp-fin').click();
  await W(450);
  check(/Fin de/.test(await page.locator('.screen').innerText()), 'Local solo : fin de partie et podium');
  check(!errors.length, 'Local solo : aucune erreur JS', errors);
  await browser.close();
});
