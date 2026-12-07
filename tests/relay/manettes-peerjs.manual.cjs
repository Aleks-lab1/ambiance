// Test MANUEL (Internet) des manettes-téléphones du radeau avec le VRAI PeerJS (serveur public 0.peerjs.com), SPEC.md §46.
// DEUX navigateurs séparés (deux Chromium, pas deux onglets) : une télé (?tv=1) et un téléphone (#/manette), comme en vrai.
// Non lancé par run-all. Derrière un proxy (environnement cloud), HTTPS_PROXY est utilisé pour le serveur PeerJS.
//   node relay/manettes-peerjs.manual.cjs
// Cas : 1) lien du QR code (?salle= dans le # de l'adresse) → choix de l'hippo, diagnostic des deux côtés (chemin) ;
//       2) ?salle= AVANT le # ; 3) code inconnu → « Code introuvable » (réponse « peer-unavailable » du serveur) ;
//       4) relais TURN imposé des deux côtés (window.__radeauIce = 'relais' : comme un réseau où aucun chemin direct ne
//          passe, 4G ou Wi-Fi invité) → si aucun serveur TURN n'est joignable : « Réseau trop restrictif » en 15 s au
//          plus, JAMAIS « Liaison perdue », et la télé le dit aussi ; si un TURN répond : connecté par « relais TURN ».
const { chromium } = require('playwright');
const { serveRepo, collectErrors } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
async function attendre(f, ms = 5000, pas = 100) { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await W(pas); } return v; }

