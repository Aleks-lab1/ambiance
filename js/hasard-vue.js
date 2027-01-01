// Chwazi et la Boîte à outils au style de l'accueil : morceaux partagés par les téléphones, la télé (js/online/hasard.js) et un seul
// téléphone (js/games/doigt.js, js/games/outils.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h, seg, stepper, setText } from './ui.js';
import { dieFace, tumble, TEAM_COLORS } from './common.js';
import { figures, suspects, remplir } from './partie.js';
import { sfx, buzz } from './sfx.js';

const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const relancer = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

/** Les équipes tirées au sort : une case par équipe, ses joueurs dedans. maj(cle, [[{ p, nom, moi }]]) */
export function groupes() {
  const el = h('div', { class: 'grp' });
  let figs = null;
  return {
    el,
    maj(cle, equipes) {
      remplir(el, cle, () => {
        if (figs) figs.destroy();
        figs = figures({ tete: true });
        el.dataset.n = equipes.length; el.dataset.g = [].concat(...equipes).length > 8 ? 'foule' : '';
        let k = 0;
        return equipes.map((l, i) => h('div', { class: 'grp-e' + (l.some((x) => x.moi) ? ' moi' : ''), style: { '--e': TEAM_COLORS[i] } }, h('b', null, `Équipe ${i + 1}`),
          h('div', { class: 'grp-gens' }, l.map((x) => h('span', { class: 'grp-j', style: { '--k': k++ } }, figs.fig(x.p), h('span', null, x.nom))))));
      });
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

/**
 * Le tirage au sort de Chwazi : une lumière court d'un joueur à l'autre et s'arrête sur celui qui commence ; l'ordre de jeu ; les équipes.
 * maj(cle, res, gens: [{ p, nom, moi }], { anime, surFin }) ; res : { winner } | { order } | { teams } (des pid).
 */
export function tirage() {
  const rang = suspects(), G = groupes(), el = h('div', { class: 'tirage' });
  let cle = null, t = null;
  const montrer = (res, gens) => rang.maj((res.order ? res.order.map((pid) => gens.find((x) => x.p.pid === pid)).filter(Boolean) : gens).map((x, i) => ({ p: { ...x.p, name: x.nom },
    num: res.order ? i + 1 : '', cls: res.winner ? (x.p.pid === res.winner ? 'sorti' : 'autre') : x.moi ? 'sorti' : '', tampon: res.winner === x.p.pid ? 'Commence !' : '', bon: true })));
  return {
    el,
    maj(c, res, gens, { anime = true, surFin = () => {} } = {}) {
      if (c === cle) return;
      cle = c; clearTimeout(t);
      const qui = (pid) => gens.find((x) => x.p.pid === pid);
      if (res.teams) { el.replaceChildren(G.el); G.maj(c, res.teams.map((l) => l.map(qui).filter(Boolean))); surFin(); return; }
      el.replaceChildren(rang.el);
      const fin = () => { montrer(res, gens); if (res.winner) { const p = rang.perso(res.winner); if (p) p.sauter(); } surFin(); };
      if (!res.winner || !anime || calme() || gens.length < 2) { fin(); return; }
      rang.maj(gens.map((x) => ({ p: { ...x.p, name: x.nom } })));
      // La lumière fait au moins deux tours, ralentit, et s'arrête sur le gagnant.
      const cases = [...rang.el.children], but = gens.findIndex((x) => x.p.pid === res.winner), pas = Math.max(9, cases.length * 2);
      let k = 0;
      const d = (((but - pas) % cases.length) + cases.length) % cases.length;
      const suite = () => {
        cases.forEach((e, i) => e.classList.toggle('lum', i === (d + k) % cases.length));
        sfx.tick();
        if (k++ < pas) t = setTimeout(suite, 55 + Math.pow(k / pas, 3) * 260); else t = setTimeout(() => { cases.forEach((e) => e.classList.remove('lum')); fin(); }, 340);
      };
      suite();
    },
    stop() { clearTimeout(t); cle = null; },
    destroy() { clearTimeout(t); rang.destroy(); G.destroy(); },
  };
}

// =====================================================================
// BOÎTE À OUTILS
// =====================================================================
export const TOOLS = [
  { value: 'des', label: '🎲 Dés' }, { value: 'piece', label: '🪙 Pièce' }, { value: 'equipes', label: '👥 Équipes' }, { value: 'chrono', label: '⏱ Chrono' }, { value: 'scores', label: '🔢 Points' },
];
export const CHRONO = [30, 60, 120, 180, 300, 600];
export const fmt = (ms) => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const TOUR = 2 * Math.PI * 45;

/**
 * Les cinq outils, un seul montré. `agir(action)` : les mêmes actions que js/online/hasard.js (absent à la télé) ; `chef` : choisit l'outil,
 * règle, compte les points ; `plus` : boutons en plus sous les points (un seul téléphone).
 * maj(v, { chef, gens: [{ p, nom, moi }], nom(pid) }) ; v = la vue de la Boîte à outils.
 */
export function outils(g, { agir = null, tele = false, plus = null } = {}) {
  let v = null, x = null, vus = null, aTirer = null, minuteurs = [];
  const plusTard = (f, ms) => { const t = setTimeout(() => { minuteurs = minuteurs.filter((z) => z !== t); f(); }, ms); minuteurs.push(t); };
  const bouton = (texte, a, cls = 'btn-primary btn-big') => h('button', { class: 'btn ' + cls, onclick: () => agir(a) }, texte);
  const onglets = h('div', { class: 'otl-tabs' }), corps = h('div', { class: 'otl-corps' }), reglage = h('div', { class: 'otl-reglage' }), dit = h('p', { class: 'otl-dit', 'aria-live': 'polite' }), dock = h('div', { class: 'host-dock otl-dock' });
  const el = h('div', { class: 'otl' }, onglets, reglage, corps, dit, tele ? null : dock);
  const dire = (t) => { if (dit.dataset.t !== t) { dit.dataset.t = t; setText(dit, t); } };
  const qui = (pid, mot) => (pid ? `${mot} ${x.gens.some((y) => y.moi && y.p.pid === pid) ? 'par toi' : `par ${x.nom(pid)}`}` : '');

  // Dés : la piste, les mêmes dés tant qu'on ne relance pas.
  const des = h('div', { class: 'dice-row otl-des' }), total = h('b', { class: 'otl-total' });
  const lancer = agir && !tele ? () => agir({ type: 'roll' }) : null;
  const piste = h('div', { class: 'otl-piste', onclick: lancer }, des, total);
  function peindreDes(neuf) {
    const d = v.dice, somme = d.vals.length > 1 ? `Total ${d.vals.reduce((a, b) => a + b, 0)}` : '';
    if (des.dataset.k !== String(d.k)) {
      des.dataset.k = String(d.k); des.dataset.n = d.vals.length;
      const l = d.vals.map((n) => dieFace(n));
      des.replaceChildren(...l);
      total.textContent = neuf ? '' : somme;
      if (neuf) { l.forEach((e) => tumble(e)); sfx.rattle(); buzz(30); const k = d.k; plusTard(() => { if (v.dice.k === k) { total.textContent = somme; relancer(total, 'monte'); } }, 780); }
    }
    dire(d.by ? qui(d.by, d.vals.length > 1 ? 'Lancés' : 'Lancé') : tele ? 'Lance les dés depuis ton téléphone' : '');
  }

  // Pièce : elle saute, tourne sur elle-même et retombe du bon côté.
  const figs = figures({ tete: true });
  const piece = h('div', { class: 'otl-piece' }, h('span', { class: 'otl-cote' }, figs.fig({ pid: 'piece', perso: { couleur: 'orange' } }), h('b', null, 'Face')), h('span', { class: 'otl-cote pile' }, h('i', null, '1'), h('b', null, 'Pile')));
  const saut = h('button', { class: 'otl-saut', 'aria-label': 'Lancer la pièce', disabled: !agir, onclick: () => agir && agir({ type: 'flip' }) }, piece);
  let angle = 0;
  function peindrePiece(neuf) {
    const c = v.coin, pile = c.res === 'PILE', but = pile ? 180 : 0;
    const fini = () => dire(c.res ? `${pile ? 'Pile' : 'Face'} !${c.by ? ' ' + qui(c.by, 'Lancée') : ''}` : tele ? 'Lance la pièce depuis ton téléphone' : 'Pile ou face ?');
    if (piece.dataset.k !== String(c.k)) {
      piece.dataset.k = String(c.k);
      const vole = neuf && !calme();
      angle += (vole ? 1440 : 0) + ((but - (angle % 360)) + 360) % 360;
      piece.style.transition = vole ? '' : 'none';
      piece.style.transform = `rotateX(${angle}deg)`;
      if (neuf) { sfx.swoosh(); if (vole) relancer(saut, 'vole'); dire('…'); const k = c.k; plusTard(() => { if (v.coin.k === k && v.tab === 'piece') { fini(); sfx.ok(); buzz(40); } }, vole ? 1000 : 0); return; }
    }
    if (!c.until || g.now() >= c.until) fini();
  }

  // Équipes
  const G = groupes(), promesse = h('p', { class: 'otl-vide' }), places = h('div', { class: 'otl-equipes' }, promesse, G.el);
  function peindreEquipes(neuf) {
    const t = v.teams;
    promesse.hidden = !!t.list; G.el.hidden = !t.list;
    setText(promesse, `${t.n} équipes, tirées au sort parmi ${x.gens.length} joueur${x.gens.length > 1 ? 's' : ''}`);
    if (t.list) G.maj('t' + t.k, t.list.map((l) => l.map((pid) => x.gens.find((y) => y.p.pid === pid) || { p: { pid, on: false }, nom: x.nom(pid) })));
    if (neuf) sfx.pop();
    const mien = t.list ? t.list.findIndex((l) => x.gens.some((y) => y.moi && l.includes(y.p.pid))) : -1;
    dire(mien >= 0 && !tele ? `Tu es dans l'équipe ${mien + 1}` : '');
  }

  // Chrono : l'anneau se vide.
  const heure = h('b', { class: 'otl-heure' });
  const cadran = h('div', { class: 'otl-chrono' }, h('span', { html: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="reste" cx="50" cy="50" r="45" transform="rotate(-90 50 50)"/></svg>' }), heure);
  const reste = cadran.querySelector('.reste');
  reste.style.strokeDasharray = TOUR;
  let sec = null;
  function tourner() {
    if (!v || v.tab !== 'chrono') return;
    const c = v.chrono, ms = c.run ? c.end - g.now() : c.left, t = fmt(ms), bas = c.run && ms < 10000;
    if (heure.textContent !== t) heure.textContent = t;
    reste.style.strokeDashoffset = TOUR * (1 - Math.max(0, Math.min(1, ms / (c.secs * 1000))));
    cadran.classList.toggle('low', bas);
    const s = Math.ceil(ms / 1000);
    if (c.run && s !== sec && s <= 5 && s > 0) sfx.tick();
    sec = s;
  }
  const iv = setInterval(tourner, 100);
  function peindreChrono(neuf) {
    const c = v.chrono;
    tourner();
    if (neuf) { sfx.fanfare(); buzz([300, 100, 300, 100, 300]); }
    dire(c.run ? 'C\'est parti !' : c.left <= 0 ? 'Temps écoulé !' : c.left < c.secs * 1000 ? 'En pause' : x.chef ? '' : 'Le chef lance le chrono');
  }

  // Points : une ligne par joueur, gardée.
  const lignes = new Map(), liste = h('div', { class: 'otl-points' });
  function peindrePoints() {
    const max = Math.max(0, ...x.gens.map((y) => y.p.score)), ids = new Set(x.gens.map((y) => y.p.pid));
    liste.dataset.n = tele && x.gens.length > 10 ? 'foule' : x.gens.length > (tele ? 5 : 8) ? 'plein' : '';
    for (const [pid, l] of lignes) if (!ids.has(pid)) { l.el.remove(); lignes.delete(pid); }
    const ordre = tele ? x.gens.slice().sort((a, b) => b.p.score - a.p.score) : x.gens;
    for (const y of ordre) {
      let l = lignes.get(y.p.pid);
      if (!l) {
        l = { nom: h('b'), n: h('span', { class: 'otl-n' }), moins: null, plus: null };
        const pas = (d) => h('button', { class: 'otl-pm', 'aria-label': d > 0 ? 'Plus' : 'Moins', onclick: () => { agir({ type: 'score', pid: y.p.pid, d }); if (d > 0) sfx.tick(); else sfx.tock(); } }, d > 0 ? '+' : '−');
        l.moins = pas(-1); l.plus = pas(1);
        l.el = h('div', { class: 'otl-l' }, figs.fig(y.p), l.nom, l.n);
        lignes.set(y.p.pid, l); liste.append(l.el);
      } else figs.fig(y.p);
      const tient = !!(agir && x.chef) && !tele;
      if (tient !== !!l.moins.parentNode) { if (tient) { l.el.insertBefore(l.moins, l.n); l.el.append(l.plus); } else { l.moins.remove(); l.plus.remove(); } }
      if (l.nom.textContent !== y.nom) l.nom.textContent = y.nom;
      const t = String(y.p.score);
      if (l.n.textContent !== t) { const avant = l.n.textContent; l.n.textContent = t; if (avant) relancer(l.n, 'monte'); }
      l.el.classList.toggle('tete', max > 0 && y.p.score === max);
      if (tele) liste.append(l.el);
    }
    dire(x.chef || tele ? '' : 'Le chef compte les points');
  }

  const PLACES = { des: piste, piece: saut, equipes: places, chrono: cadran, scores: liste };
  function peindreBoutons() {
    const t = v.tab, c = v.chrono;
    if (tele) { remplir(onglets, t, () => h('b', { class: 'otl-titre' }, TOOLS.find((o) => o.value === t).label)); return; }
    remplir(onglets, `${t}:${x.chef}`, () => (x.chef ? seg(TOOLS, t, (tab) => agir({ type: 'tab', tab })) : h('b', { class: 'otl-titre' }, TOOLS.find((o) => o.value === t).label)));
    remplir(reglage, `${t}:${x.chef}:${t === 'chrono' ? c.secs : ''}`, () => (!x.chef ? [] : t === 'des' ? [h('b', null, 'Combien ?'), stepper(v.dice.n, 1, 6, (n) => agir({ type: 'diceN', n }))]
      : t === 'equipes' ? [h('b', null, 'Combien ?'), stepper(v.teams.n, 2, 6, (n) => agir({ type: 'teamsN', n }))]
        : t === 'chrono' ? seg(CHRONO.map((s) => ({ value: s, label: s < 60 ? s + ' s' : s / 60 + ' min' })), c.secs, (secs) => agir({ type: 'chrono', op: 'set', secs })) : []));
    reglage.hidden = !reglage.childElementCount;
    remplir(dock, `${t}:${x.chef}:${c.run}:${c.left > 0 && c.left < c.secs * 1000}`, () => (t === 'des' ? bouton('Lancer les dés', { type: 'roll' }) : t === 'piece' ? bouton('Lancer la pièce', { type: 'flip' })
      : !x.chef ? [] : t === 'equipes' ? bouton('Former les équipes', { type: 'teams' })
        : t === 'chrono' ? [bouton('Remettre', { type: 'chrono', op: 'reset' }, 'btn-ghost'), bouton(c.run ? 'Pause' : c.left < c.secs * 1000 && c.left > 0 ? 'Reprendre' : 'Démarrer', { type: 'chrono', op: c.run ? 'pause' : 'start' })]
          : [bouton('Remettre à zéro', { type: 'zero' }, ''), plus ? plus() : null]));
    dock.hidden = !dock.childElementCount;
  }
  return {
    el,
    maj(vue, contexte) {
      v = vue; x = contexte;
      const t = v.tab, n = { dice: v.dice.k, coin: v.coin.k, teams: v.teams.k, chrono: v.chrono.k }, neuf = (k) => vus !== null && vus[k] !== n[k];
      el.dataset.outil = t;
      if (aTirer !== t) { aTirer = t; corps.replaceChildren(PLACES[t]); dit.dataset.t = ''; dit.textContent = ''; }
      peindreBoutons();
      if (t === 'des') peindreDes(neuf('dice')); else if (t === 'piece') peindrePiece(neuf('coin')); else if (t === 'equipes') peindreEquipes(neuf('teams')); else if (t === 'chrono') peindreChrono(neuf('chrono')); else peindrePoints();
      vus = n;
    },
    destroy() { clearInterval(iv); minuteurs.forEach(clearTimeout); figs.destroy(); G.destroy(); },
  };
}
