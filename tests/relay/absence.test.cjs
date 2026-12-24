// L'hôte quitte l'appli un moment en pleine partie (comme sur un iPhone : la page « dort », plus aucun minuteur
// ne tourne, et ses connexions au relais sont coupées). Par le faux relais (PeerJS bloqué), en https :
//  1. Quiz en cours à 3 ; l'hôte passe en arrière-plan 25 s : « On attend Alice… » chez les joueurs (rien avant 5 s),
//     personne n'est mis dehors.
//  2. Il revient : en quelques secondes tout repart, sans aucun « s'est déconnecté », les 3 joueurs toujours là,
//     même question, et le minuteur de la question a été mis en pause pendant l'absence.
//  3. Un joueur qui revient après une coupure courte ne déclenche pas non plus « s'est déconnecté ».
//  4. La page de l'hôte se recharge toute seule (Safari le fait au retour dans l'appli) : la partie reprend sans
//     toucher « Reprendre ».
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const txt = (p) => p.locator('body').innerText().catch(() => '');
async function until(page, fn, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return true; await W(page, 300); }
  return false;
}
const save = (p) => p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('ambiance:host-save') || 'null');
  const gs = s && s.game && s.game.gs;
  return s && { at: s.at, on: s.room.players.filter((x) => x.on).length, i: gs && gs.i, phase: gs && gs.phase, left: gs && gs.deadline - s.at, good: gs && gs.list[gs.i] && gs.list[gs.i].ans.i };
});
// Toutes les bulles (toasts) affichées sur une page, gardées pour vérifier après coup.
const watchToasts = (p) => p.addInitScript(() => {
  window.__toasts = [];
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('toast')) window.__toasts.push(n.innerText); })
    .observe(document, { childList: true, subtree: true });
});
const toasts = (p) => p.evaluate(() => window.__toasts.slice()).catch(() => []);
const setVis = (p, v) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld();
  const host = await phone(), bob = await phone(), chloe = await phone();
  // Ici, personne ne prend la relève de l'hôte (relay/releve.test.cjs) : on vérifie l'attente de son retour.
  for (const p of [host, bob, chloe]) await p.addInitScript(() => { window.__sansReleve = true; });
  for (const p of [host, bob, chloe]) await watchToasts(p);
  await host.goto(URL + '#/online'); await W(host, 600);
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  for (const [p, n] of [[bob, 'Bob'], [chloe, 'Chloé']]) {
    await p.goto(URL + '#/join/' + code);
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
  }
  await host.waitForFunction(() => /Bob/.test(document.body.innerText) && /Chloé/.test(document.body.innerText), null, { timeout: 45000 });

  // Quiz : 60 s par question, pour mesurer la pause du minuteur.
  await salon.lancer(host, 'Le Quiz');
  await host.locator('.modal .theme-tile', { hasText: 'Tout mélanger' }).click();
  await bob.waitForSelector('.quiz-opt', { timeout: 15000 });
  await chloe.waitForSelector('.quiz-opt', { timeout: 15000 });
  await W(host, 1200);
  const s0 = await save(host);
  check(s0 && s0.phase === 'q' && s0.i === 0 && s0.on === 3, 'Quiz lancé à 3', s0);
  const q0 = await bob.locator('.qcard').innerText();

  // ---- 1. L'hôte part 25 s : sa page dort, ses connexions au relais sont coupées ----
  await setVis(host, 'hidden');
  check(await until(bob, async () => /On attend Alice/.test(await txt(bob)), 8000), 'Bob : « On attend Alice… »');
  const killed = broker.kill(/\/h$/);
  check(killed >= 1, `les connexions de l'hôte au relais sont coupées (${killed})`);
  const sleepMs = 25000;
  const t0 = Date.now();
  await host.evaluate((ms) => { const end = Date.now() + ms; while (Date.now() < end) { /* la page dort */ } }, sleepMs);
  check(Date.now() - t0 >= sleepMs - 500, `la page de l'hôte a dormi ${Math.round((Date.now() - t0) / 1000)} s`);
  check(!/Partie terminée/.test(await txt(bob)) && /On attend Alice/.test(await txt(bob)), 'pendant ce temps, Bob attend (toujours dans la partie)');

  // ---- 2. Il revient ----
  await setVis(host, 'visible');
  const back = await until(host, async () => {
    const b = await Promise.all([bob, chloe].map((p) => p.locator('.conn-banner.live').count()));
    return !b[0] && !b[1];
  }, 20000);
  check(back, `l'hôte revient : tout repart en ${Math.round((Date.now() - t0 - sleepMs) / 1000)} s (plus de message chez Bob et Chloé)`);
  await W(host, 2500);
  const s1 = await save(host);
  check(s1 && s1.on === 3, 'les 3 joueurs sont toujours dans la partie', s1);
  check(s1 && s1.i === 0 && s1.phase === 'q', 'toujours la même question (le minuteur ne l\'a pas fait passer pendant l\'absence)', s1);
  check(s1 && s0 && s1.left > s0.left - 13000, // dont 5 s éveillée, avant que « On attend Alice » s'affiche
     `minuteur en pause pendant l'absence (${Math.round(s0.left / 1000)} s → ${Math.round(s1.left / 1000)} s restantes)`, { avant: s0.left, apres: s1.left });
  check((await bob.locator('.qcard').innerText()) === q0, 'Bob voit toujours la même question');
  const all = [...await toasts(host), ...await toasts(bob), ...await toasts(chloe)];
  const gone = all.filter((t) => /déconnecté|est de retour/.test(t));
  check(!gone.length, 'aucun « s\'est déconnecté » ni « est de retour »', gone);
  // Le jeu continue normalement : tout le monde répond, on passe à la réponse.
  for (const p of [host, bob, chloe]) await p.locator('.quiz-opt').nth(s1.good).click().catch(() => {});
  check(await until(bob, async () => /La réponse/.test(await txt(bob)), 15000), 'les réponses arrivent à l\'hôte : la bonne réponse s\'affiche');

  // ---- 3. Bob perd sa connexion un instant : il revient sans « s'est déconnecté » ----
  await bob.evaluate(() => { window.__toasts.length = 0; });
  broker.kill(new RegExp('/c/'));  // les joueurs perdent leur serveur relais
  check(await until(bob, async () => !(await bob.locator('.conn-banner.live').count()) && /La réponse|Question|\/10/.test(await txt(bob)), 30000), 'Bob et Chloé perdent leur serveur relais : ils se reconnectent seuls');
  await W(host, 3000);
  const s2 = await save(host);
  const gone2 = [...await toasts(host), ...await toasts(bob)].filter((t) => /déconnecté/.test(t));
  check(s2 && s2.on === 3 && !gone2.length, 'personne n\'a été compté comme parti', { s2, gone2 });

  // ---- 4. La page de l'hôte se recharge (même onglet) : la partie reprend toute seule ----
  await host.reload();
  check(await until(host, async () => await host.locator('.quiz-opt, .answer-reveal, .qcard').count() > 0, 20000), 'page de l\'hôte rechargée : la partie reprend toute seule (pas besoin de « Reprendre »)');
  check(await until(bob, async () => !(await bob.locator('.conn-banner.live').count()), 45000), 'Bob revient tout seul après le rechargement de l\'hôte');
  const s3 = await save(host);
  check(s3 && s3.on === 3, 'les 3 joueurs sont là', s3);

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer/.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
