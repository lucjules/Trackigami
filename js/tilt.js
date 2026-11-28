// Direction par inclinaison du téléphone (COMPLETE-024) : le capteur d'orientation (DeviceOrientation) donne un volant analogique, comme une manette ou le pouce.
// Module PUR (aucun accès au DOM ni au capteur : l'application lui envoie les mesures, js/app/tilt.js) :
//   - un angle de référence (« neutre ») pris au calibrage : le joueur tient le téléphone comme il va jouer, puis appuie sur « Calibrer » ;
//   - une ZONE MORTE (degrés) autour du neutre : un téléphone tenu à la main ne tremble pas dans la direction ;
//   - une PLAGE (degrés) : l'inclinaison qui donne le volant à fond (-1 ou +1) ; entre les deux, réponse linéaire (la « réponse du volant » du joueur s'y applique ensuite) ;
//   - un lissage léger des mesures (le capteur est bruité) ;
//   - l'axe suit l'orientation de l'écran : portrait, paysage dans un sens ou dans l'autre (screen.orientation.angle).
// Désactivée par défaut ; l'autorisation du capteur (iOS) se demande sur un geste du joueur (js/app/tilt.js).
// AUCUN effet sur l'enregistrement ni la physique : la valeur n'est qu'une commande de volant de plus (Input.drive) ; comme toute commande elle est ensuite quantifiée au centième
// (quantSteer, replay.js) et enregistrée par InputRecorder, inchangés : une course jouée à l'inclinaison se rejoue à l'identique et se vérifie comme les autres.
export const TILT_DEFAULTS = { deadzone: 4, range: 30, invert: false };
export const TILT_LIMITS = { deadzone: [0, 15], range: [10, 60] };
const SMOOTH = 0.35;      // part de la mesure neuve dans la valeur lissée (1 = aucun lissage)

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);

// Les réglages du joueur, assainis (une valeur absurde ou manquante redonne la valeur par défaut).
export function cleanTilt(s) {
  const o = s && typeof s === 'object' ? s : {};
  const [dl, dh] = TILT_LIMITS.deadzone, [rl, rh] = TILT_LIMITS.range;
  return { deadzone: clamp(num(o.tiltDeadzone, TILT_DEFAULTS.deadzone), dl, dh), range: clamp(num(o.tiltRange, TILT_DEFAULTS.range), rl, rh), invert: o.tiltInvert === true };
}

// L'angle de roulis du volant, en degrés, d'une mesure { beta, gamma } selon l'angle de l'écran (0, 90, 180, 270). Un volant tourné vers la DROITE donne un angle POSITIF.
//   portrait (0)        : gamma (le côté droit du téléphone descend)
//   paysage (90, haut à gauche) : beta (le haut, à gauche, monte)       paysage (270, haut à droite) : -beta
//   portrait inversé (180) : -gamma
// Mesure absente ou non numérique : null.
export function wheelAngle(ev, screenAngle = 0) {
  if (!ev || !Number.isFinite(+ev.beta) || !Number.isFinite(+ev.gamma) || ev.beta === null || ev.gamma === null) return null;
  const a = ((Math.round(num(screenAngle, 0) / 90) * 90) % 360 + 360) % 360;
  const b = +ev.beta, g = +ev.gamma;
  return a === 90 ? b : a === 270 ? -b : a === 180 ? -g : g;
}

// Un angle (degrés, relatif au neutre) → volant de -1 à 1 : zone morte, puis linéaire jusqu'à la plage ; continue (aucun saut à la sortie de la zone morte).
export function tiltSteer(delta, { deadzone, range, invert } = TILT_DEFAULTS) {
  if (!Number.isFinite(delta)) return 0;
  const dz = clamp(num(deadzone, TILT_DEFAULTS.deadzone), 0, range - 1), r = Math.max(range, dz + 1);
  const a = Math.abs(delta);
  if (a <= dz) return 0;
  const v = Math.min(1, (a - dz) / (r - dz)) * Math.sign(delta);
  return invert ? -v : v;
}

export class TiltSteer {
  constructor() { this.cfg = { ...TILT_DEFAULTS }; this.on = false; this.reset(); }
  reset() { this.neutral = null; this.angle = null; this.screen = 0; this.smooth = null; this.t = 0; }
  configure(cfg) { this.cfg = { ...TILT_DEFAULTS, ...cfg }; }
  enable(on) { this.on = !!on; if (!this.on) this.reset(); }
  // Une mesure du capteur. Le premier angle reçu (ou le premier après un changement d'orientation de l'écran) sert de neutre tant que le joueur n'a pas calibré.
  feed(ev, screenAngle = 0) {
    const w = wheelAngle(ev, screenAngle);
    if (w === null) return;
    if (this.screen !== screenAngle) { this.screen = screenAngle; this.neutral = null; this.smooth = null; }
    this.smooth = this.smooth === null ? w : this.smooth + SMOOTH * (w - this.smooth);
    this.angle = this.smooth;
    if (this.neutral === null) this.neutral = this.angle;
    this.t++;
  }
  calibrate() { if (this.angle !== null) this.neutral = this.angle; return this.angle !== null; }
  has() { return this.angle !== null; }
  // Le capteur s'est tu (onglet masqué, capteur coupé) : le volant revient au centre ; le neutre est gardé.
  silence() { this.angle = null; this.smooth = null; }
  // La commande de volant de -1 à 1 ; 0 si désactivée ou sans mesure.
  value() { return this.on && this.angle !== null && this.neutral !== null ? tiltSteer(this.angle - this.neutral, this.cfg) : 0; }
}
