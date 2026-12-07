// Jeu du radeau : l'interface par-dessus la 3D, et la lecture des commandes des joueurs.
// - Commandes (règles validées, SPEC.md §15 à §17) : pour chaque joueur, un joystick (gauche / droite = glisser le long du
//   bord) et un seul gros bouton (péter, à maintenir). Sources, additionnées pour chaque joueur :
//     · une manette par joueur (Gamepad API, dans l'ordre où elles sont branchées : manette 1 = joueur 1…) : joystick
//       gauche et croix directionnelle (les deux font glisser) ;
//     · le clavier (touches de config.commandes.clavier : J1 A/D + Espace, J2 flèches + Entrée, J3 F/H + G, J4 J/L + K) ;
//     · l'écran tactile : le joystick et le gros bouton à l'écran pilotent le joueur 1.
// - Pause (SPEC.md §27) : touche Échap ou bouton Start d'une manette → onPause() (le bouton à l'écran est dans hud.js).
// - Retour au dernier point de passage : touche R (config.parcours.retour.touche) → onRetour() (bouton tactile : hud.js).
// - Outils de réglage, cachés par défaut (adresse avec ?debug=1) : panneau de mesures, curseurs de calibration (puissance
//   des pets, vitesse du courant, période du pendule, résistance de l'eau : SPEC.md §34 et §35) et bouton « Relâcher le radeau ».
// Aucune jauge à l'écran : la jauge de gaz est sur chaque personnage (ses fesses rougissent).
import { h, setText } from '../ui.js';
import { touchesJoueurs, cle } from './menus.js';

