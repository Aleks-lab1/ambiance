// Jeu du radeau : l'interface par-dessus la 3D.
// - Commandes du joueur (règles validées, SPEC.md §15 et §16) : un joystick (gauche / droite = glisser le long du bord du
//   radeau) et un seul gros bouton (péter, à maintenir). Au clavier : flèches gauche/droite ou Q/A et D, Espace = bouton.
// - Outils de réglage, cachés par défaut (adresse avec ?debug=1) : panneau de mesures et bouton « Relâcher le radeau ».
// Aucune jauge à l'écran : la jauge de gaz est sur le personnage (ses fesses rougissent).
import { h, setText } from '../ui.js';

/**
 * commande : objet partagé avec la boucle de jeu, mis à jour ici : x (joystick gauche/droite, -1…1) et pete (bouton
 * maintenu). debug : affiche aussi les outils de réglage.
 */
export function creerInterface(conteneur, { onLacher, commande, debug = false }) {
  const lignes = {};
  const ligne = (cle, nom) => { const v = h('b'); lignes[cle] = v; return h('div', { class: 'r3d-ligne' }, h('span', null, nom), v); };
  const panneau = h('div', { class: 'r3d-panneau', 'aria-live': 'off' },
    ligne('etat', 'Radeau'), ligne('hauteur', 'Fond / eau'), ligne('vitesse', 'Vitesse verticale'), ligne('glisse', 'Vitesse sur l\'eau'),
    ligne('penche', 'Inclinaison'), ligne('images', 'Images/s'), ligne('pas', 'Pas physiques/s'), ligne('resolution', 'Résolution'));
  const relacher = h('button', { class: 'btn btn-soft btn-sm r3d-lacher', onclick: () => onLacher() }, 'Relâcher le radeau');

  // ---------- Joystick : la manette suit le doigt (ou la souris), dans un cercle ----------
  const bouton = h('div', { class: 'r3d-knob' });
  const joystick = h('div', { class: 'r3d-stick', role: 'application', 'aria-label': 'Joystick : glisser le long du bord du radeau, à gauche ou à droite (ou flèches du clavier)' }, bouton);
  const R = 46;
  let doigt = null;
  function pousseJoystick(e) { // seul le gauche / droite compte : la manette ne bouge qu'à l'horizontale
    const r = joystick.getBoundingClientRect();
    const dx = Math.max(-R, Math.min(R, e.clientX - (r.left + r.width / 2)));
    bouton.style.transform = `translateX(${dx}px)`;
    commande.x = dx / R;
  }
  function lacheJoystick() { doigt = null; bouton.style.transform = ''; commande.x = 0; joystick.classList.remove('on'); }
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

  // ---------- Le gros bouton : on pète tant qu'il est maintenu ----------
  const pet = h('button', { class: 'r3d-pet', 'aria-label': 'Péter (maintenir)' }, h('span', null, '💨'), h('b', null, 'Péter'));
  let doigtPet = null;
  const appui = (v) => { commande.pete = v; pet.classList.toggle('on', v); };
  pet.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (doigtPet != null) return;
    doigtPet = e.pointerId;
    try { pet.setPointerCapture(e.pointerId); } catch { /* */ }
    appui(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pet.addEventListener(ev, (e) => { if (e.pointerId === doigtPet) { doigtPet = null; appui(false); } });
  pet.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- Clavier ----------
  const TOUCHES = { ArrowRight: 1, ArrowLeft: -1, d: 1, q: -1, a: -1 };
  const enfoncees = new Set();
  const clavier = (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === ' ') { e.preventDefault(); if (!e.repeat) appui(e.type === 'keydown'); return; }
    if (!TOUCHES[k]) return;
    e.preventDefault();
    if (e.type === 'keydown') enfoncees.add(k); else enfoncees.delete(k);
    if (doigt != null) return;
    let x = 0;
    for (const t of enfoncees) x += TOUCHES[t];
    commande.x = Math.max(-1, Math.min(1, x));
  };
  document.addEventListener('keydown', clavier);
  document.addEventListener('keyup', clavier);

  conteneur.append(joystick, pet);
  if (debug) conteneur.append(panneau, relacher);
  const vu = {};
  return {
    /** Met à jour une mesure (seulement si le texte change : rien n'est redessiné pour rien). */
    montre(cle, texte) { if (vu[cle] !== texte) { vu[cle] = texte; setText(lignes[cle], texte); } },
    liberer() {
      document.removeEventListener('keydown', clavier);
      document.removeEventListener('keyup', clavier);
      panneau.remove(); relacher.remove(); joystick.remove(); pet.remove();
    },
  };
}
