// Jeu du radeau : l'interface par-dessus la 3D.
// - Commandes du joueur (règles validées, SPEC.md §15) : un joystick (glisser autour du radeau) et un seul gros bouton
//   (péter, à maintenir). Au clavier d'un ordinateur : flèches ou ZQSD/WASD = joystick, Espace = bouton.
// - Outils de réglage (base technique) : panneau de mesures et bouton « Relâcher le radeau ».
// Aucune jauge à l'écran : la jauge de gaz est sur le personnage (ses fesses rougissent).
import { h, setText } from '../ui.js';

/**
 * commande : objet partagé avec la boucle de jeu, mis à jour ici : { x, y } (joystick, -1…1, y vers le haut de l'écran)
 * et pete (bouton maintenu).
 */
export function creerInterface(conteneur, { onLacher, commande }) {
  const lignes = {};
  const ligne = (cle, nom) => { const v = h('b'); lignes[cle] = v; return h('div', { class: 'r3d-ligne' }, h('span', null, nom), v); };
  const panneau = h('div', { class: 'r3d-panneau', 'aria-live': 'off' },
    ligne('etat', 'Radeau'), ligne('hauteur', 'Fond / eau'), ligne('vitesse', 'Vitesse verticale'), ligne('glisse', 'Vitesse sur l\'eau'),
    ligne('penche', 'Inclinaison'), ligne('images', 'Images/s'), ligne('pas', 'Pas physiques/s'), ligne('resolution', 'Résolution'));
  const relacher = h('button', { class: 'btn btn-soft btn-sm r3d-lacher', onclick: () => onLacher() }, 'Relâcher le radeau');

  // ---------- Joystick : la manette suit le doigt (ou la souris), dans un cercle ----------
  const bouton = h('div', { class: 'r3d-knob' });
  const joystick = h('div', { class: 'r3d-stick', role: 'application', 'aria-label': 'Joystick : glisser autour du radeau (ou flèches du clavier)' }, bouton);
  const R = 46;
  let doigt = null;
  function pousseJoystick(e) {
    const r = joystick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
    bouton.style.transform = `translate(${dx}px, ${dy}px)`;
    commande.x = dx / R; commande.y = -dy / R;
  }
  function lacheJoystick() { doigt = null; bouton.style.transform = ''; commande.x = 0; commande.y = 0; joystick.classList.remove('on'); }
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
  const TOUCHES = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], d: [1, 0], q: [-1, 0], a: [-1, 0], z: [0, 1], w: [0, 1], s: [0, -1] };
  const enfoncees = new Set();
  const clavier = (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === ' ') { e.preventDefault(); if (!e.repeat) appui(e.type === 'keydown'); return; }
    if (!TOUCHES[k]) return;
    e.preventDefault();
    if (e.type === 'keydown') enfoncees.add(k); else enfoncees.delete(k);
    if (doigt != null) return;
    let x = 0, y = 0;
    for (const t of enfoncees) { x += TOUCHES[t][0]; y += TOUCHES[t][1]; }
    const m = Math.hypot(x, y) || 1;
    commande.x = x / m; commande.y = y / m;
  };
  document.addEventListener('keydown', clavier);
  document.addEventListener('keyup', clavier);

  conteneur.append(panneau, relacher, joystick, pet);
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
