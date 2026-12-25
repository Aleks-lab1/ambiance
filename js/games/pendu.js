// Le Pendu : devinez le mot lettre par lettre avant que le dessin soit complet.
import { h, topbar, seg, pick, setText } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, sip, getPlayers } from '../store.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { loadDico, normWord } from '../bonmot-core.js';
import { monde } from '../partie.js';
import { scene } from '../defi-vue.js';
import { joueurLocal } from './paquet.js';
import { MAX, casesDuMot, feuillePendu, clavier, clavierPhysique, choixMot, ecranPendu } from '../lettres-vue.js';

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({ mode: 'hasard', len: 'moyen' }, get('pendu', {}));
  const save = () => set('pendu', opts);
  let dico = null;
  const recent = [];
  let onKey = null, sc = null;
  const unbind = () => { if (onKey) onKey(); onKey = null; if (sc) sc.destroy(); sc = null; };

  function setup() {
    unbind();
    const btn = h('button', { class: 'btn btn-primary btn-big btn-block', disabled: true }, '⏳ Chargement des mots…');
    avantPartie(ctx,
      onlineBanner(ctx, 'pendu', { text: 'Chacun propose ses lettres sur son téléphone, à tour de rôle. Les points sont comptés automatiquement.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'),
      h('label', { class: 'field' }, 'Le mot', seg([
        { value: 'hasard', label: '🎲 Au hasard' }, { value: 'secret', label: '🤫 Un joueur choisit' },
      ], opts.mode, (v) => { opts.mode = v; save(); })),
      h('label', { class: 'field' }, 'Longueur (mot au hasard)', seg([
        { value: 'court', label: 'Court' }, { value: 'moyen', label: 'Moyen' }, { value: 'long', label: 'Long' },
      ], opts.len, (v) => { opts.len = v; save(); })),
      playersPanel(0),
      h('p', { class: 'muted small' }, 'Avec une liste de joueurs, chacun propose une lettre à son tour.'),
      h('div', { class: 'grow' }), btn);
    loadDico().then((d) => { dico = d; btn.disabled = false; setText(btn, '🪢 Jouer'); btn.onclick = () => (opts.mode === 'secret' ? secret() : play(randomWord())); })
      .catch(() => { setText(btn, '😵 Impossible de charger les mots'); });
  }

  function randomWord() {
    const [a, b] = opts.len === 'court' ? [4, 6] : opts.len === 'long' ? [9, 13] : [6, 9];
    const list = dico.playable(a, b).slice(60, 5000).filter((x) => !recent.includes(x.n));
    const w = pick(list.length ? list : dico.playable(a, b)).w;
    recent.push(normWord(w)); if (recent.length > 40) recent.shift();
    return w;
  }

  function secret() {
    unbind();
    const choix = choixMot((w, champ) => {
      const n = normWord(w);
      if (n.length < 3 || !/^[\p{L}' -]+$/u.test(w)) { choix.dire('Un mot d\'au moins 3 lettres, sans chiffres'); return; }
      champ.blur();
      play(w);
    }, 'Les autres ne regardent pas ! Ensuite, passe le téléphone.');
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', h('div', { class: 'pd-secret' }, choix.el)));
    setTimeout(() => choix.focus(), 50);
  }

  function play(word) {
    unbind();
    const target = normWord(word); // lettres à trouver (sans accents)
    const players = getPlayers(), tried = [];
    let turn = 0, errors = 0, etat = '', tour = 0;
    const s = sc = scene(), papier = feuillePendu(), clav = clavier(guess), info = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock', hidden: true });
    const df = ecranPendu(s, null, papier, clav, info, dock);
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', df));
    let dit = opts.mode === 'secret' ? 'Le mot est caché.' : 'Propose une lettre.';

    function render() {
      const j = joueurLocal(players, turn, 'Quel est ce mot ?'), good = tried.filter((k) => target.includes(k.toLowerCase()));
      const gagne = { titre: j.nom ? `${j.nom} a trouvé !` : 'Mot trouvé !', sous: 'La dernière lettre, bien joué.' };
      const perdu = { titre: 'Perdu !', sous: j.nom ? `${j.nom} prend ${sip(2)}.` : `Tout le monde prend ${sip(1)}.` };
      s.maj({ p: j.p, cle: `${tour}`, joie: good.length, etat, suiv: etat ? null : j.suiv, ...(etat === 'ok' ? gagne : etat ? perdu : { titre: j.appel, sous: dit }) });
      papier.maj({ cle: word, slots: casesDuMot(word, tried, !!etat), errors, rates: tried.filter((k) => !good.includes(k)), etat });
      clav.maj({ tried, good, actif: !etat });
    }

    function guess(k) {
      if (etat || tried.includes(k)) return;
      tried.push(k);
      const good = target.includes(k.toLowerCase());
      if (good) { sfx.ok(); buzz(15); } else { errors++; sfx.bad(); buzz([80, 40, 80]); }
      dit = good ? `Le ${k} est dans le mot. Encore une !` : `Pas de ${k} dans le mot.`;
      const won = [...new Set(target)].every((c) => tried.includes(c.toUpperCase()));
      if (won || errors >= MAX) end(won); // perdu : c'est celui qui a fait la dernière erreur qui prend
      else if (!good) { turn++; if (players.length) tour++; }
      render();
    }

    function end(won) {
      etat = won ? 'ok' : 'non';
      if (onKey) onKey();
      onKey = null;
      if (won) { sfx.fanfare(); buzz([40, 30, 40, 30, 120]); } else { sfx.boom(); buzz([300, 100, 300]); }
      clav.el.hidden = true;
      df.dataset.phase = 'over';
      dock.hidden = false;
      dock.replaceChildren(h('button', { class: 'btn btn-ghost', onclick: setup }, 'Réglages'),
        h('button', { class: 'btn btn-primary btn-big', onclick: () => (opts.mode === 'secret' ? secret() : play(randomWord())) }, 'Nouveau mot'));
    }

    onKey = clavierPhysique(guess);
    render();
  }

  setup();
  return unbind;
}
