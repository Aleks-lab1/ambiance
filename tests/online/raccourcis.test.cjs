// Commandes PC des jeux .io (lot 2.8) : raccourcis communs (Échap = menu de la partie, F = plein écran, M = sons) dans
// Slither.io, La conquête et Diep.io, et sensibilité de la souris de Slither.io (réglage « douce / normale / vive »).
// 1. Slither.io (simulateur mp.cjs, un seul joueur : les raccourcis agissent sur la page, pas sur chaque vue) : Échap, F, M,
//    touche qui se répète, fenêtre ouverte, sensibilité de la souris ;
// 2. La conquête ; 3. Diep.io (M tenue + chiffre = mettre en file, le son ne bouge pas) ;
// 4. Slither.io en Local sur ordinateur : vraie fenêtre « Quitter la partie en cours ? » (un 2e Échap la ferme sans la rouvrir) ;
// 5. téléphone (sans souris) : aucun raccourci ; 6. réglage dans Réglages de l'appli et dans les Options de Slither.io.
const { mp } = require('../lib/mp.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
const BUREAU = { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };

/** Remplace le plein écran du navigateur par un compteur ; `dedans(oui)` fait croire qu'on est (ou pas) en plein écran. */
const espionPlein = (page) => page.evaluate(() => {
  window.__pe = 0; window.__px = 0;
  document.documentElement.requestFullscreen = () => { window.__pe++; return Promise.resolve(); };
  document.exitFullscreen = () => { window.__px++; return Promise.resolve(); };
});
const dedans = (page, oui) => page.evaluate((oui) => {
  if (oui) Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.documentElement });
  else delete document.fullscreenElement;
}, oui);
const son = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:settings')).sound);
const pleins = (page) => page.evaluate(() => [window.__pe, window.__px]);
const toast = (page) => page.evaluate(() => { const t = document.querySelectorAll('#toasts .toast'); return t.length ? t[t.length - 1].textContent : ''; });

/** Les trois raccourcis sur la page `page` (une seule manette) ; `menus()` donne le nombre de menus ouverts. */
async function raccourcis(page, nom, menus) {
  await espionPlein(page);
  const m0 = await menus();
  await page.keyboard.press('Escape'); await W(120);
  check(await menus() === m0 + 1, `${nom} : Échap ouvre le menu de la partie`, [m0, await menus()]);
  await page.keyboard.down('Escape'); await page.keyboard.down('Escape'); await page.keyboard.down('Escape'); await page.keyboard.up('Escape'); await W(120);
  check(await menus() === m0 + 2, `${nom} : Échap maintenue = un seul menu`, await menus());

  await page.keyboard.press('f'); await W(100);
  check((await pleins(page)).join() === '1,0', `${nom} : F demande le plein écran`, await pleins(page));
  await dedans(page, true);
  await page.keyboard.press('f'); await W(100);
  check((await pleins(page)).join() === '1,1', `${nom} : F ressort du plein écran`, await pleins(page));
  await dedans(page, false);
  await page.keyboard.press('Control+f'); await page.keyboard.press('Alt+f'); await W(100);
  check((await pleins(page)).join() === '1,1', `${nom} : Ctrl+F et Alt+F ne sont pas pris`);

  const s0 = await son(page);
  await page.keyboard.press('m'); await W(150);
  check(await son(page) === !s0 && await toast(page) === (s0 ? 'Sons coupés' : 'Sons remis'), `${nom} : M ${s0 ? 'coupe' : 'remet'} les sons et le dit`, [await son(page), await toast(page)]);
  await page.keyboard.press('m'); await W(150);
  check(await son(page) === s0 && await toast(page) === (s0 ? 'Sons remis' : 'Sons coupés'), `${nom} : M rebascule les sons`, [await son(page), await toast(page)]);

  // Une fenêtre ouverte : Échap la ferme, sans rouvrir le menu ; F et M ne font rien derrière elle.
  await page.evaluate(async () => { const u = await import('/js/ui.js'); u.modal({ title: 'Essai', content: 'Une fenêtre' }); });
  const m1 = await menus();
  await page.keyboard.press('f'); await page.keyboard.press('m'); await W(150);
  check((await pleins(page)).join() === '1,1' && await son(page) === s0 && await menus() === m1, `${nom} : F et M ne font rien quand une fenêtre est ouverte`);
  await page.keyboard.press('Escape'); await W(250);
  check(await page.locator('.modal-overlay').count() === 0 && await menus() === m1, `${nom} : Échap ferme la fenêtre sans ouvrir le menu`, [await page.locator('.modal-overlay').count(), await menus()]);
  await page.keyboard.press('Escape'); await W(120);
  check(await menus() === m1 + 1, `${nom} : un Échap de plus rouvre le menu`);
}

