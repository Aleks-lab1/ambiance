// Action ou vérité.
import { h, topbar, pick } from '../ui.js';
import { get, set, makeDeck, sip, getPlayers } from '../store.js';
import { avantPartie, levelPicker, onlineBanner, rulesInfo } from '../common.js';
import { requirePlayers, playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, persoLocal } from '../partie.js';
import { scene, carteDefi, choixSorte } from '../defi-vue.js';

export const LEVELS = [
  { id: 'soft', name: 'Tranquille', emoji: '😇', desc: 'Gentil, pour tous.' },
  { id: 'fun', name: 'Fun', emoji: '🤪', desc: 'Gênant et drôle.' },
  { id: 'hot', name: 'Hot', emoji: '🔥', desc: 'Coquin, réservé aux adultes.', adult: true },
  { id: 'hotpp', name: 'Hot++', emoji: '😈', desc: 'Très explicite, sans filtre. Adultes consentants uniquement : chacun peut refuser sans se justifier.', adult: true, extreme: true },
];

export function start(ctx) {
  const { root, meta } = ctx;
  const selected = new Set(get('lv:action', ['soft', 'fun']).filter((id) => LEVELS.some((l) => l.id === id)));
  if (!selected.size) selected.add('soft');
  const dataP = import('../data/action.js').then((m) => m.default);

  function setup() {
    avantPartie(ctx,
      onlineBanner(ctx, 'action', { text: 'Le joueur désigné choisit Action ou Vérité sur son téléphone, et la carte s\'affiche chez tout le monde.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'),
      playersPanel(2),
      h('div', { class: 'section-title' }, 'Niveaux'),
      levelPicker(LEVELS, selected, (s) => set('lv:action', [...s])),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: async () => { const pl = await requirePlayers(2); if (pl) play(pl, await dataP); } }, '▶ Commencer'));
  }

  function play(players, data) {
    const build = (kind) => [...selected].flatMap((l) => (data[kind][l] || []).map((t) => ({ l, t })));
    const decks = { action: makeDeck('action:a:' + [...selected].sort(), build('action')), verite: makeDeck('action:v:' + [...selected].sort(), build('verite')) };
    let turn = Math.floor(Math.random() * players.length), n = 0, occupe = false;
    fini();
    const sc = scene(), slot = h('div', { class: 'df-slot' }), suite = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock' });
    const jr = (k) => { const i = k % players.length; return { pid: 'j' + i, name: players[i], perso: persoLocal(i) }; };
    ranger = () => { clearTimeout(attente); sc.destroy(); };
    root.replaceChildren(topbar(ctx, { onBack: () => { fini(); setup(); } }), monde('ici', h('div', { class: 'df', 'data-mode': 'action' }, h('div', { class: 'df-g' }, sc.el), h('div', { class: 'df-d' }, slot, suite, dock))));
    const surScene = (plus) => sc.maj({ p: jr(turn), cle: turn, suiv: { p: jr(turn + 1), nom: jr(turn + 1).name }, titre: `À toi, ${jr(turn).name} !`, ...plus });

    function choose() {
      occupe = false;
      surScene({ sous: 'Action ou vérité ?' });
      slot.replaceChildren(choixSorte(card));
      suite.replaceChildren(h('button', { class: 'btn btn-ghost', onclick: () => card(Math.random() < 0.5 ? 'action' : 'verite') }, '🎲 Laisser le hasard choisir'));
      dock.replaceChildren(); dock.hidden = true;
    }

    function card(kind) {
      const e = decks[kind].next(), p = jr(turn).name;
      const others = players.filter((x) => x !== p);
      const texte = e.t.replace(/\{joueur\}/g, () => (others.length ? pick(others) : 'quelqu\'un'));
      sfx.swoosh();
      surScene({ sous: `Refuser = ${sip(2)}` });
      slot.replaceChildren(carteDefi({ texte, sorte: kind, lvl: LEVELS.find((l) => l.id === e.l), n: ++n }));
      suite.replaceChildren();
      dock.hidden = false;
      dock.replaceChildren(h('button', { class: 'btn btn-bad btn-big', onclick: () => fait(false, kind) }, 'Je refuse'),
        h('button', { class: 'btn btn-ok btn-big', onclick: () => fait(true, kind) }, kind === 'action' ? 'Fait !' : 'Répondu'));
    }

    // Le tampon et sa réaction, un court instant, puis au suivant tout seul.
    function fait(ok, kind) {
      if (occupe) return;
      occupe = true;
      const p = jr(turn).name;
      if (ok) sfx.ok(); else { sfx.bad(); buzz(60); }
      surScene(ok ? { etat: 'ok', tampon: 'Bravo !', titre: `${p} ${kind === 'action' ? 'l\'a fait' : 'a répondu'} !`, sous: 'Bien joué' } : { etat: 'non', tampon: 'Refusé', titre: `${p} refuse`, sous: `Gage : ${sip(2)}` });
      dock.hidden = true;
      attente = setTimeout(() => { turn++; choose(); }, ok ? 1500 : 2200);
    }
    choose();
  }

  let ranger = null, attente = 0;
  function fini() { if (ranger) { ranger(); ranger = null; } }
  setup();
  return fini;
}
