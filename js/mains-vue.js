// Chifoumi et Simon au style de l'accueil : les mains et le disque, partagés par les téléphones et la télé (js/online/soiree.js,
// js/online/live.js) et par un seul téléphone (js/games/soiree.js, js/games/sequence.js). Tout est gardé d'une mise à jour à l'autre.
import { h, setText } from './ui.js';
import { figures } from './partie.js';
import { couleurPerso } from './perso.js';
import { sfx, buzz } from './sfx.js';

const relancer = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

// =====================================================================
// CHIFOUMI
// =====================================================================
export const CHI = [{ id: 'pierre', n: 'Pierre' }, { id: 'feuille', n: 'Feuille' }, { id: 'ciseaux', n: 'Ciseaux' }];
export const beats = (a, b) => (a === 'pierre' && b === 'ciseaux') || (a === 'feuille' && b === 'pierre') || (a === 'ciseaux' && b === 'feuille');
/** Un mot du compte (« Chi… Fou… Mi ! »), en ms. */
export const MOT = 330;
// Mains : Phosphor Icons « fill » (hand-fist, hand-palm, hand-peace ; licence MIT), repère 256 × 256.
const DESSINS = {
  pierre: 'M232 120v8a104 104 0 0 1-104.37 104c-54-.19-98-42.06-103.12-94.78a4 4 0 0 1 5.56-4A35.94 35.94 0 0 0 72 122.59a35.92 35.92 0 0 0 53.94 2.33a40.36 40.36 0 0 0 12.87 13A47.94 47.94 0 0 0 120 176a8 8 0 0 0 8.67 8a8.21 8.21 0 0 0 7.33-8.26A32 32 0 0 1 168 144a8 8 0 0 0 8-8.53a8.18 8.18 0 0 0-8.25-7.47H160a24 24 0 0 1-24-24V88h64a32 32 0 0 1 32 32m-187.27 0C55.57 119.6 64 110.37 64 99.52v-23C64 65.63 55.57 56.4 44.73 56A20 20 0 0 0 24 76v24a20 20 0 0 0 20.73 20m56 0c10.84-.39 19.27-9.62 19.27-20.47v-47c0-10.85-8.43-20.08-19.27-20.47A20 20 0 0 0 80 52v48a20 20 0 0 0 20.73 20M176 52a20 20 0 0 0-20.73-20c-10.84.4-19.27 9.63-19.27 20.48V72h36a4 4 0 0 0 4-4Z',
  feuille: 'M216 104v48a88 88 0 0 1-176 0V64a16 16 0 0 1 32 0v56a8 8 0 0 0 16 0V32a16 16 0 0 1 32 0v80a8 8 0 0 0 16 0V48a16 16 0 0 1 32 0v80.67A48.08 48.08 0 0 0 128 176a8 8 0 0 0 16 0a32 32 0 0 1 32-32a8 8 0 0 0 8-8v-32a16 16 0 0 1 32 0',
  ciseaux: 'M96.55 36.14a16 16 0 0 1 11-19.52c8.61-2.46 17.65 3 20 11.65l16 59.78a4 4 0 0 1-3.18 5A31.8 31.8 0 0 0 128 98c-.56.37-1.1.76-1.64 1.17c-.33-.58-.67-1.16-1-1.72a31.74 31.74 0 0 0-14-11.72a3.94 3.94 0 0 1-2.25-2.62ZM80.4 176.65a16 16 0 0 0 3.23.33a16 16 0 0 0 3.17-31.68l-19.59-4a16 16 0 0 0-6.41 31.35Zm-19.6-53l34.64 7.07a16 16 0 1 0 6.4-31.35l-34.63-7.04a16 16 0 0 0-18.88 12.47a16 16 0 0 0 12.47 18.88Zm102-28.16l23.55 4.81a4 4 0 0 0 4.65-2.86l16.42-61.3a16 16 0 0 0-30.91-8.28l-16.8 62.7a4 4 0 0 0 3.1 4.96Zm37.34 31.74a23.9 23.9 0 0 0-15.67-11l-35.6-7.23a16 16 0 0 0-15.12 5a14 14 0 0 0-2.43 3.57a16 16 0 0 0 1.72 17a16.5 16.5 0 0 0 9.8 5.93l15.24 3.11a8.06 8.06 0 0 1 6.32 9.36a28 28 0 0 0 2.77 19a8.19 8.19 0 0 1-1.93 10.41a8 8 0 0 1-11.94-2.43a44 44 0 0 1-5.48-22.09l-8.55-1.86A31.78 31.78 0 0 1 119 142.32c-.38-.57-.73-1.15-1.06-1.74a32 32 0 0 1-6.87 4A32 32 0 0 1 83.63 193a32.3 32.3 0 0 1-6.43-.65l-19.59-4h-.06a2.61 2.61 0 0 0-3 3.57A80.19 80.19 0 0 0 128 240h.61c43.77-.33 79.39-36.62 79.39-80.9v-3.34a55.7 55.7 0 0 0-7.85-28.5Z',
};
/** Une main dessinée, à la couleur du joueur, cernée d'encre. */
export function main(quoi, perso) {
  const e = h('span', { class: 'ch-main', 'data-c': quoi, 'aria-hidden': 'true' }), d = DESSINS[quoi];
  e.innerHTML = `<svg viewBox="-4 -4 264 264"><path d="${d}" fill="#26114f" stroke="#26114f" stroke-width="26" stroke-linejoin="round"/><path d="${d}" fill="${couleurPerso((perso || {}).couleur)}"/></svg>`;
  return e;
}

