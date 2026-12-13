// Personnage des joueurs (en construction) : le dessin de l'utilisateur (js/perso-data.js, décalqué par
// scripts/gen-perso.py à partir de ses images), monté en SVG et animé morceau par morceau, sans rien redessiner :
// il respire, cligne des yeux (l'œil fermé de la planche), regarde autour de lui et saute quand on le touche.
// Réactions des parties : sauter() (joie), triste() (il fait la tête : il se tasse et regarde par terre, de côté),
// dormir() (joueur déconnecté).
// Seule la couleur du corps change. Rien n'est créé au chargement du module.
import { PERSO } from './perso-data.js';
import { get, set } from './store.js';

const NS = 'http://www.w3.org/2000/svg';
const NOIR = '#000';

/** Couleurs du corps proposées : la première est celle du dessin. Jamais de noir (le contour disparaîtrait). */
export const COULEURS_PERSO = [
  { id: 'rouge', nom: 'Rouge', c: PERSO.rouge },
  { id: 'orange', nom: 'Orange', c: '#ff8b2c' },
  { id: 'jaune', nom: 'Jaune', c: '#ffd02e' },
  { id: 'vert', nom: 'Vert', c: '#5fce4b' },
  { id: 'menthe', nom: 'Menthe', c: '#2fd2b0' },
  { id: 'ciel', nom: 'Bleu ciel', c: '#45b8ff' },
  { id: 'bleu', nom: 'Bleu', c: '#4d6bff' },
  { id: 'violet', nom: 'Violet', c: '#9d5cff' },
  { id: 'rose', nom: 'Rose', c: '#ff70b6' },
  { id: 'blanc', nom: 'Blanc', c: '#ffffff' },
];

/** Couleur (#rrggbb) d'un numéro de couleur ; inconnu = celle du dessin. */
export function couleurPerso(id) {
  return (COULEURS_PERSO.find((x) => x.id === id) || COULEURS_PERSO[0]).c;
}

/** Le personnage du joueur, gardé dans le téléphone (clé « perso ») : { couleur }. Une valeur inconnue ou abîmée donne
 * le personnage par défaut (jamais de plantage). */
export function lirePerso() {
  return nettoyerPerso(get('perso', null));
}
export function ecrirePerso(p) {
  set('perso', nettoyerPerso(p));
}
/** Personnage reçu d'ailleurs (autre joueur, partie enregistrée…) : seulement des valeurs connues, sinon celui par
 * défaut. Toujours un objet neuf, sans autre champ. */
export function nettoyerPerso(p) {
  const c = p && typeof p === 'object' && COULEURS_PERSO.find((x) => x.id === p.couleur);
  return { couleur: c ? c.id : COULEURS_PERSO[0].id };
}

const HAUT = 30; // place gardée au-dessus de la tête pour le saut (unités du dessin)
const SAUT = 26; // hauteur du saut
const SAUT_TETE = 5; // cadré sur la tête : petit saut, moins tassé et moins étiré (la tête ne sort pas du cadre)
const TRISTE = 1.9; // « il fait la tête » : durée (s)
const G = 950; // pesanteur (unités/s²)
const R_REGARD = PERSO.rayonOeil - PERSO.rayonPupille - 1.4; // jusqu'où la pupille peut aller dans l'œil
// L'œil fermé de la planche est aussi large que l'œil ouvert : à cette taille, il dépassait du corps et les deux arcs se
// touchaient (on aurait dit un sourcil). Il est seulement réduit et un peu descendu, sa forme ne change pas.
const FERME = 'translate(0 1.5) scale(0.72)';
const TETE = '-35 -190 72 72'; // cadre de la tête (option tete)

function svgEl(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  for (const k of kids) e.appendChild(k);
  return e;
}

/**
 * Crée un personnage. Options : couleur (#rrggbb), saut (place pour sauter au-dessus de la tête, oui par défaut),
 * toucher (sauter quand on le touche, oui par défaut), vivant (animé, oui par défaut), ombre (ombre au sol, qui
 * rapetisse quand il saute), tete (cadré sur la tête seulement : petit bouton rond), repos (immobile, ni respiration
 * ni clignement ni regard qui se balade : il ne bouge que pour réagir, et son animation s'arrête dès qu'il est revenu
 * au calme ; pour les petites têtes des classements).
 * Renvoie { el, couleur(c), sauter(), triste(), regarder(dx, dy) (vecteur de -1 à 1, null = il regarde seul),
 * dormir(oui) (yeux fermés, respiration lente : joueur déconnecté), destroy() }.
 */
