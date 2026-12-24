// Le chef retire un joueur en pleine partie, dans CHAQUE jeu (page #/bots : un vrai salon) : aucune erreur, le jeu reste
// en cours, le joueur n'est plus dans la liste. Deux salons en même temps : je joue, et l'écran est la télé.
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const vraies = (l) => l.filter((e) => !/WebSocket|peerjs|PeerJS|ERR_CONNECTION|ERR_TUNNEL|ERR_NAME|Failed to load resource/i.test(e));

async function salon(tele) {
  const { browser, page, errors } = await open('', tele ? { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 } : {});
  await page.evaluate(() => { localStorage.setItem('ambiance:name', JSON.stringify('Alice')); location.hash = '#/bots'; });
  if (tele) await page.getByRole('radio', { name: 'C\'est la télé', exact: true }).click();
  await page.getByRole('button', { name: 'Créer le salon de test' }).click();
  const prenom = page.locator('.modal input');
  if (await prenom.isVisible({ timeout: 1500 }).catch(() => false)) { await prenom.fill('Alice'); await prenom.press('Enter'); }
  await page.locator('.bots-bouton').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => window.__bots && window.__bots.hote.room.players.filter((p) => p.pid.startsWith('bot-')).length === 4, null, { timeout: 15000 });
  await page.waitForTimeout(1000);
  const ids = await page.evaluate(async () => (await import('/js/online/games.js')).ONLINE_GAMES.map((g) => g.id));
  const rates = [];
  let n = 0;
  for (const id of ids) {
    const avant = errors.length;
    const r = await page.evaluate(async (id) => {
      const { hote } = window.__bots, dodo = (ms) => new Promise((ok) => setTimeout(ok, ms));
      if (id === 'loup' && hote.room.players.length < 5) return 'télé seulement'; // il faut 5 joueurs : joué dans l'autre salon
      hote.startGame(id);
      if (!hote.room.game || hote.room.game.type !== id) return hote.room.tvHost ? 'pas lancé' : 'télé seulement';
      await dodo(900);
      // Celui dont c'est le tour, si on le trouve dans l'état du jeu (le cas le plus délicat) ; sinon le premier bot.
      const bots = hote.room.players.filter((p) => p.pid.startsWith('bot-') && p.pid !== hote.room.host).map((p) => p.pid);
      const x = ['cur', 'who', 'player', 'giver', 'teller', 'spinner', 'holder', 'judge', 'drawer'].map((c) => hote.gs[c]).find((v) => bots.includes(v)) || bots[0];
      const p = { ...hote.room.players.find((q) => q.pid === x) };
      hote.handle(hote.room.host, { type: 'kick', pid: x });
      await dodo(900);
      const r = hote.room.players.some((q) => q.pid === x) ? 'toujours dans la liste' : !hote.room.game ? 'jeu arrêté' : '';
      hote.room.players.push({ ...p, on: true, score: 0 }); // il revient pour le jeu suivant
      hote.room.exclus = {};
      return r;
    }, id);
    const err = vraies(errors.slice(avant));
    if (r !== 'télé seulement') n++;
    if ((r && r !== 'télé seulement') || err.length) rates.push(`${id} : ${r} ${err.slice(0, 2).join(' | ')}`);
  }
  await browser.close();
  return { n, rates };
}

run(async () => {
  const [jeu, tele] = await Promise.all([salon(false), salon(true)]);
  check(jeu.n >= 58 && !jeu.rates.length, `je joue : un joueur retiré dans ${jeu.n} jeux, sans erreur`, jeu.rates);
  check(tele.n >= 60 && !tele.rates.length, `à la télé : un joueur retiré dans ${tele.n} jeux, sans erreur`, tele.rates);
});
