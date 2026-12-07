// Le Bon Mot : dictionnaire et tirage des lettres (logique pure, sans interface).

/** Forme comparable d'un mot : minuscules, sans accents, lettres uniquement (« Éléphant » → « elephant »). */
export function normWord(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z]/g, '');
}

/** Décode la liste « front coding » de data/mots.js en tableau trié. */
export function decodeDico(s) {
  const out = [];
  let prev = '';
  let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s.charCodeAt(i);
    // Repère : 0-9 puis A-Z = nombre de lettres communes avec le mot précédent.
    const p = c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 90 ? c - 55 : -1;
    i++;
    if (p < 0) continue; // retour à la ligne
    let j = i;
    while (j < n) { const d = s.charCodeAt(j); if (d < 97 || d > 122) break; j++; }
    const w = prev.slice(0, p) + s.slice(i, j);
    out.push(w);
    prev = w;
    i = j;
  }
  return out;
}

// Nombre minimal de mots courants pour qu'un tirage soit jouable.
const MIN_COMMON = {
  start: { 1: 50, 2: 25, 3: 12 },
  end: { 1: 50, 2: 25, 3: 12 },
  in: { 1: 300, 2: 80, 3: 40 },
};

// « Finit par… » : fins trop faciles (pluriels, verbes conjugués) jamais tirées, et formes ignorées dans le compte.
const END_SKIP = /([sxz]|nt|ai|ee|era|ion)$/;
const INFLECTED = /(ons|ez|ais|ait|aient|ions|iez|rent|ent|ant|ee|ees|es|ai|as|era|erai|eras|eront|ont|[sxz])$/;

/** Les lettres imposées sont-elles respectées ? (mot et lettres déjà normalisés) */
export function fits(word, letters, pos = 'start') {
  return pos === 'in' ? word.includes(letters) : pos === 'end' ? word.endsWith(letters) : word.startsWith(letters);
}

/**
 * Difficulté d'un tirage, d'après le nombre de mots courants (ou de mots du thème) qui vont avec :
 * 0 « Trop ez », 1 « sava », 2 « C chaud là », 3 « C trop là ». Les deux derniers donnent du temps en plus.
 */
export const LEVELS = [
  { name: 'Trop ez', bonus: 0 }, { name: 'sava', bonus: 0 }, { name: 'C chaud là', bonus: 2 }, { name: 'C trop là', bonus: 4 },
];
export function levelOf(count, theme = false) {
  const t = theme ? [25, 12, 6] : [250, 80, 30];
  return count >= t[0] ? 0 : count >= t[1] ? 1 : count >= t[2] ? 2 : 3;
}

/** Longueur minimale d'un mot : 3 lettres (2 pour un thème : « os », « if »), et toujours plus long que les lettres imposées. */
export function minLength(letters, theme = false) {
  return Math.max(theme ? 2 : 3, letters.length + 1);
}

/** Mot écrit par le joueur à la suite (ou devant) des lettres imposées : le mot entier. */
export function composeWord(letters, typed, pos) {
  const t = String(typed || '');
  return pos === 'start' ? letters + t : pos === 'end' ? t + letters : t;
}

// Exemples faciles pour les lettres rares, peu présentes dans les mots courants.
const RARE = {
  k: ['kiwi', 'koala', 'karaté', 'kayak', 'kilo', 'ketchup'],
  w: ['wagon', 'western', 'whisky', 'week-end', 'wifi'],
  x: ['xylophone', 'xénophobe', 'xérès'],
  y: ['yaourt', 'yeux', 'yoga', 'yacht', 'yoyo'],
  z: ['zèbre', 'zoo', 'zéro', 'zone', 'zut'],
};

