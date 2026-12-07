// Jeu du radeau : manettes-téléphones (TV Mode, SPEC.md §45). Essai court, SANS réseau : transport « canal »
// (BroadcastChannel entre les onglets du même navigateur, window.__radeauTransport) à la place de PeerJS.
// Une télé (?tv=1&debug=1, 1280 × 720), un vrai téléphone (page #/manette, en paysage) et 3 manettes virtuelles (le
// protocole joué à la main dans un autre onglet), puis d'autres pour les cas limites :
// - salle d'attente : code de 4 lettres permises, QR code, adresse, « Lancer » refusé sans joueur, places et noms nettoyés,
//   animaux uniques, salle pleine (5e refusé), mauvaise version refusée ;
// - partie lancée à l'OK de la télécommande : hippos et noms des téléphones ; bouton « Péter » maintenu (souris, puis
//   doigt avec le joystick en même temps) = le hippo pète, vibration, couleur du bouton = jauge (calcul des fesses) ;
//   joystick = glisse ; le clavier de la télé marche toujours ;
// - la télé borne tout : valeurs ramenées dans -1…1, messages mal formés, trop longs ou trop nombreux ignorés, commandes
//   périmées relâchées ;
// - déconnexions : hippo qui reste et arrête de péter, message sur la télé, retour à la même place avec la même identité,
//   silence = déconnecté, place libérée après le délai puis reprise par un nouveau téléphone ; délai aller-retour ;
// - quitter la partie → salle d'attente ; Retour → titre, les téléphones sont prévenus ; échec de connexion → clavier ;
// - (SPEC.md §46) diagnostic visible sans ?debug=1 sur le téléphone et la télé ; première connexion ratée = écran
//   d'échec avec la cause (code introuvable, télé qui ne répond pas) et un conseil, JAMAIS « Liaison perdue » ;
//   « Liaison perdue » seulement après une vraie liaison ; « Nouvelle connexion » efface l'identité gardée.
const { chromium } = require('playwright');
const { serveRepo, collectErrors } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
async function attendre(f, ms = 5000, pas = 100) { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await W(pas); } return v; }

