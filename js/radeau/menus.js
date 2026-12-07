// Jeu du radeau : les écrans par-dessus la scène 3D (SPEC.md §27) — écran titre, nombre de joueurs, choix de l'animal,
// pause, victoire. Style du jeu (vidéo, captures Steam) : lettres blanches épaisses et arrondies avec un contour sombre
// (police Fredoka), panneaux gris foncé à moitié transparents coupés en biais, la scène 3D en fond. Le choix de l'animal,
// la pause et la victoire n'existent dans aucune référence : inventés dans ce style, à la demande de l'utilisateur.
// Commandes des menus : souris / doigt, clavier (flèches, Entrée, Espace, Échap) et manettes (croix ou joystick, A, B,
// Start). Sur l'écran de choix de l'animal, chaque joueur utilise SES commandes (config.commandes : J1 A/D + Espace…,
// manette n° k = joueur k) ; le doigt et la souris sont au joueur 1, comme en jeu.
import { h, setText } from '../ui.js';
import { chargerScript } from './transport.js';

/** 83.5 s → « 01:23.50 » (minutes:secondes.centièmes, comme le chrono de la vidéo). */
export function formatChrono(s) {
  const c = Math.max(0, Math.floor(s * 100 + 1e-6)), m = Math.floor(c / 6000), sec = Math.floor(c / 100) % 60, cc = c % 100;
  const deux = (n) => String(n).padStart(2, '0');
  return `${deux(m)}:${deux(sec)}.${deux(cc)}`;
}

/**
 * Profil télé (SPEC.md §44) : seulement avec ?tv=1 dans l'adresse (ambiance.cheff.ch/?tv=1#/radeau ou #/radeau?tv=1),
 * jamais deviné d'après le navigateur.
 */
export const profilTv = () => /[?&]tv=1\b/.test(location.search + location.hash);

// Télés : même liste que index.html (mode allégé). Sur une télé, pas de « ESC Quitter » (pas de clavier).
const TELE = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|VIDAA|PhilipsTV|Viera|AFT[A-Z]|CrKey|GoogleTV|Android TV|AndroidTV|Roku|; TV\b/i;
const media = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
/** Type d'appareil : tactile (téléphone, tablette), ordinateur (souris), télé. */
export function appareil() {
  if (profilTv()) return { tele: true, tactile: false, ordinateur: false }; // télécommande : ni doigt, ni souris
  const tele = TELE.test(navigator.userAgent || '');
  const tactile = media('(pointer: coarse)') || (navigator.maxTouchPoints || 0) > 0;
  const ordinateur = !tele && media('(hover: hover) and (pointer: fine)');
  return { tele, tactile, ordinateur };
}

