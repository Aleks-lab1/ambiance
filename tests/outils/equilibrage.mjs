// Outil de mesure d'équilibrage des trois jeux .io (plan d'amélioration, lot 2.6) : le « pilote automatique de mesure » du moteur.
// Hors appli et hors `run-all.cjs` (plusieurs minutes) : on le relance à la main après chaque réglage pour voir ce qui a changé.
//   node tests/outils/equilibrage.mjs [slither|conquete|diep|tout] [--duree 420] [--graines 3] [--bots N] [--niveaux] [--mode ffa] [--json]
// Il fait jouer des mondes de ROBOTS SEULS (sans navigateur, comme les tests unitaires), lit des chiffres à 1, 3 et 7 minutes
// (un seul monde par graine, jalons relus pendant la partie), puis les compare à des CIBLES (✓ / ⚠). Les cibles sont PROVISOIRES :
// ce sont des fourchettes « raisonnables » tirées des mesures déjà faites (lots 2.1 à 2.4), pas des vérités. Avec des robots, on
// ne voit pas le ressenti d'un humain : les statistiques locales de l'appli (« Mes statistiques ») servent à ça, après quelques parties.
import * as S from '../../js/slither-core.js';
import * as C from '../../js/conquete-core.js';
import * as D from '../../js/diep-core.js';

export const GRAINES = [0.13, 0.42, 0.77, 0.31, 0.58, 0.91, 0.07, 0.66];
export const JALONS = [60, 180, 420];
const ECH = 2; // secondes entre deux relevés (domination, 40 %)

const med = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const moy = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const arr = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

// ---------- Adaptateurs : ce qui change d'un jeu à l'autre ----------
const ADAPT = {
  slither: {
    nom: 'Slither.io', bots: S.BOTS_DEFAUT, pas: S.REGLAGES.pas,
    creer: (g, o) => S.creerMonde([], o.bots, { hasard: () => g, niveau: o.niveau }),
    avancer: (w) => S.pas(w, S.REGLAGES.pas, () => null, true),
    robots: (w) => w.e,
    vivant: (e) => e.vivant,
    taille: (w, e) => e.taille, // cm
    morts(w, st, sortie) {
      for (const ev of w.ev) {
        if (ev.n <= st.n || ev.k !== 'mort') continue;
        const e = w.e[ev.e];
        sortie.push({ t: w.t, cause: ev.comment || 'corps', vie: e.bilan ? e.bilan.duree : 0, mesure: e.bilan ? e.bilan.max : 0 });
      }
      st.n = w.evn;
    },
    titres: (w) => S.titresFin(w).length,
    groupeNiveau: (e, niv) => { if (e.ia) e.ia.niv = niv; },
    unite: 'cm',
  },
  conquete: {
    nom: 'Paper.io (La conquête)', bots: 5, pas: C.REGLAGES.pas,
    creer: (g, o) => C.creerMonde([], o.bots, { hasard: () => g, niveau: o.niveau, but: 75 }),
    avancer: (w) => C.pas(w, C.REGLAGES.pas, () => null, true),
    robots: (w) => w.e,
    vivant: (e) => e.vivant,
    taille: (w, e) => (e.cnt / (w.W * w.H)) * 100, // % de la carte
    morts(w, st, sortie) {
      for (const ev of w.ev) {
        if (ev.n <= st.n || ev.k !== 'perdu') continue;
        const e = w.e[ev.e];
        sortie.push({ t: w.t, cause: ev.comment || 'autre', vie: e.bilan ? e.bilan.duree : 0, mesure: e.bilan ? (e.bilan.maxCases / (w.W * w.H)) * 100 : 0 });
      }
      st.n = w.evn;
    },
    titres: (w) => C.titresFin(w).length,
    groupeNiveau: (e, niv) => { if (e.ia) e.ia.niv = niv; },
    unite: '%',
  },
  diep: {
    nom: 'Diep.io', bots: D.BOTS_DEFAUT, pas: D.REGLAGES.pas,
    creer: (g, o) => D.creerMonde([], o.bots, { mode: o.mode || 'ffa', seed: Math.round(g * 100) + 1 }),
    avancer: (w) => D.pas(w),
    robots: (w) => w.tanks.filter((t) => !t.closer && !t.dominator),
    vivant: (t) => t.vivant,
    taille: (w, t) => t.niv, // niveau
    morts(w, st, sortie) {
      for (const t of w.tanks) {
        if (t.closer || t.dominator) continue;
        const avant = st.morts.get(t.id) || 0;
        if (t.morts > avant && t.deathInfo) sortie.push({ t: w.t, cause: t.deathInfo.cause || 'autre', vie: t.deathInfo.tempsVie, mesure: t.deathInfo.niv });
        st.morts.set(t.id, t.morts);
      }
    },
    titres: (w) => D.titresFin(w).length,
    unite: 'niv.',
  },
};