/**
 * Toutes les mains autour de la table : poings fermés pendant le choix (levés chez ceux qui ont choisi), puis chacun montre la sienne.
 * maj([{ p, nom, pret, c: choix montré | null, etat: '' | 'gagne' | 'perd' | 'nul', dit, points, moi }]) ; compter(surMot) → promesse, « Chi… Fou… Mi ! ».
 */
export function mains() {
  const figs = figures({ tete: true }), vus = new Map();
  const el = h('div', { class: 'ch-mains' });
  const minuteurs = [];
  return {
    el,
    saute(pid) { const p = figs.perso(pid); if (p) p.sauter(); },
    triste(pid) { const p = figs.perso(pid); if (p) p.triste(); },
    maj(liste) {
      const n = liste.length;
      el.dataset.n = n <= 2 ? 'duo' : n <= 4 ? 'peu' : n <= 9 ? 'moyen' : 'plein';
      el.style.setProperty('--col', n <= 2 ? n : n <= 4 ? 2 : n <= 9 ? 3 : 4);
      el.style.setProperty('--col-l', n <= 5 ? n : Math.ceil(n / (n > 10 ? 3 : 2)));
      const ids = new Set(liste.map((x) => x.p.pid));
      for (const [pid, c] of vus) if (!ids.has(pid)) { c.el.remove(); vus.delete(pid); }
      for (const x of liste) {
        const pid = x.p.pid;
        let c = vus.get(pid);
        if (!c) {
          c = { quoi: '', place: h('span', { class: 'ch-place' }), nom: h('b'), dit: h('small'), pts: h('span', { class: 'ch-pts' }) };
          c.el = h('div', { class: 'ch-j', 'data-pid': pid }, c.place, h('span', { class: 'ch-qui' }, figs.fig(x.p), c.nom, c.pts), c.dit);
          vus.set(pid, c); el.append(c.el);
        } else figs.fig(x.p);
        const quoi = x.c || 'pierre';
        if (c.quoi !== quoi + (x.p.perso || {}).couleur) { c.quoi = quoi + (x.p.perso || {}).couleur; c.place.replaceChildren(main(quoi, x.p.perso)); }
        if (c.nom.textContent !== x.nom) c.nom.textContent = x.nom;
        c.dit.textContent = x.dit || '';
        c.pts.textContent = x.points == null ? '' : String(x.points);
        c.el.className = 'ch-j' + (x.pret ? ' pret' : '') + (x.c ? ' montre' : '') + (x.moi ? ' moi' : '');
        c.el.dataset.etat = x.etat || '';
      }
    },
    compter(surMot) {
      return new Promise((fini) => {
        ['Chi…', 'Fou…', 'Mi !'].forEach((m, i) => minuteurs.push(setTimeout(() => { surMot(m); relancer(el, 'pompe'); sfx.tick(); buzz(8); }, i * MOT)));
        minuteurs.push(setTimeout(() => { el.classList.remove('pompe'); fini(); }, 3 * MOT + 40));
      });
    },
    arret() { minuteurs.forEach(clearTimeout); minuteurs.length = 0; el.classList.remove('pompe'); },
    destroy() { minuteurs.forEach(clearTimeout); figs.destroy(); },
  };
}

