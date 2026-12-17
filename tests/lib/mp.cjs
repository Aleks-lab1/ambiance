// Simulateur multijoueur : n vues (A = hôte, B, C…) d'un module de jeu en ligne, côte à côte dans une
// seule page, branchées directement sur la logique de l'hôte (init / action / tick / view), sans réseau.
//   const t = await mp('/js/online/soiree.js', 'curseurOnline', { rounds: 2 }, 3);
//   await t.at('B').getByRole('button', { name: 'Valider' }).click();
//   t.txt('A') → texte affiché chez A ; t.state() → { phase, log } ; t.page.evaluate(() => window.__h.s) → état
// api (comme chez l'hôte) : sendTo(pid, msg) → onMessage de la vue de ce joueur (gardé jusqu'à son mount),
// relay(op, sauf) → onDraw des autres vues, flux(pid, msg) → onMessage (jeux en temps réel ; rien pour A, l'hôte, qui lit
// l'état avec g.partieLocale()). Messages livrés un peu plus tard (queueMicrotask), comme par le réseau.
const { open } = require('./pw-helper.cjs');

async function mp(modPath, exportName, settings = {}, n = 3, ctxOpts = {}) {
  const { browser, page, errors } = await open('', { viewport: { width: 1200, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, ...ctxOpts });
  await page.waitForTimeout(400);
  await page.evaluate(async ({ modPath, exportName, settings, n }) => {
    const mod = await import(modPath);
    const G = exportName === 'default' ? mod.default : mod[exportName];
    const { h } = await import('/js/ui.js');
    // Comme dans l'appli : un jeu en ligne s'ouvre par l'écran Online, qui charge ces styles (js/css.js).
    await (await import('/js/css.js')).loadCss('jeux', 'tele');
    const ids = ['A', 'B', 'C', 'D', 'E'].slice(0, n);
    const names = { A: 'Alice', B: 'Bob', C: 'Chloé', D: 'David', E: 'Emma' };
    // Chacun avec son personnage (js/perso.js), comme les vrais joueurs en ligne (room.js le reçoit dans « hello »).
    const persos = { A: 'vert', B: 'ciel', C: 'jaune', D: 'rose', E: 'violet' };
    const PIECES_SIM = { B: { tete: 'casquette' }, C: { yeux: 'heureux', barbe: 'moustache' }, D: { yeux: 'pirate', cou: 'chaine', habits: 'gilet' } }; // pièces du personnage
    const room = { host: 'A', players: ids.map((pid) => ({ pid, name: names[pid], score: 0, on: true, perso: { couleur: persos[pid], ...PIECES_SIM[pid] } })) };
    const st = { ...G.defaults, ...settings };
    const wrap = h('div', { style: { display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, gap: '8px', padding: '8px' } });
    document.getElementById('app').replaceChildren(wrap);
    const H = { G, room, s: null, views: {}, log: [], flux: {}, fluxDernier: {}, menus: {} };
    window.__h = H;
    const pending = {};
    // Vue copiée comme par le réseau (JSON), aussi chez l'hôte (copyView de room.js) : un écran qui compare avec la vue
    // d'avant doit voir les changements (bug du Mot mystère : la vue partageait les tableaux de l'état).
    const copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
    H.copy = copy;
    const later = (f) => queueMicrotask(() => { try { f(); } catch (e) { H.log.push('MSG ' + e.message); } });
    const api = {
      now: () => Date.now(),
      sendTo(pid, msg) {
        const v = H.views[pid];
        msg = copy(msg);
        if (v) { if (v.onMessage) later(() => v.onMessage(msg)); } else (pending[pid] = pending[pid] || []).push(msg);
      },
      relay(op, except) { for (const pid of ids) { const v = H.views[pid]; if (pid !== except && v && v.onDraw) later(() => v.onDraw(op)); } },
      toastAll() {},
      // Jeux en temps réel (La course des radeaux en ligne) : flux du monde vers les autres appareils ; A est l'hôte, il lit
      // l'état lui-même (g.partieLocale()). Compté dans H.flux (pid → nombre de paquets), dernier paquet dans H.fluxDernier.
      flux(pid, msg) { if (pid === 'A') return; H.flux[pid] = (H.flux[pid] || 0) + 1; H.fluxDernier[pid] = msg; api.sendTo(pid, msg); },
      rapide: () => true,
      teles: () => [],
    };
    H.api = api;
    H.s = G.init(room, st, api);
    const push = () => { for (const pid of ids) H.views[pid].update(room, copy(G.view(room, H.s, pid))); };
    H.push = push;
    for (const pid of ids) {
      const root = h('div', { class: 'screen game-screen', id: 'v-' + pid, style: { padding: '8px', border: '1px solid #fff3' } });
      wrap.append(root);
      const g = {
        me: pid, isHost: pid === 'A', now: () => Date.now(), nameOf: (p) => names[p] || '?', hostBar: () => h('div', { class: 'hostbar' }, 'HOSTBAR'),
        partieLocale: pid === 'A' ? () => H.s : () => null, // A fait tourner la partie (comme l'hôte de room.js)
        menu: () => { H.menus[pid] = (H.menus[pid] || 0) + 1; }, // menu de la partie (bouton « ⋯ », Échap) : compté par joueur
        send: (a) => {
          if (a.type === 'lobby:end' || a.type === 'lobby:restart') return;
          let ok = false;
          try { ok = G.action(room, H.s, pid, a, api); } catch (e) { H.log.push('ERR ' + e.message); }
          if (ok) push();
        },
      };
      g.room = room;
      H.views[pid] = G.mount(root, g);
    }
    for (const pid of ids) for (const m of pending[pid] || []) if (H.views[pid].onMessage) H.views[pid].onMessage(m);
    setInterval(() => { try { if (G.tick && G.tick(room, H.s, api)) push(); } catch (e) { H.log.push('TICK ' + e.message); } }, 200);
    // Jeux en temps réel (frame, ex. Dans la foule) : la partie avance à chaque image, comme chez l'hôte.
    if (G.frame) {
      let last = performance.now();
      const loop = (ts) => {
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000)); last = ts;
        try { if (G.frame(room, H.s, dt, api)) push(); } catch (e) { H.log.push('FRAME ' + e.message); }
      };
      requestAnimationFrame(loop);
    }
    push();
  }, { modPath, exportName, settings, n });
  const txt = async (pid) => (await page.locator('#v-' + pid).innerText()).replace(/\n+/g, ' | ');
  const at = (pid) => page.locator('#v-' + pid);
  const state = () => page.evaluate(() => ({ phase: window.__h.s.phase, log: window.__h.log }));
  const get = (fn) => page.evaluate(fn);
  return { browser, page, errors, txt, at, state, get };
}

module.exports = { mp };
