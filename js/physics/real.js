// Physique « réaliste » — version d'ESSAI (V0 en 0.35.0, V0.1 en 0.36.0 ; docs/ANALYSE-PHYSIQUE.md). Seulement pour SENTIR la future physique : aucun record,
// aucun classement, aucun replay (la course est marquée non vérifiable), pas de calibrage des circuits, des médailles ni du pilote automatique. Un circuit peut
// être impossible à finir.
//
// La voiture est un CORPS RIGIDE (masse, inertie en tangage, roulis et lacet, rotation dans les trois axes) porté par QUATRE ROUES : chacune a sa suspension
// (ressort, amortisseur, butée) donc SA charge, et un pneu dont l'adhérence sature (formule de type Pacejka) et dépend de cette charge, dans un cercle de friction.
// V0.1 : pneus tendres de F1 (beaucoup d'adhérence, réponse vive), braquage réduit avec la vitesse, moteur et freins dosés sous la limite du pneu (ni patinage
// ni blocage), réceptions bues par les amortisseurs. Moteur limité en puissance (65 % sur l'arrière), traînée et appui, freins répartis avant / arrière.
// En l'air : le moment cinétique, un PETIT contrôle (volant, gaz, frein) et l'air qui pousse la caisse selon son orientation. Une roue dans le vide n'a plus
// d'appui : la voiture penche de ce côté et peut basculer.
//
// Ce qui reste la physique actuelle dans cette V0 : les murs, obstacles et bordures (sondes de walls.js), les loopings, murs et tubes (ribbon.js), la moto, le
// bateau, le deltaplane et la gravité inversée (la voiture repasse alors sur l'ancienne physique, puis revient). Pas de déterminisme garanti entre machines
// (ce n'est pas nécessaire : rien n'est rejoué). Toutes les forces sont rapportées à la masse (des accélérations, en m/s²).
import { CarPhysics } from '../physics.js';
import { DT } from '../constants.js';
import { CAR } from './specs.js';
import { datan, datan2, dasin, dsin, dcos, hypot2 } from '../dmath.js';