export function makeDico({ DICO, COMMUNS }) {
  const words = decodeDico(DICO);
  const common = COMMUNS.split(/\s+/).filter(Boolean).map((w) => ({ w, n: normWord(w) }));

  function lowerBound(x) {
    let lo = 0, hi = words.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (words[m] < x) lo = m + 1; else hi = m; }
    return lo;
  }

  /** Le mot (normalisé) existe-t-il ? */
  function has(n) { return words[lowerBound(n)] === n; }

  /** Mots du dictionnaire qui commencent par `prefix` (au plus `max`), hors `exclude`. */
  function withPrefix(prefix, { max = Infinity, exclude, minLen = minLength(prefix) } = {}) {
    const out = [];
    for (let i = lowerBound(prefix); i < words.length && words[i].startsWith(prefix) && out.length < max; i++) {
      const w = words[i];
      if (w.length >= minLen && !(exclude && exclude.has(w))) out.push(w);
    }
    return out;
  }

  // Tirages possibles pour chaque position et longueur, calculés à la demande.
  const cache = new Map();
  function candidates(pos, len) {
    const key = pos + len;
    if (cache.has(key)) return cache.get(key);
    const count = new Map();
    for (const { n } of common) {
      if (n.length <= len) continue;
      if (pos === 'end' && INFLECTED.test(n)) continue;
      const subs = new Set();
      if (pos === 'in') for (let i = 0; i + len <= n.length; i++) subs.add(n.slice(i, i + len));
      else if (pos === 'end') subs.add(n.slice(-len));
      else subs.add(n.slice(0, len));
      for (const s of subs) count.set(s, (count.get(s) || 0) + 1);
    }
    const min = MIN_COMMON[pos][len];
    const list = [...count].filter(([s, c]) => c >= min && !(pos === 'end' && END_SKIP.test(s))).map(([s, c]) => ({ s, w: Math.sqrt(c), c }));
    cache.set(key, list);
    return list;
  }

  /** Tire des lettres au hasard (les plus faciles un peu plus souvent), en évitant `recent`. */
  function draw(pos, len, recent = [], rnd = Math.random) {
    return pick(candidates(pos, len), recent, rnd).s;
  }

  /** Nombre de mots courants qui vont avec ces lettres (pour la difficulté du tirage). */
  const counts = new Map();
  function countFor(letters, pos) {
    const key = pos + ':' + letters;
    if (counts.has(key)) return counts.get(key);
    let c = 0;
    for (const { n } of common) if (n.length > letters.length && fits(n, letters, pos) && !(pos === 'end' && INFLECTED.test(n))) c++;
    counts.set(key, c);
    return c;
  }

  /** Quelques mots courants qui convenaient (pour montrer ce qu'on aurait pu dire). */
  function examples(letters, pos, used, k = 3, rnd = Math.random) {
    const mix = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const min = minLength(letters);
    const pool = [];
    for (const c of common) {
      if (c.n.length >= min && fits(c.n, letters, pos) && !used.has(c.n) && !(pos === 'end' && INFLECTED.test(c.n))) pool.push(c.w);
      if (pool.length >= 40) break;
    }
    mix(pool);
    if (pool.length < k && pos === 'start') {
      // Lettres rares (X, Y, W…) : quelques mots connus, sinon les plus courts du dictionnaire.
      const easy = mix((RARE[letters[0]] || []).filter((w) => fits(normWord(w), letters) && !used.has(normWord(w))));
      const more = withPrefix(letters, { max: 400, exclude: used }).sort((a, b) => a.length - b.length);
      for (const w of [...easy, ...more]) {
        if (pool.length >= k) break;
        if (!pool.some((p) => normWord(p) === normWord(w))) pool.push(w);
      }
    }
    return pool.slice(0, k);
  }

  /**
   * Mots en chaîne : lettres que le mot suivant doit reprendre.
   * On garde les `k` dernières lettres, ou moins si presque aucun mot ne commence ainsi.
   */
  function chainLetters(word, k, used) {
    for (let len = Math.min(k, word.length); len >= 1; len--) {
      const s = word.slice(-len);
      if (len === 1 || withPrefix(s, { max: 5, exclude: used }).length >= 5) return { letters: s, reduced: len < k };
    }
    return { letters: word.slice(-1), reduced: k > 1 };
  }

  /** Lettre de départ au hasard (parmi les lettres courantes). */
  function randomStart(rnd = Math.random) { return draw('start', 1, [], rnd); }

  /** Mots courants « jouables » (pas de forme conjuguée ni de participe) de longueur min à max. */
  function playable(min, max) {
    // Testé sur la forme sans accents : écarte conjugaisons, participes (« -ées ») et pluriels en « -es ».
    const VERB = /(ons|ez|ais|ait|aient|ions|iez|rent|ant|ee|ees|es|ai|as|era|erai|eras|eront|ont)$/;
    return common.filter(({ w, n }) => n.length >= min && n.length <= max && /^[a-zàâäçéèêëîïôöùûüÿœæ]+$/.test(w) && !VERB.test(n));
  }

  return { size: words.length, has, playable, withPrefix, candidates, draw, countFor, examples, chainLetters, randomStart };
}

/** Tirage pondéré (racine du nombre de mots : les plus faciles un peu plus souvent), en évitant `recent`. */
function pick(cands, recent = [], rnd = Math.random) {
  let list = cands.filter((c) => !recent.includes(c.s));
  if (!list.length) list = cands;
  let r = rnd() * list.reduce((a, c) => a + c.w, 0);
  for (const c of list) { r -= c.w; if (r <= 0) return c; }
  return list[list.length - 1];
}

