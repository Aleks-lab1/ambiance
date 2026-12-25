// Le Pendu et Petit bac au style de l'accueil : morceaux partagés par les téléphones et la télé (js/online/mots.js) et par un seul
// téléphone (js/games/pendu.js, js/games/petitbac.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h, norm, setText } from './ui.js';
import { sip } from './store.js';
import { normWord } from './bonmot-core.js';
import { de, pluriel, remplir } from './partie.js';

// =====================================================================
// LE PENDU
// =====================================================================
export const MAX = 7; // nombre d'erreurs autorisées (étapes du dessin)
const RANGS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];
export const KEYS = [...RANGS.join('')];

// Dessin du pendu, étape par étape (0 à 7). anim : la dernière partie ajoutée se trace comme au crayon.
export function drawing(n, anim = false) {
  const parts = [
    '<path d="M10 115 H70 M30 115 V10 H80 V22" />',
    '<path d="M80 22 a10 10 0 1 1 0 20 a10 10 0 1 1 0 -20" />',
    '<path d="M80 42 V72" />',
    '<path d="M80 50 L66 62" />',
    '<path d="M80 50 L94 62" />',
    '<path d="M80 72 L68 92" />',
    '<path d="M80 72 L92 92" />',
    '<path d="M75 29 l3 3 m0 -3 l-3 3 M82 29 l3 3 m0 -3 l-3 3 M75 37 q5 -3 10 0" />',
  ];
  const k = Math.min(parts.length, n + 1);
  const shown = parts.slice(0, k).map((p, i) => (anim && i === k - 1 && n > 0 ? p.replace('<path ', '<path class="new" pathLength="1" ') : p));
  return `<svg viewBox="4 4 98 117" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-label="Erreurs : ${n}">${shown.join('')}</svg>`;
}

/** Le mot en cases : [{ c, miss }] pour une lettre (vide tant qu'elle n'est pas trouvée), { sp } pour une espace ou un signe. */
export function casesDuMot(mot, trouvees, tout = false) {
  return [...mot.toUpperCase()].map((ch) => {
    const b = normWord(ch);
    if (!b) return { sp: ch };
    const la = [...b].every((c) => trouvees.includes(c.toUpperCase())); // « œ » = O + E
    return { c: la || tout ? ch : '', miss: !la && tout };
  });
}

/**
 * La feuille de cahier : la potence dessinée à l'encre, les lettres ratées barrées à côté, le mot en dessous.
 * maj({ cle : un nouveau mot, slots, errors, rates: ['Z'…], etat: '' | 'ok' | 'non' })
 */
export function feuillePendu() {
  const dessin = h('div', { class: 'pd-dessin' }), reste = h('b', { class: 'pd-reste' }), rates = h('div', { class: 'pd-rates' });
  const mot = h('div', { class: 'pd-mot', role: 'img' }), tampon = h('em', { class: 'sus-tampon' });
  const el = h('div', { class: 'pd-papier' }, h('div', { class: 'pd-haut' }, dessin, h('div', { class: 'pd-cote' }, reste, rates, tampon)), mot);
  let cle = null, cases = [], erreurs = -1;
  return {
    el,
    maj({ cle: k, slots, errors, rates: l, etat = '' }) {
      const neuf = k !== cle;
      if (neuf) {
        cle = k; erreurs = -1; cases = [];
        const mots = [h('span', { class: 'pd-mot-la' })];
        for (const x of slots) {
          if (x.sp === ' ') { mots.push(h('span', { class: 'pd-mot-la' })); cases.push(null); continue; }
          const e = h('i', { class: x.sp ? 'signe' : '' }, x.sp || '');
          cases.push(x.sp ? null : e); mots[mots.length - 1].append(e);
        }
        mot.replaceChildren(...mots);
        mot.style.setProperty('--l', Math.max(...mots.map((m) => m.childElementCount), 6));
        rates.replaceChildren();
      }
      slots.forEach((x, i) => {
        const e = cases[i];
        if (!e || !x.c) return;
        if (!e.textContent) { e.textContent = x.c; e.style.setProperty('--k', neuf ? 0 : i); }
        const c = !x.miss ? 'la' : etat ? 'rate' : 'cache'; // cache : celui qui a choisi le mot le voit déjà
        if (e.className !== c) e.className = c;
      });
      mot.setAttribute('aria-label', slots.length ? `Mot : ${slots.map((x) => (x.sp != null ? x.sp : x.c || 'tiret')).join(' ')}` : '');
      if (errors !== erreurs) {
        const trace = erreurs >= 0 && errors > erreurs;
        erreurs = errors;
        dessin.innerHTML = drawing(errors, trace);
        if (trace) { el.classList.remove('oops'); void el.offsetWidth; el.classList.add('oops'); } else el.classList.remove('oops');
        reste.replaceChildren(h('span', null, String(MAX - errors)), MAX - errors > 1 ? 'erreurs possibles' : 'erreur possible');
      }
      while (rates.childElementCount < l.length) rates.append(h('s', null, l[rates.childElementCount]));
      el.dataset.etat = etat;
      tampon.textContent = etat === 'ok' ? 'Trouvé !' : etat === 'non' ? 'Pendu !' : '';
      tampon.classList.toggle('bon', etat === 'ok');
    },
  };
}

