// Relève de l'hôte : la partie continue quand l'hôte quitte l'appli ou la ferme. Alice crée le salon, à 4, faux relais.
//  1. Quiz ; la page d'Alice dort (appli quittée) : un autre joueur devient l'hôte, même question, mêmes joueurs.
//  2. Alice revient : elle rejoint comme joueuse, l'hôte ne change pas.
//  3. Le nouvel hôte ferme l'appli pour de bon : encore un autre prend la place, les points sont gardés.
//  4. L'hôte disparaît sans prévenir (plus de réseau) : relève aussi. À son retour, il rejoint.
//  5. Un joueur qui perd SON réseau ne prend pas la place de l'hôte.
//  6. Paper.io : l'hôte passe sur un autre onglet (page éveillée mais jeu figé) : il passe la main.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
async function until(page, fn, ms = 30000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 200)) if (await fn().catch(() => false)) return true;
  return false;
}
const setVis = (p, v) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
const heberge = (p) => p.evaluate(() => !!sessionStorage.getItem('ambiance:hosting'));
const partie = (p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('ambiance:host-save')); return s && { mandat: s.room.mandat, on: s.room.players.filter((x) => x.on).map((x) => x.name).sort().join(), scores: s.room.players.map((x) => x.name + x.score).sort().join(), i: s.game && s.game.gs && s.game.gs.i, phase: s.game && s.game.gs && s.game.gs.phase, good: s.game && s.game.gs && s.game.gs.list[s.game.gs.i]?.ans.i }; });

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld();
  const tel = {};
  for (const n of ['Alice', 'Bob', 'Chloé', 'David']) tel[n] = await phone({ nom: n });
  await tel.Alice.goto(URL + '#/online'); await W(tel.Alice, 600);
  await tel.Alice.getByPlaceholder('Ton prénom').fill('Alice');
  await tel.Alice.getByRole('button', { name: 'Créer le salon' }).click();
  await tel.Alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await tel.Alice.locator('.room-code').innerText()).trim();
  for (const n of ['Bob', 'Chloé', 'David']) {
    await tel[n].goto(URL + '#/join/' + code);
    await tel[n].locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await tel[n].getByRole('button', { name: 'Rejoindre le salon' }).click();
    await tel[n].waitForSelector('.sal-jeux', { timeout: 40000 });
  }
  const hotes = async (noms) => { const o = []; for (const n of noms) if (await heberge(tel[n])) o.push(n); return o; };
  const nouvelHote = async (noms, ms = 40000) => { let r = []; await until(tel[noms[0]], async () => (r = await hotes(noms)).length > 0, ms); return r; };
  const calme = (n) => tel[n].locator('.conn-banner.live').count().then((c) => !c);
  const question = (n) => tel[n].locator('.qcard').innerText();

  await salon.lancer(tel.Alice, 'Le Quiz');
  await tel.Alice.locator('.modal .theme-tile', { hasText: 'Tout mélanger' }).click();
  for (const n of ['Bob', 'Chloé', 'David']) await tel[n].waitForSelector('.quiz-opt', { timeout: 15000 });
  await W(tel.Alice, 1500);
  const q0 = await question('Bob');

  // 1. Alice quitte l'appli : sa page dort 40 s
  await setVis(tel.Alice, 'hidden');
  await W(tel.Alice, 500);
  broker.kill(/\/h$/);
  let t0 = Date.now();
  const dodo = tel.Alice.evaluate(() => { const f = Date.now() + 40000; while (Date.now() < f) { /* dort */ } });
  let h1 = await nouvelHote(['Bob', 'Chloé', 'David']);
  check(h1.length === 1, `Alice quitte l'appli : ${h1} devient l'hôte en ${Math.round((Date.now() - t0) / 1000)} s`);
  const A = h1[0], autres = ['Bob', 'Chloé', 'David'].filter((n) => n !== A);
  check(await until(tel[A], async () => (await partie(tel[A])).mandat === 2 && await calme(autres[0]) && await calme(autres[1]) && await tel[A].locator('.sal-jeux').count() === 0, 15000), `tout le monde a rejoint ${A} en ${Math.round((Date.now() - t0) / 1000)} s`);
  check((await question(A)) === q0 && (await question(autres[0])) === q0, 'même question chez tous', [q0, await question(A)]);
  const s1 = await partie(tel[A]);
  for (const n of [A, ...autres]) await tel[n].locator('.quiz-opt').nth(s1.good).click();
  check(await until(tel[A], async () => /[1-9]/.test((await partie(tel[A])).scores), 45000), 'le jeu continue : les réponses comptent des points', await partie(tel[A]));

  // 2. Alice revient
  await dodo;
  await setVis(tel.Alice, 'visible');
  check(await until(tel.Alice, async () => !(await heberge(tel.Alice)) && /Alice/.test((await partie(tel[A])).on) && await tel.Alice.locator('.qcard, .quiz-opt').count() > 0, 25000), 'Alice revient : elle rejoint la partie comme joueuse', await partie(tel[A]));
  await W(tel.Alice, 2000);
  check((await hotes(Object.keys(tel))).join() === A, 'un seul hôte', await hotes(Object.keys(tel)));

  // 3. Le nouvel hôte ferme l'appli
  await W(tel[A], 5000);
  const s2 = await partie(tel[A]);
  t0 = Date.now();
  await setVis(tel[A], 'hidden'); // comme sur un téléphone : l'appli passe d'abord en arrière-plan, puis elle est tuée
  await W(tel[A], 300);
  await tel[A].goto('about:blank');
  const reste = ['Alice', ...autres];
  const h2 = await nouvelHote(reste);
  check(h2.length === 1, `${A} ferme l'appli : ${h2} devient l'hôte en ${Math.round((Date.now() - t0) / 1000)} s`);
  const B = h2[0];
  const joueurs = reste.filter((n) => n !== B);
  check(await until(tel[B], async () => { const s = await partie(tel[B]); return s.mandat === 3 && await calme(joueurs[0]) && await calme(joueurs[1]) && joueurs.every((n) => s.on.includes(n)); }, 20000), 'la partie continue', await partie(tel[B]));
  check((await partie(tel[B])).scores === s2.scores || (await partie(tel[B])).i > s2.i, 'les points sont gardés', [s2, await partie(tel[B])]);

  // 5. Un joueur sans réseau ne se prend pas pour l'hôte
  broker.panne(joueurs[0], true);
  await W(tel[B], 45000);
  check((await hotes(reste)).join() === B, 'un joueur qui perd son réseau ne prend pas la place de l\'hôte', await hotes(reste));
  broker.panne(joueurs[0], false);
  check(await until(tel[B], async () => (await partie(tel[B])).on.includes(joueurs[0]) && await calme(joueurs[0]), 30000), 'il revient dans la partie');
  await W(tel[B], 6000);

  // 4. L'hôte disparaît sans prévenir
  t0 = Date.now();
  broker.panne(B, true);
  const h3 = await nouvelHote(joueurs, 70000);
  check(h3.length === 1, `${B} n'a plus de réseau : ${h3} devient l'hôte en ${Math.round((Date.now() - t0) / 1000)} s`);
  await W(tel[B], 5000);
  broker.panne(B, false);
  check(await until(tel[B], async () => !(await heberge(tel[B])) && (await partie(tel[h3[0]])).on.includes(B), 45000), `${B} retrouve le réseau et rejoint`, h3[0] && await partie(tel[h3[0]]));
  check((await hotes(reste)).length === 1, 'toujours un seul hôte', await hotes(reste));

  // 6. Jeu en temps réel : l'hôte change d'onglet, sa page ne dort pas mais le jeu y est figé : il passe la main.
  const C = h3[0], suite = reste.filter((n) => n !== C);
  await tel[C].getByRole('button', { name: 'Menu de la partie' }).click(); await W(tel[C], 300);
  await tel[C].getByRole('button', { name: 'Retour au salon' }).click();
  await tel[C].waitForSelector('.sal-jeux', { timeout: 15000 });
  await salon.lancer(tel[C], 'Paper.io');
  for (const n of reste) await tel[n].waitForSelector('.mt', { timeout: 20000 });
  await W(tel[C], 9000);
  const temps = (p) => p.evaluate(() => { const g = JSON.parse(localStorage.getItem('ambiance:host-save')).game; return g && g.gs && g.gs.world ? g.gs.world.t : -1; });
  t0 = Date.now();
  await setVis(tel[C], 'hidden');
  const h4 = await nouvelHote(suite);
  check(h4.length === 1, `Paper.io : ${C} change d'onglet, ${h4} fait tourner la partie en ${Math.round((Date.now() - t0) / 1000)} s`);
  const D = tel[h4[0]];
  await W(D, 3000);
  const m1 = await temps(D);
  await W(D, 32000); // enregistrement toutes les 30 s dans un jeu en temps réel
  const m2 = await temps(D);
  check(m1 > 3 && m2 > m1 + 10, 'la même partie continue d\'avancer chez lui', [m1, m2]);
  const vu = await tel[suite.find((n) => n !== h4[0])].locator('.mt').count();
  check(vu === 1 && !(await heberge(tel[C])), 'les autres jouent toujours, l\'ancien hôte est redevenu joueur');

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer|WebSocket/i.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
