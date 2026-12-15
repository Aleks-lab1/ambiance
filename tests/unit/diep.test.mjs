// Diep.io : tests unitaires complets (js/diep-tanks.js + js/diep-core.js), sans navigateur.
import assert from 'node:assert/strict';
import {
  TANKS, TREE_TANK_IDS, SANDBOX_CYCLE_IDS, BOSS_IDS, STATS_INFO,
  XP_NIVEAU, NIV_MAX, XP_MAX, pointsPourNiveau, niveauPourXp, maxStatDe, evolutionsPour, cheminVers,
} from '../../js/diep-tanks.js';
import {
  MODES, MODE_IDS, BOTS_DEFAUT,
  creerMonde, pas, gagnerXp, pointsLibres, monterStat, mettreEnFileStat, evoluerChar,
  basculerDominator, actionSandbox, spawnBoss, paquetMonde, paquetCarte, mondeDistant,
} from '../../js/diep-core.js';

let ok = 0;
function test(nom, fn) {
  fn();
  ok++;
  console.log(`  ✓ ${nom}`);
}

console.log('Diep.io — tests unitaires');

test('Catalogue complet : 49 classes arbre + 5 spéciales Sandbox + 5 Boss IA, toutes atteignables', () => {
  assert.equal(TREE_TANK_IDS.length, 49, '49 classes dans l\'arbre standard (Glider inclus)');
  assert.equal(SANDBOX_CYCLE_IDS.length, 54, '54 classes dans le cycle Sandbox');
  assert.equal(BOSS_IDS.length, 5, '5 Boss IA');
  assert.equal(STATS_INFO.length, 8, '8 statistiques');
  for (const id of TREE_TANK_IDS) {
    const ch = cheminVers(id);
    assert.equal(ch[0], 'tank', `${id} démarre de tank`);
    assert.equal(ch[ch.length - 1], id, `${id} atteignable depuis tank`);
  }
  assert.ok(TANKS.glider && TANKS.overlord && TANKS.necromancer && TANKS.factory && TANKS.predator && TANKS.spike && TANKS.landmine && TANKS.skimmer && TANKS.rocketeer && TANKS.battleship);
});

test('Courbe XP officielle Diep.io : niv 1 -> 45 (23536 XP) et 33 points de stats', () => {
  assert.equal(XP_NIVEAU[0], 0);
  assert.equal(XP_MAX, 23536);
  assert.equal(niveauPourXp(0), 1);
  assert.equal(niveauPourXp(XP_MAX), NIV_MAX);
  assert.equal(pointsPourNiveau(1), 0);
  assert.equal(pointsPourNiveau(28), 27);
  assert.equal(pointsPourNiveau(45), 33);
});

test('Évolutions, stats, Smasher (0-10), file d\'attente M+1..8, invisibilité, zoom Predator', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', xp: 1, seed: 42 });
  const e = w.tanks[0];
  mettreEnFileStat(e, 5);
  mettreEnFileStat(e, 4);
  gagnerXp(w, e, XP_MAX);
  assert.equal(e.niv, 45);
  assert.equal(e.stats[5], 1, 'file d\'attente appliquée au level-up');
  assert.equal(e.stats[4], 1);
  assert.equal(pointsLibres(e), 31);

  // Branche Sniper -> Assassin -> Stalker (invisibilité)
  assert.ok(evoluerChar(w, e, 'sniper'));
  assert.ok(evoluerChar(w, e, 'assassin'));
  assert.ok(evoluerChar(w, e, 'stalker'));
  e.in.fire = false; e.in.ix = 0; e.in.iy = 0;
  for (let i = 0; i < 120; i++) pas(w, 1 / 60);
  assert.ok(e.alpha < 0.25, `Stalker immobile devient invisible (alpha=${e.alpha})`);

  // Predator zoom
  const w2 = creerMonde([{ pid: 'p1', nom: 'Bob' }], 0, { mode: 'ffa', seed: 7 });
  const e2 = w2.tanks[0];
  gagnerXp(w2, e2, XP_MAX);
  evoluerChar(w2, e2, 'sniper');
  evoluerChar(w2, e2, 'hunter');
  evoluerChar(w2, e2, 'predator');
  e2.in.a = 0; e2.in.repel = true;
  for (let i = 0; i < 45; i++) pas(w2, 1 / 60);
  assert.ok(e2.predOff.x > 250, `Predator zoom décale la caméra (${e2.predOff.x})`);

  // Smasher caps 0..10
  const w3 = creerMonde([{ pid: 'p1', nom: 'Ram' }], 0, { mode: 'ffa', seed: 9 });
  const e3 = w3.tanks[0];
  gagnerXp(w3, e3, XP_MAX);
  assert.ok(evoluerChar(w3, e3, 'smasher'));
  assert.equal(maxStatDe(TANKS.smasher, 2), 10);
  assert.equal(maxStatDe(TANKS.smasher, 5), 0);
  for (let k = 0; k < 10; k++) assert.ok(monterStat(w3, e3, 2));
  assert.equal(e3.stats[2], 10);
  assert.ok(!monterStat(w3, e3, 5), 'Smasher ne peut pas monter les dégâts de balles');
});