run(async () => {
  // ---------- 1. Slither.io (Online sans télé, un joueur) ----------
  const s = await mp('/js/online/slither.js', 'slitherOnline', { bots: 3 }, 1);
  const S = (fn, arg) => s.page.evaluate(fn, arg);
  await s.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await s.page.setViewportSize({ width: 1500, height: 700 });
  for (let k = 0; k < 40 && (await s.state()).phase !== 'jeu'; k++) await W(200);
  check((await s.state()).phase === 'jeu', 'Slither.io : la partie est lancée');
  check(await s.at('A').locator('.mt-menu').getAttribute('aria-label') === 'Menu de la partie (Échap)' && await s.at('A').locator('.mt-menu').getAttribute('title') === 'Menu de la partie (Échap)',
    'Slither.io : le bouton « ⋯ » dit « Échap »');
  await raccourcis(s.page, 'Slither.io', () => S(() => window.__h.menus.A || 0));

  // Sensibilité de la souris : « normale » = comme avant, « vive » réagit près du centre, « douce » tourne progressivement.
  const reglage = (v) => S(async (v) => { const { settings } = await import('/js/store.js'); settings.souris = v; }, v);
  const dir = () => S(() => { const i = window.__h.s.input.A || {}; return { x: i.x, y: i.y }; });
  const boite = await s.at('A').locator('.mt').boundingBox();
  const cx = boite.x + boite.width / 2, cy = boite.y + boite.height / 2 + 1;
  await reglage('normale');
  await s.page.mouse.move(cx - 80, cy); await W(150);
  let d = await dir();
  check(d.x < -0.99, 'souris normale : curseur à gauche = direction à gauche', d);
  await s.page.mouse.move(cx + 6, cy); await W(150);
  d = await dir();
  check(d.x < -0.99, 'souris normale : à 6 px du centre (zone morte de 10 px) la direction ne change pas', d);
  await s.page.mouse.move(cx + 40, cy); await W(150);
  d = await dir();
  check(d.x > 0.99, 'souris normale : à 40 px, direction tout de suite', d);

  await reglage('vive');
  await s.page.mouse.move(cx - 6, cy); await W(150);
  d = await dir();
  check(d.x < -0.95 && d.y > 0, 'souris vive : à 6 px du centre la direction suit déjà', d);
  const dv = d;
  await s.page.mouse.move(cx + 3, cy); await W(150);
  d = await dir();
  check(d.x === dv.x && d.y === dv.y, 'souris vive : à 3 px (zone morte de 4 px) rien ne change', d);

  await reglage('douce');
  await s.page.mouse.move(cx + 80, cy); await W(1200);   // la direction a rejoint la droite
  d = await dir();
  check(d.x > 0.99, 'souris douce : la direction rejoint le curseur', d);
  await s.page.mouse.move(cx + 20, cy + 1); await W(150);
  d = await dir();
  check(d.x > 0.99, 'souris douce : à 20 px (zone morte de 36 px) rien ne change', d);
  await s.page.mouse.move(cx - 100, cy);    // demi-tour d'un coup : la direction tourne image par image
  const xs = [];
  for (let k = 0; k < 40; k++) { xs.push((await dir()).x); await W(35); }
  const milieu = xs.filter((x) => x < 0.95 && x > -0.95).length;
  const monte = xs.every((x, i) => i === 0 || x <= xs[i - 1] + 1e-9);
  check(milieu >= 4 && monte && xs[xs.length - 1] < -0.95, 'souris douce : demi-tour progressif (plusieurs directions intermédiaires, sans à-coup, arrivée à gauche)', xs.map((x) => Math.round(x * 100) / 100));
  // Les touches reprennent la main sur la souris douce (la direction ne repart pas toute seule).
  await s.page.keyboard.down('ArrowUp'); await W(250);
  d = await dir();
  await s.page.keyboard.up('ArrowUp'); await W(300);
  const d2 = await dir();
  check(d.y < -0.99 && Math.abs(d2.y - d.y) < 1e-9 && Math.abs(d2.x - d.x) < 1e-9, 'souris douce : une flèche reprend la main, la direction ne bouge plus ensuite', [d, d2]);
  await reglage('normale');
  check(!(await S(() => window.__h.log)).length && !s.errors.length, 'Slither.io : aucune erreur JS', [await S(() => window.__h.log), s.errors]);
  await s.browser.close();

  // ---------- 2. La conquête ----------
  const c = await mp('/js/online/conquete.js', 'conqueteOnline', {}, 1);
  await c.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await c.page.setViewportSize({ width: 1500, height: 700 });
  for (let k = 0; k < 40 && (await c.state()).phase !== 'jeu'; k++) await W(200);
  check((await c.state()).phase === 'jeu', 'La conquête : la partie est lancée');
  check(await c.at('A').locator('.mt-menu').getAttribute('title') === 'Menu de la partie (Échap)', 'La conquête : le bouton « ⋯ » dit « Échap »');
  await raccourcis(c.page, 'La conquête', () => c.page.evaluate(() => window.__h.menus.A || 0));
  check(!(await c.state()).log.length && !c.errors.length, 'La conquête : aucune erreur JS', [(await c.state()).log, c.errors]);
  await c.browser.close();

  // ---------- 3. Diep.io ----------
  const p = await mp('/js/online/diep.js', 'diepOnline', { mode: 'ffa', bots: 2 }, 1);
  await p.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await p.page.setViewportSize({ width: 1400, height: 700 });
  for (let k = 0; k < 40 && (await p.state()).phase !== 'jeu'; k++) await W(200);
  await W(400);
  check((await p.state()).phase === 'jeu', 'Diep.io : la partie est lancée');
  check(await p.at('A').locator('button.mt-rond').first().getAttribute('title') === 'Menu de la partie (Échap)', 'Diep.io : le bouton « ⋯ » dit « Échap »');
  await raccourcis(p.page, 'Diep.io', () => p.page.evaluate(() => window.__h.menus.A || 0));
  // M tenue + chiffre : mettre en file d'attente (comme avant), sans toucher au son ; M seule : le son.
  await p.page.evaluate(() => {
    window.__stats = [];
    const G = window.__h.G, orig = G.action;
    G.action = function (room, s, pid, a, api) { if (a && a.type === 'stat') window.__stats.push(!!a.queue); return orig.call(this, room, s, pid, a, api); };
  });
  const s0 = await son(p.page);
  await p.page.keyboard.down('m'); await p.page.keyboard.press('Digit2'); await p.page.keyboard.up('m'); await W(150);
  await p.page.keyboard.press('Digit3'); await W(150);
  check((await p.page.evaluate(() => window.__stats)).join() === 'true,false' && await son(p.page) === s0, 'Diep.io : M tenue + chiffre met en file (comme avant) sans toucher au son ; le chiffre seul n\'est plus en file',
    [await p.page.evaluate(() => window.__stats), await son(p.page)]);
  await p.page.keyboard.press('m'); await W(150);
  check(await son(p.page) === !s0, 'Diep.io : M seule bascule les sons', await son(p.page));
  await p.page.keyboard.press('m'); await W(100);
  check(!(await p.state()).log.length && !p.errors.length, 'Diep.io : aucune erreur JS', [(await p.state()).log, p.errors]);
  await p.browser.close();

  // ---------- 4. Slither.io en Local sur ordinateur : la vraie fenêtre de confirmation ----------
  {
    const { browser, page, errors } = await open('#/slither', BUREAU);
    await page.waitForSelector('.sl-menu'); await W(500);
    await page.locator('.sl-menu-nom').fill('Léa');
    await page.locator('.sl-menu-go').click();
    for (let k = 0; k < 30 && !(await page.locator('.sl-fin').isVisible().catch(() => false)); k++) await W(200);
    await W(300);
    await espionPlein(page);
    await page.keyboard.press('Escape'); await W(250);
    check(await page.locator('.modal-overlay').count() === 1 && /Quitter la partie en cours/.test(await page.locator('.modal').innerText()), 'Local sur ordinateur : Échap ouvre « Quitter la partie en cours ? »');
    await page.keyboard.press('Escape'); await W(450);
    check(await page.locator('.modal-overlay').count() === 0, 'Local sur ordinateur : un 2e Échap ferme la fenêtre, sans la rouvrir');
    await page.keyboard.press('Escape'); await W(250);
    check(await page.locator('.modal-overlay').count() === 1, 'Local sur ordinateur : un 3e Échap la rouvre');
    await page.locator('.modal').getByRole('button', { name: 'Annuler' }).click(); await W(250);
    check(await page.locator('.sl-fin').isVisible() && !(await page.locator('.sl-menu').count()), 'Local sur ordinateur : « Annuler » : la partie continue');
    await page.keyboard.press('f'); await W(100);
    check((await pleins(page))[0] === 1, 'Local sur ordinateur : F demande le plein écran', await pleins(page));
    check(!errors.length, 'Local sur ordinateur : aucune erreur JS', errors);
    await browser.close();
  }

  // ---------- 5. Téléphone (sans souris) : aucun raccourci ----------
  {
    const { browser, page, errors } = await open('#/slither', { viewport: { width: 844, height: 390 } });
    await page.waitForSelector('.sl-menu'); await W(500);
    await page.locator('.sl-menu-nom').fill('Léa');
    await page.locator('.sl-menu-go').click();
    for (let k = 0; k < 30 && !(await page.locator('.sl-fin').isVisible().catch(() => false)); k++) await W(200);
    await espionPlein(page);
    const s0 = await son(page);
    await page.keyboard.press('Escape'); await page.keyboard.press('f'); await page.keyboard.press('m'); await W(300);
    check(await page.locator('.modal-overlay').count() === 0 && (await pleins(page)).join() === '0,0' && await son(page) === s0, 'téléphone : Échap, F et M ne font rien (pas de souris)',
      [await page.locator('.modal-overlay').count(), await pleins(page), await son(page)]);
    check(await page.locator('.mt-menu').getAttribute('aria-label') === 'Menu de la partie (Échap)', 'téléphone : le bouton « ⋯ » reste là');
    check(!errors.length, 'téléphone : aucune erreur JS', errors);
    await browser.close();
  }

  // ---------- 6. Le réglage : Réglages de l'appli et Options de Slither.io ----------
  {
    const { browser, page, errors } = await open('', BUREAU);
    await page.waitForSelector('.gear-btn'); await W(400);
    await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
    const ligne = page.locator('.modal .field', { hasText: 'Sensibilité de la souris' });
    check(await ligne.count() === 1 && await ligne.locator('button').count() === 3
      && await ligne.locator('button.on').innerText() === 'Normale', 'Réglages : « Sensibilité de la souris » (Douce / Normale / Vive), « Normale » au départ', await ligne.innerText().catch(() => 'absente'));
    await ligne.locator('button', { hasText: 'Douce' }).click(); await W(150);
    const ls = () => page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:settings')).souris);
    check(await ls() === 'douce' && await ligne.locator('button.on').innerText() === 'Douce', 'Réglages : « Douce » choisie et gardée', await ls());
    await page.keyboard.press('Escape'); await W(250);
    await page.evaluate(() => { location.hash = '#/local'; }); await W(500);
    await page.evaluate(() => { location.hash = ''; }); await W(500);
    await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
    check(await page.locator('.modal .field', { hasText: 'Sensibilité de la souris' }).locator('button.on').innerText() === 'Douce', 'Réglages : le choix est toujours là en rouvrant');
    await page.keyboard.press('Escape'); await W(250);

    await page.evaluate(() => { location.hash = '#/slither'; });
    await page.waitForSelector('.sl-menu'); await W(500);
    await page.getByRole('button', { name: 'Options' }).click(); await W(300);
    const opt = page.locator('.modal .field', { hasText: 'Sensibilité de la souris' });
    check(await opt.count() === 1 && await opt.locator('button.on').innerText() === 'Douce' && /Niveau des bots/.test(await page.locator('.modal').innerText()),
      'Options de Slither.io (Local) : la même ligne, avec le réglage de l\'appareil, au-dessus des réglages du jeu');
    await opt.locator('button', { hasText: 'Vive' }).click(); await W(150);
    check(await ls() === 'vive', 'Options de Slither.io : « Vive » choisie, gardée pour toute l\'appli', await ls());
    check(!errors.length, 'Réglages : aucune erreur JS', errors);
    await browser.close();
  }
});
