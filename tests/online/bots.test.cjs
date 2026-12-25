// Page #/bots : un vrai salon rempli de bots. 1) Je joue : chaque jeu se lance avec eux. 2) Cet écran est la télé (aucun
// humain) : dans chaque jeu les bots doivent agir tout seuls et la partie changer.
const { open } = require('../lib/pw-helper.cjs');
const { check, done } = require('../lib/check.cjs');

// Pas d'Internet ici : les serveurs de connexion (relais, PeerJS) sont injoignables, les bots n'en ont pas besoin.
const vraies = (l) => l.filter((e) => !/WebSocket|peerjs|PeerJS|ERR_CONNECTION|ERR_TUNNEL|ERR_NAME|Failed to load resource/i.test(e));
const etat = () => JSON.stringify(window.__bots.hote.gs, (k, v) => (v instanceof Set || v instanceof Map ? [...v] : v));

async function salon(role) {
  const { browser, page, errors } = await open('', role === 'tele' ? { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 } : {});
  const avis = [];
  page.on('console', (m) => { if (m.type() === 'warning' && /^bot /.test(m.text())) avis.push(m.text()); });
  await page.evaluate(() => { localStorage.setItem('ambiance:name', JSON.stringify('Alice')); location.hash = '#/bots'; });
  if (role === 'tele') await page.getByRole('radio', { name: 'C\'est la télé', exact: true }).click();
  await page.getByRole('button', { name: 'Créer le salon de test' }).click();
  const prenom = page.locator('.modal input');
  if (await prenom.isVisible({ timeout: 1500 }).catch(() => false)) { await prenom.fill('Alice'); await prenom.press('Enter'); }
  await page.locator('.bots-bouton').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('.bots-bouton').textContent.includes('4'), null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const { hote } = window.__bots;
    const h = hote.handle.bind(hote);
    window.__actes = 0;
    hote.handle = (pid, a) => { if (pid.startsWith('bot-') && hote.room.game) window.__actes++; return h(pid, a); };
  });
  const lancer = async (id) => {
    await page.locator('.bots-bouton').click();
    await page.locator(`.bots-jeu[data-jeu="${id}"]`).click();
    return page.waitForFunction((i) => window.__bots.hote.room.game && window.__bots.hote.room.game.type === i, id, { timeout: 5000 }).then(() => true, () => false);
  };
  return { browser, page, errors, avis, lancer };
}

(async () => {
  console.log('— Je joue');
  let t = await salon('joueur');
  const joueurs = await t.page.evaluate(() => window.__bots.hote.room.players.length);
  check(joueurs === 5, `5 joueurs dans le salon (moi et 4 bots) : ${joueurs}`);
  await t.page.locator('.bots-bouton').click();
  await t.page.locator('.bots-jeu').first().waitFor();
  let ids = await t.page.locator('.bots-jeu').evaluateAll((l) => l.map((e) => e.dataset.jeu));
  check(ids.length === 60, `60 jeux à lancer (les 2 jeux télé en moins) : ${ids.length}`);
  await t.page.locator('.bots-rang').nth(0).getByRole('radio', { name: '4G faible' }).click();
  await t.page.locator('.bots-rang').nth(1).getByRole('radio', { name: '4G', exact: true }).click();
  await t.page.locator('.bots-rang').nth(3).locator('.icon-btn').click();
  check(await t.page.evaluate(() => window.__bots.hote.room.players.length) === 4, 'un bot retiré quitte le salon');
  await t.page.locator('.bots-fiche').getByRole('button', { name: 'Fermer' }).click();
  await t.page.locator('.bots-bouton').click();
  await t.page.getByRole('button', { name: 'Ajouter un bot' }).click();
  await t.page.locator('.bots-fiche').getByRole('button', { name: 'Fermer' }).click();
  await t.page.waitForTimeout(1500);
  const rates = [];
  for (const id of ids) { if (!(await t.lancer(id))) rates.push(id); await t.page.waitForTimeout(400); }
  check(!rates.length, 'chaque jeu se lance : ' + rates.join(' '));
  check(!vraies(t.errors).length, 'aucune erreur : ' + vraies(t.errors).slice(0, 5).join(' | '));
  check(!t.avis.length, 'aucun bot en erreur : ' + t.avis.slice(0, 5).join(' | '));
  await t.browser.close();

  console.log('— Cet écran est la télé, que des bots');
  t = await salon('tele');
  await t.page.locator('.bots-bouton').click();
  await t.page.locator('.bots-jeu').first().waitFor();
  ids = await t.page.locator('.bots-jeu').evaluateAll((l) => l.map((e) => e.dataset.jeu));
  check(ids.length === 62, `62 jeux à la télé : ${ids.length}`);
  await t.page.locator('.bots-fiche').getByRole('button', { name: 'Fermer' }).click();
  const muets = [], immobiles = [];
  for (const id of ids) {
    await t.lancer(id);
    const avant = await t.page.evaluate(etat);
    await t.page.evaluate(() => { window.__actes = 0; });
    // Le Loup-garou à voix haute se mène à la main : rien à attendre des bots.
    if (id === 'loup') continue;
    // 60 s : dans le Bon Mot, un bot peut sécher (15 % du temps) et laisser exploser la bombe avant que le suivant joue.
    const bouge = await t.page.waitForFunction(() => window.__actes > 0, null, { timeout: 60000 }).then(() => true, () => false);
    if (!bouge) { muets.push(id); continue; }
    const change = await t.page.waitForFunction(([av, f]) => av !== (0, eval)('(' + f + ')')(), [avant, etat.toString()], { timeout: 6000 }).then(() => true, () => false);
    if (!change) immobiles.push(id);
  }
  check(!muets.length, 'les bots agissent dans chaque jeu : ' + muets.join(' '));
  check(!immobiles.length, 'la partie avance dans chaque jeu : ' + immobiles.join(' '));
  check(!vraies(t.errors).length, 'aucune erreur : ' + vraies(t.errors).slice(0, 5).join(' | '));
  check(!t.avis.length, 'aucun bot en erreur : ' + t.avis.slice(0, 5).join(' | '));
  await t.browser.close();
  done();
})();
