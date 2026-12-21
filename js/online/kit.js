// Petits outils partagés par les jeux en ligne.
import { h, norm, setText } from '../ui.js';
import { podium } from '../common.js';
import { sfx } from '../sfx.js';
import { makeDeck } from '../store.js';
import { creerPerso, clePerso } from '../perso.js';

const DECKS = new WeakMap();
/**
 * Pioche sans répétition, même d'une partie à l'autre : comme en local, les cartes déjà tirées sont
 * mémorisées dans le téléphone de l'hôte (makeDeck de store.js). `key` identifie le paquet (y mettre les
 * niveaux choisis) ; `items` = tableau, ou fonction qui le construit (appelée une fois par partie).
 * Même clé et même forme d'éléments que la version locale = mémoire partagée entre local et en ligne.
 */
export function drawNew(s, key, items) {
  let decks = DECKS.get(s);
  if (!decks) DECKS.set(s, (decks = {}));
  if (!decks[key]) decks[key] = makeDeck(key, typeof items === 'function' ? items() : items);
  return decks[key].next();
}

export const activePids = (room) => room.players.filter((p) => p.on).map((p) => p.pid);
export const playerOf = (room, pid) => room.players.find((p) => p.pid === pid);
export const addScore = (room, pid, n) => { const p = playerOf(room, pid); if (p) p.score += n; };
/** Le joueur s'est trompé (mauvaise réponse, vie perdue…) : son personnage fait la tête, à la télé et sur son téléphone
 * (compteur players[].oups, envoyé avec les vues). À appeler seulement quand l'erreur est publique (sinon à la révélation). */
export const oups = (room, pid) => { const p = playerOf(room, pid); if (p) p.oups = (p.oups || 0) + 1; };
export const isOn = (room, pid) => room.players.some((p) => p.pid === pid && p.on);

/**
 * Deux colonnes sur un écran large couché (ordinateur, télé, tablette) : `main` (le jeu) à gauche, `side` (résultats,
 * scores, boutons du chef) à droite. Sur un téléphone debout, les colonnes n'existent pas (`display: contents`) :
 * les éléments sont rangés exactement comme avant, l'un sous l'autre. `.seul` (fin de partie…) = une seule colonne.
 * Styles « Écrans de jeu : écran large ou bas » de css/jeux.css. Renvoie { el, main, side, seul(oui), patch(gauche, droite) }.
 */
export function cote(main = [], side = [], { centre = false } = {}) {
  const m = h('div', { class: 'jeu-main' }, ...main);
  const s = h('div', { class: 'jeu-side' }, ...side);
  const el = h('div', { class: 'jeu-cote' + (centre ? ' centre' : '') }, m, s); // centre : colonnes centrées en hauteur
  return {
    el, main: m, side: s,
    seul: (oui) => el.classList.toggle('seul', !!oui),
    /** Remplit les deux colonnes sans recréer ce qui y est déjà (champ de saisie gardé, voir patchChildren). */
    patch(gauche, droite) { patchChildren(m, gauche); patchChildren(s, droite); },
  };
}

/** Prochain joueur connecté après `cur` dans `order` (en boucle). */
export function nextOn(room, order, cur) {
  const i = order.indexOf(cur);
  for (let k = 1; k <= order.length; k++) {
    const p = order[(i + k + order.length) % order.length];
    if (isOn(room, p)) return p;
  }
  return cur;
}

const CARDS = new Map(); // contenu d'une carte → dernière carte créée avec ce contenu
/**
 * Carte colorée façon jeux de questions. Elle arrive en rebondissant (.anim) seulement quand elle est nouvelle :
 * beaucoup d'écrans la recréent à chaque mise à jour (un autre joueur vote, répond…) ; si la même carte est encore
 * affichée, la nouvelle copie ne rejoue pas son entrée (sinon la carte sautait à chaque action des autres).
 */
export function card(colors, kicker, big, ...extra) {
  const plain = (x) => x == null || typeof x === 'string' || typeof x === 'number';
  const k = plain(kicker) && plain(big) ? `${colors[0]}|${kicker}|${big}` : null;
  const prev = k && CARDS.get(k);
  const again = !!(prev && prev.isConnected);
  const el = h('div', { class: 'qcard' + (again ? '' : ' anim'), style: { '--g1': colors[0], '--g2': colors[1], minHeight: '0', padding: '22px 18px' } },
    kicker ? h('div', { class: 'kicker' }, kicker) : null,
    big != null ? h('div', { class: 'big' }, big) : null,
    ...extra);
  if (k) { CARDS.delete(k); CARDS.set(k, el); if (CARDS.size > 40) CARDS.delete(CARDS.keys().next().value); }
  return el;
}

