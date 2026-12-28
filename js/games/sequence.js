// Simon sur un seul téléphone : retenir une suite de couleurs qui s'allonge à chaque tour (le disque : js/mains-vue.js).
import { h, topbar, randInt, setText } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, getPlayers, sip } from '../store.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, persoLocal, de } from '../partie.js';
import { tablee, ecranPlateau } from '../plateau-vue.js';
import { simon, seqStep } from '../mains-vue.js';

export function start(ctx) {
  const { root, meta } = ctx;
  let arret = () => {};

  function setup() {
    arret();
    avantPartie(ctx,
      onlineBanner(ctx, 'sequence', { text: 'Tout le monde reproduit la même suite en même temps, chacun sur son téléphone. Le dernier en lice gagne !' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'),
      playersPanel(0),
      h('p', { class: 'center muted' }, `🏅 Record : ${get('seq-record', 0)} couleurs`),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: play }, '▶ Commencer'));
  }

  function play() {
    arret();
    const players = getPlayers();
    let turn = 0, seq = [randInt(0, 3)], pos = 0, input = false;
    const S = simon((i) => press(i)), T = players.length ? tablee() : null;
    const bouton = h('button', { class: 'btn btn-primary btn-big' }), dock = h('div', { class: 'host-dock' }, bouton);
    const E = ecranPlateau('simon', { tablee: T, plateau: [S.el], bouton: dock });
    arret = () => { S.destroy(); if (T) T.destroy(); arret = () => {}; };
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', E.el));

    const cur = () => turn % Math.max(1, players.length);
    const who = () => players[cur()];
    const len = () => `${seq.length} couleur${seq.length > 1 ? 's' : ''}`;
    const gens = () => { if (T) T.maj(players.map((n, i) => ({ p: { pid: 'p' + i, name: n, on: true, perso: persoLocal(i) }, nom: n, actif: i === cur() }))); };
    /** Le bouton du bas, seulement quand il sert. */
    const demander = (t, fn) => { dock.hidden = !t; if (t) { setText(bouton, t); bouton.onclick = fn; } };

    // Un compte à rebours de 3 secondes avant chaque suite, puis on la montre.
    function manche() {
      input = false; pos = 0;
      demander('');
      gens(); S.arret(); S.etat('attend');
      E.dire(players.length ? `Au tour ${de(who())}` : 'Prépare-toi…', `Suite de ${len()}`);
      const pas = seqStep(seq.length);
      S.compte(3000, () => { S.etat(''); E.dire('Regarde bien…', `Suite de ${len()}`); });
      S.suite(seq, 3450, pas);
      S.plusTard(() => { input = true; S.etat('pret'); S.dire(`0/${seq.length}`); E.dire('À toi !', 'Refais la suite'); sfx.go(); }, 3600 + seq.length * pas);
    }

    function press(i) {
      if (!input) return;
      S.allume(i, 220);
      buzz(10);
      if (i !== seq[pos]) { fail(); return; }
      pos++;
      S.dire(`${pos}/${seq.length}`);
      if (pos < seq.length) return;
      input = false; S.etat('');
      const rec = get('seq-record', 0), mieux = seq.length > rec;
      if (mieux) set('seq-record', seq.length);
      sfx.ok();
      E.dire('Parfait !', mieux ? `Nouveau record : ${len()}` : 'Une couleur de plus');
      if (T) T.perso('p' + cur()).sauter();
      seq.push(randInt(0, 3));
      turn++;
      S.plusTard(manche, 1100);
    }

    function fail() {
      input = false; S.etat('');
      sfx.bad(); buzz([200, 80, 200]);
      S.secoue(); S.dire(seq.length);
      E.dire('Raté !', `La suite faisait ${len()}` + (players.length ? `. ${who()} prend ${sip(1)}` : ''));
      if (T) T.perso('p' + cur()).triste();
      S.suite(seq, 700, 260, 200); // la bonne suite
      demander('On repart de zéro', () => { seq = [randInt(0, 3)]; turn++; manche(); });
    }

    // Un seul « Je suis prêt » au tout début de la partie.
    gens(); S.etat('attend'); S.dire('');
    E.dire(players.length ? `${who()} commence` : 'Simon', 'Retiens la suite de couleurs, puis refais-la');
    demander('Je suis prêt', manche);
  }

  setup();
  return () => arret();
}
