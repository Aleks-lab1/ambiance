// Gros messages sur la liaison directe (js/online/frag.js) : PeerJS refuse tout message de 16 300 octets ou plus (il le jette
// sans rien lancer). Un message trop gros est coupé en morceaux, puis remis entier : sans navigateur.
import assert from 'node:assert/strict';
import { decouper, assembleur, envoyerDirect, SEUIL, PART } from '../../js/online/frag.js';
import { creerMonde, carteEntiere, changements, carteDistante } from '../../js/conquete-core.js';

let ok = 0;
const t = (nom, fn) => { fn(); ok++; console.log('  ✓ ' + nom); };
const LIMITE_PEERJS = 16300;
const octets = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
const noms = ['Alice', 'Bob', 'Chloé', 'David', 'Emma', 'Farid', 'Gaël', 'Hana'];

t('un petit message part tel quel (aucun morceau)', () => {
  assert.equal(decouper({ t: 'ping' }), null);
  assert.equal(decouper({ t: 'state', room: { players: [{ name: 'Alice', score: 3 }] } }), null);
  assert.equal(decouper({ t: 'x', d: 'a'.repeat(SEUIL - 100) }), null, 'juste sous le seuil : tel quel');
});

t('un message de 22 Ko est coupé : chaque morceau passe sous la limite de PeerJS et il est remis à l\'identique', () => {
  const msg = { t: 'cq-g', gid: 'abcdefgh', W: 130, H: 85, b: 95, full: '0123456789abcdefghijklmnopqrstuvwxyz'.repeat(620) };
  assert.ok(octets(msg) > LIMITE_PEERJS, 'le message d\'origine serait jeté');
  const parts = decouper(msg);
  assert.ok(parts && parts.length >= 5, `morceaux : ${parts && parts.length}`);
  for (const p of parts) assert.ok(octets(p) < LIMITE_PEERJS, `morceau de ${octets(p)} octets`);
  const a = assembleur();
  let sortie = null, intermediaires = 0;
  for (const p of parts) { const r = a.ajouter(JSON.parse(JSON.stringify(p))); if (r) sortie = r; else intermediaires++; }
  assert.equal(intermediaires, parts.length - 1, 'rien avant le dernier morceau');
  assert.deepEqual(sortie, msg);
  assert.equal(a.attente, 0, 'rien en attente une fois fini');
});

t('texte difficile : accents, emojis, guillemets, retours à la ligne, barres obliques : octets comptés en UTF-8 et remis à l\'identique', () => {
  const dur = 'é«»"\'\\/\n\t😀🎉€ü'.repeat(900);
  const msg = { t: 'tel', nom: 'Chloé 🎨', texte: dur, nombres: Array.from({ length: 3000 }, (_, i) => i * 7) };
  const parts = decouper(msg);
  assert.ok(parts);
  for (const p of parts) assert.ok(octets(p) < LIMITE_PEERJS, `morceau de ${octets(p)} octets`);
  const a = assembleur();
  let sortie = null;
  for (const p of parts) sortie = a.ajouter(p) || sortie;
  assert.deepEqual(sortie, msg);
});

t('un texte de 5 000 caractères sans accent reste entier ; avec des caractères à 3 octets, il est coupé', () => {
  assert.equal(decouper({ d: 'a'.repeat(PART) }), null);
  assert.ok(decouper({ d: '€'.repeat(5200) }), '5 200 × 3 octets = 15 600 : trop près de la limite');
});

t('un dessin du Téléphone dessiné (40 000 nombres) passe en morceaux et revient entier', () => {
  const msg = { type: 'act', a: { type: 'send', log: Array.from({ length: 40000 }, (_, i) => (i * 37) % 997) } };
  const parts = decouper(msg);
  assert.ok(parts.length > 20 && parts.length < 100, `morceaux : ${parts.length}`);
  const a = assembleur();
  let sortie = null;
  for (const p of parts) sortie = a.ajouter(p) || sortie;
  assert.deepEqual(sortie, msg);
});

t('morceaux dans le désordre ou en double : remis entiers une seule fois', () => {
  const msg = { t: 'gros', d: 'xyz'.repeat(9000) };
  const parts = decouper(msg);
  const a = assembleur();
  const ordre = [...parts].reverse();
  const sorties = [];
  for (const p of ordre) { const r = a.ajouter(p); if (r) sorties.push(r); }
  assert.equal(sorties.length, 1);
  assert.deepEqual(sorties[0], msg);
  const b = assembleur();
  const s2 = [];
  for (const p of [parts[0], parts[0], ...parts.slice(1), parts[1]]) { const r = b.ajouter(p); if (r) s2.push(r); }
  assert.ok(s2.length >= 1 && s2[0].d === msg.d, 'le doublon ne casse rien');
});

t('deux gros messages qui se suivent : deux messages, chacun entier, dans l\'ordre', () => {
  const m1 = { t: 'un', d: 'a'.repeat(30000) }, m2 = { t: 'deux', d: 'b'.repeat(26000) };
  const a = assembleur();
  const sorties = [];
  for (const p of [...decouper(m1), { t: 'ping' }, ...decouper(m2)]) {
    if (p.t === 'frag') { const r = a.ajouter(p); if (r) sorties.push(r); } else sorties.push(p);
  }
  assert.deepEqual(sorties.map((m) => m.t), ['un', 'ping', 'deux']);
  assert.equal(sorties[0].d.length, 30000);
  assert.equal(sorties[2].d.length, 26000);
});

