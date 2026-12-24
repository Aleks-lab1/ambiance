// Sortir un instant de l'appli ne s'affiche chez personne, et le chef peut retirer un joueur à tout moment.
//  1. Bob change de page 35 s (page qui dort, connexions coupées) : aucun message, il est toujours dans la partie.
//  2. L'hôte change de page 3 s : aucun message, il reste l'hôte.
//  3. Chloé ferme l'appli : compté partie sans message ; elle revient : sans message non plus.
//  4. Pendant une partie, le chef retire Bob par le menu : Bob est prévenu, son téléphone ne revient pas tout seul.
//  5. Il retire David, qui n'a plus de réseau : David ne revient pas tout seul non plus, puis rentre avec le code.
//  6. Chloé touche « Quitter » : là, un message le dit.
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
const dormir = (p, ms) => p.evaluate((ms) => { const f = Date.now() + ms; while (Date.now() < f) { /* la page dort */ } }, ms);

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld();
  const tel = {};
  for (const n of ['Alice', 'Bob', 'Chloé', 'David']) {
    tel[n] = await phone({ nom: n });
    await tel[n].addInitScript(() => {
      window.__vus = [];
      new MutationObserver((ms) => { for (const m of ms) for (const x of m.addedNodes) if (x.classList && (x.classList.contains('toast') || x.matches('.conn-banner.live'))) window.__vus.push(x.innerText); })
        .observe(document, { childList: true, subtree: true });
    });
  }
  const { Alice, Bob, David } = tel;
  const chloe = tel['Chloé'];
  const vus = async (...noms) => { const o = []; for (const n of noms) o.push(...await tel[n].evaluate(() => window.__vus.splice(0))); return o; };
  const salle = () => Alice.evaluate(() => JSON.parse(localStorage.getItem('ambiance:host-save')).room);
  const presents = async () => (await salle()).players.filter((p) => p.on).map((p) => p.name).sort().join();
  const entrer = async (p, n, code) => {
    await p.goto(URL + '#/join/' + code);
    const champ = p.locator('.modal').getByPlaceholder('Ton prénom');
    if (await champ.waitFor({ timeout: 2500 }).then(() => true, () => false)) { await champ.fill(n); await p.getByRole('button', { name: 'Rejoindre le salon' }).click(); }
  };
  await Alice.goto(URL + '#/online'); await W(Alice, 600);
  await Alice.getByPlaceholder('Ton prénom').fill('Alice');
  await Alice.getByRole('button', { name: 'Créer le salon' }).click();
  await Alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await Alice.locator('.room-code').innerText()).trim();
  for (const n of ['Bob', 'Chloé', 'David']) { await entrer(tel[n], n, code); await tel[n].waitForSelector('.sal-jeux', { timeout: 40000 }); }
  await salon.lancer(Alice, 'Le Quiz');
  await Alice.locator('.modal .theme-tile', { hasText: 'Tout mélanger' }).click();
  for (const n of ['Bob', 'Chloé', 'David']) await tel[n].waitForSelector('.quiz-opt', { timeout: 15000 });
  await W(Alice, 4500); await vus('Alice', 'Bob', 'Chloé', 'David');

  // 1. Bob change de page
  await setVis(Bob, 'hidden'); await W(Bob, 300);
  broker.panne('Bob', true);
  await dormir(Bob, 35000);
  check(await presents() === 'Alice,Bob,Chloé,David', 'Bob parti 35 s sur une autre page : toujours compté dans la partie', await presents());
  broker.panne('Bob', false);
  await setVis(Bob, 'visible');
  check(await until(Bob, async () => !(await Bob.locator('.conn-banner.live').count()) && await Bob.locator('.qcard').count() > 0, 15000), 'il revient dans la partie');
  await W(Alice, 1500);
  let m = await vus('Alice', 'Chloé', 'David');
  check(!m.length, 'aucun message chez les autres', m);

  // 2. L'hôte change de page un instant
  await vus('Bob');
  await setVis(Alice, 'hidden'); await dormir(Alice, 3000); await setVis(Alice, 'visible');
  await W(Alice, 4000);
  m = await vus('Alice', 'Bob', 'Chloé', 'David');
  check(!m.length && await Alice.evaluate(() => !!sessionStorage.getItem('ambiance:hosting')), 'l\'hôte sort 3 s : aucun message, il reste l\'hôte', m);

  // 3. Chloé ferme l'appli puis revient
  await chloe.goto('about:blank');
  check(await until(Alice, async () => await presents() === 'Alice,Bob,David', 60000), 'Chloé ferme l\'appli : comptée partie', await presents());
  await entrer(chloe, 'Chloé', code);
  check(await until(Alice, async () => await presents() === 'Alice,Bob,Chloé,David', 30000), 'elle revient');
  m = await vus('Alice', 'Bob', 'David');
  check(!m.length, 'aucun message pour son départ ni son retour', m);

  // 4. Retirer Bob en pleine partie
  const retirer = async (n) => {
    await Alice.locator('.icon-btn[aria-label="Menu de la partie"]').click();
    await Alice.getByRole('button', { name: `Retirer ${n}` }).click();
    await Alice.locator('.modal .btn', { hasText: 'Retirer' }).last().click();
  };
  check(await Alice.locator('.sal-jeux').count() === 0, 'la partie est toujours en cours');
  await retirer('Bob');
  check(await until(Bob, async () => /retiré/.test(await Bob.locator('.modal').innerText()), 6000), 'Bob retiré en pleine partie : il est prévenu');
  await W(Alice, 9000);
  check(await presents() === 'Alice,Chloé,David', 'il ne revient pas tout seul', await presents());

  // 5. Retirer David, sans réseau
  broker.panne('David', true); await W(Alice, 1000);
  await retirer('David');
  await W(Alice, 1000);
  broker.panne('David', false);
  check(await until(David, async () => /retiré/.test(await David.locator('.modal').innerText()), 25000), 'David, sans réseau, est retiré : prévenu à son retour');
  await W(Alice, 7000);
  check(await presents() === 'Alice,Chloé', 'il ne revient pas tout seul non plus', await presents());
  await David.goto('about:blank'); await entrer(David, 'David', code);
  check(await until(Alice, async () => await presents() === 'Alice,Chloé,David', 20000), 'avec le code, il peut revenir', await presents());

  // 6. Quitter exprès
  await vus('Alice');
  await chloe.locator('.icon-btn[aria-label="Menu de la partie"]').click();
  await chloe.locator('.modal .btn', { hasText: 'Quitter' }).click();
  await chloe.locator('.modal .btn', { hasText: 'Quitter' }).last().click();
  check(await until(Alice, async () => /Chloé a quitté la partie/.test((await vus('Alice')).join()), 8000), '« Quitter » : « Chloé a quitté la partie »');

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer|WebSocket/i.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