/** Scores pour le podium ; me = le joueur de ce téléphone (pas quand on se passe un seul téléphone) ; perso = son
 *  personnage (js/perso.js), seulement en ligne (en se passant un téléphone, les joueurs n'en ont pas). */
export function ranking(r, g = null) {
  return r.players.map((p) => ({ name: p.name, score: p.score, me: !!g && !g.hotseat && p.pid === g.me, perso: p.perso }));
}

/** Écran de fin standard : podium des scores (spectacle, sons, confettis : js/podium.js) + boutons de l'hôte. */
export function endScreen(r, g, title = 'Fin de la partie !', extra = null) {
  return [
    h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🏆'), h('h2', null, title)),
    podium(ranking(r, g)),
    extra,
    g.hostBar(),
  ];
}

/** Pastille de compte à rebours synchronisée sur l'horloge de l'hôte. */
export function timerPill(g) {
  const el = h('span', { class: 'pill timer-num', style: { fontSize: '15px' } });
  let dl = 0, last = null;
  const iv = setInterval(() => {
    if (!dl) { el.textContent = ''; return; }
    const sec = Math.ceil(Math.max(0, dl - g.now()) / 1000);
    setText(el, '⏱ ' + sec);
    el.classList.toggle('low', sec <= 5);
    if (sec <= 3 && sec > 0 && sec !== last) { last = sec; sfx.tick(); }
  }, 200);
  return { el, set(d) { if (d !== dl) last = null; dl = d || 0; }, stop() { clearInterval(iv); } };
}

/** Bouton réservé à l'hôte (ou à un joueur autorisé). */
export function actBtn(g, label, a, cls = 'btn-soft') {
  return h('button', { class: 'btn btn-block ' + cls, onclick: () => g.send(typeof a === 'string' ? { type: a } : a) }, label);
}

export const waitHost = () => h('p', { class: 'status-line' }, '⏳ En attente de l\'hôte…');

// ---------- Écran télé (js/online/tv.js) ----------
/** Identifiant « personne » : view(room, s, TV_PID) = ce que voit un spectateur, sans aucun secret. */
export const TV_PID = '__tv';

/** La prédiction du joueur (La conquête, La course des radeaux) est en marche, sauf `window.__prediction = false` (tests) ou la clé
 * `ambiance:prediction` = « 0 » du téléphone (interrupteur de secours). */
export const predictionActive = () => {
  if (typeof window !== 'undefined' && window.__prediction === false) return false;
  try { return localStorage.getItem('ambiance:prediction') !== '0'; } catch { return true; }
};

/** Fin de partie à la télé : le podium en grand, centré (son spectacle, ses sons et ses confettis : js/podium.js). */
export function tvEnd(room) {
  return [h('div', { class: 'tv-end' }, h('h1', null, '🏆 Fin de la partie !'), h('div', { class: 'tv-podium' }, podium(ranking(room))))];
}

/** Compte à rebours de la télé : { el, set(deadline) } (tic-tac les 5 dernières secondes). */
export function tvTimer(g) {
  const el = h('div', { class: 'tv-timer hidden' });
  let deadline = 0, last = null;
  const iv = setInterval(() => {
    if (!deadline) return;
    const sec = Math.ceil(Math.max(0, deadline - g.now()) / 1000);
    el.textContent = String(sec);
    el.classList.toggle('low', sec <= 5);
    if (sec <= 5 && sec > 0 && sec !== last) { last = sec; sfx.tick(); }
  }, 200);
  return {
    el,
    set(d) { deadline = d || 0; el.classList.toggle('hidden', !deadline); if (!deadline) el.textContent = ''; },
    stop() { clearInterval(iv); },
  };
}

/**
 * Pastilles des joueurs, allumées pour ceux qui ont déjà répondu : { el, set(room, faits, exclus) }.
 * Les pastilles restent les mêmes d'une mise à jour à l'autre : seule celle qui s'allume s'anime.
 */
