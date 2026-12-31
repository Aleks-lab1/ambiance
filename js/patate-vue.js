// Patate chaude au style de l'accueil : les joueurs assis autour de la table, le thème au milieu, la bombe qui saute de l'un à
// l'autre. Le même écran pour les téléphones et la télé (js/online/live.js) ; un seul téléphone (js/games/patate.js) : la bombe en grand.
import { h, setText } from './ui.js';
import { figures } from './partie.js';
import { bombView } from './bombe.js';
import { sfx } from './sfx.js';

/** L'explosion : une étoile de feu et « BOUM ! ». */
export const boum = () => h('span', { class: 'ptt-boum', 'aria-hidden': 'true' }, h('i'), h('i'), h('b', null, 'BOUM !'));

/** Le thème, sur sa carte de papier. */
export const carteTheme = (t) => h('div', { class: 'qcard anim ptt-carte' }, h('span', { class: 'jn-theme' }, t.kicker), h('div', { class: 'big', style: { '--l': t.text.length } }, t.text.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»')));

/**
 * La mèche : tic-tac de plus en plus rapide. lancer(début, fin, à moi ?) → la bombe rougit et tremble sur la fin ; jamais le temps qui
 * reste. `aMoi()` : c'est moi qui l'ai (tic-tac tout de suite ; sinon seulement quand ça chauffe).
 */
export function meche(g, bombe, aMoi = () => true) {
  let timer = null, n = 0;
  return {
    lancer(debut, fin) {
      clearTimeout(timer);
      bombe.state('live');
      const pas = () => {
        const f = Math.min(1, Math.max(0, (g.now() - debut) / (fin - debut)));
        bombe.set(1, '', f > 0.65);
        if (aMoi()) { if (n++ % 2) sfx.tick(); else sfx.tock(); } else if (f > 0.45) sfx.tick();
        timer = setTimeout(pas, Math.max(110, 620 - 520 * f));
      };
      pas();
    },
    stop() { clearTimeout(timer); timer = null; },
  };
}

/**
 * La table : la moitié des joueurs derrière la carte, l'autre devant (moi en premier) ; la bombe fait le tour.
 * maj({ gens: [{ p, nom, points }], porteur, theme, cle, boum }, surTouche | null) : on touche quelqu'un pour lui lancer la bombe.
 */
export function table({ grand = false } = {}) {
  const figs = figures({ tete: !grand }), B = bombView(), vus = new Map();
  const vol = h('div', { class: 'ptt-vol' }, B.el), haut = h('div', { class: 'ptt-rang' }), bas = h('div', { class: 'ptt-rang bas' }), carte = h('div', { class: 'ptt-lieu' });
  const el = h('div', { class: 'ptt' + (grand ? ' grand' : '') }, haut, carte, bas, vol);
  let chez = null, cle = null, touche = null, eclat = null, range = '';
  function placer(saute) {
    const c = vus.get(chez);
    if (!c || !el.clientWidth) return;
    const a = el.getBoundingClientRect(), b = c.fig.getBoundingClientRect(), z = a.width / el.offsetWidth || 1;
    vol.classList.toggle('saute', saute);
    vol.style.transform = `translate(${((b.left + b.width / 2 - a.left) / z).toFixed(1)}px, ${((b.top - a.top) / z).toFixed(1)}px)`;
    if (saute) { B.el.classList.remove('hop'); void B.el.offsetWidth; B.el.classList.add('hop'); }
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => placer(false)) : null;
  if (ro) ro.observe(el);
  return {
    el, bombe: B, perso: figs.perso,
    maj(v, surTouche = null) {
      touche = surTouche;
      const ids = v.gens.map((x) => x.p.pid), n = ids.length, nb = Math.ceil(n / 2);
      for (const [pid, c] of vus) if (!ids.includes(pid)) { c.el.remove(); vus.delete(pid); }
      for (const x of v.gens) {
        let c = vus.get(x.p.pid);
        if (!c) {
          c = { fig: figs.fig(x.p), nom: h('b'), pts: h('small') };
          c.el = h('button', { class: 'ptt-j', 'data-pid': x.p.pid, onclick: () => touche && touche(x.p.pid) }, c.fig, h('span', { class: 'ptt-nom' }, c.nom, c.pts));
          vus.set(x.p.pid, c);
        } else figs.fig(x.p);
        if (c.nom.textContent !== x.nom) c.nom.textContent = x.nom;
        const pts = String(x.points); if (c.pts.textContent !== pts) c.pts.textContent = pts;
        c.el.className = `ptt-j${x.p.pid === v.porteur ? ' porte' : ''}`;
        c.el.disabled = !touche || x.p.pid === v.porteur;
        c.el.setAttribute('aria-label', c.el.disabled ? x.nom : `Lancer la bombe à ${x.nom}`);
      }
      const place = ids.join();
      if (place !== range) { // on tourne comme les aiguilles d'une montre : devant de droite à gauche, puis derrière de gauche à droite
        range = place;
        bas.replaceChildren(...ids.slice(0, nb).reverse().map((pid) => vus.get(pid).el));
        haut.replaceChildren(...ids.slice(nb).map((pid) => vus.get(pid).el));
        el.dataset.n = n <= 4 ? 'peu' : n <= 8 ? 'moyen' : n <= 12 ? 'plein' : 'foule';
      }
      const neuf = v.cle !== cle;
      if (neuf) { cle = v.cle; carte.replaceChildren(carteTheme(v.theme)); }
      const saute = !neuf && !!chez && chez !== v.porteur && !v.boum;
      chez = v.porteur;
      placer(saute);
      if (!!v.boum !== !!eclat) {
        if (eclat) { eclat.remove(); eclat = null; } else { eclat = boum(); vol.append(eclat); B.state('boom'); }
      }
      el.classList.toggle('boum', !!v.boum);
    },
    destroy() { if (ro) ro.disconnect(); figs.destroy(); },
  };
}

/** Un seul téléphone : le thème et la bombe en grand. maj({ theme, boum }) */
export function grosseBombe(theme) {
  const B = bombView(), lieu = h('div', { class: 'ptt-seule' }, B.el), titre = h('h2'), sous = h('p');
  return {
    el: h('div', { class: 'ptt-un' }, carteTheme(theme), lieu, h('div', { class: 'pt-dit', 'aria-live': 'polite' }, titre, sous)),
    bombe: B,
    dire(a, b) { setText(titre, a); setText(sous, b); },
    exploser() { B.state('boom'); lieu.append(boum()); },
  };
}
