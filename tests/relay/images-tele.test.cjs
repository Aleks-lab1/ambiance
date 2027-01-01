// Télé qui ne lit pas la vidéo WebRTC : elle passe toute seule aux images JPEG envoyées une par une dans la liaison directe du salon
// (js/online/diffusion.js). Vraie liaison entre les onglets. Puis : sa mémoire, la perte du canal, et un salon relié par le relais.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');
const path = require('path');
const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const LG = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/68.0.3440.106 Safari/537.36 WebAppManager';
async function until(page, fn, ms = 30000) { for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 200)) if (await fn()) return true; return false; }
const ESSAI = { lente: 1, inutile: 1, morte: 0.5, telLent: 0, pause: 1500, essais: 9, attenteImages: 20000 };

run(async () => {
  const { browser, phone, errors } = await relayWorld({ peer: true });
  const alice = await phone();
  const ecran = { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: LG };
  const tv = await phone(ecran);
  for (const p of [alice, tv]) await p.addInitScript((e) => { window.__diffusionEssai = e; }, ESSAI);
  await tv.addInitScript(() => { // ce navigateur refuse toute description avec de la vidéo
    const d = RTCPeerConnection.prototype.setRemoteDescription;
    RTCPeerConnection.prototype.setRemoteDescription = function (x) { return /m=video/.test(x.sdp) ? Promise.reject(new Error('pas de vidéo ici')) : d.apply(this, arguments); };
  });
  await alice.goto(URL); await W(alice, 500);
  await alice.locator('.mode-card', { hasText: 'Online' }).click(); await W(alice, 400);
  await alice.getByPlaceholder('Ton prénom').fill('Alice');
  await alice.getByRole('button', { name: 'Créer le salon' }).click();
  await alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await alice.locator('.room-code').innerText()).trim();
  await tv.goto(URL + '#/tv/' + code);
  await tv.waitForSelector('.tv-bigcode', { timeout: 30000 });
  const etatDe = (p) => p.evaluate(() => { const t = document.querySelector('.tv'); return t && t.__video ? t.__video() : null; });
  const etat = () => etatDe(tv);

  await salon.lancer(alice, 'La course des radeaux'); await alice.getByRole('button', { name: "C'est parti !" }).click({ timeout: 15000 });
  await alice.setViewportSize({ width: 750, height: 342 });
  check(await until(tv, async () => { const e = await etat(); return e && e.video; }, 40000), 'vidéo refusée : la télé passe toute seule aux images', await etat());
  let e = await etat();
  check(e.mode === 'images' && e.notes.video === 'tele', 'elle sait pourquoi la vidéo n\'a pas marché', e);
  await tv.evaluate(() => { const c = document.querySelector('canvas.tv-video'); window.__cv = c; });
  const voir = () => tv.evaluate(async () => {
    const v = document.querySelector('canvas.tv-video'); if (!v) return null;
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5));
    const b = v.getBoundingClientRect(), p = v.parentNode.getBoundingClientRect();
    return { couleurs: s.size, plein: Math.abs(b.width - p.width) < 2 && Math.abs(b.height - p.height) < 2, vue: getComputedStyle(v).visibility, toile: getComputedStyle(document.querySelector('.rdx-cv')).visibility };
  });
  await W(tv, 5000);
  const im = await voir(); e = await etat();
  check(im && im.couleurs >= 5 && im.plein && im.vue === 'visible' && im.toile === 'hidden', 'une vraie image, sur toute la zone, et la télé ne dessine plus', im);
  check(e.ips >= 8 && e.hauteur >= 400 && e.hauteur <= 720, 'les images se suivent', e);
  console.log('    ', JSON.stringify(e));
  if (process.env.SHOTS) await tv.screenshot({ path: path.join(__dirname, '..', 'out', 'images-tele.png') });
  await tv.keyboard.press('KeyD'); await W(tv, 1500);
  const d = await tv.locator('.tv-diag').innerText();
  check(/l'envoie image par image/.test(d) && /Télé : Chrome 68, LG/.test(d) && /liaison : directe/.test(d), 'diagnostic : image par image, navigateur, chemin', d);
  if (process.env.SHOTS) await tv.screenshot({ path: path.join(__dirname, '..', 'out', 'images-diag.png') });
  check(await tv.evaluate(() => !!document.querySelector('video.veille')), 'l\'anti-veille garde le lecteur vidéo de la télé (les images n\'en ont pas besoin)');

  // Télé rechargée : elle redemande tout de suite ce qui a marché.
  await tv.reload(); await tv.waitForSelector('.tv', { timeout: 30000 });
  check(await until(tv, async () => { const x = await etat(); return x && x.video; }, 40000) && (await etat()).mode === 'images' && !(await etat()).notes.video, 'rechargée : les images tout de suite, sans réessayer la vidéo', await etat());

  // Une télé qui ne sait recevoir ni l'une ni l'autre, et qui rame : elle dessine elle-même et cherche ce qui la ralentit.
  await tv.goto('about:blank'); await W(alice, 1500);
  const tv2 = await phone(ecran);
  await tv2.addInitScript((x) => {
    window.__diffusionEssai = x; window.__teleEssai = {};
    delete window.createImageBitmap; RTCPeerConnection.prototype.setRemoteDescription = ((d) => function (y) { return /m=video/.test(y.sdp) ? Promise.reject(new Error('pas de vidéo ici')) : d.apply(this, arguments); })(RTCPeerConnection.prototype.setRemoteDescription);
    const raf = window.requestAnimationFrame.bind(window); // écran lent : 20 images/s, 60 quand l'anti-veille est coupée
    let t = 0;
    window.requestAnimationFrame = (f) => raf(function g(ts) { if (document.querySelector('video.veille') && ts - t < 45 && ts !== t) { raf(g); return; } t = ts; f(ts); });
  }, { ...ESSAI, pause: 20000 });
  await tv2.goto(URL + '#/tv/' + code);
  await tv2.waitForSelector('.rdx-cv', { state: 'attached', timeout: 30000 });
  await tv2.keyboard.press('KeyD');
  let txt = '';
  check(await until(tv2, async () => { txt = await tv2.evaluate(() => (document.querySelector('.tv-diag') || {}).innerText || ''); return /Essais : .*sans dessiner le jeu.*sans anti-veille.*autre dessin/.test(txt); }, 40000), 'télé lente : elle essaie sans le dessin, sans l\'anti-veille, avec l\'autre dessin', txt);
  check(/vidéo : cette télé ne sait pas la recevoir ; images : cette télé ne sait pas la recevoir/.test(txt), 'diagnostic : pourquoi chaque façon n\'a pas marché', txt);
  check(await tv2.evaluate(() => getComputedStyle(document.querySelector('.rdx-cv')).visibility === 'visible' && !document.querySelector('.en-video')), 'après les essais, le jeu est bien dessiné');
  console.log(txt);
  await tv2.close(); await tv.goto(URL + '#/tv/' + code); await tv.waitForSelector('.tv', { timeout: 30000 });

  // Fin de la partie : plus rien.
  await alice.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await alice.locator('button[aria-label^="Menu"]:visible').last().click();
  await alice.locator('.modal').getByRole('button', { name: /salon/i }).first().click();
  check(await until(alice, async () => await alice.locator('.toile-video').count() === 0 && await tv.locator('.tv-video').count() === 0, 10000), 'partie finie : plus d\'image ni de toile cachée');
  const real = errors.filter((x) => !/PeerJS|ERR_FAILED|peer|stun|turn|WebSocket|pas de vidéo ici/i.test(x));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