// ---------------- Variante « Thème » ----------------
// Clé d'un mot de thème : sans accents ni séparateurs, et sans la marque du pluriel (« frites » = « frite »).
const themeKey = (n) => (n.length > 3 && /[sx]$/.test(n) ? n.slice(0, -1) : n);
// Métiers : formes féminines ramenées au masculin (« boulangère », « coiffeuse », « actrice », « avocate »).
const FEM = [[/trice$/, 'teur'], [/euse$/, 'eur'], [/iere$/, 'ier'], [/ere$/, 'er'], [/ienne$/, 'ien'], [/enne$/, 'en'], [/e$/, '']];
// Nombre minimal de mots du thème pour tirer des lettres (1 ou 2 lettres ; 3 lettres : trop peu de mots).
const MIN_THEME = { 1: 4, 2: 4 };

/** Outils des thèmes : `themes` = liste de js/data/bonmot-themes.js. */
export function makeThemes(themes) {
  const byId = new Map();
  for (const t of themes) {
    const words = t.words.map((w) => ({ w, n: normWord(w) })).filter((x) => x.n);
    byId.set(t.id, { ...t, list: words, keys: new Set(words.map((x) => themeKey(x.n))), cands: new Map() });
  }
  const get = (id) => byId.get(id);

  /** Le mot tapé (forme brute) est-il dans le thème ? */
  function has(id, raw) {
    const t = get(id);
    if (!t) return false;
    const n = normWord(raw);
    if (t.keys.has(themeKey(n)) || t.keys.has(n)) return true;
    // Pluriels en « -aux » : chevaux → cheval, coraux → corail.
    if (/aux$/.test(n) && n.length > 4 && (t.keys.has(n.slice(0, -3) + 'al') || t.keys.has(n.slice(0, -3) + 'ail'))) return true;
    if (t.fem) for (const [re, to] of FEM) { const m = themeKey(n).replace(re, to); if (m !== themeKey(n) && (t.keys.has(m) || t.keys.has(themeKey(m)))) return true; }
    return false;
  }

  function candidates(id, pos, len) {
    const t = get(id);
    const key = pos + len;
    if (t.cands.has(key)) return t.cands.get(key);
    const count = new Map();
    for (const { n } of t.list) {
      if (n.length <= len) continue;
      const subs = new Set();
      if (pos === 'in') for (let i = 0; i + len <= n.length; i++) subs.add(n.slice(i, i + len));
      else subs.add(pos === 'end' ? n.slice(-len) : n.slice(0, len));
      for (const s of subs) count.set(s, (count.get(s) || 0) + 1);
    }
    // « contient » une seule lettre : trop facile, on passe à 2 lettres.
    const ok = !(pos === 'in' && len < 2);
    const list = ok ? [...count].filter(([s, c]) => c >= (MIN_THEME[len] || 99) && !(pos === 'end' && /[sx]$/.test(s))).map(([s, c]) => ({ s, w: Math.sqrt(c), c })) : [];
    t.cands.set(key, list);
    return list;
  }

  /** Lettres pour ce thème : `len` lettres si possible, sinon moins (ou plus pour « contient »). → { s, c } */
  function draw(id, pos, len, recent = [], rnd = Math.random) {
    for (const l of pos === 'in' ? [Math.max(2, len), 2, 3] : [Math.min(2, len), 1]) {
      const c = candidates(id, pos, l);
      if (c.length) return pick(c, recent, rnd);
    }
    return pick(candidates(id, 'start', 1), recent, rnd);
  }

  /** Nombre de mots du thème qui vont avec ces lettres. */
  function countFor(id, letters, pos) {
    const t = get(id);
    return t ? t.list.filter((x) => x.n.length > letters.length && fits(x.n, letters, pos)).length : 0;
  }

  /** Quelques mots du thème qui convenaient. */
  function examples(id, letters, pos, used, k = 3, rnd = Math.random) {
    const t = get(id);
    if (!t) return [];
    const pool = t.list.filter((x) => x.n.length > letters.length && fits(x.n, letters, pos) && !used.has(x.n)).map((x) => x.w);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, k);
  }

  return { list: themes, get, has, candidates, draw, countFor, examples };
}

let themesP = null;
export const loadThemes = () => (themesP ||= import('./data/bonmot-themes.js').then((m) => makeThemes(m.default)).catch((e) => { themesP = null; throw e; }));

// Le dictionnaire (1,7 Mo) n'est chargé et décodé qu'une fois, en local comme en ligne.
let dicoP = null;
export const loadDico = () => (dicoP ||= import('./data/mots.js').then(makeDico).catch((e) => { dicoP = null; throw e; }));