export const REAL = {
  hcg: 0.36,          // hauteur du centre de gravité au-dessus du bas de la voiture (m)
  tw: 0.95,           // demi-voie (m)
  a: 1.35, b: 1.4,    // centre de gravité -> essieux avant / arrière (m)
  hp: 0.75,           // hauteur des points d'ancrage des suspensions (m)
  rest: 0.85,         // longueur de suspension + rayon de roue au repos (m)
  staticComp: 0.1,    // écrasement à l'arrêt (m) : fixe la raideur des ressorts
  travel: 0.42,       // écrasement au-delà duquel la butée prend le relais (m)
  zeta: 0.42,         // amortissement (part du critique)…
  zetaBump: 1.8,      // … à l'écrasement rapide (réception) : l'amortisseur boit le choc au lieu de le rendre (pas de rebond)
  arbF: 1.1, arbR: 0.55,   // barres antiroulis avant / arrière (part de la raideur d'un ressort) : moins de roulis, roue intérieure gardée au sol ; plus raide à l'avant = voiture stable (sous-vireuse)
  mu: 1.9,            // adhérence du pneu sur route (0.36 : pneus tendres de F1)
  B: 13, C: 1.5,      // forme de la courbe d'adhérence : pic vers 7,5° de dérive, réponse vive
  tc: 0.92,           // motricité et freinage gardés sous la limite du pneu (part de l'adhérence restante après le virage) : pas de patinage ni de blocage
  power: 430,         // puissance (W/kg)
  traction: 24,       // poussée maximale des roues (m/s²) à basse vitesse
  rearShare: 0.65,    // part du moteur sur l'arrière
  drag: 8.5e-4,       // traînée (m/s² par (m/s)²)
  downforce: 0.0035,  // appui (m/s² par (m/s)²)
  brake: 34,          // freinage maximal (m/s²)
  brakeFront: 0.62,   // part du freinage à l'avant
  engineBrake: 0.8,   // frein moteur, gaz relâchés (m/s²)
  rolling: 0.012,     // résistance au roulement (part de la charge)
  reverse: 8, reverseMax: 15,
  steerMax: 0.45,     // braquage maximal des roues (rad, ≈ 26°) à l'arrêt…
  steerV: 12,         // … réduit avec la vitesse : steerMax / (1 + v / steerV) (≈ 12° à 50 km/h, 5° à 200 km/h)
  Ipitch: 1.75, Iyaw: 1.95, Iroll: 0.55,      // inerties (m²) : tangage, lacet, roulis
  airDamp: 0.03,      // amortissement de la rotation en l'air (1/s), presque rien
  // Petit contrôle en l'air (0.36) : bien moins que la physique officielle, juste de quoi le sentir. Volant : la voiture pivote (et penche un peu) ;
  // gaz : le nez descend ; frein : il remonte. Accélération angulaire (rad/s²) tant que la rotation AJOUTÉE dans ce sens reste sous son plafond (rad/s) :
  // ≈ 13 °/s au volant et 14 °/s aux pédales (la physique officielle : 26 °/s et 22° de bascule). La rotation prise au décollage reste ; on peut juste la nuancer.
  airYaw: 0.7, airYawRate: 0.22, airRoll: 0.3, airRollRate: 0.1, airPitch: 0.7, airPitchRate: 0.18,
  // L'air sur la caisse (en vol) : une plaque qui s'oppose à la vitesse perpendiculaire à ses faces. Voiture tournée : l'air la pousse de côté (la trajectoire suit
  // un peu le nez). Nez levé : elle porte un peu et freine ; nez baissé : elle plonge.
  airSide: 0.004, airLift: 0.004,
  bodyK: 650, bodyC: 26, bodyMu: 0.55,       // caisse contre la route (toit, flancs, nez) : raideur, amortissement, frottement
  roofReset: 1.5,     // secondes sur le toit (ou le flanc), presque à l'arrêt, avant le retour automatique au checkpoint
};
// Coins de la caisse (repère de la voiture, depuis le bas du centre) : seuls points de la carrosserie qui touchent la route.
const BODY = [];
for (const x of [-0.95, 0.95]) for (const y of [0.55, 1.3]) for (const z of [-2.15, 2.15]) BODY.push([x, y, z]);
// Adhérence selon le revêtement (part de mu) ; le terrain hors de la route accroche moins et freine.
const SURF_MU = { ice: 0.25, drift: 0.7, slow: 0.9, water: 0.5, boost: 1, conveyor: 0.9, magnet: 1.1 };
const WHEELS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];      // (côté : −1 gauche, +1 droite ; essieu : −1 avant, +1 arrière)

// ---- Petits outils de quaternion (x, y, z, w) ----
function qrot(q, x, y, z, out) {
  const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  out.x = x + q.w * tx + (q.y * tz - q.z * ty); out.y = y + q.w * ty + (q.z * tx - q.x * tz); out.z = z + q.w * tz + (q.x * ty - q.y * tx);
  return out;
}
function qnorm(q) { const l = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w) || 1; q.x /= l; q.y /= l; q.z /= l; q.w /= l; }
// Quaternion d'une base orthonormée (droite r, haut u, arrière k = −avant).
function qFromBasis(r, u, k, q) {
  const m00 = r.x, m01 = u.x, m02 = k.x, m10 = r.y, m11 = u.y, m12 = k.y, m20 = r.z, m21 = u.z, m22 = k.z, tr = m00 + m11 + m22;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q.w = 0.25 * s; q.x = (m21 - m12) / s; q.y = (m02 - m20) / s; q.z = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q.w = (m21 - m12) / s; q.x = 0.25 * s; q.y = (m01 + m10) / s; q.z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q.w = (m02 - m20) / s; q.x = (m01 + m10) / s; q.y = 0.25 * s; q.z = (m12 + m21) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q.w = (m10 - m01) / s; q.x = (m02 + m20) / s; q.y = (m12 + m21) / s; q.z = 0.25 * s; }
  qnorm(q);
}
const V = () => ({ x: 0, y: 0, z: 0 });
const clampV = (x, a) => (x < -a ? -a : x > a ? a : x);
const AX = { r: V(), u: V(), f: V() }, CP = V(), TMP = V(), FW = V(), SW = V();

