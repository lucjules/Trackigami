// Éléments partagés par les familles de méthodes de RaceSession (voir race.js).
import * as THREE from '../vendor/three.module.min.js';
// Format des fantômes : js/ghostFormat.js (sans rendu : la fonction serveur s'en sert aussi).
export { GHOST_EVERY, GHOST_VEHICLES, ghostVehicleAt } from '../ghostFormat.js';

// Caméras en plus pour les replays.
export const REPLAY_CAMS = [{ name: 'TV', tv: true }, { name: 'Orbite libre', orbit: true }, { name: 'Libre', free: true }, { name: 'Cinématique', cine: true }];      // Libre, Cinématique : Replay Theater (theater/cameras.js)

export const CAM_MODES = [
  { name: 'Poursuite', dist: 6.6, height: 2.3, look: 6, lookUp: 0.9, fov: 68 },      // PROTOTYPE « élan » : plus proche et plus basse (avant 9,5 / 3,7 / 66°)
  { name: 'Proche', dist: 5.0, height: 1.7, look: 7, lookUp: 0.8, fov: 72 },
  { name: 'Capot', hood: true, fov: 76 },
  { name: 'Lointaine', dist: 14, height: 5.6, look: 4, lookUp: 1.6, fov: 62 },
];

export const tmpV = new THREE.Vector3();

export const tmpV2 = new THREE.Vector3();

export const tmpM = new THREE.Matrix4();
