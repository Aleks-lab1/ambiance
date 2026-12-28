// Memory et Yam's au style de l'accueil : morceaux partagés par les téléphones, la télé (js/online/plateau.js) et un seul téléphone
// (js/games/plateau.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h, setText } from './ui.js';
import { sfx } from './sfx.js';
import { dieFace, tumble } from './common.js';
import { figures } from './partie.js';
import { YAMS_CATS, yamsScore, yamsTotals } from './plateau-core.js';

const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, t); } };
const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const relancer = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

/**
 * Autour de la table : la tête de chaque joueur, son nom, son score ; celui dont c'est le tour est mis en avant.
 * maj([{ p, nom, points, actif, vu, pile }], surTouche | null) : `pile` = les paires gagnées (Memory), `vu` = sa feuille est montrée (Yam's),
 * `des` = le nombre de dés qui lui restent, à la place du score (Perudo), `fait` = il a répondu, `gain` = ce qu'il vient de gagner (étiquette,
 * verte si `bon`), `sorti` = éliminé.
 */
export function tablee() {
  const figs = figures({ tete: true }), vus = new Map();
  const el = h('div', { class: 'pt-rail' });
  let actif = null, touche = null;
  return {
    el,
    perso: figs.perso,
    /** Où se posent les paires gagnées par ce joueur. */
    pile: (pid) => (vus.has(pid) ? vus.get(pid).pile : null),
    maj(liste, surTouche = null) {
      touche = surTouche;
      el.dataset.n = liste.length <= 4 ? 'peu' : liste.length <= 8 ? 'moyen' : 'plein';
      const ids = new Set(liste.map((x) => x.p.pid));
      for (const [pid, c] of vus) if (!ids.has(pid)) { c.el.remove(); vus.delete(pid); }
      for (const x of liste) {
        const pid = x.p.pid;
        let c = vus.get(pid);
        if (!c) {
          c = { nom: h('b'), pts: h('span', { class: 'pt-pts' }), pile: h('span', { class: 'pt-pile keep-emo', 'aria-hidden': 'true' }), gain: h('em', { class: 'pt-gain' }), n: null, haut: null };
          c.el = h(surTouche ? 'button' : 'div', { class: 'pt-j', 'data-pid': pid, onclick: surTouche ? () => touche && touche(pid) : null }, figs.fig(x.p), c.nom, c.pile, c.pts, c.gain);
          vus.set(pid, c); el.append(c.el);
        } else figs.fig(x.p);
        dire(c.nom, x.nom);
        if (x.points !== undefined && c.n !== x.points) { c.pts.textContent = String(x.points); if (c.n !== null && x.points > c.n) relancer(c.pts, 'monte'); c.n = x.points; }
        if (x.des !== undefined && c.des !== x.des) { c.des = x.des; c.pts.className = 'pt-pts pt-des'; c.pts.setAttribute('aria-label', `${x.des} dés`); c.pts.replaceChildren(...(x.des ? Array.from({ length: x.des }, () => h('i')) : ['0 dé'])); }
        c.el.classList.toggle('sorti', x.des === 0 || !!x.sorti);
        c.el.classList.toggle('fait', !!x.fait);
        dire(c.gain, x.gain || ''); c.gain.classList.toggle('bon', !!x.bon);
        c.pile.hidden = x.pile === undefined;
        if (x.pile !== undefined && c.haut !== x.points + x.pile) { c.haut = x.points + x.pile; c.pile.dataset.n = Math.min(3, x.points); c.pile.textContent = x.pile; }
        c.el.classList.toggle('actif', !!x.actif);
        c.el.classList.toggle('vu', !!x.vu);
        if (surTouche) c.el.setAttribute('aria-pressed', String(!!x.vu));
      }
      const a = liste.find((x) => x.actif);
      if (a && a.p.pid !== actif) { // celui qui joue reste en vue quand il y a beaucoup de monde
        actif = a.p.pid;
        const e = vus.get(actif).el;
        el.scrollLeft = e.offsetLeft - (el.clientWidth - e.offsetWidth) / 2;
        if (el.scrollHeight > el.clientHeight + 4) el.scrollTop = e.offsetTop - (el.clientHeight - e.offsetHeight) / 2;
      }
    },
    destroy: figs.destroy,
  };
}

