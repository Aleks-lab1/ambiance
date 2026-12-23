// Moteur des jeux en équipes : équipes, tours chronométrés, correction, scores.
import { h, toast, countdown, shuffle, setText } from './ui.js';
import { get, set, getPlayers } from './store.js';
import { editPlayers } from './players.js';
import { podium } from './common.js';
import { monde, barreTemps } from './partie.js';
import { COULEURS_EQUIPE, persoEquipe, pioche, chapeau, debout, manches, ISSUES } from './equipes-vue.js';
import { sfx, buzz } from './sfx.js';

/** Éditeur d'équipes (noms + répartition des joueurs). */
export function teamsSetup() {
  let teams = get('teams', [{ name: 'Les Licornes' }, { name: 'Les Pirates' }]);
  const save = () => set('teams', teams);
  const wrap = h('div', { class: 'col' });
  function render() {
    wrap.replaceChildren(
      h('div', { class: 'team-list' }, teams.map((t, i) => [
        h('div', { class: 'team-row' },
          h('span', { class: 'team-dot', style: { background: COULEURS_EQUIPE[i] } }),
          h('input', { class: 'input', value: t.name, maxlength: '20', 'aria-label': `Nom de l'équipe ${i + 1}`, oninput: (e) => { t.name = e.target.value; save(); } }),
          teams.length > 2 ? h('button', { class: 'icon-btn', 'aria-label': 'Supprimer l\'équipe', onclick: () => { teams.splice(i, 1); save(); render(); } }, '×') : null),
        t.members && t.members.length ? h('div', { class: 'team-members' }, t.members.join(', ')) : null,
      ])),
      h('div', { class: 'row wrap' },
        teams.length < 4 ? h('button', { class: 'btn btn-soft btn-sm', onclick: () => { teams.push({ name: `Équipe ${teams.length + 1}` }); save(); render(); } }, '＋ Équipe') : null,
        h('button', { class: 'btn btn-soft btn-sm', onclick: split }, '🎲 Répartir les joueurs au hasard')));
  }
  async function split() {
    let pl = getPlayers();
    if (pl.length < teams.length) { toast('Ajoute d\'abord les joueurs'); pl = await editPlayers(); if (pl.length < teams.length) return; }
    pl = shuffle(pl.slice());
    teams.forEach((t) => { t.members = []; });
    pl.forEach((p, i) => teams[i % teams.length].members.push(p));
    save();
    render();
  }
  render();
  return {
    el: wrap,
    get teams() { return teams.map((t, i) => ({ name: (t.name || '').trim() || `Équipe ${i + 1}`, members: t.members || [], color: COULEURS_EQUIPE[i], i })); },
  };
}

const pts = (results) => results.reduce((s, x) => s + (x.r === 'ok' ? 1 : x.r === 'buzz' ? -1 : 0), 0);

const dock = (...b) => h('div', { class: 'host-dock' }, ...b);
/** Un personnage à la couleur de l'équipe `i`. */
const perso = (i, k = 0) => ({ pid: `e${i}-${k}`, name: '', on: true, perso: persoEquipe(i) });

/** « Passe le téléphone à… » sur la couleur de l'équipe, puis 3-2-1. */
export function readyScreen(root, { top, title, color, who = null, subtitle, manche = -1, rounds = null, button = 'C\'est parti !' }) {
  return new Promise((resolve) => {
    const qui = debout();
    qui.set([perso(Math.max(0, COULEURS_EQUIPE.indexOf(color)))], 'pret');
    const carte = h('div', { class: 'jn-carte eq-tour', style: { '--e': color } }, qui.el, h('div', null, h('p', null, 'Passe le téléphone à'), h('h2', null, who || title), who ? h('p', null, title) : null));
    root.replaceChildren(top, monde('ici', rounds ? manches(rounds, manche) : null, carte,
      subtitle ? h('p', { class: 'eq-regle' }, subtitle) : null, h('div', { class: 'grow' }),
      dock(h('button', { class: 'btn btn-primary', onclick: () => go() }, button))));
    function go() {
      let n = 3;
      const num = h('div', { class: 'countdown-num' }, '3');
      qui.destroy();
      root.replaceChildren(top, monde('ici', h('div', { class: 'jn-passe' }, num)));
      sfx.beep();
      const iv = setInterval(() => {
        if (!num.isConnected) { clearInterval(iv); return; }
        n--;
        if (n > 0) { num.textContent = String(n); num.style.animation = 'none'; void num.offsetWidth; num.style.animation = ''; sfx.beep(); }
        else { clearInterval(iv); sfx.go(); resolve(); }
      }, 800);
    }
  });
}

/**
 * Joue un tour chronométré.
 * opts.draw(lastResult, lastItem) → prochain item (ou null si plus rien) ; mot(item) → { w, forbid, tag } ; chapeau() → cartes dedans
 * Résout { results, timeUp, current }
 */
