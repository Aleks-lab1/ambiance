// Le Mot mystère : trouve le mot en 6 essais. Vert = bien placée, jaune = mal placée, gris = absente.
import { h, topbar, seg, pick, setText } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, sip, getPlayers } from '../store.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { loadDico } from '../bonmot-core.js';
import { monde, figures, remplir } from '../partie.js';
import { joueurLocal } from './paquet.js';
import { TRIES, PAS, grilleMots, clavierMots, finMots, ecranMots } from '../grille-vue.js';

/** Couleur de chaque lettre d'un essai (gère les lettres en double). */
export function score(guess, target) {
  const res = Array(guess.length).fill('absent');
  const left = {};
  for (let i = 0; i < target.length; i++) {
    if (guess[i] === target[i]) res[i] = 'good';
    else left[target[i]] = (left[target[i]] || 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (res[i] === 'good') continue;
    if (left[guess[i]] > 0) { res[i] = 'near'; left[guess[i]]--; }
  }
  return res;
}

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({ len: 5 }, get('motmystere', {}));
  let dico = null;
  let fermer = null;
  const recent = [];
  const unbind = () => { if (fermer) fermer(); fermer = null; };

  function setup() {
    unbind();
    const btn = h('button', { class: 'btn btn-primary btn-big btn-block', disabled: true }, '⏳ Chargement des mots…');
    avantPartie(ctx,
      onlineBanner(ctx, 'motmystere', { text: 'Course : tout le monde cherche le même mot en même temps. Le premier qui trouve gagne !' }),
      rulesInfo(meta),
      h('label', { class: 'field' }, 'Longueur du mot', seg([5, 6, 7].map((v) => ({ value: v, label: `${v} lettres` })), opts.len, (v) => { opts.len = v; set('motmystere', opts); })),
      playersPanel(0),
      h('p', { class: 'muted small' }, 'Avec une liste de joueurs, chacun propose un mot à son tour : celui qui trouve gagne !'),
      h('p', { class: 'center muted' }, `🏅 Mots trouvés : ${get('mm-wins', 0)} · série : ${get('mm-streak', 0)}`),
      h('div', { class: 'grow' }), btn);
    loadDico().then((d) => { dico = d; btn.disabled = false; setText(btn, '🟩 Jouer'); btn.onclick = play; })
      .catch(() => { setText(btn, '😵 Impossible de charger les mots'); });
  }

  function newTarget() {
    const n = opts.len;
    const list = dico.playable(n, n).slice(n === 5 ? 80 : 50, n === 5 ? 1800 : 2600).filter((x) => !recent.includes(x.n));
    const w = pick(list.length ? list : dico.playable(n, n));
    recent.push(w.n); if (recent.length > 50) recent.shift();
    return w;
  }

  function play() {
    unbind();
    const T = newTarget();
    const target = T.n;
    const n = target.length;
    const players = getPlayers();
    let turn = 0, row = 0, cur = '', over = false, peinture = 0;
    const essais = [];
    const grille = grilleMots(n), clav = clavierMots({ lettre, ok, efface }), fin = finMots(), tetes = figures({ tete: true });
    const info = h('p', { class: 'mm-info', 'aria-live': 'polite' }), dock = h('div', { class: 'host-dock', hidden: true });
    const tour = h('div', { class: 'mm-tour' });
    fin.set('');
    fermer = () => { grille.destroy(); clav.stop(); fin.destroy(); tetes.destroy(); clearTimeout(peinture); };
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', ecranMots({ haut: null, course: tour, grille: grille.el, info, clavier: clav.el, fin: fin.el, dock })));

    const qui = () => joueurLocal(players, turn, 'Quel est ce mot ?');
    function dire(t) { setText(info, t || `Essai ${row + 1} sur ${TRIES}`); info.classList.toggle('non', !!t); }
    function appel() {
      const j = qui();
      remplir(tour, String(j.cle % (players.length || 1)), () => [tetes.fig(j.p), h('h2', null, j.appel), j.suiv ? h('small', null, `Ensuite ${j.suiv.nom}`) : null]);
      dire('');
    }
    function draw() { grille.ecrire(row, cur); clav.pret(cur.length === n); }
    function lettre(k) { if (over || cur.length >= n) return; cur += k.toLowerCase(); sfx.tick(); draw(); }
    function efface() { if (over || !cur) return; cur = cur.slice(0, -1); draw(); }
    function refus(msg) { dire(msg); grille.secouer(row); sfx.bad(); buzz([60, 40, 60]); }
    function ok() {
      if (over) return;
      if (cur.length < n) { refus(`Il faut ${n} lettres`); return; }
      if (!dico.has(cur)) { refus(`« ${cur.toUpperCase()} » n'est pas dans le dictionnaire`); return; }
      const res = score(cur, target), trouve = cur === target;
      grille.montrer(row, cur, res, true);
      essais.push({ w: cur, res });
      peinture = setTimeout(() => clav.peindre(essais), n * PAS);
      if (trouve) return end(true);
      row++; cur = ''; clav.pret(false);
      sfx.pop();
      if (row >= TRIES) return end(false);
      turn++;
      appel();
    }
    function end(won) {
      over = true;
      clav.stop();
      setTimeout(() => {
        if (!grille.el.isConnected) return;
        const j = qui();
        set('mm-wins', get('mm-wins', 0) + (won ? 1 : 0)); set('mm-streak', won ? get('mm-streak', 0) + 1 : 0);
        if (won) { sfx.fanfare(); buzz([40, 30, 40, 30, 120]); } else { sfx.bad(); buzz([300, 100, 300]); }
        clav.el.hidden = info.hidden = tour.hidden = true;
        fin.set('fin', () => (won ? { p: j.p, titre: j.nom ? `Bravo ${j.nom} !` : 'Trouvé !', sous: `En ${row + 1} essai${row ? 's' : ''}${j.nom ? `. Distribue ${sip(row < 3 ? 3 : 2)}.` : `. Série : ${get('mm-streak', 0)}.`}` }
          : { p: j.p, etat: 'non', titre: 'Perdu !', sous: players.length ? `Tout le monde prend ${sip(1)}.` : 'Le mot était :', mot: T.w }));
        grille.el.parentNode.parentNode.classList.add('fini');
        dock.hidden = false;
        dock.replaceChildren(h('button', { class: 'btn btn-ghost', onclick: setup }, 'Réglages'), h('button', { class: 'btn btn-primary btn-big', onclick: play }, 'Nouveau mot'));
      }, n * PAS + 400);
    }
    appel();
  }

  setup();
  return unbind;
}
