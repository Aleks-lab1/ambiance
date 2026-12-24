// Endurance : 4 téléphones, une centaine de secondes de pannes tirées au hasard (graine fixe : SEED=n pour une autre),
// jeu lancé. À la fin : un seul hôte, tout le monde dans la même partie, et aucun message de départ.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
let graine = +(process.env.SEED || 7);
const alea = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
const setVis = (p, v) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld({ peer: true });
  const noms = ['Alice', 'Bob', 'Chloé', 'David'], tel = {};
  for (const n of noms) {
    tel[n] = await phone({ nom: n, sansPeer: n === 'Chloé' || n === 'David' });
    await tel[n].addInitScript(() => {
      window.__vus = [];
      new MutationObserver((ms) => { for (const m of ms) for (const x of m.addedNodes) if (x.classList && (x.classList.contains('toast') || x.matches('.conn-banner.live, .modal-overlay'))) window.__vus.push(x.innerText); })
        .observe(document, { childList: true, subtree: true });
      const envoi = RTCDataChannel.prototype.send;
      RTCDataChannel.prototype.send = function (x) { if (!window.__mort) envoi.call(this, x); };
    });
  }
  const A = tel.Alice;
  await A.goto(URL + '#/online'); await W(A, 600);
  await A.getByPlaceholder('Ton prénom').fill('Alice');
  await A.getByRole('button', { name: 'Créer le salon' }).click();
  await A.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await A.locator('.room-code').innerText()).trim();
  for (const n of noms.slice(1)) {
    await tel[n].goto(URL + '#/join/' + code);
    await tel[n].locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await tel[n].getByRole('button', { name: 'Rejoindre le salon' }).click();
    await tel[n].waitForSelector('.sal-jeux', { timeout: 40000 });
  }
  await salon.lancer(A, 'Pictionary');
  await W(A, 5000);
  for (const n of noms) await tel[n].evaluate(() => window.__vus.splice(0));

  const faits = [];
  const fin = Date.now() + 100000;
  while (Date.now() < fin) {
    const n = noms[Math.floor(alea() * 4)], p = tel[n], ms = 1000 + Math.floor(alea() * 13000), k = Math.floor(alea() * 5);
    faits.push(`${n}:${['page', 'coupe', 'muet', 'direct', 'panne'][k]}${k === 0 || k > 2 ? ' ' + Math.round(ms / 1000) + 's' : ''}`);
    if (k === 0) { await setVis(p, 'hidden'); await p.evaluate((ms) => { const f = Date.now() + ms; while (Date.now() < f) { /* dort */ } }, ms); await setVis(p, 'visible'); }
    if (k === 1) { broker.panne(n, true); broker.panne(n, false); }
    if (k === 2) broker.muet(n);
    if (k === 3) { await p.evaluate(() => { window.__mort = true; }); await W(p, ms); await p.evaluate(() => { window.__mort = false; }); }
    if (k === 4) { broker.panne(n, true); await W(p, ms); broker.panne(n, false); }
    await W(A, 500 + Math.floor(alea() * 4000));
  }
  console.log('  ' + faits.join(' · '));
  const etat = async () => {
    const o = { hotes: [], bandeaux: [], hors: [], on: '' };
    for (const n of noms) {
      const e = await tel[n].evaluate(() => ({ h: !!sessionStorage.getItem('ambiance:hosting'), b: !!document.querySelector('.conn-banner.live'), j: !!document.querySelector('.jn'), s: JSON.parse(localStorage.getItem('ambiance:host-save') || 'null') }));
      if (e.h) { o.hotes.push(n); o.on = e.s.room.players.filter((x) => x.on).map((x) => x.name).sort().join(); }
      if (e.b) o.bandeaux.push(n);
      if (!e.j) o.hors.push(n);
    }
    return o;
  };
  const bon = (e) => e.hotes.length === 1 && !e.bandeaux.length && !e.hors.length && e.on === 'Alice,Bob,Chloé,David';
  let e; const t0 = Date.now();
  while (!bon(e = await etat()) && Date.now() - t0 < 45000) await W(A, 500);
  check(bon(e), `${faits.length} pannes : un seul hôte (${e.hotes}), les 4 dans la partie, ${Math.round((Date.now() - t0) / 1000)} s après la dernière`, e);
  const vus = []; for (const n of noms) vus.push(...(await tel[n].evaluate(() => window.__vus)).map((t) => `${n} : ${t}`));
  check(!vus.some((t) => /quitté|déconnecté|de retour|rejoint la partie|terminée/.test(t)), 'aucun message de départ, de retour, ni partie fermée', vus);
  console.log('  Affiché : ' + (vus.map((t) => t.replace(/\s+/g, ' ').slice(0, 70)).join(' | ') || 'rien'));
  const real = errors.filter((x) => !/PeerJS|ERR_FAILED|peer|WebSocket/i.test(x));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();
});
