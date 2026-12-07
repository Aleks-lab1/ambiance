// Jeu du radeau : mesures sur une fenêtre glissante (SPEC.md §50), sans rien créer à chaque mesure (utilisable dans la
// boucle de jeu). La fenêtre est faite de deux moitiés : la moitié en cours et la précédente ; les valeurs lues portent
// donc sur les `duree`/2 à `duree` dernières millisecondes (« pire cas sur 10 s » : le pire des 5 à 10 dernières s).

export class Fenetre {
  /** duree : ms couvertes par la fenêtre (deux moitiés). */
  constructor(duree) {
    this.moitie = duree / 2; this.t0 = -Infinity; this.dernier = null;
    this.n0 = 0; this.s0 = 0; this.q0 = 0; this.m0 = -Infinity; // moitié en cours : nombre, somme, somme des carrés, max
    this.n1 = 0; this.s1 = 0; this.q1 = 0; this.m1 = -Infinity; // moitié précédente
  }
  /** Passe à la moitié suivante quand il le faut (t en ms). */
  tourner(t) {
    if (t - this.t0 < this.moitie) return;
    if (t - this.t0 < 2 * this.moitie) { this.n1 = this.n0; this.s1 = this.s0; this.q1 = this.q0; this.m1 = this.m0; this.t0 += this.moitie; }
    else { this.n1 = 0; this.s1 = 0; this.q1 = 0; this.m1 = -Infinity; this.t0 = t; } // plus rien depuis longtemps
    this.n0 = 0; this.s0 = 0; this.q0 = 0; this.m0 = -Infinity;
  }
  /** Ajoute une mesure v à l'instant t (ms). */
  ajouter(v, t) {
    this.tourner(t);
    this.n0++; this.s0 += v; this.q0 += v * v;
    if (v > this.m0) this.m0 = v;
    this.dernier = v;
  }
  /** Plus grande valeur gardée à l'instant t (-Infinity s'il n'y en a pas) ; sans rien créer. */
  pire(t) { this.tourner(t); return this.m0 > this.m1 ? this.m0 : this.m1; }
  /** Remet à zéro. */
  vider() { this.t0 = -Infinity; this.dernier = null; this.n0 = this.n1 = 0; this.s0 = this.s1 = this.q0 = this.q1 = 0; this.m0 = this.m1 = -Infinity; }
  /** Résumé à l'instant t → o = { n, dernier, moy, max, ecart (écart type), somme } (null quand il n'y a rien). */
  resume(t, o = {}) {
    this.tourner(t);
    const n = this.n0 + this.n1, s = this.s0 + this.s1;
    o.n = n; o.somme = s; o.dernier = this.dernier;
    o.moy = n ? s / n : null;
    o.max = n ? Math.max(this.m0, this.m1) : null;
    o.ecart = n > 1 ? Math.sqrt(Math.max(0, (this.q0 + this.q1) / n - (s / n) ** 2)) : null;
    return o;
  }
}
