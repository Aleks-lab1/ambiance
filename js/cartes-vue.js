// Cartes à jouer au style de l'accueil (Le Roi, Plus ou moins, Le Bus) : les tables et les phrases, partagées par les téléphones, la
// télé (js/online/paquet.js) et un seul téléphone (js/games/roi.js, js/games/paquet.js). Chaque table est gardée d'une mise à jour
// à l'autre : seule la carte qui vient d'être tirée se retourne.
import { h, setText } from './ui.js';
import { settings, sip } from './store.js';
import { figures } from './partie.js';
import { cardEl, revealCard, STEPS } from './games/paquet.js';
import { rule } from './games/roi.js';

/** « de Bob », « d'Alice ». */
export const de = (N) => (/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(N) ? 'd\'' : 'de ') + N;
const id = (c) => (c ? c.r + c.s : '');
const pts = (n) => `${n} point${n > 1 ? 's' : ''}`;

/** Le verre du milieu : une couche de couleur par Roi tiré (sans alcool : les couronnes seulement). */
function verre() {
  const el = h('div', { class: 'ct-verre', role: 'img' }, h('div', { class: 'ct-coupe', 'aria-hidden': 'true' }, [0, 1, 2, 3].map((i) => h('i', { 'data-i': i }))), h('div', { class: 'ct-rois', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('span', null, '👑'))));
  return { el, set(n) {
    el.classList.toggle('sans', !settings.drink);
    el.setAttribute('aria-label', `${n} Roi${n > 1 ? 's' : ''} sur 4`);
    el.querySelectorAll('.ct-coupe i').forEach((e, i) => e.classList.toggle('on', i < n));
    el.querySelectorAll('.ct-rois span').forEach((e, i) => e.classList.toggle('on', i < n));
  } };
}

/** Le Roi : le paquet (on peut le toucher), la carte tirée, le verre du milieu ; sa règle dessous sur papier blanc.
 *  maj({ n, card, kings, left, de: { p, texte } | null }, surPioche | null) */