// ---------- Une partie de robots seuls ----------
/** Joue un monde jusqu'au dernier jalon et rend ce qui a été relevé en route. */
export function jouer(jeu, graine, { bots, niveau = 'difficile', mode, jalons = JALONS, niveaux = false } = {}) {
  const A = ADAPT[jeu];
  const o = { bots: bots != null ? bots : A.bots, niveau, mode };
  const w = A.creer(graine, o);
  const robots = A.robots(w);
  if (niveaux && A.groupeNiveau) { // duel : un tiers de chaque niveau dans le même monde
    const n = robots.length;
    robots.forEach((e, i) => A.groupeNiveau(e, i < n / 3 ? 'normal' : i < (2 * n) / 3 ? 'difficile' : 'expert'));
  }
  const st = { n: 0, morts: new Map() };
  const morts = [], photos = [], ratios = [], parts = [];
  const fin = Math.max(...jalons), nPas = Math.round(fin / A.pas), tous = Math.round(ECH / A.pas);
  let jal = 0;
  const groupes = niveaux && A.groupeNiveau ? { normal: [], difficile: [], expert: [] } : null; // Diep.io n'a pas de niveau de robots
  for (let i = 1; i <= nPas; i++) {
    A.avancer(w);
    A.morts(w, st, morts);
    const t = i * A.pas;
    if (i % tous === 0) {
      const v = robots.filter((e) => A.vivant(e)).map((e) => A.taille(w, e)).sort((a, b) => b - a);
      if (v.length >= 2 && v[1] > 0) ratios.push(v[0] / v[1]);
      if (jeu === 'conquete') parts.push({ t, max: v[0] || 0 });
    }
    if (jal < jalons.length && t >= jalons[jal] - 1e-9) {
      const vivants = robots.filter((e) => A.vivant(e));
      const tailles = vivants.map((e) => A.taille(w, e));
      const photo = { t: jalons[jal], tailles, titres: A.titres(w), ratios: ratios.slice(), morts: morts.filter((m) => m.t <= t + 1e-9) };
      if (jeu === 'diep') photo.scores = vivants.map((e) => e.score);
      if (groupes) {
        photo.niveaux = { normal: [], difficile: [], expert: [] };
        robots.forEach((e, k) => { photo.niveaux[k < robots.length / 3 ? 'normal' : k < (2 * robots.length) / 3 ? 'difficile' : 'expert'].push({ taille: A.vivant(e) ? A.taille(w, e) : 0, morts: e.morts || 0 }); });
      }
      photos.push(photo);
      jal++;
    }
  }
  const a40 = jeu === 'conquete' ? (parts.find((p) => p.max >= 40) || {}).t || null : null;
  return { graine, nRobots: robots.length, photos, a40 };
}

