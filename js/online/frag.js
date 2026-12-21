// Gros messages sur la liaison directe (WebRTC, PeerJS en JSON).
//
// PeerJS refuse tout message dont le JSON fait 16 300 octets ou plus : il le JETTE sans rien lancer (juste un événement
// d'erreur « Message too big for JSON channel »). Sur le relais, aucun souci. En direct, la carte entière de La conquête
// (≈ 22 Ko à 5 joueurs), un dessin du Téléphone dessiné ou un gros écran n'arrivaient donc jamais.
// Ici : un message trop gros est coupé en morceaux `{ t: 'frag', id, i, n, d }` envoyés à la suite sur la même connexion
// (fiable et ordonnée), et remis en un seul message à l'arrivée. Un message petit part tel quel, comme avant.

export const SEUIL = 15000;   // octets de JSON : en dessous, envoi tel quel (PeerJS refuse ≥ 16 300)
export const PART = 5000;     // caractères par morceau (≤ 3 octets chacun : 15 Ko au pire, l'enveloppe en plus)
const MAX_PARTS = 600;        // un message ne dépasse pas ≈ 3 millions de caractères
const MAX_EN_COURS = 4;       // messages en cours de réception par connexion

let suivant = 1;

/** Octets d'un texte en UTF-8, sans rien créer quand c'est évident (≤ 3 octets par caractère). */
function octets(j) {
  if (j.length * 3 < SEUIL) return j.length * 3;
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(j).length;
  return j.length * 3;
}

/** Morceaux à envoyer à la place de `msg`, ou null si `msg` est assez petit pour partir tel quel. */
export function decouper(msg) {
  let j;
  try { j = JSON.stringify(msg); } catch { return null; }
  if (typeof j !== 'string' || octets(j) < SEUIL) return null;
  const id = suivant++;
  const n = Math.ceil(j.length / PART);
  const out = [];
  for (let i = 0; i < n; i++) out.push({ t: 'frag', id, i, n, d: j.slice(i * PART, (i + 1) * PART) });
  return out;
}

/** Envoie `msg` par `conn` (connexion PeerJS directe), coupé en morceaux s'il est trop gros. */
export function envoyerDirect(conn, msg) {
  const parts = conn.relay ? null : decouper(msg);
  if (!parts) { conn.send(msg); return; }
  for (const p of parts) conn.send(p);
}

/**
 * Remet les morceaux d'une connexion en message entier : `ajouter(m)` renvoie le message entier quand le dernier morceau
 * arrive, sinon null (morceau gardé, ou refusé s'il est abîmé). Un message jamais fini est oublié au bout de 30 s.
 */
export function assembleur(maintenant = () => Date.now()) {
  const encours = new Map(); // id → { n, parts, recu, t }
  return {
    get attente() { return encours.size; },
    ajouter(m) {
      if (!m || m.t !== 'frag' || typeof m.d !== 'string') return null;
      const { id, i, n } = m;
      if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > MAX_PARTS || i < 0 || i >= n) return null;
      const t = maintenant();
      for (const [k, v] of encours) if (t - v.t > 30000) encours.delete(k);
      let e = encours.get(id);
      if (!e || e.n !== n) {
        if (encours.size >= MAX_EN_COURS) encours.delete(encours.keys().next().value);
        e = { n, parts: new Array(n), recu: 0, t };
        encours.set(id, e);
      }
      if (e.parts[i] === undefined) { e.parts[i] = m.d; e.recu++; }
      e.t = t;
      if (e.recu < n) return null;
      encours.delete(id);
      try {
        const r = JSON.parse(e.parts.join(''));
        return r && typeof r === 'object' ? r : null;
      } catch { return null; }
    },
  };
}
