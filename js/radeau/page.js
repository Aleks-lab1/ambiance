// Jeu du radeau : la page du site (#/radeau). Elle charge le moteur 3D seulement quand on l'ouvre
// (Three.js + Rapier ≈ 3 Mo, gardés ensuite par le service worker), et l'arrête proprement quand on la quitte.
// Enchaînement des écrans (SPEC.md §27) : écran titre (« Jouer ») → nombre de joueurs → choix de l'animal → partie
// (pause : Reprendre / Recommencer / Quitter) → arrivée (temps, meilleur temps, Rejouer / Quitter). Le moteur 3D tourne dès
// l'écran titre (la scène sert de fond à tous les écrans) : on ne recharge jamais la 3D d'un écran à l'autre.
// Profil télé (?tv=1) : en plus, « Jouer avec des téléphones » (SPEC.md §45) → salle d'attente (code, QR code, joueurs) →
// partie où chaque téléphone est une manette (manettes.js, transport.js) ; quitter la partie ramène à la salle d'attente.
import { h, setText, topbar } from '../ui.js';
import { get, set } from '../store.js';
import { celebrate } from '../podium.js';
import { peutAfficher3d } from './rendu.js';
import { debloquerSon, sonCoupe, couperSon, prechargerSons } from './audio.js';
import { creerMenus, profilTv } from './menus.js';
import { creerDiagnostic } from './diagnostic.js';
import { creerSalleTele, lignesDiag, lignesMesures } from './manettes.js';
import { CONFIG } from './config.js';

/**
 * Outils de réglage (panneau de mesures, « Relâcher le radeau ») : cachés, sauf avec ?debug=1 dans l'adresse
 * (ambiance.cheff.ch/?debug=1#/radeau ou ambiance.cheff.ch/#/radeau?debug=1).
 */
const avecDebug = (ctx) => !!(ctx.opts && ctx.opts.debug) || /[?&]debug=1\b/.test(location.search + location.hash);

