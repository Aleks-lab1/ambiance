// Fenêtre « Mes statistiques » (Réglages) : ce que ce téléphone a gardé de tes parties de Slither.io, Paper.io et Diep.io
// (lot 2.6). Chiffres anonymes, jamais envoyés : voir js/stats-io.js. Chargée à la demande par les Réglages.
import { h, modal, confirmBox } from './ui.js';
import { JEUX_STATS, resumeStats, effacerStats } from './stats-io.js';
import { dureeTxt } from './titres-core.js';

const NOMS_MODES = {
  ffa: 'FFA', '2teams': '2 Teams', '4teams': '4 Teams', domination: 'Domination', tag: 'Tag', maze: 'Maze',
  survival: 'Survival', sandbox: 'Sandbox', mothership: 'Mothership', breakout: 'Breakout',
};

/** 142 → « 142 cm », 1230 → « 12,3 m » (comme `tailleTxt` de Slither.io). */
function tailleTxt(cm) {
  const n = Math.max(0, Math.round(cm || 0));
  if (n < 100) return `${n} cm`;
  return `${(n / 100).toFixed(n >= 1000 ? 1 : 2).replace(/\.?0+$/, '').replace('.', ',')} m`;
}
const virgule = (x, d) => (Math.round(x * 10 ** d) / 10 ** d).toString().replace('.', ',');

function mesureTxt(jeu, x) {
  if (x == null) return '–';
  if (jeu === 'slither') return tailleTxt(x);
  if (jeu === 'conquete') return `${virgule(x, 1)} %`;
  return `Niv. ${virgule(x, 1)}`;
}

function ligne(libelle, valeur) {
  return h('div', { class: 'stats-ligne' }, h('span', null, libelle), h('b', null, valeur));
}

/** Un bloc par jeu : chiffres, puis les causes de mort en barres (part du total des vies terminées). */
export function blocJeu(jeu) {
  const d = JEUX_STATS[jeu], r = resumeStats(jeu);
  const bloc = h('section', { class: 'stats-jeu', 'data-jeu': jeu }, h('h3', null, `${d.icone} ${d.nom}`));
  if (r.vide) {
    bloc.append(h('p', { class: 'muted stats-vide' }, 'Pas encore de partie.'));
    return bloc;
  }
  bloc.append(ligne('Parties terminées', String(r.parties)));
  if (r.parties) bloc.append(ligne('Victoires', String(r.victoires)));
  if (r.morts) {
    bloc.append(
      ligne('Vies terminées', String(r.morts)),
      ligne('Durée de vie moyenne', dureeTxt(r.vieMoyenne)),
      ligne('Plus longue vie', dureeTxt(r.vieMax)),
      ligne(d.mesure, mesureTxt(jeu, r.mesureMoyenne)),
    );
  }
  if (r.mesureMax) bloc.append(ligne('Record', mesureTxt(jeu, r.mesureMax)));
  const modes = Object.keys(r.modes).sort((a, b) => r.modes[b] - r.modes[a]);
  if (modes.length) bloc.append(ligne('Modes joués', modes.map((m) => `${NOMS_MODES[m] || m} ×${r.modes[m]}`).join(' · ')));
  if (r.causes.length) {
    const total = r.causes.reduce((x, c) => x + c.n, 0);
    bloc.append(
      h('h4', null, 'Comment tu es éliminé'),
      h('div', { class: 'stats-causes', role: 'list' }, r.causes.map((c) => {
        const pct = Math.round((c.n / total) * 100);
        return h('div', { class: 'stats-cause', role: 'listitem', 'data-cause': c.cle },
          h('span', { class: 'stats-cause-nom' }, c.texte),
          h('b', null, `${pct} %`),
          h('span', { class: 'stats-barre' }, h('i', { style: { width: `${Math.max(3, pct)}%` } })));
      })));
  }
  return bloc;
}

export async function ouvrirStats() {
  const blocs = h('div', { class: 'stats-blocs' });
  const peindre = () => blocs.replaceChildren(...Object.keys(JEUX_STATS).map(blocJeu));
  peindre();
  const content = h('div', { class: 'col stats' },
    h('p', { class: 'muted tiny' }, 'Gardées dans ce téléphone seulement, jamais envoyées. Seules tes propres parties sont comptées.'),
    blocs,
    h('button', { class: 'btn btn-soft stats-effacer', type: 'button', onclick: async () => {
      if (await confirmBox('Effacer toutes tes statistiques ? Les effets déjà débloqués restent à toi.', { ok: 'Effacer', cancel: 'Garder' })) { effacerStats(); peindre(); }
    } }, '🗑️ Effacer mes statistiques'));
  await modal({ title: '📊 Mes statistiques', content, actions: [{ label: 'Fermer', value: true, primary: true }] });
}
