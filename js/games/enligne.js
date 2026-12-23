// Écran d'accueil des jeux qui se jouent uniquement en ligne (chacun sur son téléphone).
import { h } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';

// tv : true = jeu réservé au TV Mode (la télé crée le salon, les téléphones servent de manettes) ; 'aussi' = en ligne, et
// aussi en TV Mode (La course des radeaux).
export function launcher(onlineId, { tv = false } = {}) {
  return {
    start(ctx) {
      const { meta } = ctx;
      avantPartie(ctx,
        tv === true ? tvBanner(ctx)
          : onlineBanner(ctx, onlineId, { title: '🌐 Se joue en ligne', text: 'Chacun sur son téléphone : un joueur crée la partie, les autres la rejoignent avec le code.' }),
        tv === 'aussi' ? tvBanner(ctx, true) : null,
        rulesInfo(meta, 'Comment on joue ?'),
      );
    },
  };
}

/** Bandeau des jeux du TV Mode : on lance la télé, ou on la rejoint comme joueur (aussi : le jeu se joue aussi en ligne). */
function tvBanner(ctx, aussi = false) {
  return h('div', { class: 'online-banner tele' },
    h('h2', null, aussi ? '📺 Ou en TV Mode' : '📺 Se joue en TV Mode'),
    h('p', null, aussi ? 'Avec une télé (ou un ordinateur) : la partie en grand pour tout le monde, chaque téléphone devient une manette.'
      : 'La télé (ou un ordinateur) affiche la partie en grand, chaque téléphone devient une manette. Choisis le jeu dans le salon de la télé.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn grow', onclick: () => ctx.open('online', { tv: true }) }, '▶ Lancer la télé'),
      h('button', { class: 'btn btn-ghost', onclick: () => ctx.open('online', { joinPrompt: true }) }, 'Je suis un joueur')));
}
