// Un bot = un joueur sans écran : il rejoint le salon de l'hôte par un faux réseau (reseau.js), reçoit SA vue comme
// un téléphone et répond avec les cerveaux de cerveaux.js. Il mesure aussi son aller-retour (ping affiché au salon).
import { lienBot } from './reseau.js';
import { CERVEAUX, COMMANDES } from './cerveaux.js';
import { COULEURS_PERSO } from '../perso.js';

const PRENOMS = ['Léa', 'Hugo', 'Inès', 'Tom', 'Jade', 'Noé', 'Lina', 'Max', 'Zoé', 'Sam', 'Nina', 'Paul'];
let numero = 0;

export function creerBot(hote, reseau) {
  const n = numero++;
  const bot = { pid: 'bot-' + Date.now().toString(36) + n, nom: 'Bot ' + PRENOMS[n % PRENOMS.length], reseau, parti: false };
  let salle = null, mem = {}, gid = null, recu = {}, prochain = 0, ping = 0, dernierPing = null;
  const lien = lienBot(() => bot.reseau, (m) => {
    if (m.t === 'state') {
      salle = m.room;
      const g = salle.game;
      const cle = g ? g.type + ':' + (g.v && g.v.gid) : null;
      if (cle !== gid) { gid = cle; mem = {}; prochain = Date.now() + 800 + Math.random() * 1500; }
    } else if (m.t === 'pong') { dernierPing = Date.now() - ping; }
    else if (m.t === 'bye') retirer();
    else if (m.t && m.t !== 'toast' && m.t !== 'draw' && m.t !== 'welcome') recu[m.t] = m; // message privé d'un jeu
  });
  hote.attach(lien.coteHote);
  const color = COULEURS_PERSO[(n * 7 + 3) % COULEURS_PERSO.length];
  lien.envoyer({ t: 'hello', pid: bot.pid, name: bot.nom, n: Date.now(), perso: { couleur: color.id } });

  const battre = () => { ping = Date.now(); lien.envoyer({ t: 'ping', i: 1, r: dernierPing }); };
  battre();
  const iPing = setInterval(battre, 4000);

  const iJeu = setInterval(() => {
    if (hote.dead) { retirer(); return; }
    const g = salle && salle.game;
    // Les messages privés (recu) sont gardés d'une partie à l'autre : ils arrivent avant la première vue (ils portent leur gid).
    if (!g || !g.v || !hote.gs || !hote.room.game || hote.room.game.type !== g.type) return;
    const x = { moi: bot.pid, chef: salle.host === bot.pid, v: g.v, etat: hote.gs, salle, mem, recu, t: Date.now() };
    try {
      if (COMMANDES[g.type]) {
        for (const a of COMMANDES[g.type](x)) if (a) lien.envoyer({ t: 'act', a });
        return;
      }
      if (x.t < prochain || !CERVEAUX[g.type]) return;
      const a = CERVEAUX[g.type](x);
      if (!a) return;
      lien.envoyer({ t: 'act', a });
      prochain = x.t + (a.type === 'typing' || a.type === 'op' ? 250 : 900 + Math.random() * 1800); // le temps de réfléchir
    } catch (e) { console.warn('bot', g.type, e); }
  }, 100);

  function retirer() {
    if (bot.parti) return;
    bot.parti = true;
    clearInterval(iPing); clearInterval(iJeu);
    lien.envoyer({ t: 'leave' });
    lien.coteHote.open = false;
    lien.coteHote.close();
  }
  /** Retiré du salon pour de bon (bouton « − »). */
  bot.partir = () => {
    retirer();
    if (hote.dead) return;
    const c = hote.conns.get(bot.pid);
    if (c) { c._left = true; hote.onClose(c); }
    if (!hote.room.game) {
      hote.room.players = hote.room.players.filter((p) => p.pid !== bot.pid);
      delete hote.room.votes[bot.pid];
      hote.ensureLeader();
      hote.broadcast();
    }
  };
  return bot;
}
