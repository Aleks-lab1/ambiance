// Perudo au style de l'accueil : l'annonce en cours, mes dés sous le gobelet, le choix d'une annonce, et tous les dés de la table
// qu'on retourne pour compter. Partagé par les téléphones et la télé (js/online/menteur.js). Tout est gardé d'une mise à jour à l'autre.
import { h, setText } from './ui.js';
import { sfx } from './sfx.js';
import { dieFace, tumble } from './common.js';
import { figures, remplir } from './partie.js';

const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const relancer = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
export const bonDe = (d, f, jokers) => d === f || (jokers && d === 1);
/** « 5 × [dé] » */
export const combien = (q, f) => h('span', { class: 'prd-n' }, h('b', null, String(q)), h('i', null, '×'), dieFace(f));

/** L'annonce en cours, en grand, dite par celui qui l'a faite. maj({ cle, bid, nom, p, avant: [{ nom, q, f }], info }) */
export function annonce() {
  const figs = figures({ tete: true });
  const qui = h('span', { class: 'jn-theme' }), gros = h('div', { class: 'prd-gros' }), avant = h('div', { class: 'prd-avant' });
  const el = h('div', { class: 'prd-annonce', 'aria-live': 'polite' }, qui, gros, avant);
  let vue = null;
  return {
    el,
    maj({ cle, bid, nom, p, avant: a, info }) {
      const k = `${cle}:${bid ? `${bid.pid}:${bid.q}:${bid.f}` : ''}`;
      remplir(qui, k + nom, () => (bid ? [figs.fig(p), `${nom === 'Toi' ? 'Tu annonces' : nom + ' annonce'}`] : 'Aucune annonce'));
      if (k !== vue) {
        gros.replaceChildren(bid ? combien(bid.q, bid.f) : h('p', null, info));
        if (vue !== null && bid) relancer(gros, 'neuf');
        vue = k;
      }
      remplir(avant, a.map((x) => x.nom + x.q + x.f).join(), () => a.map((x) => h('span', null, `${x.nom} `, h('b', null, `${x.q} ×`), dieFace(x.f, 'xs'))));
    },
    destroy: figs.destroy,
  };
}

/** Mes dés : le gobelet les secoue à chaque manche, puis se lève. On le touche pour les cacher ou les revoir. */
export function gobelet() {
  const des = h('span', { class: 'prd-des' }), mot = h('small'), tasse = h('span', { class: 'prd-tasse', 'aria-hidden': 'true' });
  tasse.innerHTML = '<svg viewBox="0 0 120 100"><path d="M22 92 34 14Q35 8 42 8H78Q85 8 86 14L98 92Z" fill="#8262e6" stroke="#26114f" stroke-width="5" stroke-linejoin="round"/><path d="M14 92H106" stroke="#26114f" stroke-width="9" stroke-linecap="round"/><path d="M30 40H90M27 58H93" stroke="#26114f" stroke-width="4" opacity=".45"/></svg>';
  const el = h('button', { class: 'prd-gob', onclick: () => { if (tard) return; cacher(!cache); sfx.clack(0.5); } }, des, tasse, mot);
  let cache = false, manche = null, k = null, tard = 0;
  function cacher(oui) { cache = oui; el.classList.toggle('cache', oui); el.setAttribute('aria-pressed', String(oui)); setText(mot, oui ? 'Touche pour voir tes dés' : 'Tes dés : touche pour les cacher'); }
  cacher(false);
  return {
    el,
    /** `vise` : la valeur que je suis en train d'annoncer (mes dés qui comptent sont allumés). */
    maj({ cle, des: d, vise = 0, jokers }) {
      el.hidden = !d.length;
      if (k !== cle + d.join()) { k = cle + d.join(); des.replaceChildren(...d.map((x) => dieFace(x, 'prd-de'))); }
      [...des.children].forEach((e, i) => e.classList.toggle('bon', !!vise && bonDe(d[i], vise, jokers)));
      if (manche !== cle) {
        manche = cle; clearTimeout(tard); tard = 0;
        if (d.length && !calme()) {
          cacher(true); relancer(el, 'secoue'); sfx.rattle();
          tard = setTimeout(() => { tard = 0; el.classList.remove('secoue'); cacher(false); [...des.children].forEach((e) => tumble(e, 380)); }, 850);
        } else cacher(false);
      }
    },
    destroy() { clearTimeout(tard); },
  };
}

/**
 * Le choix d'une annonce : combien, et de quelle valeur. Une annonce trop basse n'est jamais proposée : le nombre monte tout seul.
 * maj({ cle, bid, total, jokers }) ; choix() → { q, f } ou null (plus rien au-dessus) ; surChange() quand il change.
 */