export class RealCarPhysics extends CarPhysics {
  constructor(track) {
    super(track);
    this.realistic = true;
  }

  place(x, y, z, yaw, gs = 1, vehicle = 'car') {
    super.place(x, y, z, yaw, gs, vehicle);
    this.q = this.q || { x: 0, y: 0, z: 0, w: 1 };
    this.w = this.w || V();                         // vitesse angulaire (monde, rad/s)
    this.comp = [REAL.staticComp, REAL.staticComp, REAL.staticComp, REAL.staticComp];
    this.wheelOn = [true, true, true, true];
    this.w.x = 0; this.w.y = 0; this.w.z = 0;
    this._syncFromArcade();
    this.bodyQ = this.q;
  }

  // Orientation tirée de l'état de l'ancienne physique (cap, assiette, normale du sol) : au départ, et pendant qu'elle a la main (ruban, autre véhicule).
  _syncFromArcade() {
    const up = this.grounded || this.rib ? this.n : { x: 0, y: this.gSign, z: 0 };
    const c = dcos(this.pitch || 0);
    let fx = this.rib ? this.fwd.x : -dsin(this.yaw) * c, fy = this.rib ? this.fwd.y : dsin(this.pitch || 0), fz = this.rib ? this.fwd.z : -dcos(this.yaw) * c;
    const d = fx * up.x + fy * up.y + fz * up.z;
    fx -= up.x * d; fy -= up.y * d; fz -= up.z * d;
    const l = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= l; fy /= l; fz /= l;
    const r = { x: fy * up.z - fz * up.y, y: fz * up.x - fx * up.z, z: fx * up.y - fy * up.x };
    qFromBasis(r, up, { x: -fx, y: -fy, z: -fz }, this.q);
    this.w.x = 0; this.w.y = -this.omega * (up.y >= 0 ? 1 : -1); this.w.z = 0;
  }

  _stepCore(inp) {
    // Ce que la V0 ne refait pas : ruban (loopings, murs, tubes), moto / bateau / deltaplane, gravité inversée. L'ancienne physique a la main ; l'orientation suit.
    if (this.rib || this.vehicle !== 'car' || this.gSign < 0) {
      super._stepCore(inp);
      this._syncFromArcade();
      this.bodyQ = null;
      return;
    }
    this.bodyQ = this.q;
    this._beginStep();
    inp = this._controls(inp);
    this.driftT = 0; this.driftCharge = 0;
    this._realStep(inp);
    const yaw0 = this.yaw, om0 = this.omega;
    if (this._collide()) return;                    // (déplacement, murs, obstacles, entrée d'un ruban, noyade : l'ancienne physique)
    // Choc contre un mur : la rotation qu'il donne (omega de walls.js) passe à la caisse. Plaquée nez au mur à l'arrêt, le mur la fait pivoter vers sa tangente
    // (unstick) : sans cela, gaz à fond contre une bordure, la voiture restait collée.
    if (this.omega !== om0) this.w.y -= this.omega - om0;
    if (this.unstick && this.grounded) { const want = this.unstick; if (-want * this.w.y < want * want) this.w.y = -want; }
    // Un mur a tourné la voiture (elle s'aligne sur lui) : l'orientation 3D suit, autour du haut du monde.
    const dy = this.yaw - yaw0;
    if (dy) { const h = dy / 2, s = dsin(h), c = dcos(h), q = this.q, x = q.x, y = q.y, z = q.z, w = q.w; q.x = c * x + s * z; q.y = c * y + s * w; q.z = c * z - s * x; q.w = c * w - s * y; qnorm(q); }
    this._realSurface();
  }