export function start(ctx) {
  const zone = h('div', { class: 'r3d' });
  ctx.root.classList.add('r3d-screen');
  // Profil télé (?tv=1, SPEC.md §44) : plein écran, zone de sécurité des bords et taille minimale des textes
  // (config.tv, passés au CSS), télécommande, diagnostic en gros avec ?tv=1&debug=1.
  const tv = profilTv(), debug = avecDebug(ctx);
  if (tv) {
    ctx.root.classList.add('r3d-tv'); zone.classList.add('r3d-tv');
    zone.style.setProperty('--r3d-tv-mh', `${CONFIG.tv.marge}cqh`);
    zone.style.setProperty('--r3d-tv-mw', `${CONFIG.tv.marge}cqw`);
    zone.style.setProperty('--r3d-tv-texte', `${CONFIG.tv.texte}cqh`);
  }
  // Bouton muet, toujours visible dans la barre du haut (= réglage « Sons » de l'appli, SPEC.md §24).
  const son = h('button', { class: 'icon-btn r3d-son', onclick: () => { debloquerSon(); couperSon(!sonCoupe()); majSon(); } });
  function majSon() {
    const coupe = sonCoupe();
    setText(son, coupe ? '🔇' : '🔊');
    son.setAttribute('aria-label', coupe ? 'Remettre le son' : 'Couper le son');
    son.setAttribute('aria-pressed', coupe ? 'true' : 'false');
    son.classList.toggle('off', coupe);
  }
  majSon();
  ctx.root.append(topbar(ctx, { title: 'Radeau 3D (en construction)', emoji: '🚢', right: son }), zone);
  if (!peutAfficher3d()) {
    zone.append(h('div', { class: 'r3d-msg' }, 'Cet écran ne sait pas afficher la 3D (il faut WebGL 2 et WebAssembly). Essaie avec un navigateur plus récent.'));
    const d = tv && debug ? creerDiagnostic(zone) : null; // on voit ce qui manque
    return () => { if (d) d.liberer(); };
  }
  // Le moteur 3D et les pets (fichiers audio, SPEC.md §25) se chargent pendant l'écran titre.
  prechargerSons(CONFIG);
  let jeu = null, fini = false, fete = null;
  const menus = creerMenus(zone, { cfg: CONFIG });
  const msg = h('div', { class: 'r3d-charge' }, 'Chargement du moteur 3D…');
  zone.append(msg);
  const moteur = import('./jeu.js')
    .then((m) => m.demarrer(zone, { lite: document.documentElement.classList.contains('lite'), debug, tv, ecran: 'titre', onArrivee, onPause }))
    .then((j) => {
      if (fini) { j.arreter(); return null; }
      jeu = j; msg.remove();
      window.__radeauMoteur = j; // le moteur, dès l'écran titre (tests)
      return j;
    })
    .catch((e) => { console.error(e); setText(msg, 'Impossible de démarrer la 3D sur cet écran.'); msg.classList.add('erreur'); return null; });

  // Meilleur temps, gardé dans l'appareil (un par parcours). Clé « demo » : le parcours complet (SPEC.md §43) ; les temps
  // des arrivées provisoires (clé « demo-1 », parcours plus courts) ne sont pas repris.
  const cleRecord = `${CONFIG.interface.record}:${CONFIG.parcours.niveau}`;
  const arreterFete = () => { if (fete) { fete(); fete = null; } };

  function titre() { menus.titre({ onJouer, onTelephones: tv ? onTelephones : null }); }
  function onJouer() {
    debloquerSon(); // pendant l'appui : le son peut démarrer (règle des navigateurs mobiles)
    menus.nombre({ onChoix, onRetour: titre });
  }
  function onChoix(n) {
    menus.choix(n, { portraits: moteur.then((j) => (j ? j.portraits() : null)), onFini: lancer, onRetour: onJouer });
  }
  function lancer(hippos) {
    menus.fermer();
    moteur.then((j) => {
      if (!j || fini) return;
      j.partie(hippos);
      window.__radeau = j; // pour les tests et pour régler la physique depuis la console
    });
  }
  function onPause() {
    if (!jeu || jeu.mode !== 'jeu') return;
    jeu.pause(true);
    menus.pause({ onReprendre, onRecommencer, onQuitter });
  }
  function onReprendre() { menus.fermer(); jeu.pause(false); }
  function onRecommencer() { arreterFete(); menus.fermer(); jeu.recommencer(); }
  function onQuitter() {
    arreterFete(); delete window.__radeau; jeu.titre();
    if (salleTel) { salleTel.finPartie(); onTelephones(); } else titre(); // avec des téléphones : retour à la salle d'attente
  }
  function onArrivee({ temps, morts }) {
    const avant = get(cleRecord, null), nouveau = !(avant > 0) || temps < avant;
    if (nouveau) set(cleRecord, temps);
    fete = celebrate(); // confettis, fanfare et applaudissements d'Ambiance
    menus.victoire({ temps, morts, meilleur: nouveau ? temps : avant, nouveau, onRejouer: onRecommencer, onQuitter });
  }
  // ---------- Manettes-téléphones (profil télé, SPEC.md §45) ----------
  // La télé ouvre une salle (code de 4 lettres + QR code) ; chaque téléphone qui la rejoint devient une manette (page
  // #/manette). La salle reste ouverte d'une partie à l'autre, jusqu'au « Retour » de la salle d'attente.
  const M = CONFIG.manettes;
  let salleTel = null, ecranSalle = null, minuteurSalle = 0;
  // Messages sur la télé (déconnexion, retour, place libérée…), en haut au centre, dans la zone de sécurité.
  const annonces = h('div', { class: 'r3d-annonces', role: 'status', 'aria-live': 'polite' });
  zone.append(annonces);
  function annoncer(texte) {
    const el = h('div', { class: 'r3d-annonce' }, texte);
    annonces.append(el);
    while (annonces.children.length > 3) annonces.firstChild.remove();
    setTimeout(() => el.remove(), M.message * 1000);
  }
  // Lien du QR code (page manette avec le code) et adresse à taper (sans le code, la page le demande).
  const lienManette = (code) => `${location.origin}${location.pathname}#/manette?salle=${code}`;
  const adresseManette = () => `${location.host}${location.pathname.replace(/index\.html$/, '').replace(/\/$/, '')}/#/manette`;
  const texteErreur = (e) => (e && e.type === 'delai' ? 'le serveur de connexion ne répond pas.'
    : e && /network|server|socket|browser/.test(String(e.type)) ? 'pas de liaison avec le serveur de connexion.' : 'la salle n\'a pas pu s\'ouvrir.');
  function onTelephones() {
    debloquerSon(); // pendant l'appui (règle des navigateurs)
    ecranSalle = menus.salle({
      portraits: moteur.then((j) => (j ? j.portraits() : null)),
      onLancer: lancerTelephones,
      onRetour: quitterSalle,
      onReessayer: () => { fermerSalle(); onTelephones(); },
      onClavier: () => { fermerSalle(); ecranSalle = null; onJouer(); }, // comme avant : clavier, télécommande, manettes
    });
    if (!salleTel) ouvrirSalle();
    majSalle();
    clearInterval(minuteurSalle);
    minuteurSalle = setInterval(majSalle, 500); // compte à rebours des déconnectés, délais aller-retour
  }
  function ouvrirSalle() {
    diagSalle = null;
    const s = creerSalleTele(CONFIG, { surChange: majSalle, surAnnonce: annoncer, surDiag: (d) => { diagSalle = d; majDiag(); },
      lireJauge: (i, o) => (jeu ? jeu.lireJauge(i, o) : o) });
    salleTel = s;
    window.__radeauSalle = s; // tests
    s.ouvrir().then(() => { if (salleTel === s) majSalle(); }).catch((e) => {
      if (salleTel !== s) return;
      console.warn('Salle des manettes :', e);
      fermerSalle();
      if (ecranSalle) { ecranSalle.erreur(texteErreur(e)); majDiag(); }
    });
  }
  function majSalle() {
    if (!salleTel) return;
    if (ecranSalle && menus.ouvert() === 'salle') {
      ecranSalle.maj({ code: salleTel.code, lien: salleTel.code ? lienManette(salleTel.code) : '', adresse: adresseManette(), places: salleTel.places(), debug });
      majDiag();
    }
    if (salleTel.etat === 'jeu' && jeu) jeu.nomsJoueurs(salleTel.noms());
  }
  // Diagnostic de la liaison (serveur PeerJS, téléphones en cours de connexion, état ICE, chemin, erreur) : SPEC.md §46.
  let diagSalle = null;
  function majDiag() { if (ecranSalle && menus.ouvert() === 'salle') ecranSalle.diag(lignesDiag(diagSalle, { tele: true, code: salleTel ? salleTel.code : '' })); }
  function fermerSalle() { clearInterval(minuteurSalle); if (salleTel) { salleTel.fermer(); salleTel = null; } delete window.__radeauSalle; }
  function quitterSalle() { fermerSalle(); ecranSalle = null; titre(); }
  function lancerTelephones() {
    const s = salleTel;
    if (!s || !jeu || fini) return;
    const r = s.lancer();
    if (!r) return;
    clearInterval(minuteurSalle); ecranSalle = null;
    menus.fermer();
    jeu.partie(r.hippos, { noms: r.noms, externe: (i) => s.commandes(i) }); // les téléphones s'ajoutent au clavier et aux manettes
    window.__radeau = jeu;
  }
  /** Délai aller-retour de chaque téléphone (diagnostic ?tv=1&debug=1). */
  const latences = () => {
    if (!salleTel) return '';
    const l = salleTel.places().filter((p) => !p.libre);
    return l.length ? 'Téléphones (aller-retour) : ' + l.map((p) => `${p.qui} ${p.connecte ? (p.rtt != null ? p.rtt + ' ms' : '…') : 'déconnecté'}`).join(' · ') : '';
  };

  // ---------- Télécommande (profil télé) : la touche Retour ----------
  // Elle ferme l'écran ouvert (nombre → titre, choix → nombre, pause → reprendre, arrivée → quitter) ou met la partie en
  // pause ; sur l'écran titre, elle quitte la page. Selon le navigateur de la télé, elle arrive comme une touche
  // (GoBack, BrowserBack, Retour arrière, codes 4 / 461 / 10009) et/ou comme un retour dans l'historique (app.js : setBack).
  let retourA = -Infinity;
  function retourTele() {
    const t = performance.now();
    if (t - retourA < 400) return true; // la même pression arrive deux fois (touche + historique) : une seule action
    const ecran = menus.ouvert();
    if (ecran === 'nombre') titre();
    else if (ecran === 'choix') onJouer();
    else if (ecran === 'pause') onReprendre();
    else if (ecran === 'victoire') onQuitter();
    else if (ecran === 'salle') quitterSalle();
    else if (!ecran && jeu && jeu.mode === 'jeu') onPause();
    else return false; // écran titre : on quitte la page
    retourA = t;
    return true;
  }
  const RETOUR_TV = ['GoBack', 'BrowserBack', 'Backspace'];
  const surToucheTv = (e) => {
    if (!(RETOUR_TV.includes(e.key) || e.keyCode === 4 || e.keyCode === 461 || e.keyCode === 10009)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (!retourTele()) setTimeout(() => { if (!fini) ctx.exit(); }, 350); // sauf si le navigateur a déjà quitté la page
  };
  if (tv) { window.addEventListener('keydown', surToucheTv, true); if (ctx.setBack) ctx.setBack(retourTele); }
  // Mesures du retard de chaque manette (SPEC.md §50), à droite : chemin, aller-retour, âge des commandes, écarts, images.
  const mesuresManettes = () => (salleTel ? lignesMesures(salleTel.mesures(), jeu ? jeu.images() : null, jeu ? jeu.qualite().fps : 0, CONFIG.manettes.mesures.fenetre) : []);
  const diag = tv && debug ? creerDiagnostic(zone, () => (jeu ? jeu.qualite() : null), latences, mesuresManettes) : null;

  titre();
  return () => {
    fini = true; arreterFete(); fermerSalle(); menus.liberer();
    if (tv) window.removeEventListener('keydown', surToucheTv, true);
    if (diag) diag.liberer();
    if (jeu) jeu.arreter();
    delete window.__radeau; delete window.__radeauMoteur;
  };
}