export function choixAnnonce(surChange) {
  let p = { q: 1, f: 2 }, r = null, cle = null;
  const mini = (f) => (!r.bid ? 1 : f > r.bid.f ? r.bid.q : r.bid.q + 1);
  const moins = h('button', { class: 'prd-pas', 'aria-label': 'Moins', onclick: () => { p.q--; suite(); } }, '−'), plus = h('button', { class: 'prd-pas', 'aria-label': 'Plus', onclick: () => { p.q++; suite(); } }, '+');
  const nb = h('b', { class: 'prd-q', 'aria-live': 'polite' });
  const faces = [1, 2, 3, 4, 5, 6].map((f) => h('button', { class: 'prd-f', 'data-f': f, 'aria-label': `Valeur ${f}`, onclick: () => { p.f = f; p.q = Math.max(p.q, mini(f)); suite(); } }, dieFace(f)));
  const el = h('div', { class: 'prd-choix' }, h('div', { class: 'prd-combien' }, moins, nb, plus), h('div', { class: 'prd-faces' }, faces));
  const suite = () => { sfx.tick(); peindre(); surChange(); };
  function peindre() {
    nb.textContent = String(p.q);
    moins.disabled = p.q <= mini(p.f); plus.disabled = p.q >= r.total;
    faces.forEach((b, i) => { const f = i + 1; b.hidden = r.jokers && f === 1; b.disabled = mini(f) > r.total; b.classList.toggle('on', f === p.f); b.setAttribute('aria-pressed', String(f === p.f)); });
  }
  return {
    el,
    maj(x) {
      r = x;
      if (x.cle !== cle) { // juste au-dessus de l'annonce en cours
        cle = x.cle;
        const bas = x.jokers ? 2 : 1;
        p = !x.bid ? { q: 1, f: bas } : x.bid.f < 6 ? { q: x.bid.q, f: x.bid.f + 1 } : { q: x.bid.q + 1, f: bas };
      }
      peindre();
    },
    choix: () => (p.q <= r.total && p.q >= mini(p.f) ? { ...p } : null),
  };
}

/**
 * Tous les joueurs et leurs dés, face cachée ; à la révélation ils se retournent, et les bons s'allument un par un.
 * maj([{ p, nom, n, des | null, actif, perd }], { f, jokers } | null, surBon(k), surFin()) ; `cle` : une nouvelle révélation.
 */
export function tableDes() {
  const figs = figures({ tete: true }), vus = new Map(), el = h('div', { class: 'prd-table' });
  let minuteurs = [], revele = null;
  const plusTard = (f, ms) => minuteurs.push(setTimeout(f, ms));
  const oublier = () => { minuteurs.forEach(clearTimeout); minuteurs = []; };
  return {
    el, perso: figs.perso,
    maj(joueurs, cle = null, r = null, surBon = () => {}, surFin = () => {}) {
      el.dataset.n = joueurs.length <= 4 ? 'peu' : joueurs.length <= 6 ? 'moyen' : 'plein';
      const neuve = cle !== null && cle !== revele;
      if (cle !== revele) { oublier(); revele = cle; }
      const ids = new Set(joueurs.map((x) => x.p.pid)), bons = [];
      for (const [pid, c] of vus) if (!ids.has(pid)) { c.el.remove(); vus.delete(pid); }
      for (const x of joueurs) {
        let c = vus.get(x.p.pid);
        if (!c) {
          c = { nom: h('b'), des: h('span', { class: 'prd-rang' }), k: null };
          c.el = h('div', { class: 'prd-j', 'data-pid': x.p.pid }, figs.fig(x.p), c.nom, c.des);
          vus.set(x.p.pid, c); el.append(c.el);
        } else figs.fig(x.p);
        if (c.nom.textContent !== x.nom) c.nom.textContent = x.nom;
        const k = x.des ? 'v' + x.des.join('') : 'c' + x.n;
        if (c.k !== k) {
          c.k = k;
          c.des.replaceChildren(...(x.des ? x.des.map((d) => dieFace(d, 'prd-de vire')) : Array.from({ length: x.n }, () => h('i', { class: 'prd-dos' }))));
          c.des.setAttribute('aria-label', x.des ? x.des.join(', ') : `${x.n} dé${x.n > 1 ? 's' : ''}`);
        }
        c.el.classList.toggle('actif', !!x.actif); c.el.classList.toggle('sorti', !x.n && !x.des);
        if (neuve) c.el.classList.remove('perd');
        if (x.des && r) x.des.forEach((d, i) => { if (bonDe(d, r.f, r.jokers)) bons.push(c.des.children[i]); });
      }
      if (!neuve) return;
      const fin = () => { el.classList.add('compte'); for (const x of joueurs) vus.get(x.p.pid).el.classList.toggle('perd', !!x.perd); surFin(); };
      el.classList.remove('compte');
      const pas = calme() ? 0 : Math.min(330, 3200 / Math.max(1, bons.length)), debut = calme() ? 0 : 1000;
      bons.forEach((e, i) => plusTard(() => { e.classList.add('bon'); surBon(i + 1); }, debut + i * pas));
      plusTard(fin, debut + bons.length * pas + (calme() ? 0 : 450));
    },
    destroy() { oublier(); figs.destroy(); },
  };
}

/** Le compte : « Bob annonçait 5 × [dé] », et le nombre qui monte. */
export function compte() {
  const qui = h('span', { class: 'jn-theme' }), nb = h('b'), sur = h('span', { class: 'prd-sur' }), tampon = h('em', { class: 'sus-tampon' });
  const el = h('div', { class: 'prd-annonce prd-compte' }, qui, h('div', { class: 'prd-gros' }, nb, sur), tampon);
  return {
    el,
    ouvrir(cle, r, nom) {
      if (el.dataset.k === cle) return; el.dataset.k = cle;
      setText(qui, nom === 'Toi' ? 'Tu annonçais' : `${nom} annonçait`);
      nb.textContent = '0'; sur.replaceChildren('sur ', combien(r.q, r.f)); tampon.textContent = ''; el.classList.remove('ok', 'non');
    },
    monte(k) { nb.textContent = String(k); relancer(nb, 'monte'); sfx.clack(0.7); },
    fin(r) { nb.textContent = String(r.count); el.classList.add(r.bidOk ? 'ok' : 'non'); tampon.textContent = r.bidOk ? 'Vrai !' : 'Bluff !'; tampon.classList.toggle('bon', r.bidOk); },
  };
}