/** L'écran au téléphone : la tablée, ce qui se passe, le plateau, le bouton ; écran couché : le plateau à droite. */
export function ecranPlateau(jeu, { tablee: t, plateau, bouton = null }) {
  const titre = h('h2'), sous = h('p');
  return {
    el: h('div', { class: 'pt', 'data-jeu': jeu }, t ? t.el : null, h('div', { class: 'pt-dit', 'aria-live': 'polite' }, titre, sous), h('div', { class: 'pt-plateau' }, plateau), bouton),
    dire(a, b) { dire(titre, a); dire(sous, b || ''); },
  };
}

// =====================================================================
// MEMORY
// =====================================================================
const VOL = 620; // la paire reste visible un instant avant de partir chez celui qui l'a trouvée (ms)

/**
 * Le tapis de Memory : les cartes se retournent en 3D et restent les mêmes. Une paire trouvée s'envole vers la pile de celui
 * qui l'a gagnée (`pileDe(pid)` → élément) et laisse sa place vide. update(v, peutJouer).
 */
export function memBoard(n, onFlip, pileDe = () => null) {
  // Colonnes : téléphone debout (--mc, 4 ou 6) et écran couché (--mcl : 6 à 10, les cartes tiennent sur 2 ou 3 rangées).
  const cols = n > 24 ? 5 : 4;
  const colsL = n <= 12 ? 6 : n <= 16 ? 8 : n <= 20 ? 10 : n <= 24 ? 8 : 10;
  const state = Array.from({ length: n }, () => ({ up: false, done: false }));
  const fronts = [], minuteurs = new Set(), vols = new Set();
  const plusTard = (f, ms) => { const t = setTimeout(() => { minuteurs.delete(t); f(); }, ms); minuteurs.add(t); };
  let can = false, premier = true;
  const cards = state.map((st, i) => {
    const front = h('span', { class: 'mc-face mc-front' });
    fronts.push(front);
    return h('button', { class: 'mc', style: { '--k': i }, 'aria-label': `Carte ${i + 1}`, onclick: () => { if (can && !st.up && !st.done) onFlip(i); } },
      h('span', { class: 'mc-in' }, h('span', { class: 'mc-face mc-back' }), front));
  });
  const el = h('div', { class: 'mem-grid arrive', style: { '--mc': cols, '--mr': Math.ceil(n / cols), '--mcl': colsL, '--mrl': Math.ceil(n / colsL), '--mct': n <= 16 ? 4 : n <= 20 ? 5 : 6, '--mrt': Math.ceil(n / (n <= 16 ? 4 : n <= 20 ? 5 : 6)) } }, cards);
  function envoler(i, pid) {
    const c = cards[i], vers = pileDe(pid);
    c.classList.add('parti');
    if (!vers || calme() || !c.animate || !c.isConnected) return;
    const a = c.getBoundingClientRect(), b = vers.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const vol = h('span', { class: 'mc-vol keep-emo', 'aria-hidden': 'true', style: { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', fontSize: getComputedStyle(fronts[i]).fontSize } }, fronts[i].textContent);
    document.body.append(vol); vols.add(vol);
    const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, e = b.width / a.width;
    vol.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 34}px) scale(${(1 + e) / 1.8}) rotate(-9deg)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(${e})` }], { duration: 520, easing: 'cubic-bezier(.4, .1, .4, 1)' });
    plusTard(() => { vol.remove(); vols.delete(vol); }, 500);
  }
  return {
    el,
    update(v, canFlip) {
      can = !!canFlip;
      el.classList.toggle('mine', can);
      let flips = 0;
      v.cards.forEach((face, i) => {
        const st = state[i], c = cards[i];
        const up = face !== null, done = !!(v.owners && v.owners[i]);
        if (up && !st.up) { fronts[i].textContent = face; c.classList.add('up'); flips++; }
        if (!up && st.up) {
          c.classList.remove('up');
          plusTard(() => { if (!state[i].up) fronts[i].textContent = ''; }, 500); // on efface la face une fois retournée
        }
        if (done && !st.done) { c.classList.add('done'); if (premier) c.classList.add('parti'); else plusTard(() => envoler(i, v.owners[i]), VOL); }
        c.classList.toggle('miss', v.phase === 'show' && up && !done);
        st.up = up; st.done = done;
        c.disabled = !can || up;
      });
      if (flips && !premier) sfx.card();
      premier = false;
    },
    destroy() { minuteurs.forEach(clearTimeout); minuteurs.clear(); vols.forEach((x) => x.remove()); vols.clear(); },
  };
}
/** Durée entre la paire trouvée et son arrivée sur la pile. */
export const ARRIVEE = VOL + 480;

// =====================================================================
// YAM'S
// =====================================================================
const nomCat = (id) => YAMS_CATS.find((c) => c.id === id).name;
const COURT = { petite: 'Petite suite', grande: 'Grande suite' };
/** La belle combinaison sortie d'un lancer, à tamponner sur la piste. */
export const belle = (des) => { const id = ['yams', 'grande', 'carre', 'full', 'petite'].find((c) => yamsScore(c, des) > 0); return id ? nomCat(id) + ' !' : ''; };
/** « au Full », « à la Chance », « aux Trois »… */
const A_LA = { n1: 'aux As', n2: 'aux Deux', n3: 'aux Trois', n4: 'aux Quatre', n5: 'aux Cinq', n6: 'aux Six', brelan: 'au Brelan', carre: 'au Carré', full: 'au Full', petite: 'à la Petite suite', grande: 'à la Grande suite', yams: 'au Yam\'s', chance: 'à la Chance' };
export const inscrit = (last, nom) => (!last ? '' : `${nom === 'Toi' ? 'Tu inscris' : nom + ' inscrit'} ${last.v} ${A_LA[last.c]}`);

/**
 * La piste : les 5 dés roulent, un dé gardé descend sur le bord. Avant le 1er lancer ils sont posés, pâles : les toucher = lancer.
 * maj(v, { garder(i), lancer() } | null) ; renvoie vrai si les dés viennent de rouler.
 */
export function pisteDes() {
  let sur = null, anim = null, retard = 0;
  const des = Array.from({ length: 5 }, (_, i) => h('button', { class: 'ys-die', style: { '--k': i }, onclick: () => { if (!sur) return; if (sur.pose) sur.lancer(); else sur.garder(i); } }));
  const tampon = h('em', { class: 'sus-tampon bon' }), coups = h('div', { class: 'ys-coups', role: 'img' }, [1, 2, 3].map(() => h('i')));
  const el = h('div', { class: 'ys-piste' }, h('div', { class: 'ys-des' }, des), coups, tampon);
  return {
    el,
    maj(v, gestes = null) {
      const pose = !v.rolls, roule = v.anim !== anim && !pose;
      sur = gestes && (pose || v.rolls < 3) ? { ...gestes, pose } : null;
      el.classList.toggle('pose', pose);
      des.forEach((b, i) => {
        const d = b.firstChild, val = pose ? 5 : v.dice[i], garde = !pose && !!v.held[i];
        if (!d || Number(d.dataset.v) !== val || (roule && !garde)) { const neuf = dieFace(val); b.replaceChildren(neuf); if (roule && !garde && anim !== null) tumble(neuf); }
        b.classList.toggle('held', garde);
        b.disabled = !sur;
        b.setAttribute('aria-pressed', String(garde));
        b.setAttribute('aria-label', pose ? 'Lancer les dés' : `Dé : ${val}${garde ? ', gardé' : ''}`);
      });
      [...coups.children].forEach((x, i) => x.classList.toggle('fait', i < v.rolls));
      coups.setAttribute('aria-label', `Lancer ${v.rolls}/3`);
      if (v.anim !== anim) {
        clearTimeout(retard); tampon.textContent = '';
        const mot = pose ? '' : belle(v.dice);
        if (mot) retard = setTimeout(() => { tampon.textContent = mot; if (anim !== null) sfx.ok(); }, 850); // une fois les dés posés
      }
      const avant = anim; anim = v.anim;
      if (roule && avant !== null) sfx.rattle();
      return roule;
    },
    destroy() { clearTimeout(retard); },
  };
}

const HAUT = YAMS_CATS.filter((c) => c.up), BAS = YAMS_CATS.filter((c) => !c.up);

/**
 * La feuille d'un joueur, en papier : les chiffres à gauche, les combinaisons à droite. À son tour, chaque case libre montre ce
 * qu'elle rapporterait ; on la touche pour l'inscrire. maj({ cle, titre, feuille, des }, surCase | null) ; `cle` : à qui est la feuille.
 */
export function feuilleYams() {
  const lignes = {};
  let cle = null, sur = null;
  const ligne = (c) => {
    const val = h('b', { class: 'yf-v' });
    const l = { val, el: h('button', { class: 'yf-l', 'data-c': c.id, title: c.hint || null, onclick: () => sur && sur(c.id) }, c.up ? dieFace(c.up, 'xs') : null, h('span', null, c.up ? c.name.replace(' (1)', '') : COURT[c.id] || c.name), val), t: null };
    lignes[c.id] = l;
    return l.el;
  };
  const bVal = h('b', { class: 'yf-v' }), bonus = h('div', { class: 'yf-l yf-bonus' }, h('span', null, 'Bonus'), bVal);
  const titre = h('span', { class: 'jn-theme' });
  const el = h('div', { class: 'yf' }, titre, h('div', { class: 'yf-col' }, HAUT.map(ligne), bonus), h('div', { class: 'yf-col' }, BAS.map(ligne)));
  return {
    el,
    maj({ cle: k, titre: t, feuille, des }, surCase = null) {
      const neuve = k !== cle;
      cle = k; sur = surCase;
      dire(titre, t);
      for (const c of YAMS_CATS) {
        const l = lignes[c.id], v = feuille[c.id], fait = v != null, pts = !fait && surCase && des ? yamsScore(c.id, des) : null;
        const txt = fait ? String(v) : pts === null ? '' : String(pts);
        if (l.t !== txt) { l.t = txt; l.val.textContent = txt; }
        const etait = l.el.classList.contains('fait');
        l.el.className = 'yf-l' + (fait ? ' fait' + (v ? '' : ' nul') + ((etait && l.el.classList.contains('ecrit')) || (!etait && !neuve) ? ' ecrit' : '') : pts === null ? '' : ' ys-pick' + (pts ? '' : ' zero'));
        if (neuve) l.el.classList.remove('ecrit');
        l.el.disabled = pts === null;
        l.el.setAttribute('aria-label', `${c.name}${fait ? ` : ${v}` : pts === null ? '' : ` : inscrire ${pts}`}`);
      }
      const T = yamsTotals(feuille), b = T.bonus ? '+35' : `${T.upper}/63`;
      if (bVal.textContent !== b) bVal.textContent = b;
      bonus.classList.toggle('gagne', !!T.bonus);
    },
  };
}

/**
 * Les feuilles de tout le monde, côte à côte (télé, fin de partie) : une colonne par joueur, sous sa tête.
 * maj([{ p, nom }], feuilles, { cur, last })
 */
export function tableYams() {
  let figs = null, qui = '', cells = {}, tetes = {}, dernier = null;
  const el = h('div', { class: 'yt-cadre' });
  return {
    el,
    perso: (pid) => (figs ? figs.perso(pid) : null),
    maj(joueurs, feuilles, { cur = null, last = null } = {}) {
      const k = joueurs.map((x) => x.p.pid).join(), debut = k !== qui;
      if (debut) {
        qui = k; if (figs) figs.destroy();
        figs = figures({ tete: true }); cells = {}; tetes = {};
        const rangee = (id, nom, cls) => h('tr', { class: cls || '' }, h('th', { scope: 'row' }, nom), joueurs.map((x) => (cells[x.p.pid + ':' + id] = h('td', { 'data-pid': x.p.pid }))));
        el.replaceChildren(h('table', { class: 'yt', style: { '--n': joueurs.length }, 'data-n': joueurs.length <= 6 ? 'peu' : 'plein' },
          h('thead', null, h('tr', null, h('th'), joueurs.map((x) => (tetes[x.p.pid] = h('th', { scope: 'col', 'data-pid': x.p.pid }, figs.fig(x.p), h('span')))))),
          h('tbody', null, HAUT.map((c) => rangee(c.id, c.name)), rangee('bonus', 'Bonus', 'yt-b'), BAS.map((c) => rangee(c.id, c.name)), rangee('total', 'Total', 'yt-t'))));
      }
      for (const x of joueurs) {
        const f = feuilles[x.p.pid] || {}, T = yamsTotals(f), pid = x.p.pid;
        figs.fig(x.p); dire(tetes[pid].lastChild, x.nom);
        const mettre = (id, t) => { const c = cells[pid + ':' + id]; if (c.textContent !== t) c.textContent = t; };
        for (const c of YAMS_CATS) mettre(c.id, f[c.id] == null ? '' : String(f[c.id]));
        mettre('bonus', T.bonus ? '+35' : joueurs.length <= 6 ? `${T.upper}/63` : ''); mettre('total', String(T.total));
      }
      el.querySelectorAll('[data-pid]').forEach((e) => e.classList.toggle('cur', e.dataset.pid === cur));
      const d = last ? `${last.pid}:${last.c}` : null;
      if (d !== dernier) {
        const c = last && cells[d];
        el.querySelectorAll('.ecrit').forEach((e) => e.classList.remove('ecrit'));
        if (c && !debut) c.classList.add('ecrit');
        dernier = d;
      }
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** Une belle case : il saute ; un zéro : il fait la tête. */
export function reagirYams(perso, last) { if (perso && last) { if (last.v >= 25) perso.sauter(); else if (!last.v) perso.triste(); } }
