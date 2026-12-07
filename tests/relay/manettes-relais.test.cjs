// Jeu du radeau : manettes-téléphones par le RELAIS WEBSOCKET (SPEC.md §47). Faux relais MQTT (tests/lib/mock-relay.cjs)
// et serveur PeerJS BLOQUÉ des deux côtés : comme une télé et un téléphone entre lesquels WebRTC ne passe pas (4G,
// réseaux différents). En https://app.test/ (chiffrement : crypto.subtle n'existe qu'en https).
// - la télé ouvre sa salle par le relais seul (serveur PeerJS injoignable), son diagnostic le dit ;
// - le téléphone (lien du QR code) passe au relais, choisit son hippo et son nom, sans jamais « Liaison perdue » ;
// - ce qui passe par le relais est chiffré (aucun nom, aucun message lisible) ;
// - partie : le bouton « Péter » maintenu fait péter le hippo ; délai aller-retour mesuré ;
// - coupure du relais côté téléphone : « Liaison perdue », retour tout seul à la même place par le relais ;
// - code inconnu : « La télé ne répond pas » (sans serveur PeerJS, on ne peut pas savoir si le code existe) ;
// - relais ET serveur PeerJS injoignables : « Pas d'accès à internet » sans attendre la fin du délai.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');

const URL = 'https://app.test/';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
async function attendre(f, ms = 5000, pas = 100) { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await W(pas); } return v; }
const ECRANS = () => {
  window.__ecrans = [];
  new MutationObserver(() => { const m = document.querySelector('.mnt'); if (m && window.__ecrans[window.__ecrans.length - 1] !== m.dataset.ecran) window.__ecrans.push(m.dataset.ecran); })
    .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-ecran'], childList: true });
};
const etat = (p) => p.evaluate(() => { const m = document.querySelector('.mnt'); return m && { ecran: m.dataset.ecran, cause: m.dataset.cause || '', txt: m.querySelector('.mnt-corps').innerText,
  diag: (m.querySelector('.mnt-diag') || {}).innerText || '', ecrans: (window.__ecrans || []).slice() }; });

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld();
  const paysage = { viewport: { width: 844, height: 390 } };

  // ---------- La télé : salle ouverte par le relais seul ----------
  const tele = await phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await tele.goto(URL + '?tv=1&debug=1#/radeau');
  await tele.locator('.r3d-ecran-titre').waitFor({ timeout: 30000 });
  await attendre(() => tele.evaluate(() => !!window.__radeauMoteur), 40000, 250);
  await tele.keyboard.press('ArrowDown'); await tele.keyboard.press('Enter');
  let t0 = Date.now();
  const code = await attendre(() => tele.evaluate(() => window.__radeauSalle && window.__radeauSalle.code), 15000);
  const tOuverture = Date.now() - t0;
  const diagTele0 = await attendre(() => tele.evaluate(() => { const d = document.querySelector('.r3d-salle-diag'); return d && /Relais : prêt/.test(d.innerText) && d.innerText; }), 4000);
  check(/^[A-Z]{4}$/.test(code || '') && /Serveur PeerJS : injoignable/.test(diagTele0 || '') && /Relais : prêt \(\d\/4 serveurs\)/.test(diagTele0 || ''),
    `Télé sans serveur PeerJS : salle ${code} ouverte par le relais seul en ${(tOuverture / 1000).toFixed(1)} s, le diagnostic le dit`, diagTele0);

  // ---------- Le téléphone : lien du QR code ----------
  const tel = await phone(paysage);
  await tel.addInitScript(ECRANS);
  t0 = Date.now();
  await tel.goto(`${URL}#/manette?salle=${code}&debug=1`);
  await tel.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 16000 });
  const tConnexion = Date.now() - t0;
  const e1 = await etat(tel);
  console.log(`  téléphone accueilli par le relais en ${tConnexion} ms ; écrans : ${e1.ecrans.join(' > ')}\n  diagnostic : ${e1.diag.replace(/\n/g, ' | ')}`);
  check(e1.ecrans[0] === 'connexion' && !e1.ecrans.includes('reconnexion') && !e1.ecrans.includes('echec'), 'Téléphone : « Connexion à la télé… » puis le choix de l\'hippo, sans « Liaison perdue »', e1.ecrans);
  check(/Chemin : relais WebSocket/.test(e1.diag) && /Relais : télé trouvée/.test(e1.diag) && new RegExp(`Salle ${code} : trouvée`).test(e1.diag), 'Diagnostic du téléphone : « Chemin : relais WebSocket »', e1.diag);
  const diagTele1 = await attendre(() => tele.evaluate(() => { const d = document.querySelector('.r3d-salle-diag').innerText; return /Dernier téléphone : relais WebSocket/.test(d) && d; }), 3000);
  check(!!diagTele1, 'Diagnostic de la télé : « Dernier téléphone : relais WebSocket »', diagTele1);
  await tel.locator('.mnt-nom').fill('Zoé');
  await tel.locator('.mnt-nom').press('Enter');
  await tel.locator('.mnt-animal').nth(1).click();
  const p0 = await attendre(() => tele.evaluate(() => { const p = window.__radeauSalle.places(); return p.length === 1 && p[0].a === 1 && p[0].nom === 'Zoé' && p; }), 4000);
  check(!!p0, 'Les messages passent dans les deux sens : hippo bleu et nom vus par la télé, une seule place (les demandes en trop sur les autres serveurs sont retirées)', p0);
  await W(2500);
  const rttSalle = await tele.evaluate(() => window.__radeauSalle.places()[0].rtt);
  check(Number.isFinite(rttSalle), `Délai aller-retour par le relais (faux relais, même machine) : ${rttSalle} ms`, rttSalle);

  // Chiffrement : un curieux qui lit le relais ne voit ni le nom, ni les messages.
  const vus = broker.stats.payloads.filter((x) => x.includes('radeau') || /"c":/.test(x));
  const clairs = broker.stats.payloads.filter((x) => /Zoé|Zo\\u00e9|salut|bienvenue|"choix"|"nom"/.test(x));
  const donnees = broker.stats.payloads.map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter((m) => m && (m.t === 'd' || m.t === 'e'));
  check(vus.length > 0 && clairs.length === 0 && donnees.length > 5 && donnees.every((m) => m.t === 'e'), 'Relais chiffré : aucun nom ni message lisible, tout passe en « e » (AES-GCM)', { messages: donnees.length, clairs: clairs.slice(0, 3) });

  // ---------- La partie ----------
  await tele.keyboard.press('Enter');
  await attendre(() => tele.evaluate(() => !!window.__radeau), 8000);
  await tel.locator('.mnt[data-ecran="jeu"]').waitFor({ timeout: 5000 });
  await tele.evaluate(() => window.__radeau.placerRadeau(282, 0, 0.05)); // eau libre
  const bp = await tel.locator('.mnt-pet').boundingBox();
  await tel.mouse.move(bp.x + bp.width / 2, bp.y + bp.height / 2);
  await tel.mouse.down();
  const pete = await attendre(() => tele.evaluate(() => window.__radeau.joueur(0).pete), 2000, 20);
  await W(700);
  const rouge = await tele.evaluate(() => window.__radeau.joueur(0).rouge);
  await tel.mouse.up();
  const lache = await attendre(() => tele.evaluate(() => !window.__radeau.joueur(0).pete), 2000, 20);
  check(pete && rouge > 0.03 && lache, 'Partie : « Péter » maintenu sur le téléphone = le hippo pète, et s\'arrête au lâcher (par le relais)', { pete, rouge, lache });

  // ---------- Coupure du relais côté téléphone ----------
  const coupees = broker.kill(/\/c\//); // les connexions du téléphone (abonné à sa réponse « …/c/<id> ») ; la télé écoute « …/h »
  t0 = Date.now();
  const perdu = await attendre(async () => (await etat(tel)).ecran === 'reconnexion', 4000, 50);
  await tel.locator('.mnt[data-ecran="jeu"]').waitFor({ timeout: 12000 });
  const tRetour = Date.now() - t0;
  const p1 = await tele.evaluate(() => ({ places: window.__radeauSalle.places(), n: window.__radeau.nbJoueurs }));
  check(coupees >= 1 && perdu && p1.places.length === 1 && p1.places[0].a === 1 && p1.places[0].nom === 'Zoé' && p1.places[0].connecte && p1.n === 1,
    `Relais coupé : « Liaison perdue », puis retour tout seul à la même place par le relais en ${(tRetour / 1000).toFixed(1)} s`, { coupees, perdu, p1 });
  const e2 = await etat(tel);
  check(/Chemin : relais WebSocket/.test(e2.diag), 'Après la coupure : toujours par le relais WebSocket', e2.diag);

  // ---------- Code inconnu (pas de serveur PeerJS : on ne peut pas savoir si le code existe) ----------
  const tel2 = await phone(paysage);
  await tel2.addInitScript(ECRANS);
  await tel2.goto(`${URL}#/manette`);
  await tel2.locator('.mnt-code').waitFor();
  await tel2.evaluate(async () => { const { CONFIG } = await import('/js/radeau/config.js'); CONFIG.manettes.connexion = 4; }); // délai réduit pour l'essai
  t0 = Date.now();
  await tel2.locator('.mnt-code').fill('ZZZZ');
  await tel2.locator('.mnt-code').press('Enter');
  const e3 = await attendre(async () => { const e = await etat(tel2); return e && e.ecran === 'echec' && e; }, 8000);
  const d3 = (Date.now() - t0) / 1000;
  check(e3 && e3.cause === 'injoignable' && /La télé ne répond pas/.test(e3.txt) && !e3.ecrans.includes('reconnexion') && d3 < 6,
    `Code inconnu : « La télé ne répond pas » au bout du délai (${d3.toFixed(1)} s pour 4 s), jamais « Liaison perdue »`, e3 && { cause: e3.cause, diag: e3.diag });
  check(e3 && /Relais : recherche de la télé/.test(e3.diag) && /serveur PeerJS : injoignable/.test(e3.diag), '   Diagnostic : serveur PeerJS injoignable, relais joint mais pas de réponse', e3 && e3.diag);

  // ---------- Ni serveur PeerJS, ni relais ----------
  const tel3 = await phone(paysage);
  await tel3.routeWebSocket(/shiftr\.io|\/mqtt$/, (ws) => ws.close()); // passe avant le faux relais
  await tel3.addInitScript(ECRANS);
  t0 = Date.now();
  await tel3.goto(`${URL}#/manette?salle=${code}`);
  const e4 = await attendre(async () => { const e = await etat(tel3); return e && e.ecran === 'echec' && e; }, 17000);
  const d4 = (Date.now() - t0) / 1000;
  check(e4 && e4.cause === 'serveur' && /Pas d'accès à internet/.test(e4.txt) && d4 < 10, `Relais et serveur PeerJS injoignables : « Pas d'accès à internet » en ${d4.toFixed(1)} s (sans attendre les 15 s)`, e4 && { cause: e4.cause, diag: e4.diag });
  check(e4 && /Relais : injoignable \(0\/4 serveurs\)/.test(e4.diag), '   Diagnostic : « Relais : injoignable (0/4 serveurs) »', e4 && e4.diag);

  const graves = errors.filter((e) => !/favicon|404|Failed to load resource|ERR_|net::|PeerJS|peerjs|WebSocket/.test(e));
  check(!graves.length, 'Aucune erreur dans les pages', graves);
  await browser.close();
});