export function tableRoi() {
  const reste = h('b'), paquet = h('button', { class: 'ct-paquet', onclick: () => pioche && pioche() }, cardEl(null), reste);
  const lieu = h('div', { class: 'ct-lieu' }), v = verre(), regle = h('div', { class: 'ct-regle' });
  const el = h('div', { class: 'ct ct-roi' }, h('div', { class: 'ct-rang' }, paquet, lieu, v.el), regle);
  let pioche = null, cle = null, figs = null;
  return {
    el,
    maj(x, surPioche = null) {
      pioche = surPioche;
      paquet.disabled = !surPioche;
      paquet.setAttribute('aria-label', `Paquet : ${x.left} cartes`);
      paquet.classList.toggle('vide', !x.left);
      reste.textContent = String(x.left);
      v.set(x.kings);
      if (cle === x.n) return;
      const premier = cle === null;
      cle = x.n;
      if (figs) { figs.destroy(); figs = null; }
      if (!x.card) { lieu.replaceChildren(h('div', { class: 'ct-trou' })); regle.replaceChildren(h('p', { class: 'ct-attend' }, 'Le paquet est mélangé. Chaque carte a sa règle, et le 4e\u00a0Roi perd !')); return; }
      const R = rule(x.card.r), c = { ...x.card, m: R.emoji };
      lieu.replaceChildren(premier ? cardEl(c) : revealCard(c));
      figs = figures({ tete: true });
      regle.replaceChildren(h('div', { class: 'jn-carte ct-papier' + (premier ? '' : ' anim-late') },
        x.de ? h('span', { class: 'ct-de' }, figs.fig(x.de.p), h('span', null, x.de.texte)) : null, h('h3', null, R.t), h('p', null, R.d)));
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** Plus ou moins : la carte du moment, la suivante face cachée, et la file des cartes gagnées. maj({ n, cur, last, trail, streak }) */
export function tablePM() {
  const ici = h('div', { class: 'ct-lieu' }), suite = h('div', { class: 'ct-lieu' }), file = h('div', { class: 'ct-file', 'aria-hidden': 'true' }), dit = h('p', { class: 'ct-serie' });
  const el = h('div', { class: 'ct ct-pm' }, h('div', { class: 'ct-rang' }, ici, suite), h('div', { class: 'ct-gagne' }, file, dit));
  let cur = null, next = null, n = -1;
  return {
    el,
    maj(x) {
      if (id(x.cur) !== cur) { // la carte suivante vient prendre sa place
        const glisse = cur !== null && next === id(x.cur);
        cur = id(x.cur);
        const c = cardEl(x.cur, glisse ? 'ct-glisse' : 'ct-arrive');
        ici.replaceChildren(c);
      }
      const nx = x.last ? id(x.last.next) : '';
      if (next !== nx) {
        next = nx;
        suite.replaceChildren(x.last ? revealCard(x.last.next, x.last.ok ? 'good' : 'bad') : cardEl(null));
      }
      const t = x.trail.slice(-9);
      if (n !== x.trail.length || !x.trail.length) { n = x.trail.length; file.replaceChildren(...t.map((c, i) => cardEl(c, i === t.length - 1 ? 'pop-in' : ''))); }
      setText(dit, x.streak ? `🔥 ${x.streak} d'affilée` : 'Une égalité, c\'est perdu');
    },
    destroy() {},
  };
}

/** Le Bus : quatre fenêtres, une carte par fenêtre ; la tête du passager avance jusqu'à la porte.
 *  maj({ cards, step, phase, last, p }) ; phase 'play' | 'show' (raté) | 'won'. */
export function tableBus() {
  const fen = [0, 1, 2, 3].map((i) => h('div', { class: 'ct-fen', 'data-i': i })), place = h('span', { class: 'ct-passager' });
  const el = h('div', { class: 'ct ct-bus', role: 'img' }, h('div', { class: 'ct-caisse' }, h('div', { class: 'ct-fens' }, fen), h('div', { class: 'ct-allee', 'aria-hidden': 'true' }, place), h('i', { class: 'ct-phare' }), h('i', { class: 'ct-roue' }), h('i', { class: 'ct-roue' })));
  const vu = [null, null, null, null];
  let figs = null, qui = null, debut = true;
  return {
    el,
    maj(x) {
      const cle = x.p.pid;
      if (cle !== qui) { qui = cle; if (figs) figs.destroy(); figs = figures({ tete: true }); place.replaceChildren(figs.fig(x.p)); } else figs.fig(x.p);
      fen.forEach((f, i) => {
        const k = id(x.cards[i]) || 'dos';
        f.classList.toggle('ici', x.phase === 'play' && i === x.step);
        if (vu[i] === k) return;
        vu[i] = k;
        const rate = x.phase === 'show' && x.last && x.last.step === i;
        f.replaceChildren(x.cards[i] ? (debut ? cardEl(x.cards[i]) : revealCard(x.cards[i], rate ? 'bad' : 'good')) : h('span', { class: 'ct-dos' }, cardEl(null), h('b', null, String(i + 1))));
      });
      debut = false;
      place.style.setProperty('--i', x.phase === 'show' ? x.last.step : Math.min(3, x.step));
      el.dataset.phase = x.phase;
      el.setAttribute('aria-label', `Carte ${Math.min(4, x.step + 1)} sur 4`);
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

// ---------- Ce que dit la scène (js/defi-vue.js). q = { p, cle, suiv, plus, appel: « À toi ! », moi, nom } ----------
const base = (q) => ({ p: q.p, cle: q.cle, suiv: q.suiv, plus: q.plus, titre: q.appel });

export const sceneRoi = (v, q) => (v.phase === 'end'
  ? { ...base(q), suiv: null, etat: 'non', tampon: '4e Roi !', titre: 'Le 4e Roi !', sous: `${q.moi ? 'Tu dois' : q.nom ? q.nom + ' doit' : 'Qui l\'a tiré doit'} ${settings.drink ? 'boire le verre du milieu' : 'faire le gage du Roi au complet'}` }
  : { ...base(q), sous: q.autre ? 'À la pioche !' : 'Pioche une carte' });

export function scenePM(v, q) {
  if (v.last && !v.last.ok) return { ...base(q), etat: 'non', tampon: 'Raté !', titre: v.last.next.v === v.cur.v ? 'Égalité, perdu !' : 'Raté !', sous: `Gage : ${sip(v.streak + 1)}` };
  return { ...base(q), ...(v.last ? { etat: 'ok', tampon: 'Bien vu !' } : {}), sous: v.streak ? `Si c'est raté : ${sip(v.streak + 1)}` : 'La suivante : plus haute ou plus basse ?' };
}

export function sceneBus(v, q) {
  const essais = `${v.tries} essai${v.tries > 1 ? 's' : ''}`;
  if (v.phase === 'show') return { ...base(q), etat: 'non', tampon: 'Raté !', titre: 'Retour au début', sous: `Gage : ${sip(v.last.step + 1)}` };
  if (v.phase === 'won') return { ...base(q), etat: 'ok', tampon: 'Terminus !', titre: q.moi || !q.nom ? 'Tu descends !' : `${q.nom} descend !`, sous: `En ${essais}${v.pts ? `, +${pts(v.pts)}` : ''}` };
  return { ...base(q), sous: v.tries > 1 ? `Essai n°${v.tries}` : '4 cartes à la suite' };
}

/** La question du Bus, ou ce que gagne celui qui descend. */
export const questionBus = (v) => (v.phase === 'won' ? `${sip(4)} à distribuer !` : v.phase === 'show' ? STEPS[v.last.step].q : STEPS[v.step].q);

// ---------- Les boutons ----------
export const boutonsPM = (sur) => [false, true].map((up) => h('button', { class: 'btn btn-big ct-rep', onclick: () => sur(up) }, up ? '⬆️ Plus' : '⬇️ Moins'));
export const boutonsBus = (step, sur) => STEPS[step].opts.map((o) => h('button', { class: 'btn btn-big ct-rep', 'data-c': { rouge: 'rouge', noir: 'noir', '♥': 'coeur', '♦': 'coeur' }[o.id] || null, onclick: () => sur(o.id) }, step === 0 ? o.label.replace(/^\S+ /, '') : o.label));
