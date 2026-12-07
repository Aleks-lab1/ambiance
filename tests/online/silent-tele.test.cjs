// Mode « Sans parler » sur la télé (TV Mode) : les versions écrites s'affichent en grand, tiennent dans l'écran
// et ne montrent aucun secret (mot à faire deviner, réponses pas encore dévoilées, rôles des vivants).
const { tvSim } = require('../lib/tv-sim.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const t = await tvSim();
  const st = () => t.get(() => window.__tv.s);
  const noLog = async (name) => { const { log } = await t.state(); check(!log.length, `${name} : aucune erreur`, log); };

  console.log('Et si… ? (télé, sans parler)');
  await t.load('/js/online/cartes.js', 'etsiOnline', { silent: true }, 3);
  const ans = { A: 'Je mange tout le frigo', B: 'Je pars en Islande', C: 'Je dors sous la table' };
  await t.act('A', { type: 'write', t: ans.A }); await t.act('B', { type: 'write', t: ans.B }); await W(150);
  let txt = await t.txt();
  check(!txt.includes(ans.A) && /2\/3 réponses écrites/.test(txt), 'réponses cachées tant que tout le monde n\'a pas écrit', txt.slice(0, 200));
  await t.act('C', { type: 'write', t: ans.C }); await W(200);
  txt = await t.txt();
  check(txt.includes(ans.A) && txt.includes(ans.C) && !/Alice|Bob ·|Chloé ·/.test(txt.replace(/Au tour de \S+/, '')), 'pendant le vote : les réponses, sans les noms', txt.slice(0, 300));
  await W(700); check(await t.fits(), 'tout tient dans l\'écran (vote)');
  await t.shot('silent-etsi-vote');
  let s = await st();
  const idx = (p) => s.list.indexOf(p);
  await t.act('A', { type: 'vote', i: idx('B') }); await t.act('C', { type: 'vote', i: idx('B') }); await t.act('B', { type: 'vote', i: idx('A') }); await W(200);
  txt = await t.txt();
  check(/Bob · 2 votes/.test(txt) && /Alice · 1 vote/.test(txt), 'résultats : les noms et les votes', txt.slice(0, 300));
  await W(700); check(await t.fits(), 'tout tient dans l\'écran (résultats)');
  await t.shot('silent-etsi-res');
  await noLog('Et si');

  console.log('Mots interdits (télé, sans parler)');
  await t.load('/js/online/equipes.js', 'eqMI', { silent: true, time: 60, turns: 1 }, 4);
  s = await st();
  const giver = s.teams[0][0], mate = s.teams[0][1];
  await t.act(giver, { type: 'start' }); await W(150);
  s = await st();
  await t.act(giver, { type: 'clue', t: 'on le trouve dehors' }); await t.act(mate, { type: 'guess', t: 'zzzz' }); await W(200);
  txt = await t.txt();
  check(txt.includes('on le trouve dehors') && txt.includes('zzzz'), 'les indices écrits et les essais s\'affichent', txt.slice(0, 300));
  check(!txt.toLowerCase().includes(s.word[0].toLowerCase()) && /écrit des indices/.test(txt), 'jamais le mot à faire deviner', s.word[0]);
  await W(700); check(await t.fits(), 'tout tient dans l\'écran');
  await t.shot('silent-mi');
  await noLog('Mots interdits');

  console.log('Histoire folle (télé, sans parler)');
  await t.load('/js/online/oral.js', 'histoireOnline', { silent: true, time: 30, rounds: 1 }, 3);
  s = await st();
  check(/d'écrire la suite/.test(await t.txt()), 'le tour : « de lire le début, puis d\'écrire la suite »');
  await t.act(s.who, { type: 'go' }); await W(150);
  s = await st();
  check(/écrit la suite de l'histoire/.test(await t.txt()), 'pendant l\'écriture : le mot imposé et qui écrit');
  await t.act(s.who, { type: 'line', t: `Soudain, un ${s.word.toLowerCase()} est apparu au milieu du salon, et tout le monde a crié.` }); await W(200);
  txt = await t.txt();
  check(txt.includes('Soudain') && /bien placé/.test(txt), 'la phrase écrite s\'affiche en grand', txt.slice(0, 300));
  await W(700); check(await t.fits(), 'tout tient dans l\'écran');
  await t.shot('silent-histoire');
  await noLog('Histoire folle');

  console.log('Loup-garou (télé, sans parler)');
  await t.load('/js/online/equipes.js', 'loupOnline', { silent: true, wolves: 'auto', voyante: true, docteur: true, chasseur: true, debate: 180 }, 5);
  s = await st();
  const byRole = (r) => Object.keys(s.role).filter((p) => s.role[p] === r);
  const [wolf] = byRole('loup'), [seer] = byRole('voyante'), [doc] = byRole('docteur'), [vil] = byRole('villageois');
  const ROLE_NAMES = /Loup-garou|Voyante|Docteur|Chasseur|Villageois/;
  txt = await t.txt();
  check(/L'appli est le meneur/.test(txt) && /La nuit tombe/.test(txt), 'la nuit : l\'appli mène la partie', txt.slice(0, 200));
  check(!ROLE_NAMES.test(txt), 'aucun rôle affiché tant que personne n\'est mort');
  await t.act(seer, { type: 'see', pid: wolf }); await t.act(doc, { type: 'save', pid: doc }); await t.act(wolf, { type: 'bite', pid: vil }); await W(200);
  s = await st();
  txt = await t.txt();
  check(s.phase === 'day' && /dévoré/.test(txt) && /Villageois/.test(txt), 'le matin : la victime et son rôle (public)', txt.slice(0, 300));
  check(!/Voyante|Docteur|Loup-garou|Chasseur/.test(txt.replace(/Villageois/g, '')), 'les rôles des vivants restent secrets (ni le loup, ni ce que la voyante a vu)');
  await t.act(seer, { type: 'say', t: 'Je pense que c\'est un piège' });
  await t.act(seer, { type: 'vote', pid: wolf }); await t.act(doc, { type: 'vote', pid: wolf }); await W(200);
  txt = await t.txt();
  await W(700); check(/2/.test(txt) && await t.fits(), 'votes du jour comptés sous les prénoms, tout tient dans l\'écran');
  await t.shot('silent-loup');
  await noLog('Loup-garou');

  check(!t.errors.length, 'aucune erreur JS', t.errors);
  await t.browser.close();
});