export function creerInterface(conteneur, { cfg, nbJoueurs = 1, onLacher, points = [], onAllerAuPoint = () => {}, onPause = () => {}, onRetour = () => {}, debug = false, externe = null }) {
  const vide = () => ({ x: 0, pete: false });
  const toucher = vide(), manettes = Array.from({ length: nbJoueurs }, vide), clavier = Array.from({ length: nbJoueurs }, vide);
  const lu = Array.from({ length: nbJoueurs }, vide);

  // ---------- Outils de réglage (?debug=1) ----------
  const lignes = {};
  const ligne = (cle, nom) => { const v = h('b'); lignes[cle] = v; return h('div', { class: 'r3d-ligne' }, h('span', null, nom), v); };
  // Compteur d'images par seconde (en grand, en haut du panneau) et mode d'affichage (normal / allégé).
  const fpsNombre = h('b', null, '…'), fpsMode = h('span');
  const compteur = h('div', { class: 'r3d-fps' }, h('div', null, fpsNombre, h('small', null, ' images/s')), fpsMode);
  const panneau = h('div', { class: 'r3d-panneau', 'aria-live': 'off' }, compteur,
    ligne('etat', 'Radeau'), ligne('hauteur', 'Fond / eau'), ligne('vitesse', 'Vitesse verticale'), ligne('glisse', 'Vitesse sur l\'eau'),
    ligne('tourne', 'Rotation'), ligne('penche', 'Inclinaison'), ligne('pas', 'Pas physiques/s'), ligne('resolution', 'Résolution'));
  const relacher = h('button', { class: 'btn btn-soft btn-sm r3d-lacher', onclick: () => onLacher() }, 'Relâcher le radeau');
  // Curseurs de calibration (SPEC.md §34) : ils changent la config EN DIRECT, en pleine partie ; la valeur est affichée à
  // côté, pour la noter puis l'écrire dans config.js. Rien n'est gardé : la page rechargée reprend les valeurs de config.js.
  const curseur = (nom, min, max, pas, lire, ecrire, texte) => {
    const val = h('b');
    const montrer = () => setText(val, texte(lire()));
    const champ = h('input', { type: 'range', min, max, step: pas, 'aria-label': nom, value: lire(),
      oninput: (e) => { ecrire(Number(e.target.value)); montrer(); },
      onchange: (e) => e.target.blur() }); // rendre les flèches du clavier au jeu (joueur 2)
    montrer();
    return h('label', { class: 'r3d-curseur' }, h('span', null, nom), val, champ);
  };
  const curseurs = h('div', { class: 'r3d-curseurs' },
    curseur('Puissance des pets', 0.5, 3, 0.05, () => cfg.pets.puissance, (v) => { cfg.pets.puissance = v; }, (v) => `× ${v.toFixed(2)}`),
    curseur('Vitesse du courant', 0, 8, 0.1, () => cfg.eau.courant.vitesse, (v) => { cfg.eau.courant.vitesse = v; }, (v) => `${v.toFixed(1)} m/s`),
    curseur('Période du pendule', 3, 16, 0.5, () => cfg.obstacles.pendule.periode, (v) => { cfg.obstacles.pendule.periode = v; }, (v) => `${v.toFixed(1)} s`),
    // Résistance de l'eau (SPEC.md §35) : multiplie le freinage du radeau par l'eau (glisse et rotation) ; 1 = celui d'avant.
    curseur('Résistance de l\'eau', 0.2, 1.5, 0.05, () => cfg.eau.resistance, (v) => { cfg.eau.resistance = v; }, (v) => {
      const pc = Math.round((v - 1) * 100);
      return `× ${v.toFixed(2)}${pc ? ` (${pc > 0 ? '+' : '−'}${Math.abs(pc)} %)` : ''}`;
    }),
    // Distance de la caméra (SPEC.md §36) : du radeau à la caméra ; plus petit = zoom plus serré.
    curseur('Distance de la caméra', 4, 14, 0.1, () => cfg.camera.distance, (v) => { cfg.camera.distance = v; }, (v) => `${v.toFixed(1)} m`));
  // Commencer à un point de passage (outil de test, ?debug=1) : le radeau est posé à ce point comme après un « retour au
  // dernier point » (sans compter de mort) ; les points d'avant comptent comme passés. Chrono et morts inchangés.
  const choixPoint = h('select', { 'aria-label': 'Commencer au point', onchange: (e) => { onAllerAuPoint(Number(e.target.value)); e.target.blur(); } },
    h('option', { value: 0 }, 'Départ'), ...points.map((nom, i) => h('option', { value: i + 1 }, nom.replace(/^point/, 'Point'))));
  curseurs.append(h('label', { class: 'r3d-curseur' }, h('span', null, 'Commencer au point'), choixPoint));
  panneau.append(curseurs);

  // ---------- Écran tactile (joueur 1) : joystick qui ne bouge qu'à l'horizontale, gros bouton maintenu ----------
  const bouton = h('div', { class: 'r3d-knob' });
  const joystick = h('div', { class: 'r3d-stick', role: 'application', 'aria-label': 'Joystick du joueur 1 : glisser le long du bord du radeau, à gauche ou à droite' }, bouton);
  const R = 46;
  let doigt = null;
  function pousseJoystick(e) {
    const r = joystick.getBoundingClientRect();
    const dx = Math.max(-R, Math.min(R, e.clientX - (r.left + r.width / 2)));
    bouton.style.transform = `translateX(${dx}px)`;
    toucher.x = dx / R;
  }
  function lacheJoystick() { doigt = null; bouton.style.transform = ''; toucher.x = 0; joystick.classList.remove('on'); }
  joystick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (doigt != null) return;
    doigt = e.pointerId;
    try { joystick.setPointerCapture(e.pointerId); } catch { /* */ }
    joystick.classList.add('on');
    pousseJoystick(e);
  });
  joystick.addEventListener('pointermove', (e) => { if (e.pointerId === doigt) pousseJoystick(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(ev, (e) => { if (e.pointerId === doigt) lacheJoystick(); });

  const pet = h('button', { class: 'r3d-pet', 'aria-label': 'Péter (joueur 1, maintenir)' }, h('span', null, '💨'), h('b', null, 'Péter'));
  let doigtPet = null;
  const appui = (v) => { toucher.pete = v; pet.classList.toggle('on', v); };
  pet.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (doigtPet != null) return;
    doigtPet = e.pointerId;
    try { pet.setPointerCapture(e.pointerId); } catch { /* */ }
    appui(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pet.addEventListener(ev, (e) => { if (e.pointerId === doigtPet) { doigtPet = null; appui(false); } });
  pet.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- Clavier de secours : des touches par joueur (config.commandes.clavier) ----------
  const touches = touchesJoueurs(cfg, nbJoueurs).slice(0, nbJoueurs); // télé à un joueur : flèches + OK aussi (SPEC.md §44)
  const enfoncees = new Set();
  const nom = cle;
  const correspond = (liste, e) => liste.some((t) => t === nom(e) || t === e.code);
  const clavierTouche = (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { if (e.type === 'keydown' && !e.repeat) { e.preventDefault(); onPause(); } return; }
    if (nom(e) === (cfg.parcours.retour.touche || 'r') && !e.ctrlKey && !e.metaKey && !e.altKey) { if (e.type === 'keydown' && !e.repeat) { e.preventDefault(); onRetour(); } return; }
    const k = touches.findIndex((t) => correspond(t.gauche, e) || correspond(t.droite, e) || correspond(t.pet, e));
    if (k < 0) return;
    e.preventDefault();
    const id = nom(e) + '|' + e.code;
    if (e.type === 'keydown') enfoncees.add(id); else enfoncees.delete(id);
    // On recalcule les commandes de tous les joueurs à partir des touches enfoncées.
    const tenue = (liste) => [...enfoncees].some((x) => { const [n, c] = x.split('|'); return liste.includes(n) || liste.includes(c); });
    touches.forEach((t, i) => {
      clavier[i].x = (tenue(t.droite) ? 1 : 0) - (tenue(t.gauche) ? 1 : 0);
      clavier[i].pete = tenue(t.pet);
    });
  };
  document.addEventListener('keydown', clavierTouche);
  document.addEventListener('keyup', clavierTouche);
  // Fenêtre quittée ou page cachée : plus rien d'enfoncé (sinon une touche relâchée ailleurs resterait « tenue » et
  // empêcherait d'aller dans l'autre sens : D bloqué = Q ne fait plus rien).
  const oublie = () => { enfoncees.clear(); clavier.forEach((c) => { c.x = 0; c.pete = false; }); };
  const cachee = () => { if (document.hidden) oublie(); };
  window.addEventListener('blur', oublie);
  document.addEventListener('visibilitychange', cachee);

  // ---------- Manettes (Gamepad API) : une par joueur, dans l'ordre où elles sont branchées ----------
  const start = []; // bouton Start de chaque manette à la lecture précédente (pause quand on vient de l'enfoncer)
  // Joystick d'une manette compté seulement après l'avoir vu une fois au repos (au milieu) : un appareil reconnu comme
  // manette dont l'axe reste bloqué d'un côté (souris, volant, manette mal reconnue) pousserait sinon le joueur en
  // permanence, et l'autre sens ne marcherait plus (le clavier et le joystick à l'écran s'additionnent à la manette).
  const auRepos = new Map(); // manette (nom → index) → axe déjà vu au repos
  // Lues à chaque image sans rien créer (SPEC.md §44) : liste et fonctions réutilisées.
  const pads = [];
  const enfonce = (p, n) => { const b = p.buttons[n]; return !!(b && (b.pressed || b.value > 0.5)); };
  function lireManettes() {
    pads.length = 0;
    const liste = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : null;
    if (liste) for (let k = 0; k < liste.length; k++) { const p = liste[k]; if (p && p.connected !== false) pads.push(p); }
    const m = cfg.commandes.manette;
    for (let k = 0; k < pads.length; k++) {
      const appui = enfonce(pads[k], m.boutonPause);
      if (appui && start[k] === false) onPause();
      start[k] = appui;
    }
    for (let i = 0; i < manettes.length; i++) {
      const c = manettes[i], p = pads[i];
      if (!p) { c.x = 0; c.pete = false; continue; }
      const x = p.axes[m.axe] || 0;
      let repos = auRepos.get(p.id); // manette (nom, puis index) → axe déjà vu au repos
      if (!repos) auRepos.set(p.id, (repos = []));
      if (Math.abs(x) <= m.zoneMorte) repos[p.index] = true;
      const croix = (enfonce(p, m.croix.droite) ? 1 : 0) - (enfonce(p, m.croix.gauche) ? 1 : 0); // croix directionnelle, en plus
      c.x = Math.max(-1, Math.min(1, (Math.abs(x) > m.zoneMorte && repos[p.index] ? x : 0) + croix));
      c.pete = enfonce(p, m.boutonPet);
    }
  }

  conteneur.append(joystick, pet);
  if (debug) conteneur.append(panneau, relacher);
  const vu = {};
  return {
    /**
     * Commandes du joueur i (0 = joueur 1), toutes sources additionnées : { x (-1…1), pete }. externe(i) = son
     * téléphone-manette (SPEC.md §45), qui s'ajoute au clavier et aux manettes branchées.
     */
    lire(i) {
      const o = lu[i], t = i === 0 ? toucher : null, e = externe ? externe(i) : null;
      o.x = Math.max(-1, Math.min(1, (manettes[i] ? manettes[i].x : 0) + (clavier[i] ? clavier[i].x : 0) + (t ? t.x : 0) + (e ? e.x : 0)));
      o.pete = !!((manettes[i] && manettes[i].pete) || (clavier[i] && clavier[i].pete) || (t && t.pete) || (e && e.pete));
      return o;
    },
    lireManettes,
    /** Met à jour une mesure du panneau (seulement si le texte change : rien n'est redessiné pour rien). */
    montre(cle, texte) { if (vu[cle] !== texte) { vu[cle] = texte; setText(lignes[cle], texte); } },
    /** Compteur d'images par seconde et mode d'affichage (outils de réglage). */
    compteur(images, mode) {
      if (vu.fps !== images) { vu.fps = images; setText(fpsNombre, images); }
      if (vu.mode !== mode) { vu.mode = mode; setText(fpsMode, mode); }
    },
    liberer() {
      document.removeEventListener('keydown', clavierTouche);
      document.removeEventListener('keyup', clavierTouche);
      window.removeEventListener('blur', oublie);
      document.removeEventListener('visibilitychange', cachee);
      panneau.remove(); relacher.remove(); joystick.remove(); pet.remove();
    },
  };
}