/** Les trois cartes à toucher : pierre, feuille, ciseaux. choisi(id | null) ; bloque(oui). */
export function choixMains(perso, surChoix) {
  const b = CHI.map((c) => h('button', { class: 'ch-choix', 'data-c': c.id, 'aria-pressed': 'false', onclick: () => surChoix(c.id) }, main(c.id, perso), h('b', null, c.n)));
  return {
    el: h('div', { class: 'ch-cartes' }, b),
    choisi(id) { for (const e of b) e.setAttribute('aria-pressed', String(e.dataset.c === id)); },
    bloque(oui) { for (const e of b) e.disabled = !!oui; },
  };
}

// =====================================================================
// SIMON
// =====================================================================
export const PADS = [
  { c: '#ff4d6d', f: 329.63, n: 'rouge' },
  { c: '#22d39a', f: 261.63, n: 'vert' },
  { c: '#2ec5ff', f: 392.0, n: 'bleu' },
  { c: '#ffd23f', f: 523.25, n: 'jaune' },
];
/** Temps entre deux couleurs : plus la suite est longue, plus elle va vite (ms). */
export const seqStep = (len) => Math.max(260, 620 - len * 22);

/** Le disque : quatre grandes touches de couleur, un rond au milieu (compte à rebours, puis où on en est). */
export function simon(surTouche = null) {
  const minuteurs = new Set();
  const plusTard = (fn, ms) => { const t = setTimeout(() => { minuteurs.delete(t); fn(); }, Math.max(0, ms)); minuteurs.add(t); };
  const pads = PADS.map((p, i) => {
    const b = h(surTouche ? 'button' : 'div', { class: 'seq-pad', style: { '--p': p.c }, 'aria-label': surTouche ? p.n : null });
    if (surTouche) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); surTouche(i); });
      b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); surTouche(i); } });
    }
    return b;
  });
  const milieu = h('div', { class: 'seq-count', 'aria-live': 'polite' });
  const disque = h('div', { class: 'seq-grid' }, pads);
  const S = {
    el: h('div', { class: 'sm' }, disque, milieu),
    plusTard,
    arret() { minuteurs.forEach(clearTimeout); minuteurs.clear(); pads.forEach((b) => b.classList.remove('lit')); disque.classList.remove('shake'); },
    allume(i, ms = 320) { pads[i].classList.add('lit'); sfx.note(PADS[i].f, ms / 1000); plusTard(() => pads[i].classList.remove('lit'), ms); },
    /** '' : éteint, 'pret' : les touches attendent le doigt. */
    etat(e) { S.el.dataset.etat = e; },
    dire(t) { t = String(t); if (milieu.textContent !== t) milieu.textContent = t; },
    secoue() { relancer(disque, 'shake'); },
    /** 3, 2, 1 avant `dans` ms (les chiffres déjà passés sont sautés). */
    compte(dans, puis = null) {
      for (let k = 3; k >= 1; k--) {
        const at = dans - k * 1000;
        if (at < -900) continue;
        plusTard(() => { S.dire(k); relancer(milieu, 'pop'); sfx.beep(); buzz(15); }, at);
      }
      plusTard(() => { S.dire(''); if (puis) puis(); }, dans);
    },
    /** La suite s'allume, première couleur dans `dans` ms. */
    suite(seq, dans, pas, duree = pas * 0.7) { seq.forEach((c, k) => plusTard(() => S.allume(c, duree), dans + k * pas)); },
    destroy() { minuteurs.forEach(clearTimeout); minuteurs.clear(); },
  };
  return S;
}