run(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
  await serveRepo(ctx);
  await ctx.addInitScript(() => {
    window.__radeauTransport = 'canal';
    try { localStorage.setItem('ambiance:settings', JSON.stringify({ drink: true, sound: false, vibrate: true, adult: false })); } catch { /* */ }
    try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => { window.__vibre = (window.__vibre || 0) + 1; return true; } }); } catch { /* */ }
    Element.prototype.requestFullscreen = function () { window.__pleinEcran = (window.__pleinEcran || 0) + 1; return Promise.resolve(); };
  });

  // ---------- La télé ----------
  const tele = await ctx.newPage();
  const errTele = collectErrors(tele);
  await tele.goto('http://app.test/?tv=1&debug=1#/radeau');
  await tele.locator('.r3d-ecran-titre').waitFor();
  await attendre(() => tele.evaluate(() => !!window.__radeauMoteur), 20000, 250);
  const focus = (p) => p.evaluate(() => (document.activeElement ? document.activeElement.textContent.trim() : ''));
  check(await focus(tele) === 'Jouer', 'Titre : focus sur « Jouer » ; « Jouer avec des téléphones » dessous', await focus(tele));
  await tele.keyboard.press('ArrowDown');
  check(await focus(tele) === 'Jouer avec des téléphones', 'Flèche bas : « Jouer avec des téléphones »');
  await tele.keyboard.press('Enter');
  await tele.locator('.r3d-ecran-salle').waitFor();
  const code = await attendre(() => tele.evaluate(() => window.__radeauSalle && window.__radeauSalle.code), 5000);
  const C = await tele.evaluate(async () => { const { CONFIG } = await import('/js/radeau/config.js'); return CONFIG.manettes; });
  check(typeof code === 'string' && code.length === 4 && [...code].every((x) => C.lettres.includes(x)) && !/[AEIOULQ01]/.test(code), 'Code de salle : 4 lettres sans caractère ambigu', code);
  await attendre(() => tele.evaluate(() => !!document.querySelector('.r3d-qr svg')), 4000);
  const salle = await tele.evaluate(() => ({ svg: !!document.querySelector('.r3d-qr svg path, .r3d-qr svg rect'), txt: document.querySelector('.r3d-ecran-salle').innerText,
    lancer: document.querySelector('.r3d-lancer').getAttribute('aria-disabled'), focus: document.activeElement.textContent.trim() }));
  check(salle.svg && salle.txt.includes(code) && /app\.test\/#\/manette/.test(salle.txt), 'Salle : QR code (fait sur place), adresse de la page manette et code affichés', salle.txt.slice(0, 200));
  check(salle.lancer === 'true' && salle.focus === 'Lancer la partie', 'Sans téléphone : « Lancer la partie » grisé (focus dessus)', salle);
  await tele.keyboard.press('Enter'); await W(200);
  check(await tele.evaluate(() => !!document.querySelector('.r3d-ecran-salle') && !window.__radeau), 'OK sans joueur : la partie ne part pas');

  // ---------- Le vrai téléphone ----------
  const tel = await ctx.newPage();
  const errTel = collectErrors(tel);
  await tel.setViewportSize({ width: 844, height: 390 });
  await tel.goto(`http://app.test/#/manette?salle=${code}&debug=1`);
  await tel.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 6000 });
  await tel.locator('.mnt-nom').fill('Zoé');
  await tel.locator('.mnt-nom').press('Enter');
  await tel.locator('.mnt-animal').nth(2).click();
  await attendre(() => tele.evaluate(() => { const p = window.__radeauSalle.places()[0]; return p && p.a === 2 && p.nom === 'Zoé'; }), 3000);
  const p0 = await tele.evaluate(() => window.__radeauSalle.places());
  check(p0.length === 1 && p0[0].a === 2 && p0[0].nom === 'Zoé' && p0[0].connecte, 'Téléphone : il rejoint, choisit le hippo gris foncé et son nom', p0);
  const diagTel = await tel.evaluate(() => { const d = document.querySelector('.mnt-diag'); const r = d.getBoundingClientRect(); return { t: d.innerText, h: r.height, vu: r.bottom <= innerHeight && r.top >= 0 }; });
  const diagTele = await tele.evaluate(() => { const d = document.querySelector('.r3d-salle-diag'); const r = d.getBoundingClientRect(); return { t: d.innerText, vu: r.height > 0 && r.bottom <= innerHeight }; });
  check(diagTel.vu && new RegExp(`Salle ${code} : trouvée`).test(diagTel.t) && /ICE/.test(diagTel.t) && diagTele.vu && /Serveur PeerJS : connecté · salle /.test(diagTele.t) && /En connexion : \d+ téléphone/.test(diagTele.t),
    'Diagnostic de la liaison visible (petit) sur le téléphone et sur la télé', { diagTel, diagTele });

  // ---------- Manettes virtuelles (le protocole à la main, dans un autre onglet) ----------
  const v = await ctx.newPage();
  await v.goto('http://app.test/vide');
  await v.evaluate((code) => {
    window.code = code; window.vm = {};
    window.creer = async (cle, salut, opts = {}) => {
      const T = await import('/js/radeau/transport.js'), { CONFIG } = await import('/js/radeau/config.js'), X = await import('/js/radeau/manettes.js');
      const m = { recus: [], ferme: false, muet: false, id: opts.id || X.nouvelleIdentite() };
      m.lien = await T.rejoindre(CONFIG, code, {
        surMessage: (t) => { const x = JSON.parse(t); m.recus.push(x); if (x.t === 'ping' && !m.muet) m.lien.envoyer(JSON.stringify({ t: 'pong', n: x.n })); },
        surFermeture: () => { m.ferme = true; },
      });
      m.envoyer = (o) => m.lien.envoyer(typeof o === 'string' ? o : JSON.stringify(o));
      // État complet de la manette (SPEC.md §50) : numéro croissant, x, bouton, nombre d'appuis, heure du téléphone.
      m.seq = 0; m.appuis = 0; m.p = 0;
      m.texte = (x, p, seq) => { if (p && !m.p) m.appuis++; m.p = p; return X.texteEtat(seq == null ? ++m.seq : seq, x, p, m.appuis, performance.now(), 1); };
      m.etat = (x, p, seq) => m.lien.envoyer(m.texte(x, p, seq));
      m.presence = setInterval(() => { if (!m.muet && !m.ferme) m.envoyer({ t: 'la' }); }, 1000);
      m.dernier = (t) => [...m.recus].reverse().find((x) => x.t === t);
      m.envoyer({ t: 'salut', v: X.VERSION, nom: '', a: 0, ...salut, id: m.id });
      window.vm[cle] = m;
      return m.id;
    };
  }, code);
  const vm = (f, ...a) => v.evaluate(f, ...a);
  await vm(() => window.creer('bob', { nom: 'Bob<script>', a: 2 }));
  await vm(() => window.creer('al', { nom: '  Al   ice 😀 de la plage ', a: 1 }));
  await vm(() => window.creer('chloe', { nom: 'Chloé', a: 3 }));
  await attendre(() => tele.evaluate(() => window.__radeauSalle.places().length === 4), 3000);
  const p4 = await tele.evaluate(() => window.__radeauSalle.places());
  check(p4.map((p) => p.nom).join('|') === 'Zoé|Bobscript|Al ice de la|Chloé', 'Noms nettoyés et coupés à 12 lettres (rien d\'autre que lettres, chiffres, espaces)', p4.map((p) => p.nom));
  check(p4.map((p) => p.a).join() === '2,0,1,3', 'Animaux uniques : celui déjà pris est remplacé par un libre', p4.map((p) => p.a));
  await vm(() => window.vm.bob.envoyer({ t: 'choix', a: 3 })); await W(300);
  check(await tele.evaluate(() => window.__radeauSalle.places()[1].a) === 0 && await vm(() => window.vm.bob.dernier('choix').a) === 0, 'Choix d\'un animal déjà pris : refusé (le téléphone garde le sien)');
  const libresTel = await tel.evaluate(() => [...document.querySelectorAll('.mnt-animal')].map((b) => (b.classList.contains('mien') ? 'moi' : b.disabled ? 'pris' : 'libre')));
  check(libresTel.join() === 'pris,pris,moi,pris', 'Téléphone : les animaux pris sont grisés', libresTel);
  await vm(() => window.creer('cinq', { nom: 'Cinq' }));
  await vm(() => window.creer('vieux', { v: 0 }).catch(() => null));
  await W(500);
  const refus = await vm(() => [window.vm.cinq.dernier('refus'), window.vm.vieux.dernier('refus')]);
  check(refus[0] && refus[0].raison === 'plein' && refus[1] && refus[1].raison === 'version' && await tele.evaluate(() => window.__radeauSalle.places().length) === 4,
    '5e téléphone refusé (salle pleine) ; ancienne version refusée', refus);
  const cases = await tele.evaluate(() => [...document.querySelectorAll('.r3d-place')].map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
  check(cases.length === 4 && /Zoé/.test(cases[0]) && /Chloé/.test(cases[3]) && cases.every((c) => /Connecté/.test(c)), 'Télé : les 4 joueurs avec leur nom et « Connecté »', cases);
  await W(1300);
  const rttSalle = await tele.evaluate(() => document.querySelector('.r3d-place-etat').textContent);
  check(/\d+ ms/.test(rttSalle), 'Avec ?debug=1 : délai aller-retour dans la salle', rttSalle);

  // ---------- La partie ----------
  check(await tele.evaluate(() => document.querySelector('.r3d-lancer').getAttribute('aria-disabled')) === 'false', '« Lancer la partie » actif dès un joueur');
  await tele.keyboard.press('Enter');
  await attendre(() => tele.evaluate(() => !!window.__radeau), 5000);
  const partie = await tele.evaluate(() => ({ n: window.__radeau.nbJoueurs, hippos: window.__radeau.joueurs().map((j) => j.hippo), noms: [...document.querySelectorAll('.r3d-nom')].map((e) => e.textContent) }));
  check(partie.n === 4 && partie.hippos.join() === '2,0,1,3' && partie.noms.join('|') === 'Zoé|Bobscript|Al ice de la|Chloé', 'OK : partie lancée avec les 4 téléphones (leurs hippos et leurs noms)', partie);
  await tel.locator('.mnt[data-ecran="jeu"]').waitFor({ timeout: 3000 });
  check(await vm(() => window.vm.bob.dernier('etat').e) === 'jeu', 'Les téléphones passent en manette');
  // Essais en eau libre (grande étendue de la section 4) : au départ, les pets à ×2,35 envoient le radeau dans les piques du couloir.
  const eauLibre = () => tele.evaluate(() => window.__radeau.placerRadeau(282, 0, 0.05));
  await eauLibre();

  // Bouton « Péter » maintenu (souris) : le hippo pète, la jauge monte, le bouton prend sa couleur, le téléphone vibre.
  const bp = await tel.locator('.mnt-pet').boundingBox();
  const couleur0 = await tel.evaluate(() => getComputedStyle(document.querySelector('.mnt-pet')).getPropertyValue('--mnt-jauge').trim());
  await tel.mouse.move(bp.x + bp.width / 2, bp.y + bp.height / 2);
  await tel.mouse.down();
  await W(250);
  const pendant = await tele.evaluate(() => window.__radeau.joueur(0));
  await W(900);
  const apres = await tele.evaluate(async () => {
    const { CONFIG } = await import('/js/radeau/config.js'), { couleurJauge } = await import('/js/radeau/manettes.js');
    const j = window.__radeau.joueur(0);
    return { pete: j.pete, rouge: j.rouge, fesses: j.fesses, calcul: couleurJauge(CONFIG, CONFIG.personnages.hippos[j.hippo], j.rouge) };
  });
  const telEtat = await tel.evaluate(() => ({ c: getComputedStyle(document.querySelector('.mnt-pet')).getPropertyValue('--mnt-jauge').trim(), vibre: window.__vibre || 0, plein: window.__pleinEcran || 0 }));
  await tel.mouse.up();
  await W(250);
  const lache = await tele.evaluate(() => window.__radeau.joueur(0).pete);
  check(pendant.pete === true && apres.rouge > 0.05 && lache === false, 'Bouton maintenu : le hippo du téléphone pète (et s\'arrête au lâcher)', { pendant: pendant.pete, rouge: apres.rouge, lache });
  const ecartCouleur = (a, b) => [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);
  check(apres.calcul === apres.fesses, 'Couleur de la jauge = exactement le calcul des fesses', apres);
  check(telEtat.c !== couleur0 && ecartCouleur(telEtat.c, apres.fesses) <= 24, 'Le bouton du téléphone prend la couleur des fesses', { avant: couleur0, tel: telEtat.c, fesses: apres.fesses });
  check(telEtat.vibre >= 3 && telEtat.plein === 1, 'Vibration courte et répétée pendant le pet ; plein écran demandé au premier appui', telEtat);

  // Joystick (souris) : il se place sous le doigt ; vers la droite = glisse.
  const zs = await tel.locator('.mnt-stick').boundingBox();
  const a0 = await tele.evaluate(() => window.__radeau.joueur(0).angle);
  await tel.mouse.move(zs.x + zs.width * 0.4, zs.y + zs.height / 2);
  await tel.mouse.down();
  await tel.mouse.move(zs.x + zs.width * 0.4 + 300, zs.y + zs.height / 2, { steps: 5 });
  await W(150);
  const x1 = await tele.evaluate(() => window.__radeauSalle.commandes(0).x);
  const e0 = await tele.evaluate(() => window.__radeauSalle.stats().etats);
  await W(1000);
  const e1 = await tele.evaluate(() => window.__radeauSalle.stats().etats);
  const a1 = await tele.evaluate(() => window.__radeau.joueur(0).angle);
  await tel.mouse.up(); await W(200);
  const x2 = await tele.evaluate(() => window.__radeauSalle.commandes(0).x);
  check(x1 === 1 && Math.abs(a1 - a0) > 0.1 && x2 === 0, 'Joystick : à fond à droite (x = 1), le hippo glisse ; relâché = 0', { x1, a0, a1, x2 });
  check(e1 - e0 >= 50, 'Pendant un geste (joystick tenu immobile) : l\'état complet est renvoyé ≈ 60 fois par seconde', e1 - e0);

  // Au doigt : joystick et « Péter » en même temps (deux doigts).
  const cdp = await ctx.newCDPSession(tel);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const gx = zs.x + zs.width * 0.5, gy = zs.y + zs.height * 0.5, px = bp.x + bp.width / 2, py = bp.y + bp.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gx, y: gy, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: gx - 100, y: gy, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gx - 100, y: gy, id: 1 }, { x: px, y: py, id: 2 }] });
  await W(250);
  const deux = await tele.evaluate(() => ({ ...window.__radeauSalle.commandes(0) }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await W(250);
  const zero = await tele.evaluate(() => ({ ...window.__radeauSalle.commandes(0) }));
  check(deux.x < -0.5 && deux.pete === true && zero.x === 0 && zero.pete === false, 'Deux doigts : glisser à gauche ET péter en même temps ; tout relâché ensuite', { deux, zero });
  // SPEC.md §50 : mesures de chaque manette en ?debug=1 (aller-retour, âge des commandes au pas de physique, écarts, image de la télé, chemin).
  const panneau = await attendre(() => tele.evaluate(() => { const e = document.querySelector('.r3d-mesures'); return e && /Âge au pas de physique \d/.test(e.innerText) && e.innerText; }), 3000);
  check(panneau && /Manettes : mesures des 10 dernières secondes/.test(panneau) && /Télé : image \d+ ms · moy \d+ · pire \d+ · \d+ images\/s/.test(panneau)
    && /Zoé : essai \(même navigateur\) · canal essai/.test(panneau) && /Aller-retour \d+ ms · moy \d+ · pire \d+ · variation ± \d+ ms/.test(panneau)
    && /Plus grand écart entre messages \d+ ms/.test(panneau), 'Télé en ?debug=1 : mesures de chaque manette (aller-retour et variation, âge au pas de physique, plus grand écart, image, chemin)', panneau);
  if (process.env.SHOTS) await tele.screenshot({ path: require('path').join(__dirname, '../out/radeau-mesures.png') });

  // SPEC.md §48 : joystick flottant (sous le pouce, zone morte, le cercle suit le pouce, boule dans le cercle, retour en douceur).
  const geo = () => tel.evaluate(() => { const b = document.querySelector('.mnt-base').getBoundingClientRect(), k = document.querySelector('.mnt-boule').getBoundingClientRect();
    return { bx: b.left + b.width / 2, by: b.top + b.height / 2, d: b.width, kw: k.width, kx: k.left + k.width / 2, ky: k.top + k.height / 2 }; });
  const cmdX = () => tele.evaluate(() => window.__radeauSalle.commandes(0).x);
  const tx = zs.x + zs.width * 0.3, ty = zs.y + zs.height * 0.4;
  const toucher = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await toucher('touchStart', tx, ty); await W(100);
  const g1 = await geo();
  await toucher('touchMove', tx + 4, ty); await W(150);
  const xMort = await cmdX();
  await toucher('touchMove', tx + 200, ty); await W(150);
  const g2 = await geo(), xFond = await cmdX();
  await toucher('touchMove', tx + 170, ty); await W(150);
  const xRevient = await cmdX();
  await toucher('touchEnd'); await W(60);
  const xLache = await cmdX();
  await W(350);
  const g3 = await geo();
  const dans = Math.hypot(g2.kx - g2.bx, g2.ky - g2.by) <= (g2.d - g2.kw) / 2 + 1; // course = rayon du cercle moins celui de la boule
  check(Math.abs(g1.bx - tx) < 2 && Math.abs(g1.by - ty) < 2, 'Joystick : il apparaît sous le pouce', { g1, tx, ty });
  check(xMort === 0 && xFond === 1 && g2.bx > g1.bx + 100 && Math.abs(g2.kx - (tx + 200)) < 2 && dans,
    'Petite zone morte au milieu ; le pouce sort du cercle : le cercle le suit, la boule reste dans le cercle sous le pouce', { xMort, xFond, g2 });
  check(xRevient > 0 && xRevient < 0.6 && xLache === 0 && Math.abs(g3.kx - g3.bx) < 1 && Math.abs(g3.ky - g3.by) < 1,
    'Le pouce revient un peu : la commande baisse aussitôt ; lâché : 0 tout de suite, la boule revient au milieu', { xRevient, xLache, g3 });
  // Toute la moitié droite est le bouton « Péter » (même hors du rond).
  const vp = tel.viewportSize();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vp.width - 24, y: vp.height - 24, id: 3 }] }); await W(200);
  const coin = await tele.evaluate(() => window.__radeauSalle.commandes(0).pete);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await W(200);
  check(coin === true && (await tele.evaluate(() => window.__radeauSalle.commandes(0).pete)) === false, 'Toute la moitié droite fait péter (coin en bas à droite)', coin);
  // Téléphone à la verticale : « Tourne le téléphone » ; zoom coupé sur la page manette.
  await tel.setViewportSize({ width: 390, height: 844 }); await W(200);
  const vertical = await tel.evaluate(() => { const t = document.querySelector('.mnt-tourne'); return { vu: getComputedStyle(t).display !== 'none', txt: t.innerText,
    zoom: document.querySelector('meta[name="viewport"]').content }; });
  await tel.setViewportSize({ width: 844, height: 390 }); await W(200);
  const couche = await tel.evaluate(() => getComputedStyle(document.querySelector('.mnt-tourne')).display);
  check(vertical.vu && /Tourne le téléphone/.test(vertical.txt) && couche === 'none' && /user-scalable=no/.test(vertical.zoom), 'À la verticale : « Tourne le téléphone » (caché en paysage) ; zoom coupé', { vertical, couche });

  // Le clavier de la télé marche toujours (joueur 1 : Espace).
  await tele.keyboard.down('Space'); await W(250);
  const clavier = await tele.evaluate(() => window.__radeau.joueur(0).pete);
  await tele.keyboard.up('Space');
  check(clavier === true, 'Clavier de la télé : toujours actif avec les téléphones');

  // ---------- La télé borne tout ----------
  await vm(() => window.vm.bob.etat(5, 1)); await W(100);
  const borne = await tele.evaluate(() => ({ ...window.__radeauSalle.commandes(1), pete1: window.__radeau.joueur(1).pete }));
  await W(700);
  const perime = await tele.evaluate(() => ({ ...window.__radeauSalle.commandes(1) }));
  check(borne.x === 1 && borne.pete === true && perime.pete === false && perime.x === 0, 'x = 5 ramené à 1 ; sans nouvelles commandes pendant un appui : relâché (0,5 s)', { borne, perime });
  const s0 = await tele.evaluate(() => window.__radeauSalle.stats());
  await vm(() => { const b = window.vm.bob; b.envoyer('pas du json'); b.envoyer('cx,1,1,1,1.0,1'); b.envoyer('c' + (b.seq + 1) + ',0.5,7,0,1.0,1'); b.envoyer(b.texte(0.2, 1) + 'x'.repeat(300)); b.envoyer([1, 2]); });
  await W(200);
  const s1 = await tele.evaluate(() => ({ ...window.__radeauSalle.stats(), c: { ...window.__radeauSalle.commandes(1) } }));
  check(s1.ignores - s0.ignores === 5 && s1.c.pete === false, 'Messages mal formés ou trop longs : ignorés', { s0, s1 });
  // SPEC.md §50 : chaque message porte l'état complet et un numéro croissant ; un message plus ancien que le dernier reçu
  // (arrivé en retard par le canal non ordonné, ou le même par l'autre canal) est ignoré.
  await vm(() => { const b = window.vm.bob; b.etat(0.4, 0); const n = b.seq; b.etat(-0.9, 0, n - 1); b.etat(-0.9, 0, n); });
  await W(150);
  const sv = await tele.evaluate(() => ({ x: window.__radeauSalle.commandes(1).x, anciens: window.__radeauSalle.stats().anciens }));
  check(sv.x === 0.4 && sv.anciens - s1.anciens === 2, 'Message plus ancien (ou en double) que le dernier reçu : ignoré, le plus récent reste appliqué', { sv, avant: s1.anciens });
  // Coup de pouce : appui ET relâchement arrivés entre deux pas de physique → au moins un pas de pet.
  await eauLibre();
  await tele.evaluate(() => { const s = window.__radeauSalle, orig = s.commandes; let vu = 0;
    s.commandes = function (i) { const c = orig.call(this, i); if (i === 1 && c.pete) vu++; return c; }; window.__coup = () => { s.commandes = orig; return vu; }; });
  await vm(() => { const b = window.vm.bob; b.etat(0, 1); b.etat(0, 0); });
  await W(300);
  const pasCoup = await tele.evaluate(() => window.__coup());
  check(pasCoup >= 1 && pasCoup <= 3, 'Coup de pouce très court (appui et relâchement dans le même instant) : la physique fait au moins un pas de pet', pasCoup);
  await vm(() => { for (let i = 0; i < 300; i++) window.vm.al.envoyer({ t: 'la' }); });
  await W(300);
  const s2 = await tele.evaluate(() => window.__radeauSalle.stats());
  check(s2.trop >= 300 - C.debitMax - 10 && await tele.evaluate(() => window.__radeauSalle.places()[2].connecte), 'Trop de messages d\'un coup : le surplus est ignoré (le téléphone reste connecté)', s2);

  // ---------- Déconnexions ----------
  await eauLibre();
  const annonces = () => tele.evaluate(() => [...document.querySelectorAll('.r3d-annonce')].map((e) => e.textContent).join(' / '));
  await vm(() => { const c = window.vm.chloe; c.tenir = setInterval(() => c.etat(0, 1), 16); });
  await W(300);
  const avantCoupure = await tele.evaluate(() => window.__radeau.joueur(3).pete);
  const idChloe = await vm(() => { const c = window.vm.chloe; clearInterval(c.tenir); clearInterval(c.presence); c.lien.fermer(); return c.id; });
  await W(250);
  const coupe = await tele.evaluate(() => ({ pete: window.__radeau.joueur(3).pete, n: window.__radeau.nbJoueurs, p: window.__radeauSalle.places()[3] }));
  const msg1 = await annonces();
  check(avantCoupure === true && coupe.pete === false && coupe.n === 4 && !coupe.p.connecte, 'Téléphone parti : son hippo reste sur le radeau et arrête de péter', { avantCoupure, coupe });
  check(/Chloé : téléphone déconnecté\. 30 s pour revenir à sa place\./.test(msg1), 'Message clair sur la télé', msg1);
  await vm((id) => window.creer('chloe', { nom: 'Chloé', a: 0 }, { id }), idChloe);
  await W(300);
  const retour = await vm(() => window.vm.chloe.dernier('bienvenue'));
  check(retour && retour.a === 3 && retour.etat === 'jeu' && /Chloé est de retour/.test(await annonces()), 'Même identité dans les 30 s : il retrouve sa place (même hippo) et la partie', retour);
  await vm(() => window.vm.chloe.etat(-1, 0)); await W(100);
  check(await tele.evaluate(() => window.__radeauSalle.commandes(3).x) === -1, 'Après le retour, ses commandes arrivent de nouveau');

  // Silence (plus rien du tout) → déconnecté ; délai réduit pour l'essai → place libérée, puis reprise par un nouveau.
  await tele.evaluate(async () => { const { CONFIG } = await import('/js/radeau/config.js'); CONFIG.manettes.retour = 2; });
  await vm(() => { window.vm.al.muet = true; });
  const deco = await attendre(() => tele.evaluate(() => !window.__radeauSalle.places()[2].connecte), 6000);
  check(deco && /Al ice de la : téléphone déconnecté/.test(await annonces()), 'Plus aucune nouvelle pendant 3 s : compté déconnecté');
  const libre = await attendre(() => tele.evaluate(() => window.__radeauSalle.places()[2].libre), 5000);
  const nomLibre = await tele.evaluate(() => document.querySelectorAll('.r3d-nom')[2].textContent);
  check(libre && /La place de Al ice de la est libérée/.test(await annonces()) && nomLibre === 'Joueur 3', 'Délai passé : place libérée (le hippo reste, sans pilote)', { libre, nomLibre });
  await vm(() => window.creer('nouveau', { nom: 'Nina', a: 0 }));
  await W(400);
  const nouveau = await vm(() => window.vm.nouveau.dernier('bienvenue'));
  const nomNina = await tele.evaluate(() => document.querySelectorAll('.r3d-nom')[2].textContent);
  check(nouveau && nouveau.a === 1 && nouveau.etat === 'jeu' && nomNina === 'Nina' && /Nina prend la place libre/.test(await annonces()), 'Un nouveau téléphone prend la place libre (son hippo)', { nouveau, nomNina });

  // Délai aller-retour (?debug=1) : sur la télé et sur le téléphone.
  await W(1200);
  const diag = await tele.evaluate(() => document.querySelector('.r3d-diag').innerText);
  const rttTel = await tel.evaluate(() => document.querySelector('.mnt-rtt').textContent);
  check(/Téléphones \(aller-retour\) : Zoé \d+ ms/.test(diag) && /\d+ ms/.test(rttTel), 'Diagnostic : délai aller-retour de chaque téléphone (télé et téléphone)', { diag: diag.split('\n').filter((l) => /Téléphones/.test(l)), rttTel });

  // ---------- Quitter la partie → salle d'attente ; Retour → titre ----------
  await tele.keyboard.press('Escape');
  await tele.locator('.r3d-ecran-pause').waitFor();
  await tele.keyboard.press('ArrowDown'); await tele.keyboard.press('ArrowDown');
  check(await focus(tele) === 'Quitter', 'Pause : Quitter');
  await tele.keyboard.press('Enter');
  await tele.locator('.r3d-ecran-salle').waitFor();
  await tel.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 3000 });
  const apresPartie = await tele.evaluate(() => ({ etat: window.__radeauSalle.etat, places: window.__radeauSalle.places().length, code: window.__radeauSalle.code }));
  check(apresPartie.etat === 'attente' && apresPartie.places === 4 && apresPartie.code === code, 'Quitter : retour à la salle d\'attente (même code, mêmes joueurs) ; le téléphone revient au choix', apresPartie);
  await vm(() => window.vm.bob.envoyer({ t: 'quitte' })); await W(300);
  check(await tele.evaluate(() => window.__radeauSalle.places().length) === 3 && /Bobscript a quitté la partie/.test(await annonces()), 'Un téléphone qui quitte libère sa place');
  await tele.keyboard.press('Escape'); // Retour
  await tele.locator('.r3d-ecran-titre').waitFor();
  await tel.locator('.mnt[data-ecran="ferme"]').waitFor({ timeout: 3000 });
  check(await vm(() => !!window.vm.chloe.dernier('adieu')) && await tele.evaluate(() => !window.__radeauSalle), 'Retour : salle fermée, les téléphones sont prévenus');

  // ---------- Échec de connexion → clavier ou manette, comme avant ----------
  await tele.evaluate(() => { window.__radeauTransport = 'panne'; });
  await tele.keyboard.press('ArrowDown'); await tele.keyboard.press('Enter');
  await tele.locator('.r3d-ecran-salle.echec').waitFor({ timeout: 3000 });
  const echec = await tele.evaluate(() => ({ info: document.querySelector('.r3d-salle-info').textContent, focus: document.activeElement.textContent.trim(),
    clavier: [...document.querySelectorAll('.r3d-salle-boutons .r3d-bouton')].filter((b) => !b.hidden).map((b) => b.textContent.trim()) }));
  check(/Connexion impossible/.test(echec.info) && echec.focus === 'Réessayer' && echec.clavier.includes('Jouer au clavier ou à la manette'), 'Échec de connexion : Réessayer ou jouer au clavier / à la manette', echec);
  await tele.keyboard.press('ArrowRight'); await tele.keyboard.press('Enter');
  await tele.locator('.r3d-ecran-nombre').waitFor({ timeout: 3000 });
  check(true, '« Jouer au clavier ou à la manette » → choix du nombre de joueurs');

  // ---------- Page manette : première connexion ratée (SPEC.md §46) ----------
  const tel2 = await ctx.newPage();
  errTel.push(...collectErrors(tel2));
  await tel2.setViewportSize({ width: 844, height: 390 });
  await tel2.goto('http://app.test/#/manette');
  await tel2.locator('.mnt-code').waitFor();
  // Tous les écrans montrés par la page, dans l'ordre (pour vérifier qu'aucun « Liaison perdue » n'apparaît trop tôt).
  await tel2.evaluate(() => {
    window.__ecrans = [];
    const m = document.querySelector('.mnt'), note = () => { const e = m.dataset.ecran; if (window.__ecrans[window.__ecrans.length - 1] !== e) window.__ecrans.push(e); };
    note(); new MutationObserver(note).observe(m, { attributes: true, attributeFilter: ['data-ecran'] });
  });
  const ecrans = () => tel2.evaluate(() => window.__ecrans.slice());
  const echecTel = () => tel2.evaluate(() => { const m = document.querySelector('.mnt'); return m.dataset.ecran === 'echec' && { cause: m.dataset.cause, txt: m.innerText,
    boutons: [...m.querySelectorAll('.mnt-corps button')].map((b) => b.textContent.trim()) }; });
  // a) Code inconnu : « Code introuvable » et un conseil.
  await tel2.locator('.mnt-code').fill('zzzz');
  await tel2.locator('.mnt-code').press('Enter');
  const inconnu = await attendre(echecTel, 6000);
  check(inconnu && inconnu.cause === 'introuvable' && /Code introuvable/.test(inconnu.txt) && /Aucune télé n'a ouvert la salle ZZZZ/.test(inconnu.txt) && /Vérifie le code/.test(inconnu.txt)
    && inconnu.boutons.join('|') === 'Réessayer|Nouvelle connexion|Changer de code', 'Code inconnu : « Code introuvable », conseil, Réessayer / Nouvelle connexion / Changer de code', inconnu);
  // Fausses télés (BroadcastChannel, comme le transport « canal ») : BBBB ne répond jamais au salut ; CCCC accueille chaque
  // identité une seule fois, puis se tait (liaison qui se perd APRÈS avoir été établie).
  await vm(() => {
    window.fausses = { saluts: [] };
    for (const [code, mode] of [['BBBB', 'muette'], ['CCCC', 'une-fois']]) {
      const bc = new BroadcastChannel('ambiance-radeau-' + code), vus = new Set();
      bc.onmessage = ({ data: m }) => {
        if (!m || m.vers !== 'tele') return;
        if (m.type === 'ouvre') bc.postMessage({ vers: m.de, type: 'accepte' });
        else if (m.type === 'msg') {
          const x = JSON.parse(m.t);
          if (x.t !== 'salut') return;
          window.fausses.saluts.push(code + ':' + x.id);
          if (mode === 'une-fois' && !vus.has(x.id)) { vus.add(x.id); bc.postMessage({ vers: m.de, type: 'msg', t: JSON.stringify({ t: 'bienvenue', a: 0, nom: '', libres: [0, 1, 2, 3], etat: 'attente' }) }); }
        }
      };
    }
  });
  await tel2.evaluate(async () => { const { CONFIG } = await import('/js/radeau/config.js'); CONFIG.manettes.connexion = 3; }); // délai réduit pour l'essai
  // b) Télé trouvée mais qui ne répond pas : « La télé ne répond pas » au bout du délai, jamais « Liaison perdue ».
  await tel2.locator('.mnt-corps button', { hasText: 'Changer de code' }).click();
  await tel2.locator('.mnt-code').fill('BBBB');
  const t0 = Date.now();
  await tel2.locator('.mnt-code').press('Enter');
  const muette = await attendre(echecTel, 8000);
  const duree = (Date.now() - t0) / 1000;
  const vus1 = await ecrans();
  check(muette && muette.cause === 'injoignable' && /La télé ne répond pas/.test(muette.txt) && /Jouer avec des téléphones/.test(muette.txt) && duree >= 2.5 && duree < 6,
    'Télé qui ne répond pas : « La télé ne répond pas » + conseil au bout du délai (réglé à 3 s ici, 15 s en vrai)', { cause: muette && muette.cause, duree });
  check(!vus1.includes('reconnexion') && vus1.join('>').includes('connexion>echec'), 'Première connexion : « Connexion à la télé… » puis l\'échec, jamais « Liaison perdue »', vus1);
  // c) Vraie liaison (accueilli), puis la télé se tait : « Liaison perdue » ; « Nouvelle connexion » efface l'identité.
  await tel2.locator('.mnt-corps button', { hasText: 'Changer de code' }).click();
  await tel2.locator('.mnt-code').fill('CCCC');
  await tel2.locator('.mnt-code').press('Enter');
  await tel2.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 4000 });
  const perdue = await attendre(() => tel2.evaluate(() => document.querySelector('.mnt').dataset.ecran === 'reconnexion' && document.querySelector('.mnt').innerText), 8000);
  check(/Liaison perdue/.test(perdue || '') && /Ta place est gardée 30 s/.test(perdue || ''), 'Après une vraie liaison : silence de la télé → « Liaison perdue », reconnexion', perdue);
  const id1 = await tel2.evaluate(() => sessionStorage.getItem('radeau:manette:id'));
  await tel2.locator('.mnt-corps button', { hasText: 'Nouvelle connexion' }).click();
  await tel2.locator('.mnt[data-ecran="choix"]').waitFor({ timeout: 4000 });
  const id2 = await tel2.evaluate(() => sessionStorage.getItem('radeau:manette:id'));
  const saluts = await vm(() => window.fausses.saluts.filter((x) => x.startsWith('CCCC')));
  check(id1 && id2 && id1 !== id2 && saluts[saluts.length - 1] === 'CCCC:' + id2, '« Nouvelle connexion » : identité effacée, nouvelle identité envoyée, accueilli comme un nouveau', { id1, id2, saluts });

  const erreurs = [...errTele, ...errTel].filter((e) => !/favicon|404|Failed to load resource/.test(e));
  check(!erreurs.length, 'Aucune erreur dans les pages', erreurs);
  await browser.close();
});
