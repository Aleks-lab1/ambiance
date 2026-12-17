// Téléphone dessiné (js/online/telephone.js) : répartition aléatoire des chaînes à chaque manche,
// anonymat des échanges pendant la partie, et révélation / fin avec chaînes complètes.
import { createRequire } from 'node:module';
import telephone, { makePlan } from '../../js/online/telephone.js';
import { TV_PID } from '../../js/online/kit.js';
import { pack, unpack } from '../../js/online/save.js';

const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

// 1. makePlan : rectangle latin valide et aléatoire pour N = 3..12 joueurs.
let permOk = true;
let distinctOk = true;
let cyclicSameCount = 0;
let variedStartCount = 0;
const firstRows = new Set();

for (let N = 3; N <= 12; N++) {
  const order = Array.from({ length: N }, (_, i) => 'p' + i);
  const R = Math.min(N, 8);
  for (let t = 0; t < 30; t++) {
    const plan = makePlan(order, R);
    if (plan.length !== R) permOk = false;
    for (let r = 0; r < R; r++) {
      if (plan[r].length !== N || new Set(plan[r]).size !== N || !plan[r].every((p) => order.includes(p))) permOk = false;
    }
    for (let c = 0; c < N; c++) {
      const col = plan.map((row) => row[c]);
      if (new Set(col).size !== R) distinctOk = false;
    }
    if (N === 5) firstRows.add(plan[1].join(','));
    if (N >= 5) {
      const edges1 = new Map();
      for (let c = 0; c < N; c++) edges1.set(plan[0][c], plan[1][c]);
      let allSame = true;
      for (let c = 0; c < N; c++) if (edges1.get(plan[1][c]) !== plan[2][c]) { allSame = false; break; }
      if (allSame) cyclicSameCount++;
    }
  }
}
variedStartCount = firstRows.size;
check(permOk, 'makePlan (N=3..12) : chaque manche attribue exactement une chaîne à chaque joueur');
check(distinctOk, 'makePlan (N=3..12) : aucun joueur ne repasse deux fois sur la même chaîne');
check(cyclicSameCount === 0, 'makePlan (N>=5) : les transitions changent d\'une manche à l\'autre (jamais de boucle cyclique figée)', cyclicSameCount);
check(variedStartCount > 5, 'makePlan (N=5) : tirage aléatoire varié entre parties', variedStartCount);

// 2. Partie complète à 4 joueurs : aucun expéditeur ni destinataire révélé pendant la partie.
const pids = ['A', 'B', 'C', 'D'];
const room = {
  host: 'A',
  code: 'TEST',
  players: pids.map((pid, i) => ({
    pid,
    name: ['Alice', 'Bob', 'Chloé', 'David'][i],
    score: 0,
    on: true,
    perso: { couleur: ['rouge', 'ciel', 'vert', 'violet'][i] },
  })),
};
const inbox = [];
const api = { now: () => Date.now(), relay() {}, sendTo: (pid, m) => inbox.push([pid, m]), toastAll() {} };
const s = telephone.init(room, { ...telephone.defaults }, api);

check(inbox.length === 4 && inbox.every(([, m]) => m.input === null), 'manche 1 : chaque joueur reçoit une tâche d\'écriture sans expéditeur');
check(pids.every((p) => !('next' in telephone.view(room, s, p))), 'manche 1 : aucun destinataire "next" dans les vues');

// Sauvegardable (pack/unpack de save.js)
const restored = unpack(JSON.parse(JSON.stringify(pack(s))));
check(Array.isArray(restored.plan) && restored.plan.length === 4, 'l\'état avec plan aléatoire est sérialisable pour la reprise');

for (let r = 0; r < s.R; r++) {
  inbox.length = 0;
  for (const p of pids) {
    const content = s.kind === 'draw' ? [{ k: 's', id: 1, c: '#000000', w: 5, p: [10, 10, 40, 40] }] : `Texte ${p} r${r}`;
    const ok = telephone.action(room, s, p, { type: 'submit', round: r, content }, api);
    check(ok === true, `r${r} ${p} : envoi accepté`);
  }
  if (r + 1 < s.R) {
    check(inbox.length === 4 && inbox.every(([, m]) => m.input && !('by' in m.input)), `r${r + 1} : input.by absent (expéditeur caché)`);
    check(pids.every((pid) => !('next' in telephone.view(room, s, pid))), `r${r + 1} : v.next absent (destinataire caché)`);
    check(JSON.stringify(telephone.tv(room, s)) === JSON.stringify(telephone.view(room, s, TV_PID)), `r${r + 1} : tv() === vue spectateur`);
  }
}

check(s.phase === 'reveal', 'après toutes les manches : phase de révélation', s.phase);
let revealAuthorOk = true;
while (s.phase === 'reveal') {
  const v = telephone.view(room, s, 'A');
  if (!v.reveal || !v.reveal.item || !pids.includes(v.reveal.item.by)) revealAuthorOk = false;
  telephone.action(room, s, 'A', { type: 'step' }, api);
}
check(revealAuthorOk, 'révélation : auteur de chaque étape présent pour afficher nom et personnage');

check(s.phase === 'end', 'après toutes les chaînes : phase de fin', s.phase);
const endView = telephone.view(room, s, 'A');
const tvEndView = telephone.tv(room, s);
check(Array.isArray(endView.chains) && endView.chains.length === 4, 'fin : toutes les chaînes complètes envoyées pour l\'affichage final');
check(JSON.stringify(endView.chains) === JSON.stringify(tvEndView.chains), 'fin : même récapitulatif sur les téléphones et à la télé');
check(endView.chains.every((ch) => {
  const authors = ch.steps.map((st) => st.by);
  return authors.length === 4 && new Set(authors).size === 4 && ch.owner === authors[0];
}), 'fin : chaque chaîne réunit les 4 joueurs distincts dans l\'ordre');

done();