// ---------- Mesure : toutes les graines, chiffres agrégés par jalon ----------
export function mesurer(jeu, { graines = GRAINES.slice(0, 3), jalons = JALONS, ...opts } = {}) {
  if (!ADAPT[jeu]) throw new Error('jeu inconnu : ' + jeu);
  const parties = graines.map((g) => jouer(jeu, g, { ...opts, jalons }));
  const res = { jeu, nom: ADAPT[jeu].nom, unite: ADAPT[jeu].unite, graines, jalons, robots: parties[0].nRobots, jalonsMesures: [] };
  jalons.forEach((t, j) => {
    const ph = parties.map((p) => p.photos[j]);
    const morts = ph.flatMap((p) => p.morts);
    const causes = {};
    for (const m of morts) causes[m.cause] = (causes[m.cause] || 0) + 1;
    const tailles = ph.flatMap((p) => p.tailles);
    const rat = ph.flatMap((p) => p.ratios);
    const m = {
      t,
      mortsParRobotParMin: arr(morts.length / (parties.length * res.robots * (t / 60)), 3),
      causes: Object.fromEntries(Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, arr(n / Math.max(1, morts.length) * 100, 0)])),
      vieMediane: arr(med(morts.map((x) => x.vie)), 1),
      mesureMortMoyenne: arr(moy(morts.map((x) => x.mesure)), 1),
      tailleMediane: arr(med(tailles), 1), tailleMax: arr(Math.max(0, ...tailles), 1),
      domination: rat.length ? arr(rat.filter((r) => r > 2).length / rat.length * 100, 0) : null, // % du temps où le 1er fait plus de 2 fois le 2e
      rapport12: arr(med(rat), 2),
      titres: arr(moy(ph.map((p) => p.titres)), 1),
    };
    if (jeu === 'diep') m.scoreMedian = arr(med(ph.flatMap((p) => p.scores || [])), 0);
    if (jeu === 'conquete') m.partiesA40 = parties.filter((p) => p.a40 != null && p.a40 <= t).length;
    if (opts.niveaux && ph.every((p) => p.niveaux)) {
      m.niveaux = {};
      for (const n of ['normal', 'difficile', 'expert']) {
        const g = ph.flatMap((p) => p.niveaux[n]);
        m.niveaux[n] = { taille: arr(moy(g.map((x) => x.taille)), 1), morts: arr(moy(g.map((x) => x.morts)), 2) };
      }
    }
    res.jalonsMesures.push(m);
  });
  if (jeu === 'conquete') res.tempsA40 = arr(med(parties.map((p) => p.a40).filter((x) => x != null)), 0);
  if (jeu === 'conquete') res.a40Sur = `${parties.filter((p) => p.a40 != null).length}/${parties.length}`;
  return res;
}

// ---------- Cibles (PROVISOIRES) ----------
// `jalon` : minutes de la mesure concernée ; `lire(m, res)` : le chiffre ; `min` / `max` : la fourchette ; `texte` : ce que ça veut dire.
const au = (res, s) => res.jalonsMesures.find((m) => m.t === s) || res.jalonsMesures[res.jalonsMesures.length - 1];
// Ordre des niveaux : le bruit d'un petit échantillon (5 robots par niveau) ne doit pas faire échouer la cible,
// d'où la tolérance de 5 % : expert ≥ normal × 1,05 et chaque niveau au moins à 95 % du précédent.
export function ordreNiveaux(n) {
  const t = (k) => n[k].taille;
  return t('expert') >= t('normal') * 1.05 && t('expert') >= t('difficile') * 0.95 && t('difficile') >= t('normal') * 0.95 ? 1 : 0;
}

export const CIBLES = {
  slither: [
    { cle: 'mortsParRobotParMin', jalon: 180, lire: (m) => m.mortsParRobotParMin, min: 0.02, max: 1.5, texte: 'un robot meurt de temps en temps (ni jamais, ni toutes les 40 s)' },
    { cle: 'domination', jalon: 420, lire: (m) => m.domination, max: 30, texte: 'le 1er fait plus de 2 fois le 2e moins de 30 % du temps' },
    { cle: 'titres', jalon: 180, lire: (m) => m.titres, min: 1, max: 4, texte: '1 à 4 titres de fin à 3 minutes' },
    { cle: 'niveaux', jalon: 180, lire: (m) => (m.niveaux ? ordreNiveaux(m.niveaux) : null), min: 1, texte: 'expert au-dessus de normal, difficile pas en dessous de normal, à 5 % près (à lancer avec --niveaux)' },
  ],
  conquete: [
    { cle: 'mortsParRobotParMin', jalon: 180, lire: (m) => m.mortsParRobotParMin, min: 0.05, max: 3, texte: 'un robot perd son terrain de temps en temps' },
    { cle: 'domination', jalon: 420, lire: (m) => m.domination, max: 30, texte: 'le 1er fait plus de 2 fois le 2e moins de 30 % du temps' },
    { cle: 'tempsA40', jalon: 420, lire: (m, res) => res.tempsA40, min: 90, texte: 'personne n\'atteint 40 % avant 1 min 30 (sinon la partie finit trop vite)' },
    { cle: 'titres', jalon: 180, lire: (m) => m.titres, min: 1, max: 4, texte: '1 à 4 titres de fin à 3 minutes' },
    { cle: 'niveaux', jalon: 180, lire: (m) => (m.niveaux ? ordreNiveaux(m.niveaux) : null), min: 1, texte: 'expert au-dessus de normal, difficile pas en dessous de normal, à 5 % près (à lancer avec --niveaux)' },
  ],
  diep: [
    { cle: 'mortsParRobotParMin', jalon: 180, lire: (m) => m.mortsParRobotParMin, min: 0.05, max: 2, texte: 'un robot est détruit de temps en temps' },
    { cle: 'domination', jalon: 420, lire: (m) => m.domination, max: 40, texte: 'le 1er fait plus de 2 fois le 2e moins de 40 % du temps' },
    { cle: 'niveau', jalon: 180, lire: (m) => m.tailleMediane, min: 8, max: 35, texte: 'niveau médian à 3 minutes : ni bloqué au départ, ni déjà au maximum' },
    { cle: 'titres', jalon: 180, lire: (m) => m.titres, min: 1, max: 4, texte: '1 à 4 titres de fin à 3 minutes' },
  ],
};