export function playTurn(root, { label, duration, draw, mot, buttons, color, chapeau: reste = null }) {
  return new Promise((resolve) => {
    const results = [];
    let item = draw(null, null);
    if (!item) { resolve({ results, timeUp: false, current: null }); return; }
    const temps = barreTemps({ now: () => Date.now() });
    const chap = reste ? chapeau() : null;
    const pile = pioche({ chap });
    const scoreEl = h('span', { class: 'sc' }, '0');
    const btns = dock(buttons.map((b) => h('button', { class: 'btn ' + b.cls, onclick: () => answer(b.r) }, b.label)));
    const pause = h('button', { class: 'icon-btn', 'aria-label': 'Pause', onclick: togglePause }, '⏸');
    temps.el.append(pause);
    const page = monde('ici', temps.el, h('div', { class: 'eq' }, h('div', { class: 'eq-e petit cur', style: { '--e': color } }, h('b', null, label), scoreEl)), pile.el, btns);
    root.replaceChildren(page);
    const show = (sort) => { pile.set(mot(item), results.length, sort); if (chap) chap.set(reste()); };
    show('');
    let done = false;
    const t = countdown({
      seconds: duration,
      onTick: (left, s, changed) => {
        if (!page.isConnected) { t.stop(); temps.stop(); done = true; return; }
        temps.set(Date.now() + left, duration * 1000);
        if (changed && s <= 5 && s > 0) sfx.tick();
      },
      onEnd: () => { if (done) return; sfx.bad(); buzz([200, 100, 300]); finish(true); },
    });
    function togglePause() {
      const oui = !t.paused;
      if (oui) { t.pause(); temps.stop(); } else { t.resume(); }
      setText(pause, oui ? '▶️' : '⏸');
      pause.setAttribute('aria-label', oui ? 'Reprendre' : 'Pause');
      page.classList.toggle('en-pause', oui); btns.inert = oui;
    }
    function answer(r) {
      if (done) return;
      results.push({ item, r });
      if (r === 'ok') { sfx.ok(); buzz(30); } else if (r === 'buzz') { sfx.bad(); buzz([80, 40, 80]); } else sfx.swoosh();
      scoreEl.textContent = String(pts(results));
      scoreEl.classList.remove('monte'); void scoreEl.offsetWidth; scoreEl.classList.add('monte');
      const last = item;
      item = draw(r, last);
      if (!item) { finish(false); return; }
      show(r);
    }
    function finish(timeUp) {
      if (done) return;
      done = true;
      t.stop(); temps.stop();
      resolve({ results, timeUp, current: timeUp ? item : null });
    }
  });
}

/** Correction après un tour : on peut basculer chaque réponse. Résout le nombre de points. */
export function reviewTurn(root, { top, results, title, labelOf }) {
  return new Promise((resolve) => {
    const list = h('div', { class: 'eq-liste' });
    const total = h('span');
    function render() {
      list.replaceChildren(...results.map((x, i) => h('button', {
        class: 'eq-mot', 'data-r': x.r,
        onclick: () => { x.r = x.r === 'ok' ? 'pass' : x.r === 'pass' ? (x.wasBuzz ? 'buzz' : 'ok') : 'ok'; render(); list.children[i].focus(); },
      }, h('i', null, ISSUES[x.r][0]), h('b', null, labelOf(x.item)), h('small', null, ISSUES[x.r][1]))));
      if (!results.length) list.append(h('p', { class: 'center' }, 'Aucune carte jouée.'));
      total.textContent = `Valider : ${pts(results)} point${Math.abs(pts(results)) > 1 ? 's' : ''}`;
    }
    results.forEach((x) => { if (x.r === 'buzz') x.wasBuzz = true; });
    render();
    root.replaceChildren(top, monde('ici',
      h('h2', { class: 'center' }, title),
      results.length ? h('p', { class: 'center' }, 'Une erreur ? Touche la carte pour la corriger.') : null,
      list,
      h('div', { class: 'grow' }),
      dock(h('button', { class: 'btn btn-primary', onclick: () => resolve(pts(results)) }, total))));
  });
}

/** Tableau des scores entre deux tours. */
export function scoresScreen(root, { top, teams, scores, info, next, button = 'Continuer', manche = -1, rounds = null }) {
  return new Promise((resolve) => {
    const max = Math.max(...scores);
    root.replaceChildren(top, monde('ici',
      rounds ? manches(rounds, manche) : null,
      info ? h('p', { class: 'eq-regle' }, info) : null,
      h('div', { class: 'eq eq-scores' }, teams.map((t, i) => h('div', { class: 'eq-e' + (scores[i] === max && max > 0 ? ' gagne' : ''), style: { '--e': t.color } },
        h('b', null, t.name), h('span', { class: 'sc' }, String(scores[i])), t.members.length ? h('small', null, t.members.join(', ')) : null))),
      h('div', { class: 'grow' }),
      next ? h('p', { class: 'eq-regle' }, 'Prochain tour : ', h('b', null, next.name)) : null,
      dock(h('button', { class: 'btn btn-primary', onclick: () => resolve() }, button))));
  });
}

export function finalScreen(root, { top, teams, scores, onReplay }) {
  root.replaceChildren(top, monde('ici',
    h('div', { class: 'center' }, h('h2', null, 'Fin de la partie !')),
    podium(teams.map((t, i) => ({ name: t.name, score: scores[i], perso: persoEquipe(i) }))),
    h('div', { class: 'grow' }),
    dock(h('button', { class: 'btn btn-primary', onclick: onReplay }, '🔁 Rejouer'))));
}
