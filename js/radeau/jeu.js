// Jeu du radeau : la boucle de jeu. Assemble la physique (Rapier, pas de temps fixe), le niveau, le radeau, le
// dessin (Three.js, interpolé entre deux pas de physique), la caméra, l'interface et les sons.
// Base technique : pas encore de gameplay (ni joueurs, ni pets) ; le radeau tombe dans l'eau et flotte.
import * as THREE from '../../vendor/3d/three.module.min.js';
import { CONFIG } from './config.js';
import { chargerPhysique, creerMonde, Horloge } from './physique.js';
import { creerRadeauPhysique, flottaison, creerRadeauVisuel } from './radeau.js';
import { construireNiveau } from './niveaux.js';
import { creerRendu } from './rendu.js';
import { creerInterface } from './ui.js';
import { audio } from './audio.js';

/**
 * Démarre le jeu dans `conteneur` (un élément qui a une taille). → API :
 *   arreter()            : arrête tout et libère la mémoire (à appeler en quittant la page)
 *   lacher(inclinaison)  : relâche le radeau de sa hauteur de départ (inclinaison en degrés)
 *   etat()               : mesures (hauteur, vitesse, inclinaison, pas, images/s…)
 *   simuler(secondes)    : fait avancer la physique tout de suite, sans attendre l'écran (pour les tests)
 */
