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
import { h, setText } from '../ui.js';
import { buzz } from '../sfx.js';

const ZONE_MORTE = 0.06; // part de la course de la boule sans effet, au milieu (petite : le joystick apparaît sous le pouce)
// Réponse progressive : juste après la zone morte, l'animal glisse déjà un peu (MINI), puis de plus en plus vite
// jusqu'au bord (courbe douce, GAMMA > 1 : plus de précision pour les petits gestes). Envoyé par pas de 0,02.
const MINI = 0.08;
const GAMMA = 1.2;
const COURSE = 0.36;     // course de la boule de chaque côté, en part du diamètre du joystick
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function manette(g, o) {
  const boule = h('i', { class: 'mt-boule' });
  // Sur ordinateur (souris), les touches du clavier sont écrites au-dessus des commandes (CSS : pointer: fine).
  const base = h('div', { class: 'mt-base' }, boule, h('span', { class: 'mt-touches', 'aria-hidden': 'true' }, h('kbd', null, '←'), h('kbd', null, '→')));
  const gauche = h('div', { class: 'mt-gauche', role: 'application', 'aria-label': o.aideStick || 'Joystick : glisse le pouce à gauche ou à droite' }, base);
  const texte = h('b', { class: 'mt-bouton-t' }, o.bouton.texte);
  const bouton = h('div', { class: 'mt-bouton' }, h('span', { class: 'mt-bouton-ic' }, o.bouton.ic), texte,
    h('span', { class: 'mt-touches', 'aria-hidden': 'true' }, h('kbd', null, 'Espace')));
  const droite = h('div', { class: 'mt-droite', role: 'button', 'aria-label': o.bouton.aria || o.bouton.texte }, bouton);
  const infos = h('div', { class: 'mt-infos' });
  const menu = h('button', { class: 'mt-rond mt-menu', 'aria-label': 'Menu de la partie', onclick: () => { relacher(); if (g.menu) g.menu(); } }, '⋯');
  const plein = h('button', { class: 'mt-rond mt-plein hidden', 'aria-label': 'Plein écran', onclick: () => pleinEcran(true) }, '⛶');
  const centre = h('div', { class: 'mt-centre hidden' });
  const msg = h('div', { class: 'mt-msg hidden', role: 'status' });
  const aidePlein = h('small', { class: 'hidden' }, 'Touche l\'écran pour passer en plein écran.');
  const tourne = h('div', { class: 'mt-tourne' }, h('span', { class: 'mt-tourne-ic' }, '📱'), h('b', null, 'Tourne ton téléphone'),
    h('small', null, 'La manette se joue à l\'horizontale.'), aidePlein);
  if (o.fond) o.fond.classList.add('mt-fond');
  const el = h('div', { class: 'mt hidden' + (o.fond ? ' avec-fond' : '') }, o.fond || null, gauche, droite, h('div', { class: 'mt-haut' }, menu, infos, plein), h('div', { class: 'mt-milieu' }, centre, msg), tourne);

  let montre = false, ferme = false, verrou = false, essaiPlein = 0, msgT = 0, image = 0;
  let doigtG = null, doigtD = null, xStick = 0, xClavier = 0, bClavier = false, x = 0, appui = false;
  const touches = new Set();
  // Joystick, en px dans sa zone : centre (cx, cy), boule (bx, à l'horizontale seulement), diamètre D, course R, repos (rx, ry).
  const S = { zl: 0, zt: 0, zw: 0, zh: 0, D: 0, R: 0, cx: 0, cy: 0, bx: 0, rx: 0, ry: 0 };
  const portrait = typeof matchMedia === 'function' ? matchMedia('(orientation: portrait)') : { matches: false };
  const peutPlein = () => !!document.documentElement.requestFullscreen && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const actif = () => montre && !ferme && !portrait.matches && (!o.peutJouer || o.peutJouer());

  // ---------- Joystick (moitié gauche) ----------
  function mesurer() {
    const r = gauche.getBoundingClientRect();
    S.zl = r.left; S.zt = r.top; S.zw = r.width; S.zh = r.height;
    S.D = base.offsetWidth || 140; S.R = S.D * COURSE;
    // Repos : en bas à gauche, là où le pouce se pose (comme dans les jeux mobiles).
    S.rx = clamp(S.zw * 0.42, S.D / 2 + 8, Math.max(S.D / 2 + 8, S.zw - S.D / 2 - 8));
    S.ry = Math.max(S.D / 2 + 8, S.zh - S.D / 2 - Math.max(14, S.zh * 0.11));
  }
  function borner() { // le joystick reste entier dans sa zone
    const m = S.D / 2 + 4;
    S.cx = clamp(S.cx, m, Math.max(m, S.zw - m)); S.cy = clamp(S.cy, m, Math.max(m, S.zh - m));
  }
  function dessiner() {
    image = 0;
    base.style.transform = `translate3d(${S.cx - S.D / 2}px, ${S.cy - S.D / 2}px, 0)`;
    boule.style.transform = `translate3d(${S.bx}px, 0, 0)`;
  }
  const demanderImage = () => { if (!image) image = requestAnimationFrame(dessiner); };
  function repos() { S.cx = S.rx; S.cy = S.ry; S.bx = 0; dessiner(); }
  function suivre(X, Y) {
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
    doigtG = null; xStick = 0;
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
    appui = v; o.onBouton(v);
  }
  function relacher() {
    if (doigtG != null) { try { gauche.releasePointerCapture(doigtG); } catch { /* */ } }
    doigtG = null; doigtD = null; xStick = 0; xClavier = 0; bClavier = false; touches.clear();
    gauche.classList.remove('actif');
    if (montre && S.D) repos();
    majX(); majB();
  }

  // Clavier (ordinateur) : flèches ou A / D (Q sur un AZERTY), Espace.
  const KX = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyQ: -1, KeyD: 1 };
  function onKey(e) {
    if (!montre || ferme) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const bas = e.type === 'keydown';
    if (e.code === 'Space' || e.key === ' ') {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      if (bas && e.repeat) return;
      bClavier = bas; majB(); return;
    }
    if (KX[e.code] == null) return;
    e.preventDefault();
    if (bas) touches.add(e.code); else touches.delete(e.code);
    let v = 0; for (const k of touches) v += KX[k];
    xClavier = clamp(v, -1, 1); majX();
    if (doigtG == null && S.D) { // la boule suit les flèches, comme si on la poussait
      S.bx = xClavier * S.R; gauche.classList.toggle('actif', !!xClavier); gauche.classList.add('revient'); demanderImage();
    }
  }
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  const perdu = () => relacher();
  window.addEventListener('blur', perdu);
  const cachee = () => { if (document.visibilityState !== 'visible') relacher(); };
  document.addEventListener('visibilitychange', cachee);

  // ---------- Plein écran, paysage ----------
  function verrouiller() {
    if (!montre || ferme || !document.fullscreenElement || !screen.orientation || !screen.orientation.lock) return;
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
    get appui() { return appui; },
    destroy() {
      if (montre) { relacher(); deverrouiller(); document.documentElement.classList.remove('manette-on'); }
      ferme = true; montre = false;
      clearTimeout(msgT); if (image) cancelAnimationFrame(image);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', perdu);
      document.removeEventListener('visibilitychange', cachee);
      document.removeEventListener('fullscreenchange', surPlein);
      window.removeEventListener('resize', retaille);
    },
  };
}