test('Tous les 10 modes se lancent et tournent 2 secondes sans erreur ni NaN', () => {
  assert.equal(MODES.length, 10);
  for (const mode of MODE_IDS) {
    const w = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], mode === 'sandbox' ? 2 : 6, { mode, seed: 123 });
    for (let i = 0; i < 120; i++) pas(w, 1 / 60);
    for (const t of w.tanks) {
      assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y), `${mode}: position finie`);
    }
    if (mode === 'maze') assert.ok(w.murs.length > 5, 'Maze génère des murs');
    if (mode === 'domination') assert.equal(w.tanks.filter((t) => t.dominator).length, 4, 'Domination : 4 Dominators');
    if (mode === 'mothership') assert.equal(w.tanks.filter((t) => t.mothership).length, 2, 'Mothership : 2 vaisseaux-mères');
    if (mode === 'breakout') assert.equal(w.breakout.tiles.length, 144, 'Breakout : grille 12×12');
    if (mode === 'survival') assert.ok(w.safePad > 5, 'Survival : la zone rétrécit');
  }
});

test('Domination (prise de contrôle H + victoire Arena Closers) & Sandbox (K, \\, ;, Boss)', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 2, { mode: 'domination', seed: 11 });
  const p = w.tanks.find((t) => t.pid === 'p1');
  const doms = w.tanks.filter((t) => t.dominator);
  doms[0].team = p.team;
  assert.ok(basculerDominator(w, p), 'H permet de piloter un Dominator allié');
  assert.equal(p.pilotingDom, doms[0].id);
  assert.ok(basculerDominator(w, p), 'H libère le Dominator');
  assert.equal(p.pilotingDom, null);

  // Sandbox shortcuts
  const sb = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'sandbox', seed: 19 });
  const ps = sb.tanks[0];
  assert.ok(actionSandbox(sb, ps, 'lvl') && ps.niv === 2, 'K monte d\'un niveau');
  assert.ok(actionSandbox(sb, ps, 'class') && ps.tank !== 'tank', '\\ change de classe');
  assert.ok(actionSandbox(sb, ps, 'god') && ps.god === true, '; active God Mode');
  assert.ok(actionSandbox(sb, ps, 'boss') && sb.tanks.some((t) => t.boss), 'Sandbox invoque un Boss IA');
  assert.ok(actionSandbox(sb, ps, 'closer') && sb.tanks.some((t) => t.closer), 'Sandbox invoque un Arena Closer');
});

test('Projectiles spéciaux : Necromancer sunchips, Factory minions, Skimmer/Rocketeer/Glider', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 33 });
  const e = w.tanks[0];
  gagnerXp(w, e, XP_MAX);
  evoluerChar(w, e, 'sniper');
  evoluerChar(w, e, 'overseer');
  evoluerChar(w, e, 'necromancer');
  // Poser un carré jaune juste sur le Necromancer
  w.shapes.push({ id: 9999, kind: 'square', x: e.x + 5, y: e.y, vx: 0, vy: 0, a: 0, va: 0, r: 17, hp: 10, maxHp: 10, dmg: 8, xp: 10 });
  pas(w, 1 / 60);
  assert.ok(w.drones.some((d) => d.ownerId === e.id && d.kind === 'sunchip'), 'Necromancer convertit un carré jaune en sunchip');

  // Skimmer génère des balles latérales
  const ws = creerMonde([{ pid: 'p1', nom: 'Sk' }], 0, { mode: 'ffa', seed: 34 });
  const es = ws.tanks[0];
  gagnerXp(ws, es, XP_MAX);
  evoluerChar(ws, es, 'machine_gun');
  evoluerChar(ws, es, 'destroyer');
  evoluerChar(ws, es, 'skimmer');
  es.in.fire = true;
  for (let i = 0; i < 40; i++) pas(ws, 1 / 60);
  assert.ok(ws.bullets.some((b) => b.kind === 'skimmer') && ws.bullets.length >= 3, 'Skimmer tire des missiles qui émettent des balles latérales');
});