export async function demarrer(conteneur, { cfg = CONFIG, lite = false } = {}) {
  const R = await chargerPhysique();
  const rendu = creerRendu(THREE, conteneur, cfg, { lite });
  const monde = creerMonde(R, cfg);
  const niveau = construireNiveau('essai', { THREE, R, monde, scene: rendu.scene });
  const visuel = creerRadeauVisuel(THREE, cfg);
  rendu.scene.add(visuel);
  const horloge = new Horloge(cfg.physique);
  const ui = creerInterface(conteneur, { onLacher: () => lacher(cfg.radeau.relacherInclinaison * (Math.random() * 2 - 1)) });

  let radeau = null, info = { immersion: 0, profondeur: 0 }, ploufs = 0;
  const avant = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, apres = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const photo = (o) => { const t = radeau.corps.translation(), r = radeau.corps.rotation(); o.p.set(t.x, t.y, t.z); o.q.set(r.x, r.y, r.z, r.w); };

  function lacher(inclinaison = cfg.radeau.inclinaisonDepart) {
    if (radeau) monde.removeRigidBody(radeau.corps);
    radeau = creerRadeauPhysique(R, monde, cfg, cfg.radeau.depart, inclinaison);
    info = { immersion: 0, profondeur: 0 };
    photo(avant); photo(apres);
  }
  lacher();

  // Éclaboussure : un anneau d'écume qui s'agrandit et s'efface quand le radeau tombe dans l'eau.
  const anneau = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  anneau.rotation.x = -Math.PI / 2;
  rendu.scene.add(anneau);
  let eclat = 1;

  /** Un pas de physique (durée fixe dt). */
  function pas(dt) {
    photo(avant);
    const sec = info.immersion === 0;
    info = flottaison(radeau, cfg, niveau.eau);
    const vy = radeau.corps.linvel().y;
    if (sec && info.immersion > 0 && vy < -cfg.eau.ploufVitesse) {
      ploufs++;
      const force = Math.min(1, -vy / 12), t = radeau.corps.translation();
      eclat = 0; anneau.position.set(t.x, niveau.eau(t.x, t.z) + 0.02, t.z);
      audio.plouf(force);
    }
    monde.step();
    photo(apres);
  }

  // ---------- Caméra : derrière et au-dessus du radeau, elle suit en douceur ----------
  const cam = rendu.camera, vise = new THREE.Vector3(), voulu = new THREE.Vector3(), cible = new THREE.Vector3();
  function camera(dt, pos, premier = false) {
    const c = cfg.camera;
    voulu.set(pos.x, Math.max(pos.y, niveau.eau(pos.x, pos.z)) + c.hauteur, pos.z - c.distance);
    const k = premier ? 1 : 1 - Math.exp(-c.souplesse * dt);
    cam.position.lerp(voulu, k);
    vise.lerp(cible.set(pos.x, pos.y + 0.5, pos.z + c.viseeDevant), k);
    cam.lookAt(vise);
  }

  // ---------- Mesures (panneau) ----------
  const haut = new THREE.Vector3();
  function etat() {
    const t = radeau.corps.translation(), v = radeau.corps.linvel(), r = radeau.corps.rotation();
    haut.set(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    const fond = t.y - cfg.radeau.rayonBoudin;
    return {
      y: t.y, fond, eau: niveau.eau(t.x, t.z), vy: v.y, vitesse: Math.hypot(v.x, v.y, v.z),
      inclinaison: (Math.acos(Math.max(-1, Math.min(1, haut.y))) * 180) / Math.PI,
      immersion: info.immersion, ploufs, pas: horloge.pasFaits, temps: horloge.tempsSimule, retard: horloge.retard,
      ...rendu.qualite(),
    };
  }
  let pasSec = 0, pasCompte = 0, panneauT = 0;
  function majPanneau(dt) {
    panneauT += dt;
    if (panneauT < 0.25) return;
    const e = etat();
    pasSec = Math.round((horloge.pasFaits - pasCompte) / panneauT); pasCompte = horloge.pasFaits; panneauT = 0;
    const calme = Math.abs(e.vy) < 0.05 && e.immersion > 0;
    ui.montre('etat', e.immersion === 0 ? 'en l\'air' : calme ? 'flotte' : 'dans l\'eau');
    ui.montre('hauteur', `${(e.fond - e.eau).toFixed(2)} m`);
    ui.montre('vitesse', `${e.vy.toFixed(2)} m/s`);
    ui.montre('penche', `${e.inclinaison.toFixed(1)}°`);
    ui.montre('images', e.fps ? String(Math.round(e.fps)) : '…');
    ui.montre('pas', String(pasSec));
    ui.montre('resolution', `${e.largeur} × ${e.hauteur}`);
  }

  // ---------- La boucle ----------
  let raf = 0, dernier = null, fini = false;
  const pos = new THREE.Vector3();
  function image(ts) {
    if (fini) return;
    raf = requestAnimationFrame(image);
    const dt = dernier == null ? 0 : (ts - dernier) / 1000;
    dernier = ts;
    const alpha = horloge.avancer(dt, pas);
    // Dessin entre l'état d'avant et l'état d'après le dernier pas : mouvement fluide à toute fréquence d'écran.
    visuel.position.lerpVectors(avant.p, apres.p, alpha);
    visuel.quaternion.slerpQuaternions(avant.q, apres.q, alpha);
    pos.copy(visuel.position);
    camera(dt, pos, dt === 0);
    niveau.maj(dt);
    if (eclat < 1) {
      eclat = Math.min(1, eclat + dt / 0.8);
      anneau.scale.setScalar(1.6 + eclat * 3);
      anneau.material.opacity = 0.8 * (1 - eclat);
    }
    rendu.mesure(dt);
    rendu.dessiner();
    majPanneau(dt);
  }
  const auRetour = () => { if (!document.hidden) { dernier = null; horloge.reprendre(); } };
  document.addEventListener('visibilitychange', auRetour);
  raf = requestAnimationFrame(image);

  return {
    lacher, etat,
    simuler(secondes) { const n = Math.round(secondes / cfg.physique.pasFixe); for (let i = 0; i < n; i++) pas(cfg.physique.pasFixe); return etat(); },
    /** Couleurs de l'image affichée (pour les tests : l'image n'est pas vide). */
    echantillon() {
      rendu.dessiner();
      const gl = rendu.renderer.getContext(), w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight;
      const px = new Uint8Array(w * hh * 4);
      gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let eau = 0, ciel = 0, radeauPx = 0, total = 0;
      for (let i = 0; i < px.length; i += 4 * 7) {
        const r = px[i], g = px[i + 1], b = px[i + 2]; total++;
        if (b > 150 && r < 120 && g > 120) eau++;
        else if (r > 180 && g > 200 && b > 225) ciel++;
        else if (r > 200 && g > 150 && g < 215 && b > 120 && b < 180) radeauPx++;
      }
      return { eau: eau / total, ciel: ciel / total, radeau: radeauPx / total };
    },
    arreter() {
      fini = true; cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', auRetour);
      visuel.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      anneau.geometry.dispose(); anneau.material.dispose();
      ui.liberer(); niveau.liberer(); monde.free(); rendu.liberer();
    },
  };
}
