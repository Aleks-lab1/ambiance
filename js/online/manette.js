// Manette plein écran des jeux du TV Mode, façon jeu mobile (« comme Brawl Stars », demande de l'utilisateur) : on joue
// en regardant la télé, sans avoir à regarder le téléphone. Le téléphone couché n'a que deux grandes zones :
// - moitié gauche = joystick : il apparaît là où le pouce se pose (n'importe où dans la moitié), la boule ne part qu'à
//   gauche ou à droite (seul le côté compte), le joystick suit le pouce de haut en bas, et de côté quand il va trop loin ;
//   au lâcher, il revient à sa place (en bas à gauche) ;
// - moitié droite = un gros bouton rond qu'on maintient : toute la moitié répond, pas besoin de viser.
// Paysage seulement : à la verticale, « Tourne ton téléphone » couvre tout et les commandes sont relâchées. La manette
// couvre tout l'écran (barre du salon cachée, page qui ne défile plus) ; plein écran au premier toucher (le navigateur
// ne l'accorde que pendant un toucher) et paysage verrouillé quand le téléphone est en plein écran (Android).
// Clavier (ordinateur) : flèches ou A / D (Q d'un AZERTY) pour glisser, Espace pour le bouton ; touches écrites au-dessus
// des commandes quand on a une souris (CSS `pointer: fine`).
//   const m = manette(g, { bouton: { ic: '💨', texte: 'Péter', aria: 'Péter (maintenir)' }, onX, onBouton, peutJouer, fond });
//   root.append(m.el); m.montrer(true); m.infos.replaceChildren(…); m.message('Éclaté !', 'bad'); m.destroy();
// fond (facultatif) : élément posé derrière les commandes, sur tout l'écran (La course des radeaux en ligne : la course,
// dessinée sur le téléphone quand il n'y a pas de télé) ; il ne reçoit aucun toucher.
// Joystick en 2D (La conquête) : option `deuxD: true` + `onXY(x, y)` (-1…1 sur chaque axe, y vers le bas) ; la boule va
// dans toutes les directions, clavier : flèches, ZQSD ou WASD. Sans `bouton` (null), le joystick a tout l'écran (il
// apparaît sous le pouce, au repos en bas à gauche couché, en bas au milieu debout). `libre: true` : debout ou couché, pas de « Tourne ton téléphone ».
// `raccourcis: true` (Slither.io, La conquête) : sur ordinateur, Échap ouvre le menu de la partie, F = plein écran, M = sons
// (js/online/raccourcis.js) ; le bouton « ⋯ » dit « Échap ».
import { h, setText } from '../ui.js';
import { buzz } from '../sfx.js';
import { raccourcisPC } from './raccourcis.js';
import { niveauPing, texteMs } from './ping.js';