const NOMS_TOUCHES = { ' ': 'Espace', Enter: 'Entrée', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
const nomTouche = (t) => (t === 'Enter' && profilTv() ? 'OK' : NOMS_TOUCHES[t] || (t.length === 1 ? t.toUpperCase() : t));
/** Nom de la touche (minuscule pour une lettre). OK d'une télécommande Android (code 23) = Entrée. */
export const cle = (e) => (e.keyCode === 23 ? 'Enter' : e.key.length === 1 ? e.key.toLowerCase() : e.key);

/**
 * Touches de chaque joueur (config.commandes.clavier). Profil télé, un seul joueur : les flèches gauche / droite et OK
 * de la télécommande (touches du joueur 2, inutilisées à un joueur) commandent aussi le joueur 1 (SPEC.md §44).
 */
export function touchesJoueurs(cfg, n) {
  const C = cfg.commandes.clavier;
  if (!(profilTv() && n === 1)) return C;
  const a = C[0], b = C[1];
  return [{ gauche: [...b.gauche, ...a.gauche], droite: [...b.droite, ...a.droite], pet: [...b.pet, ...a.pet] }, ...C.slice(1)];
}

/** Lettres du titre, une par une (elles ondulent comme sur l'eau). */
function lettres(texte) {
  return [...texte].map((c, i) => h('span', { class: 'r3d-lettre', style: { '--i': String(i) } }, c === ' ' ? ' ' : c));
}

export function creerMenus(zone, { cfg }) {
  const app = appareil();
  // Couleurs de l'interface : config.couleurs.interface (un seul endroit), passées au CSS (--r3d-texte, --r3d-panneau…).
  for (const [k, v] of Object.entries(cfg.couleurs.interface)) zone.style.setProperty('--r3d-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), v);
  let ecranActuel = null, cible = null;

  // ---------- Entrées : clavier et manettes, pour l'écran ouvert ----------
  // cible = { touche(e) → true si l'écran s'en sert, manette(k, action) } ; actions : gauche, droite, haut, bas, valider,
  // retour, start. Un bouton déjà enfoncé à l'ouverture d'un écran ne compte pas (il faut le relâcher).
  const surTouche = (e) => {
    if (!cible || !cible.touche || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    if (cible.touche(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  window.addEventListener('keydown', surTouche, true);
  const precedent = [];
  const etatManette = (p) => {
    const b = (n) => !!(p.buttons[n] && (p.buttons[n].pressed || p.buttons[n].value > 0.5));
    const x = p.axes[0] || 0, y = p.axes[1] || 0;
    return { gauche: x < -0.5 || b(14), droite: x > 0.5 || b(15), haut: y < -0.5 || b(12), bas: y > 0.5 || b(13), valider: b(0), retour: b(1), start: b(cfg.commandes.manette.boutonPause) };
  };
  const manettes = () => (typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()].filter((p) => p && p.connected !== false) : []);
  let raf = 0, generation = 0; // generation : change à chaque écran (on n'envoie plus rien à l'écran d'avant)
  function boucle() {
    raf = requestAnimationFrame(boucle);
    if (!cible || !cible.manette) return;
    const g = generation;
    manettes().forEach((p, k) => {
      const e = etatManette(p), a = precedent[k];
      precedent[k] = e;
      if (!a) return;
      for (const nom of Object.keys(e)) if (e[nom] && !a[nom] && g === generation && cible) cible.manette(k, nom);
    });
  }
  raf = requestAnimationFrame(boucle);
  function ecouter(c) {
    cible = c; generation++;
    precedent.length = 0;
    manettes().forEach((p, k) => { precedent[k] = etatManette(p); });
  }

  // ---------- Construction d'un écran ----------
  function ouvrir(el, c, { focus = true } = {}) {
    fermer();
    ecranActuel = el;
    zone.append(el);
    ecouter(c);
    const premier = el.querySelector('[data-premier]') || el.querySelector('button');
    if (focus && premier && !app.tactile) premier.focus({ preventScroll: true });
    else if (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement)) document.activeElement.blur();
  }
  function fermer() { if (ecranActuel) { ecranActuel.remove(); ecranActuel = null; } cible = null; generation++; }
  const bandeau = (texte) => h('h2', { class: 'r3d-bandeau' }, texte);
  // Bouton penché (coupé en biais) ; le texte est redressé à l'intérieur.
  const bouton = (texte, onclick, extra = {}) => h('button', { class: 'r3d-bouton', onclick, ...extra }, h('span', null, texte));
  /** Écran à boutons : flèches / croix pour passer d'un bouton à l'autre, Entrée / Espace / A pour appuyer. */
  function navigation(el, { retour, start, touches } = {}) {
    const boutons = () => [...el.querySelectorAll('button:not([hidden]):not([disabled])')];
    const bouge = (sens) => {
      const b = boutons(); if (!b.length) return;
      const i = b.indexOf(document.activeElement);
      b[i < 0 ? 0 : (i + sens + b.length) % b.length].focus({ preventScroll: true });
    };
    const appuie = () => { const b = boutons(); const f = b.includes(document.activeElement) ? document.activeElement : b[0]; if (f) f.click(); };
    return {
      touche(e) {
        if (touches && touches(e)) return true;
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { bouge(-1); return true; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { bouge(1); return true; }
        if (cle(e) === 'Enter' || e.key === ' ') { if (!e.repeat) appuie(); return true; }
        if (e.key === 'Escape') { if (!e.repeat && retour) retour(); return !!retour; }
        return false;
      },
      manette(k, a) {
        if (a === 'haut' || a === 'gauche') bouge(-1);
        else if (a === 'bas' || a === 'droite') bouge(1);
        else if (a === 'valider') appuie();
        else if (a === 'retour' && retour) retour();
        else if (a === 'start') (start || appuie)();
      },
    };
  }

  return {
    appareil: app,
    /**
     * Écran titre : notre titre (police Fredoka, pas le logo du vrai jeu) et un seul bouton « Jouer ». Profil télé
     * (SPEC.md §45) : en plus, « Jouer avec des téléphones » (les téléphones servent de manettes).
     */
    titre({ onJouer, onTelephones = null }) {
      const nom = cfg.interface.nom;
      const el = h('div', { class: 'r3d-menu r3d-ecran-titre' },
        h('h1', { class: 'r3d-titre', 'aria-label': nom }, ...lettres(nom)),
        h('div', { class: 'r3d-titre-boutons' },
          bouton('Jouer', () => onJouer(), { class: 'r3d-bouton r3d-jouer', 'data-premier': '' }),
          onTelephones ? bouton('Jouer avec des téléphones', () => onTelephones(), { class: 'r3d-bouton r3d-telephones' }) : null));
      ouvrir(el, navigation(el));
    },
    /**
     * Salle d'attente des manettes-téléphones (profil télé, SPEC.md §45) : code de la salle en grand, QR code qui ouvre la
     * page manette, adresse à taper, les 4 places (hippo, nom, état ; délai aller-retour avec ?debug=1), « Lancer la
     * partie » (OK de la télécommande, dès qu'il y a un joueur) et « Retour ». En cas d'échec de connexion : « Réessayer »
     * et « Jouer au clavier ou à la manette ».
     * Petit diagnostic de la liaison en bas à droite, toujours visible (SPEC.md §46) : diag(lignes).
     * → { maj({ code, lien, adresse, places, debug }), erreur(texte), diag(lignes) } (l'écran reste le même : le focus ne saute pas)
     */
    salle({ portraits, onLancer, onRetour, onReessayer, onClavier }) {
      const H = cfg.personnages.hippos, M = cfg.manettes;
      const code = h('b', { class: 'r3d-salle-code' }, '····'), qr = h('div', { class: 'r3d-qr', 'aria-hidden': 'true' });
      const adresse = h('b'), info = h('p', { class: 'r3d-salle-info' }, 'Ouverture de la salle…');
      const images = H.map(() => h('span', { class: 'r3d-portrait' }));
      const cases = Array.from({ length: M.max }, () => {
        const img = h('span', { class: 'r3d-case-fond' }), nom = h('b', { class: 'r3d-place-nom' }), etat = h('span', { class: 'r3d-place-etat' });
        return { el: h('div', { class: 'r3d-place vide' }, h('div', { class: 'r3d-place-carte' }, img, nom), etat), img, nom, etat, a: -2 };
      });
      Promise.resolve(portraits).then((urls) => {
        if (urls) urls.forEach((u, c) => { if (images[c]) images[c].append(h('img', { src: u, alt: '', draggable: 'false' })); });
        cases.forEach((c) => { c.a = -2; }); // les cases se redessinent avec les portraits à la prochaine mise à jour
      }).catch(() => {});
      const lancer = bouton('Lancer la partie', () => { if (lancer.getAttribute('aria-disabled') !== 'true') onLancer(); else refuse(); },
        { class: 'r3d-bouton r3d-lancer', 'data-premier': '', 'aria-disabled': 'true' });
      const reessayer = bouton('Réessayer', () => onReessayer(), { hidden: '' });
      const clavier = bouton('Jouer au clavier ou à la manette', () => onClavier(), { hidden: '' });
      const refuse = () => { lancer.classList.remove('non'); void lancer.offsetWidth; lancer.classList.add('non'); };
      const diagEl = h('div', { class: 'r3d-salle-diag', 'aria-hidden': 'true' });
      let diagVu = '';
      const el = h('div', { class: 'r3d-menu r3d-voile r3d-ecran-salle' }, bandeau('Jouer avec des téléphones'),
        h('div', { class: 'r3d-salle' },
          h('div', { class: 'r3d-salle-qr' }, qr),
          h('div', { class: 'r3d-salle-txt' },
            h('span', null, 'Scannez le QR code avec le téléphone, ou ouvrez'), adresse, h('span', null, 'et tapez le code :'), code,
            h('div', { class: 'r3d-places' }, ...cases.map((c) => c.el)))),
        info,
        h('div', { class: 'r3d-pile r3d-pile-ligne r3d-salle-boutons' }, lancer, reessayer, clavier),
        h('button', { class: 'r3d-retour', onclick: () => onRetour() }, 'Retour'),
        diagEl);
      const nav = navigation(el, { retour: onRetour });
      ouvrir(el, nav);
      let qrPour = '';
      return {
        maj({ code: c, lien, adresse: a, places = [], debug = false }) {
          if (ecranActuel !== el) return;
          setText(code, c || '····'); setText(adresse, a || '');
          if (lien && lien !== qrPour) {
            qrPour = lien;
            chargerScript('vendor/qrcode.js', 'qrcode').then((qrcode) => { // générateur local (MIT), aucun service externe
              const q = qrcode(0, 'M'); q.addData(lien); q.make();
              qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
            }).catch(() => {});
          }
          const presents = places.filter((p) => !p.libre).length;
          cases.forEach((c, i) => {
            const p = places[i];
            c.el.classList.toggle('vide', !p);
            c.el.classList.toggle('absent', !!(p && !p.connecte));
            if ((p ? p.a : -1) !== c.a) { c.a = p ? p.a : -1; c.img.replaceChildren(...(p ? [images[p.a].cloneNode(true)] : [])); c.el.style.setProperty('--r3d-hippo', p ? H[p.a].corps : ''); }
            setText(c.nom, p ? p.qui : 'Libre');
            const rtt = debug && p && p.connecte && p.rtt != null ? `\n${p.rtt} ms` : ''; // délai aller-retour (?debug=1)
            setText(c.etat, !p ? '' : p.connecte ? `Connecté${rtt}` : `Reconnexion…\n${p.restant} s`);
          });
          lancer.setAttribute('aria-disabled', presents ? 'false' : 'true');
          setText(info, presents ? `${presents} joueur${presents > 1 ? 's' : ''} : OK pour lancer la partie (4 au plus).` : 'En attente des téléphones (1 à 4 joueurs)…');
        },
        erreur(texte) {
          if (ecranActuel !== el) return;
          el.classList.add('echec');
          setText(info, `Connexion impossible : ${texte} Vous pouvez réessayer, ou jouer au clavier ou à la manette.`);
          lancer.hidden = true; reessayer.hidden = false; clavier.hidden = false;
          reessayer.focus({ preventScroll: true });
        },
        diag(lignes = []) {
          const t = lignes.join('\n');
          if (t === diagVu) return;
          diagVu = t;
          diagEl.replaceChildren(...lignes.map((x) => h('div', null, x)));
        },
      };
    },
    /** Nombre de joueurs (1 à 4), au style du jeu. Touches 1 à 4 = choix direct ; Échap / B = retour au titre. */
    nombre({ onChoix, onRetour }) {
      const btns = [1, 2, 3, 4].map((n) => bouton(n === 1 ? '1 joueur' : `${n} joueurs`, () => onChoix(n), n === 1 ? { 'data-premier': '' } : {}));
      const el = h('div', { class: 'r3d-menu r3d-ecran-nombre' }, bandeau('Combien de joueurs ?'),
        h('div', { class: 'r3d-nombre' }, ...btns),
        h('button', { class: 'r3d-retour', onclick: () => onRetour() }, 'Retour'));
      ouvrir(el, navigation(el, { retour: onRetour, touches: (e) => { const n = +e.key; if (n >= 1 && n <= 4 && !e.repeat) { onChoix(n); return true; } return false; } }));
    },
    /**
     * Choix de l'animal (aucune référence) : les 4 hippos côte à côte, chacun dans sa case. Chaque joueur rejoint en appuyant
     * sur son bouton (pet), choisit avec ses touches gauche / droite, et valide avec son bouton. Deux joueurs ne peuvent pas
     * prendre le même hippo. Le doigt / la souris = joueur 1 (toucher un hippo, puis le toucher encore pour valider).
     * Tout le monde prêt → onFini(hippos) (hippos[i] = numéro du hippo du joueur i).
     */
    choix(n, { portraits, onFini, onRetour }) {
      const H = cfg.personnages.hippos, L = H.length, C = touchesJoueurs(cfg, n);
      const joueurs = Array.from({ length: n }, () => ({ rejoint: false, hippo: -1, pret: false }));
      let fini = false;
      const pris = (c, sauf) => joueurs.some((j, k) => k !== sauf && j.rejoint && j.hippo === c);
      const libre = (depart, sens, k) => { for (let s = 0; s < L; s++) { const c = (((depart + s * sens) % L) + L) % L; if (!pris(c, k)) return c; } return -1; };
      const images = H.map(() => h('span', { class: 'r3d-portrait' }));
      const etiquettes = H.map(() => h('span', { class: 'r3d-etiquette' }));
      const cases = H.map((hp, c) => h('button', { class: `r3d-case r3d-case-${hp.nom}`, 'aria-label': `Hippo ${hp.nom}`, onclick: () => toucher(c) },
        etiquettes[c], h('span', { class: 'r3d-case-fond' }, images[c]), h('span', { class: 'r3d-case-pret' }, 'Prêt !')));
      const lignes = joueurs.map(() => h('div', { class: 'r3d-aide-ligne' }));
      const el = h('div', { class: 'r3d-menu r3d-ecran-choix' },
        bandeau(n === 1 ? 'Choisis ton hippo' : 'Choisissez vos hippos'),
        h('div', { class: 'r3d-cases' }, ...cases),
        h('div', { class: 'r3d-aide' }, ...lignes),
        h('button', { class: 'r3d-retour', onclick: () => onRetour() }, 'Retour'));
      Promise.resolve(portraits).then((urls) => {
        if (!urls) return;
        urls.forEach((u, c) => { if (images[c]) images[c].append(h('img', { src: u, alt: '', draggable: 'false' })); });
      }).catch(() => {});
      const manetteNo = (k) => `bouton A de la manette ${k + 1}`;
      function maj() {
        cases.forEach((b, c) => {
          const k = joueurs.findIndex((j) => j.rejoint && j.hippo === c), j = joueurs[k];
          b.classList.toggle('prise', k >= 0);
          b.classList.toggle('pret', !!(j && j.pret));
          b.setAttribute('aria-pressed', k >= 0 ? 'true' : 'false');
          setText(etiquettes[c], k >= 0 ? cfg.interface.pseudos[k] : '');
        });
        joueurs.forEach((j, k) => {
          const t = C[k], nom = cfg.interface.pseudos[k], doigt = k === 0 && app.tactile && !app.ordinateur;
          let texte;
          if (j.pret) texte = `${nom} : prêt !`;
          else if (doigt) texte = j.rejoint ? `${nom} : touche encore ton hippo pour valider` : `${nom} : touche un hippo`;
          else if (!j.rejoint) texte = `${nom} : appuie sur ${t.pet.map(nomTouche).join(' ou ')} (ou ${manetteNo(k)}) pour rejoindre`;
          else texte = `${nom} : ${nomTouche(t.gauche[0])} / ${nomTouche(t.droite[0])} pour choisir, ${t.pet.map(nomTouche).join(' ou ')} pour valider`;
          setText(lignes[k], texte);
          lignes[k].classList.toggle('pret', j.pret);
        });
      }
      function verifier() {
        if (fini || !joueurs.every((j) => j.rejoint && j.pret)) return;
        fini = true;
        el.classList.add('fini');
        setTimeout(() => { if (ecranActuel === el) onFini(joueurs.map((j) => j.hippo)); }, cfg.interface.pretAvant * 1000);
      }
      function agir(k, action) {
        if (fini || k >= n) return;
        const j = joueurs[k];
        if (action === 'valider') {
          if (!j.rejoint) { const c = libre(k, 1, k); if (c < 0) return; j.rejoint = true; j.hippo = c; } else j.pret = true;
        } else if (action === 'gauche' || action === 'droite') {
          if (!j.rejoint) return;
          const s = action === 'droite' ? 1 : -1, c = libre(j.hippo + s, s, k);
          if (c >= 0 && c !== j.hippo) { j.hippo = c; j.pret = false; }
        } else return;
        maj(); verifier();
      }
      // Doigt / souris : joueur 1.
      function toucher(c) {
        if (fini) return;
        const j = joueurs[0];
        if (pris(c, 0)) { cases[c].classList.remove('non'); void cases[c].offsetWidth; cases[c].classList.add('non'); return; }
        if (!j.rejoint) { j.rejoint = true; j.hippo = c; } else if (j.hippo === c) j.pret = true; else { j.hippo = c; j.pret = false; }
        maj(); verifier();
      }
      ouvrir(el, {
        touche(e) {
          if (e.key === 'Escape') { if (!e.repeat) onRetour(); return true; }
          for (let k = 0; k < n; k++) {
            const t = C[k], a = t.gauche.includes(cle(e)) || t.gauche.includes(e.code) ? 'gauche'
              : t.droite.includes(cle(e)) || t.droite.includes(e.code) ? 'droite'
                : t.pet.includes(cle(e)) || t.pet.includes(e.code) ? 'valider' : null;
            if (a) { if (!e.repeat) agir(k, a); return true; }
          }
          return false;
        },
        manette(k, a) { if (a === 'retour') onRetour(); else agir(k, a); },
      }, { focus: false });
      maj();
    },
    /** Pause : Reprendre, Recommencer, Quitter. Échap / Start / B = reprendre. */
    pause({ onReprendre, onRecommencer, onQuitter }) {
      const el = h('div', { class: 'r3d-menu r3d-voile r3d-ecran-pause' }, bandeau('Pause'),
        h('div', { class: 'r3d-pile' },
          bouton('Reprendre', () => onReprendre(), { 'data-premier': '' }),
          bouton('Recommencer', () => onRecommencer()),
          bouton('Quitter', () => onQuitter())));
      ouvrir(el, navigation(el, { retour: onReprendre, start: onReprendre }));
    },
    /**
     * Victoire : temps final, nombre de morts (écran de fin de la vidéo : « Deaths: 0 · Time: … », SPEC.md §42), meilleur
     * temps (gardé dans l'appareil), Rejouer / Quitter.
     */
    victoire({ temps, morts = 0, meilleur, nouveau, onRejouer, onQuitter }) {
      const el = h('div', { class: 'r3d-menu r3d-voile r3d-ecran-victoire' }, bandeau('Arrivée !'),
        h('div', { class: 'r3d-panneau-fin' },
          h('div', { class: 'r3d-temps' }, h('span', null, 'Temps'), h('b', null, formatChrono(temps))),
          h('div', { class: 'r3d-record r3d-fin-morts' }, h('span', null, 'Morts'), h('b', null, String(morts))),
          h('div', { class: 'r3d-record' }, h('span', null, 'Meilleur temps'), h('b', null, formatChrono(meilleur))),
          nouveau ? h('div', { class: 'r3d-nouveau' }, 'Nouveau record !') : null),
        h('div', { class: 'r3d-pile r3d-pile-ligne' },
          bouton('Rejouer', () => onRejouer(), { 'data-premier': '' }),
          bouton('Quitter', () => onQuitter())));
      ouvrir(el, navigation(el));
    },
    fermer,
    /** Un écran est-il ouvert ? (nom de sa classe d'écran, ou null) */
    ouvert: () => (ecranActuel ? [...ecranActuel.classList].find((c) => c.startsWith('r3d-ecran-')).slice(10) : null),
    liberer() { fermer(); cancelAnimationFrame(raf); window.removeEventListener('keydown', surTouche, true); },
  };
}