run(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const lancer = () => chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const navTele = await lancer(), navTel = await lancer();
  const erreurs = [];
  async function ouvrir(nav, opts, relais) {
    const ctx = await nav.newContext({ serviceWorkers: 'block', ignoreHTTPSErrors: true, ...opts });
    await serveRepo(ctx);
    await ctx.addInitScript((r) => {
      if (r) window.__radeauIce = 'relais';
      try { localStorage.setItem('ambiance:settings', JSON.stringify({ drink: true, sound: false, vibrate: false, adult: false })); } catch { /* */ }
      // Tous les écrans de la page manette, dans l'ordre.
      window.__ecrans = [];
      new MutationObserver(() => { const m = document.querySelector('.mnt'); if (m && window.__ecrans[window.__ecrans.length - 1] !== m.dataset.ecran) window.__ecrans.push(m.dataset.ecran); })
        .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-ecran'], childList: true });
    }, relais);
    const page = await ctx.newPage();
    collectErrors(page, erreurs);
    return page;
  }
  async function salle(relais) {
    const tele = await ouvrir(navTele, { viewport: { width: 1280, height: 720 } }, relais);
    await tele.goto('http://app.test/?tv=1#/radeau');
    await tele.locator('.r3d-ecran-titre').waitFor();
    await attendre(() => tele.evaluate(() => !!window.__radeauMoteur), 30000, 250);
    await tele.keyboard.press('ArrowDown'); await tele.keyboard.press('Enter');
    const t0 = Date.now();
    const code = await attendre(() => tele.evaluate(() => window.__radeauSalle && window.__radeauSalle.code), 15000);
    console.log(`  salle ${code} ouverte sur le serveur PeerJS en ${Date.now() - t0} ms`);
    return { tele, code };
  }
  const tel = (relais) => ouvrir(navTel, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, relais);
  const etat = (p) => p.evaluate(() => { const m = document.querySelector('.mnt'); return m && { ecran: m.dataset.ecran, cause: m.dataset.cause, txt: m.querySelector('.mnt-corps').innerText,
    diag: m.querySelector('.mnt-diag').innerText, ecrans: window.__ecrans.slice() }; });

  // 1) Lien du QR code, comme la télé l'affiche.
  const { tele, code } = await salle(false);
  const lien = await tele.evaluate(() => document.querySelector('.r3d-salle-txt b').textContent);
  const t1 = await tel(false);
  let t0 = Date.now();
  await t1.goto(`http://app.test/#/manette?salle=${code}`);
  await t1.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 20000 });
  const e1 = await etat(t1);
  console.log(`  téléphone accueilli en ${Date.now() - t0} ms ; écrans : ${e1.ecrans.join(' > ')}\n  diagnostic téléphone : ${e1.diag.replace(/\n/g, ' | ')}`);
  check(e1.ecrans[0] === 'connexion' && !e1.ecrans.includes('reconnexion'), '1) Lien du QR code : « Connexion à la télé… » puis le choix de l\'hippo, sans « Liaison perdue »', { lien, ecrans: e1.ecrans });
  check(new RegExp(`Salle ${code} : trouvée`).test(e1.diag) && /ICE : (connected|completed)/.test(e1.diag) && /Chemin : /.test(e1.diag), '   Diagnostic du téléphone : salle trouvée, ICE connecté, chemin', e1.diag);
  const d1 = await attendre(() => tele.evaluate(() => { const d = document.querySelector('.r3d-salle-diag').innerText; return /Dernier téléphone/.test(d) && d; }), 5000);
  console.log(`  diagnostic télé : ${String(d1).replace(/\n/g, ' | ')}`);
  check(/Serveur PeerJS : connecté/.test(d1 || '') && /Dernier téléphone : /.test(d1 || ''), '   Diagnostic de la télé : serveur connecté, chemin du téléphone', d1);
  const bp = await t1.locator('.mnt-animal').nth(1);
  await bp.click();
  check(await attendre(() => tele.evaluate(() => { const p = window.__radeauSalle.places()[0]; return p && p.a === 1; }), 4000), '   Les messages passent : choix de l\'hippo bleu vu par la télé');
  await t1.context().close();

  // 2) ?salle= AVANT le #.
  const t2 = await tel(false);
  t0 = Date.now();
  await t2.goto(`http://app.test/?salle=${code}#/manette`);
  await t2.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 20000 });
  check(true, `2) ?salle= avant le # : accueilli aussi (${Date.now() - t0} ms)`);
  await t2.context().close();

  // 3) Code inconnu.
  const t3 = await tel(false);
  await t3.goto('http://app.test/#/manette?salle=ZZZZ');
  const e3 = await attendre(async () => { const e = await etat(t3); return e && e.ecran === 'echec' && e; }, 20000);
  check(e3 && e3.cause === 'introuvable' && /Code introuvable/.test(e3.txt) && !e3.ecrans.includes('reconnexion'), '3) Code inconnu : « Code introuvable » (serveur : peer-unavailable)', e3 && { cause: e3.cause, diag: e3.diag });
  await t3.context().close();
  await tele.context().close();

  // 4) Relais TURN imposé des deux côtés.
  const r = await salle(true);
  const t4 = await tel(true);
  t0 = Date.now();
  await t4.goto(`http://app.test/#/manette?salle=${r.code}`);
  const e4 = await attendre(async () => { const e = await etat(t4); return e && (e.ecran === 'echec' || e.ecran === 'choix') && e; }, 25000);
  const duree = (Date.now() - t0) / 1000;
  console.log(`  relais imposé : ${e4 && e4.ecran} (${e4 && e4.cause || ''}) en ${duree.toFixed(1)} s ; écrans : ${e4 && e4.ecrans.join(' > ')}\n  diagnostic téléphone : ${e4 && e4.diag.replace(/\n/g, ' | ')}`);
  if (e4 && e4.ecran === 'choix') check(/Chemin : relais TURN/.test(e4.diag), '4) Relais imposé : connecté par un serveur TURN', e4.diag);
  else {
    check(e4 && e4.cause === 'reseau' && /Réseau trop restrictif/.test(e4.txt) && duree <= 16.5 && !e4.ecrans.includes('reconnexion'),
      '4) Relais imposé, aucun TURN joignable : « Réseau trop restrictif » en 15 s au plus, jamais « Liaison perdue »', e4 && { cause: e4.cause, duree });
    check(/adresses : \d+ locales?, \d+ internet, 0 relais/.test(e4.diag) && /Relais TURN imposé/.test(e4.diag), '   Diagnostic : 0 adresse de relais trouvée (aucun serveur TURN joignable)', e4.diag);
    const d4 = await attendre(() => r.tele.evaluate(() => { const d = document.querySelector('.r3d-salle-diag').innerText; return /aucun chemin réseau/.test(d) && d; }), 12000);
    console.log(`  diagnostic télé : ${String(d4).replace(/\n/g, ' | ')}`);
    check(!!d4, '   La télé le dit aussi : « aucun chemin réseau n\'a marché (réseau trop restrictif) »', d4);
  }
  const graves = erreurs.filter((e) => !/favicon|404|Failed to load resource|ERR_|net::|Could not connect to peer/.test(e)); // code inconnu : PeerJS l'écrit lui-même
  check(!graves.length, 'Aucune erreur dans les pages', graves);
  await navTele.close(); await navTel.close();
});
