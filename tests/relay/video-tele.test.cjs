// Télé branchée sur le salon d'un téléphone : le téléphone de l'hôte dessine le jeu et l'envoie en vidéo (js/online/diffusion.js).
// Vraie liaison WebRTC entre les onglets, demandes par le faux relais. Pour chacun des 4 jeux en temps réel : la télé montre la
// vidéo, cesse de dessiner, garde ses textes ; puis la vidéo s'arrête → elle dessine de nouveau elle-même.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');
const path = require('path');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const LG = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/68.0.3440.106 Safari/537.36 WebAppManager';
async function until(page, fn, ms = 30000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 200)) if (await fn()) return true;
  return false;
}
// Seuils : ce navigateur dessine et compresse avec le processeur seul, il est loin des 30 images par seconde.
const ESSAI = { lente: 1, inutile: 1, morte: 0.5, telLent: 0, pause: 1500, essais: 9, attente: 25000 };

run(async () => {
  const { browser, phone, errors, broker } = await relayWorld({ peer: true });
  const alice = await phone();
  const tv = await phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: LG });
  for (const p of [alice, tv]) await p.addInitScript((e) => { window.__diffusionEssai = e; }, ESSAI);
  await alice.goto(URL); await W(alice, 500);
  await alice.locator('.mode-card', { hasText: 'Online' }).click(); await W(alice, 400);
  await alice.getByPlaceholder('Ton prénom').fill('Alice');
  await alice.getByRole('button', { name: 'Créer le salon' }).click();
  await alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await alice.locator('.room-code').innerText()).trim();
  await tv.goto(URL + '#/tv/' + code);
  await tv.waitForSelector('.tv-bigcode', { timeout: 30000 });

  const etat = () => tv.evaluate(() => { const t = document.querySelector('.tv'); return t && t.__video ? t.__video() : null; });
  // Couleurs de la vidéo : assez variées = une vraie image (pas du noir ni une seule couleur).
  const image = () => tv.evaluate(() => {
    const v = document.querySelector('.tv-video'); if (!v || !v.videoWidth) return null;
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data, s = new Set();
    for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5));
    const z = v.parentNode, b = v.getBoundingClientRect(), p = z.getBoundingClientRect(), cv = z.querySelector('canvas');
    return { couleurs: s.size, plein: Math.abs(b.width - p.width) < 2 && Math.abs(b.height - p.height) < 2, toile: getComputedStyle(cv).visibility };
  });
  const jeux = [
    ['La course des radeaux', async () => { await salon.lancer(alice, 'La course des radeaux'); await alice.getByRole('button', { name: "C'est parti !" }).click({ timeout: 15000 }); }],
    ['Diep.io', async () => { await alice.locator('.sal-jeux .sal-carte', { hasText: 'Diep.io' }).first().click(); await alice.locator('.dp-menu').getByRole('button', { name: /^Lancer/ }).click({ timeout: 15000 }); }],
    ['Slither.io', async () => { await alice.locator('.sal-jeux .sal-carte', { hasText: 'Slither.io' }).first().click(); await alice.locator('.sl-menu').getByRole('button', { name: /^Lancer/ }).click({ timeout: 15000 }); }],
    ['Paper.io', async () => { await salon.lancer(alice, 'Paper.io'); }],
  ];
  for (const [nom, lancer] of jeux) {
    await alice.setViewportSize({ width: 390, height: 664 }); await W(alice, 300);
    await lancer(); await W(alice, 500);
    await alice.setViewportSize({ width: 750, height: 342 });
    let e = null;
    check(await until(tv, async () => { e = await etat(); return e && e.video; }, 45000), `${nom} : la télé reçoit la vidéo du téléphone`, e);
    let im = null;
    check(await until(tv, async () => { im = await image(); return im && im.couleurs >= 5; }, 15000) && im.plein && im.toile === 'hidden', `${nom} : une vraie image, sur toute la zone de jeu, et la télé ne dessine plus`, im);
    check(e && e.largeur <= 1280 && e.hauteur <= 720 && await alice.locator('.toile-video').count() === 1, `${nom} : 1280 × 720 au plus, une seule toile filmée sur le téléphone`, e);
    await W(tv, 4500);
    if (process.env.SHOTS) await tv.screenshot({ path: path.join(__dirname, '..', 'out', `video-${nom.replace(/\W+/g, '-')}.png`) });
    console.log('    ', JSON.stringify(await etat()));
    if (nom === 'La course des radeaux') {
      await tv.keyboard.press('KeyD'); await W(tv, 1300);
      const d = await tv.locator('.tv-diag').innerText();
      check(/Le téléphone dessine le jeu et l'envoie en vidéo/.test(d) && /Image \d+ × \d+/.test(d), 'diagnostic : dit que l\'image vient du téléphone', d);
      await tv.keyboard.press('KeyD');
      // La vidéo se coupe : la télé dessine elle-même, puis redemande la vidéo.
      await tv.evaluate(() => { document.querySelector('.tv-video').srcObject.getTracks().forEach((t) => t.stop()); document.querySelector('.tv-video').srcObject = null; });
      check(await until(tv, async () => { const x = await etat(); return x && !x.video && await tv.evaluate(() => getComputedStyle(document.querySelector('.rdx-cv')).visibility === 'visible'); }, 20000), 'vidéo coupée : la télé dessine de nouveau elle-même', await etat());
      check(await until(tv, async () => { const x = await etat(); return x && x.video; }, 45000), 'puis elle redemande la vidéo et la montre', await etat());
    }
    // Retour au salon : plus rien n'est filmé.
    await alice.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    await alice.locator('button[aria-label^="Menu"]:visible').last().click();
    await alice.locator('.modal').getByRole('button', { name: /salon/i }).first().click(); await W(alice, 400);
    await alice.waitForSelector('.sal-jeux', { timeout: 20000 });
    check(await until(alice, async () => await alice.locator('.toile-video').count() === 0 && await tv.locator('.tv-video').count() === 0, 8000), `${nom} fini : plus de vidéo ni de toile cachée`);
  }
  check(!broker.stats.payloads.some((x) => /"ecran"|a=candidate/.test(x)), 'relais : rien de lisible sur la vidéo');
  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn|WebSocket/i.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