/** Applique les cibles : [{ cle, jalon, valeur, ok (true / false / null = non mesuré), texte }]. */
export function evaluer(res) {
  return (CIBLES[res.jeu] || []).map((c) => {
    const m = au(res, c.jalon * 1);
    const v = m ? c.lire(m, res) : null;
    const ok = v == null ? null : (c.min == null || v >= c.min) && (c.max == null || v <= c.max);
    return { cle: c.cle, jalon: m ? m.t : null, valeur: v, ok, texte: c.texte, min: c.min, max: c.max };
  });
}

const min = (s) => (s >= 60 ? `${Math.round(s / 6) / 10} min` : `${s} s`);
export function rapport(res) {
  const L = [];
  L.push(`━━ ${res.nom} : ${res.robots} robots, ${res.graines.length} graines, jalons ${res.jalons.map(min).join(' · ')}`);
  for (const m of res.jalonsMesures) {
    const c = Object.entries(m.causes).map(([k, n]) => `${k} ${n} %`).join(', ') || 'aucune mort';
    L.push(`  ${min(m.t).padEnd(7)} morts/robot/min ${String(m.mortsParRobotParMin).padEnd(6)} · vie médiane ${m.vieMediane == null ? '–' : m.vieMediane + ' s'} · ${res.unite} médiane ${m.tailleMediane} (max ${m.tailleMax}) · 1er > 2×2e ${m.domination == null ? '–' : m.domination + ' %'} du temps · titres ${m.titres}`);
    L.push(`          causes : ${c}`);
    if (m.scoreMedian != null) L.push(`          score médian ${m.scoreMedian}`);
    if (m.niveaux) L.push(`          niveaux : ${Object.entries(m.niveaux).map(([k, v]) => `${k} ${v.taille} ${res.unite} / ${v.morts} mort(s)`).join(' · ')}`);
  }
  if (res.a40Sur) L.push(`  40 % atteints dans ${res.a40Sur} parties, en ${res.tempsA40 == null ? '–' : res.tempsA40 + ' s'} (médiane)`);
  for (const c of evaluer(res)) {
    const f = [c.min != null ? `≥ ${c.min}` : '', c.max != null ? `≤ ${c.max}` : ''].filter(Boolean).join(' et ');
    L.push(`  ${c.ok == null ? '·' : c.ok ? '✓' : '⚠'} ${c.cle} = ${c.valeur == null ? 'non mesuré' : c.valeur} à ${c.jalon == null ? '–' : min(c.jalon)} (cible ${f}) : ${c.texte}`);
  }
  return L.join('\n');
}

// ---------- Ligne de commande ----------
async function cli(args) {
  const opt = (nom, d) => { const i = args.indexOf('--' + nom); return i >= 0 ? args[i + 1] : d; };
  const jeux = args[0] && !args[0].startsWith('--') && args[0] !== 'tout' ? [args[0]] : Object.keys(ADAPT);
  const duree = Number(opt('duree', 420));
  const jalons = JALONS.filter((j) => j < duree).concat(duree);
  const graines = GRAINES.slice(0, Math.max(1, Number(opt('graines', 3))));
  const o = { graines, jalons, niveaux: args.includes('--niveaux') };
  if (opt('bots')) o.bots = Number(opt('bots'));
  if (opt('mode')) o.mode = opt('mode');
  const sortie = [];
  for (const j of jeux) {
    const t0 = Date.now();
    const r = mesurer(j, o);
    r.secondes = Math.round((Date.now() - t0) / 1000);
    sortie.push(r);
    if (!args.includes('--json')) console.log(rapport(r) + `\n  (calculé en ${r.secondes} s)\n`);
  }
  if (args.includes('--json')) console.log(JSON.stringify(sortie, null, 1));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) await cli(process.argv.slice(2));
