// Relève de l'hôte, suite de releve.test.cjs : jeu en temps réel et départ volontaire (Alice, Bob, Chloé, faux relais).
//  1. Paper.io : l'hôte passe sur un autre onglet (page éveillée mais jeu figé) : il passe la main.
//  2. L'hôte quitte par le menu : il passe la main tout de suite.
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

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld();
  const tel = {};
  for (const n of ['Alice', 'Bob', 'Chloé']) tel[n] = await phone({ nom: n });
  await tel.Alice.goto(URL + '#/online'); await W(tel.Alice, 600);
  await tel.Alice.getByPlaceholder('Ton prénom').fill('Alice');
  await tel.Alice.getByRole('button', { name: 'Créer le salon' }).click();
  await tel.Alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await tel.Alice.locator('.room-code').innerText()).trim();
  for (const n of ['Bob', 'Chloé']) {
    await tel[n].goto(URL + '#/join/' + code);
    await tel[n].locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await tel[n].getByRole('button', { name: 'Rejoindre le salon' }).click();
    await tel[n].waitForSelector('.sal-jeux', { timeout: 40000 });
  }
  const hotes = async (noms) => { const o = []; for (const n of noms) if (await heberge(tel[n])) o.push(n); return o; };
  const nouvelHote = async (noms, ms = 40000) => { let r = []; await until(tel[noms[0]], async () => (r = await hotes(noms)).length > 0, ms); return r; };
  const calme = (n) => tel[n].locator('.conn-banner.live').count().then((c) => !c);

  // 1. Jeu en temps réel : l'hôte change d'onglet, sa page ne dort pas mais le jeu y est figé : il passe la main.
  const reste = ['Alice', 'Bob', 'Chloé'], C = 'Alice', suite = reste.filter((n) => n !== C);
  let t0;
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

  // 2. L'hôte quitte par le menu : la partie passe tout de suite à un autre.
  const E = h4[0], ceux = reste.filter((n) => n !== E);
  await W(tel[E], 1500);
  t0 = Date.now();
  await tel[E].locator('.mt-menu').click(); await W(tel[E], 300);
  await tel[E].locator('.modal .btn', { hasText: 'Quitter' }).click(); await W(tel[E], 300);
  check(/un autre joueur deviendra l'hôte/.test(await tel[E].locator('.modal').last().innerText()), 'Quitter : l\'hôte est prévenu que la partie continue sans lui');
  await tel[E].locator('.modal .btn', { hasText: 'Quitter' }).last().click();
  t0 = Date.now();
  const h5 = await nouvelHote(ceux);
  check(h5.length === 1 && Date.now() - t0 < 5000, `${E} quitte par le menu : ${h5} devient l'hôte en ${Date.now() - t0} ms`);
  const F = tel[h5[0]], dernier = ceux.find((n) => n !== h5[0]);
  check(await until(F, async () => { const s = await F.evaluate(() => JSON.parse(localStorage.getItem('ambiance:host-save'))); return s.game && s.room.players.some((p) => p.name === E && !p.on) && await calme(dernier) && await tel[dernier].locator('.mt').count() === 1; }, 45000), 'la partie continue, celui qui a quitté est compté parti');
  check(!(await tel[E].evaluate(() => JSON.parse(localStorage.getItem('ambiance:host-save') || 'null'))), 'rien à reprendre chez celui qui a quitté');

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer|WebSocket/i.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