t('morceaux abîmés ou mal formés : ignorés sans planter', () => {
  const a = assembleur();
  for (const m of [null, undefined, 3, 'x', {}, { t: 'frag' }, { t: 'frag', id: 1, i: 0, n: 2 }, { t: 'frag', id: 1, i: 5, n: 2, d: 'x' }, { t: 'frag', id: 1, i: -1, n: 2, d: 'x' },
    { t: 'frag', id: 1, i: 0, n: 0, d: 'x' }, { t: 'frag', id: 1, i: 0, n: 100000, d: 'x' }, { t: 'frag', id: 1, i: 0.5, n: 2, d: 'x' }, { t: 'frag', id: 1, i: 0, n: '2', d: 'x' }]) {
    assert.equal(a.ajouter(m), null);
  }
  assert.equal(a.attente, 0, 'rien gardé');
  assert.equal(a.ajouter({ t: 'frag', id: 9, i: 0, n: 1, d: 'pas du json {' }), null);
  assert.equal(a.ajouter({ t: 'frag', id: 9, i: 0, n: 1, d: '42' }), null, 'un nombre n\'est pas un message');
  assert.deepEqual(a.ajouter({ t: 'frag', id: 9, i: 0, n: 1, d: '{"t":"ok"}' }), { t: 'ok' });
});

t('un message jamais fini est oublié au bout de 30 s et il n\'y en a pas plus de 4 en attente', () => {
  let maintenant = 1000;
  const a = assembleur(() => maintenant);
  assert.equal(a.ajouter({ t: 'frag', id: 1, i: 0, n: 3, d: 'a' }), null);
  assert.equal(a.attente, 1);
  maintenant += 31000;
  assert.equal(a.ajouter({ t: 'frag', id: 2, i: 0, n: 3, d: 'b' }), null);
  assert.equal(a.attente, 1, 'l\'ancien est oublié');
  for (let id = 3; id < 12; id++) a.ajouter({ t: 'frag', id, i: 0, n: 3, d: 'c' });
  assert.ok(a.attente <= 4, `en attente : ${a.attente}`);
});

t('envoyerDirect : petit = un envoi tel quel ; gros = plusieurs envois ; relais = toujours un seul envoi', () => {
  const envoyes = [];
  const conn = { send: (m) => envoyes.push(m) };
  envoyerDirect(conn, { t: 'ping' });
  assert.deepEqual(envoyes, [{ t: 'ping' }]);
  envoyes.length = 0;
  envoyerDirect(conn, { t: 'gros', d: 'z'.repeat(40000) });
  assert.ok(envoyes.length > 5 && envoyes.every((m) => m.t === 'frag'));
  envoyes.length = 0;
  envoyerDirect({ relay: true, send: (m) => envoyes.push(m) }, { t: 'gros', d: 'z'.repeat(40000) });
  assert.equal(envoyes.length, 1, 'le relais n\'a pas cette limite');
});

t('La conquête : la carte entière de 1 à 8 personnages passe en direct (morceaux), et la copie chez le téléphone est exacte', () => {
  const tailles = [];
  for (let n = 1; n <= 8; n++) {
    const w = creerMonde(noms.slice(0, n).map((nom, i) => ({ pid: 'p' + i, nom, couleur: 'vert' })), 0, {});
    const msg = { t: 'cq-g', gid: 'abcdefgh', W: w.W, H: w.H, b: w.jv, full: carteEntiere(w) };
    tailles.push(octets(msg));
    const parts = decouper(msg);
    if (octets(msg) >= SEUIL) assert.ok(parts, `${n} personnages : ${octets(msg)} octets, il faut couper`);
    const a = assembleur();
    let recu = parts ? null : msg;
    if (parts) for (const p of parts) { assert.ok(octets(p) < LIMITE_PEERJS); recu = a.ajouter(JSON.parse(JSON.stringify(p))) || recu; }
    const c = carteDistante();
    assert.equal(c.recevoir(recu), 'ok');
    assert.equal(c.version, w.jv);
  }
  assert.ok(tailles[4] > LIMITE_PEERJS, `à 5 personnages la carte (${tailles[4]} octets) dépasse la limite : c\'était le bug`);
});

t('La conquête : un gros paquet de cases changées (grande boucle fermée) passe aussi en morceaux et se recopie', () => {
  const w = creerMonde(noms.slice(0, 4).map((nom, i) => ({ pid: 'p' + i, nom, couleur: 'vert' })), 0, {});
  const c = carteDistante();
  const plein = { t: 'cq-g', gid: 'x', W: w.W, H: w.H, b: w.jv, full: carteEntiere(w) };
  assert.equal(c.recevoir(JSON.parse(JSON.stringify(plein))), 'ok');
  const avant = w.jv;
  for (let i = 0; i < 4000; i++) { const k = (i * 7) % (w.W * w.H); w.own[k] = 2; w.tr[k] = 0; w.jr.push(k, 2, 0); w.jv++; }
  const ch = changements(w, avant);
  const msg = { t: 'cq-g', gid: 'x', a: avant, b: w.jv, d: ch };
  assert.ok(octets(msg) > LIMITE_PEERJS, `${octets(msg)} octets`);
  const a = assembleur();
  let recu = null;
  for (const p of decouper(msg)) recu = a.ajouter(JSON.parse(JSON.stringify(p))) || recu;
  assert.equal(c.recevoir(recu), 'ok');
  assert.equal(c.version, w.jv);
});

console.log(`\n${ok} vérifications passées`);