  _realStep(inp) {
    const dt = DT, q = this.q, p = this.pos, v = this.vel, w = this.w, R = REAL, g = this.g;
    qrot(q, 1, 0, 0, AX.r); qrot(q, 0, 1, 0, AX.u); qrot(q, 0, 0, -1, AX.f);
    const { r, u, f } = AX;
    const cx = p.x + u.x * R.hcg, cy = p.y + u.y * R.hcg, cz = p.z + u.z * R.hcg;      // centre de gravité
    const kS = (g / 4) / R.staticComp, cD = 2 * R.zeta * Math.sqrt(kS / 0.25) * 0.25, cB = cD * R.zetaBump / R.zeta;
    const hv = hypot2(v.x, v.z);
    const delta = this.steer * R.steerMax / (1 + hv / R.steerV);
    this.steerAngle = delta;
    let ax = 0, ay = -g, az = 0, tx = 0, ty = 0, tz = 0, contacts = 0, nx = 0, ny = 0, nz = 0, landV = 0, bottom = 0;
    const grip = (this.envGrip || 1) * R.mu;
    // Moteur : puissance limitée (poussée = P / v), plafonnée par la motricité ; turbo (pastilles, mini-turbo) par-dessus.
    const vf = v.x * f.x + v.y * f.y + v.z * f.z;
    let drive = 0;
    if (inp.throttle) drive = Math.min(R.traction, R.power / Math.max(4, Math.abs(vf)));
    if (this.boost > 0) drive += CAR.boostAccel * (this.boostF || 1);
    const reversing = inp.brake && !inp.throttle && vf < 0.8;
    if (reversing && vf > -R.reverseMax) drive = -R.reverse;
    let slipMax = 0, slipSigned = 0;
    // 1) Les quatre rayons : où est la route sous chaque roue, et de combien la suspension est écrasée.
    const WS = this._wsA || (this._wsA = [{}, {}, {}, {}]), HPs = this._hpA || (this._hpA = [V(), V(), V(), V()]), T = this._tA || (this._tA = [0, 0, 0, 0]), C = this._cA || (this._cA = [0, 0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const [side, axle] = WHEELS[i], hp = HPs[i];
      qrot(q, side * R.tw, R.hp, axle < 0 ? -R.a : R.b, hp); hp.x += p.x; hp.y += p.y; hp.z += p.z;
      const s = this.track.surfaceAt(hp.x, hp.y, hp.z, WS[i], 0.9, this.excl, this.time, this.hiddenDecos);
      const sn = s.nx * u.x + s.ny * u.y + s.nz * u.z;
      const dist = (hp.y - s.h) * s.ny;                              // du point d'ancrage au plan de la route, le long de sa normale
      T[i] = sn > 0.3 ? dist / sn : Infinity;                        // … le long du « bas » de la voiture
      C[i] = Math.max(0, R.rest - T[i]);
    }
    // 2) Forces de chaque roue posée.
    for (let i = 0; i < 4; i++) {
      const axle = WHEELS[i][1], comp = C[i], t = T[i], s = WS[i];
      if (!(comp > 0)) { this.wheelOn[i] = false; this.comp[i] = 0; continue; }
      const prevC = this.wheelOn[i] ? this.comp[i] : comp;
      this.comp[i] = comp; this.wheelOn[i] = true; contacts++;
      nx += s.nx; ny += s.ny; nz += s.nz;
      const hp = HPs[i];
      CP.x = hp.x - u.x * t; CP.y = hp.y - u.y * t; CP.z = hp.z - u.z * t;
      const rx = CP.x - cx, ry = CP.y - cy, rz = CP.z - cz;
      // Vitesse du point de contact : v + ω × r
      const vpx = v.x + (w.y * rz - w.z * ry), vpy = v.y + (w.z * rx - w.x * rz), vpz = v.z + (w.x * ry - w.y * rx);
      const vn = vpx * s.nx + vpy * s.ny + vpz * s.nz;
      if (prevC === comp && vn < -2) landV = Math.max(landV, -vn);    // (roue qui touche : choc de réception, pour le son)
      // Suspension : ressort + amortisseur, butée au-delà de la course.
      // Barre antiroulis : la roue plus écrasée que sa voisine du même essieu porte plus, l'autre moins.
      const other = C[i ^ 1];
      const cv = (comp - prevC) / dt;                                 // vitesse d'écrasement
      let fs = kS * comp + (cv > 1.5 ? cD * 1.5 + cB * (cv - 1.5) : cD * cv) + kS * (axle < 0 ? R.arbF : R.arbR) * (comp - other);
      if (comp > R.travel) { fs += kS * 12 * (comp - R.travel); bottom = Math.max(bottom, comp - R.travel); }
      if (fs < 0) fs = 0;
      // Pneu : direction de la roue (braquée à l'avant), dans le plan de la route.
      const sd = axle < 0 ? dsin(delta) : 0, cd = axle < 0 ? dcos(delta) : 1;
      FW.x = f.x * cd + r.x * sd; FW.y = f.y * cd + r.y * sd; FW.z = f.z * cd + r.z * sd;
      const dn = FW.x * s.nx + FW.y * s.ny + FW.z * s.nz;
      FW.x -= s.nx * dn; FW.y -= s.ny * dn; FW.z -= s.nz * dn;
      const fl = Math.sqrt(FW.x * FW.x + FW.y * FW.y + FW.z * FW.z) || 1; FW.x /= fl; FW.y /= fl; FW.z /= fl;
      SW.x = FW.y * s.nz - FW.z * s.ny; SW.y = FW.z * s.nx - FW.x * s.nz; SW.z = FW.x * s.ny - FW.y * s.nx;       // droite de la roue
      const vl = vpx * FW.x + vpy * FW.y + vpz * FW.z, vt = vpx * SW.x + vpy * SW.y + vpz * SW.z;
      const mu = grip * (s.type === 'road' ? SURF_MU[s.mod] ?? 1 : 0.65);
      const fzMax = mu * fs;
      // Latéral : courbe de type Pacejka sur l'angle de dérive ; à l'arrêt, simple frottement visqueux (pas de tremblement).
      let fy;
      if (Math.abs(vl) < 2.5 && Math.abs(vt) < 2.5) fy = -fzMax * Math.max(-1, Math.min(1, vt / 0.6));
      else { const alpha = datan2(vt, Math.max(Math.abs(vl), 3)); fy = -fzMax * dsin(R.C * datan(R.B * alpha)); }
      // Longitudinal : moteur (réparti), freins (répartis), roulement ; hors route, le terrain freine.
      // Moteur et freins plafonnés à l'adhérence qui reste une fois le virage servi (motricité et freinage dosés : ni patinage ni blocage).
      const room = R.tc * Math.sqrt(Math.max(0, fzMax * fzMax - fy * fy));
      let fx = clampV(drive * (axle < 0 ? 1 - R.rearShare : R.rearShare) / 2, room);
      if (inp.brake && !reversing) fx -= Math.sign(vl) * Math.min(room, R.brake * (axle < 0 ? R.brakeFront : 1 - R.brakeFront) / 2);
      else if (!inp.throttle && !reversing) fx -= Math.sign(vl) * Math.min(Math.abs(vl) * 2, R.engineBrake / 4);
      fx -= Math.sign(vl) * Math.min(Math.abs(vl), (R.rolling + (s.type === 'road' ? 0 : 0.05)) * fs);
      // Cercle de friction : la force totale du pneu ne dépasse pas mu × charge.
      const ft = Math.sqrt(fx * fx + fy * fy);
      if (ft > fzMax && ft > 0) { const k = fzMax / ft; fx *= k; fy *= k; }
      if (Math.abs(vt) > slipMax) { slipMax = Math.abs(vt); slipSigned = vt; }
      const Fx = s.nx * fs + FW.x * fx + SW.x * fy, Fy = s.ny * fs + FW.y * fx + SW.y * fy, Fz = s.nz * fs + FW.z * fx + SW.z * fy;
      ax += Fx; ay += Fy; az += Fz;
      tx += ry * Fz - rz * Fy; ty += rz * Fx - rx * Fz; tz += rx * Fy - ry * Fx;
    }
    // Caisse contre la route : voiture sur le toit, sur le flanc, nez planté à la réception. Ressort raide + frottement à chaque coin enfoncé.
    let body = 0;
    const BS = this._bs || (this._bs = {});
    for (const [lx, ly, lz] of BODY) {
      qrot(q, lx, ly, lz, CP); CP.x += p.x; CP.y += p.y; CP.z += p.z;
      const s = this.track.surfaceAt(CP.x, CP.y, CP.z, BS, 0.7, this.excl, this.time, this.hiddenDecos);
      const depth = (s.h - CP.y) * s.ny;
      if (!(depth > 0)) continue;
      body++;
      const rx = CP.x - cx, ry = CP.y - cy, rz = CP.z - cz;
      const vpx = v.x + (w.y * rz - w.z * ry), vpy = v.y + (w.z * rx - w.x * rz), vpz = v.z + (w.x * ry - w.y * rx);
      const vn = vpx * s.nx + vpy * s.ny + vpz * s.nz;
      const fn = Math.max(0, R.bodyK * depth - R.bodyC * vn);
      const tx0 = vpx - s.nx * vn, ty0 = vpy - s.ny * vn, tz0 = vpz - s.nz * vn, tl = Math.sqrt(tx0 * tx0 + ty0 * ty0 + tz0 * tz0);
      const ff = tl > 1e-3 ? Math.min(R.bodyMu * fn, tl / dt / 8) / tl : 0;      // (frottement borné : il arrête le glissement sans l'inverser)
      const Fx = s.nx * fn - tx0 * ff, Fy = s.ny * fn - ty0 * ff, Fz = s.nz * fn - tz0 * ff;
      ax += Fx; ay += Fy; az += Fz;
      tx += ry * Fz - rz * Fy; ty += rz * Fx - rx * Fz; tz += rx * Fy - ry * Fx;
      if (depth > 0.25) { const k = depth - 0.25; p.x += s.nx * k; p.y += s.ny * k; p.z += s.nz * k; }      // (enfoncement profond : la caisse ne traverse pas)
      if (-vn > 4 && !this.bodyOn) this.ev.land = Math.max(this.ev.land, -vn);
    }
    this.bodyOn = body > 0;
    // Aérodynamique : traînée (contre la vitesse) et appui (vers le bas de la voiture).
    const sp = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    ax -= v.x * sp * R.drag; ay -= v.y * sp * R.drag; az -= v.z * sp * R.drag;
    const df = R.downforce * vf * vf;
    ax -= u.x * df; ay -= u.y * df; az -= u.z * df;
    // En vol : l'air sur la caisse (vitesse le long de la droite et du haut de la voiture, freinée comme par une plaque).
    if (!contacts && !body) {
      const vr = v.x * r.x + v.y * r.y + v.z * r.z, vu = v.x * u.x + v.y * u.y + v.z * u.z;
      const ks = R.airSide * vr * sp, kl = R.airLift * vu * sp;
      ax -= r.x * ks + u.x * kl; ay -= r.y * ks + u.y * kl; az -= r.z * ks + u.z * kl;
    }
    v.x += ax * dt; v.y += ay * dt; v.z += az * dt;
    // Petit contrôle en l'air : volant (lacet + un peu de roulis), gaz (nez en bas), frein (nez en haut), tant que la rotation dans ce sens reste lente.
    if (!contacts && !body) {
      const st = clampV(this.steer, 1), pt = (inp.brake ? 1 : 0) - (inp.throttle ? 1 : 0);
      const wu = w.x * u.x + w.y * u.y + w.z * u.z, wr = w.x * r.x + w.y * r.y + w.z * r.z, wf = w.x * f.x + w.y * f.y + w.z * f.z;
      const ay_ = st && -st * wu < R.airYawRate * Math.abs(st) ? -st * R.airYaw * dt : 0;
      const ar_ = st && st * wf < R.airRollRate * Math.abs(st) ? st * R.airRoll * dt : 0;
      const ap_ = pt && pt * wr < R.airPitchRate ? pt * R.airPitch * dt : 0;
      w.x += u.x * ay_ + f.x * ar_ + r.x * ap_; w.y += u.y * ay_ + f.y * ar_ + r.y * ap_; w.z += u.z * ay_ + f.z * ar_ + r.z * ap_;
    }
    // Rotation : couple dans le repère de la voiture, divisé par l'inertie de chaque axe (droite = tangage, haut = lacet, avant = roulis).
    const tr = tx * r.x + ty * r.y + tz * r.z, tu = tx * u.x + ty * u.y + tz * u.z, tf = tx * f.x + ty * f.y + tz * f.z;
    const kD = contacts ? 0 : R.airDamp;
    w.x += (r.x * tr / R.Ipitch + u.x * tu / R.Iyaw + f.x * tf / R.Iroll) * dt;
    w.y += (r.y * tr / R.Ipitch + u.y * tu / R.Iyaw + f.y * tf / R.Iroll) * dt;
    w.z += (r.z * tr / R.Ipitch + u.z * tu / R.Iyaw + f.z * tf / R.Iroll) * dt;
    if (kD) { w.x *= 1 - kD * dt; w.y *= 1 - kD * dt; w.z *= 1 - kD * dt; }
    const wl = Math.sqrt(w.x * w.x + w.y * w.y + w.z * w.z);
    if (wl > 25) { w.x *= 25 / wl; w.y *= 25 / wl; w.z *= 25 / wl; }   // (garde-fou numérique)
    // Intégration de l'orientation (q += ½ ω q dt) ; le bas de la voiture suit la rotation autour du centre de gravité.
    const ux0 = u.x, uy0 = u.y, uz0 = u.z;
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w, h = 0.5 * dt;
    q.x += h * (w.x * qw + w.y * qz - w.z * qy); q.y += h * (w.y * qw + w.z * qx - w.x * qz);
    q.z += h * (w.z * qw + w.x * qy - w.y * qx); q.w += h * (-w.x * qx - w.y * qy - w.z * qz);
    qnorm(q);
    qrot(q, 0, 1, 0, TMP);
    p.x += (ux0 - TMP.x) * R.hcg; p.y += (uy0 - TMP.y) * R.hcg; p.z += (uz0 - TMP.z) * R.hcg;
    // Butée dépassée (réception très dure) : la caisse ne traverse pas la route.
    if (bottom > 0 && contacts) { const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; p.x += nx / l * bottom; p.y += ny / l * bottom; p.z += nz / l * bottom; const vn = (v.x * nx + v.y * ny + v.z * nz) / l; if (vn < 0) { v.x -= nx / l * vn; v.y -= ny / l * vn; v.z -= nz / l * vn; } }
    // Ce que lisent le rendu, le son, la caméra, les murs et la course (mêmes noms que l'ancienne physique).
    const wasGrounded = this.grounded;
    this.grounded = contacts > 0;
    if (contacts) { const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; this.n.x = nx / l; this.n.y = ny / l; this.n.z = nz / l; this.airTime = 0; }
    else this.airTime += dt;
    // Réception sur les roues : les suspensions l'absorbent, pas de choc (ni secousse, ni tassement de caméra, ni poussière). Seule la caisse qui touche en fait un.
    void wasGrounded; void landV;
    this.wheelsOn = contacts;
    // Sur le toit ou le flanc, presque à l'arrêt : retour automatique au checkpoint (même chemin que la voiture perdue).
    const upY = u.y;
    if (body && upY < 0.5 && this.speed < 4) { this.roofT = (this.roofT || 0) + dt; if (this.roofT > R.roofReset) { this.roofT = 0; this.lost = true; } }
    else this.roofT = 0;
    qrot(q, 0, 0, -1, f); qrot(q, 1, 0, 0, r);
    this.fwd.x = f.x; this.fwd.y = f.y; this.fwd.z = f.z;
    this.yaw = datan2(-f.x, -f.z);
    this.pitch = dasin(Math.max(-1, Math.min(1, f.y)));
    this.omega = -w.y; this.yawRate = w.y; this.pitchRate = w.x * r.x + w.y * r.y + w.z * r.z;
    this.fwdSpeed = v.x * f.x + v.y * f.y + v.z * f.z;
    this.slip = Math.abs(slipSigned) > 1.5 ? Math.abs(slipSigned) : 0; this.slipV = slipSigned;
  }

  // Revêtement sous la voiture (pastilles, plaques, déclencheurs) : celui sous son centre, s'il y a une route tout près.
  _realSurface() {
    if (!this.grounded) return;
    const p = this.pos, s = this.track.surfaceAt(p.x, p.y + 0.8, p.z, this.surf, 1.2, this.excl, this.time, this.hiddenDecos);
    if (p.y - s.h > 1.6) return;
    const nx = this.n.x, ny = this.n.y, nz = this.n.z;
    this._setGround(s);
    this.n.x = nx; this.n.y = ny; this.n.z = nz;            // (la normale reste celle des roues)
  }
}