export function creerPerso({ couleur = PERSO.rouge, saut = true, toucher = true, vivant = true, ombre = false, tete = false, repos = false } = {}) {
  const calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anime = vivant && !calme;
  const hauteurSaut = tete ? SAUT_TETE : SAUT;
  const ressort = tete ? 0.4 : 1; // force du tassement et de l'étirement du saut
  const haut = saut && !tete ? HAUT : 0;
  const svg = svgEl('svg', {
    class: 'perso', viewBox: tete ? TETE : `-37 ${-186 - haut} 74 ${188 + haut}`, 'aria-hidden': 'true', overflow: tete ? 'hidden' : 'visible',
  });
  const sol = ombre ? svgEl('ellipse', { cx: PERSO.milieuCorps, cy: 0, rx: 25, ry: 3.6, fill: 'rgba(0,0,0,.2)' }) : null;
  // Pieds (derrière le corps) : le gauche est le pied du dessin retourné.
  const pieds = PERSO.pieds.map(([x, y, a], i) => {
    const g = svgEl('g', {}, svgEl('path', { d: PERSO.pied, fill: NOIR, transform: i === 0 ? 'scale(-1 1)' : '' }));
    g.setAttribute('transform', `translate(${x} ${y}) rotate(${a})`);
    return g;
  });
  const coul = svgEl('path', { d: PERSO.corpsCouleur, fill: couleur, class: 'perso-couleur' });
  const corps = svgEl('g', {}, svgEl('path', { d: PERSO.corpsContour, fill: NOIR }), coul);
  // Yeux (le droit passe devant le gauche, comme sur le dessin) : ouvert (contour, blanc, pupille) ou fermé.
  const yeux = PERSO.yeux.map(([x, y, a], i) => {
    const pupille = svgEl('path', { d: PERSO.pupille, fill: NOIR });
    const ouvert = svgEl('g', {}, svgEl('path', { d: PERSO.oeilContour, fill: NOIR }), svgEl('path', { d: PERSO.oeilBlanc, fill: '#fff' }), pupille);
    const ferme = svgEl('path', { d: PERSO.oeilFerme, fill: NOIR, visibility: 'hidden', transform: FERME });
    const g = svgEl('g', {}, ouvert, ferme);
    const [px, py] = PERSO.pupilles[i];
    return { g, ouvert, ferme, pupille, x, y, a, bx: px, by: py, px, py, vx: 0, vy: 0, dy: 0, vdy: 0 };
  });
  if (sol) svg.append(sol);
  svg.append(...pieds, corps, ...yeux.map((o) => o.g));

  // --- état de l'animation (unités du dessin, secondes) ---
  const cx = PERSO.milieuCorps, by = PERSO.basCorps;
  let sy = 1, vsy = 0, cible = 1; // écrasement du corps (ressort)
  let hy = 0, vh = 0, enLair = false, prep = 0; // saut
  let hp = 0, vhp = 0; // hauteur des pieds (suivent le corps avec un peu de retard)
  let t = 0, clin = 0, prochainClin = repos ? Infinity : 1.5 + Math.random() * 2, content = 0;
  let regard = null, balade = null, prochaineBalade = repos ? Infinity : 2 + Math.random() * 2;
  let ferme = false, raf = 0, vu = false, dernier = 0, fini = false, dort = false;
  let triste = 0, cote = 1; // il fait la tête : temps qui reste, côté où il regarde

  function peindre() {
    const sx = 1 + (1 - sy) * 0.7;
    corps.setAttribute('transform', `matrix(${sx} 0 0 ${sy} ${cx - sx * cx} ${by - sy * by - hy})`);
    for (const o of yeux) {
      const x = cx + sx * (o.x - cx), y = by + sy * (o.y - by) - hy + o.dy;
      o.g.setAttribute('transform', `translate(${x} ${y}) rotate(${o.a})`);
      o.pupille.setAttribute('transform', `translate(${o.px} ${o.py})`);
    }
    PERSO.pieds.forEach(([x, y, a], i) => pieds[i].setAttribute('transform', `translate(${x} ${y - hp}) rotate(${a})`));
    if (sol) { // plus il est haut, plus l'ombre est petite et pâle
      const k = 1 / (1 + Math.max(0, hp) / 22);
      sol.setAttribute('transform', `translate(${PERSO.milieuCorps} 0) scale(${k * sx} ${k}) translate(${-PERSO.milieuCorps} 0)`);
      sol.setAttribute('opacity', String(0.4 + 0.6 * k));
    }
    const f = clin > 0 || content > 0 || dort;
    if (f !== ferme) {
      ferme = f;
      for (const o of yeux) {
        o.ouvert.setAttribute('visibility', f ? 'hidden' : 'visible');
        o.ferme.setAttribute('visibility', f ? 'visible' : 'hidden');
      }
    }
  }

  function pas(dt) {
    t += dt;
    // Saut : il se tasse, part, retombe et s'écrase sur ses pieds.
    if (prep > 0) {
      prep -= dt;
      cible = 1 - 0.14 * ressort;
      if (prep <= 0) { enLair = true; vh = Math.sqrt(2 * G * hauteurSaut); vsy += 4.5 * ressort; cible = 1; }
    } else if (triste > 0) {
      // Il fait la tête : il se tasse (vite), puis un long soupir, et se redresse à la fin.
      triste -= dt;
      const e = TRISTE - triste;
      const k = tete ? 0.5 : 1; // cadré sur la tête : la tête ne descend pas hors du cadre
      cible = triste <= 0.25 ? 1 : 1 - k * (0.085 * Math.min(1, e / 0.25) - 0.02 * Math.sin(Math.max(0, e - 0.5) * 2 * Math.PI / 1.3));
    } else if (repos) {
      cible = dort ? 1.02 : 1; // immobile
    } else {
      cible = dort ? 1 + 0.03 * Math.sin(t * 2 * Math.PI / 4.2) : 1 + 0.012 * Math.sin(t * 2 * Math.PI / 2.8); // respiration
    }
    if (enLair) {
      hy += vh * dt; vh -= G * dt;
      if (hy <= 0) { hy = 0; enLair = false; vsy -= 6 * ressort; content = 0.35; }
    } else if (content > 0 && prep <= 0) content -= dt;
    vsy += (260 * (cible - sy) - 11 * vsy) * dt; sy += vsy * dt;
    vhp += (700 * (hy - hp) - 40 * vhp) * dt; hp += vhp * dt;
    if (hp > hy + 3.5) hp = hy + 3.5; // les jambes ne sortent jamais du corps
    if (hp < hy - 3.5) hp = hy - 3.5;
    // Les yeux suivent le corps avec un peu de retard (effet gélatine).
    for (const o of yeux) {
      o.vdy += (-320 * o.dy - 16 * o.vdy) * dt;
      o.dy += o.vdy * dt;
    }
    // Clignements (parfois deux de suite).
    if (clin > 0) clin -= dt;
    else if (t > prochainClin) {
      clin = 0.12;
      prochainClin = t + (Math.random() < 0.2 ? 0.3 : 2.4 + Math.random() * 3.4);
    }
    // Regard : celui qu'on lui donne, sinon il regarde parfois ailleurs.
    if (!regard && t > prochaineBalade) {
      if (balade || Math.random() < 0.3) balade = null; // après un coup d'œil, il revient à son regard
      else { const a = Math.random() * 2 * Math.PI, r = 0.5 + Math.random() * 0.5; balade = [Math.cos(a) * r, Math.sin(a) * r * 0.8]; }
      prochaineBalade = t + (balade ? 0.8 + Math.random() * 1.4 : 1.5 + Math.random() * 3);
    }
    const r = triste > 0.25 ? [cote * 0.62, 0.78] : regard || balade; // fâché : par terre, de côté
    for (const o of yeux) {
      let tx = o.bx, ty = o.by;
      if (r) {
        tx = r[0] * R_REGARD; ty = r[1] * R_REGARD;
      }
      o.vx += (190 * (tx - o.px) - 17 * o.vx) * dt; o.px += o.vx * dt;
      o.vy += (190 * (ty - o.py) - 17 * o.vy) * dt; o.py += o.vy * dt;
      const d = Math.hypot(o.px, o.py);
      if (d > R_REGARD) { o.px *= R_REGARD / d; o.py *= R_REGARD / d; }
    }
  }

  function image(now) {
    raf = 0;
    if (fini) return;
    if (svg.isConnected) vu = true;
    else if (vu) return destroy();
    const dt = dernier ? Math.min(1 / 30, (now - dernier) / 1000) : 1 / 60;
    dernier = now;
    pas(dt);
    peindre();
    if (repos && auCalme()) { dernier = 0; return; } // revenu au calme : l'animation s'arrête jusqu'à la prochaine réaction
    raf = requestAnimationFrame(image);
  }

  // Mode repos : tout est revenu à sa place (corps, pieds, yeux, pupilles) ?
  function auCalme() {
    if (prep > 0 || enLair || content > 0 || triste > 0 || clin > 0) return false;
    if (Math.abs(sy - cible) > 0.002 || Math.abs(vsy) > 0.02 || Math.abs(hp - hy) > 0.05 || Math.abs(vhp) > 0.1) return false;
    for (const o of yeux) {
      const tx = regard ? regard[0] * R_REGARD : o.bx, ty = regard ? regard[1] * R_REGARD : o.by;
      if (Math.abs(o.dy) > 0.03 || Math.abs(o.vdy) > 0.1 || Math.hypot(o.px - tx, o.py - ty) > 0.03 || Math.hypot(o.vx, o.vy) > 0.1) return false;
    }
    return true;
  }

  // Relance l'animation (mode repos, ou après une pause).
  function reveiller() {
    if (anime && !fini && !raf) raf = requestAnimationFrame(image);
  }

  // Réactions comptées sur le dessin (data-joie, data-triste ; data-dort pendant qu'il dort) : pour les tests.
  const compter = (k) => { svg.dataset[k] = String((+svg.dataset[k] || 0) + 1); };

  function sauter() {
    compter('joie');
    if (!anime) { content = 0.5; peindre(); setTimeout(() => { content = 0; peindre(); }, 500); return; }
    if (enLair || prep > 0) return;
    prep = 0.09; content = 1; triste = 0;
    // Les yeux restent un instant en bas quand il part : petit coup vers le bas.
    for (const o of yeux) o.vdy += 30;
    reveiller();
  }

  // Il fait la tête (son joueur s'est trompé) : il se tasse d'un coup, regarde par terre, de côté, et soupire.
  function triste_() {
    compter('triste');
    cote = Math.random() < 0.5 ? -1 : 1;
    if (!anime) { // immobile : il regarde seulement par terre un moment
      for (const o of yeux) { o.px = cote * 0.62 * R_REGARD; o.py = 0.78 * R_REGARD; }
      peindre();
      setTimeout(() => { if (fini) return; for (const o of yeux) { o.px = o.bx; o.py = o.by; } peindre(); }, 1400);
      return;
    }
    if (enLair || prep > 0) return;
    triste = TRISTE; content = 0;
    vsy -= 3.5; // petit « plof »
    for (const o of yeux) o.vdy += 18;
    reveiller();
  }

  function onDown(e) {
    if (e.button > 0) return;
    sauter();
  }

  function destroy() {
    fini = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    svg.removeEventListener('pointerdown', onDown);
  }

  if (toucher) {
    svg.style.cursor = 'pointer';
    svg.addEventListener('pointerdown', onDown);
  }
  peindre();
  if (anime) raf = requestAnimationFrame(image);

  return {
    el: svg,
    couleur(c) {
      coul.setAttribute('fill', c);
      if (anime && !enLair && prep <= 0) { vsy -= 2.5; for (const o of yeux) o.vdy += 12; reveiller(); } // petit « boing »
      else if (!anime) peindre();
    },
    sauter,
    triste: triste_,
    dormir(oui) {
      if (dort === !!oui) return;
      dort = !!oui;
      if (dort) svg.dataset.dort = '1'; else delete svg.dataset.dort;
      if (!anime || repos) peindre();
      reveiller();
    },
    regarder(dx, dy) {
      if (dx == null) regard = null;
      else {
        const d = Math.hypot(dx, dy);
        regard = d > 1 ? [dx / d, dy / d] : [dx, dy];
      }
      reveiller();
    },
    destroy,
  };
}
