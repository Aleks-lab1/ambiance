// Rejoindre un salon vite (js/online/relay.js : relayWarm, relayPrepare, relayCool), par le faux relais, en https
// (chiffrement) : connexions aux serveurs relais ouvertes dès l'écran Online, demande faite à l'hôte dès que le code
// est tapé (sans se présenter), « Rejoindre » qui la reprend (aucune nouvelle connexion), code corrigé, hôte qui
// recharge sa page entre le code tapé et « Rejoindre », connexions de réserve mortes sans le savoir, écran quitté.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run, wait } = require('../lib/check.cjs');

const URL = 'https://app.test/';

// Compte les connexions aux serveurs relais de la page (ouvertes, et « open » envoyés à l'hôte).
const ESPION = () => {
  const WS = window.WebSocket;
  window.__ws = [];
  window.WebSocket = function (url, p) { const ws = new WS(url, p); if (!/peerjs/.test(url)) window.__ws.push(ws); return ws; };
  window.WebSocket.prototype = WS.prototype;
  Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
};
const ouvertes = (p) => p.evaluate(() => window.__ws.filter((w) => w.readyState === 1).length);
const crees = (p) => p.evaluate(() => window.__ws.length);
// Demandes « open » (frapper à la porte) et « x » (demande abandonnée) qui passent par le relais (en clair : seulement l'enveloppe).
const enveloppes = (broker, t, code) => broker.stats.payloads.filter((x) => { try { const m = JSON.parse(x); return m.t === t && typeof m.c === 'string'; } catch { return false; } }).length;

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld();
  const nouveau = async (nom) => { const p = await phone({ nom }); await p.addInitScript(ESPION); return p; };
  const host = await nouveau('alice');
  await host.goto(URL + '#/online');
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  check(/^[A-Z]{4}$/.test(code), 'salon créé', code);

  // ---- Bob : écran Online, prénom, code, puis « Rejoindre » ----
  const bob = await nouveau('bob');
  await bob.goto(URL + '#/online');
  await bob.waitForFunction(() => window.__ws.filter((w) => w.readyState === 1).length >= 4, null, { timeout: 10000 })
    .then(() => check(true, 'écran Online : connexions aux 4 serveurs relais déjà ouvertes, avant de toucher quoi que ce soit'), () => check(false, 'connexions ouvertes d\'avance'));
  const open0 = enveloppes(broker, 'open');
  await bob.locator('.nv-code-salon').fill(code.slice(0, 3));
  await wait(400);
  check(enveloppes(broker, 'open') === open0, '3 lettres : on ne frappe pas encore à la porte');
  await bob.locator('.nv-code-salon').fill(code); // 4e lettre : le prénom est demandé (jamais donné sur ce téléphone)
  await bob.locator('.modal').getByPlaceholder('Ton prénom').fill('Bob');
  await wait(600);
  check(enveloppes(broker, 'open') > open0, 'code tapé (4 lettres) : la demande part tout de suite, avant « Rejoindre »');
  check(!/Bob/.test(await host.locator('body').innerText()), '… sans se présenter : Bob n\'est pas encore dans le salon de l\'hôte');
  const avant = { open: enveloppes(broker, 'open'), ws: await crees(bob) };
  const t0 = Date.now();
  await bob.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await bob.waitForSelector('.lobby-players', { timeout: 15000 });
  const duree = Date.now() - t0;
  check(duree < 2500, `Bob est dans le salon ${duree} ms après « Rejoindre »`, duree);
  check(enveloppes(broker, 'open') === avant.open && await crees(bob) === avant.ws, '« Rejoindre » reprend la demande faite d\'avance (aucune nouvelle connexion, aucune nouvelle demande)', { avant, apres: { open: enveloppes(broker, 'open'), ws: await crees(bob) } });
  await host.waitForFunction(() => /Bob/.test(document.body.innerText), null, { timeout: 10000 }).then(() => check(true, 'l\'hôte voit Bob'), () => check(false, 'l\'hôte voit Bob'));
  await wait(4000);
  check(await ouvertes(bob) === 1, 'dans le salon : les connexions préparées en trop sont refermées (il en reste une)', await ouvertes(bob));
  const nbRelais = broker.stats.payloads.filter((x) => /"t":"e"/.test(x)).length;
  const lisibles = broker.stats.payloads.filter((x) => /Bob|Alice/.test(x));
  check(nbRelais > 2 && !lisibles.length, 'les messages passent chiffrés (aucun prénom lisible sur le relais)', lisibles.slice(0, 2));

  // ---- Chloé : se trompe de code, le corrige, puis rejoint ----
  const chloe = await nouveau('chloe');
  await chloe.goto(URL + '#/join/' + 'ZZZZ'.replace(/./g, (c, i) => (code[i] === 'Z' ? 'X' : 'Z')));
  await chloe.locator('.modal').getByPlaceholder('Ton prénom').fill('Chloé');
  await chloe.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await chloe.getByRole('button', { name: 'Changer de code' }).waitFor({ timeout: 45000 });
  check(/Partie introuvable/.test(await chloe.locator('.modal').innerText()) && await chloe.getByRole('button', { name: 'Réessayer' }).count() === 1, 'code du lien faux : « Partie introuvable », Réessayer ou Changer de code');
  await chloe.getByRole('button', { name: 'Changer de code' }).click();
  await wait(700);
  check(/#\/online$/.test(chloe.url()) && await chloe.locator('.nv-code-salon').isVisible() && !(await chloe.locator('.game-screen').count()), '« Changer de code » ouvre la feuille Online (plus d\'ancienne page)', chloe.url());
  await chloe.locator('.nv-code-salon').fill(code); // le prénom est déjà connu : on entre à la 4e lettre
  await chloe.waitForSelector('.lobby-players', { timeout: 15000 }).then(() => check(true, 'code du lien faux puis corrigé : Chloé rejoint le bon salon'), () => check(false, 'Chloé rejoint après avoir corrigé le code'));

  // ---- David : tape le code, l'hôte recharge sa page, puis David touche « Rejoindre » ----
  const david = await nouveau('david');
  await david.goto(URL + '#/online');
  await david.locator('.nv-code-salon').fill(code);
  await david.locator('.modal').getByPlaceholder('Ton prénom').fill('David');
  await wait(800);
  await host.reload();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  await wait(1500);
  const openD = enveloppes(broker, 'open');
  const t1 = Date.now();
  await david.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await david.waitForSelector('.lobby-players', { timeout: 20000 }).then(() => check(true, `hôte rechargé entre le code et « Rejoindre » : David entre quand même (${Date.now() - t1} ms)`), () => check(false, 'David entre après le rechargement de l\'hôte'));
  check(enveloppes(broker, 'open') > openD, '… par une nouvelle demande (l\'hôte rechargé ne connaissait plus l\'ancienne)');
  await host.waitForFunction(() => /David/.test(document.body.innerText), null, { timeout: 10000 }).then(() => check(true, 'l\'hôte (rechargé) voit David'), () => check(false, 'l\'hôte voit David'));

  // ---- Emma : connexions de réserve mortes sans le savoir (réseau changé) ----
  const emma = await nouveau('emma');
  await emma.goto(URL + '#/online');
  await emma.waitForFunction(() => window.__ws.filter((w) => w.readyState === 1).length >= 4, null, { timeout: 10000 });
  check(broker.muet('emma') >= 4, 'connexions de réserve d\'Emma rendues muettes');
  await emma.locator('.nv-code-salon').fill(code);
  await emma.locator('.modal').getByPlaceholder('Ton prénom').fill('Emma');
  const t2 = Date.now();
  await emma.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await emma.waitForSelector('.lobby-players', { timeout: 20000 }).then(() => {
    const d = Date.now() - t2;
    check(d < 5000, `connexions de réserve muettes : Emma entre quand même par des connexions neuves (${d} ms)`, d);
  }, () => check(false, 'Emma entre malgré des connexions de réserve muettes'));

  // ---- Farid : tape le code puis quitte l'écran sans rejoindre ----
  const farid = await nouveau('farid');
  await farid.goto(URL + '#/');
  await wait(500);
  await farid.goto(URL + '#/online');
  await farid.locator('.nv-code-salon').fill(code);
  await farid.locator('.modal').getByPlaceholder('Ton prénom').fill('Farid');
  await wait(800);
  const x1 = enveloppes(broker, 'x');
  await farid.getByRole('button', { name: 'Annuler' }).click();
  await farid.getByRole('button', { name: 'Revenir à l\'accueil' }).click();
  await wait(4000);
  check(await ouvertes(farid) === 0, 'écran quitté sans rejoindre : toutes les connexions au relais sont refermées', await ouvertes(farid));
  check(enveloppes(broker, 'x') > x1, '… et l\'hôte est prévenu que la demande est abandonnée');
  check(!/Farid/.test(await host.locator('body').innerText()), 'Farid n\'apparaît jamais chez l\'hôte');

  // ---- TV Mode : « Je suis un joueur » reprend la demande faite sur l'écran du TV Mode ----
  const gus = await nouveau('gus');
  await gus.goto(URL + '#/tv');
  await gus.getByLabel('Code affiché sur la télé').fill(code);
  await wait(800);
  const avantGus = { open: enveloppes(broker, 'open'), ws: await crees(gus) };
  await gus.locator('.modal').getByPlaceholder('Ton prénom').fill('Gus');
  await gus.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await gus.waitForSelector('.lobby-players', { timeout: 15000 });
  check(enveloppes(broker, 'open') === avantGus.open && await crees(gus) === avantGus.ws, 'TV Mode → « Je suis un joueur » : la demande faite sur l\'écran du TV Mode est reprise', { avantGus, apres: { open: enveloppes(broker, 'open'), ws: await crees(gus) } });

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer/.test(e)); // PeerJS est bloqué exprès
  check(!real.length, 'aucune erreur JS', real.slice(0, 3));
  await browser.close();
});