/** Le clavier AZERTY en touches de papier. maj({ tried, good, actif }) */
export function clavier(surTouche) {
  const t = {};
  const el = h('div', { class: 'kb pd-kb', role: 'group', 'aria-label': 'Lettres' }, RANGS.map((r) => h('div', { class: 'kb-row' }, [...r].map((k) => (t[k] = h('button', { class: 'kb-key', onclick: () => surTouche(k) }, k))))));
  return {
    el,
    maj({ tried, good, actif }) {
      el.classList.toggle('repos', !actif);
      for (const k of KEYS) {
        const vu = tried.includes(k);
        t[k].className = 'kb-key' + (vu ? (good.includes(k) ? ' good' : ' bad') : '');
        t[k].disabled = vu || !actif;
      }
    },
  };
}

/** Le clavier de l'ordinateur : touche une lettre. → fonction pour arrêter */
export function clavierPhysique(surTouche) {
  const f = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) return;
    const k = normWord(e.key || '').toUpperCase();
    if (KEYS.includes(k)) surTouche(k);
  };
  document.addEventListener('keydown', f);
  return () => document.removeEventListener('keydown', f);
}

/** Celui qui choisit le mot : la petite feuille qu'on garde pour soi. { el, dire(raison), vider(), focus() } */
export function choixMot(surMot, sous) {
  const input = h('input', { class: 'input', type: 'password', placeholder: 'Le mot secret', 'aria-label': 'Le mot secret', maxlength: '20', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const raison = h('p', { class: 'pd-raison', 'aria-live': 'polite' });
  const el = h('form', { class: 'pd-choix jn-carte', onsubmit: (e) => { e.preventDefault(); const w = input.value.trim(); if (w) { raison.textContent = ''; surMot(w, input); } } },
    h('h3', null, 'Ton mot secret'), h('p', null, sous), input, raison, h('button', { class: 'btn btn-primary btn-big', type: 'submit' }, 'C\'est parti !'));
  return { el, dire(t) { raison.textContent = t || ''; }, vider() { input.value = ''; raison.textContent = ''; }, focus() { input.focus(); } };
}

/** L'écran du Pendu : à gauche la scène et la feuille, à droite le clavier et les boutons (l'un sous l'autre au téléphone). */
export const ecranPendu = (sc, choix, papier, clav, info, dock) => h('div', { class: 'df pd' }, h('div', { class: 'df-g' }, sc.el, papier.el), h('div', { class: 'df-d' }, choix && choix.el, clav.el, info, dock));

/**
 * Ce que dit la scène du Pendu. v : la vue ; qui : { p, cle, suiv, moi } de celui qu'on montre ; nom(pid) ; me : ce téléphone (null : télé).
 */
export function scenePendu(v, qui, nom, me = null) {
  const N = nom(qui.p.pid), L = v.last;
  const plus = `Mot ${v.round} sur ${v.rounds}`, base = { p: qui.p, cle: qui.cle, plus };
  if (v.phase === 'choose') return { ...base, titre: qui.moi ? 'Choisis un mot' : `${N} choisit un mot`, sous: 'Les autres le devineront lettre par lettre.' };
  if (v.phase === 'over') {
    if (v.won) return { ...base, etat: 'ok', titre: qui.moi ? 'Tu as trouvé !' : `${N} a trouvé !`, sous: '+2 points pour la dernière lettre.' };
    if (v.chooser) return { ...base, etat: 'ok', titre: 'Personne n\'a trouvé', sous: `${qui.moi ? 'Tu gagnes' : N + ' gagne'} 3 points.` };
    return { ...base, etat: 'non', titre: 'Perdu !', sous: `Tout le monde prend ${sip(1)}.` };
  }
  const dit = !L ? (v.chooser && v.chooser !== me ? `Le mot ${de(nom(v.chooser))}` : 'Propose une lettre.')
    : L.good ? `Le ${L.k} est dans le mot, +1${qui.moi ? '. Encore une !' : ''}` : `Pas de ${L.k} dans le mot.`;
  return { ...base, joie: v.good.length, suiv: qui.suiv, titre: qui.moi ? 'À toi !' : `Au tour ${de(N)}`, sous: v.chooser && v.chooser === me ? (L ? `C'est ton mot. ${dit}` : 'C\'est ton mot : garde-le pour toi.') : dit };
}

// =====================================================================
// PETIT BAC
// =====================================================================
/** La lettre de la manche, en gros sur sa tuile. */
export const tuileLettre = (l, cls = '') => h('div', { class: 'bac-lettre ' + cls, 'aria-label': `Lettre ${l}` }, h('b', null, l));

/** Commence par la bonne lettre (2 lettres au moins) : la règle de l'hôte. */
export const debuteBien = (texte, letter) => { const n = norm(texte).replace(/ /g, ''); return n.length >= 2 && n[0] === letter.toLowerCase(); };

/**
 * La feuille à remplir : une ligne par catégorie. `textes` : ce qui était déjà écrit ; surSaisie(liste, vides) à chaque lettre,
 * surFin() sur Entrée à la dernière ligne. { el, inputs, liste() }
 */
export function feuilleBac(cats, letter, { textes = [], surSaisie, surFin }) {
  const liste = () => inputs.map((x) => x.value);
  const peindre = (i) => {
    const t = inputs[i].value.trim(), ok = debuteBien(t, letter), faux = !!t && norm(t).replace(/ /g, '')[0] !== letter.toLowerCase();
    lignes[i].dataset.etat = ok ? 'ok' : faux ? 'non' : '';
    aides[i].textContent = faux ? `Ça commence par ${letter}` : '';
  };
  const aides = cats.map(() => h('em'));
  // Entrée (« Suivant » du clavier du téléphone) passe à la ligne suivante, sans avoir à la toucher.
  const inputs = cats.map((c, i) => h('input', { class: 'bac-champ', placeholder: `${letter}…`, 'aria-label': c, value: textes[i] || '', maxlength: '40', autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: i < cats.length - 1 ? 'next' : 'done',
    oninput: () => { peindre(i); surSaisie(liste(), inputs.filter((x) => !x.value.trim()).length); },
    onkeydown: (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (inputs[i + 1]) inputs[i + 1].focus(); else { e.target.blur(); surFin(); } } }));
  const lignes = cats.map((c, i) => h('label', { class: 'bac-ligne' }, h('span', { class: 'bac-cat' }, h('span', null, c), aides[i]), inputs[i]));
  cats.forEach((_, i) => peindre(i));
  return { el: h('div', { class: 'bac-feuille pb-form' }, lignes), inputs, liste, vides: () => inputs.filter((x) => !x.value.trim()).length };
}

/** Les catégories à lire (télé, un seul téléphone). */
export const listeBac = (cats) => h('ol', { class: 'bac-feuille bac-liste', 'data-n': cats.length }, cats.map((c, i) => h('li', { style: { '--k': i } }, c)));

/** La correction, une petite feuille par catégorie : les réponses de chacun et leurs points. surTouche(ci, pid) : le chef corrige. */
export function correctionBac() {
  const el = h('div', { class: 'pb-cats' });
  let cle = null, zones = [];
  return {
    el,
    maj(k, cats, review, nom, surTouche = null) {
      if (k !== cle) { cle = k; zones = cats.map((c, i) => h('div', { class: 'bac-corr' })); el.replaceChildren(...cats.map((c, i) => h('section', { class: 'bac-papier' }, h('h3', null, c), zones[i]))); }
      zones.forEach((z, ci) => remplir(z, JSON.stringify(review[ci]) + !!surTouche, () => review[ci].map((x) => {
        const agit = surTouche && x.text;
        return h(agit ? 'button' : 'div', { class: 'pb-ans ' + (!x.text ? 'vide' : x.valid ? (x.pts === 2 ? 'uniq' : 'shared') : 'bad'), onclick: agit ? () => surTouche(ci, x.pid) : null },
          h('span', { class: 't' }, x.text || 'Rien'), h('span', { class: 'n' }, nom(x.pid)), h('span', { class: 's' }, x.pts ? `+${x.pts}` : '0'));
      })));
    },
  };
}
export const encoreCases = (n) => `Encore ${pluriel(n, 'case')}`;
export const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, t); } };
