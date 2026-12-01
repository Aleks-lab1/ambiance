// Jeu du radeau : le moteur physique (Rapier 3D) et l'horloge à pas de temps fixe.
// Rapier est chargé une seule fois (son code WebAssembly est inclus dans vendor/3d/rapier.mjs).
import RAPIER from '../../vendor/3d/rapier.mjs';

let pret = null;
/** Charge Rapier (une seule fois). → le module RAPIER, prêt à servir. */
export function chargerPhysique() {
  if (!pret) pret = RAPIER.init().then(() => RAPIER);
  return pret;
}

/** Monde physique vide, réglé selon config.physique. */
export function creerMonde(R, cfg) {
  const monde = new R.World({ x: 0, y: -cfg.physique.gravite, z: 0 });
  monde.timestep = cfg.physique.pasFixe;
  monde.numSolverIterations = cfg.physique.iterations;
  return monde;
}

/**
 * Horloge à pas fixe : chaque image apporte un temps réel variable (dt), la physique avance toujours par pas égaux.
 * avancer(dt, pas) appelle pas() autant de fois qu'il faut (au plus sousPasMax) et renvoie alpha (0…1) : la fraction
 * du pas suivant déjà écoulée, pour dessiner entre l'état précédent et l'état actuel (interpolation = mouvement fluide
 * même si l'écran n'affiche pas exactement 60 images/s).
 */
export class Horloge {
  constructor({ pasFixe, sousPasMax, rattrapageMax }) {
    this.pas = pasFixe; this.max = sousPasMax; this.rattrapage = rattrapageMax;
    this.reste = 0; this.pasFaits = 0; this.tempsSimule = 0; this.retard = 0;
  }
  avancer(dt, pas) {
    this.reste += Math.min(Math.max(0, dt), this.rattrapage);
    let n = 0;
    while (this.reste >= this.pas && n < this.max) {
      pas(this.pas);
      this.reste -= this.pas; n++;
      this.pasFaits++; this.tempsSimule += this.pas;
    }
    // Trop de retard (écran très lent) : on abandonne ce retard, le jeu ralentit plutôt que de bloquer.
    if (this.reste >= this.pas) { this.retard += this.reste - this.pas; this.reste = this.pas * 0.999; }
    return this.reste / this.pas;
  }
  /** Après une pause (onglet caché) : on repart sans rattraper. */
  reprendre() { this.reste = 0; }
}