export function tvWho() {
  const el = h('div', { class: 'tv-who' });
  const chips = new Map();
  return {
    el,
    set(room, done, skip = []) {
      const d = new Set(done);
      const list = room.players.filter((p) => p.on && !skip.includes(p.pid));
      const keep = new Set(list.map((p) => p.pid));
      for (const [pid, c] of chips) if (!keep.has(pid)) { c.remove(); chips.delete(pid); }
      for (const p of list) {
        let c = chips.get(p.pid);
        if (!c) { c = h('span', { class: 'tv-chip' }); chips.set(p.pid, c); el.append(c); }
        c.classList.toggle('done', d.has(p.pid));
        const t = (d.has(p.pid) ? '✓ ' : '') + p.name;
        if (c.textContent !== t) c.textContent = t;
      }
    },
  };
}

/** Bandeau « à qui le tour » de la télé : grand emoji, prénom en gros et petite phrase dessous. */
export function tvTurn(emoji, who, sub = '', joueur = null) {
  const fig = joueur && joueur.pid ? persoTour(joueur, emoji) : h('span', { class: 'e' }, emoji);
  return h('div', { class: 'tv-turn' + (joueur && joueur.pid ? ' avec-perso' : '') }, fig, h('div', null, h('b', null, who), sub ? h('span', { class: 'sub' }, sub) : null));
}

// Personnage du joueur dont c'est le tour (tvTurn avec `joueur` = { pid, perso } de room.players) : debout, vivant,
// l'emoji du jeu en pastille à ses pieds. Beaucoup d'écrans refont tvTurn à chaque mise à jour : tant que c'est le tour
// du même joueur, c'est le même personnage qui est remis en place (il ne repart pas de zéro) ; un nouveau joueur
// arrive en sautant. Il réagit comme sa tête du classement (reactionTour, appelé par tv.js).
let tour = null; // { pid, habit, perso, el }
function persoTour(joueur, emoji) {
  const habit = clePerso(joueur.perso); // couleur et pièces
  if (!tour || tour.pid !== joueur.pid || !tour.el.isConnected) {
    const lite = document.documentElement.classList.contains('lite');
    const perso = creerPerso({ perso: joueur.perso, toucher: false, vivant: !lite });
    const neuf = !tour || tour.pid !== joueur.pid;
    tour = { pid: joueur.pid, habit, perso, el: perso.el };
    if (neuf) setTimeout(() => { if (tour && tour.perso === perso) perso.sauter(); }, 280);
  } else if (tour.habit !== habit) { tour.habit = habit; tour.perso.habiller(joueur.perso); }
  return h('span', { class: 'tv-turn-perso' }, tour.el, h('span', { class: 'e' }, emoji));
}

/** Réaction d'un joueur (tv.js, en même temps que sa tête du classement) : 'joie' | 'oups' | 'dort' | 'reveil'. */
export function reactionTour(pid, k) {
  if (!tour || tour.pid !== pid || !tour.el.isConnected) return;
  if (k === 'joie') tour.perso.sauter();
  else if (k === 'oups') tour.perso.triste();
  else tour.perso.dormir(k === 'dort');
}

/** Deux colonnes à la télé : le jeu à gauche, les explications à droite (l'une sous l'autre sur petit écran). */
export const tvSplit = (left, right, cls = '') => h('div', { class: 'tv-split ' + cls }, left, right);

/**
 * Barres de résultats qui grandissent : rows = [{ label, n, names, win }], total = nombre de votants.
 * Les barres partent de zéro et s'allongent à l'affichage.
 */
export function tvBars(rows, total) {
  const t = Math.max(1, total);
  const bars = rows.map((r) => {
    const fill = h('i');
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = (r.n / t) * 100 + '%'; }));
    return h('div', { class: 'tv-barrow' + (r.win ? ' win' : '') },
      h('span', { class: 'lb' }, r.label), h('span', { class: 'nb' }, r.pct ? Math.round((r.n / t) * 100) + ' %' : String(r.n)),
      h('span', { class: 'bar' }, fill),
      r.names && r.names.length ? h('span', { class: 'names' }, r.names.join(', ')) : null);
  });
  return h('div', { class: 'tv-bars' }, bars);
}

/** Grande phrase d'état de la télé (« Bob réfléchit… »), qui saute quand elle change. */
export function tvSay() {
  const el = h('div', { class: 'tv-say' });
  let cur = null;
  return { el, set(t) { if (cur === t) return; cur = t; setText(el, t); el.classList.remove('pop-in'); void el.offsetWidth; el.classList.add('pop-in'); } };
}

/**
 * Écran télé d'un jeu qui a une fin : les éléments `parts` dans une colonne, remplacés par le podium à la fin.
 * end(room, fini) → true si la partie est finie ; si une nouvelle partie recommence, les éléments reviennent.
 */