const ZONE_MORTE = 0.06; // part de la course de la boule sans effet, au milieu (petite : le joystick apparaît sous le pouce)
// Réponse progressive : juste après la zone morte, l'animal glisse déjà un peu (MINI), puis de plus en plus vite
// jusqu'au bord (courbe douce, GAMMA > 1 : plus de précision pour les petits gestes). Envoyé par pas de 0,02.
const MINI = 0.08;
const GAMMA = 1.2;
const COURSE = 0.36;     // course de la boule de chaque côté, en part du diamètre du joystick
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function manette(g, o) {
  const deuxD = !!o.deuxD, sansBouton = !o.bouton, libre = !!o.libre;
  const boule = h('i', { class: 'mt-boule' });
  // Sur ordinateur (souris), les touches du clavier sont écrites au-dessus des commandes (CSS : pointer: fine).
  const base = h('div', { class: 'mt-base' }, boule, h('span', { class: 'mt-touches', 'aria-hidden': 'true' },
    ...(deuxD ? [h('kbd', { class: 'mt-k-h' }, '↑'), h('kbd', null, '←'), h('kbd', null, '↓'), h('kbd', null, '→')] : [h('kbd', null, '←'), h('kbd', null, '→')])));
  const gauche = h('div', { class: 'mt-gauche', role: 'application', 'aria-label': o.aideStick || 'Joystick : glisse le pouce à gauche ou à droite' }, base);
  const texte = h('b', { class: 'mt-bouton-t' }, sansBouton ? '' : o.bouton.texte);
  const bouton = h('div', { class: 'mt-bouton' + (sansBouton ? ' hidden' : '') }, h('span', { class: 'mt-bouton-ic' }, sansBouton ? '' : o.bouton.ic), texte,
    h('span', { class: 'mt-touches', 'aria-hidden': 'true' }, h('kbd', null, 'Espace')));
  const droite = h('div', { class: 'mt-droite' + (sansBouton ? ' hidden' : ''), role: 'button', 'aria-label': sansBouton ? 'Bouton' : o.bouton.aria || o.bouton.texte }, bouton);
  const infos = h('div', { class: 'mt-infos' });
  const menu = h('button', { class: 'mt-rond mt-menu', 'aria-label': o.raccourcis ? 'Menu de la partie (Échap)' : 'Menu de la partie', title: o.raccourcis ? 'Menu de la partie (Échap)' : null, onclick: () => { relacher(); if (g.menu) g.menu(); } }, '⋯');
  // Petit point sur le ⋯ : vert = liaison directe avec l'hôte, orange = par le relais (la barre du salon, qui le montre, est cachée).
  const liaison = h('span', { class: 'mt-co', hidden: true, 'aria-hidden': 'true' });
  menu.append(liaison);
  // À côté du ⋯ : le temps de réponse jusqu'à l'hôte, « 45 ms » (vert, orange, rouge) ; chez l'hôte, son joueur le plus lent.
  const ping = h('span', { class: 'ping-co mt-ping', hidden: true });
  let liaisonT = 0;
  const majLiaison = () => {
    const c = g.liaison ? g.liaison() : null;
    liaison.hidden = !c;
    const ms = c && c.ms ? c.ms : 0;
    ping.hidden = !ms;
    if (ms) {
      const txt = texteMs(ms);
      if (ping.textContent !== txt) ping.textContent = txt;
      ping.dataset.niveau = niveauPing(ms);
      const titre = c.lent ? `Joueur le plus lent : ${c.lent}` : 'Temps de réponse jusqu\'à l\'hôte';
      if (ping.title !== titre) ping.title = titre;
    } else ping.removeAttribute('data-niveau');
    if (!c) { liaison.removeAttribute('data-mode'); return; }
    liaison.dataset.mode = c.mode;
    liaison.dataset.n = String(c.n || 0);
  };
  if (g.liaison) { majLiaison(); liaisonT = setInterval(majLiaison, 1500); }
  const plein = h('button', { class: 'mt-rond mt-plein hidden', 'aria-label': 'Plein écran', onclick: () => pleinEcran(true) }, '⛶');
  const centre = h('div', { class: 'mt-centre hidden' });
  const msg = h('div', { class: 'mt-msg hidden', role: 'status' });
  const aidePlein = h('small', { class: 'hidden' }, 'Touche l\'écran pour passer en plein écran.');
  const tourne = h('div', { class: 'mt-tourne' }, h('span', { class: 'mt-tourne-ic' }, '📱'), h('b', null, 'Tourne ton téléphone'),
    h('small', null, 'La manette se joue à l\'horizontale.'), aidePlein);
  if (o.fond) o.fond.classList.add('mt-fond');
  const el = h('div', { class: 'mt hidden' + (o.fond ? ' avec-fond' : '') + (deuxD ? ' mt-2d' : '') + (sansBouton ? ' sans-bouton' : '') + (libre ? ' mt-libre' : '') }, o.fond || null, gauche, droite, h('div', { class: 'mt-haut' }, menu, ping, infos, plein), h('div', { class: 'mt-milieu' }, centre, msg), tourne);

  let montre = false, ferme = false, verrou = false, essaiPlein = 0, msgT = 0, image = 0;
  let doigtG = null, doigtD = null, xStick = 0, xClavier = 0, bClavier = false, x = 0, appui = false;
  let yStick = 0, yClavier = 0, y = 0; // joystick en 2D
  const touches = new Set();
  // Joystick, en px dans sa zone : centre (cx, cy), boule (bx, by : by seulement en 2D), diamètre D, course R, repos (rx, ry).
  const S = { zl: 0, zt: 0, zw: 0, zh: 0, D: 0, R: 0, cx: 0, cy: 0, bx: 0, by: 0, rx: 0, ry: 0 };
  // Manette « libre » : debout ou couché, jamais de « Tourne ton téléphone ».
  const portrait = !libre && typeof matchMedia === 'function' ? matchMedia('(orientation: portrait)') : { matches: false };
  const peutPlein = () => !!document.documentElement.requestFullscreen && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const actif = () => montre && !ferme && !portrait.matches && (!o.peutJouer || o.peutJouer());

  // ---------- Joystick (moitié gauche) ----------
  function mesurer() {
    const r = gauche.getBoundingClientRect();
    S.zl = r.left; S.zt = r.top; S.zw = r.width; S.zh = r.height;
    S.D = base.offsetWidth || 140; S.R = S.D * COURSE;
    // Repos : en bas à gauche, là où le pouce se pose (comme dans les jeux mobiles) ; sans bouton : en bas à gauche de
    // tout l'écran s'il est couché, en bas au milieu s'il est debout (le joystick a tout l'écran).
    S.rx = clamp(S.zw * (sansBouton ? (S.zw > S.zh * 1.2 ? 0.16 : 0.5) : 0.42), S.D / 2 + 8, Math.max(S.D / 2 + 8, S.zw - S.D / 2 - 8));
    S.ry = Math.max(S.D / 2 + 8, S.zh - S.D / 2 - Math.max(14, S.zh * 0.11));
  }
  function borner() { // le joystick reste entier dans sa zone
    const m = S.D / 2 + 4;
    S.cx = clamp(S.cx, m, Math.max(m, S.zw - m)); S.cy = clamp(S.cy, m, Math.max(m, S.zh - m));
  }
  function dessiner() {
    image = 0;
    base.style.transform = `translate3d(${S.cx - S.D / 2}px, ${S.cy - S.D / 2}px, 0)`;
    boule.style.transform = `translate3d(${S.bx}px, ${S.by}px, 0)`;
  }
  const demanderImage = () => { if (!image) image = requestAnimationFrame(dessiner); };
  function repos() { S.cx = S.rx; S.cy = S.ry; S.bx = 0; S.by = 0; dessiner(); }
  // Joystick en 2D : la boule va dans toutes les directions (dans le cercle) ; trop loin, le joystick suit le pouce.
  function suivre2(X, Y) {
    let dx = X - S.cx, dy = Y - S.cy, d = Math.hypot(dx, dy);
    if (d > S.R) { S.cx = X - dx / d * S.R; S.cy = Y - dy / d * S.R; borner(); dx = X - S.cx; dy = Y - S.cy; d = Math.hypot(dx, dy); }
    if (d > S.R) { dx *= S.R / d; dy *= S.R / d; d = S.R; }
    S.bx = dx; S.by = dy;
    demanderImage();
    const m = d / S.R;
    if (m <= ZONE_MORTE) { xStick = 0; yStick = 0; }
    else {
      const r = Math.min(1, (m - ZONE_MORTE) / (1 - ZONE_MORTE)), f = (MINI + (1 - MINI) * r ** GAMMA) / d;
      xStick = Math.round(dx * f * 50) / 50; yStick = Math.round(dy * f * 50) / 50;
    }
    majX();
  }
  function suivre(X, Y) {
    if (deuxD) { suivre2(X, Y); return; }
    S.cy = Y; // il suit le pouce de haut en bas : seul le côté compte
    if (X - S.cx > S.R) S.cx = X - S.R; else if (X - S.cx < -S.R) S.cx = X + S.R; // trop loin : il suit le pouce
    borner();
    S.bx = clamp(X - S.cx, -S.R, S.R);
    demanderImage();
    const m = Math.abs(S.bx) / S.R;
    const r = Math.min(1, (m - ZONE_MORTE) / (1 - ZONE_MORTE));
    xStick = m <= ZONE_MORTE ? 0 : Math.sign(S.bx) * Math.round((MINI + (1 - MINI) * r ** GAMMA) * 50) / 50;
    majX();
  }
  gauche.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (doigtG != null) return;
    doigtG = e.pointerId;
    try { gauche.setPointerCapture(e.pointerId); } catch { /* */ }
    mesurer();
    gauche.classList.remove('revient'); gauche.classList.add('actif');
    S.cx = e.clientX - S.zl; S.cy = e.clientY - S.zt; borner(); // il apparaît sous le pouce
    suivre(S.cx, S.cy);
    dessiner();
  });
  gauche.addEventListener('pointermove', (e) => {
    if (e.pointerId !== doigtG) return;
    e.preventDefault();
    suivre(e.clientX - S.zl, e.clientY - S.zt);
  });
  const lacherG = (e) => {
    if (e.pointerId !== doigtG) return;
    doigtG = null; xStick = 0; yStick = 0;
    gauche.classList.remove('actif'); gauche.classList.add('revient');
    majX(); repos();
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) gauche.addEventListener(t, lacherG);

  // ---------- Bouton (toute la moitié droite) ----------
  droite.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (doigtD != null) return;
    doigtD = e.pointerId;
    try { droite.setPointerCapture(e.pointerId); } catch { /* */ }
    majB();
  });
  const lacherD = (e) => { if (e.pointerId !== doigtD) return; doigtD = null; majB(); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) droite.addEventListener(t, lacherD);
  for (const z of [gauche, droite, tourne]) z.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- Commandes envoyées au jeu ----------
  let tic = 0;
  function majX() {
    if (deuxD) {
      const vx = actif() ? (doigtG != null ? xStick : xClavier) : 0, vy = actif() ? (doigtG != null ? yStick : yClavier) : 0;
      if (vx === x && vy === y) return;
      if ((vx || vy) && !(x || y) && performance.now() - tic > 120) { tic = performance.now(); buzz(8); }
      x = vx; y = vy;
      if (o.onXY) o.onXY(x, y);
      return;
    }
    const v = actif() ? (doigtG != null ? xStick : xClavier) : 0;
    if (v === x) return;
    // Petit tic dans la main quand la glisse commence ou change de côté : on sent la commande sans regarder.
    if (v && Math.sign(v) !== Math.sign(x) && performance.now() - tic > 120) { tic = performance.now(); buzz(8); }
    x = v; o.onX(x);
  }
  function majB() {
    const tenu = doigtD != null || bClavier;
    bouton.classList.toggle('appui', tenu);
    const v = actif() && tenu;
    if (v === appui) return;
    appui = v; if (o.onBouton) o.onBouton(v);
  }
  function relacher() {
    if (doigtG != null) { try { gauche.releasePointerCapture(doigtG); } catch { /* */ } }
    doigtG = null; doigtD = null; xStick = 0; xClavier = 0; yStick = 0; yClavier = 0; bClavier = false; touches.clear();
    gauche.classList.remove('actif');
    if (montre && S.D) repos();
    majX(); majB();
  }

  // Clavier (ordinateur) : flèches ou A / D (Q sur un AZERTY), Espace. En 2D : flèches, ZQSD (codes W A S D) ou WASD.
  const KX = deuxD ? { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 } : { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyQ: -1, KeyD: 1 };
  const KY = deuxD ? { ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1 } : {};
  function onKey(e) {
    if (!montre || ferme) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const bas = e.type === 'keydown';
    if ((e.code === 'Space' || e.key === ' ') && !sansBouton) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      if (bas && e.repeat) return;
      bClavier = bas; majB(); return;
    }
    if (KX[e.code] == null && KY[e.code] == null) return;
    e.preventDefault();
    if (bas) touches.add(e.code); else touches.delete(e.code);
    let v = 0, vy = 0; for (const k of touches) { v += KX[k] || 0; vy += KY[k] || 0; }
    xClavier = clamp(v, -1, 1); yClavier = clamp(vy, -1, 1);
    if (xClavier && yClavier) { xClavier *= Math.SQRT1_2; yClavier *= Math.SQRT1_2; }
    majX();
    if (doigtG == null && S.D) { // la boule suit les flèches, comme si on la poussait
      S.bx = xClavier * S.R; S.by = yClavier * S.R; gauche.classList.toggle('actif', !!(xClavier || yClavier)); gauche.classList.add('revient'); demanderImage();
    }
  }
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  // Échap (menu), F (plein écran), M (sons) : seulement quand la manette est à l'écran. `relacher()` avant le menu, comme le bouton « ⋯ ».
  const raccourcis = o.raccourcis ? raccourcisPC({ menu: () => { relacher(); if (g.menu) g.menu(); } }, { actif: () => montre && !ferme }) : null;
  const perdu = () => relacher();
  window.addEventListener('blur', perdu);
  const cachee = () => { if (document.visibilityState !== 'visible') relacher(); };
  document.addEventListener('visibilitychange', cachee);

  // ---------- Plein écran, paysage ----------
  function verrouiller() {
    if (libre || !montre || ferme || !document.fullscreenElement || !screen.orientation || !screen.orientation.lock) return;
    try { screen.orientation.lock('landscape').then(() => { verrou = true; }, () => { /* refusé : « Tourne ton téléphone » suffit */ }); } catch { /* */ }
  }
  function deverrouiller() {
    if (!verrou) return;
    verrou = false;
    try { screen.orientation.unlock(); } catch { /* */ }
  }
  function majPlein() {
    const sans = montre && peutPlein() && !document.fullscreenElement;
    plein.classList.toggle('hidden', !sans);
    aidePlein.classList.toggle('hidden', !sans);
  }
  /** Demande le plein écran (seulement pendant un toucher : le navigateur le refuse sinon), puis verrouille le paysage. */
  function pleinEcran(force = false) {
    if (!montre || ferme || !peutPlein()) return;
    if (document.fullscreenElement) { verrouiller(); return; }
    const t = performance.now();
    if (!force && t - essaiPlein < 1500) return; // pas à chaque toucher si le navigateur refuse
    essaiPlein = t;
    let p;
    try { p = g.pleinEcran ? g.pleinEcran() : document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return; }
    Promise.resolve(p).then(verrouiller, () => {});
  }
  // Au lâcher d'un doigt : pour les navigateurs, le lâcher compte toujours comme un geste de l'utilisateur (l'appui pas toujours).
  el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') pleinEcran(); }, true);
  const surPlein = () => { majPlein(); if (document.fullscreenElement) verrouiller(); else verrou = false; };
  document.addEventListener('fullscreenchange', surPlein);

  // L'écran tourne ou change de taille (plein écran, barres du navigateur) : à la verticale tout est relâché ; sinon le
  // joystick est remesuré (remis au repos s'il n'est pas tenu), rien n'est relâché.
  function retaille() {
    if (!montre) return;
    if (portrait.matches) { relacher(); return; }
    mesurer();
    if (doigtG == null) repos(); else { borner(); demanderImage(); }
  }
  window.addEventListener('resize', retaille);

  return {
    el, infos, bouton,
    /** La manette couvre l'écran (oui) ou disparaît (non : tout est relâché, le paysage n'est plus imposé). */
    montrer(oui) {
      oui = !!oui;
      if (oui === montre || ferme) return;
      montre = oui;
      el.classList.toggle('hidden', !oui);
      document.documentElement.classList.toggle('manette-on', oui);
      majPlein();
      if (oui) { verrouiller(); mesurer(); repos(); requestAnimationFrame(() => { if (montre && doigtG == null) { mesurer(); repos(); } }); }
      else { relacher(); deverrouiller(); clearTimeout(msgT); msg.classList.add('hidden'); }
    },
    /** État affiché : '' (on joue), 'attente' (bouton grisé), 'fini' (commandes pâlies). */
    etat(nom) { if ((el.dataset.etat || '') !== (nom || '')) el.dataset.etat = nom || ''; },
    /** Texte qui reste au milieu (null = aucun). */
    centre(t) { centre.classList.toggle('hidden', !t); if (t && centre.dataset.t !== t) { centre.dataset.t = t; setText(centre, t); } },
    /** Grand message qui saute puis s'efface (ton : 'good', 'bad'). */
    message(t, ton = '') {
      if (!t) return;
      setText(msg, t);
      msg.className = 'mt-msg ' + ton;
      void msg.offsetWidth; // rejoue l'animation
      msg.classList.add('pop');
      clearTimeout(msgT);
      msgT = setTimeout(() => msg.classList.add('hidden'), 2600);
    },
    texteBouton(t) { if (texte.dataset.t !== t) { texte.dataset.t = t; setText(texte, t); } },
    /** À appeler quand peutJouer() change : une commande tenue part (ou s'arrête). */
    maj() { majX(); majB(); },
    relacher,
    get x() { return x; },
    get y() { return y; },
    get appui() { return appui; },
    destroy() {
      if (montre) { relacher(); deverrouiller(); document.documentElement.classList.remove('manette-on'); }
      ferme = true; montre = false;
      clearTimeout(msgT); if (image) cancelAnimationFrame(image); if (liaisonT) clearInterval(liaisonT);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKey);
      if (raccourcis) raccourcis.destroy();
      window.removeEventListener('blur', perdu);
      document.removeEventListener('visibilitychange', cachee);
      document.removeEventListener('fullscreenchange', surPlein);
      window.removeEventListener('resize', retaille);
    },
  };
}