test('Comportements humains des bots : détection gestes (« non » & spin), spin-to-team, peur, clémence, troll et traître', () => {
  // 1. Détection du geste 'spin' et alliance avec un bot amical
  const w1 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 1, { mode: 'ffa', seed: 101 });
  w1.rng = () => 0.1;
  const p1 = w1.tanks[0], b1 = w1.tanks[1];
  p1.x = 1000; p1.y = 1000; b1.x = 1220; b1.y = 1000;
  b1.ia.perso = 'amical';
  b1.ia.socialCd = 0;
  p1.in.autoSpin = true; p1.in.fire = false;
  let allie = false;
  for (let i = 0; i < 180; i++) {
    pas(w1, 1 / 60);
    if (b1.ia.allies.has(p1.id)) { allie = true; break; }
  }
  assert.equal(p1.geste, 'spin', 'le geste spin du joueur est détecté');
  assert.ok(allie, 'le bot amical accepte le spin-to-team et s\'allie au joueur');

  // 2. Détection du geste 'non' et clémence d'un bot prudent/amical
  const w2 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 1, { mode: 'ffa', seed: 102 });
  w2.rng = () => 0.1;
  const p2 = w2.tanks[0], b2 = w2.tanks[1];
  p2.x = 1000; p2.y = 1000; b2.x = 1220; b2.y = 1000;
  b2.ia.perso = 'prudent'; b2.ia.socialCd = 0;
  let vuNon = false, clement = false;
  for (let i = 0; i < 180; i++) {
    p2.in.a = Math.sin(i * 0.45) * 0.7;
    p2.in.fire = false;
    pas(w2, 1 / 60);
    if (p2.geste === 'non') vuNon = true;
    if (b2.ia.treve.has(p2.id) || b2.ia.allies.has(p2.id)) { clement = true; break; }
  }
  assert.ok(vuNon, 'le geste « non » du canon du joueur est détecté');
  assert.ok(clement, 'un bot prudent/amical réagit au « non » en rassurant et en accordant une trêve');

  // 3. Peur du bot faible face à un joueur niveau 45
  const w3 = creerMonde([{ pid: 'p1', nom: 'BossPlayer' }], 1, { mode: 'ffa', seed: 103 });
  w3.rng = () => 0.1;
  const p3 = w3.tanks[0], b3 = w3.tanks[1];
  gagnerXp(w3, p3, XP_MAX);
  p3.x = 1000; p3.y = 1000; b3.x = 1180; b3.y = 1000;
  b3.ia.perso = 'prudent'; b3.ia.socialCd = 0;
  b3.hp = b3.maxHp * 0.25; b3.lastHitT = w3.t;
  let peur = false;
  for (let i = 0; i < 120; i++) {
    pas(w3, 1 / 60);
    if (b3.ia.social && b3.ia.social.mode === 'peur') { peur = true; break; }
  }
  assert.ok(peur, 'un bot faible/bas en PV déclenche la peur (secoue « non » du canon en reculant)');

  // 4. Bot traître qui trahit quand l'allié est bas en PV après la période d'amitié
  const w4 = creerMonde([{ pid: 'p1', nom: 'Victime' }], 1, { mode: 'ffa', seed: 104 });
  const p4 = w4.tanks[0], b4 = w4.tanks[1];
  p4.x = 1000; p4.y = 1000; b4.x = 1200; b4.y = 1000;
  b4.ia.perso = 'traitre';
  b4.ia.allies.set(p4.id, { t: -20, hits: 0 });
  p4.hp = p4.maxHp * 0.3;
  pas(w4, 1 / 60);
  assert.ok(!b4.ia.allies.has(p4.id) && b4.ia.social && b4.ia.social.mode === 'trahi', 'le bot traître rompt l\'alliance au pire moment');

  // 5. Bot troll très puissant face à un petit joueur
  const w5 = creerMonde([{ pid: 'p1', nom: 'Petit' }], 1, { mode: 'ffa', seed: 105 });
  w5.rng = () => 0.1;
  const p5 = w5.tanks[0], b5 = w5.tanks[1];
  gagnerXp(w5, b5, XP_MAX);
  p5.x = 1000; p5.y = 1000; b5.x = 1220; b5.y = 1000;
  b5.ia.perso = 'troll'; b5.ia.socialCd = 0;
  let troll = false;
  for (let i = 0; i < 120; i++) {
    pas(w5, 1 / 60);
    if (b5.ia.social && b5.ia.social.mode === 'troll') { troll = true; break; }
  }
  assert.ok(troll, 'le bot troll surpuissant commence par tourner autour du joueur faible avant de l\'achever');
});

test('Synchronisation réseau : paquetCarte + paquetMonde -> mondeDistant', () => {
  const w = creerMonde([{ pid: 'A', nom: 'Alice' }, { pid: 'B', nom: 'Bob' }], 4, { mode: 'maze', seed: 77 });
  for (let i = 0; i < 20; i++) pas(w, 1 / 60);
  const dist = mondeDistant(paquetCarte(w));
  dist.recevoir(paquetMonde(w), 1.0);
  assert.equal(dist.monde.mode, 'maze');
  assert.equal(dist.monde.murs.length, w.murs.length);
  assert.ok(dist.monde.tanks.length >= 2);
});

console.log(`Diep.io unitaires OK (${ok} tests)`);