export function tvStage(root, ...parts) {
  const main = h('div', { class: 'tv-fill' }, ...parts);
  root.append(main);
  let ended = false;
  return {
    main,
    end(room, isEnd) {
      if (isEnd) { if (!ended) { ended = true; main.replaceChildren(...tvEnd(room)); } return true; }
      if (ended) { ended = false; main.replaceChildren(...parts); }
      return false;
    },
  };
}

// ---------- Mode « Sans parler » (versions écrites) ----------

/**
 * Remplace les enfants de `parent` par `kids` SANS déplacer ceux qui y sont déjà
 * (un champ de saisie réutilisé garde ainsi son texte, le focus et le clavier ouvert).
 */
export function patchChildren(parent, kids) {
  const list = [kids].flat(Infinity).filter((k) => k != null && k !== false && k !== true)
    .map((k) => (k instanceof Node ? k : document.createTextNode(String(k))));
  const keep = new Set(list);
  for (const c of [...parent.childNodes]) if (!keep.has(c)) c.remove();
  let ref = parent.firstChild;
  for (const k of list) {
    if (k === ref) { ref = ref.nextSibling; continue; }
    parent.insertBefore(k, ref);
  }
}

/** Champ de saisie + bouton, à créer UNE fois par écran et à réutiliser (avec patchChildren). */
export function textForm({ placeholder = 'Écris ici…', max = 60, button = 'Envoyer', area = false, onSubmit }) {
  const input = h(area ? 'textarea' : 'input', {
    class: 'input', placeholder, maxlength: String(max), autocomplete: 'off', enterkeyhint: 'send', spellcheck: 'true',
    ...(area ? { rows: 2, style: { minHeight: '64px' } } : {}),
  });
  const btn = h('button', { class: 'btn btn-primary', type: 'submit' }, button);
  let label = button; // texte affiché du bouton (textContent ne le dit plus quand un emoji est devenu une icône)
  const form = h('form', {
    class: 'chat-form', onsubmit: (e) => {
      e.preventDefault();
      const t = input.value.trim().replace(/\s+/g, ' ');
      if (!t) return;
      if (onSubmit(t) !== false) input.value = '';
    },
  }, input, btn);
  if (area) input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  return {
    form, input,
    setPlaceholder(p) { if (input.placeholder !== p) input.placeholder = p; },
    setButton(b) { if (label !== b) { label = b; setText(btn, b); } },
    clear() { input.value = ''; },
  };
}

const STOP = new Set(['les', 'des', 'une', 'aux', 'sur', 'par', 'pour', 'dans', 'avec', 'est', 'qui', 'que', 'the']);
const stem = (w) => w.replace(/(s|x)$/, '');

/**
 * Le texte utilise-t-il un des mots donnés (ou un mot de la même famille : pomme → pommier) ?
 * Renvoie le mot interdit trouvé, ou null.
 */
export function usesWord(text, words) {
  const toks = norm(text).split(' ').filter(Boolean).map(stem);
  for (const w of words) {
    const mots = norm(w).split(' ').filter(Boolean);
    const parts = mots.filter((x) => x.length >= 3 && !STOP.has(x)).map(stem);
    // Mot court tout seul (« Or » de Médaille et Trésor, « BD ») : seulement le mot exact.
    if (!parts.length && mots.length === 1 && mots[0].length === 2 && toks.includes(mots[0])) return w;
    for (const p of parts) {
      for (const t of toks) {
        if (t === p) return w;
        const [a, b] = t.length < p.length ? [t, p] : [p, t];
        let cp = 0;
        while (cp < a.length && a[cp] === b[cp]) cp++;
        // pomme → pommier, cheval → chevaux, chat → chaton (mais pas chat → château)
        if (a.length >= 5 && cp >= a.length - 1) return w;
        if (a.length === 4 && cp === 4 && b.length <= 6) return w;
      }
    }
  }
  return null;
}

/** Liste de petites bulles « Prénom : texte » (indices, mots…). */
export function clueList(items, g) {
  return h('div', { class: 'clue-list' }, items.map((c) => h('span', { class: 'cl' + (c.pid === g.me ? ' me' : '') + (c.cls ? ' ' + c.cls : '') },
    c.pid ? h('b', null, (c.pid === g.me && !g.hotseat ? 'Toi' : g.nameOf(c.pid)) + ' : ') : null, c.t)));
}
