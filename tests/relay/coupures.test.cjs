// Coupures de connexion : elles se réparent sans que rien ne s'affiche, et une liaison qui marche n'est jamais jetée.
// Alice (hôte), Bob en direct (vrai WebRTC entre onglets), Chloé et David par le relais seulement.
//  1. La page de Chloé dort 20 s (écran verrouillé) : à son réveil elle garde SA connexion (aucune nouvelle demande).
//  2. Le serveur relais de Chloé coupe : retour sans bandeau, et le vote touché pendant la coupure arrive.
//  3. La liaison de David devient muette (réseau changé, rien ne se ferme) : liaison de secours, sans bandeau.
//  4. La liaison directe de Bob devient muette : il passe par le relais, sans bandeau.
//  5. Une vraie coupure qui dure : le bandeau s'affiche, puis tout revient.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
async function until(page, fn, ms = 30000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 100)) if (await fn().catch(() => false)) return true;
  return false;
}
// Bandeaux et bulles vus, connexions annoncées (console), coupure de la liaison directe à la demande (window.__mort).
const espion = (p) => p.addInitScript(() => {
  window.__vus = [];
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && (n.classList.contains('toast') || n.matches('.conn-banner.live'))) window.__vus.push(n.innerText); })
    .observe(document, { childList: true, subtree: true });
  const envoi = RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send = function (x) { if (!window.__mort) envoi.call(this, x); };
});

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld({ peer: true });
  const alice = await phone({ nom: 'Alice' }), bob = await phone({ nom: 'Bob' });
  const chloe = await phone({ nom: 'Chloé', sansPeer: true }), david = await phone({ nom: 'David', sansPeer: true });
  const tous = [alice, bob, chloe, david];
  const logs = new Map(tous.map((p) => [p, []]));
  for (const p of tous) { await espion(p); p.on('console', (m) => logs.get(p).push(m.text())); }
  const liaisons = (p, re) => logs.get(p).filter((t) => re.test(t)).length;
  const vus = (p) => p.evaluate(() => window.__vus.splice(0));
  const alertes = async () => { const o = []; for (const p of tous) o.push(...(await vus(p)).filter((t) => /perdue|déconnecté|est de retour|réessaie/.test(t))); return o; };

  await alice.goto(URL + '#/online'); await W(alice, 600);
  await alice.getByPlaceholder('Ton prénom').fill('Alice');
  await alice.getByRole('button', { name: 'Créer le salon' }).click();
  await alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await alice.locator('.room-code').innerText()).trim();
  for (const [p, n] of [[bob, 'Bob'], [chloe, 'Chloé'], [david, 'David']]) {
    await p.goto(URL + '#/join/' + code);
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
    await p.waitForSelector('.sal-jeux', { timeout: 40000 });
  }
  check(await until(bob, async () => liaisons(bob, /directe établie/) >= 1, 20000), 'Bob est en direct');
  await W(alice, 2000); await alertes();
  const pid = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('ambiance:seat')).pid);
  const salle = () => alice.evaluate(() => JSON.parse(localStorage.getItem('ambiance:host-save')).room);

  // 1. Page endormie
  const avant = liaisons(chloe, /par le relais/);
  await chloe.evaluate(() => { const f = Date.now() + 20000; while (Date.now() < f) { /* la page dort */ } });
  await W(chloe, 9000);
  check(liaisons(chloe, /par le relais/) === avant, 'Chloé dort 20 s : elle garde sa connexion', [avant, liaisons(chloe, /par le relais/)]);
  let al = await alertes();
  check(!al.length, 'rien ne s\'affiche chez personne', al);

  // 2. Serveur relais qui coupe + vote pendant la coupure
  const pc = await pid(chloe);
  await salon.ouvrirFiche(chloe, 'Le Quiz');
  const voter = chloe.locator('.loc-fiche .sal-fiche-act button').last();
  await voter.waitFor({ timeout: 5000 });
  await W(chloe, 500);
  const n2 = liaisons(chloe, /par le relais/);
  check(broker.kill(/\/c\//) >= 2, 'le serveur relais coupe Chloé et David');
  await voter.click();
  const t2 = Date.now();
  check(await until(chloe, async () => liaisons(chloe, /par le relais/) > n2, 10000), `Chloé est revenue en ${Date.now() - t2} ms`);
  check(await until(alice, async () => !!(await salle()).votes[pc], 5000), 'le vote touché pendant la coupure est arrivé', (await salle()).votes);
  await W(chloe, 3500);
  al = await alertes();
  check(!al.length, 'coupure du serveur relais : rien ne s\'affiche', al);

  // 3. Liaison muette par le relais
  const n3 = liaisons(david, /par le relais/), t3 = Date.now();
  check(broker.muet('David') >= 1, 'la liaison de David devient muette (rien ne se ferme)');
  check(await until(david, async () => liaisons(david, /par le relais/) > n3, 16000), `liaison de secours pour David en ${Math.round((Date.now() - t3) / 1000)} s`);
  await W(david, 3500);
  al = await alertes();
  check(!al.length, 'liaison muette (relais) : rien ne s\'affiche', al);

  // 4. Liaison directe muette
  const n4 = liaisons(bob, /par le relais/), t4 = Date.now();
  await bob.evaluate(() => { window.__mort = true; });
  check(await until(bob, async () => liaisons(bob, /par le relais/) > n4, 16000), `Bob passe du direct au relais en ${Math.round((Date.now() - t4) / 1000)} s`);
  await W(bob, 6000);
  al = await alertes();
  check(!al.length, 'liaison directe muette : rien ne s\'affiche', al);
  await bob.evaluate(() => { window.__mort = false; });
  const n5 = liaisons(bob, /directe établie/);
  check(await until(bob, async () => liaisons(bob, /directe établie/) > n5, 60000), 'Bob repasse en direct tout seul');
  al = await alertes();
  check(!al.length && (await salle()).players.every((p) => p.on), 'les 4 joueurs sont toujours là', al);

  // 5. Coupure qui dure : plus aucun serveur ne répond à Chloé pendant 8 s
  broker.panne('Chloé', true);
  check(await until(chloe, async () => /perdue/.test(await chloe.locator('.conn-banner.live').innerText()), 15000), 'coupure qui dure : le bandeau s\'affiche');
  broker.panne('Chloé', false);
  check(await until(chloe, async () => !(await chloe.locator('.conn-banner.live').count()), 20000), 'le réseau revient : le bandeau disparaît');

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer|WebSocket/i.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
