// Trackigami : fonction serveur « submit-score » (Supabase Edge Function).
// FICHIER GÉNÉRÉ par tools/build-function.mjs à partir de server.ts et du code du jeu :
// ne pas modifier à la main. À coller tel quel dans Supabase (Edge Functions).
// deno-lint-ignore-file
// @ts-nocheck
// js/constants.js
var CELL = 32;
var HALF = CELL / 2;
var LEVEL_H = 6.4;
var ROAD_W = 24;
var ROAD_HALF = ROAD_W / 2;
var RAIL_W = 0.6;
var RAIL_H = 1.1;
var SLAB_T = 0.9;
var ROAD_TOP = 0.4;
var MAX_LEVEL = 60;
var SURF_PHYS = {
  wind: 54,
  belt: 200 / 3.6,
  spring: 56,
  bounce: 14,
  // PHYS_VER 36 (lois de conduite, docs/LOIS-PHYSIQUE.md) : poussée CONSTANTE et traînée LINÉAIRE. Sous les gaz : a = engineAccel − (engineAccel / maxSpeed)·v, donc v(t) = maxSpeed·(1 − e^(−t/τ)), τ = maxSpeed / engineAccel
  // (≈ 5 s) ; gaz levés, la traînée seule ralentit la voiture (au plafond : autant que la poussée). Les VITESSES restent celles de Trackigami
  // (plafond 290 km/h) : les circuits sont dessinés pour elles.
  gravity: 19,
  engineAccel: 16,
  boostAccel: 10,
  boostTime: 1.2,
  maxSpeed: 290 / 3.6,
  boostSpeed: 340 / 3.6
};
var MAX_DECOS = 500;
var WORLD_SCALE = CELL / 24;
var LOOP_R = 12 * WORLD_SCALE;
var LOOP_LANE = HALF;
var DT = 1 / 120;
var MAX_RUN_SECONDS = 600;
var MAX_RUN_STEPS = Math.round(MAX_RUN_SECONDS / DT);
var MAX_CHAIN_SECONDS = 1200;
var MAX_TRACK_CODE_CHARS = 4e5;
var MAX_PUBLISH_CHARS = 1e5;
var MAX_PUBLISH_PIECES = 5e3;
var MAX_INPUTS_CHARS = 4e5;
var OFF_TRACK_RESPAWN_S = 0.5;
var VEHICLES = [
  "car",
  "moto",
  "boat",
  "glider"
];
var DIRS = [
  [
    0,
    -1
  ],
  [
    1,
    0
  ],
  [
    0,
    1
  ],
  [
    -1,
    0
  ]
];

// js/dmath.js
var sqrt = Math.sqrt;
var floor = Math.floor;
var isNaN_ = Number.isNaN;
var PI = 3.141592653589793;
var HALF_PI = 1.5707963267948966;
var TWO_OVER_PI = 0.6366197723675814;
var PIO2_1 = 1.5707963267341256;
var PIO2_2 = 6077100506303966e-26;
var PIO2_3 = 20222662487111665e-37;
function ksin(r) {
  const z = r * r;
  return r * (1 + z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 + z * (-1 / 39916800 + z * (1 / 6227020800 + z * (-1 / 1307674368e3 + z * (1 / 355687428096e3)))))))));
}
function kcos(r) {
  const z = r * r;
  return 1 + z * (-1 / 2 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z * (1 / 479001600 + z * (-1 / 87178291200 + z * (1 / 20922789888e3 + z * (-1 / 6402373705728e3)))))))));
}
var reducedR = 0;
function reduce(x) {
  if (!(x > -1e6 && x < 1e6)) {
    reducedR = NaN;
    return 0;
  }
  const n = Math.round(x * TWO_OVER_PI);
  reducedR = x - n * PIO2_1 - n * PIO2_2 - n * PIO2_3;
  return n & 3;
}
function dsin(x) {
  const q = reduce(x), r = reducedR;
  return q === 0 ? ksin(r) : q === 1 ? kcos(r) : q === 2 ? -ksin(r) : -kcos(r);
}
function dcos(x) {
  const q = reduce(x), r = reducedR;
  return q === 0 ? kcos(r) : q === 1 ? -ksin(r) : q === 2 ? -kcos(r) : ksin(r);
}
function dtan(x) {
  const q = reduce(x), r = reducedR;
  return (q & 1) === 0 ? ksin(r) / kcos(r) : -kcos(r) / ksin(r);
}
function datan(x) {
  if (isNaN_(x)) return NaN;
  const neg = x < 0;
  let t = neg ? -x : x;
  const inv = t > 1;
  if (inv) t = 1 / t;
  t = t / (1 + sqrt(1 + t * t));
  t = t / (1 + sqrt(1 + t * t));
  t = t / (1 + sqrt(1 + t * t));
  const z = t * t;
  let s = t * (1 + z * (-1 / 3 + z * (1 / 5 + z * (-1 / 7 + z * (1 / 9 + z * (-1 / 11 + z * (1 / 13 + z * (-1 / 15 + z * (1 / 17)))))))));
  s *= 8;
  if (inv) s = HALF_PI - s;
  return neg ? -s : s;
}
function datan2(y, x) {
  if (isNaN_(x) || isNaN_(y)) return NaN;
  if (x > 0) return datan(y / x);
  if (x < 0) {
    const a = datan(y / x);
    return y >= 0 ? a + PI : a - PI;
  }
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}
function dasin(x) {
  if (!(x >= -1 && x <= 1)) return NaN;
  return datan2(x, sqrt((1 - x) * (1 + x)));
}
function dacos(x) {
  if (!(x >= -1 && x <= 1)) return NaN;
  return datan2(sqrt((1 - x) * (1 + x)), x);
}
var POW2 = new Float64Array(2100);
{
  let p = 1;
  for (let k = 0; k <= 1023; k++) {
    POW2[k + 1074] = p;
    p *= 2;
  }
  p = 1;
  for (let k = 0; k >= -1074; k--) {
    POW2[k + 1074] = p;
    p *= 0.5;
  }
}
var LN2_HI = 0.6931471803691238;
var LN2_LO = 19082149292705877e-26;
var INV_LN2 = 1.4426950408889634;
function dexp(x) {
  if (isNaN_(x)) return NaN;
  if (x > 709.7) return Infinity;
  if (x < -745) return 0;
  const k = Math.round(x * INV_LN2);
  const r = x - k * LN2_HI - k * LN2_LO;
  const s = 1 + r * (1 + r * (1 / 2 + r * (1 / 6 + r * (1 / 24 + r * (1 / 120 + r * (1 / 720 + r * (1 / 5040 + r * (1 / 40320 + r * (1 / 362880 + r * (1 / 3628800 + r * (1 / 39916800 + r * (1 / 479001600 + r * (1 / 6227020800)))))))))))));
  const k1 = k < -1e3 ? k + 100 : k;
  return k1 === k ? s * POW2[k + 1074] : s * POW2[k1 + 1074] * POW2[-100 + 1074];
}
var view = new DataView(new ArrayBuffer(8));
function dlog(x) {
  if (isNaN_(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let e = 0;
  if (x < 22250738585072014e-324) {
    x *= POW2[54 + 1074];
    e = -54;
  }
  view.setFloat64(0, x);
  const hi = view.getUint32(0);
  e += (hi >>> 20 & 2047) - 1023;
  view.setUint32(0, hi & 1048575 | 1072693248);
  let m = view.getFloat64(0);
  if (m > 1.4142135623730951) {
    m *= 0.5;
    e += 1;
  }
  const s = (m - 1) / (m + 1), z = s * s;
  const p = s * (2 + z * (2 / 3 + z * (2 / 5 + z * (2 / 7 + z * (2 / 9 + z * (2 / 11 + z * (2 / 13 + z * (2 / 15 + z * (2 / 17 + z * (2 / 19 + z * (2 / 21)))))))))));
  return e * LN2_HI + (p + e * LN2_LO);
}
function dpow(x, y) {
  if (y === 0) return 1;
  if (isNaN_(x) || isNaN_(y)) return NaN;
  if (y === 1) return x;
  if (y === 2) return x * x;
  if (y === 0.5) return sqrt(x);
  if (x === 1) return 1;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (y === floor(y) && y >= -64 && y <= 64) {
    let r = 1, b = x, n = y < 0 ? -y : y;
    while (n > 0) {
      if (n & 1) r *= b;
      b *= b;
      n >>= 1;
    }
    return y < 0 ? 1 / r : r;
  }
  if (x < 0) {
    if (floor(y) !== y) return NaN;
    const r = dexp(y * dlog(-x));
    return y % 2 !== 0 ? -r : r;
  }
  return dexp(y * dlog(x));
}
var hypot2 = (a, b) => sqrt(a * a + b * b);
var hypot3 = (a, b, c) => sqrt(a * a + b * b + c * c);

// js/pieces.js
var K = WORLD_SCALE;
var PIECES = {
  straight: {
    label: "Ligne droite",
    kind: "line",
    size: 1,
    rise: 0
  },
  curve: {
    label: "Virage serr\xE9",
    kind: "arc",
    size: 1,
    rise: 0
  },
  bigcurve: {
    label: "Grand virage",
    kind: "arc",
    size: 2,
    rise: 0
  },
  slope: {
    label: "Pente",
    kind: "line",
    size: 1,
    rise: 1
  },
  steep: {
    label: "Tremplin",
    kind: "line",
    size: 1,
    rise: 2
  },
  checkpoint: {
    label: "Checkpoint",
    kind: "line",
    size: 1,
    rise: 0,
    special: "checkpoint",
    clearance: 1
  },
  start: {
    label: "D\xE9part",
    kind: "line",
    size: 1,
    rise: 0,
    special: "start",
    clearance: 1
  },
  finish: {
    label: "Arriv\xE9e",
    kind: "line",
    size: 1,
    rise: 0,
    special: "finish",
    clearance: 1
  },
  platform: {
    label: "Plateforme",
    kind: "area",
    size: 1,
    rise: 0
  },
  loop: {
    label: "Looping \u21B1",
    kind: "loop",
    size: 2,
    rise: 0,
    clearance: 5,
    mirror: 1,
    R: LOOP_R,
    lane: LOOP_LANE,
    turns: 1
  },
  loopL: {
    label: "Looping \u21B0",
    kind: "loop",
    size: 2,
    rise: 0,
    clearance: 5,
    mirror: -1,
    R: LOOP_R,
    lane: LOOP_LANE,
    turns: 1
  },
  loopBig: {
    label: "Grand looping \u21B1",
    kind: "loop",
    size: 3,
    rise: 0,
    clearance: 7,
    mirror: 1,
    R: 18 * K,
    lane: CELL,
    turns: 1
  },
  loopBigL: {
    label: "Grand looping \u21B0",
    kind: "loop",
    size: 3,
    rise: 0,
    clearance: 7,
    mirror: -1,
    R: 18 * K,
    lane: CELL,
    turns: 1
  },
  loopDouble: {
    label: "Double looping \u21B1",
    kind: "loop",
    size: 3,
    rise: 0,
    clearance: 5,
    mirror: 1,
    R: 12 * K,
    lane: CELL,
    turns: 2
  },
  loopDoubleL: {
    label: "Double looping \u21B0",
    kind: "loop",
    size: 3,
    rise: 0,
    clearance: 5,
    mirror: -1,
    R: 12 * K,
    lane: CELL,
    turns: 2
  },
  // Vrille : demi-tour de roulis sur 2 cases (comme le tire-bouchon : la route est dans la colonne de gauche de l'empreinte 2×2).
  // La route balance jusqu'à ±9 m autour de son axe : elle réserve 2 niveaux au-dessus d'elle.
  twist: {
    label: "Vrille",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 2
  },
  ramp90: {
    label: "Mont\xE9e en L",
    kind: "ribbon",
    size: 1,
    rise: 1
  },
  wall: {
    label: "Mur vertical",
    kind: "ribbon",
    size: 1,
    rise: 0
  },
  crest90: {
    label: "Sommet du L",
    kind: "ribbon",
    size: 1,
    rise: 1
  },
  // v1.5
  bank: {
    label: "Virage relev\xE9",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 2,
    arc: true,
    bank: 0.42
  },
  bankBig: {
    label: "Tr\xE8s grand virage relev\xE9",
    kind: "ribbon",
    size: 3,
    rise: 0,
    clearance: 2,
    arc: true,
    bank: 0.5
  },
  tube: {
    label: "Tube",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 4
  },
  // 0.7 : tube modulaire (entrée, sections à enchaîner, sortie = entrée retournée).
  tubeIn: {
    label: "Entr\xE9e de tube",
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 4
  },
  tubeMid: {
    label: "Section de tube",
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 4,
    tubeSurf: true
  },
  cork: {
    label: "Tire-bouchon \u21BB",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 4,
    mirror: 1
  },
  corkL: {
    label: "Tire-bouchon \u21BA",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 4,
    mirror: -1
  },
  fork: {
    label: "Bifurcation \u2442\u2192",
    kind: "fork",
    size: 2,
    rise: 0,
    mirror: 1
  },
  forkL: {
    label: "Bifurcation \u2190\u2442",
    kind: "fork",
    size: 2,
    rise: 0,
    mirror: -1
  },
  ring: {
    label: "Anneau turbo",
    kind: "ring",
    size: 1,
    rise: 0,
    clearance: 2
  },
  cpRing: {
    label: "Checkpoint a\xE9rien",
    kind: "ring",
    size: 1,
    rise: 0,
    clearance: 2,
    special: "checkpoint"
  },
  cpCurve: {
    label: "Checkpoint en virage",
    kind: "arc",
    size: 1,
    rise: 0,
    clearance: 1,
    special: "checkpoint"
  },
  gentle: {
    label: "Pente douce (\xBD niveau)",
    kind: "line",
    size: 1,
    rise: 0.5
  },
  // Phase 2 : nouvelles pièces (ajoutées en fin de PIECE_ORDER, les anciens codes restent lisibles).
  steep4: {
    label: "Ligne droite \xB7 inclinaison 4",
    kind: "line",
    size: 1,
    rise: 4
  },
  hugecurve: {
    label: "Tr\xE8s grand virage plat",
    kind: "arc",
    size: 3,
    rise: 0
  },
  // 0.9.67 : virage géant 5×5 (rayon 144 m) : avec le braquage borné selon la vitesse (loi mesurée), le seul virage qui se prenne vers 280 km/h.
  giantcurve: {
    label: "Virage g\xE9ant",
    kind: "arc",
    size: 5,
    rise: 0
  },
  // 0.9.68 : chicanes (courbes en S latérales, voir sbendParams) : la route entre au sud de la première colonne et ressort au nord, décalée de
  // `shift` cases vers la droite (→, mirror 1) ou la gauche (←, mirror −1). Deux arcs de même rayon, opposés et tangents au milieu ; plates.
  sbend: {
    label: "Chicane \u2192",
    kind: "sbend",
    size: 2,
    rise: 0,
    mirror: 1,
    shift: 1
  },
  sbendL: {
    label: "Chicane \u2190",
    kind: "sbend",
    size: 2,
    rise: 0,
    mirror: -1,
    shift: 1
  },
  sbendLong: {
    label: "Chicane longue \u2192",
    kind: "sbend",
    size: 3,
    rise: 0,
    mirror: 1,
    shift: 1
  },
  sbendLongL: {
    label: "Chicane longue \u2190",
    kind: "sbend",
    size: 3,
    rise: 0,
    mirror: -1,
    shift: 1
  },
  sbendFast: {
    label: "Chicane rapide \u2192",
    kind: "sbend",
    size: 4,
    rise: 0,
    mirror: 1,
    shift: 1
  },
  sbendFastL: {
    label: "Chicane rapide \u2190",
    kind: "sbend",
    size: 4,
    rise: 0,
    mirror: -1,
    shift: 1
  },
  sbendWide: {
    label: "Grand S \u2192",
    kind: "sbend",
    size: 3,
    rise: 0,
    mirror: 1,
    shift: 2
  },
  sbendWideL: {
    label: "Grand S \u2190",
    kind: "sbend",
    size: 3,
    rise: 0,
    mirror: -1,
    shift: 2
  },
  // 0.9.69 : plaques (surfaces libres, comme la plateforme) : carrées 2×2 et 3×3, triangles et quarts de disque de 1 à 3 cases (voir plateShape).
  // Toute la plaque se roule ; des bordures se posent au choix sur chacun de ses bords (option eb).
  plate2: {
    label: "Plaque 2\xD72",
    kind: "area",
    size: 2,
    rise: 0
  },
  plate3: {
    label: "Plaque 3\xD73",
    kind: "area",
    size: 3,
    rise: 0
  },
  tri1: {
    label: "Plaque triangle",
    kind: "area",
    size: 1,
    rise: 0,
    shape: "tri"
  },
  tri2: {
    label: "Plaque triangle 2\xD72",
    kind: "area",
    size: 2,
    rise: 0,
    shape: "tri"
  },
  tri3: {
    label: "Plaque triangle 3\xD73",
    kind: "area",
    size: 3,
    rise: 0,
    shape: "tri"
  },
  sec1: {
    label: "Plaque quart de disque",
    kind: "area",
    size: 1,
    rise: 0,
    shape: "sec"
  },
  sec2: {
    label: "Plaque quart de disque 2\xD72",
    kind: "area",
    size: 2,
    rise: 0,
    shape: "sec"
  },
  sec3: {
    label: "Plaque quart de disque 3\xD73",
    kind: "area",
    size: 3,
    rise: 0,
    shape: "sec"
  },
  // 0.9.70 : largeur de route variable (hw : demi-largeur de la chaussée à l'entrée et à la sortie, 12 m d'ordinaire ; voir roadHalf). Lignes droites plates.
  // Rétrécissement et élargissement se posent dans les deux sens (à l'envers : la route s'élargit ou se resserre).
  narrow: {
    label: "Route \xE9troite",
    kind: "line",
    size: 1,
    rise: 0,
    hw: [
      6,
      6
    ]
  },
  narrowIn: {
    label: "R\xE9tr\xE9cissement",
    kind: "line",
    size: 1,
    rise: 0,
    hw: [
      12,
      6
    ]
  },
  wideIn: {
    label: "\xC9largissement",
    kind: "line",
    size: 3,
    rise: 0,
    hw: [
      12,
      28
    ]
  },
  wide: {
    label: "Route large",
    kind: "line",
    size: 3,
    rise: 0,
    hw: [
      28,
      28
    ]
  },
  // 0.9.71 : carrefours au même niveau (arms : bras de route présents, repère local : N = avant (−z), S = arrière (+z, l'entrée), E = droite, W = gauche).
  // La chaussée est l'union du carré central et des bras (voir junctionSample) ; les bordures suivent tout son contour.
  cross: {
    label: "Croisement",
    kind: "junction",
    size: 1,
    rise: 0,
    arms: "NSEW"
  },
  tee: {
    label: "Carrefour en T",
    kind: "junction",
    size: 1,
    rise: 0,
    arms: "NSE"
  },
  // 0.9.72 : looping modulaire : la Montée en L (ramp90) mène à des murs verticaux, autant qu'on veut, puis ce SOMMET (demi-cercle de 16 m de rayon qui
  // passe par-dessus et redescend une colonne à côté, à droite ↱ ou à gauche ↰), puis d'autres murs et une Montée en L parcourue à l'envers. Empreinte 2×2 :
  // il commence au milieu de l'empreinte (bord avant de la Montée en L), dans la colonne de gauche (↱) ou de droite (↰), et redescend au bord arrière.
  loopTop: {
    label: "Sommet de looping \u21B1",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 3,
    mirror: 1,
    loopTop: true
  },
  loopTopL: {
    label: "Sommet de looping \u21B0",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 3,
    mirror: -1,
    loopTop: true
  },
  // 0.9.72 : tube en virage (2×2, rayon 48 m, tube de 8 m de rayon, comme la section de tube) : s'enchaîne aux sections de tube.
  tubeTurn: {
    label: "Tube en virage \u21B1",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 4,
    mirror: 1,
    tubeArc: true
  },
  tubeTurnL: {
    label: "Tube en virage \u21B0",
    kind: "ribbon",
    size: 2,
    rise: 0,
    clearance: 4,
    mirror: -1,
    tubeArc: true
  },
  // « Courbe » : un tremplin courbé (virage montant). Serré = 1 case, grand = 2×2.
  cv05: {
    label: "Courbe serr\xE9e \xB7 inclinaison \xBD",
    kind: "arc",
    size: 1,
    rise: 0.5
  },
  cv1: {
    label: "Courbe serr\xE9e \xB7 inclinaison 1",
    kind: "arc",
    size: 1,
    rise: 1
  },
  cv2: {
    label: "Courbe serr\xE9e \xB7 inclinaison 2",
    kind: "arc",
    size: 1,
    rise: 2
  },
  cv4: {
    label: "Courbe serr\xE9e \xB7 inclinaison 4",
    kind: "arc",
    size: 1,
    rise: 4
  },
  cvBig05: {
    label: "Grande courbe \xB7 inclinaison \xBD",
    kind: "arc",
    size: 2,
    rise: 0.5
  },
  cvBig1: {
    label: "Grande courbe \xB7 inclinaison 1",
    kind: "arc",
    size: 2,
    rise: 1
  },
  cvBig2: {
    label: "Grande courbe \xB7 inclinaison 2",
    kind: "arc",
    size: 2,
    rise: 2
  },
  cvBig4: {
    label: "Grande courbe \xB7 inclinaison 4",
    kind: "arc",
    size: 2,
    rise: 4
  },
  // Versions gauche : une rampe courbe n'est pas symétrique (parcourue à l'envers elle descend), il faut donc un miroir.
  cvL05: {
    label: "Courbe serr\xE9e \u21B0 \xB7 inclinaison \xBD",
    kind: "arc",
    size: 1,
    rise: 0.5,
    mirror: -1
  },
  cvL1: {
    label: "Courbe serr\xE9e \u21B0 \xB7 inclinaison 1",
    kind: "arc",
    size: 1,
    rise: 1,
    mirror: -1
  },
  cvL2: {
    label: "Courbe serr\xE9e \u21B0 \xB7 inclinaison 2",
    kind: "arc",
    size: 1,
    rise: 2,
    mirror: -1
  },
  cvL4: {
    label: "Courbe serr\xE9e \u21B0 \xB7 inclinaison 4",
    kind: "arc",
    size: 1,
    rise: 4,
    mirror: -1
  },
  cvBigL05: {
    label: "Grande courbe \u21B0 \xB7 inclinaison \xBD",
    kind: "arc",
    size: 2,
    rise: 0.5,
    mirror: -1
  },
  cvBigL1: {
    label: "Grande courbe \u21B0 \xB7 inclinaison 1",
    kind: "arc",
    size: 2,
    rise: 1,
    mirror: -1
  },
  cvBigL2: {
    label: "Grande courbe \u21B0 \xB7 inclinaison 2",
    kind: "arc",
    size: 2,
    rise: 2,
    mirror: -1
  },
  cvBigL4: {
    label: "Grande courbe \u21B0 \xB7 inclinaison 4",
    kind: "arc",
    size: 2,
    rise: 4,
    mirror: -1
  },
  // Loopings à 2 et 3 boucles : le décalage latéral total (lane) est choisi pour garder ≥ 24 m entre deux tours.
  loopBigDouble: {
    label: "Grand looping \xD72 \u21B1",
    kind: "loop",
    size: 3,
    rise: 0,
    clearance: 7,
    mirror: 1,
    R: 18 * K,
    lane: CELL,
    turns: 2
  },
  loopBigDoubleL: {
    label: "Grand looping \xD72 \u21B0",
    kind: "loop",
    size: 3,
    rise: 0,
    clearance: 7,
    mirror: -1,
    R: 18 * K,
    lane: CELL,
    turns: 2
  },
  loopTriple: {
    label: "Triple looping \u21B1",
    kind: "loop",
    size: 4,
    rise: 0,
    clearance: 5,
    mirror: 1,
    R: 12 * K,
    lane: 1.5 * CELL,
    turns: 3
  },
  loopTripleL: {
    label: "Triple looping \u21B0",
    kind: "loop",
    size: 4,
    rise: 0,
    clearance: 5,
    mirror: -1,
    R: 12 * K,
    lane: 1.5 * CELL,
    turns: 3
  },
  loopBigTriple: {
    label: "Grand looping \xD73 \u21B1",
    kind: "loop",
    size: 4,
    rise: 0,
    clearance: 7,
    mirror: 1,
    R: 18 * K,
    lane: 1.5 * CELL,
    turns: 3
  },
  loopBigTripleL: {
    label: "Grand looping \xD73 \u21B0",
    kind: "loop",
    size: 4,
    rise: 0,
    clearance: 7,
    mirror: -1,
    R: 18 * K,
    lane: 1.5 * CELL,
    turns: 3
  },
  // « Courbe » (0.9.2) : une rampe dont le profil se courbe PROGRESSIVEMENT vers le haut. Plate à l'entrée (elle se raccorde à une route
  // plate sans cassure), de plus en plus raide ensuite : h(t) = rise · t² (Bézier quadratique, point de contrôle au ras du sol à l'entrée).
  // Pente en sortie = 2·rise / longueur ; parcourue à l'envers, elle descend et s'aplatit à l'arrivée (atterrissage en douceur).
  crv05: {
    label: "Courbe \xB7 inclinaison \xBD",
    kind: "line",
    size: 1,
    rise: 0.5,
    curv: 1
  },
  crv1: {
    label: "Courbe \xB7 inclinaison 1",
    kind: "line",
    size: 1,
    rise: 1,
    curv: 1
  },
  crv2: {
    label: "Courbe \xB7 inclinaison 2",
    kind: "line",
    size: 1,
    rise: 2,
    curv: 1
  },
  crv4: {
    label: "Courbe \xB7 inclinaison 4",
    kind: "line",
    size: 1,
    rise: 4,
    curv: 1
  },
  // Anciennes pièces à 90° (0.9.2) : elles ne sont plus posées (Track.normalize les convertit en pièce + orientation, voir LEGACY_TILE) ; leurs
  // définitions ne servent qu'à garder leur numéro dans PIECE_ORDER. `below` : niveaux réservés SOUS la pièce (la moitié basse du plan descend de 9 m).
  rollL: {
    label: "Transition c\xF4t\xE9 \u21B0",
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 2,
    below: 2,
    noRails: true
  },
  rollR: {
    label: "Transition c\xF4t\xE9 \u21B1",
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 2,
    below: 2,
    noRails: true
  },
  sideL: {
    label: "Ligne droite c\xF4t\xE9 \u21B0",
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 2,
    below: 2,
    noRails: true
  },
  sideR: {
    label: "Ligne droite c\xF4t\xE9 \u21B1",
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 2,
    below: 2,
    noRails: true
  }
};
var V_PROFILES = {
  l: {
    H: (t) => t,
    D: () => 1
  },
  i: {
    H: (t) => t * t,
    D: (t) => 2 * t
  },
  o: {
    H: (t) => 2 * t - t * t,
    D: (t) => 2 - 2 * t
  },
  s: {
    H: (t) => t * t * (3 - 2 * t),
    D: (t) => 6 * t * (1 - t)
  }
};
var profOf = (p) => p.prof || (p.curv ? "i" : "l");
var profH = (p, t) => V_PROFILES[profOf(p)].H(t);
var profD = (p, t) => V_PROFILES[profOf(p)].D(t);
var RISES = [
  0.5,
  1,
  2,
  4
];
var rtag = (r) => r === 0.5 ? "05" : String(r);
var rtxt = (r) => r === 0.5 ? "\xBD" : String(r);
var GEN_IDS = [];
var gen = (id, def) => {
  PIECES[id] = def;
  GEN_IDS.push(id);
};
for (const r of RISES) gen("dn" + rtag(r), {
  label: `Pente descendante ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: -r
});
for (const r of RISES) gen("cro" + rtag(r), {
  label: `Courbe \xB7 fin de mont\xE9e ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: r,
  prof: "o"
});
for (const r of RISES) gen("cdi" + rtag(r), {
  label: `Courbe \xB7 d\xE9but de descente ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: -r,
  prof: "i"
});
for (const r of RISES) gen("cdo" + rtag(r), {
  label: `Courbe \xB7 fin de descente ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: -r,
  prof: "o"
});
for (const r of [
  0.5,
  1
]) gen("crs" + rtag(r), {
  label: `Courbe en S \xB7 mont\xE9e ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: r,
  prof: "s"
});
for (const r of [
  0.5,
  1
]) gen("cds" + rtag(r), {
  label: `Courbe en S \xB7 descente ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: -r,
  prof: "s"
});
for (const [pre, size, mir, lab] of [
  [
    "cvd",
    1,
    1,
    "serr\xE9"
  ],
  [
    "cvdBig",
    2,
    1,
    "grand"
  ],
  [
    "cvdL",
    1,
    -1,
    "serr\xE9 \u21B0"
  ],
  [
    "cvdBigL",
    2,
    -1,
    "grand \u21B0"
  ]
]) {
  for (const r of RISES) gen(pre + rtag(r), {
    label: `Virage descendant ${lab} \xB7 ${rtxt(r)}`,
    kind: "arc",
    size,
    rise: -r,
    ...mir < 0 ? {
      mirror: -1
    } : {}
  });
}
var GIANT_IDS = [
  "bankGiant"
];
PIECES.bankGiant = {
  label: "Virage g\xE9ant relev\xE9",
  kind: "ribbon",
  size: 5,
  rise: 0,
  clearance: 2,
  arc: true,
  bank: 0.5
};
for (const [pre, mir, dn, lab] of [
  [
    "cvGiant",
    1,
    1,
    "montant"
  ],
  [
    "cvGiantL",
    -1,
    1,
    "montant \u21B0"
  ],
  [
    "cvdGiant",
    1,
    -1,
    "descendant"
  ],
  [
    "cvdGiantL",
    -1,
    -1,
    "descendant \u21B0"
  ]
]) {
  for (const r of RISES) {
    const id = pre + rtag(r);
    PIECES[id] = {
      label: `Virage g\xE9ant ${lab} \xB7 ${rtxt(r)}`,
      kind: "arc",
      size: 5,
      rise: dn * r,
      ...mir < 0 ? {
        mirror: -1
      } : {}
    };
    GIANT_IDS.push(id);
  }
}
for (const id of Object.keys(PIECES)) {
  const P = PIECES[id];
  if (P.kind === "loop" || id === "twist" || id === "cork" || id === "corkL") P.rollable = true;
  if (P.kind === "sbend") P.rollable = true;
}
var D45 = Math.PI / 4;
var ORI_ANGLE = [
  0,
  2 * D45,
  -2 * D45,
  4 * D45,
  D45,
  -D45,
  3 * D45,
  -3 * D45
];
var O_TO_ORI = [
  0,
  1,
  2,
  4,
  5,
  6,
  7
];
var MAX_O = 6;
var oriAngle = (code, other = 0) => code === 3 ? other === 2 || other === 5 || other === 7 ? -Math.PI : Math.PI : ORI_ANGLE[code] || 0;
var rollOfO = (o) => ORI_ANGLE[O_TO_ORI[o | 0]] || 0;
var ROLL_PASSAGES = [
  "01",
  "10",
  "02",
  "20",
  "13",
  "31",
  "23",
  "32"
];
var ROLL_PASSAGES45 = [
  "04",
  "40",
  "41",
  "14",
  "16",
  "61",
  "63",
  "36",
  "37",
  "73",
  "72",
  "27",
  "25",
  "52",
  "50",
  "05"
];
var ORI_NAME = [
  "sol",
  "mur gauche",
  "mur droit",
  "plafond",
  "inclin\xE9 gauche",
  "inclin\xE9 droit",
  "surplomb gauche",
  "surplomb droit"
];
for (const long of [
  false,
  true
]) {
  for (const pas of ROLL_PASSAGES) {
    const a = +pas[0], b = +pas[1];
    gen(`tr${pas}${long ? "l" : "s"}`, {
      label: `Transition ${ORI_NAME[a]} \u2192 ${ORI_NAME[b]}${long ? " (douce 2\xD72)" : ""}`,
      kind: "ribbon",
      size: long ? 2 : 1,
      rise: 0,
      clearance: 2,
      below: 2,
      roll: [
        a,
        b
      ],
      rollLong: long,
      noRails: true,
      // Entre un mur et le plafond, la gravité suit la route (comme un revêtement « Inversion de gravité ») : sans cela la voiture
      // tomberait du plafond, ou resterait en gravité inversée en revenant sur le mur.
      ...a === 3 || b === 3 ? {
        autoFlip: true
      } : {}
    });
  }
}
var GEN45_IDS = [];
var gen45 = (id, def) => {
  PIECES[id] = def;
  GEN45_IDS.push(id);
};
for (const pas of ROLL_PASSAGES45) {
  const a = +pas[0], b = +pas[1];
  gen45(`tr${pas}s`, {
    label: `Transition ${ORI_NAME[a]} \u2192 ${ORI_NAME[b]} (45\xB0)`,
    kind: "ribbon",
    size: 1,
    rise: 0,
    clearance: 2,
    below: 2,
    roll: [
      a,
      b
    ],
    rollLong: false,
    noRails: true
  });
}
var FAMILY12_IDS = [];
var gen12 = (id, def) => {
  PIECES[id] = def;
  FAMILY12_IDS.push(id);
};
var W_HW = {
  n: [
    6,
    6
  ],
  w: [
    28,
    28
  ]
};
var W_TXT = {
  n: "\xE9troite",
  w: "large"
};
for (const r of [
  2,
  4
]) gen12("crs" + rtag(r), {
  label: `Courbe en S \xB7 mont\xE9e ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: r,
  prof: "s"
});
for (const r of [
  2,
  4
]) gen12("cds" + rtag(r), {
  label: `Courbe en S \xB7 descente ${rtxt(r)}`,
  kind: "line",
  size: 1,
  rise: -r,
  prof: "s"
});
for (const w of [
  "n",
  "w"
]) {
  const size = w === "w" ? 3 : 1, k = size, wl = W_TXT[w];
  for (const r of RISES) gen12(`${w}slU${rtag(r)}`, {
    label: `Route ${wl} \xB7 mont\xE9e ${rtxt(r)}`,
    kind: "line",
    size,
    rise: r * k,
    hw: W_HW[w],
    noV: true
  });
  for (const r of RISES) gen12(`${w}slD${rtag(r)}`, {
    label: `Route ${wl} \xB7 descente ${rtxt(r)}`,
    kind: "line",
    size,
    rise: -r * k,
    hw: W_HW[w],
    noV: true
  });
  for (const [pre, sg, prof, lab] of [
    [
      "crv",
      1,
      "i",
      "d\xE9but de mont\xE9e"
    ],
    [
      "cro",
      1,
      "o",
      "fin de mont\xE9e"
    ],
    [
      "crs",
      1,
      "s",
      "mont\xE9e en S"
    ],
    [
      "cdi",
      -1,
      "i",
      "d\xE9but de descente"
    ],
    [
      "cdo",
      -1,
      "o",
      "fin de descente"
    ],
    [
      "cds",
      -1,
      "s",
      "descente en S"
    ]
  ]) {
    for (const r of RISES) gen12(`${w}${pre}${rtag(r)}`, {
      label: `Courbe ${wl} \xB7 ${lab} ${rtxt(r)}`,
      kind: "line",
      size,
      rise: sg * r * k,
      prof,
      hw: W_HW[w],
      noV: true
    });
  }
}
gen12("wideInN", {
  label: "\xC9largissement depuis \xE9troite",
  kind: "line",
  size: 3,
  rise: 0,
  hw: [
    6,
    28
  ],
  noV: true
});
for (const [pre, mir, dn, lab] of [
  [
    "cvHuge",
    1,
    1,
    "montant"
  ],
  [
    "cvHugeL",
    -1,
    1,
    "montant \u21B0"
  ],
  [
    "cvdHuge",
    1,
    -1,
    "descendant"
  ],
  [
    "cvdHugeL",
    -1,
    -1,
    "descendant \u21B0"
  ]
]) {
  for (const r of RISES) gen12(pre + rtag(r), {
    label: `Tr\xE8s grand virage ${lab} \xB7 ${rtxt(r)}`,
    kind: "arc",
    size: 3,
    rise: dn * r,
    ...mir < 0 ? {
      mirror: -1
    } : {}
  });
}
var TURN_SIZES = {
  s: [
    1,
    "serr\xE9"
  ],
  m: [
    2,
    "grand"
  ],
  l: [
    3,
    "tr\xE8s grand"
  ],
  xl: [
    5,
    "g\xE9ant"
  ]
};
var TURN_TAG = {
  s: "",
  m: "Big",
  l: "Huge",
  xl: "Giant"
};
var TURN_FLAT = {
  s: "curve",
  m: "bigcurve",
  l: "hugecurve",
  xl: "giantcurve"
};
for (const w of [
  "n",
  "w"
]) {
  for (const [sz, [size0, lab]] of Object.entries(TURN_SIZES)) {
    if (w === "w" && sz === "s") continue;
    const size = w === "w" ? size0 + 1 : size0, extra = {
      hw: W_HW[w],
      noV: true,
      ...w === "w" ? {
        arcOff: 1
      } : {}
    };
    gen12(w + TURN_FLAT[sz], {
      label: `Virage ${lab} \xB7 route ${W_TXT[w]}`,
      kind: "arc",
      size,
      rise: 0,
      ...extra
    });
    for (const [mid, mir, dn, sens] of [
      [
        "",
        1,
        1,
        "montant"
      ],
      [
        "L",
        -1,
        1,
        "montant \u21B0"
      ],
      [
        "d",
        1,
        -1,
        "descendant"
      ],
      [
        "dL",
        -1,
        -1,
        "descendant \u21B0"
      ]
    ]) {
      const pre = mid.startsWith("d") ? `${w}cvd${TURN_TAG[sz]}${mid.slice(1)}` : `${w}cv${TURN_TAG[sz]}${mid}`;
      for (const r of RISES) gen12(pre + rtag(r), {
        label: `Virage ${lab} ${sens} \xB7 ${rtxt(r)} \xB7 route ${W_TXT[w]}`,
        kind: "arc",
        size,
        rise: dn * r,
        ...mir < 0 ? {
          mirror: -1
        } : {},
        ...extra
      });
    }
  }
}
for (const [base, size, bank, lab] of [
  [
    "bank",
    2,
    0.42,
    "grand"
  ],
  [
    "bankBig",
    3,
    0.5,
    "tr\xE8s grand"
  ],
  [
    "bankGiant",
    5,
    0.5,
    "g\xE9ant"
  ]
]) {
  for (const [mid, mir, dn, sens] of [
    [
      "U",
      1,
      1,
      "montant"
    ],
    [
      "UL",
      -1,
      1,
      "montant \u21B0"
    ],
    [
      "D",
      1,
      -1,
      "descendant"
    ],
    [
      "DL",
      -1,
      -1,
      "descendant \u21B0"
    ]
  ]) {
    for (const r of RISES) gen12(`${base}${mid}${rtag(r)}`, {
      label: `Virage ${lab} relev\xE9 ${sens} \xB7 ${rtxt(r)}`,
      kind: "ribbon",
      size,
      rise: dn * r,
      clearance: 2 + Math.max(0, Math.ceil(dn * r)),
      arc: true,
      bank,
      ...mir < 0 ? {
        mirror: -1
      } : {}
    });
  }
}
var ROLL_PASSAGES90D = [
  "46",
  "64",
  "67",
  "76",
  "75",
  "57",
  "54",
  "45"
];
for (const long of [
  false,
  true
]) {
  for (const pas of ROLL_PASSAGES90D) {
    const a = +pas[0], b = +pas[1];
    gen12(`tr${pas}${long ? "l" : "s"}`, {
      label: `Transition ${ORI_NAME[a]} \u2192 ${ORI_NAME[b]}${long ? " (douce 2\xD72)" : ""}`,
      kind: "ribbon",
      size: long ? 2 : 1,
      rise: 0,
      clearance: 2,
      below: 2,
      roll: [
        a,
        b
      ],
      rollLong: long,
      noRails: true
    });
  }
}
gen12("sbendFastWide", {
  label: "Grand S rapide \u2192",
  kind: "sbend",
  size: 4,
  rise: 0,
  mirror: 1,
  shift: 2
});
gen12("sbendFastWideL", {
  label: "Grand S rapide \u2190",
  kind: "sbend",
  size: 4,
  rise: 0,
  mirror: -1,
  shift: 2
});
PIECES.sbendFastWide.rollable = PIECES.sbendFastWideL.rollable = true;
var LEGACY_TILE = {
  rollL: {
    t: "tr02s"
  },
  rollR: {
    t: "tr01s"
  },
  sideL: {
    t: "straight",
    o: 2
  },
  sideR: {
    t: "straight",
    o: 1
  }
};
var RING_R = 7;
var RING_Y = 6;
var LEGACY_SURFACE = {
  boost: "boost",
  ice: "ice"
};
var LEGACY_PIECE = {
  halfpipe: "straight"
};
var PIECE_ORDER = [
  "straight",
  "curve",
  "bigcurve",
  "slope",
  "steep",
  "boost",
  "checkpoint",
  "start",
  "finish",
  "platform",
  "ice",
  "loop",
  "loopL",
  "loopBig",
  "loopBigL",
  "loopDouble",
  "loopDoubleL",
  "twist",
  "ramp90",
  "wall",
  "crest90",
  "bank",
  "bankBig",
  "halfpipe",
  "tube",
  "cork",
  "corkL",
  "fork",
  "forkL",
  "ring",
  "cpRing",
  "cpCurve",
  "gentle",
  "tubeIn",
  "tubeMid",
  // Phase 2 (à la suite : ne jamais réordonner)
  "steep4",
  "hugecurve",
  "cv05",
  "cv1",
  "cv2",
  "cv4",
  "cvBig05",
  "cvBig1",
  "cvBig2",
  "cvBig4",
  "loopBigDouble",
  "loopBigDoubleL",
  "loopTriple",
  "loopTripleL",
  "loopBigTriple",
  "loopBigTripleL",
  "cvL05",
  "cvL1",
  "cvL2",
  "cvL4",
  "cvBigL05",
  "cvBigL1",
  "cvBigL2",
  "cvBigL4",
  // 0.9.2 (à la suite : ne jamais réordonner)
  "crv05",
  "crv1",
  "crv2",
  "crv4",
  "rollL",
  "rollR",
  "sideL",
  "sideR",
  // 0.9.3 (à la suite : ne jamais réordonner ; l'ordre est celui de GEN_IDS, vérifié par les tests)
  ...GEN_IDS,
  // Phase 3 (0.9.62) : transitions de 45° (à la suite : ne jamais réordonner)
  ...GEN45_IDS,
  // 0.9.67 (à la suite : ne jamais réordonner)
  "giantcurve",
  // 0.9.68 : chicanes (à la suite : ne jamais réordonner)
  "sbend",
  "sbendL",
  "sbendLong",
  "sbendLongL",
  "sbendFast",
  "sbendFastL",
  "sbendWide",
  "sbendWideL",
  // 0.9.69 : plaques (à la suite : ne jamais réordonner)
  "plate2",
  "plate3",
  "tri1",
  "tri2",
  "tri3",
  "sec1",
  "sec2",
  "sec3",
  // 0.9.70 : largeur de route variable (à la suite : ne jamais réordonner)
  "narrow",
  "narrowIn",
  "wideIn",
  "wide",
  // 0.9.71 : carrefours (à la suite : ne jamais réordonner)
  "cross",
  "tee",
  // 0.9.72 : looping modulaire, tube en virage (à la suite : ne jamais réordonner)
  "loopTop",
  "loopTopL",
  "tubeTurn",
  "tubeTurnL",
  // 0.11.4 : virage géant relevé et inclinés (à la suite : ne jamais réordonner)
  ...GIANT_IDS,
  // 0.12.0 : familles complètes (à la suite : ne jamais réordonner ; l'ordre est celui de FAMILY12_IDS)
  ...FAMILY12_IDS
];
var SURFACES = {
  "": {
    label: "Normal"
  },
  ice: {
    label: "Verglas",
    param: "Glisse",
    def: 100,
    min: 25,
    max: 200,
    c: [
      "#d7f1fb",
      "#a7e0f5",
      "#6cc8f0"
    ]
  },
  boost: {
    label: "Acc\xE9l\xE9rateur",
    param: "Puissance",
    def: 100,
    min: 5,
    max: 200,
    inv: true,
    c: [
      "#3a7bff",
      "#36e9ff",
      "#fff25a"
    ]
  },
  bounce: {
    label: "Rebond",
    param: "Hauteur",
    def: 100,
    min: 30,
    max: 200,
    flat: true,
    c: [
      "#a05fff",
      "#ff5fd2",
      "#ff9f5f"
    ]
  },
  // 0.9 : plus de réglage, l'aimant colle toujours au maximum.
  magnet: {
    label: "Aimant",
    c: [
      "#b48cff",
      "#b48cff",
      "#b48cff"
    ]
  },
  drift: {
    label: "D\xE9rive",
    param: "Glisse",
    def: 100,
    min: 30,
    max: 200,
    c: [
      "#ffb84d",
      "#ff8c42",
      "#ff5a3c"
    ]
  },
  slow: {
    label: "Ralentisseur",
    param: "Freinage",
    def: 100,
    min: 30,
    max: 300,
    inv: true,
    c: [
      "#ffc84d",
      "#ff6b57",
      "#c4172e"
    ]
  },
  wind: {
    label: "Vent lat\xE9ral",
    param: "\u2190 Force \u2192",
    def: 150,
    min: 1,
    max: 200,
    c: [
      "#7fe9ff",
      "#bfefff",
      "#ffffff"
    ]
  },
  gravity: {
    label: "Gravit\xE9",
    param: "Gravit\xE9",
    def: 40,
    min: 15,
    max: 250,
    c: [
      "#7dffb2",
      "#a7ffe0",
      "#b06bff"
    ]
  },
  moto: {
    label: "Plaque moto",
    c: [
      "#ff9f1c",
      "#ff9f1c",
      "#ff9f1c"
    ]
  },
  // v1.5
  water: {
    label: "Eau",
    flat: true,
    c: [
      "#3fa7ff",
      "#3fa7ff",
      "#3fa7ff"
    ]
  },
  boat: {
    label: "Plaque bateau",
    flat: true,
    c: [
      "#3fd0ff",
      "#3fd0ff",
      "#3fd0ff"
    ]
  },
  glider: {
    label: "Plaque deltaplane",
    c: [
      "#f5f5f5",
      "#f5f5f5",
      "#f5f5f5"
    ]
  },
  // 0.9 : inverse le sens de la gravité (une 2e plaque la remet à l'endroit).
  flip: {
    label: "Inversion de gravit\xE9",
    c: [
      "#ff4fd8",
      "#ff4fd8",
      "#ff4fd8"
    ]
  },
  // Phase 3 : réglage de -200 à +200 km/h (p = 1 → -200, p = 101 → 0, p = 201 → +200 ; 2 km/h par cran).
  conveyor: {
    label: "Tapis roulant",
    param: "\u2193 Vitesse \u2191",
    def: 150,
    min: 1,
    max: 201,
    c: [
      "#ffd23e",
      "#ffd23e",
      "#ffd23e"
    ]
  },
  spring: {
    label: "Ressort lat\xE9ral",
    param: "\u2190 Force \u2192",
    def: 150,
    min: 1,
    max: 200,
    c: [
      "#5dff8a",
      "#5dff8a",
      "#5dff8a"
    ]
  },
  // Phase 3 : plus de vitesse mini. La dalle cède après `p` centièmes de seconde de contact cumulé (150 = 1,5 s), puis n'a plus de collision.
  glass: {
    label: "Verre fragile",
    param: "R\xE9siste",
    def: 150,
    min: 30,
    max: 500,
    inv: true,
    c: [
      "#d9f4ff",
      "#a8e4ff",
      "#6fcfff"
    ]
  },
  powder: {
    label: "Poudreuse",
    param: "\xC9paisseur",
    def: 100,
    min: 30,
    max: 250,
    inv: true,
    c: [
      "#ffffff",
      "#e4f1ff",
      "#bcd9ff"
    ]
  },
  reverse: {
    label: "Volant invers\xE9",
    c: [
      "#c05fff",
      "#c05fff",
      "#c05fff"
    ]
  },
  cut: {
    label: "Moteur coup\xE9",
    c: [
      "#ff3b3b",
      "#ff3b3b",
      "#ff3b3b"
    ]
  }
};
var SURFACE_CODES = [
  "",
  "ice",
  "boost",
  "bounce",
  "sand",
  "magnet",
  "mud",
  "drift",
  "slow",
  "wind",
  "gravity",
  "moto",
  "water",
  "boat",
  "glider",
  "flip",
  "conveyor",
  "tread",
  "spring",
  "glass",
  "powder",
  "reverse",
  "invert",
  "cut"
];
var SURFACE_ALIAS = {
  tread: "conveyor",
  invert: "reverse"
};
var PLATES = {
  moto: "moto",
  boat: "boat",
  glider: "glider"
};
function tileParam(tile) {
  const S4 = SURFACES[tile.s];
  if (!S4 || S4.def == null) return 100;
  return tile.p || S4.def;
}
var beltSpeed = (p) => (p - 101) / 100 * SURF_PHYS.belt;
var glassSeconds = (p) => p / 100;
var TUNNEL_TOP = ROAD_HALF + RAIL_W + 0.9;
function isRibbonKind(type) {
  const k = PIECES[type].kind;
  return k === "ribbon" || k === "loop";
}
function isSideTile(tile) {
  const p = PIECES[tile.t];
  return !!(tile.o || p.roll);
}
function rolledRibbon(tile) {
  const p = PIECES[tile.t];
  return !!(tile.o || p.roll || p.rollable || p.loopTop);
}
var isOriented = (tile) => !!tile.o && (PIECES[tile.t].kind === "line" || PIECES[tile.t].kind === "arc" || !!PIECES[tile.t].rollable);
var rollFitHook = {
  fits: null
};
function isFloor(tile) {
  const k = PIECES[tile.t].kind;
  return !tile.v && !tile.o && k !== "ribbon" && k !== "ring";
}
function isCeilingFloor(tile) {
  const k = PIECES[tile.t].kind;
  return !!tile.v && !tile.o && k !== "ribbon" && k !== "ring";
}
function isRibbon(tile) {
  return isRibbonKind(tile.t) || isOriented(tile);
}
var hasNoRails = (tile) => !!(tile.nb || tile.o || PIECES[tile.t].noRails);
var OPTION_CONFLICTS = {
  v: [
    "o",
    "tn",
    "mv",
    "tb"
  ],
  o: [
    "v",
    "tn",
    "mv",
    "cp",
    "tb"
  ],
  tn: [
    "v",
    "o",
    "cp",
    "tb"
  ],
  mv: [
    "v",
    "o",
    "cp",
    "tb"
  ],
  cp: [
    "o",
    "tn",
    "mv",
    "tb"
  ],
  tb: [
    "v",
    "o",
    "tn",
    "mv",
    "cp"
  ]
};
var hasConflict = (flag, tile) => !!tile && OPTION_CONFLICTS[flag].some((f) => tile[f]);
function clearConflicts(opts2, flag) {
  for (const f of OPTION_CONFLICTS[flag] || []) {
    opts2[f] = 0;
    if (f === "mv" && "ms" in opts2) {
      opts2.ms = 0;
      opts2.ma = 0;
    }
  }
  if (flag === "v" && opts2.cp === 2) opts2.cp = 0;
  if (flag === "cp" && opts2.cp === 2) opts2.v = 0;
  return opts2;
}
function flagAllowed(type, flag, tile = null, val = 0) {
  const p = PIECES[type];
  if (!p) return false;
  const lineLike = p.kind === "line" || p.kind === "arc";
  if (flag === "v") return !p.noV;
  if (flag === "th") return p.kind !== "ring";
  if (p.hw && flag !== "nb") return false;
  if (flag === "eb") return p.kind === "area" && (val | 0) >= 0 && (val | 0) <= 15;
  if (flag === "gs") {
    if (!(val >= 0 && val < GATE_STYLES.length) || !lineLike || p.kind === "ring") return false;
    if (p.special === "start" || p.special === "finish" || p.special === "checkpoint") return true;
    return !tile || tile.cp === 1;
  }
  if (p.kind === "ring" || p.kind === "fork") return false;
  if (p.kind === "junction") return flag === "nb";
  if (p.kind === "sbend" && flag !== "o") return flag === "nb" || flag === "tn";
  if (flag === "o") {
    if (!(val >= 1 && val <= MAX_O) || p.special || p.noRails || hasConflict("o", tile)) return false;
    if (lineLike) return true;
    return !!p.rollable && (!rollFitHook.fits || rollFitHook.fits(type, val));
  }
  if (flag === "nb") return !p.noRails && (lineLike || p.kind === "ribbon" && !type.startsWith("tube") && !p.loopTop);
  if (flag === "tn") return lineLike && !p.special && !hasConflict("tn", tile);
  if (flag === "mv") return (lineLike || p.kind === "area") && !p.special && !hasConflict("mv", tile);
  if (flag === "cp") {
    if (!((lineLike || p.kind === "area") && !p.special && !p.rise) || hasConflict("cp", tile)) return false;
    if (val === 2) return p.kind === "line" && !(tile && tile.v);
    return true;
  }
  if (flag === "tb") return p.kind === "line" && !p.special && !p.rise && !hasConflict("tb", tile);
  return false;
}
function cpKind(tile) {
  const P = PIECES[tile.t];
  if (P.special === "checkpoint") return P.kind === "ring" ? "ring" : "gate";
  if (tile.cp === 2 && P.kind === "line") return "ring";
  if (tile.cp === 1 && (P.kind === "line" || P.kind === "arc")) return "gate";
  if (tile.cp === 1 && P.kind === "area") return "pad";
  return null;
}
var MOVER = {
  1: {
    label: "Ascenseur",
    period: 6,
    speed: {
      def: 100,
      min: 25,
      max: 300
    },
    amp: {
      def: 2,
      min: 0.5,
      max: 8,
      step: 0.5,
      unit: " niv."
    }
  },
  2: {
    label: "Glissi\xE8re",
    period: 5,
    speed: {
      def: 100,
      min: 25,
      max: 300
    },
    amp: {
      def: 1,
      min: 0.5,
      max: 3,
      step: 0.5,
      unit: " case(s)"
    }
  },
  3: {
    label: "Rotation",
    period: 12,
    speed: {
      def: 100,
      min: -300,
      max: 300
    },
    amp: {
      def: 360,
      min: 45,
      max: 360,
      step: 45,
      unit: "\xB0"
    }
  }
};
function moverParams(tile, out = {}) {
  const M = MOVER[tile.mv];
  out.speed = M ? tile.ms || M.speed.def : 0;
  out.amp = M ? tile.ma || M.amp.def : 0;
  return out;
}
function clampMover(mv, ms, ma) {
  const M = MOVER[mv];
  if (!M) return {
    ms: 0,
    ma: 0
  };
  let s = Math.round(+ms || 0), a = Math.round((+ma || 0) * 2) / 2;
  if (s) {
    const lo = M.speed.min < 0 ? -M.speed.max : M.speed.min;
    s = Math.max(lo, Math.min(M.speed.max, s));
    if (M.speed.min < 0 && Math.abs(s) < 25) s = s < 0 ? -25 : 25;
    if (s === M.speed.def) s = 0;
  }
  if (a) {
    a = Math.max(M.amp.min, Math.min(M.amp.max, a));
    if (a === M.amp.def) a = 0;
  }
  return {
    ms: s,
    ma: a
  };
}
var GATE_STYLES = [
  {
    id: 0,
    label: "Portique"
  },
  {
    id: 1,
    label: "Ligne au sol"
  },
  {
    id: 2,
    label: "Arche"
  },
  {
    id: 3,
    label: "Pyl\xF4nes"
  }
];
var THEMES = [
  {
    id: 0,
    label: "Classique"
  },
  {
    id: 1,
    label: "Herbe"
  },
  {
    id: 2,
    label: "Sable"
  },
  {
    id: 3,
    label: "Roche"
  }
];
function surfaceAllowed(type, s, o = 0) {
  if (!s) return true;
  const p = PIECES[type];
  const S4 = SURFACES[s];
  if (!p || !S4) return false;
  return surfaceRule(p, S4, s, o) === "";
}
function surfaceRule(p, S4, s, o = 0) {
  if (p.kind === "ring") return "pas de route dans un anneau";
  const curved = p.kind === "loop" || p.kind === "ribbon" || !!o;
  if (S4.flat && (p.rise || curved)) return "seulement sur du plat";
  if (s === "water" && (p.special === "finish" || p.kind === "fork")) return "pas sur l\u2019arriv\xE9e ni une bifurcation";
  return "";
}
function baseY(tile) {
  return tile.l * LEVEL_H + ROAD_TOP;
}
function tileCenter(tile, out = {}) {
  const h = PIECES[tile.t].size * HALF;
  out.x = tile.x * CELL + h;
  out.z = tile.z * CELL + h;
  return out;
}
var C = {
  x: 0,
  z: 0
};
function toLocal(tile, wx, wz, out) {
  tileCenter(tile, C);
  return toLocalVec(tile.r, wx - C.x, wz - C.z, out);
}
function toLocalVec(r, dx, dz, out) {
  switch (r & 3) {
    case 0:
      out.lx = dx;
      out.lz = dz;
      break;
    case 1:
      out.lx = dz;
      out.lz = -dx;
      break;
    case 2:
      out.lx = -dx;
      out.lz = -dz;
      break;
    default:
      out.lx = -dz;
      out.lz = dx;
  }
  return out;
}
function rotVec(r, lx, lz, out) {
  switch (r & 3) {
    case 0:
      out.x = lx;
      out.z = lz;
      break;
    case 1:
      out.x = -lz;
      out.z = lx;
      break;
    case 2:
      out.x = -lx;
      out.z = -lz;
      break;
    default:
      out.x = lz;
      out.z = -lx;
  }
  return out;
}
function localToWorld(tile, lx, lz, out = {}) {
  tileCenter(tile, C);
  const cx = C.x, cz = C.z;
  rotVec(tile.r, lx, lz, out);
  out.x += cx;
  out.z += cz;
  return out;
}
function arcParams(p) {
  return {
    cx: p.size * HALF,
    cz: p.size * HALF,
    R: (p.size - 0.5 - (p.arcOff || 0)) * CELL
  };
}
function sampleLocal(tile, lx, lz, out) {
  const p = PIECES[tile.t];
  const half = p.size * HALF;
  out.inFootprint = lx >= -half && lx <= half && lz >= -half && lz <= half;
  const base = baseY(tile);
  out.nx = 0;
  out.ny = 1;
  out.nz = 0;
  out.h = base;
  out.gx = 1;
  out.gz = 0;
  if (p.kind === "line") {
    const len = 2 * half;
    const rise = p.rise * LEVEL_H;
    let t = (half - lz) / len;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    out.d = lx;
    if (p.hw) widthRemap(p, lx, lz, half, out);
    out.h = base + rise * profH(p, t);
    const k = rise * profD(p, t) / len;
    const inv = 1 / Math.sqrt(1 + k * k);
    out.ny = inv;
    out.nz = k * inv;
    out.along = t;
  } else if (p.kind === "arc") {
    const a = arcParams(p);
    const mir = p.mirror < 0 ? -1 : 1;
    const dx = mir * lx - a.cx, dz = lz - a.cz;
    const dist = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    out.d = dist - a.R;
    out.gx = mir * dx / dist;
    out.gz = dz / dist;
    if (p.hw) {
      const e = Math.abs(out.d) - p.hw[0], dd = ROAD_HALF + e;
      out.d = dd > 0 ? out.d < 0 ? -dd : dd : 0;
    }
    let ang = datan2(dz, dx);
    if (ang < 0) ang += Math.PI * 2;
    out.along = (ang - Math.PI) / (Math.PI / 2);
    if (p.rise) {
      const t = out.along < 0 ? 0 : out.along > 1 ? 1 : out.along;
      const rise = p.rise * LEVEL_H;
      out.h = base + rise * t;
      const k = rise / (Math.PI / 2 * dist);
      const inv = 1 / Math.sqrt(1 + k * k);
      const tx = -dsin(ang), tz = dcos(ang);
      out.nx = -mir * k * tx * inv;
      out.ny = inv;
      out.nz = -k * tz * inv;
    }
  } else if (p.kind === "fork") {
    forkSample(p, lx, lz, out);
  } else if (p.kind === "sbend") {
    sbendSample(p, lx, lz, out);
  } else if (p.kind === "junction") {
    junctionSample(p, lx, lz, out);
  } else if (p.kind === "area" && p.shape) {
    if (out.inFootprint) out.inFootprint = inPlate(p, lx, lz);
    out.d = 0;
    out.along = (half - lz) / (2 * half);
  } else if (p.kind === "loop") {
    const lane = lz >= 0 ? -p.mirror * p.lane : p.mirror * p.lane;
    out.d = lx - lane;
    out.along = (half - lz) / (2 * half);
  } else {
    out.d = 0;
    out.along = (half - lz) / (2 * half);
  }
  return out;
}
var smoothF = (t) => t * t * (3 - 2 * t);
function forkBranchX(p, t, branch) {
  const x0 = -p.mirror * HALF;
  return branch === 0 ? x0 : x0 + p.mirror * CELL * smoothF(t);
}
function forkSep(t) {
  return CELL * smoothF(t);
}
function forkSample(p, lx, lz, out) {
  const half = p.size * HALF;
  let t = (half - lz) / (2 * half);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.along = t;
  const xa = forkBranchX(p, t, 0), xb = forkBranchX(p, t, 1);
  const slope = p.mirror * CELL * 6 * t * (1 - t) / (2 * half);
  const cb = 1 / Math.sqrt(1 + slope * slope);
  const da = lx - xa, db = (lx - xb) * cb;
  const sep = forkSep(t);
  const between = (lx - xa) * (lx - xb) < 0;
  if (between && sep < 2 * ROAD_HALF + 0.05) {
    out.d = 0;
    out.gx = 1;
    out.gz = 0;
  } else if (Math.abs(da) <= Math.abs(db)) {
    out.d = da;
    out.gx = 1;
    out.gz = 0;
  } else {
    out.d = db;
    out.gx = cb;
    out.gz = slope * cb;
  }
  out.branch = Math.abs(da) <= ROAD_HALF ? 0 : 1;
}
var SB = /* @__PURE__ */ new Map();
function sbendParams(p) {
  let g = SB.get(p);
  if (g) return g;
  const half = p.size * HALF, m = p.mirror < 0 ? -1 : 1, D = p.shift * CELL, L4 = 2 * half;
  const R = (D * D + L4 * L4) / (4 * D);
  const x0 = -m * (half - HALF), x1 = x0 + m * D;
  g = {
    half,
    m,
    D,
    L: L4,
    R,
    x0,
    x1,
    c1x: x0 + m * R,
    c1z: half,
    c2x: x1 - m * R,
    c2z: -half,
    phi: datan2(half, Math.sqrt(R * R - half * half)),
    mx: (x0 + x1) / 2,
    tmx: m * L4 / (2 * R),
    tmz: (D - 2 * R) / (2 * R)
  };
  SB.set(p, g);
  return g;
}
function sbendPoint(p, u, out = {}) {
  const g = sbendParams(p);
  if (u <= 0.5) {
    const th = 2 * u * g.phi, c = dcos(th), s = dsin(th);
    out.x = g.c1x - g.m * g.R * c;
    out.z = g.c1z - g.R * s;
    out.tx = g.m * s;
    out.tz = -c;
  } else {
    const th = 2 * (1 - u) * g.phi, c = dcos(th), s = dsin(th);
    out.x = g.c2x + g.m * g.R * c;
    out.z = g.c2z + g.R * s;
    out.tx = g.m * s;
    out.tz = -c;
  }
  return out;
}
function sbendSample(p, lx, lz, out) {
  const g = sbendParams(p);
  const first = (lx - g.mx) * g.tmx + lz * g.tmz < 0;
  const dx = lx - (first ? g.c1x : g.c2x), dz = lz - (first ? g.c1z : g.c2z);
  const r = hypot2(dx, dz) || 1e-6;
  const sg = first ? -g.m : g.m;
  out.d = sg * (r - g.R);
  out.gx = sg * dx / r;
  out.gz = sg * dz / r;
  const a = first ? 0.5 * datan2(-dz, -g.m * dx) / g.phi : 1 - 0.5 * datan2(dz, g.m * dx) / g.phi;
  out.along = a < 0 ? 0 : a > 1 ? 1 : a;
}
var plateShape = (p) => p.shape || "sq";
function inPlate(p, lx, lz) {
  const h = p.size * HALF, sh = plateShape(p);
  if (sh === "tri") return lx <= lz + 1e-9;
  if (sh === "sec") {
    const dx = lx + h, dz = lz - h;
    return dx * dx + dz * dz <= 4 * h * h + 1e-6;
  }
  return true;
}
var EDGES = /* @__PURE__ */ new Map();
function plateEdges(p) {
  let e = EDGES.get(p);
  if (e) return e;
  const h = p.size * HALF, sh = plateShape(p);
  const seg = (ax, az, bx, bz, cx, cz) => {
    const tx = bx - ax, tz = bz - az, len = Math.sqrt(tx * tx + tz * tz);
    let nx = -tz / len, nz = tx / len;
    if ((cx - ax) * nx + (cz - az) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    return {
      t: "seg",
      ax,
      az,
      bx,
      bz,
      tx: tx / len,
      tz: tz / len,
      len,
      nx,
      nz
    };
  };
  if (sh === "tri") {
    const cx = -h / 3, cz = h / 3;
    e = [
      seg(-h, h, -h, -h, cx, cz),
      seg(-h, h, h, h, cx, cz),
      seg(h, h, -h, -h, cx, cz)
    ];
  } else if (sh === "sec") {
    e = [
      seg(-h, h, -h, -h, 0, 0),
      seg(-h, h, h, h, 0, 0),
      {
        t: "arc",
        cx: -h,
        cz: h,
        R: 2 * h
      }
    ];
  } else e = [
    seg(-h, -h, h, -h, 0, 0),
    seg(h, -h, h, h, 0, 0),
    seg(-h, h, h, h, 0, 0),
    seg(-h, -h, -h, h, 0, 0)
  ];
  EDGES.set(p, e);
  return e;
}
var plateAllEdges = (p) => (1 << plateEdges(p).length) - 1;
function edgeDist(e, x, z, slack, out) {
  if (e.t === "seg") {
    const rx = x - e.ax, rz = z - e.az, s = rx * e.tx + rz * e.tz;
    out.d = rx * e.nx + rz * e.nz;
    out.nx = e.nx;
    out.nz = e.nz;
    out.on = s >= -slack && s <= e.len + slack;
  } else {
    const dx = x - e.cx, dz = z - e.cz, r = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    out.d = e.R - r;
    out.nx = -dx / r;
    out.nz = -dz / r;
    out.on = dx >= -slack && dz <= slack;
  }
  return out;
}
function areaCentroid(p) {
  const h = p.size * HALF, sh = plateShape(p);
  if (sh === "tri") return {
    x: -h / 3,
    z: h / 3
  };
  if (sh === "sec") {
    const k = 8 * h / (3 * Math.PI);
    return {
      x: -h + k,
      z: h - k
    };
  }
  return {
    x: 0,
    z: 0
  };
}
function widthRemap(p, lx, lz, half, out) {
  const w0 = p.hw[0], w1 = p.hw[1], k = (w1 - w0) / (2 * half);
  let t = (half - lz) / (2 * half);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const hw = w0 + (w1 - w0) * t, c = 1 / Math.sqrt(1 + k * k), sg = lx >= 0 ? 1 : -1;
  const e = (sg * lx - hw) * c;
  const d = ROAD_HALF + e;
  out.d = d > 0 ? sg * d : 0;
  out.gx = c;
  out.gz = sg * k * c;
  return out;
}
var JRECT = {
  N: [
    -ROAD_HALF,
    -HALF,
    ROAD_HALF,
    -ROAD_HALF
  ],
  S: [
    -ROAD_HALF,
    ROAD_HALF,
    ROAD_HALF,
    HALF
  ],
  E: [
    ROAD_HALF,
    -ROAD_HALF,
    HALF,
    ROAD_HALF
  ],
  W: [
    -HALF,
    -ROAD_HALF,
    -ROAD_HALF,
    ROAD_HALF
  ]
};
var JR = /* @__PURE__ */ new Map();
function junctionRects(p) {
  let r = JR.get(p);
  if (!r) {
    r = [
      [
        -ROAD_HALF,
        -ROAD_HALF,
        ROAD_HALF,
        ROAD_HALF
      ],
      ...[
        ...p.arms
      ].map((a) => JRECT[a])
    ];
    JR.set(p, r);
  }
  return r;
}
var JUNCTION_ENDS = {
  N: [
    0,
    -HALF,
    0,
    -1
  ],
  S: [
    0,
    HALF,
    0,
    1
  ],
  E: [
    HALF,
    0,
    1,
    0
  ],
  W: [
    -HALF,
    0,
    -1,
    0
  ]
};
function junctionSample(p, lx, lz, out) {
  const half = p.size * HALF;
  out.along = (half - lz) / (2 * half);
  let best = Infinity, bx = 0, bz = 0;
  for (const [x0, z0, x1, z1] of junctionRects(p)) {
    const qx = lx < x0 ? x0 : lx > x1 ? x1 : lx, qz = lz < z0 ? z0 : lz > z1 ? z1 : lz;
    const dx = lx - qx, dz = lz - qz, dd = dx * dx + dz * dz;
    if (dd < best) {
      best = dd;
      bx = dx;
      bz = dz;
    }
    if (dd === 0) break;
  }
  if (best === 0) {
    out.d = 0;
    out.gx = 1;
    out.gz = 0;
    return;
  }
  const e = Math.sqrt(best);
  out.d = ROAD_HALF + e;
  out.gx = bx / e;
  out.gz = bz / e;
}

// js/ribbons.js
var smooth = (u) => u * u * (3 - 2 * u);
var ramp = (u, w) => u < w ? smooth(u / w) : u > 1 - w ? smooth((1 - u) / w) : 1;
var cache = /* @__PURE__ */ new WeakMap();
function ribbonOf(tile, raw = false) {
  const ori = tile.o | 0;
  let c = cache.get(tile);
  if (c === void 0 || c.t !== tile.t || c.l !== tile.l || c.o !== ori) {
    c = {
      t: tile.t,
      l: tile.l,
      o: ori,
      plain: void 0,
      flipped: void 0
    };
    cache.set(tile, c);
  }
  if (!tile.v || raw) {
    if (c.plain === void 0) c.plain = build(tile);
    return c.plain;
  }
  if (c.flipped === void 0) {
    const inner = ribbonOf(tile, true), base = baseY(tile);
    c.flipped = inner && {
      ...inner,
      pos(u, o) {
        inner.pos(u, o);
        o.y = 2 * base - o.y;
        o.ny = -o.ny;
      }
    };
  }
  return c.flipped;
}
var invertsCache = /* @__PURE__ */ new WeakMap();
function ribbonInverts(tile) {
  const rib = ribbonOf(tile);
  if (!rib) return false;
  let r = invertsCache.get(rib);
  if (r === void 0) {
    const o = {};
    rib.pos(0, o);
    const a = o.ny < -0.7;
    rib.pos(1, o);
    const b = o.ny < -0.7;
    r = a !== b;
    invertsCache.set(rib, r);
  }
  return r;
}
function floorCenter(tile, u, out) {
  const P = PIECES[tile.t], base = baseY(tile), half = P.size * HALF;
  let dx, dy, dz;
  if (P.kind === "arc") {
    const a = arcParams(P), mir = P.mirror < 0 ? -1 : 1, ang = Math.PI + Math.PI / 2 * u;
    out.x = mir * (a.cx + a.R * dcos(ang));
    out.z = a.cz + a.R * dsin(ang);
    out.y = base + P.rise * LEVEL_H * u;
    dx = -mir * a.R * dsin(ang) * (Math.PI / 2);
    dz = a.R * dcos(ang) * (Math.PI / 2);
    dy = P.rise * LEVEL_H;
  } else {
    out.x = 0;
    out.z = half - 2 * half * u;
    out.y = base + P.rise * LEVEL_H * profH(P, u);
    dx = 0;
    dz = -2 * half;
    dy = P.rise * LEVEL_H * profD(P, u);
  }
  const l = hypot3(dx, dy, dz) || 1;
  out.tx = dx / l;
  out.ty = dy / l;
  out.tz = dz / l;
  return out;
}
function rolledNormal(t, psi, o) {
  let ux = -t.tx * t.ty, uy = 1 - t.ty * t.ty, uz = -t.tz * t.ty;
  const l = hypot3(ux, uy, uz) || 1;
  ux /= l;
  uy /= l;
  uz /= l;
  const rx = t.ty * uz - t.tz * uy, ry = t.tz * ux - t.tx * uz, rz = t.tx * uy - t.ty * ux;
  const c = dcos(psi), s = dsin(psi);
  o.nx = c * ux + s * rx;
  o.ny = c * uy + s * ry;
  o.nz = c * uz + s * rz;
}
function buildRolled(tile) {
  const P = PIECES[tile.t];
  const psi = rollOfO(tile.o);
  const C4 = {};
  const half = P.size * HALF;
  const len = P.kind === "arc" ? hypot2(Math.PI / 2 * arcParams(P).R, P.rise * LEVEL_H) : hypot2(2 * half, P.rise * LEVEL_H);
  return {
    minU: 0.5,
    len: len * 1.2,
    pos(u, o) {
      floorCenter(tile, u, C4);
      o.x = C4.x;
      o.y = C4.y;
      o.z = C4.z;
      rolledNormal(C4, psi, o);
    }
  };
}
function rollWrap(inner, psi) {
  const c = dcos(psi), s = dsin(psi);
  const e = {};
  inner.pos(0, e);
  const x0 = e.x, y0 = e.y;
  return {
    ...inner,
    minU: 0.5,
    pos(u, o) {
      inner.pos(u, o);
      const dx = o.x - x0, dy = o.y - y0;
      o.x = x0 + dx * c + dy * s;
      o.y = y0 - dx * s + dy * c;
      const nx = o.nx, ny = o.ny;
      o.nx = nx * c + ny * s;
      o.ny = -nx * s + ny * c;
    }
  };
}
function loopWithLeads(tile, P) {
  const base = baseY(tile), half = P.size * HALF, m = P.mirror;
  const circle = buildBase(tile);
  const Lc = circle.len, Ll = half, tot = 2 * Ll + Lc;
  const f1 = Ll / tot, f2 = (Ll + Lc) / tot;
  return {
    minU: 0.5,
    len: tot,
    pos(u, o) {
      if (u < f1) {
        o.x = -m * P.lane;
        o.y = base;
        o.z = half - Ll * (u / f1);
        o.nx = 0;
        o.ny = 1;
        o.nz = 0;
      } else if (u > f2) {
        o.x = m * P.lane;
        o.y = base;
        o.z = -Ll * ((u - f2) / (1 - f2));
        o.nx = 0;
        o.ny = 1;
        o.nz = 0;
      } else circle.pos((u - f1) / (f2 - f1), o);
    }
  };
}
function build(tile) {
  const P = PIECES[tile.t];
  if (isOriented(tile)) {
    if (P.kind === "line" || P.kind === "arc") return buildRolled(tile);
    const flat = {
      ...tile,
      o: 0
    };
    return rollWrap(P.kind === "loop" ? loopWithLeads(flat, P) : buildBase(flat), rollOfO(tile.o));
  }
  return buildBase(tile);
}
function buildBase(tile) {
  const P = PIECES[tile.t];
  const base = baseY(tile);
  const half = P.size * HALF;
  const R90 = 2 * LEVEL_H;
  if (P.kind === "loop") {
    const total = Math.PI * 2 * P.turns;
    const { R, lane, mirror: m } = P;
    return {
      minU: P.turns === 1 ? 0.1 : 0.04,
      pos(u, o) {
        const th = total * u, c = dcos(th), s = dsin(th);
        o.x = m * lane * (2 * smooth(u) - 1);
        o.y = base + R - R * c;
        o.z = -R * s;
        o.nx = 0;
        o.ny = c;
        o.nz = s;
      },
      len: total * R + 2 * lane
    };
  }
  if (P.kind === "sbend") {
    const q = {};
    let len = 0, px = 0, pz = 0;
    for (let i = 0; i <= 64; i++) {
      sbendPoint(P, i / 64, q);
      if (i) len += hypot2(q.x - px, q.z - pz);
      px = q.x;
      pz = q.z;
    }
    return {
      pos(u, o) {
        sbendPoint(P, u, q);
        o.x = q.x;
        o.y = base;
        o.z = q.z;
        o.nx = 0;
        o.ny = 1;
        o.nz = 0;
      },
      len
    };
  }
  if (P.kind === "ribbon") {
    if (P.arc && (P.rise || P.mirror < 0)) {
      const a = arcParams(P), mir = P.mirror < 0 ? -1 : 1, rise = (P.rise || 0) * LEVEL_H, L4 = Math.PI / 2 * a.R;
      const k = rise / L4, ik = 1 / Math.sqrt(1 + k * k);
      return {
        pos(u, o) {
          const ang = Math.PI + Math.PI / 2 * u;
          const b = P.bank * dsin(Math.PI * u), sb = dsin(b), cb = dcos(b);
          const ca = dcos(ang), sa = dsin(ang);
          o.x = mir * (a.cx + a.R * ca);
          o.z = a.cz + a.R * sa;
          o.y = base + ROAD_HALF * sb + rise * u;
          const tx = -mir * sa, tz = ca;
          o.nx = cb * (-k * tx * ik) + sb * (-mir * ca);
          o.ny = cb * ik;
          o.nz = cb * (-k * tz * ik) + sb * -sa;
        },
        len: hypot2(L4, rise)
      };
    }
    if (P.arc) {
      const a = arcParams(P);
      return {
        pos(u, o) {
          const ang = Math.PI + Math.PI / 2 * u;
          const b = P.bank * dsin(Math.PI * u);
          const ca = dcos(ang), sa = dsin(ang);
          o.x = a.cx + a.R * ca;
          o.z = a.cz + a.R * sa;
          o.y = base + ROAD_HALF * dsin(b);
          o.nx = -ca * dsin(b);
          o.ny = dcos(b);
          o.nz = -sa * dsin(b);
        },
        len: Math.PI / 2 * a.R
      };
    }
    if (tile.t === "tube") {
      const kcMax = 1 / 8;
      return {
        tubeR: 8,
        pos(u, o) {
          o.x = -HALF;
          o.y = base;
          o.z = half - 2 * half * u;
          o.nx = 0;
          o.ny = 1;
          o.nz = 0;
          const k = ramp(u, 0.2);
          o.kc = kcMax * k;
          o.wrap = k >= 0.999;
          o.hw = o.wrap ? Math.PI / kcMax : ROAD_HALF;
        },
        len: 2 * half
      };
    }
    if (P.tubeArc) {
      const kcMax = 1 / 8, a = arcParams(P), mir = P.mirror < 0 ? -1 : 1;
      return {
        tubeR: 8,
        pos(u, o) {
          const ang = Math.PI + Math.PI / 2 * u;
          o.x = mir * (a.cx + a.R * dcos(ang));
          o.y = base;
          o.z = a.cz + a.R * dsin(ang);
          o.nx = 0;
          o.ny = 1;
          o.nz = 0;
          o.kc = kcMax;
          o.wrap = true;
          o.hw = Math.PI / kcMax;
        },
        len: Math.PI / 2 * a.R
      };
    }
    if (P.loopTop) {
      const Rt = HALF, m = P.mirror, x0 = -m * HALF;
      return {
        minU: 0.08,
        pos(u, o) {
          const th = Math.PI * u, c = dcos(th), s = dsin(th);
          o.x = x0 + m * CELL * smooth(u);
          o.y = base + Rt * s;
          o.z = Rt - Rt * c;
          o.nx = 0;
          o.ny = -s;
          o.nz = c;
        },
        len: hypot2(Math.PI * Rt, CELL)
      };
    }
    if (tile.t === "tubeIn" || tile.t === "tubeMid") {
      const kcMax = 1 / 8, entry = tile.t === "tubeIn";
      return {
        tubeR: 8,
        pos(u, o) {
          o.x = 0;
          o.y = base;
          o.z = half - 2 * half * u;
          o.nx = 0;
          o.ny = 1;
          o.nz = 0;
          const k = entry ? u >= 0.82 ? 1 : smooth(u / 0.82) : 1;
          o.kc = kcMax * k;
          o.wrap = k >= 0.999;
          o.hw = o.wrap ? Math.PI / kcMax : ROAD_HALF;
        },
        len: 2 * half
      };
    }
    if (P.roll) {
      const [a, b] = P.roll, long = !!P.rollLong;
      const psa = oriAngle(a, b), psb = oriAngle(b, a);
      return {
        minU: 0.5,
        pos(u, o) {
          const psi = psa + (psb - psa) * smooth(u);
          o.x = long ? -HALF : 0;
          o.y = base;
          o.z = half - 2 * half * u;
          o.nx = dsin(psi);
          o.ny = dcos(psi);
          o.nz = 0;
        },
        len: long ? 2 * half : 2 * half * 1.6
      };
    }
    if (tile.t === "cork" || tile.t === "corkL") {
      const Rh = 8, m = P.mirror;
      return {
        minU: 0.06,
        pos(u, o) {
          const th = Math.PI * 2 * smooth(u);
          const s = dsin(th), c = dcos(th);
          o.x = -HALF + m * Rh * s;
          o.y = base + Rh * (1 - c);
          o.z = half - 2 * half * u;
          o.nx = -m * s;
          o.ny = c;
          o.nz = 0;
        },
        len: hypot2(2 * half, 2 * Math.PI * Rh)
      };
    }
    if (tile.t === "twist") {
      return {
        minU: 0.5,
        pos(u, o) {
          const f = Math.PI * smooth(u);
          o.x = -HALF;
          o.y = base;
          o.z = half - 2 * half * u;
          o.nx = dsin(f);
          o.ny = dcos(f);
          o.nz = 0;
        },
        len: 2 * half
      };
    }
    if (tile.t === "ramp90") {
      const Lf2 = 2 * half - R90, La2 = R90 * Math.PI / 2, tot2 = Lf2 + La2;
      return {
        pos(u, o) {
          const s = u * tot2;
          if (s <= Lf2) {
            o.x = 0;
            o.y = base;
            o.z = half - s;
            o.nx = 0;
            o.ny = 1;
            o.nz = 0;
          } else {
            const a = (s - Lf2) / R90;
            o.x = 0;
            o.z = -half + R90 - R90 * dsin(a);
            o.y = base + R90 - R90 * dcos(a);
            o.nx = 0;
            o.ny = dcos(a);
            o.nz = dsin(a);
          }
        },
        len: tot2
      };
    }
    if (tile.t === "wall") {
      return {
        pos(u, o) {
          o.x = 0;
          o.y = base + LEVEL_H * u;
          o.z = half;
          o.nx = 0;
          o.ny = 0;
          o.nz = 1;
        },
        len: LEVEL_H
      };
    }
    const La = R90 * Math.PI / 2, Lf = 2 * half - R90, tot = La + Lf;
    const cz = half - R90;
    return {
      lipU: La / tot,
      pos(u, o) {
        const s = u * tot;
        o.x = 0;
        if (s <= La) {
          const a = s / R90;
          o.z = cz + R90 * dcos(a);
          o.y = base + R90 * dsin(a);
          o.nx = 0;
          o.ny = dsin(a);
          o.nz = dcos(a);
        } else {
          o.z = cz - (s - La);
          o.y = base + R90;
          o.nx = 0;
          o.ny = 1;
          o.nz = 0;
        }
      },
      len: tot
    };
  }
  return null;
}
var A = {};
var B = {};
var C2 = {};
function frameLocal(rib, u, F) {
  const e = 2e-3;
  const u0 = Math.max(0, u - e), u1 = Math.min(1, u + e);
  A.kc = 0;
  A.hw = 0;
  A.wrap = false;
  rib.pos(u, A);
  rib.pos(u0, B);
  rib.pos(u1, C2);
  let tx = C2.x - B.x, ty = C2.y - B.y, tz = C2.z - B.z;
  const l = hypot3(tx, ty, tz) || 1e-9;
  F.ds = l / (u1 - u0);
  tx /= l;
  ty /= l;
  tz /= l;
  let nx = A.nx, ny = A.ny, nz = A.nz;
  const d = nx * tx + ny * ty + nz * tz;
  nx -= tx * d;
  ny -= ty * d;
  nz -= tz * d;
  const nl = hypot3(nx, ny, nz) || 1;
  nx /= nl;
  ny /= nl;
  nz /= nl;
  F.px = A.x;
  F.py = A.y;
  F.pz = A.z;
  F.tx = tx;
  F.ty = ty;
  F.tz = tz;
  F.nx = nx;
  F.ny = ny;
  F.nz = nz;
  F.rx = ty * nz - tz * ny;
  F.ry = tz * nx - tx * nz;
  F.rz = tx * ny - ty * nx;
  F.kc = A.kc || 0;
  F.hw = A.hw || ROAD_HALF;
  F.wrap = !!A.wrap;
  return F;
}
function centerlineLocal(tile, n) {
  const p = PIECES[tile.t];
  const half = p.size * HALF;
  const base = baseY(tile);
  const pts = [];
  const sampleRibbon = (count, flag = 1) => {
    const rib = ribbonOf(tile, true);
    const o = {};
    for (let i = 0; i <= count; i++) {
      rib.pos(i / count, o);
      pts.push([
        o.x,
        o.y,
        o.z,
        flag
      ]);
    }
  };
  if (p.kind === "loop" && !tile.o) {
    const m = p.mirror;
    for (let i = 0; i < 4; i++) pts.push([
      -m * p.lane,
      base,
      half - half * i / 4,
      0
    ]);
    sampleRibbon(32 * p.turns);
    for (let i = 1; i <= 4; i++) pts.push([
      m * p.lane,
      base,
      -(half * i) / 4,
      0
    ]);
  } else if (p.kind === "ribbon" || p.kind === "loop" || p.kind === "sbend" && tile.o) {
    const rib = ribbonOf(tile, true);
    sampleRibbon(Math.max(8, Math.round(rib.len / 3)), p.arc ? 2 : 1);
  } else if (p.kind === "sbend") {
    const k = Math.max(n, 8 * p.size), q = {};
    for (let i = 0; i <= k; i++) {
      sbendPoint(p, i / k, q);
      pts.push([
        q.x,
        base,
        q.z,
        0
      ]);
    }
  } else if (p.kind === "arc") {
    const a = arcParams(p);
    for (let i = 0; i <= n; i++) {
      const ang = Math.PI + Math.PI / 2 * (i / n);
      pts.push([
        (p.mirror < 0 ? -1 : 1) * (a.cx + a.R * dcos(ang)),
        base + p.rise * LEVEL_H * (i / n),
        a.cz + a.R * dsin(ang),
        0
      ]);
    }
  } else {
    const rise = p.rise * LEVEL_H;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([
        0,
        base + rise * profH(p, t),
        half - 2 * half * t,
        0
      ]);
    }
  }
  if (tile.v) for (const q of pts) q[1] = 2 * base - q[1];
  return pts;
}
function centerlineWorld(tile, n, reverse = false) {
  const out = centerlineLocal(tile, n).map(([lx, y, lz, f]) => {
    const w = localToWorld(tile, lx, lz);
    return [
      w.x,
      y,
      w.z,
      f
    ];
  });
  return reverse ? out.reverse() : out;
}
var extentCache = /* @__PURE__ */ new WeakMap();
var FR = {};
function ribbonExtent(tile) {
  const rib = ribbonOf(tile);
  if (!rib) return null;
  let e = extentCache.get(rib);
  if (e) return e;
  const base = baseY(tile);
  e = {
    minY: Infinity,
    maxY: -Infinity,
    minX: Infinity,
    maxX: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity
  };
  const n = 48;
  for (let i = 0; i <= n; i++) {
    frameLocal(rib, i / n, FR);
    for (const sg of [
      -1,
      0,
      1
    ]) {
      const w = sg * Math.min(FR.hw || ROAD_HALF, ROAD_HALF);
      const x = FR.px + FR.rx * w, y = FR.py + FR.ry * w - base, z = FR.pz + FR.rz * w;
      e.minX = Math.min(e.minX, x);
      e.maxX = Math.max(e.maxX, x);
      e.minY = Math.min(e.minY, y);
      e.maxY = Math.max(e.maxY, y);
      e.minZ = Math.min(e.minZ, z);
      e.maxZ = Math.max(e.maxZ, z);
    }
  }
  extentCache.set(rib, e);
  return e;
}
var groundCache = /* @__PURE__ */ new Map();
function minGroundLevel(type) {
  let r = groundCache.get(type);
  if (r !== void 0) return r;
  r = 0;
  const P = PIECES[type];
  if (P && (P.kind === "ribbon" || P.kind === "loop")) {
    const e = ribbonExtent({
      t: type,
      l: 0,
      o: 0,
      v: 0
    });
    if (e && e.minY < -ROAD_TOP) r = Math.ceil((-e.minY - ROAD_TOP) / LEVEL_H * 2 - 1e-9) / 2;
  }
  groundCache.set(type, r);
  return r;
}
var fitCache = /* @__PURE__ */ new Map();
function rollFits(type, val) {
  const key2 = type + "/" + val;
  let r = fitCache.get(key2);
  if (r !== void 0) return r;
  const P = PIECES[type];
  if (!P || !P.rollable || !(val >= 1 && val <= MAX_O)) {
    fitCache.set(key2, false);
    return false;
  }
  const tile = {
    t: type,
    l: 0,
    o: val,
    v: 0
  };
  const e = ribbonExtent(tile), half = P.size * HALF;
  r = !!e && e.minX >= -half - 0.5 && e.maxX <= half + 0.5 && e.minZ >= -half - 0.5 && e.maxZ <= half + 0.5;
  if (r) {
    const rib = ribbonOf(tile), a = {}, b = {};
    rib.pos(0, a);
    rib.pos(1, b);
    const dx = b.x - a.x, dy = b.y - a.y;
    r = Math.abs(dx - Math.round(dx / CELL) * CELL) < 1 && Math.abs(dy - Math.round(dy / (LEVEL_H / 2)) * (LEVEL_H / 2)) < 0.4;
  }
  fitCache.set(key2, r);
  return r;
}
rollFitHook.fits = rollFits;
function rollLevels(tile) {
  const e = ribbonExtent(tile);
  if (!e) return [
    2,
    2
  ];
  return [
    Math.max(2, Math.ceil(-e.minY / LEVEL_H - 1e-6)),
    Math.max(2, Math.ceil(e.maxY / LEVEL_H - 1e-6))
  ];
}

// js/obstacles.js
var OBST = {
  spikes: {
    label: "Piques",
    type: "spike",
    period: 0,
    hx: 4,
    hz: 1.5,
    hy: 1
  },
  spikesPop: {
    label: "Piques escamotables",
    type: "spike",
    period: 3,
    hx: 4,
    hz: 1.5,
    hy: 1
  },
  pendulum: {
    label: "Boule balancier",
    type: "ball",
    period: 3.2,
    pivot: 13,
    arm: 10,
    r: 2.2,
    amp: 1.1
  },
  hammer: {
    label: "Marteau tournant",
    type: "ball",
    period: 2.8,
    pivot: 7,
    arm: 6,
    r: 2,
    spin: true
  },
  slider: {
    label: "Mur coulissant",
    type: "box",
    period: 4,
    travel: 7,
    hx: 1.5,
    hy: 1.6,
    hz: 2.5
  },
  sweeper: {
    label: "Balayeur",
    type: "bar",
    period: 4,
    len: 9,
    r: 0.6,
    y: 1.2
  },
  bumper: {
    label: "Bumper",
    type: "post",
    period: 0,
    r: 1.8,
    h: 2.2,
    kick: 18
  }
};
var isObstacle = (k) => !!OBST[k];
var OBSTACLE_CELL = 20;
var obstacleKey = (ix, iz) => ix * 1048576 + iz;
function buildObstacleGrid(list) {
  const grid = /* @__PURE__ */ new Map();
  for (const d of list) {
    if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.z)) continue;
    const k = obstacleKey(Math.floor(d.x / OBSTACLE_CELL), Math.floor(d.z / OBSTACLE_CELL));
    const bucket = grid.get(k);
    if (bucket) bucket.push(d);
    else grid.set(k, [
      d
    ]);
  }
  return grid;
}
var TAU = Math.PI * 2;
function spikeLevel(def, t) {
  if (!def.period) return 1;
  const u = (t / def.period % 1 + 1) % 1;
  const ramp2 = 0.07;
  if (u < 0.5 - ramp2) return 1;
  if (u < 0.5) return (0.5 - u) / ramp2;
  if (u < 1 - ramp2) return 0;
  return (u - (1 - ramp2)) / ramp2;
}
function obstacleLocal(d, t, out) {
  const def = OBST[d.k];
  const ph = (d.ph || 0) * (def.period || 1);
  const tt = t + ph;
  out.x = 0;
  out.y = 0;
  out.z = 0;
  out.vx = 0;
  out.vy = 0;
  out.vz = 0;
  out.a = 0;
  out.w = 0;
  out.on = 1;
  if (def.type === "spike") {
    out.on = spikeLevel(def, tt);
  } else if (d.k === "pendulum") {
    const w = TAU / def.period;
    const th = def.amp * dsin(w * tt), dth = def.amp * w * dcos(w * tt);
    out.x = dsin(th) * def.arm;
    out.y = def.pivot - dcos(th) * def.arm;
    out.vx = dcos(th) * def.arm * dth;
    out.vy = dsin(th) * def.arm * dth;
    out.a = th;
  } else if (d.k === "hammer") {
    const w = TAU / def.period, th = w * tt;
    out.x = dsin(th) * def.arm;
    out.y = def.pivot - dcos(th) * def.arm;
    out.vx = dcos(th) * def.arm * w;
    out.vy = dsin(th) * def.arm * w;
    out.a = th;
  } else if (d.k === "slider") {
    const w = TAU / def.period;
    out.x = def.travel * dsin(w * tt);
    out.y = def.hy;
    out.vx = def.travel * w * dcos(w * tt);
  } else if (d.k === "sweeper") {
    const w = TAU / def.period;
    out.a = w * tt;
    out.y = def.y;
    out.w = w;
  }
  return out;
}
function toLocalObs(d, wx, wy, wz, out) {
  const c = dcos(d.ry || 0), s = dsin(d.ry || 0), k = d.s || 1;
  const dx = (wx - d.x) / k, dz = (wz - d.z) / k;
  out.x = dx * c - dz * s;
  out.y = (wy - d.y) / k;
  out.z = dx * s + dz * c;
  if (d.rz) {
    const cr = dcos(d.rz), sr = dsin(d.rz), x = out.x, y = out.y;
    out.x = x * cr - y * sr;
    out.y = x * sr + y * cr;
  }
  return out;
}
function rollLocalToWorld(rz, x, y, out) {
  const c = dcos(rz), s = dsin(rz);
  out.x = x * c + y * s;
  out.y = -x * s + y * c;
  return out;
}
function obstacleRadius(d) {
  const def = OBST[d.k], k = d.s || 1;
  if (def.type === "spike") return (hypot2(def.hx, def.hz) + 1) * k;
  if (def.type === "ball") return (def.arm + def.r + 1) * k + 2;
  if (def.type === "box") return (def.travel + hypot2(def.hx, def.hz) + 1) * k;
  if (def.type === "bar") return (def.len + def.r + 1) * k;
  return (def.r + 1) * k;
}

// js/solids.js
var B2 = (x0, y0, z0, x1, y1, z1) => ({
  t: "box",
  b: [
    x0,
    y0,
    z0,
    x1,
    y1,
    z1
  ]
});
var RB = (cx, cz, a, hx, hz, y0, y1) => ({
  t: "box",
  b: [
    -hx,
    y0,
    -hz,
    hx,
    y1,
    hz
  ],
  f: {
    ox: cx,
    oz: cz,
    c: dcos(a),
    s: dsin(a)
  }
});
var RAMP = (x0, y0, z0, x1, y1, z1) => ({
  t: "ramp",
  b: [
    x0,
    y0,
    z0,
    x1,
    y1,
    z1
  ]
});
var PYR = (x0, y0, z0, x1, y1, z1) => ({
  t: "pyr",
  b: [
    x0,
    y0,
    z0,
    x1,
    y1,
    z1
  ]
});
function arcWall(R, n, th, H) {
  const out = [], da = Math.PI / 2 / n, hl = R * dtan(da / 2) + th * 0.5;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * da;
    out.push(RB(-R / 2 + R * dcos(a), R / 2 - R * dsin(a), a + Math.PI / 2, hl, th / 2, 0, H));
  }
  return out;
}
var SOLIDS = {
  // ---- Étape 1 : piliers et poutres (section 3,2 m pour un pilier, 1,6 m pour une poutre)
  pillar: {
    label: "Pilier",
    parts: [
      B2(-1.6, 0, -1.6, 1.6, 12, 1.6)
    ]
  },
  pillarBase: {
    label: "Pilier sur socle",
    parts: [
      B2(-2.8, 0, -2.8, 2.8, 1.2, 2.8),
      B2(-1.6, 1.2, -1.6, 1.6, 12, 1.6)
    ]
  },
  pillarThin: {
    label: "Poteau",
    parts: [
      B2(-0.6, 0, -0.6, 0.6, 6, 0.6)
    ]
  },
  beam: {
    label: "Poutre",
    parts: [
      B2(-8, 0, -0.8, 8, 1.6, 0.8)
    ]
  },
  beamL: {
    label: "Poutre en L",
    parts: [
      B2(-8, 0, -0.8, 0.8, 1.6, 0.8),
      B2(-0.8, 0, -8, 0.8, 1.6, -0.8)
    ]
  },
  beamT: {
    label: "Poutre en T",
    parts: [
      B2(-8, 0, -0.8, 8, 1.6, 0.8),
      B2(-0.8, 0, -8, 0.8, 1.6, -0.8)
    ]
  },
  beamX: {
    label: "Poutre en croix",
    parts: [
      B2(-8, 0, -0.8, 8, 1.6, 0.8),
      B2(-0.8, 0, -8, 0.8, 1.6, -0.8),
      B2(-0.8, 0, 0.8, 0.8, 1.6, 8)
    ]
  },
  beamPost: {
    label: "Potence",
    parts: [
      B2(-0.8, 0, -0.8, 0.8, 10, 0.8),
      B2(-0.8, 10, -0.8, 12, 11.6, 0.8)
    ]
  },
  gantry: {
    label: "Portique en poutres",
    parts: [
      B2(-16.2, 0, -0.8, -14.6, 9, 0.8),
      B2(14.6, 0, -0.8, 16.2, 9, 0.8),
      B2(-16.2, 9, -0.8, 16.2, 10.6, 0.8)
    ]
  },
  // ---- Étape 2 (0.9.69) : murs pleins (4 m de haut, 0,8 m d'épaisseur ; le muret : 1,2 m)
  wallS: {
    label: "Mur plein",
    parts: [
      B2(-8, 0, -0.4, 8, 4, 0.4)
    ]
  },
  wallSLow: {
    label: "Muret plein",
    parts: [
      B2(-8, 0, -0.4, 8, 1.2, 0.4)
    ]
  },
  wallSL: {
    label: "Mur plein en L",
    parts: [
      B2(-8, 0, -0.4, 0.4, 4, 0.4),
      B2(-0.4, 0, -8, 0.4, 4, -0.4)
    ]
  },
  wallST: {
    label: "Mur plein en T",
    parts: [
      B2(-8, 0, -0.4, 8, 4, 0.4),
      B2(-0.4, 0, -8, 0.4, 4, -0.4)
    ]
  },
  wallSX: {
    label: "Mur plein en croix",
    parts: [
      B2(-8, 0, -0.4, 8, 4, 0.4),
      B2(-0.4, 0, -8, 0.4, 4, -0.4),
      B2(-0.4, 0, 0.4, 0.4, 4, 8)
    ]
  },
  wallSC: {
    label: "Mur plein courbe",
    parts: arcWall(16, 8, 0.8, 4)
  },
  // ---- Étape 2 (0.9.69) : blocs pleins (dessus roulable ; la cale et la pyramide se montent)
  block: {
    label: "Bloc",
    parts: [
      B2(-4, 0, -4, 4, 8, 4)
    ]
  },
  slab: {
    label: "Dalle",
    parts: [
      B2(-8, 0, -8, 8, 1.2, 8)
    ]
  },
  wedge: {
    label: "Cale",
    parts: [
      RAMP(-6, 0, -8, 6, 4, 8)
    ]
  },
  wedgeSteep: {
    label: "Cale raide",
    parts: [
      RAMP(-6, 0, -4, 6, 4, 4)
    ]
  },
  pyramidS: {
    label: "Pyramide pleine",
    parts: [
      PYR(-8, 0, -8, 8, 5, 8)
    ]
  },
  archS: {
    label: "Arche pleine",
    parts: [
      B2(-18, 0, -2, -14.6, 10, 2),
      B2(14.6, 0, -2, 18, 10, 2),
      B2(-18, 10, -2, 18, 12.4, 2)
    ]
  }
};
var SOLID_IDS = Object.keys(SOLIDS);
var isSolid = (k) => !!SOLIDS[k];
var SOLID_SCALE = [
  0.25,
  8
];
var SOLID_STEP = 0.6;
var SOLID_CELL = 16;
var solidKey = (ix, iz) => ix * 1048576 + iz;
var fin = Number.isFinite;
function solidEntry(d) {
  const def = SOLIDS[d.k];
  if (!def || !fin(d.x) || !fin(d.y) || !fin(d.z) || !fin(d.ry || 0) || !(d.s > 0)) return null;
  const c = dcos(d.ry || 0), s = dsin(d.ry || 0), k = d.s;
  let r = 0, top = -Infinity, bot = Infinity;
  for (const p of def.parts) {
    const [x0, y0, z0, x1, y1, z1] = p.b;
    for (const [x, z] of [
      [
        x0,
        z0
      ],
      [
        x1,
        z0
      ],
      [
        x0,
        z1
      ],
      [
        x1,
        z1
      ]
    ]) {
      partOut(p, x, z, PO);
      r = Math.max(r, hypot2(PO.x, PO.z));
    }
    top = Math.max(top, y1);
    bot = Math.min(bot, y0);
  }
  return {
    d,
    def,
    c,
    s,
    k,
    x: d.x,
    y: d.y,
    z: d.z,
    r: r * k,
    top: d.y + top * k,
    bottom: d.y + bot * k
  };
}
function buildSolidGrid(decos) {
  const grid = /* @__PURE__ */ new Map(), list = [];
  for (const d of decos) {
    if (!isSolid(d.k)) continue;
    const e = solidEntry(d);
    if (!e) continue;
    list.push(e);
    const i0 = Math.floor((e.x - e.r) / SOLID_CELL), i1 = Math.floor((e.x + e.r) / SOLID_CELL);
    const j0 = Math.floor((e.z - e.r) / SOLID_CELL), j1 = Math.floor((e.z + e.r) / SOLID_CELL);
    if (i1 - i0 > 64 || j1 - j0 > 64) continue;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const key2 = solidKey(i, j), b = grid.get(key2);
      if (b) b.push(e);
      else grid.set(key2, [
        e
      ]);
    }
  }
  return {
    grid,
    list
  };
}
function solidsAt(index, x, z) {
  return index.grid.get(solidKey(Math.floor(x / SOLID_CELL), Math.floor(z / SOLID_CELL)));
}
function partIn(p, x, z, out) {
  const f = p.f;
  if (!f) {
    out.x = x;
    out.z = z;
    return out;
  }
  const dx = x - f.ox, dz = z - f.oz;
  out.x = dx * f.c - dz * f.s;
  out.z = dx * f.s + dz * f.c;
  return out;
}
function partOut(p, x, z, out, vec = false) {
  const f = p.f;
  if (!f) {
    out.x = x;
    out.z = z;
    return out;
  }
  out.x = x * f.c + z * f.s + (vec ? 0 : f.ox);
  out.z = -x * f.s + z * f.c + (vec ? 0 : f.oz);
  return out;
}
var PO = {
  x: 0,
  z: 0
};
var PA = {
  x: 0,
  z: 0
};
var PB = {
  x: 0,
  z: 0
};
function slopeOf(p) {
  const [x0, y0, z0, x1, y1, z1] = p.b;
  if (p.t === "ramp") return Math.abs((y1 - y0) / (z1 - z0));
  if (p.t === "pyr") return Math.max((y1 - y0) / ((x1 - x0) / 2), (y1 - y0) / ((z1 - z0) / 2));
  return 0;
}
function toLocal2(e, wx, wz, out) {
  const dx = (wx - e.x) / e.k, dz = (wz - e.z) / e.k;
  out.x = dx * e.c - dz * e.s;
  out.z = dx * e.s + dz * e.c;
  return out;
}
function toWorldVec(e, x, z, out) {
  out.x = x * e.c + z * e.s;
  out.z = -x * e.s + z * e.c;
  return out;
}
function partTop(p, x, z) {
  const [x0, y0, z0, x1, y1, z1] = p.b;
  if (p.t === "ramp") {
    const u = (z1 - z) / (z1 - z0);
    return y0 + (y1 - y0) * (u < 0 ? 0 : u > 1 ? 1 : u);
  }
  if (p.t === "pyr") {
    const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, ux = Math.abs(x - (x0 + hx)) / hx, uz = Math.abs(z - (z0 + hz)) / hz;
    const m = ux > uz ? ux : uz;
    return y0 + (y1 - y0) * (1 - (m > 1 ? 1 : m));
  }
  return y1;
}
function partNormal(p, x, z, out) {
  const [x0, y0, z0, x1, y1, z1] = p.b;
  out.x = 0;
  out.y = 1;
  out.z = 0;
  if (p.t === "ramp") {
    const k = (y1 - y0) / (z1 - z0), l = Math.sqrt(1 + k * k);
    out.y = 1 / l;
    out.z = k / l;
  } else if (p.t === "pyr") {
    const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, ux = (x - (x0 + hx)) / hx, uz = (z - (z0 + hz)) / hz, H = y1 - y0;
    if (Math.abs(ux) > Math.abs(uz)) {
      const k = H / hx, l = Math.sqrt(1 + k * k);
      out.x = (ux > 0 ? k : -k) / l;
      out.y = 1 / l;
    } else {
      const k = H / hz, l = Math.sqrt(1 + k * k);
      out.z = (uz > 0 ? k : -k) / l;
      out.y = 1 / l;
    }
  }
  return out;
}
var LA = {
  x: 0,
  z: 0
};
var LB = {
  x: 0,
  z: 0
};
var WV = {
  x: 0,
  z: 0
};
var NL = {
  x: 0,
  y: 0,
  z: 0
};
function solidFloor(index, x, y, z, step, best, out, hidden = null) {
  const bucket = solidsAt(index, x, z);
  if (!bucket) return best;
  for (let i = 0; i < bucket.length; i++) {
    const e = bucket[i];
    if (hidden && hidden.has(e.d)) continue;
    if (y + step < e.bottom) continue;
    toLocal2(e, x, z, LA);
    const parts = e.def.parts;
    for (let j = 0; j < parts.length; j++) {
      const p = parts[j], b = p.b, q = partIn(p, LA.x, LA.z, PA);
      if (q.x < b[0] || q.x > b[3] || q.z < b[2] || q.z > b[5]) continue;
      const h = e.y + partTop(p, q.x, q.z) * e.k;
      if (h > y + step || h <= best) continue;
      best = h;
      partNormal(p, q.x, q.z, NL);
      partOut(p, NL.x, NL.z, PO, true);
      toWorldVec(e, PO.x, PO.z, WV);
      out.h = h;
      out.nx = WV.x;
      out.ny = NL.y;
      out.nz = WV.z;
      out.tile = null;
      out.type = "road";
      out.mod = "";
      out.p = 0;
      out.lx = 0;
      out.lz = 0;
      out.solid = e.d;
    }
  }
  return best;
}
function solidSide(index, x, z, px, pz, ylo, yhi, plo, R, step, hit, hidden = null) {
  const bucket = solidsAt(index, x, z);
  if (!bucket) return false;
  for (let i = 0; i < bucket.length; i++) {
    const e = bucket[i];
    if (hidden && hidden.has(e.d)) continue;
    if (yhi < e.bottom + 0.2 || ylo > e.top) continue;
    const dx0 = x - e.x, dz0 = z - e.z, rr = e.r + R + 0.5;
    if (dx0 * dx0 + dz0 * dz0 > rr * rr) continue;
    toLocal2(e, x, z, LA);
    toLocal2(e, px, pz, LB);
    const r = R / e.k, parts = e.def.parts;
    for (let j = 0; j < parts.length; j++) {
      const p = parts[j], b = p.b, P1 = partIn(p, LA.x, LA.z, PA), P0 = partIn(p, LB.x, LB.z, PB);
      const qx = P1.x < b[0] ? b[0] : P1.x > b[3] ? b[3] : P1.x, qz = P1.z < b[2] ? b[2] : P1.z > b[5] ? b[5] : P1.z;
      const ddx = P1.x - qx, ddz = P1.z - qz, dist = hypot2(ddx, ddz);
      if (dist >= r) continue;
      const lo = e.y + b[1] * e.k, top = e.y + partTop(p, qx, qz) * e.k;
      if (yhi < lo + 0.2 || ylo > top - 0.05) continue;
      if (ylo >= top - step - slopeOf(p) * 2.5 * (dist < 1e-6 ? 1 : 0) || plo >= top - 0.3) continue;
      let nx, nz, push;
      if (dist > 1e-6) {
        nx = ddx / dist;
        nz = ddz / dist;
        push = r - dist;
      } else {
        const ex0 = P1.x - b[0], ex1 = b[3] - P1.x, ez0 = P1.z - b[2], ez1 = b[5] - P1.z;
        let f = 0, m = ex0;
        if (ex1 < m) {
          m = ex1;
          f = 1;
        }
        if (ez0 < m) {
          m = ez0;
          f = 2;
        }
        if (ez1 < m) {
          m = ez1;
          f = 3;
        }
        if (P0.x < b[0]) f = 0;
        else if (P0.x > b[3]) f = 1;
        else if (P0.z < b[2]) f = 2;
        else if (P0.z > b[5]) f = 3;
        nx = f === 0 ? -1 : f === 1 ? 1 : 0;
        nz = f === 2 ? -1 : f === 3 ? 1 : 0;
        push = (f === 0 ? ex0 : f === 1 ? ex1 : f === 2 ? ez0 : ez1) + r;
      }
      partOut(p, nx, nz, PO, true);
      toWorldVec(e, PO.x, PO.z, WV);
      hit.nx = WV.x;
      hit.nz = WV.z;
      hit.dx = WV.x * push * e.k;
      hit.dz = WV.z * push * e.k;
      hit.solid = e.d;
      return true;
    }
  }
  return false;
}
function solidCeiling(index, x, z, ylo, yhi, pyhi, hidden = null) {
  const bucket = solidsAt(index, x, z);
  if (!bucket) return NaN;
  for (let i = 0; i < bucket.length; i++) {
    const e = bucket[i];
    if (hidden && hidden.has(e.d)) continue;
    if (yhi < e.bottom || ylo > e.top) continue;
    toLocal2(e, x, z, LA);
    const parts = e.def.parts;
    for (let j = 0; j < parts.length; j++) {
      const b = parts[j].b, q = partIn(parts[j], LA.x, LA.z, PA);
      if (q.x < b[0] || q.x > b[3] || q.z < b[2] || q.z > b[5]) continue;
      const lo = e.y + b[1] * e.k;
      if (yhi > lo && pyhi <= lo + 0.05) return lo;
    }
  }
  return NaN;
}

// js/decoPackData.js
var PACK = [
  [
    "beach",
    "Plage et \xE9t\xE9",
    [
      [
        "parasol",
        "Parasol",
        "\u26F1"
      ],
      [
        "beachChair",
        "Chaise de plage",
        "\u{1FA91}"
      ],
      [
        "sandCastle",
        "Ch\xE2teau de sable",
        "\u{1F3F0}"
      ],
      [
        "surfboard",
        "Planche de surf",
        "\u{1F3C4}"
      ],
      [
        "lifeguard",
        "Tour de sauveteur",
        "\u{1F6DF}"
      ],
      [
        "beachBall",
        "Ballon de plage",
        "\u{1F3D0}"
      ],
      [
        "towel",
        "Serviette",
        "\u{1F7E6}"
      ],
      [
        "coconutPalm",
        "Cocotier",
        "\u{1F965}"
      ],
      [
        "sunLounger",
        "Bain de soleil",
        "\u{1F3D6}"
      ],
      [
        "starfish",
        "\xC9toile de mer",
        "\u2B50"
      ],
      [
        "bigCrab",
        "Crabe g\xE9ant",
        "\u{1F980}"
      ],
      [
        "lighthouse",
        "Phare",
        "\u{1F5FC}"
      ],
      [
        "beachHut",
        "Cabane de plage",
        "\u{1F6D6}"
      ],
      [
        "buoy",
        "Bou\xE9e",
        "\u{1F534}"
      ],
      [
        "volleyNet",
        "Filet de volley",
        "\u{1F3D0}"
      ],
      [
        "iceCreamCart",
        "Charrette \xE0 glaces",
        "\u{1F366}"
      ],
      [
        "bigSun",
        "Soleil",
        "\u2600"
      ],
      [
        "kayak",
        "Kayak",
        "\u{1F6F6}"
      ],
      [
        "sandalPair",
        "Tongs",
        "\u{1FA74}"
      ]
    ]
  ],
  [
    "valentine",
    "Saint-Valentin",
    [
      [
        "heartBig",
        "Grand c\u0153ur",
        "\u2764"
      ],
      [
        "heartArch",
        "Arche en c\u0153ur",
        "\u{1F49E}"
      ],
      [
        "roseBouquet",
        "Bouquet de roses",
        "\u{1F490}"
      ],
      [
        "rose",
        "Rose",
        "\u{1F339}"
      ],
      [
        "cupidArrow",
        "Fl\xE8che de Cupidon",
        "\u{1F498}"
      ],
      [
        "loveLetter",
        "Lettre d\u2019amour",
        "\u{1F48C}"
      ],
      [
        "chocolateBox",
        "Bo\xEEte de chocolats",
        "\u{1F36B}"
      ],
      [
        "teddy",
        "Ours en peluche",
        "\u{1F9F8}"
      ],
      [
        "heartBalloons",
        "Ballons en c\u0153ur",
        "\u{1F388}"
      ],
      [
        "ringBox",
        "\xC9crin \xE0 bague",
        "\u{1F48D}"
      ],
      [
        "heartTree",
        "Arbre \xE0 c\u0153urs",
        "\u{1F497}"
      ],
      [
        "loveBench",
        "Banc des amoureux",
        "\u{1FA91}"
      ]
    ]
  ],
  [
    "newyear",
    "Nouvel An",
    [
      [
        "fireworkTower",
        "Feu d\u2019artifice",
        "\u{1F386}"
      ],
      [
        "champagne",
        "Bouteille de champagne",
        "\u{1F37E}"
      ],
      [
        "bigClock",
        "Horloge du compte \xE0 rebours",
        "\u{1F55B}"
      ],
      [
        "confettiCannon",
        "Canon \xE0 confettis",
        "\u{1F38A}"
      ],
      [
        "partyHat",
        "Chapeau de f\xEAte",
        "\u{1F973}"
      ],
      [
        "discoBall",
        "Boule \xE0 facettes",
        "\u{1FAA9}"
      ],
      [
        "balloonArch",
        "Arche de ballons",
        "\u{1F388}"
      ],
      [
        "streamerPole",
        "M\xE2t \xE0 serpentins",
        "\u{1F38F}"
      ],
      [
        "sparkler",
        "Cierge magique",
        "\u{1F387}"
      ],
      [
        "starGarland",
        "Guirlande d\u2019\xE9toiles",
        "\u2728"
      ],
      [
        "redLantern",
        "Lanterne rouge",
        "\u{1F3EE}"
      ],
      [
        "newYearArch",
        "Arche du Nouvel An",
        "\u{1F389}"
      ]
    ]
  ],
  [
    "xmas",
    "No\xEBl",
    [
      [
        "giftStack",
        "Pile de cadeaux",
        "\u{1F381}"
      ],
      [
        "snowflake",
        "Flocon g\xE9ant",
        "\u2744"
      ],
      [
        "stocking",
        "Chaussette de No\xEBl",
        "\u{1F9E6}"
      ],
      [
        "lightString",
        "Guirlande lumineuse",
        "\u{1F4A1}"
      ],
      [
        "snowPine",
        "Sapin enneig\xE9",
        "\u{1F332}"
      ],
      [
        "igloo",
        "Igloo",
        "\u{1F6D6}"
      ],
      [
        "nutcracker",
        "Casse-noisette",
        "\u{1F482}"
      ],
      [
        "snowGlobe",
        "Boule \xE0 neige",
        "\u{1F52E}"
      ],
      [
        "santaChimney",
        "Chemin\xE9e du P\xE8re No\xEBl",
        "\u{1F3E0}"
      ],
      [
        "elf",
        "Lutin",
        "\u{1F9DD}"
      ],
      [
        "bell",
        "Cloche",
        "\u{1F514}"
      ],
      [
        "holly",
        "Houx",
        "\u{1F340}"
      ]
    ]
  ],
  [
    "halloween",
    "Halloween",
    [
      [
        "coffin",
        "Cercueil",
        "\u26B0"
      ],
      [
        "scarecrow",
        "\xC9pouvantail",
        "\u{1F383}"
      ],
      [
        "spiderWeb",
        "Toile d\u2019araign\xE9e",
        "\u{1F578}"
      ],
      [
        "spider",
        "Araign\xE9e g\xE9ante",
        "\u{1F577}"
      ],
      [
        "candyBucket",
        "Seau de bonbons",
        "\u{1F36C}"
      ],
      [
        "crystalBall",
        "Boule de cristal",
        "\u{1F52E}"
      ],
      [
        "hangingGhost",
        "Fant\xF4me suspendu",
        "\u{1F47B}"
      ],
      [
        "graveFence",
        "Grille de cimeti\xE8re",
        "\u26D3"
      ],
      [
        "broom",
        "Balai de sorci\xE8re",
        "\u{1F9F9}"
      ],
      [
        "mummy",
        "Momie",
        "\u{1F9DF}"
      ],
      [
        "skeleton",
        "Squelette",
        "\u{1F480}"
      ],
      [
        "blackCat",
        "Chat noir",
        "\u{1F408}\u200D\u2B1B"
      ]
    ]
  ],
  [
    "spring",
    "Printemps et P\xE2ques",
    [
      [
        "easterEgg",
        "\u0152uf de P\xE2ques",
        "\u{1F95A}"
      ],
      [
        "bunny",
        "Lapin",
        "\u{1F430}"
      ],
      [
        "eggBasket",
        "Panier d\u2019\u0153ufs",
        "\u{1F9FA}"
      ],
      [
        "tulip",
        "Tulipe",
        "\u{1F337}"
      ],
      [
        "daisy",
        "Marguerite",
        "\u{1F33C}"
      ],
      [
        "beehive",
        "Ruche",
        "\u{1F41D}"
      ],
      [
        "butterfly",
        "Papillon",
        "\u{1F98B}"
      ],
      [
        "birdhouse",
        "Nichoir",
        "\u{1F426}"
      ],
      [
        "lamb",
        "Agneau",
        "\u{1F411}"
      ],
      [
        "rainbow",
        "Arc-en-ciel",
        "\u{1F308}"
      ],
      [
        "cherryTree",
        "Cerisier en fleurs",
        "\u{1F338}"
      ],
      [
        "picnic",
        "Pique-nique",
        "\u{1F9FA}"
      ]
    ]
  ],
  [
    "autumn",
    "Automne",
    [
      [
        "mapleTree",
        "\xC9rable",
        "\u{1F341}"
      ],
      [
        "leafPile",
        "Tas de feuilles",
        "\u{1F342}"
      ],
      [
        "hayBale",
        "Botte de foin",
        "\u{1F33E}"
      ],
      [
        "appleTree",
        "Pommier",
        "\u{1F34E}"
      ],
      [
        "acorn",
        "Gland g\xE9ant",
        "\u{1F330}"
      ],
      [
        "harvestCart",
        "Charrette de r\xE9colte",
        "\u{1F6D2}"
      ],
      [
        "redMushroom",
        "Amanite",
        "\u{1F344}"
      ],
      [
        "pumpkinPatch",
        "Champ de citrouilles",
        "\u{1F383}"
      ],
      [
        "woodpile",
        "Tas de b\xFBches",
        "\u{1FAB5}"
      ],
      [
        "fallBirch",
        "Bouleau dor\xE9",
        "\u{1F333}"
      ]
    ]
  ],
  [
    "winter",
    "Neige et glace",
    [
      [
        "iceSpike",
        "Pointe de glace",
        "\u{1F9CA}"
      ],
      [
        "iceCastle",
        "Ch\xE2teau de glace",
        "\u{1F3F0}"
      ],
      [
        "snowdrift",
        "Cong\xE8re",
        "\u26C4"
      ],
      [
        "skiPole",
        "Remonte-pente",
        "\u{1F3BF}"
      ],
      [
        "sled",
        "Luge",
        "\u{1F6F7}"
      ],
      [
        "frozenLamp",
        "Lampe gel\xE9e",
        "\u{1F4A1}"
      ],
      [
        "iceCube",
        "Bloc de glace",
        "\u{1F9CA}"
      ],
      [
        "polarBear",
        "Ours polaire",
        "\u{1F43B}\u200D\u2744"
      ],
      [
        "penguin",
        "Pingouin",
        "\u{1F427}"
      ],
      [
        "iceArch",
        "Arche de glace",
        "\u{1F309}"
      ]
    ]
  ],
  [
    "fair",
    "F\xEAte foraine",
    [
      [
        "ferrisWheel",
        "Grande roue",
        "\u{1F3A1}"
      ],
      [
        "carousel",
        "Man\xE8ge",
        "\u{1F3A0}"
      ],
      [
        "circusTent",
        "Chapiteau",
        "\u{1F3AA}"
      ],
      [
        "popcornStand",
        "Stand de pop-corn",
        "\u{1F37F}"
      ],
      [
        "cottonCandy",
        "Barbe \xE0 papa",
        "\u{1F36D}"
      ],
      [
        "strengthTester",
        "Jeu du marteau",
        "\u{1F528}"
      ],
      [
        "balloonStand",
        "Stand de ballons",
        "\u{1F388}"
      ],
      [
        "clownHead",
        "T\xEAte de clown",
        "\u{1F921}"
      ],
      [
        "ticketBooth",
        "Guichet",
        "\u{1F39F}"
      ],
      [
        "dropTower",
        "Tour de chute",
        "\u{1F5FC}"
      ],
      [
        "swingRide",
        "Chaises volantes",
        "\u{1F3A0}"
      ],
      [
        "hotDogStand",
        "Stand de hot-dogs",
        "\u{1F32D}"
      ],
      [
        "funHouse",
        "Palais des glaces",
        "\u{1FA9E}"
      ],
      [
        "coaster",
        "Rail de montagnes russes",
        "\u{1F3A2}"
      ]
    ]
  ],
  [
    "city",
    "Ville",
    [
      [
        "skyscraper",
        "Gratte-ciel",
        "\u{1F3D9}"
      ],
      [
        "apartment",
        "Immeuble",
        "\u{1F3E2}"
      ],
      [
        "shop",
        "Boutique",
        "\u{1F3EA}"
      ],
      [
        "busStop",
        "Abribus",
        "\u{1F68F}"
      ],
      [
        "mailbox",
        "Bo\xEEte aux lettres",
        "\u{1F4EE}"
      ],
      [
        "hydrant",
        "Bouche d\u2019incendie",
        "\u{1F9EF}"
      ],
      [
        "trafficLight",
        "Feu tricolore",
        "\u{1F6A6}"
      ],
      [
        "bench",
        "Banc",
        "\u{1FA91}"
      ],
      [
        "fountain",
        "Fontaine",
        "\u26F2"
      ],
      [
        "phoneBooth",
        "Cabine t\xE9l\xE9phonique",
        "\u260E"
      ],
      [
        "billboard",
        "Panneau publicitaire",
        "\u{1FAA7}"
      ],
      [
        "parkingMeter",
        "Horodateur",
        "\u{1F17F}"
      ],
      [
        "gasPump",
        "Pompe \xE0 essence",
        "\u26FD"
      ],
      [
        "cityTree",
        "Arbre de rue",
        "\u{1F333}"
      ]
    ]
  ],
  [
    "farm",
    "Ferme",
    [
      [
        "barn",
        "Grange",
        "\u{1F3DA}"
      ],
      [
        "silo",
        "Silo",
        "\u{1F33E}"
      ],
      [
        "tractor",
        "Tracteur",
        "\u{1F69C}"
      ],
      [
        "woodFence",
        "Barri\xE8re en bois",
        "\u{1FAB5}"
      ],
      [
        "cow",
        "Vache",
        "\u{1F404}"
      ],
      [
        "pig",
        "Cochon",
        "\u{1F416}"
      ],
      [
        "sheep",
        "Mouton",
        "\u{1F411}"
      ],
      [
        "well",
        "Puits",
        "\u{1FAA3}"
      ],
      [
        "hayStack",
        "Meule de foin",
        "\u{1F33E}"
      ],
      [
        "chickenCoop",
        "Poulailler",
        "\u{1F414}"
      ],
      [
        "farmWindmill",
        "Moulin de ferme",
        "\u{1F32C}"
      ]
    ]
  ],
  [
    "castle",
    "Ch\xE2teau",
    [
      [
        "castleTower",
        "Tour de ch\xE2teau",
        "\u{1F3F0}"
      ],
      [
        "castleWall",
        "Rempart",
        "\u{1F9F1}"
      ],
      [
        "castleGate",
        "Porte fortifi\xE9e",
        "\u{1F6AA}"
      ],
      [
        "bannerPole",
        "\xC9tendard",
        "\u{1F6A9}"
      ],
      [
        "catapult",
        "Catapulte",
        "\u{1F3F9}"
      ],
      [
        "knightStatue",
        "Statue de chevalier",
        "\u{1F6E1}"
      ],
      [
        "shield",
        "Bouclier",
        "\u{1F6E1}"
      ],
      [
        "dragon",
        "Dragon",
        "\u{1F409}"
      ],
      [
        "drawbridge",
        "Pont-levis",
        "\u{1F309}"
      ],
      [
        "campfire",
        "Feu de camp",
        "\u{1F525}"
      ],
      [
        "tent",
        "Tente",
        "\u26FA"
      ],
      [
        "crown",
        "Couronne royale",
        "\u{1F451}"
      ]
    ]
  ],
  [
    "wild",
    "Pirates et western",
    [
      [
        "shipWreck",
        "\xC9pave de bateau",
        "\u{1F6A2}"
      ],
      [
        "cannon",
        "Canon",
        "\u{1F4A3}"
      ],
      [
        "skullFlag",
        "Pavillon pirate",
        "\u{1F3F4}\u200D\u2620"
      ],
      [
        "treasureX",
        "Marque du tr\xE9sor",
        "\u274C"
      ],
      [
        "saloon",
        "Saloon",
        "\u{1F37A}"
      ],
      [
        "bigCactus",
        "Grand cactus",
        "\u{1F335}"
      ],
      [
        "wagon",
        "Chariot",
        "\u{1F6FB}"
      ],
      [
        "tipi",
        "Tipi",
        "\u26FA"
      ],
      [
        "totem",
        "Totem",
        "\u{1F5FF}"
      ],
      [
        "tumbleweed",
        "Boule de ronces",
        "\u{1F33F}"
      ]
    ]
  ],
  [
    "japan",
    "Japon",
    [
      [
        "torii",
        "Torii",
        "\u26E9"
      ],
      [
        "pagoda",
        "Pagode",
        "\u{1F3EF}"
      ],
      [
        "paperLantern",
        "Lanterne en papier",
        "\u{1F3EE}"
      ],
      [
        "bonsai",
        "Bonsa\xEF",
        "\u{1FAB4}"
      ],
      [
        "sakura",
        "Cerisier japonais",
        "\u{1F338}"
      ],
      [
        "bamboo",
        "Bambous",
        "\u{1F38B}"
      ],
      [
        "zenStone",
        "Pierres zen",
        "\u{1FAA8}"
      ],
      [
        "shrine",
        "Petit sanctuaire",
        "\u26E9"
      ],
      [
        "koiNobori",
        "Ko\xEF-nobori",
        "\u{1F38F}"
      ]
    ]
  ],
  [
    "sport",
    "Sport",
    [
      [
        "goal",
        "But de football",
        "\u{1F945}"
      ],
      [
        "basketHoop",
        "Panier de basket",
        "\u{1F3C0}"
      ],
      [
        "tennisNet",
        "Filet de tennis",
        "\u{1F3BE}"
      ],
      [
        "giantBall",
        "Ballon g\xE9ant",
        "\u26BD"
      ],
      [
        "podium",
        "Podium",
        "\u{1F3C6}"
      ],
      [
        "finishArch",
        "Arche d\u2019arriv\xE9e",
        "\u{1F3C1}"
      ],
      [
        "startGantry",
        "Portique de d\xE9part",
        "\u{1F6A6}"
      ],
      [
        "trophy",
        "Troph\xE9e",
        "\u{1F3C6}"
      ],
      [
        "archeryTarget",
        "Cible de tir \xE0 l\u2019arc",
        "\u{1F3AF}"
      ],
      [
        "rugbyPost",
        "Poteaux de rugby",
        "\u{1F3C9}"
      ]
    ]
  ],
  [
    "jungle",
    "Jungle",
    [
      [
        "bigLeaf",
        "Grande feuille",
        "\u{1F343}"
      ],
      [
        "vines",
        "Lianes",
        "\u{1F33F}"
      ],
      [
        "tikiTotem",
        "Totem tiki",
        "\u{1F5FF}"
      ],
      [
        "jungleTree",
        "Arbre de jungle",
        "\u{1F334}"
      ],
      [
        "jungleHut",
        "Hutte",
        "\u{1F6D6}"
      ],
      [
        "parrot",
        "Perroquet",
        "\u{1F99C}"
      ],
      [
        "fern",
        "Foug\xE8re",
        "\u{1F33F}"
      ],
      [
        "waterfallRock",
        "Cascade",
        "\u{1F4A7}"
      ],
      [
        "giantFlower",
        "Fleur g\xE9ante",
        "\u{1F33A}"
      ]
    ]
  ],
  [
    "candy",
    "Bonbons",
    [
      [
        "lollipop",
        "Sucette",
        "\u{1F36D}"
      ],
      [
        "cupcake",
        "Cupcake",
        "\u{1F9C1}"
      ],
      [
        "donut",
        "Donut",
        "\u{1F369}"
      ],
      [
        "iceCreamCone",
        "Cornet de glace",
        "\u{1F366}"
      ],
      [
        "candyTree",
        "Arbre en bonbons",
        "\u{1F36C}"
      ],
      [
        "chocolateWall",
        "Mur de chocolat",
        "\u{1F36B}"
      ],
      [
        "cookie",
        "Cookie",
        "\u{1F36A}"
      ],
      [
        "gumdrop",
        "Gomme",
        "\u{1F36C}"
      ],
      [
        "candyHouse",
        "Maison de bonbons",
        "\u{1F3E0}"
      ],
      [
        "macaron",
        "Macaron",
        "\u{1F9C1}"
      ]
    ]
  ],
  [
    "party",
    "Musique et f\xEAte",
    [
      [
        "speaker",
        "Enceinte",
        "\u{1F50A}"
      ],
      [
        "stage",
        "Sc\xE8ne",
        "\u{1F3A4}"
      ],
      [
        "bigGuitar",
        "Guitare g\xE9ante",
        "\u{1F3B8}"
      ],
      [
        "drumKit",
        "Batterie",
        "\u{1F941}"
      ],
      [
        "piano",
        "Piano",
        "\u{1F3B9}"
      ],
      [
        "microphone",
        "Micro",
        "\u{1F399}"
      ],
      [
        "neonSign",
        "Enseigne n\xE9on",
        "\u{1F4A1}"
      ],
      [
        "lightTruss",
        "Portique de lumi\xE8res",
        "\u{1F526}"
      ],
      [
        "birthdayCake",
        "G\xE2teau d\u2019anniversaire",
        "\u{1F382}"
      ],
      [
        "balloonBunch",
        "Bouquet de ballons",
        "\u{1F388}"
      ]
    ]
  ]
];
var PACK_IDS = PACK.flatMap(([, , items]) => items.map((i) => i[0]));

// js/decoData.js
var DECO_ORDER = [
  "sign_left",
  "sign_right",
  "sign_up",
  "sign_stop",
  "sign_speed",
  "sign_warn",
  "banner",
  "cube",
  "sphere",
  "cylinder",
  "cone",
  "pyramid",
  "arch",
  "wall",
  "wallLow",
  "roofFlat",
  "roofGable",
  "dome",
  "pine",
  "palm",
  "tree",
  "bush",
  "rock",
  "cactus",
  "crystal",
  "mushroom",
  "flower",
  "plaque",
  "shard",
  // 0.9 : obstacles (physiques)
  "spikes",
  "spikesPop",
  "pendulum",
  "hammer",
  "slider",
  "sweeper",
  "bumper",
  "stalagmite",
  "cavePillar",
  "crystalCluster",
  "glowMushroom",
  "minecart",
  "lantern",
  "cloud",
  "balloon",
  "floatIsle",
  "windmill",
  "airship",
  "skyTower",
  "coral",
  "seaweed",
  "fishSchool",
  "shell",
  "anchor",
  "jellyfish",
  "treasure",
  "gear",
  "pipe",
  "chimney",
  "crate",
  "barrel",
  "crane",
  "warnLight",
  "satellite",
  "asteroid",
  "antenna",
  "rocket",
  "planetMini",
  "trafficCone",
  "tireStack",
  "flagPole",
  "grandstand",
  // 0.9.2 : lumières (vraies lumières, de la couleur de l'objet), véhicules, Noël, Halloween
  "searchlight",
  "spotlight",
  "lanternPost",
  "lanternHang",
  "streetLamp",
  "plane",
  "biplane",
  "helicopter",
  "bus",
  "truck",
  "locomotive",
  "sedan",
  "ufo",
  "sailboat",
  "xmasTree",
  "snowman",
  "gift",
  "candyCane",
  "xmasStar",
  "wreath",
  "sleigh",
  "reindeer",
  "gingerHouse",
  "pumpkin",
  "ghost",
  "tombstone",
  "bats",
  "witchHat",
  "cauldron",
  "spookyTree",
  "hauntedHouse",
  "skull",
  // 0.9.3 : pack de ~200 décorations (plage, Saint-Valentin, Nouvel An, fête foraine, ville, ferme, château, Japon, sport, jungle…)
  ...PACK_IDS,
  // 0.9.24 : pièce décorative personnalisée (customDeco.js), à la fin : l'ordre existant ne change jamais.
  "custom",
  // 0.9.68 : panneaux de bord de route (chevrons, danger, interdit) et deux panneaux simples
  "board_left",
  "board_right",
  "board_up",
  "board_down",
  "board_warn",
  "board_no",
  "sign_down",
  "sign_uturn",
  // 0.9.68 : solides (physiques, voir solids.js) : piliers et poutres
  "pillar",
  "pillarBase",
  "pillarThin",
  "beam",
  "beamL",
  "beamT",
  "beamX",
  "beamPost",
  "gantry",
  // 0.9.69 : solides : murs pleins et blocs pleins
  "wallS",
  "wallSLow",
  "wallSL",
  "wallST",
  "wallSX",
  "wallSC",
  "block",
  "slab",
  "wedge",
  "wedgeSteep",
  "pyramidS",
  "archS"
];
var BASE = [
  [
    "signs",
    "Panneaux",
    [
      [
        "sign_left",
        "Fl\xE8che gauche",
        "\u2B05"
      ],
      [
        "sign_right",
        "Fl\xE8che droite",
        "\u27A1"
      ],
      [
        "sign_up",
        "Tout droit",
        "\u2B06"
      ],
      [
        "sign_stop",
        "Stop",
        "\u26D4"
      ],
      [
        "sign_speed",
        "Limite",
        "\u{1F17F}"
      ],
      [
        "sign_warn",
        "Danger",
        "\u26A0"
      ],
      [
        "banner",
        "Banderole",
        "\u{1F6A9}"
      ],
      [
        "sign_down",
        "Descente",
        "\u2B07"
      ],
      [
        "sign_uturn",
        "Demi-tour",
        "\u21A9"
      ],
      [
        "board_left",
        "Chevrons gauche",
        "\u23EA"
      ],
      [
        "board_right",
        "Chevrons droite",
        "\u23E9"
      ],
      [
        "board_up",
        "Chevrons mont\xE9e",
        "\u23EB"
      ],
      [
        "board_down",
        "Chevrons descente",
        "\u23EC"
      ],
      [
        "board_warn",
        "Panneau danger",
        "\u26A0"
      ],
      [
        "board_no",
        "Panneau interdit",
        "\u274C"
      ]
    ]
  ],
  [
    "shapes",
    "Formes",
    [
      [
        "cube",
        "Cube",
        "\u2B1B"
      ],
      [
        "sphere",
        "Sph\xE8re",
        "\u26AA"
      ],
      [
        "cylinder",
        "Cylindre",
        "\u{1F6E2}"
      ],
      [
        "cone",
        "C\xF4ne",
        "\u{1F53A}"
      ],
      [
        "pyramid",
        "Pyramide",
        "\u{1F53B}"
      ],
      [
        "arch",
        "Arche",
        "\u{1F309}"
      ]
    ]
  ],
  [
    "build",
    "Murs et toits",
    [
      [
        "wall",
        "Mur",
        "\u{1F9F1}"
      ],
      [
        "wallLow",
        "Muret",
        "\u25AC"
      ],
      [
        "roofFlat",
        "Toit plat",
        "\u2B1C"
      ],
      [
        "roofGable",
        "Toit en pente",
        "\u{1F3E0}"
      ],
      [
        "dome",
        "D\xF4me",
        "\u{1F6D6}"
      ]
    ]
  ],
  [
    "nature",
    "Nature",
    [
      [
        "pine",
        "Sapin",
        "\u{1F332}"
      ],
      [
        "palm",
        "Palmier",
        "\u{1F334}"
      ],
      [
        "tree",
        "Arbre",
        "\u{1F333}"
      ],
      [
        "bush",
        "Buisson",
        "\u{1F33F}"
      ],
      [
        "rock",
        "Rocher",
        "\u{1FAA8}"
      ],
      [
        "cactus",
        "Cactus",
        "\u{1F335}"
      ],
      [
        "crystal",
        "Cristal",
        "\u{1F48E}"
      ],
      [
        "mushroom",
        "Champignon",
        "\u{1F344}"
      ],
      [
        "flower",
        "Fleur",
        "\u{1F338}"
      ]
    ]
  ],
  [
    "image",
    "Image",
    [
      [
        "plaque",
        "Plaque image",
        "\u{1F5BC}"
      ]
    ]
  ],
  [
    "cave",
    "Souterrain",
    [
      [
        "stalagmite",
        "Stalagmite",
        "\u{1F5FB}"
      ],
      [
        "cavePillar",
        "Pilier de grotte",
        "\u{1F3DB}"
      ],
      [
        "crystalCluster",
        "Amas de cristaux",
        "\u{1F4A0}"
      ],
      [
        "glowMushroom",
        "Champignon lumineux",
        "\u{1F344}"
      ],
      [
        "minecart",
        "Wagonnet",
        "\u{1F6D2}"
      ],
      [
        "lantern",
        "Lanterne",
        "\u{1F3EE}"
      ]
    ]
  ],
  [
    "sky",
    "Nuages",
    [
      [
        "cloud",
        "Nuage",
        "\u2601"
      ],
      [
        "balloon",
        "Montgolfi\xE8re",
        "\u{1F388}"
      ],
      [
        "floatIsle",
        "\xCEle flottante",
        "\u{1F3DD}"
      ],
      [
        "windmill",
        "\xC9olienne",
        "\u{1F32C}"
      ],
      [
        "airship",
        "Dirigeable",
        "\u{1F6F8}"
      ],
      [
        "skyTower",
        "Tour c\xE9leste",
        "\u{1F5FC}"
      ]
    ]
  ],
  [
    "sea",
    "Fonds marins",
    [
      [
        "coral",
        "Corail",
        "\u{1FAB8}"
      ],
      [
        "seaweed",
        "Algues",
        "\u{1F33F}"
      ],
      [
        "fishSchool",
        "Banc de poissons",
        "\u{1F41F}"
      ],
      [
        "shell",
        "Coquillage",
        "\u{1F41A}"
      ],
      [
        "anchor",
        "Ancre",
        "\u2693"
      ],
      [
        "jellyfish",
        "M\xE9duse",
        "\u{1FABC}"
      ],
      [
        "treasure",
        "Coffre au tr\xE9sor",
        "\u{1F4B0}"
      ]
    ]
  ],
  [
    "factory",
    "Usine",
    [
      [
        "gear",
        "Engrenage",
        "\u2699"
      ],
      [
        "pipe",
        "Tuyau",
        "\u{1F527}"
      ],
      [
        "chimney",
        "Chemin\xE9e",
        "\u{1F3ED}"
      ],
      [
        "crate",
        "Caisses",
        "\u{1F4E6}"
      ],
      [
        "barrel",
        "Barils",
        "\u{1F6E2}"
      ],
      [
        "crane",
        "Grue",
        "\u{1F3D7}"
      ],
      [
        "warnLight",
        "Gyrophare",
        "\u{1F6A8}"
      ]
    ]
  ],
  [
    "space",
    "Espace",
    [
      [
        "satellite",
        "Satellite",
        "\u{1F6F0}"
      ],
      [
        "asteroid",
        "Ast\xE9ro\xEFde",
        "\u2604"
      ],
      [
        "antenna",
        "Antenne",
        "\u{1F4E1}"
      ],
      [
        "rocket",
        "Fus\xE9e",
        "\u{1F680}"
      ],
      [
        "planetMini",
        "Plan\xE8te miniature",
        "\u{1FA90}"
      ]
    ]
  ],
  [
    "race",
    "Circuit",
    [
      [
        "trafficCone",
        "Plot",
        "\u{1F6A7}"
      ],
      [
        "tireStack",
        "Pile de pneus",
        "\u2B55"
      ],
      [
        "flagPole",
        "Drapeau \xE0 damier",
        "\u{1F3C1}"
      ],
      [
        "grandstand",
        "Tribune",
        "\u{1F3DF}"
      ]
    ]
  ],
  [
    "lights",
    "Lumi\xE8res",
    [
      [
        "searchlight",
        "Projecteur tournant",
        "\u{1F526}"
      ],
      [
        "spotlight",
        "Projecteur",
        "\u{1F4A1}"
      ],
      [
        "lanternPost",
        "Lanterne sur pied",
        "\u{1F3EE}"
      ],
      [
        "lanternHang",
        "Lanterne suspendue",
        "\u{1F3EE}"
      ],
      [
        "streetLamp",
        "Lampadaire",
        "\u{1F6E3}"
      ]
    ]
  ],
  [
    "vehicles",
    "V\xE9hicules",
    [
      [
        "plane",
        "Avion de ligne",
        "\u2708"
      ],
      [
        "biplane",
        "Avion \xE0 h\xE9lice",
        "\u{1F6E9}"
      ],
      [
        "helicopter",
        "H\xE9licopt\xE8re",
        "\u{1F681}"
      ],
      [
        "bus",
        "Bus",
        "\u{1F68C}"
      ],
      [
        "truck",
        "Camion",
        "\u{1F69A}"
      ],
      [
        "locomotive",
        "Locomotive",
        "\u{1F682}"
      ],
      [
        "sedan",
        "Voiture",
        "\u{1F697}"
      ],
      [
        "ufo",
        "Soucoupe",
        "\u{1F6F8}"
      ],
      [
        "sailboat",
        "Voilier",
        "\u26F5"
      ]
    ]
  ],
  [
    "xmas",
    "No\xEBl",
    [
      [
        "xmasTree",
        "Sapin de No\xEBl",
        "\u{1F384}"
      ],
      [
        "snowman",
        "Bonhomme de neige",
        "\u26C4"
      ],
      [
        "gift",
        "Cadeau",
        "\u{1F381}"
      ],
      [
        "candyCane",
        "Sucre d\u2019orge",
        "\u{1F36D}"
      ],
      [
        "xmasStar",
        "\xC9toile",
        "\u2B50"
      ],
      [
        "wreath",
        "Couronne",
        "\u{1F38D}"
      ],
      [
        "sleigh",
        "Tra\xEEneau",
        "\u{1F6F7}"
      ],
      [
        "reindeer",
        "Renne",
        "\u{1F98C}"
      ],
      [
        "gingerHouse",
        "Maison en pain d\u2019\xE9pices",
        "\u{1F36A}"
      ]
    ]
  ],
  [
    "halloween",
    "Halloween",
    [
      [
        "pumpkin",
        "Citrouille",
        "\u{1F383}"
      ],
      [
        "ghost",
        "Fant\xF4me",
        "\u{1F47B}"
      ],
      [
        "tombstone",
        "Pierre tombale",
        "\u{1FAA6}"
      ],
      [
        "bats",
        "Chauves-souris",
        "\u{1F987}"
      ],
      [
        "witchHat",
        "Chapeau de sorci\xE8re",
        "\u{1F9D9}"
      ],
      [
        "cauldron",
        "Chaudron",
        "\u{1FAD5}"
      ],
      [
        "spookyTree",
        "Arbre mort",
        "\u{1F333}"
      ],
      [
        "hauntedHouse",
        "Maison hant\xE9e",
        "\u{1F3DA}"
      ],
      [
        "skull",
        "Cr\xE2ne",
        "\u{1F480}"
      ]
    ]
  ],
  // 0.9.68 : solides : la voiture ne les traverse pas (côtés comme une bordure, dessus roulable)
  [
    "struct",
    "Piliers et poutres",
    [
      [
        "pillar",
        "Pilier",
        "\u25AE"
      ],
      [
        "pillarBase",
        "Pilier sur socle",
        "\u{1F5FF}"
      ],
      [
        "pillarThin",
        "Poteau",
        "\u2502"
      ],
      [
        "beam",
        "Poutre",
        "\u25AC"
      ],
      [
        "beamL",
        "Poutre en L",
        "\u2517"
      ],
      [
        "beamT",
        "Poutre en T",
        "\u2533"
      ],
      [
        "beamX",
        "Poutre en croix",
        "\u254B"
      ],
      [
        "beamPost",
        "Potence",
        "\u250F"
      ],
      [
        "gantry",
        "Portique en poutres",
        "\u26E9"
      ]
    ]
  ],
  [
    "wallsS",
    "Murs pleins",
    [
      [
        "wallS",
        "Mur plein",
        "\u{1F9F1}"
      ],
      [
        "wallSLow",
        "Muret plein",
        "\u25AD"
      ],
      [
        "wallSL",
        "Mur plein en L",
        "\u2514"
      ],
      [
        "wallST",
        "Mur plein en T",
        "\u2534"
      ],
      [
        "wallSX",
        "Mur plein en croix",
        "\u253C"
      ],
      [
        "wallSC",
        "Mur plein courbe",
        "\u25DC"
      ]
    ]
  ],
  [
    "blocks",
    "Blocs pleins",
    [
      [
        "block",
        "Bloc",
        "\u25A0"
      ],
      [
        "slab",
        "Dalle",
        "\u25B0"
      ],
      [
        "wedge",
        "Cale",
        "\u25E2"
      ],
      [
        "wedgeSteep",
        "Cale raide",
        "\u25E3"
      ],
      [
        "pyramidS",
        "Pyramide pleine",
        "\u25B2"
      ],
      [
        "archS",
        "Arche pleine",
        "\u2302"
      ]
    ]
  ],
  [
    "obstacles",
    "Obstacles",
    [
      [
        "spikes",
        "Piques",
        "\u{1F531}"
      ],
      [
        "spikesPop",
        "Piques escamotables",
        "\u23EB"
      ],
      [
        "pendulum",
        "Boule balancier",
        "\u{1F534}"
      ],
      [
        "hammer",
        "Marteau tournant",
        "\u{1F528}"
      ],
      [
        "slider",
        "Mur coulissant",
        "\u2194"
      ],
      [
        "sweeper",
        "Balayeur",
        "\u{1F300}"
      ],
      [
        "bumper",
        "Bumper",
        "\u{1F7E3}"
      ]
    ]
  ],
  [
    "secret",
    "Secrets",
    [
      [
        "shard",
        "\xC9clat secret",
        "\u2726"
      ]
    ],
    {
      hidden: true
    }
  ],
  [
    "custom",
    "Mes pi\xE8ces",
    [
      [
        "custom",
        "Pi\xE8ce perso",
        "\u2726"
      ]
    ],
    {
      hidden: true
    }
  ]
];
var DECO_CATS = {};
var DECO_LABELS = {};
var DECO_ICONS = {};
for (const [key2, title, items, opts2 = {}] of [
  ...BASE,
  ...PACK
]) {
  if (!opts2.hidden && !DECO_CATS[key2]) DECO_CATS[key2] = {
    label: title,
    kinds: []
  };
  for (const [id, name, icon] of items) {
    if (!opts2.hidden) DECO_CATS[key2].kinds.push(id);
    DECO_LABELS[id] = name;
    DECO_ICONS[id] = icon;
  }
}

// js/customDeco.js
var MAX_DECO_PARTS = 12;
var MAX_CUSTOM_DECOS = 10;
var DECO_SHAPES = [
  "box",
  "sphere",
  "cyl",
  "cone",
  "wedge",
  "ring"
];
var HEX = /^#[0-9a-f]{6}$/i;
var num = (v, lo, hi, def, step) => {
  let n = Number(v);
  if (!Number.isFinite(n)) n = def;
  n = Math.min(hi, Math.max(lo, n));
  return Number((Math.round(n / step) * step).toFixed(3));
};
function sanitizeDecoPart(p) {
  if (!p || typeof p !== "object" || !DECO_SHAPES.includes(p.s)) return null;
  return {
    s: p.s,
    x: num(p.x, -8, 8, 0, 0.1),
    y: num(p.y, 0, 12, 1, 0.1),
    z: num(p.z, -8, 8, 0, 0.1),
    sx: num(p.sx, 0.1, 8, 1, 0.1),
    sy: num(p.sy, 0.1, 10, 1, 0.1),
    sz: num(p.sz, 0.1, 8, 1, 0.1),
    ry: num(p.ry, 0, 345, 0, 15),
    c: typeof p.c === "string" && HEX.test(p.c) ? p.c.toLowerCase() : "#c0c6e0",
    g: p.g ? 1 : 0
  };
}
var sanitizeDecoParts = (list) => Array.isArray(list) ? list.slice(0, MAX_DECO_PARTS).map(sanitizeDecoPart).filter(Boolean) : [];
var packDecoParts = (parts) => sanitizeDecoParts(parts).map((p) => [
  DECO_SHAPES.indexOf(p.s),
  p.x,
  p.y,
  p.z,
  p.sx,
  p.sy,
  p.sz,
  p.ry / 15,
  p.c.slice(1),
  p.g
]);
var unpackDecoParts = (arr) => sanitizeDecoParts(Array.isArray(arr) ? arr.slice(0, MAX_DECO_PARTS).map((a) => Array.isArray(a) ? {
  s: DECO_SHAPES[a[0]],
  x: a[1],
  y: a[2],
  z: a[3],
  sx: a[4],
  sy: a[5],
  sz: a[6],
  ry: (+a[7] || 0) * 15,
  c: "#" + a[8],
  g: a[9]
} : null) : []);

// js/themes.js
var DECORS = {
  desert: {
    label: "D\xE9sert cr\xE9puscule",
    chip: "#ff8c5a"
  },
  polar: {
    label: "Nuit polaire",
    chip: "#7fe9ff",
    darkGround: true
  },
  jungle: {
    label: "Jungle n\xE9on",
    chip: "#2dffb0",
    darkGround: true
  },
  city: {
    label: "Ville futuriste",
    chip: "#ff3d8a",
    darkGround: true
  },
  isles: {
    label: "Archipel tropical",
    chip: "#ffd66b"
  },
  volcano: {
    label: "Volcan",
    chip: "#ff5a2a"
  },
  orbit: {
    label: "Station orbitale",
    chip: "#b9a6ff"
  },
  caves: {
    label: "Canyon de cristal",
    chip: "#b48cff"
  },
  sky: {
    label: "Ville dans les nuages",
    chip: "#9fd8ff"
  },
  reef: {
    label: "Fonds marins",
    chip: "#2fd3b5"
  },
  factory: {
    label: "Usine m\xE9canique",
    chip: "#ffb070"
  },
  atelier: {
    label: "Atelier des m\xE9canismes",
    chip: "#ffd23e"
  }
};
var DEFAULT_DECOR = "desert";
var CAREER_ORDER = [
  "desert",
  "jungle",
  "isles",
  "city",
  "polar",
  "volcano",
  "orbit",
  "reef",
  "factory",
  "sky",
  "caves",
  "atelier"
];
var EXTRA_CHAPTERS = [
  "elements",
  "manoeuvres"
];
var CHAPTER_KEYS = [
  ...CAREER_ORDER,
  ...EXTRA_CHAPTERS
];
var chapterKeyOf = (def) => def.chapitre || def.decor;
var DAILY_DECORS = Object.keys(DECORS).slice(0, 11);

// js/ambiance.js
var SKY_CHOICES = [
  [
    "",
    "Selon le d\xE9cor"
  ],
  [
    "dawn",
    "Aube"
  ],
  [
    "day",
    "Plein jour"
  ],
  [
    "sunset",
    "Coucher de soleil"
  ],
  [
    "night",
    "Nuit"
  ]
];
var FOG_CHOICES = [
  [
    "",
    "Selon le d\xE9cor"
  ],
  [
    "clear",
    "D\xE9gag\xE9"
  ],
  [
    "misty",
    "Brumeux"
  ],
  [
    "thick",
    "\xC9pais"
  ]
];
var MUSIC_CHOICES = [
  [
    "",
    "Chill de course"
  ],
  [
    "menu",
    "Groove du menu"
  ],
  [
    "none",
    "Aucune"
  ]
];
var SKIES = SKY_CHOICES.map(([k]) => k).filter(Boolean);
var FOGS = FOG_CHOICES.map(([k]) => k).filter(Boolean);
var MUSICS = MUSIC_CHOICES.map(([k]) => k).filter(Boolean);
var WEATHER_CHOICES = [
  [
    "",
    "Aucune"
  ],
  [
    "rain",
    "Pluie"
  ],
  [
    "snow",
    "Neige"
  ],
  [
    "embers",
    "Braises"
  ],
  [
    "dust",
    "Poussi\xE8re"
  ],
  [
    "petals",
    "P\xE9tales"
  ]
];
var CYCLE_CHOICES = [
  [
    "",
    "Heure fixe"
  ],
  [
    "slow",
    "Journ\xE9e lente (2 min)"
  ],
  [
    "fast",
    "Journ\xE9e rapide (50 s)"
  ]
];
var WEATHERS = WEATHER_CHOICES.map(([k]) => k).filter(Boolean);
var CYCLES = CYCLE_CHOICES.map(([k]) => k).filter(Boolean);
var HEXC = /^#[0-9a-f]{6}$/i;
var DEFAULT_AMBIANCE = Object.freeze({
  sky: "",
  fog: "",
  music: "",
  weather: "",
  sunAz: -1,
  tint: "",
  gtint: "",
  fogC: "",
  cycle: ""
});
var isDefaultAmbiance = (a) => !a || !a.sky && !a.fog && !a.music && !a.weather && !(a.sunAz >= 0) && !a.tint && !a.gtint && !a.fogC && !a.cycle;
function cleanAmbiance(a) {
  const o = a && typeof a === "object" ? a : {};
  const az = Number(o.sunAz);
  return {
    sky: SKIES.includes(o.sky) ? o.sky : "",
    fog: FOGS.includes(o.fog) ? o.fog : "",
    music: MUSICS.includes(o.music) ? o.music : "",
    weather: WEATHERS.includes(o.weather) ? o.weather : "",
    sunAz: Number.isFinite(az) && az >= 0 ? Math.round(Math.min(345, az) / 15) * 15 : -1,
    tint: HEXC.test(o.tint || "") ? o.tint.toLowerCase() : "",
    gtint: HEXC.test(o.gtint || "") ? o.gtint.toLowerCase() : "",
    fogC: HEXC.test(o.fogC || "") ? o.fogC.toLowerCase() : "",
    cycle: CYCLES.includes(o.cycle) ? o.cycle : ""
  };
}
function ambianceToArray(a) {
  if (isDefaultAmbiance(a)) return null;
  const base = [
    a.sky || "",
    a.fog || "",
    a.music || ""
  ];
  if (!a.weather && !(a.sunAz >= 0) && !a.tint && !a.gtint && !a.fogC && !a.cycle) return base;
  return [
    ...base,
    a.weather || "",
    a.sunAz >= 0 ? a.sunAz : -1,
    a.tint ? a.tint.slice(1) : "",
    a.gtint ? a.gtint.slice(1) : "",
    a.fogC ? a.fogC.slice(1) : "",
    a.cycle || ""
  ];
}
var ambianceFromArray = (arr) => Array.isArray(arr) ? cleanAmbiance({
  sky: arr[0],
  fog: arr[1],
  music: arr[2],
  weather: arr[3],
  sunAz: arr[4],
  tint: arr[5] ? "#" + arr[5] : "",
  gtint: arr[6] ? "#" + arr[6] : "",
  fogC: arr[7] ? "#" + arr[7] : "",
  cycle: arr[8]
}) : {
  ...DEFAULT_AMBIANCE
};

// js/scripts.js
var MAX_SCRIPTS = 16;
var SCRIPT_SOUNDS = [
  [
    "ding",
    "Ding"
  ],
  [
    "whoosh",
    "Souffle"
  ],
  [
    "horn",
    "Klaxon"
  ],
  [
    "boost",
    "Turbo"
  ],
  [
    "bounce",
    "Rebond"
  ]
];
var opts = (list, none) => list.filter(([k]) => k || none);
var SCRIPT_ACTIONS = [
  [
    "msg",
    "Afficher un message",
    null
  ],
  [
    "sky",
    "Changer le moment de la journ\xE9e",
    opts(SKY_CHOICES, true)
  ],
  [
    "weather",
    "Changer la m\xE9t\xE9o",
    opts(WEATHER_CHOICES, true)
  ],
  [
    "fog",
    "Changer la brume",
    opts(FOG_CHOICES, true)
  ],
  [
    "music",
    "Changer la musique",
    [
      [
        "",
        "Chill de course"
      ],
      [
        "menu",
        "Groove du menu"
      ],
      [
        "none",
        "Silence"
      ]
    ]
  ],
  [
    "burst",
    "Lancer un \xE9clat de couleur",
    "color"
  ],
  [
    "shake",
    "Secouer la cam\xE9ra",
    [
      [
        "1",
        "L\xE9g\xE8rement"
      ],
      [
        "2",
        "Fort"
      ]
    ]
  ],
  [
    "sound",
    "Jouer un son",
    SCRIPT_SOUNDS
  ]
];
var IDS = SCRIPT_ACTIONS.map(([id]) => id);
var choicesOf = (id) => {
  const c = SCRIPT_ACTIONS.find((a) => a[0] === id)[2];
  return Array.isArray(c) ? c.map(([k]) => k) : null;
};
var HEX2 = /^#[0-9a-f]{6}$/i;
var cell = (v) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.max(-500, Math.min(500, n)) : 0;
};
function sanitizeScript(s) {
  if (!s || typeof s !== "object" || !IDS.includes(s.a)) return null;
  const ch = choicesOf(s.a);
  let v = String(s.v == null ? "" : s.v);
  if (s.a === "msg") v = v.replace(/[^\p{L}\p{N} _'’.,!?:;()+\-×÷%/]/gu, "").trim().slice(0, 40);
  else if (s.a === "burst") v = HEX2.test(v) ? v.toLowerCase() : "#ffd23e";
  else if (!ch.includes(v)) v = ch[0] === void 0 ? "" : s.a === "shake" || s.a === "sound" ? ch[0] : "";
  if (s.a === "msg" && !v) return null;
  return {
    x: cell(s.x),
    z: cell(s.z),
    a: s.a,
    v
  };
}
var sanitizeScripts = (list) => Array.isArray(list) ? list.slice(0, MAX_SCRIPTS).map(sanitizeScript).filter(Boolean) : [];
var scriptsToArray = (list) => {
  const l = sanitizeScripts(list);
  return l.length ? l.map((s) => [
    s.x,
    s.z,
    IDS.indexOf(s.a),
    s.v
  ]) : null;
};
var scriptsFromArray = (arr) => sanitizeScripts(Array.isArray(arr) ? arr.slice(0, MAX_SCRIPTS).map((a) => Array.isArray(a) ? {
  x: a[0],
  z: a[1],
  a: IDS[a[2]],
  v: a[3]
} : null) : []);

// js/track/shared.js
var WATER_DROP = 0.35;
var boatDrop = (along) => WATER_DROP * (1 - Math.max(0, Math.min(1, along || 0)));
var COLOR_KEYS = [
  "road",
  "line",
  "rail"
];
var HEX3 = /^#[0-9a-f]{6}$/i;
var TAU2 = Math.PI * 2;
var QUARTER = Math.PI / 4;
var HALF_MILLI = 5e-4;
var milli = (v) => +v.toFixed(3) || 0;
function normalizeAngle(v) {
  if (!Number.isFinite(v)) return 0;
  let w = (v % TAU2 + TAU2) % TAU2;
  if (w > Math.PI + HALF_MILLI) w -= TAU2;
  return milli(w);
}
function normalizeRoll(v) {
  if (!Number.isFinite(v)) return 0;
  const k = (Math.round(v / QUARTER) % 8 + 8) % 8;
  return milli((k > 4 ? k - 8 : k) * QUARTER);
}
function cleanColors(c) {
  if (!c || typeof c !== "object") return null;
  const out = {};
  for (const k of COLOR_KEYS) if (typeof c[k] === "string" && HEX3.test(c[k])) out[k] = c[k].toLowerCase();
  return Object.keys(out).length ? out : null;
}
var W = {
  x: 0,
  z: 0
};
var W2 = {
  x: 0,
  z: 0
};
var MP = {};

// js/track/surfaces.js
var L = {
  lx: 0,
  lz: 0
};
var S = {};
var MO = {};
var surfaceMethods = {
  // Gravité inversée : surface « au plafond » la plus proche au-dessus de (x, y - step, z),
  // venant des pièces posées à l'envers (géométrie retournée autour de leur niveau).
  // Sans plafond, h vaut +∞ (la voiture continue de « tomber » vers le haut).
  ceilingSurfaceAt(x, y, z, out, step = 1.6, broken = null) {
    out.h = Infinity;
    out.nx = 0;
    out.ny = -1;
    out.nz = 0;
    out.tile = null;
    out.type = "none";
    out.mod = "";
    out.p = 0;
    out.lx = 0;
    out.lz = 0;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (const tile of this.tilesAt(cx, cz)) {
      if (!isCeilingFloor(tile)) continue;
      if (broken && broken.has(tile)) continue;
      toLocal(tile, x, z, L);
      sampleLocal(tile, L.lx, L.lz, S);
      if (!S.inFootprint) continue;
      if (PIECES[tile.t].kind !== "area" && Math.abs(S.d) > ROAD_HALF) continue;
      const base = baseY(tile);
      const h = 2 * base - S.h;
      if (h < y - step || h >= out.h) continue;
      out.h = h;
      rotVec(tile.r, S.nx, S.nz, W);
      out.nx = W.x;
      out.ny = -S.ny;
      out.nz = W.z;
      out.tile = tile;
      out.type = "road";
      out.mod = tile.s || "";
      out.p = tile.p || 0;
      out.lx = L.lx;
      out.lz = L.lz;
      if (tile.s === "water") out.h += WATER_DROP;
      else if (tile.s === "boat" && (PIECES[tile.t].kind === "line" || PIECES[tile.t].kind === "arc")) out.h += boatDrop(S.along);
    }
    return out;
  },
  // Surface roulable la plus haute sous (x, y + step, z). Le sol est à y = 0.
  // Les pièces mobiles (ascenseur, glissière, rotation) sont prises à leur position au chrono `time` (s) de la course : le circuit n'a
  // pas d'horloge propre, plusieurs voitures (la sienne, un fantôme, un adversaire) l'interrogent chacune à son propre chrono.
  // broken : pièces de verre déjà brisées dans CETTE course (propre à chaque voiture, voir CarPhysics) : sans collision.
  // hidden (0.9.68) : décorations cachées par la logique du circuit (un solide caché ne porte plus la voiture).
  surfaceAt(x, y, z, out, step = 1.6, broken = null, time = 0, hidden = null) {
    out.h = 0;
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
    out.tile = null;
    out.type = "ground";
    out.mod = "";
    out.p = 0;
    out.lx = 0;
    out.lz = 0;
    out.solid = null;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -Infinity;
    const cell2 = this.tilesAt(cx, cz);
    for (let i = 0; i < cell2.length; i++) {
      const tile = cell2[i];
      if (tile.mv || !isFloor(tile) || broken && broken.has(tile)) continue;
      best = this._floorTry(tile, x, z, 0, y, step, best, out);
    }
    if (this.hasMovers) {
      for (let i = 0; i < cell2.length; i++) {
        const tile = cell2[i];
        if (!tile.mv || !isFloor(tile) || broken && broken.has(tile)) continue;
        this.moverOffset(tile, time, MO);
        if (MO.a) {
          this.moverLocal(MO, x, z, W2);
          best = this._floorTry(tile, W2.x, W2.z, MO.y, y, step, best, out, MO.a);
        } else best = this._floorTry(tile, x - MO.x, z - MO.z, MO.y, y, step, best, out);
      }
    }
    if (this.hasSolids) solidFloor(this.solidIndex, x, y, z, step, best, out, hidden);
    return out;
  },
  _floorTry(tile, x, z, oy, y, step, best, out, a = 0) {
    toLocal(tile, x, z, L);
    sampleLocal(tile, L.lx, L.lz, S);
    if (!S.inFootprint) return best;
    const p = PIECES[tile.t];
    if (p.kind !== "area" && Math.abs(S.d) > ROAD_HALF) return best;
    const h = S.h + oy;
    if (h > y + step || h <= best) return best;
    out.h = h;
    rotVec(tile.r, S.nx, S.nz, W);
    out.nx = W.x;
    out.ny = S.ny;
    out.nz = W.z;
    if (a) {
      const c = dcos(a), sn = dsin(a);
      out.nx = c * W.x + sn * W.z;
      out.nz = -sn * W.x + c * W.z;
    }
    out.tile = tile;
    out.type = "road";
    let sf = tile.s, sp = tile.p;
    if (p.kind === "fork" && S.branch === 1 && tile.s2) {
      sf = tile.s2 === "-" ? "" : tile.s2;
      sp = tile.s2 === "-" ? 0 : tile.p2;
    }
    out.mod = sf || "";
    out.p = sp || 0;
    out.lx = L.lx;
    out.lz = L.lz;
    if (sf === "water") out.h -= WATER_DROP;
    else if (sf === "boat" && (p.kind === "line" || p.kind === "arc")) out.h -= boatDrop(S.along);
    return out.h;
  },
  // Pièces en mouvement : 1 = ascenseur (monte puis redescend), 2 = glissière (se décale sur son côté droit et revient),
  // 3 = rotation (tourne autour de son centre, tour complet ou va-et-vient). Vitesse et amplitude réglables (voir MOVER).
  // Le mouvement ne dépend que du chrono de la course. out : décalage (x, y, z) et vitesse (vx, vy, vz) ;
  // pour une rotation : a (angle, rad), w (vitesse angulaire, rad/s) et le pivot (cx, cz).
  moverOffset(tile, t, out) {
    const M = MOVER[tile.mv];
    const mp = moverParams(tile, MP);
    const sp = mp.speed / 100, P = M.period / Math.abs(sp), w = Math.PI * 2 / P;
    const k = (1 - dcos(w * t)) / 2, dk = dsin(w * t) * w / 2;
    out.x = 0;
    out.y = 0;
    out.z = 0;
    out.vx = 0;
    out.vy = 0;
    out.vz = 0;
    out.a = 0;
    out.w = 0;
    out.cx = 0;
    out.cz = 0;
    if (tile.mv === 1) {
      out.y = mp.amp * LEVEL_H * k;
      out.vy = mp.amp * LEVEL_H * dk;
    } else if (tile.mv === 2) {
      rotVec(tile.r, 1, 0, W2);
      out.x = W2.x * CELL * mp.amp * k;
      out.z = W2.z * CELL * mp.amp * k;
      out.vx = W2.x * CELL * mp.amp * dk;
      out.vz = W2.z * CELL * mp.amp * dk;
    } else if (tile.mv === 3) {
      const c = tileCenter(tile, W2);
      out.cx = c.x;
      out.cz = c.z;
      const sg = sp < 0 ? -1 : 1;
      if (mp.amp >= 360) {
        out.a = sg * w * t;
        out.w = sg * w;
      } else {
        const A2 = mp.amp * Math.PI / 180;
        out.a = sg * A2 * k;
        out.w = sg * A2 * dk;
      }
    }
    return out;
  },
  // Monde -> repère de la pièce mobile « au repos » (annule le décalage et la rotation) : sert à interroger sa géométrie.
  moverLocal(o, x, z, out) {
    x -= o.x;
    z -= o.z;
    if (o.a) {
      const dx = x - o.cx, dz = z - o.cz, c = dcos(o.a), s = dsin(o.a);
      x = o.cx + c * dx - s * dz;
      z = o.cz + s * dx + c * dz;
    }
    out.x = x;
    out.z = z;
    return out;
  },
  // Dessous de dalle (ou toit de tunnel) le plus bas au-dessus de yMin : sert à la caméra.
  ceilingAt(x, z, yMin) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = Infinity;
    for (const tile of this.tilesAt(cx, cz)) {
      const kind = PIECES[tile.t].kind;
      if (kind === "loop" || kind === "ribbon" || tile.v || tile.o) continue;
      toLocal(tile, x, z, L);
      sampleLocal(tile, L.lx, L.lz, S);
      if (!S.inFootprint) continue;
      if (kind !== "area" && Math.abs(S.d) > ROAD_HALF + RAIL_W + 0.5) continue;
      const under = tile.tn ? S.h + ROAD_HALF + RAIL_W + 0.9 : S.h - SLAB_T;
      if (under > yMin && under < best) best = under;
    }
    return best;
  }
};

// js/track/edit.js
var centi = (v) => +v.toFixed(2) || 0;
var milliRy = (v) => +v.toFixed(3) || 0;
function normalizeDeco(d, { exact = false } = {}) {
  if (!d || !DECO_ORDER.includes(d.k)) return null;
  const deco = {
    k: d.k,
    x: +d.x,
    y: +d.y,
    z: +d.z,
    ry: +d.ry || 0,
    s: Math.max(0.2, Math.min(20, +d.s || 1)),
    c: d.c | 0,
    u: d.u ? String(d.u).slice(0, 400) : ""
  };
  const g = Math.max(0, Math.min(63, d.g | 0));
  if (g) deco.g = g;
  if (isObstacle(deco.k)) {
    deco.ph = Math.max(0, Math.min(0.95, Math.round((+d.ph || 0) * 20) / 20));
    deco.s = Math.max(0.5, Math.min(2.5, deco.s));
  }
  if (!Number.isFinite(deco.x) || !Number.isFinite(deco.y) || !Number.isFinite(deco.z)) return null;
  const solid = isSolid(deco.k);
  if (solid) {
    deco.s = Math.max(SOLID_SCALE[0], Math.min(SOLID_SCALE[1], deco.s));
    if (!Number.isFinite(deco.ry)) return null;
  }
  if (!exact) {
    deco.x = centi(deco.x);
    deco.y = centi(deco.y);
    deco.z = centi(deco.z);
    deco.s = centi(deco.s);
    deco.ry = Number.isFinite(deco.ry) ? milliRy(deco.ry) : 0;
  }
  if (isObstacle(deco.k)) {
    const r = normalizeRoll(+d.rz);
    if (r) deco.rz = r;
  } else if (!solid) {
    for (const a of [
      "rx",
      "rz"
    ]) {
      const r = normalizeAngle(+d[a]);
      if (r) deco[a] = r;
    }
  }
  if (typeof d.cc === "string" && HEX3.test(d.cc)) deco.cc = d.cc.toLowerCase();
  if (deco.k === "custom") {
    deco.cp = sanitizeDecoParts(d.cp);
    if (!deco.cp.length) return null;
  }
  return deco;
}
var editMethods = {
  // Revêtement (avec paramètre en %). Renvoie true si quelque chose a changé.
  setSurface(tile, s, p = 0) {
    if (!surfaceAllowed(tile.t, s, tile.o)) return false;
    const S22 = SURFACES[s];
    const np = S22 && S22.def != null ? Math.max(S22.min, Math.min(S22.max, p || S22.def)) : 0;
    if (tile.s === s && (tile.p || 0) === np) return false;
    tile.s = s;
    tile.p = np;
    this.version++;
    return true;
  },
  // Bascule un drapeau (v : à l'envers, nb : sans bordures, tn : tunnel, mv : mouvement 1/2/3, cp : checkpoint 1/2, th : thème).
  toggleFlag(tile, flag, val = 1) {
    if (flag === "o") {
      const target = val | 0;
      if (target && !flagAllowed(tile.t, "o", null, target)) return false;
      const cand = {
        ...tile
      };
      if (!target || tile.o === target) {
        cand.o = 0;
        if (!target) cand.v = 0;
      } else {
        cand.o = target;
        clearConflicts(cand, "o");
      }
      return this._reshape(tile, cand);
    }
    if (!flagAllowed(tile.t, flag, tile, val)) return false;
    if (flag === "th") {
      const th = tile.th === val ? 0 : val;
      if (!THEMES.some((h) => h.id === th)) return false;
      tile.th = th;
      this.version++;
      return true;
    }
    if (flag === "eb") {
      tile.eb = tile.eb ? 0 : val & plateAllEdges(PIECES[tile.t]);
      this.version++;
      return true;
    }
    if (flag === "gs") {
      tile.gs = tile.gs === val ? 0 : val;
      this.version++;
      return true;
    }
    if (flag === "mv" || flag === "cp" || flag === "tb" || flag === "v") {
      const cand = {
        ...tile
      };
      if (flag === "mv") {
        cand.mv = tile.mv === val ? 0 : val;
        cand.ms = 0;
        cand.ma = 0;
      } else if (flag === "cp") {
        cand.cp = tile.cp === val ? 0 : val;
      } else if (flag === "tb") {
        cand.tb = tile.tb ? 0 : 1;
      } else if (tile.v) cand.v = 0;
      else {
        cand.v = 1;
        clearConflicts(cand, "v");
      }
      return this._reshape(tile, cand);
    }
    tile[flag] = tile[flag] ? 0 : 1;
    this.version++;
    return true;
  },
  // Remplace `tile` par `cand` (normalisée : options devenues impossibles retirées, revêtement incompatible effacé) si la place et les niveaux
  // le permettent ; sinon rien ne change. Même objet : la sélection de l'inspecteur reste valable.
  // Phase 8 (TECH-052) : dans l'éditeur, la garde de placement (placementGuard, js/placement.js) a aussi son mot à dire : débordement d'une pente posée au mur,
  // départ unique, niveaux de l'éditeur. Hors de l'éditeur (course, serveur) elle est absente (null) : rien ne change.
  _reshape(tile, cand) {
    const n = Track.normalize(cand);
    if (this.placementGuard && !this.placementGuard(n, tile)) return false;
    this.remove(tile);
    if (this.conflicts(n).length || !Track.inBounds(n)) {
      this._insert(tile);
      return false;
    }
    Object.assign(tile, n);
    this._insert(tile);
    return true;
  },
  // Réglage d'une pièce mobile (vitesse en %, amplitude). Change les cases / niveaux balayés : vérifie la place.
  setMover(tile, ms, ma) {
    if (!tile.mv) return false;
    const m = clampMover(tile.mv, ms === void 0 ? tile.ms : ms, ma === void 0 ? tile.ma : ma);
    if (m.ms === (tile.ms || 0) && m.ma === (tile.ma || 0)) return true;
    const cand = {
      ...tile,
      ms: m.ms,
      ma: m.ma
    };
    if (this.placementGuard && !this.placementGuard(Track.normalize(cand), tile)) return false;
    this.remove(tile);
    if (this.conflicts(cand).length || !Track.inBounds(cand)) {
      this._insert(tile);
      return false;
    }
    tile.ms = m.ms;
    tile.ma = m.ma;
    this._insert(tile);
    return true;
  },
  // Couleurs personnalisées { road, line, rail } (null / {} : couleurs d'origine).
  setColors(tile, col) {
    tile.col = cleanColors(col);
    this.version++;
    return true;
  },
  // 2e revêtement d'une bifurcation (voie déportée).
  setSurface2(tile, s, p = 0) {
    if (PIECES[tile.t].kind !== "fork") return false;
    if (s && s !== "-" && !surfaceAllowed(tile.t, s, tile.o)) return false;
    const S22 = SURFACES[s];
    const np = S22 && S22.def != null ? Math.max(S22.min, Math.min(S22.max, p || S22.def)) : 0;
    if ((tile.s2 || "") === s && (tile.p2 || 0) === np) return false;
    tile.s2 = s;
    tile.p2 = np;
    this.version++;
    return true;
  },
  // 0.9.69 : bordures d'une plaque, bord par bord (masque de bits, voir pieces.js plateEdges). Renvoie true si quelque chose a changé.
  setEdges(tile, mask) {
    const P = PIECES[tile.t];
    if (!P || P.kind !== "area") return false;
    const m = (mask | 0) & plateAllEdges(P);
    if ((tile.eb | 0) === m) return false;
    tile.eb = m;
    this.version++;
    return true;
  },
  // Ajoute une décoration, NORMALISÉE (normalizeDeco, plus haut) ; null si elle est refusée (limite de MAX_DECOS, de pièces perso, kind inconnu, position illisible).
  // exact : circuits GÉNÉRÉS seulement (circuits officiels, scriptTrack) — valeurs gardées à la précision du calcul (voir normalizeDeco).
  addDeco(d, { exact = false } = {}) {
    if (this.decos.length >= MAX_DECOS) return null;
    const deco = normalizeDeco(d, {
      exact
    });
    if (!deco) return null;
    if (deco.k === "custom" && this.decos.filter((o) => o.k === "custom").length >= MAX_CUSTOM_DECOS) return null;
    this.decos.push(deco);
    this.version++;
    return deco;
  },
  // Phase 8 (TECH-035) : LA façon de modifier une décoration posée (inspecteur, gizmo, Maj + glisser, déplacement / rotation / niveau d'une sélection, calques) : la
  // décoration modifiée est renormalisée comme à l'ajout, puis recopiée dans le MÊME objet (la sélection de l'inspecteur reste valable) ; un champ que la normalisation
  // retire (inclinaison d'un solide, roulis nul, couleur libre effacée…) disparaît. Faux si la décoration modifiée serait refusée (position illisible…) : rien ne change.
  // Avant, ces chemins écrivaient les valeurs brutes (d.rx = …) : l'instantané d'historique les gardait, la restauration les normalisait ; après annuler / rétablir le
  // circuit n'égalait plus l'instantané (pas fantôme, pile « rétablir » effacée, circuit enregistré « modifié »), et un solide incliné l'était dans l'éditeur seulement.
  setDeco(d, patch) {
    const n = normalizeDeco({
      ...d,
      ...patch
    });
    if (!n) return false;
    if (JSON.stringify(n) === JSON.stringify(d)) return true;
    for (const k of Object.keys(d)) if (!(k in n)) delete d[k];
    Object.assign(d, n);
    this.version++;
    return true;
  },
  removeDeco(d) {
    const i = this.decos.indexOf(d);
    if (i < 0) return;
    this.decos.splice(i, 1);
    this.version++;
  }
};

// js/sim/logic.js
var LOGIC_MAX = {
  rules: 32,
  conds: 8,
  acts: 8,
  vars: 4
};
var LOGIC_EVENTS = [
  "start",
  "cp",
  "lap",
  "time",
  "zone",
  "veh"
];
var LOGIC_CONDS = [
  "cps",
  "lap",
  "var",
  "veh",
  "shown",
  "hidden"
];
var LOGIC_ACTS = [
  "show",
  "hide",
  "toggle",
  "grav",
  "var",
  "fx"
];
var LOGIC_OPS = [
  "==",
  "!=",
  ">=",
  "<=",
  ">",
  "<"
];
var VEHS = [
  "car",
  "moto",
  "boat",
  "glider"
];
var int = (v, lo, hi) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
};
var grp = (v) => int(v, 1, 63);
function cleanEvent(o) {
  if (!Array.isArray(o) || !LOGIC_EVENTS.includes(o[0])) return null;
  switch (o[0]) {
    case "start":
      return [
        "start"
      ];
    case "cp":
      return [
        "cp",
        int(o[1], 0, 999)
      ];
    case "lap":
      return [
        "lap",
        int(o[1], 1, 99)
      ];
    case "time":
      return [
        "time",
        int(o[1], 1, 120 * 900)
      ];
    case "zone":
      return [
        "zone",
        grp(o[1])
      ];
    case "veh":
      return VEHS.includes(o[1]) ? [
        "veh",
        o[1]
      ] : null;
    default:
      return null;
  }
}
function cleanCond(c) {
  if (!Array.isArray(c) || !LOGIC_CONDS.includes(c[0])) return null;
  const op = (x) => LOGIC_OPS.includes(x) ? x : "==";
  switch (c[0]) {
    case "cps":
      return [
        "cps",
        op(c[1]),
        int(c[2], 0, 999)
      ];
    case "lap":
      return [
        "lap",
        op(c[1]),
        int(c[2], 1, 99)
      ];
    case "var":
      return [
        "var",
        int(c[1], 0, LOGIC_MAX.vars - 1),
        op(c[2]),
        int(c[3], -999, 999)
      ];
    case "veh":
      return VEHS.includes(c[1]) ? [
        "veh",
        c[1]
      ] : null;
    case "shown":
    case "hidden":
      return [
        c[0],
        grp(c[1])
      ];
    default:
      return null;
  }
}
function cleanAct(a) {
  if (!Array.isArray(a) || !LOGIC_ACTS.includes(a[0])) return null;
  switch (a[0]) {
    case "show":
    case "hide":
    case "toggle":
      return [
        a[0],
        grp(a[1])
      ];
    case "grav":
      return [
        "grav",
        int(a[1], 15, 250)
      ];
    case "var":
      return [
        "var",
        int(a[1], 0, LOGIC_MAX.vars - 1),
        [
          "=",
          "+",
          "-"
        ].includes(a[2]) ? a[2] : "=",
        int(a[3], -999, 999)
      ];
    case "fx": {
      const s = sanitizeScript({
        x: 0,
        z: 0,
        a: a[1],
        v: a[2]
      });
      return s ? [
        "fx",
        s.a,
        s.v
      ] : null;
    }
    default:
      return null;
  }
}
function sanitizeLogic(lg) {
  if (!lg || typeof lg !== "object" || !Array.isArray(lg.rules)) return null;
  const rules = [];
  for (const r of lg.rules.slice(0, LOGIC_MAX.rules)) {
    if (!r || typeof r !== "object") continue;
    const on = cleanEvent(r.on);
    const acts = (Array.isArray(r.do) ? r.do : []).slice(0, LOGIC_MAX.acts).map(cleanAct).filter(Boolean);
    if (!on || !acts.length) continue;
    const conds = (Array.isArray(r.if) ? r.if : []).slice(0, LOGIC_MAX.conds).map(cleanCond).filter(Boolean);
    rules.push({
      on,
      if: conds,
      do: acts,
      once: !!r.once
    });
  }
  if (!rules.length) return null;
  const off = [
    ...new Set((Array.isArray(lg.off) ? lg.off : []).map(grp))
  ].sort((a, b) => a - b);
  return {
    v: 1,
    off,
    vars: int(lg.vars, 0, LOGIC_MAX.vars),
    rules
  };
}
var logicToArray = (lg) => {
  const L4 = sanitizeLogic(lg);
  return L4 ? [
    L4.off,
    L4.vars,
    L4.rules.map((r) => [
      r.on,
      r.if,
      r.do,
      r.once ? 1 : 0
    ])
  ] : null;
};
var logicFromArray = (a) => Array.isArray(a) ? sanitizeLogic({
  off: a[0],
  vars: a[1],
  rules: (Array.isArray(a[2]) ? a[2] : []).map((r) => Array.isArray(r) ? {
    on: r[0],
    if: r[1],
    do: r[2],
    once: !!r[3]
  } : null)
}) : null;
var logicSig = (lg) => {
  const a = logicToArray(lg);
  return a ? JSON.stringify(a) : "";
};
var cmp = (a, op, b) => op === "==" ? a === b : op === "!=" ? a !== b : op === ">=" ? a >= b : op === "<=" ? a <= b : op === ">" ? a > b : a < b;
function createLogic(track, phys, race) {
  const L4 = sanitizeLogic(track.lg);
  if (!L4) return null;
  const tilesOf = /* @__PURE__ */ new Map(), decosOf = /* @__PURE__ */ new Map();
  for (const t of track.tiles) if (t.g) {
    if (!tilesOf.has(t.g)) tilesOf.set(t.g, []);
    tilesOf.get(t.g).push(t);
  }
  for (const d of track.decos) if (d.g) {
    if (!decosOf.has(d.g)) decosOf.set(d.g, []);
    decosOf.get(d.g).push(d);
  }
  const hiddenTiles = /* @__PURE__ */ new Set(), hiddenDecos = /* @__PURE__ */ new Set();
  const st = {
    hidden: /* @__PURE__ */ new Set(),
    vars: new Int16Array(LOGIC_MAX.vars),
    fired: new Uint8Array(L4.rules.length),
    zone: 0,
    veh: "",
    started: false,
    ver: 0,
    tDone: 0
  };
  let catchUp = false;
  const fx = [];
  const log = [];
  let debug = false;
  const apply = () => {
    hiddenTiles.clear();
    hiddenDecos.clear();
    for (const g of st.hidden) {
      for (const t of tilesOf.get(g) || []) hiddenTiles.add(t);
      for (const d of decosOf.get(g) || []) hiddenDecos.add(d);
    }
    st.ver++;
  };
  phys.setLogicExclusion(hiddenTiles, hiddenDecos);
  race.excluded = hiddenTiles;
  const condOk = (c) => {
    switch (c[0]) {
      case "cps":
        return cmp(race.splits.length, c[1], c[2]);
      case "lap":
        return cmp(race.lap, c[1], c[2]);
      case "var":
        return cmp(st.vars[c[1]], c[2], c[3]);
      case "veh":
        return phys.vehicle === c[1];
      case "shown":
        return !st.hidden.has(c[1]);
      case "hidden":
        return st.hidden.has(c[1]);
      default:
        return false;
    }
  };
  const run = (r, i) => {
    if (r.once && st.fired[i]) return;
    for (const c of r.if) if (!condOk(c)) return;
    st.fired[i] = 1;
    if (debug && log.length < 32) log.push(i);
    let vis = false;
    for (const a of r.do) {
      switch (a[0]) {
        case "show":
          if (st.hidden.delete(a[1])) vis = true;
          break;
        case "hide":
          if (!st.hidden.has(a[1])) {
            st.hidden.add(a[1]);
            vis = true;
          }
          break;
        case "toggle":
          if (!st.hidden.delete(a[1])) st.hidden.add(a[1]);
          vis = true;
          break;
        case "grav":
          phys.gravMul = a[1] / 100;
          break;
        case "var": {
          const v = a[2] === "=" ? a[3] : a[2] === "+" ? st.vars[a[1]] + a[3] : st.vars[a[1]] - a[3];
          st.vars[a[1]] = Math.max(-999, Math.min(999, v));
          break;
        }
        case "fx":
          if (fx.length < 64) fx.push({
            a: a[1],
            v: a[2]
          });
          break;
        // (seule la course en direct les lit : fantômes et serveur les laissent)
        default:
          break;
      }
    }
    if (vis) apply();
  };
  const fire = (kind, test) => {
    L4.rules.forEach((r, i) => {
      if (r.on[0] === kind && test(r.on)) run(r, i);
    });
  };
  const fireTime = () => {
    if (!catchUp) {
      fire("time", (on) => on[1] === race.steps);
      return;
    }
    catchUp = false;
    const from = st.tDone, due = [];
    L4.rules.forEach((r, i) => {
      if (r.on[0] === "time" && r.on[1] > from && r.on[1] <= race.steps) due.push(i);
    });
    due.sort((a, b) => L4.rules[a].on[1] - L4.rules[b].on[1] || a - b);
    for (const i of due) run(L4.rules[i], i);
  };
  return {
    logic: L4,
    state: st,
    fx,
    log,
    hiddenTiles,
    hiddenDecos,
    setDebug(v) {
      debug = !!v;
    },
    reset() {
      st.hidden = new Set(L4.off);
      st.vars.fill(0);
      st.fired.fill(0);
      st.zone = 0;
      st.veh = "";
      st.started = false;
      st.tDone = 0;
      fx.length = 0;
      log.length = 0;
      catchUp = false;
      apply();
    },
    snapshot() {
      return {
        hidden: [
          ...st.hidden
        ],
        vars: [
          ...st.vars
        ],
        fired: [
          ...st.fired
        ],
        zone: st.zone,
        veh: st.veh,
        started: st.started,
        tDone: st.tDone
      };
    },
    restore(s) {
      st.hidden = new Set(s.hidden);
      st.vars.set(s.vars);
      st.fired.set(s.fired);
      st.zone = s.zone;
      st.veh = s.veh;
      st.started = s.started;
      st.tDone = s.tDone | 0;
      catchUp = false;
      apply();
    },
    // Retour au checkpoint avec chrono conservé (Simulation.rewind, keepClock), juste après restore : au prochain pas, les règles « temps » dont l'échéance
    // est tombée depuis l'instantané sont rejouées (voir l'en-tête). Sans effet en solo (le chrono revient avec l'instantané : rien n'est jamais appelé).
    catchUp() {
      catchUp = true;
    },
    // Après les règles de course d'un pas (Simulation.score) : ev = l'évènement de course de ce pas (checkpoint, tour, arrivée) ou null.
    onStep(ev) {
      if (race.finished && !(ev && ev.type === "finish")) return;
      if (!st.started) {
        st.started = true;
        st.veh = phys.vehicle;
        fire("start", () => true);
      }
      if (ev && ev.type === "checkpoint") fire("cp", (on) => on[1] === 0 || on[1] === ev.index);
      if (ev && ev.type === "lap") fire("lap", (on) => on[1] === race.lap);
      fireTime();
      st.tDone = race.steps;
      const zt = phys.rib ? phys.rib.tile : phys.surfTile;
      const z = zt && zt.g ? zt.g : 0;
      if (z !== st.zone) {
        st.zone = z;
        if (z) fire("zone", (on) => on[1] === z);
      }
      if (phys.vehicle !== st.veh) {
        st.veh = phys.vehicle;
        fire("veh", (on) => on[1] === st.veh);
      }
    }
  };
}

// js/mathutil.js
var clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// js/physics/specs.js
var CAR = {
  accel: SURF_PHYS.engineAccel,
  maxSpeed: SURF_PHYS.maxSpeed,
  boostSpeed: SURF_PHYS.boostSpeed,
  boostAccel: SURF_PHYS.boostAccel,
  boostTime: SURF_PHYS.boostTime,
  brake: 52,
  brakeV: 0.5,
  reverseAccel: 8,
  reverseMax: 15,
  roll: 0,
  drag: 0,
  // Châssis (modèle bicyclette)
  a: 1.35,
  b: 1.4,
  yawK: 1.9,
  corner: 500,
  // de son braquage (référence : dérive du châssis de 1° à 200 km/h, rayon = empattement / angle)
  latGrip: 80,
  frontShare: 0.42,
  // Braquage maxi des roues (PHYS_VER 36, loi MESURÉE) : min(steerMax, steerC · v^−steerN), v en m/s. 23,5° jusqu'à 47 km/h, 7,0° à
  // 100 km/h, 2,7° à 200, 1,4° à 290 : c’est l’angle permis qui limite le virage, pas l’adhérence (accélération latérale ≈ 35 m/s² à 100 km/h, 56 à 290).
  steerMax: 0.41,
  steerC: 22.93,
  steerN: 1.566,
  driftGrip: 0.5,
  driftRear: 0.6,
  autoCounter: 1,
  // de l'essieu avant ; le volant ajoute son angle permis par-dessus (remplace driftSteer, le braquage en plus qu'il fallait doser)
  driftMin: 12,
  driftBrake: 0.9,
  brakeCorner: 0.65,
  driftAngle: 0.22,
  driftAssist: 30,
  driftAssistMax: 14,
  driftBuild: 8,
  driftHold: 1,
  driftHoldGas: 0.55,
  driftOut: 2.2,
  driftCounter: 3,
  yawDamp: 0.6,
  steerIn: 10,
  steerOut: 10,
  gravity: SURF_PHYS.gravity,
  snap: 0.7,
  step: 1.6,
  magnetRange: 4,
  magnetAcc: 80,
  launch: 0.6,
  // PHYS_VER 37 (mesuré) : en l'air, RIEN ne redresse la voiture : la rotation acquise au décollage est gardée tout le vol. L'aérofrein (le frein, seul ou
  // avec les gaz) l'amortit (mesure de référence : tangage 28 → 7 °/s en 1,6 s) : freiner au bon moment pour arriver à plat (ou à la pente de la réception) fait
  // gagner des dixièmes. Depuis la 0.12.3, les pédales et le volant agissent aussi un peu (voir airLean, airYaw). Avant (PHYS_VER 36) : un ressort d'assiette
  // rapprochait l'assiette de la trajectoire (15 %) puis, près du sol, de la pente de la route (35 %) : la voiture se posait d'elle-même, le frein ne servait presque à rien.
  airBrake: 1,
  airSpin: 0.1,
  // Bascule aux pédales en l'air (0.12.3, PHYS_VER 38 ; avant : 0,5 °/s², imperceptible) : tant qu'on appuie, la voiture penche vers un angle BORNÉ (gaz : le nez
  // descend ; frein : il remonte, en plus de l'aérofrein) ; relâcher la ramène doucement. La bascule s'ajoute à la rotation gardée du décollage sans jamais dépasser
  // ±airLean : impossible de faire un tour complet aux pédales. Elle compte à la réception, comme l'assiette (petit contrôle pour se poser à la pente de la route).
  airLean: 0.38,
  airLeanT: 0.45,
  airLeanBackT: 0.7,
  // Volant en l'air (0.12.3) : une rotation douce, comme le vent sur une voile, qui s'arrête quand on lâche le volant (la rotation du décollage, elle, reste gardée).
  airYaw: 0.45,
  airYawT: 0.35,
  // Bascule au décollage : quand la route s'arrête sous la voiture, l'avant n'est plus porté alors que l'arrière l'est encore : la voiture part en piqué. Mesure de référence (bord
  // de route plat) : 65 °/s à 39 km/h, 38 °/s à 78 km/h, 26 °/s à 140 km/h, 16 °/s à 225 km/h, soit airTip / (v + airTipV0) rad/s.
  airTip: 18.4,
  airTipV0: 5.5,
  landOk: 0.38,
  // Mini-turbo (phase 2) : une glisse CONTRÔLÉE se charge ; la récompense dépend de sa durée (et un peu de son angle, plafonné). Avant : +6 / +16 km/h pour 100 km/h perdus.
  mtTime1: 0.45,
  mtTime2: 0.85,
  mtAngleMin: 0.06,
  mtAngleMax: 0.8,
  mtAngleRef: 0.17,
  mtF1: 0.9,
  mtT1: 0.8,
  mtF2: 1,
  mtT2: 1.3,
  // Transfert de charge (phase 2) : un coup de volant brusque, un freinage ou une accélération déplacent l'appui et font varier l'adhérence de l'arrière.
  xferRate: 9,
  xferOut: 3.5,
  xferRear: 0.25,
  xferAx: 40,
  xferLong: 0.05,
  flipKick: 7,
  lipHopMin: 2,
  lipHopMax: 4,
  lipHopK: 600,
  bounce: SURF_PHYS.bounce,
  wind: SURF_PHYS.wind,
  spring: SURF_PHYS.spring,
  springHop: 11,
  cutTime: 1,
  shockE: 0.5,
  shockKick: 6,
  // 0.9.4 : un mur se paie. Choc = rebond + perte de vitesse proportionnelle à l'impact + coup de volant forcé + moteur et adhérence
  // réduits un instant (la voiture « encaisse »), et frottement continu tant qu'on racle.
  // Phase 2 (PHYS_VER 35) : le contact d'un mur est une RÉPONSE À UN IMPACT, proportionnelle à la composante normale de la vitesse (ap = vitesse d'approche, m/s), et non plus une perte
  // globale de vitesse doublée d'un frottement continu de 2 /s (un frôlement de 2° à 200 km/h passait à 51 km/h en 0,5 s puis restait collé à 23 km/h : mesuré, docs/AUDIT-PHASE2-PHYSIQUE.md).
  //   frôlement  (ap < 4 m/s)   : rebond sur la composante normale + frottement de Coulomb sur la tangente ; ni rotation ni encaissement ; l'élan est conservé
  //   modéré     (4 à 12 m/s)   : en plus une rotation et un encaissement croissants (la voiture se récupère)
  //   violent    (> 12 m/s)     : en plus une perte de vitesse globale croissante, plafonnée
  wallE: 0,
  wallRest: 2,
  wallMu: 0.7,
  wallScrape: 0.12,
  wallYaw: 0.25,
  wallYawMax: 1.2,
  wallHardFrom: 12,
  wallHardK: 0.016,
  wallHardMax: 0,
  wallSpinFrom: 6,
  wallSpin: 0.1,
  wallSpinMax: 0,
  wallStunFrom: 4,
  wallStun: 0.035,
  wallStunMax: 0,
  stuckAfter: 0.35,
  stuckPivot: 1.2,
  wallFresh: 0.12,
  wallFreshSpeed: 8,
  scrubAngle: 0.4,
  scrubSpeed: 8,
  scrubShare: 0.6,
  crawlSpeed: 3,
  crawlAccel: 3,
  touchMemory: 0.2,
  stuckAlign: 1.4,
  stunTraction: 0.5,
  stunGrip: 0.75,
  radius: 1,
  probe: 1.25,
  height: 1.3
};
var MOTO = {
  ...CAR,
  accel: SURF_PHYS.engineAccel * (10 / 11),
  maxSpeed: SURF_PHYS.maxSpeed * (90 / 95),
  brake: 44,
  brakeV: 0.42,
  a: 1.15,
  b: 1.2,
  yawK: 1.25,
  latGrip: 78,
  frontShare: 0.45,
  steerMax: 0.47,
  steerC: 29.1,
  driftRear: 0.76,
  steerIn: 11,
  steerOut: 11
};
var BOAT = {
  ...CAR,
  accel: SURF_PHYS.engineAccel * (8 / 11),
  maxSpeed: SURF_PHYS.maxSpeed * (85 / 95),
  brake: 32,
  brakeV: 0.3,
  latGrip: 58,
  frontShare: 0.41,
  steerMax: 0.35,
  steerC: 21.2,
  yawK: 2.1,
  yawDamp: 0.9,
  driftRear: 0.7
};
var GLIDER = {
  ...CAR,
  accel: SURF_PHYS.engineAccel * (8 / 11),
  maxSpeed: SURF_PHYS.maxSpeed * (90 / 95)
};
var SPECS = {
  car: CAR,
  moto: MOTO,
  boat: BOAT,
  glider: GLIDER
};
function steerLimitSpeed(K3, r, g = 1) {
  const need = (K3.a + K3.b) / Math.max(1, r);
  if (need >= K3.steerMax) return 1;
  return dpow(K3.steerC * g / need, 1 / K3.steerN);
}
var GLIDE = {
  lift: 0.021,
  liftMaxG: 1.6,
  drag: 9e-4,
  induced: 0.03,
  trim: 0.08,
  up: 0.34,
  down: -0.16,
  turn: 1.7,
  turnSpeed: 9,
  turnRamp: 7
};
var SIDE_AERO = 0.03;
var SIDE_DROP = 0.5;
var SIDE_MIN_SPEED = 30;
var SIDE_GRACE = 0.3;
var COEF = {
  grip: 1,
  traction: 1,
  vmaxK: 1,
  extraDrag: 0,
  rearK: 1
};
function surfaceCoeffs(mod, f, out = COEF) {
  out.grip = 1;
  out.traction = 1;
  out.vmaxK = 1;
  out.extraDrag = 0;
  out.rearK = 1;
  switch (mod) {
    case "ice":
      out.grip = clamp(0.2 / f, 0.05, 0.85);
      out.traction = 0.45;
      break;
    case "magnet":
      out.grip = 1.6;
      break;
    // Dérive : l'arrière n'accroche presque plus (l'avant, si) : au moindre coup de volant la voiture part en glisse.
    // PHYS_VER 36 : 0,95 − 0,42·f -> 0,85 − 0,5·f (borné 0,12-0,75) : le braquage borné selon la vitesse ne demande plus assez à l'arrière pour le faire décrocher ;
    // à 100 % l'arrière tient 35 % de son adhérence et la voiture repart en glisse au volant, comme avant.
    case "drift":
      out.rearK = clamp(0.85 - 0.5 * f, 0.12, 0.75);
      break;
    case "slow":
      out.extraDrag = SURF_PHYS.engineAccel * f;
      break;
    // résistance = poussée du moteur à 100 % (PHYS_VER 36 : 14 -> 16, la poussée)
    // Poudreuse : on s'enfonce un peu, l'adhérence est molle et le moteur patine.
    case "powder":
      out.grip = clamp(0.62 / Math.sqrt(f), 0.3, 0.9);
      out.traction = 0.75;
      out.vmaxK = clamp(1 - 0.28 * f, 0.4, 1);
      out.extraDrag = 2.5 * f;
      break;
    default:
      break;
  }
  return out;
}

// js/physics/profiles.js
var PROFILE_IDS = [
  "arcade",
  "sim"
];
var MUL = {
  arcade: {
    latGrip: 1.15,
    yawDamp: 1.45,
    steerOut: 1.3,
    brake: 1.08,
    brakeV: 1.08,
    corner: 1.1,
    steerC: 1.1
  },
  sim: {
    latGrip: 0.93,
    yawDamp: 0.75,
    corner: 0.82,
    brake: 0.9,
    brakeV: 0.9,
    steerC: 0.9
  }
};
var REAR = {
  arcade: (r) => Math.min(0.92, r + 0.12),
  sim: (r) => r
};
var cache2 = /* @__PURE__ */ new Map();
function specsOf(profile) {
  if (!MUL[profile]) return null;
  if (cache2.has(profile)) return cache2.get(profile);
  const out = {};
  for (const [veh, K3] of Object.entries(SPECS)) {
    const k = {
      ...K3
    };
    for (const [f, m] of Object.entries(MUL[profile])) k[f] = K3[f] * m;
    k.driftRear = REAR[profile](K3.driftRear);
    out[veh] = Object.freeze(k);
  }
  cache2.set(profile, Object.freeze(out));
  return cache2.get(profile);
}
var v2Of = (track) => !!track && (track.vm === 2 || track.pm === "sim");

// js/track.js
var MAX_CELL = 4e3;
var MAX_GROUP = 63;
var EMPTY = Object.freeze([]);
var key = (x, z) => x + 4096 << 13 | z + 4096;
var clampInt = (v, lo, hi, fallback) => Math.max(lo, Math.min(hi, Math.round(+v || fallback)));
var RULES = [
  {
    key: "offroad",
    def: 0,
    clean: (v) => v ? 1 : 0,
    code: "or",
    sig: (v) => v ? "#O" : ""
  },
  {
    key: "v0",
    def: 0,
    clean: (v) => clampInt(v, 0, 300, 0),
    code: "v0",
    sig: (v) => v ? "#V" + v : ""
  },
  {
    key: "g0",
    def: 100,
    clean: (v) => clampInt(v, 15, 250, 100),
    code: "g0",
    sig: (v) => v !== 100 ? "#G" + v : ""
  },
  {
    key: "veh0",
    def: "car",
    clean: (v) => VEHICLES.includes(v) ? v : "car",
    code: "ve",
    sig: (v) => v !== "car" ? "#E" + v : ""
  },
  {
    key: "flip0",
    def: false,
    clean: (v) => !!v,
    code: "ig",
    sig: (v) => v ? "#I" : "",
    v4: true
  },
  // Paramètres de simulation (Trackigami Evolution, E8 ; sim/params.js) : à leur valeur par défaut, rien ne change (ni la course, ni la signature, ni le code).
  {
    key: "grip",
    def: 100,
    clean: (v) => clampInt(v, 25, 150, 100),
    code: "gp",
    sig: (v) => v !== 100 ? "#P" + v : "",
    v4: true
  },
  {
    key: "wind",
    def: 0,
    clean: (v) => clampInt(v, 0, 100, 0),
    code: "wd",
    sig: (v) => v ? "#W" + v : "",
    v4: true
  },
  {
    key: "windDir",
    def: 0,
    clean: (v) => (Math.round((+v || 0) / 15) * 15 % 360 + 360) % 360,
    code: "wa",
    sig: (v) => v ? "#A" + v : "",
    v4: true
  },
  // Environnements déterministes (Trackigami Evolution, E19 ; sim/env.js) : absents par défaut, ils n'entrent ni dans la course, ni dans la signature.
  {
    key: "rain",
    def: 0,
    clean: (v) => clampInt(v, 0, 100, 0),
    code: "rn",
    sig: (v) => v ? "#R" + v : "",
    v4: true
  },
  {
    key: "frost",
    def: 0,
    clean: (v) => clampInt(v, 0, 100, 0),
    code: "fr",
    sig: (v) => v ? "#F" + v : "",
    v4: true
  },
  {
    key: "gust",
    def: 0,
    clean: (v) => clampInt(v, 0, 100, 0),
    code: "gu",
    sig: (v) => v ? "#U" + v : "",
    v4: true
  },
  {
    key: "envSeed",
    def: 0,
    clean: (v) => clampInt(v, 0, 999, 0),
    code: "es",
    sig: (v) => v ? "#S" + v : "",
    v4: true
  },
  {
    key: "envVary",
    def: false,
    clean: (v) => !!v,
    code: "ev",
    sig: (v) => v ? "#Y" : "",
    v4: true
  },
  // Véhicules v2 et profils physiques (Trackigami Evolution, E20 ; physics/profiles.js, physics/vehicles/) : absents par défaut, rien ne change.
  {
    key: "vm",
    def: 1,
    clean: (v) => +v === 2 ? 2 : 1,
    code: "vm",
    sig: (v) => v === 2 ? "#M2" : "",
    v4: true
  },
  {
    key: "pm",
    def: "",
    clean: (v) => PROFILE_IDS.includes(v) ? v : "",
    code: "pm",
    sig: (v) => v ? "#Q" + v : "",
    v4: true
  }
];
var Track = class _Track {
  constructor(name = "Nouveau circuit", tiles = []) {
    this.name = name;
    this.author = "";
    this.decor = DEFAULT_DECOR;
    this.tiles = [];
    this.decos = [];
    this.index = /* @__PURE__ */ new Map();
    this.version = 0;
    this.laps = 1;
    this.desc = "";
    this.scripts = [];
    this.ambiance = {
      ...DEFAULT_AMBIANCE
    };
    this.groups = {};
    this.lg = null;
    this.resetRules();
    this.vt = 0;
    this.vh = "";
    this.placementGuard = null;
    for (const t of tiles) this.add(t);
  }
  static cellsOf(t) {
    const s = PIECES[t.t].size;
    const out = [];
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) out.push([
      t.x + i,
      t.z + j
    ]);
    if (t.mv === 2) {
      rotVec(t.r, 1, 0, W2);
      const n = Math.max(1, Math.ceil(moverParams(t, MP).amp / s - 1e-9));
      for (let k = 1; k <= n; k++) {
        const dx = Math.round(W2.x) * s * k, dz = Math.round(W2.z) * s * k;
        for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) out.push([
          t.x + i + dx,
          t.z + j + dz
        ]);
      }
    }
    if (t.mv === 3) {
      for (let i = -1; i <= s; i++) for (let j = -1; j <= s; j++) if (i < 0 || j < 0 || i >= s || j >= s) out.push([
        t.x + i,
        t.z + j
      ]);
    }
    return out;
  }
  // Plage de niveaux occupée (inclusive). Portiques et loopings réservent de la hauteur.
  // 0.9.3 : `rise` est signé (une pente descendante occupe les niveaux en dessous de son niveau d'entrée) ; une route sur un mur
  // (orientation o) réserve 2 niveaux au-dessus et au-dessous (le plan vertical mesure 18 m de haut, centré sur l'axe de la route).
  static range(t) {
    const p = PIECES[t.t];
    const up = Math.max(0, p.rise || 0), down = Math.min(0, p.rise || 0);
    let h = up + Math.max(p.clearance || 0, t.cp === 2 || t.tb ? 2 : t.cp === 1 ? 1 : 0, t.o ? 2 : 0);
    let below = Math.max(p.below || 0, t.o ? 2 : 0);
    if (t.o && p.rollable) {
      const [lo, hi] = rollLevels(t);
      below = Math.max(below, lo);
      h = Math.max(h, hi);
    }
    if (t.v) return [
      t.l - h,
      t.l - down + below
    ];
    return [
      t.l + down - below,
      t.l + h + (t.mv === 1 ? Math.ceil(moverParams(t, MP).amp) : 0)
    ];
  }
  // Convertit une pièce (éventuellement au format v1.0 / v1.1) en pièce v1.2 / Phase 2.
  // Champs optionnels de la Phase 2 : cp (checkpoint 1 portique / 2 anneau), th (thème), ms / ma (vitesse et amplitude du
  // mouvement, 0 = valeur par défaut), col (couleurs personnalisées), s2 / p2 (2e revêtement d'une bifurcation).
  static normalize(t) {
    let type = t.t, s = SURFACE_ALIAS[t.s] || t.s || "";
    if (LEGACY_SURFACE[type]) {
      s = LEGACY_SURFACE[type];
      type = "straight";
    }
    if (LEGACY_PIECE[type]) type = LEGACY_PIECE[type];
    let ori = t.o | 0;
    const lg = LEGACY_TILE[type];
    if (lg) {
      type = lg.t;
      if (lg.o) ori = lg.o;
    }
    if (!PIECES[type]) throw new Error("Pi\xE8ce inconnue : " + type);
    const cell2 = (v) => Math.max(-MAX_CELL, Math.min(MAX_CELL, v | 0));
    const tile = {
      t: type,
      x: cell2(t.x),
      z: cell2(t.z),
      l: Math.max(0, Math.min(MAX_LEVEL, Math.round((+t.l || 0) * 2) / 2)),
      r: t.r & 3,
      s: "",
      p: 0,
      v: 0,
      o: 0,
      nb: 0,
      tn: 0,
      mv: 0,
      cp: 0,
      tb: 0,
      th: 0,
      ms: 0,
      ma: 0,
      col: null,
      s2: "",
      p2: 0,
      gs: 0,
      eb: 0,
      g: Math.max(0, Math.min(MAX_GROUP, t.g | 0))
    };
    tile.v = t.v && flagAllowed(type, "v") ? 1 : 0;
    tile.o = ori >= 1 && ori <= MAX_O && !tile.v && flagAllowed(type, "o", tile, ori) ? ori : 0;
    tile.nb = PIECES[type].noRails || t.nb && flagAllowed(type, "nb") ? 1 : 0;
    tile.tn = t.tn && flagAllowed(type, "tn", tile) ? 1 : 0;
    tile.mv = t.mv && flagAllowed(type, "mv", tile) ? (t.mv | 0) & 3 : 0;
    if (tile.mv) {
      const m = clampMover(tile.mv, t.ms, t.ma);
      tile.ms = m.ms;
      tile.ma = m.ma;
    }
    tile.cp = t.cp && flagAllowed(type, "cp", tile, t.cp | 0) ? t.cp | 0 : 0;
    tile.tb = t.tb && flagAllowed(type, "tb", tile) ? 1 : 0;
    tile.th = THEMES.some((h) => h.id === (t.th | 0)) && flagAllowed(type, "th") ? t.th | 0 : 0;
    tile.gs = (t.gs | 0) > 0 && flagAllowed(type, "gs", tile, t.gs | 0) ? t.gs | 0 : 0;
    tile.eb = (t.eb | 0) > 0 && flagAllowed(type, "eb", tile, t.eb | 0) ? (t.eb | 0) & plateAllEdges(PIECES[type]) : 0;
    tile.col = cleanColors(t.col);
    if (surfaceAllowed(type, s, tile.o)) {
      tile.s = s;
      const S22 = SURFACES[s];
      if (S22 && S22.def != null) tile.p = Math.max(S22.min, Math.min(S22.max, +t.p || S22.def));
    }
    if (PIECES[type].kind === "fork" && t.s2 && (t.s2 === "-" || surfaceAllowed(type, t.s2, tile.o))) {
      tile.s2 = t.s2 === "-" ? "-" : SURFACE_ALIAS[t.s2] || t.s2;
      const S32 = SURFACES[tile.s2];
      if (S32 && S32.def != null) tile.p2 = Math.max(S32.min, Math.min(S32.max, +t.p2 || S32.def));
    }
    return tile;
  }
  tilesAt(x, z) {
    return this.index.get(key(x, z)) || EMPTY;
  }
  // Une pièce (notamment à l'envers) ne doit pas descendre sous le sol ni dépasser le plafond.
  static inBounds(t) {
    const [lo, hi] = _Track.range(t);
    return lo >= (t.v ? 1 : 0) && hi <= MAX_LEVEL + 6;
  }
  // Pose permise DANS L'ÉDITEUR (0.12.2) : dans les niveaux, et sans que la chaussée passe sous le terrain (la vrille, le tire-bouchon, les loopings
  // double et triple plongent sous leur niveau). Les circuits générés (défis du jour, circuits intégrés) gardent la règle d'avant (inBounds) :
  // ils doivent se reconstruire à l'identique ; une pièce enterrée d'un ancien circuit est montrée dans une fosse (scenery/pits.js).
  static placeable(t) {
    return _Track.inBounds(t) && (t.v || t.o || t.l >= minGroundLevel(t.t));
  }
  // Pièces gênées par t. Phase 3 : un anneau flottant (pièce « anneau » : turbo ou ancien checkpoint aérien) peut être posé
  // sur des cases déjà occupées par une autre pièce, et inversement ; deux anneaux ne se superposent pas.
  conflicts(t) {
    const [lo, hi] = _Track.range(t);
    const ring = PIECES[t.t].kind === "ring";
    const set = /* @__PURE__ */ new Set();
    for (const [x, z] of _Track.cellsOf(t)) {
      for (const o of this.tilesAt(x, z)) {
        if (o === t) continue;
        if ((ring || PIECES[o.t].kind === "ring") && !(ring && PIECES[o.t].kind === "ring")) continue;
        const [a, b] = _Track.range(o);
        if (a <= hi && lo <= b) set.add(o);
      }
    }
    return [
      ...set
    ];
  }
  add(t) {
    return this._insert(_Track.normalize(t));
  }
  _insert(tile) {
    this.tiles.push(tile);
    for (const [x, z] of _Track.cellsOf(tile)) {
      const k = key(x, z);
      let arr = this.index.get(k);
      if (!arr) this.index.set(k, arr = []);
      arr.push(tile);
    }
    this.version++;
    return tile;
  }
  remove(tile) {
    const i = this.tiles.indexOf(tile);
    if (i < 0) return;
    this.tiles.splice(i, 1);
    for (const [x, z] of _Track.cellsOf(tile)) {
      const k = key(x, z);
      const arr = this.index.get(k);
      if (!arr) continue;
      const j = arr.indexOf(tile);
      if (j >= 0) arr.splice(j, 1);
      if (!arr.length) this.index.delete(k);
    }
    this.version++;
  }
  // Obstacles physiques (décorations particulières), mis en cache par version.
  get obstacles() {
    if (this._obsV !== this.version) {
      this._obs = this.decos.filter((d) => isObstacle(d.k));
      this._obsV = this.version;
    }
    return this._obs;
  }
  // Index spatial des obstacles (voir obstacles.js), reconstruit quand le circuit change : partagé par toutes les voitures.
  get obstacleGrid() {
    if (this._ogV !== this.version) {
      this._og = buildObstacleGrid(this.obstacles);
      this._ogV = this.version;
    }
    return this._og;
  }
  // 0.9.68 : index des solides (piliers, poutres, murs, blocs : solids.js), reconstruit quand le circuit change ; partagé par toutes les voitures.
  get solidIndex() {
    if (this._sgV !== this.version) {
      this._sg = buildSolidGrid(this.decos);
      this._sgV = this.version;
    }
    return this._sg;
  }
  get hasSolids() {
    return this.solidIndex.list.length > 0;
  }
  clear() {
    this.tiles = [];
    this.decos = [];
    this.index.clear();
    this.vt = 0;
    this.vh = "";
    this.laps = 1;
    this.desc = "";
    this.ambiance = {
      ...DEFAULT_AMBIANCE
    };
    this.scripts = [];
    this.groups = {};
    this.lg = null;
    this.resetRules();
    this.version++;
  }
  get startTile() {
    return this.tiles.find((t) => t.t === "start") || null;
  }
  count(type) {
    let n = 0;
    for (const t of this.tiles) if (t.t === type) n++;
    return n;
  }
  // test : lancement d'un essai depuis l'éditeur ; l'arrivée n'est alors pas obligatoire (on roule librement).
  validate({ test = false } = {}) {
    const errors = [];
    const starts = this.count("start");
    if (starts === 0) errors.push("Il faut une pi\xE8ce \xAB D\xE9part \xBB.");
    if (starts > 1) errors.push("Il ne peut y avoir qu\u2019un seul d\xE9part.");
    if (!test && this.count("finish") === 0) errors.push("Il faut au moins une pi\xE8ce \xAB Arriv\xE9e \xBB.");
    return errors;
  }
  bounds() {
    if (!this.tiles.length) return {
      minX: -CELL * 2,
      maxX: CELL * 2,
      minZ: -CELL * 2,
      maxZ: CELL * 2,
      maxY: 0,
      minY: 0
    };
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxL = 0, minL = 0;
    for (const t of this.tiles) {
      const s = PIECES[t.t].size;
      minX = Math.min(minX, t.x * CELL);
      minZ = Math.min(minZ, t.z * CELL);
      maxX = Math.max(maxX, (t.x + s) * CELL);
      maxZ = Math.max(maxZ, (t.z + s) * CELL);
      maxL = Math.max(maxL, _Track.range(t)[1]);
      minL = Math.min(minL, _Track.range(t)[0]);
    }
    return {
      minX,
      maxX,
      minZ,
      maxZ,
      maxY: maxL * LEVEL_H,
      minY: minL * LEVEL_H
    };
  }
  // Le circuit a-t-il des pièces mobiles ? (mis en cache par version : évite de balayer la case une seconde fois pour rien)
  get hasMovers() {
    if (this._mvV !== this.version) {
      this._hasMv = this.tiles.some((t) => t.mv);
      this._mvV = this.version;
    }
    return this._hasMv;
  }
  // Règles de course remises à leurs valeurs par défaut.
  resetRules() {
    for (const r of RULES) this[r.key] = r.def;
  }
  // Les règles de course actuelles : { offroad, v0, g0, veh0, flip0 }.
  rulesState() {
    return Object.fromEntries(RULES.map((r) => [
      r.key,
      this[r.key]
    ]));
  }
  // Paramètres du niveau, bornés : la description et les règles de course (les champs absents ou `undefined` restent inchangés ;
  // accepte aussi un autre circuit, dont on lit les mêmes champs).
  setParams(p = {}) {
    if (p.desc !== void 0) this.desc = String(p.desc || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (p.ambiance !== void 0) this.ambiance = cleanAmbiance(p.ambiance);
    if (p.scripts !== void 0) this.scripts = sanitizeScripts(p.scripts);
    for (const r of RULES) if (p[r.key] !== void 0) this[r.key] = r.clean(p[r.key]);
    this.version++;
  }
  // Signature du contenu (pièces, décorations, règles de course), utilisée pour la
  // vérification et comme clé des classements en ligne. Le nom, la description et l'auteur
  // n'en font pas partie : on peut les modifier sans perdre la vérification ni les temps.
  signature() {
    return hashString(this.signatureText());
  }
  // Le texte dont signature() prend l'empreinte (32 bits, FNV-1a : pratique pour une clé, mais on peut FABRIQUER un autre circuit de même clé). Le serveur en
  // prend une empreinte forte (SHA-256) pour lier une clé de classement u-… à UN seul circuit (supabase/etape15-backend.sql, track_binds).
  // Phase 7 (0.16.6, TECH-039) : obstacles et solides sont hachés AU PAS DU CODE (Track.encode : x, y, z, s au centième, cap et roulis au millième) : avant, 0,1 m et 0,01 rad
  // (le roulis au centième) alors que la physique lit les valeurs du code : deux circuits physiquement différents (une poutre d'échelle 8 décalée de 4 cm et tournée de 4 mrad : son
  // extrémité bouge de 0,26 m) avaient la même clé de classement. Les décorations purement visuelles gardent leur texte d'avant (0,1 m) : leur clé ne change pas.
  // Décorations visuelles : même texte qu'avant (dixième de mètre), mais calculé APRÈS l'arrondi du code (centième, puis dixième) : pour un circuit relu d'un code les valeurs sont déjà au
  // centième, le texte est donc exactement l'ancien (aucune clé ne change) ; pour un circuit en mémoire aux coordonnées libres, il est celui du code relu (avant : un arrondi direct au
  // dixième pouvait différer de l'arrondi en deux temps aux frontières, ≈ 5 % par coordonnée : la clé en mémoire n'était pas celle du code).
  // L'ancien texte reste calculable (legacySignatureText) : il sert à retrouver les records locaux d'avant (js/keyAlias.js).
  signatureText() {
    const parts = this.tiles.map((t) => `${t.t}:${t.x}:${t.z}:${t.l}:${t.r}:${t.s}:${t.p}:${t.v}${t.nb}${t.tn}${t.mv ? "m" + t.mv : ""}${tileExtras(t)}`).sort().join("|");
    const d = this.decos.map((o) => isObstacle(o.k) ? `${o.k}:${o.x.toFixed(2)}:${o.z.toFixed(2)}:${o.s.toFixed(2)}:${o.y.toFixed(2)}:${o.ry.toFixed(3)}:${o.ph || 0}${o.rz ? ":z" + o.rz.toFixed(3) : ""}` : isSolid(o.k) ? `${o.k}:${o.x.toFixed(2)}:${o.z.toFixed(2)}:${o.s.toFixed(2)}:${o.y.toFixed(2)}:${o.ry.toFixed(3)}` : `${o.k}:${(+o.x.toFixed(2)).toFixed(1)}:${(+o.z.toFixed(2)).toFixed(1)}:${+o.s.toFixed(2)}`).join("|");
    const rules = RULES.map((r) => r.sig(this[r.key])).join("");
    return this.decor + "#" + parts + "#" + d + (this.laps > 1 ? "#L" + this.laps : "") + rules + this._logicSig();
  }
  // Logique du circuit : elle change la course, donc la signature ; avec elle, l'appartenance des pièces et décorations aux groupes aussi (une
  // règle « cache le groupe 2 » n'a pas le même effet selon ce qu'il contient). Sans logique : rien (les signatures d'avant ne bougent pas).
  // Phase 7 (TECH-039) : une pièce est repérée par son TYPE autant que par sa case : un anneau et la route sur laquelle il est posé occupent la même case (x:z:l) ; déplacer un groupe
  // de l'un à l'autre changeait la physique, pas la signature.
  _logicSig(legacy = false) {
    const L4 = logicSig(this.lg);
    if (!L4) return "";
    const m = this.tiles.filter((t) => t.g).map((t) => `${legacy ? "" : t.t + ":"}${t.x}:${t.z}:${t.l}:${t.g}`).sort().join(",") + "/" + this.decos.map((o, i) => o.g ? `${i}:${o.g}` : "").filter(Boolean).join(",");
    return "#LG" + hashString(L4 + "|" + m);
  }
  // L'ancien texte de signature, FIGÉ (algorithme d'avant la phase 7 : obstacles et solides à 0,1 m et 0,01 rad, roulis au centième, groupes repérés par x:z:l). NE PLUS LE MODIFIER :
  // les records, courses et fantômes locaux d'avant la 0.16.6 sont rangés sous la clé u-… qu'il donne (js/keyAlias.js les retrouve). flipPi : l'ancienne normalisation du roulis de π
  // alternait entre +3,142 et −3,142 à chaque lecture du code (TECH-002) : les deux clés ont pu servir.
  legacySignatureText(flipPi = false) {
    const parts = this.tiles.map((t) => `${t.t}:${t.x}:${t.z}:${t.l}:${t.r}:${t.s}:${t.p}:${t.v}${t.nb}${t.tn}${t.mv ? "m" + t.mv : ""}${tileExtras(t)}`).sort().join("|");
    const roll = (v) => flipPi && v === 3.142 ? -v : v;
    const d = this.decos.map((o) => `${o.k}:${o.x.toFixed(1)}:${o.z.toFixed(1)}:${o.s}${isObstacle(o.k) ? `:${o.y.toFixed(1)}:${o.ry.toFixed(2)}:${o.ph || 0}${o.rz ? ":z" + roll(o.rz).toFixed(2) : ""}` : isSolid(o.k) ? `:${o.y.toFixed(1)}:${o.ry.toFixed(2)}` : ""}`).join("|");
    const rules = RULES.map((r) => r.sig(this[r.key])).join("");
    return this.decor + "#" + parts + "#" + d + (this.laps > 1 ? "#L" + this.laps : "") + rules + this._logicSig(true);
  }
  setLogic(lg) {
    this.lg = sanitizeLogic(lg);
    this.version++;
  }
  // Clé de classement d'un circuit de joueur : stable si on renomme le circuit.
  get userKey() {
    return "u-" + this.signature();
  }
  // Où chercher un record local de ce circuit, la clé actuelle d'abord : la clé actuelle, celles d'avant la phase 7 (legacyUserKeys) et la toute première (empreinte du code, avant la signature).
  userRecordKeys() {
    return [
      this.userKey,
      ...this.legacyUserKeys(),
      "u-" + hashString(this.encode())
    ];
  }
  // Les clés u-… que CE circuit avait avant la phase 7 (signature « legacy »), sans la clé actuelle : [] pour un circuit sans obstacle, solide ni groupe de logique (sa clé n'a pas
  // bougé). Un circuit avec un obstacle roulé de π en a deux (TECH-002 : l'ancien code alternait entre +3,142 et −3,142). Voir js/keyAlias.js (records locaux retrouvés sous la nouvelle clé).
  legacyUserKeys() {
    const cur = this.userKey, out = [];
    const add = (flip) => {
      const k = "u-" + hashString(this.legacySignatureText(flip));
      if (k !== cur && !out.includes(k)) out.push(k);
    };
    add(false);
    if (this.decos.some((o) => isObstacle(o.k) && o.rz === 3.142)) add(true);
    return out;
  }
  get verified() {
    return this.vt > 0 && this.vh === this.signature();
  }
  setVerified(time) {
    this.vt = Math.round(time * 1e3) / 1e3;
    this.vh = this.signature();
  }
  // Médailles déduites du temps de l'auteur (0.9) : cristal = son temps, les autres plus lentes.
  get derivedMedals() {
    if (!this.verified) return null;
    const t = this.vt, r2 = (x) => Math.ceil(x * 100 - 1e-6) / 100;
    return {
      cristal: r2(t),
      or: r2(t * 1.08),
      argent: r2(t * 1.2),
      bronze: r2(t * 1.4)
    };
  }
  clone() {
    const t = new _Track(this.name, this.tiles);
    t.author = this.author;
    t.decor = this.decor;
    t.decos = this.decos.map((d) => ({
      ...d
    }));
    t.vt = this.vt;
    t.vh = this.vh;
    t.laps = this.laps;
    t.desc = this.desc;
    t.ambiance = {
      ...this.ambiance
    };
    t.scripts = this.scripts.map((s) => ({
      ...s
    }));
    t.groups = {
      ...this.groups
    };
    t.lg = this.lg ? JSON.parse(JSON.stringify(this.lg)) : null;
    for (const r of RULES) t[r.key] = this[r.key];
    return t;
  }
  // ---- Groupes (calques de l'éditeur ; la logique du circuit s'en sert, E10) -----------------------------------------------------------------
  setGroupName(g, name) {
    g = g | 0;
    if (g < 1 || g > MAX_GROUP) return;
    const n = String(name == null ? "" : name).replace(/[^\p{L}\p{N} _'’.!?-]/gu, "").trim().slice(0, 24);
    if (n) this.groups[g] = n;
    else delete this.groups[g];
  }
  groupNames() {
    return Object.keys(this.groups).map(Number).filter((g) => g >= 1 && g <= MAX_GROUP).sort((a, b) => a - b).map((g) => [
      g,
      this.groups[g]
    ]);
  }
  // Numéros de groupe utilisés par des pièces ou des décorations (triés).
  usedGroups() {
    const s = /* @__PURE__ */ new Set();
    for (const t of this.tiles) if (t.g) s.add(t.g);
    for (const d of this.decos) if (d.g) s.add(d.g);
    return [
      ...s
    ].sort((a, b) => a - b);
  }
  // Numéros de groupe CITÉS par la logique du circuit (cachés au départ, cibles de zone, conditions, actions), même si aucune pièce n'y est rangée (TECH-038).
  logicGroups() {
    const L4 = sanitizeLogic(this.lg), s = /* @__PURE__ */ new Set();
    if (!L4) return [];
    for (const g of L4.off) s.add(g);
    for (const r of L4.rules) {
      if (r.on[0] === "zone") s.add(r.on[1]);
      for (const c of r.if) if (c[0] === "shown" || c[0] === "hidden") s.add(c[1]);
      for (const a of r.do) if (a[0] === "show" || a[0] === "hide" || a[0] === "toggle") s.add(a[1]);
    }
    return [
      ...s
    ].sort((a, b) => a - b);
  }
  // Groupes RÉSERVÉS : ceux qui contiennent quelque chose, qui ont un nom ou que la logique cite (un « nouveau groupe » ne doit jamais en réutiliser un).
  reservedGroups() {
    return [
      .../* @__PURE__ */ new Set([
        ...this.usedGroups(),
        ...this.groupNames().map(([g]) => g),
        ...this.logicGroups()
      ])
    ].sort((a, b) => a - b);
  }
  // ---- Sérialisation -----------------------------------------------------
  encode() {
    const arr = [];
    const extras = [];
    this.tiles.forEach((t, idx) => {
      arr.push(PIECE_ORDER.indexOf(t.t), t.x, t.z, t.l, t.r, Math.max(0, SURFACE_CODES.indexOf(t.s || "")), t.p || 0, (t.v ? 1 : 0) | (t.nb ? 2 : 0) | (t.tn ? 4 : 0) | (t.mv | 0) << 3);
      const e = {
        i: idx
      };
      if (t.cp) e.cp = t.cp;
      if (t.o) e.o = t.o;
      if (t.tb) e.tb = 1;
      if (t.th) e.th = t.th;
      if (t.gs) e.gs = t.gs;
      if (t.eb) e.eb = t.eb;
      if (t.ms) e.ms = t.ms;
      if (t.ma) e.ma = t.ma;
      if (t.s2) {
        e.s2 = t.s2 === "-" ? -1 : Math.max(0, SURFACE_CODES.indexOf(t.s2));
        if (t.p2) e.p2 = t.p2;
      }
      if (t.col) e.col = Object.fromEntries(COLOR_KEYS.filter((k) => t.col[k]).map((k) => [
        k,
        t.col[k].slice(1)
      ]));
      if (t.g) e.g = t.g;
      if (Object.keys(e).length > 1) extras.push(e);
    });
    const decos = this.decos.map((d) => [
      DECO_ORDER.indexOf(d.k),
      +d.x.toFixed(2),
      +d.y.toFixed(2),
      +d.z.toFixed(2),
      +d.ry.toFixed(3),
      +d.s.toFixed(2),
      d.c,
      d.u || 0,
      // (groupe : 12e valeur ; les précédentes sont alors toutes écrites)
      // (inclinaison et roulis : 13e et 14e valeurs, écrites seulement s'ils servent ; toutes les précédentes sont alors écrites)
      ...d.rx || d.rz ? [
        d.ph || 0,
        d.cc ? d.cc.slice(1) : "",
        d.cp && d.cp.length ? packDecoParts(d.cp) : 0,
        d.g || 0,
        +(d.rx || 0).toFixed(3),
        +(d.rz || 0).toFixed(3)
      ] : d.g ? [
        d.ph || 0,
        d.cc ? d.cc.slice(1) : "",
        d.cp && d.cp.length ? packDecoParts(d.cp) : 0,
        d.g
      ] : d.cp && d.cp.length ? [
        d.ph || 0,
        d.cc ? d.cc.slice(1) : "",
        packDecoParts(d.cp)
      ] : [
        ...d.ph || d.cc ? [
          d.ph || 0
        ] : [],
        ...d.cc ? [
          d.cc.slice(1)
        ] : []
      ]
    ]);
    const data = {
      v: extras.length || this.decos.some((d) => d.cc || d.cp || d.g || d.rx || d.rz) || this.groupNames().length || this.lg || RULES.some((r) => r.v4 && this[r.key] !== r.def) ? 4 : 3,
      n: this.name,
      a: this.author || "",
      d: this.decor,
      t: arr
    };
    if (extras.length) data.e = extras;
    if (decos.length) data.o = decos;
    if (this.laps > 1) data.lp = this.laps;
    if (this.desc) data.ds = this.desc;
    const am = ambianceToArray(this.ambiance);
    if (am) data.am = am;
    const sc = scriptsToArray(this.scripts);
    if (sc) data.sc = sc;
    const gn = this.groupNames();
    if (gn.length) data.gn = gn;
    const lg = logicToArray(this.lg);
    if (lg) data.lg = lg;
    for (const r of RULES) if (this[r.key] !== r.def) data[r.code] = this[r.key] === true ? 1 : this[r.key];
    if (this.verified) {
      data.vt = this.vt;
      data.vh = this.vh;
    }
    return "SHW3:" + b64encode(JSON.stringify(data));
  }
  // Accepte les codes v1.0 (SHW1), v1.1 (SHW2) et v1.2 (SHW3), bruts ou dans un lien.
  static decode(code) {
    let s = String(code || "").trim();
    const hash = s.indexOf("#t=");
    if (hash >= 0) s = s.slice(hash + 3);
    s = decodeURIComponent(s);
    if (/^SHW\d:/.test(s)) s = s.slice(5);
    const data = JSON.parse(b64decode(s));
    const stride = data && data.v >= 3 ? 8 : data && data.v >= 2 ? 6 : 5;
    if (!data || !Array.isArray(data.t) || data.t.length % stride) throw new Error("Code de circuit invalide");
    const tr = new _Track(String(data.n || "Circuit import\xE9").slice(0, 40));
    tr.author = String(data.a || "").slice(0, 30);
    tr.decor = DECORS[data.d] ? data.d : DEFAULT_DECOR;
    const extras = /* @__PURE__ */ new Map();
    if (Array.isArray(data.e)) {
      for (const e of data.e) if (e && Number.isInteger(e.i)) extras.set(e.i, e);
    }
    const lost = {
      unknown: 0,
      overlap: 0,
      options: 0,
      decos: 0
    };
    for (let i = 0; i < data.t.length; i += stride) {
      const type = PIECE_ORDER[data.t[i]];
      if (!type) {
        lost.unknown++;
        continue;
      }
      const tile = {
        t: type,
        x: data.t[i + 1],
        z: data.t[i + 2],
        l: data.t[i + 3],
        r: data.t[i + 4],
        s: ""
      };
      const ex = extras.get(i / stride);
      if (ex) {
        tile.cp = ex.cp | 0;
        tile.o = ex.o | 0;
        tile.tb = ex.tb | 0;
        tile.th = ex.th | 0;
        tile.gs = ex.gs | 0;
        tile.eb = ex.eb | 0;
        tile.ms = ex.ms | 0;
        tile.ma = +ex.ma || 0;
        tile.g = ex.g | 0;
        if (ex.s2) {
          tile.s2 = ex.s2 === -1 ? "-" : SURFACE_CODES[ex.s2] || "";
          tile.p2 = ex.p2 | 0;
        }
        if (ex.col && typeof ex.col === "object") tile.col = Object.fromEntries(COLOR_KEYS.filter((k) => typeof ex.col[k] === "string").map((k) => [
          k,
          "#" + ex.col[k]
        ]));
      }
      if (stride >= 6) tile.s = SURFACE_CODES[data.t[i + 5]] || "";
      if (stride >= 8) {
        tile.p = data.t[i + 6];
        const f = data.t[i + 7] | 0;
        tile.v = f & 1;
        tile.nb = f >> 1 & 1;
        tile.tn = f >> 2 & 1;
        tile.mv = f >> 3 & 3;
      }
      const norm = _Track.normalize(tile);
      if (tr.conflicts(norm).length) {
        lost.overlap++;
        continue;
      }
      const legacy = LEGACY_TILE[tile.t] || LEGACY_SURFACE[tile.t] || LEGACY_PIECE[tile.t];
      if (!legacy && ((tile.o | 0) !== norm.o || (tile.v ? 1 : 0) !== norm.v || (tile.tn ? 1 : 0) !== norm.tn || (tile.mv | 0) !== norm.mv || (tile.cp | 0) !== norm.cp || (tile.tb | 0) !== norm.tb || (tile.eb | 0) !== norm.eb || (SURFACE_ALIAS[tile.s] || tile.s || "") !== norm.s)) lost.options++;
      tr.add(tile);
    }
    if (Array.isArray(data.o)) {
      lost.decos += Math.max(0, data.o.length - MAX_DECOS);
      for (const o of data.o.slice(0, MAX_DECOS)) {
        const k = DECO_ORDER[o[0]];
        if (!k) {
          lost.decos++;
          continue;
        }
        const u = typeof o[7] === "string" && /^https?:\/\//i.test(o[7]) ? o[7] : "";
        if (!tr.addDeco({
          k,
          x: o[1],
          y: o[2],
          z: o[3],
          ry: o[4],
          s: o[5],
          c: o[6],
          u,
          ph: +o[8] || 0,
          cc: typeof o[9] === "string" && o[9] ? "#" + o[9] : "",
          cp: k === "custom" ? unpackDecoParts(o[10]) : void 0,
          g: o[11] | 0,
          rx: +o[12] || 0,
          rz: +o[13] || 0
        })) lost.decos++;
      }
    }
    tr.laps = Math.max(1, Math.min(9, data.lp | 0 || 1));
    tr.setParams({
      desc: data.ds,
      ambiance: ambianceFromArray(data.am),
      scripts: scriptsFromArray(data.sc),
      ...Object.fromEntries(RULES.map((r) => [
        r.key,
        data[r.code]
      ]))
    });
    if (Array.isArray(data.gn)) {
      for (const e of data.gn.slice(0, MAX_GROUP)) if (Array.isArray(e)) tr.setGroupName(e[0], e[1]);
    }
    tr.lg = logicFromArray(data.lg);
    if (data.vt > 0 && data.vh) {
      tr.vt = +data.vt;
      tr.vh = String(data.vh);
    }
    tr.lost = lost;
    return tr;
  }
};
Object.assign(Track.prototype, surfaceMethods, editMethods);
function tileExtras(t) {
  let e = "";
  if (t.cp) e += "c" + t.cp;
  if (t.tb) e += "b";
  if (t.o) e += "o" + t.o;
  if (t.mv && (t.ms || t.ma)) e += `s${t.ms || 0}a${t.ma || 0}`;
  if (t.s2) e += `f${t.s2}:${t.p2 || 0}`;
  if (t.eb) e += "e" + t.eb;
  return e;
}
function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64decode(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
var SURF_CODE = {
  i: "ice",
  b: "boost",
  j: "bounce",
  m: "magnet",
  d: "drift",
  x: "slow",
  w: "wind",
  g: "gravity",
  o: "moto",
  a: "water",
  n: "boat",
  e: "glider",
  f: "flip",
  t: "conveyor",
  r: "spring",
  v: "glass",
  p: "powder",
  y: "reverse",
  c: "cut"
};
function scriptTrack(name, script, opts2 = {}) {
  const tr = new Track(name);
  tr.decor = opts2.decor || DEFAULT_DECOR;
  let x = opts2.x || 0, z = opts2.z || 0, h = opts2.h || 0, l = opts2.l || 0;
  const path = [];
  let cur = {
    s: "",
    p: 0,
    v: 0,
    nb: 0,
    tn: 0
  };
  let moverTok = 0;
  const place = (t, px, pz, lv, r, reverse = false, noPath = false, curOver = null) => {
    const tile = {
      t,
      x: px,
      z: pz,
      l: lv,
      r: r & 3,
      ...curOver || cur
    };
    if (PIECES[t].kind === "area" && tile.gs) {
      tile.eb = tile.gs;
      tile.gs = 0;
    }
    const mp = cur.mv && opts2.movers ? opts2.movers[cur.mvTok - 1] : null;
    if (mp) {
      tile.ms = mp.ms || 0;
      tile.ma = mp.ma || 0;
    }
    if (cur.s && !surfaceAllowed(t, cur.s, cur.o | 0)) throw new Error(`${name} : rev\xEAtement ${cur.s} interdit sur ${t}`);
    for (const f of [
      "v",
      "nb",
      "tn",
      "mv"
    ]) if (cur[f] && !flagAllowed(t, f, tile)) throw new Error(`${name} : drapeau ${f} interdit sur ${t}`);
    if (cur.o && !flagAllowed(t, "o", tile, cur.o)) throw new Error(`${name} : orientation ${cur.o} interdite sur ${t}`);
    if (tile.gs && !flagAllowed(t, "gs", tile, tile.gs)) throw new Error(`${name} : style de portique ${tile.gs} impossible sur ${t}`);
    const c = tr.conflicts(Track.normalize(tile));
    if (c.length) throw new Error(`${name} : conflit en (${px}, ${pz}) niveau ${lv} [${t}]`);
    if (!Track.inBounds(Track.normalize(tile))) throw new Error(`${name} : ${t} sort des niveaux en (${px}, ${pz})`);
    const added = tr.add(tile);
    if (noPath) return added;
    const pts = centerlineWorld(added, PIECES[t].size === 2 ? 12 : PIECES[t].size >= 4 ? 20 : 6, reverse);
    if (path.length) pts.shift();
    path.push(...pts);
    return added;
  };
  const straight2 = (type) => {
    const c = rot(h, 0.5, -0.5);
    place(type, Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
    adv(h, 2);
  };
  const twist2 = (rev) => {
    const r = rev ? h + 2 : h;
    const e = rot(r, -0.5, rev ? -0.5 : 0.5);
    place("twist", Math.round(x + 0.5 - e.x - 1), Math.round(z + 0.5 - e.z - 1), l, r, rev);
    adv(h, 2);
  };
  const fork = (n, side, surf) => {
    const right = rot(h, side, 0);
    const bx = x + right.x, bz = z + right.z;
    const t1 = side > 0 ? "fork" : "forkL", t2 = side > 0 ? "forkL" : "fork";
    const plain = {
      s: "",
      p: 0,
      v: 0,
      nb: 0,
      tn: 0
    };
    const fwd = rot(h, 0, -1);
    const step = (k) => [
      fwd.x * k,
      fwd.z * k
    ];
    const block = (k) => {
      const cells = [];
      for (const [cx, cz] of [
        [
          x,
          z
        ],
        [
          bx,
          bz
        ]
      ]) for (const kk of [
        k,
        k + 1
      ]) cells.push([
        cx + fwd.x * kk,
        cz + fwd.z * kk
      ]);
      return [
        Math.min(...cells.map((c) => c[0])),
        Math.min(...cells.map((c) => c[1]))
      ];
    };
    const [fx0, fz0] = block(0);
    const fT = place(t1, fx0, fz0, l, h, false, true, plain);
    const lanesStart = 2;
    for (let i = 0; i < n; i++) {
      const [ox, oz] = step(lanesStart + i);
      place("straight", x + ox, z + oz, l, h, false, true, plain);
      place("straight", bx + ox, bz + oz, l, h, false, true, surf);
    }
    const jA = block(lanesStart + n);
    const jT = place(t2, jA[0], jA[1], l, h + 2, false, true, plain);
    const pushPts2 = (pts) => {
      if (path.length) pts.shift();
      path.push(...pts);
    };
    pushPts2(forkPath(fT, 1, false));
    for (let i = 0; i <= n; i++) {
      const [ox, oz] = step(lanesStart + i);
      const c0 = {
        x: (bx + ox + 0.5) * CELL,
        z: (bz + oz + 0.5) * CELL
      };
      const back = rot(h, 0, 0.5);
      path.push([
        c0.x + back.x * CELL,
        l * LEVEL_H + 0.4,
        c0.z + back.z * CELL,
        0
      ]);
    }
    pushPts2(forkPath(jT, 1, true));
    adv(h, lanesStart + n + 2);
  };
  let split = null;
  const plainSurf = () => ({
    s: "",
    p: 0,
    v: 0,
    nb: 0,
    tn: 0
  });
  const splitOpen = (side) => {
    if (split) throw new Error(`${name} : bifurcation d\xE9j\xE0 ouverte (SPL \u2026 MRG ne s'imbriquent pas)`);
    const right = rot(h, side, 0), fwd = rot(h, 0, -1);
    const cells = [];
    for (const [cx, cz] of [
      [
        x,
        z
      ],
      [
        x + right.x,
        z + right.z
      ]
    ]) for (const k of [
      0,
      1
    ]) cells.push([
      cx + fwd.x * k,
      cz + fwd.z * k
    ]);
    const fT = place(side > 0 ? "fork" : "forkL", Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), l, h, false, true, plainSurf());
    split = {
      side,
      h,
      l,
      fT,
      bx: x + right.x + fwd.x * 2,
      bz: z + right.z + fwd.z * 2,
      start: path.length,
      segA: null,
      endA: null,
      botB: false
    };
    pushPts(forkPath(fT, 0, false));
    x += fwd.x * 2;
    z += fwd.z * 2;
  };
  const splitAlt = (botB) => {
    if (!split || split.segA) throw new Error(`${name} : ALT sans SPL (ou deux fois)`);
    split.segA = path.splice(split.start);
    split.endA = {
      x,
      z,
      h,
      l
    };
    split.botB = botB;
    x = split.bx;
    z = split.bz;
    h = split.h;
    l = split.l;
    pushPts(forkPath(split.fT, 1, false));
  };
  const splitMerge = () => {
    if (!split || !split.segA) throw new Error(`${name} : MRG sans SPL \u2026 ALT`);
    const A2 = split.endA, segB = path.splice(split.start);
    const right = rot(A2.h, split.side, 0), fwd = rot(A2.h, 0, -1);
    if (h !== A2.h || l !== A2.l || x !== A2.x + right.x || z !== A2.z + right.z) {
      throw new Error(`${name} : les deux voies de la bifurcation ne se rejoignent pas (directe : case ${A2.x},${A2.z} niveau ${A2.l} cap ${A2.h} ; d\xE9port\xE9e : case ${x},${z} niveau ${l} cap ${h} ; attendu : d\xE9port\xE9e \xE0 c\xF4t\xE9 de la directe, m\xEAme niveau, m\xEAme cap)`);
    }
    const cells = [];
    for (const [cx, cz] of [
      [
        A2.x,
        A2.z
      ],
      [
        x,
        z
      ]
    ]) for (const k of [
      0,
      1
    ]) cells.push([
      cx + fwd.x * k,
      cz + fwd.z * k
    ]);
    const jT = place(split.side > 0 ? "forkL" : "fork", Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), A2.l, A2.h + 2, false, true, plainSurf());
    const branch = split.botB ? 1 : 0;
    pushPts(branch ? segB : split.segA);
    pushPts(forkPath(jT, branch, true));
    x = A2.x + fwd.x * 2;
    z = A2.z + fwd.z * 2;
    h = A2.h;
    l = A2.l;
    split = null;
  };
  let tsplit = null;
  const teeOpen = (side) => {
    if (tsplit) throw new Error(`${name} : bifurcation en T d\xE9j\xE0 ouverte (TSPL \u2026 TMRG ne s'imbriquent pas)`);
    const r = side > 0 ? h : h + 2 & 3;
    tsplit = {
      side,
      r,
      x,
      z,
      h,
      l,
      start: path.length,
      segA: null,
      endA: null,
      botB: false
    };
    junction("tee", r, 0);
  };
  const teeAlt = (botB) => {
    if (!tsplit || tsplit.segA) throw new Error(`${name} : TALT sans TSPL (ou deux fois)`);
    tsplit.segA = path.splice(tsplit.start);
    tsplit.endA = {
      x,
      z,
      h,
      l
    };
    tsplit.botB = botB;
    x = tsplit.x;
    z = tsplit.z;
    h = tsplit.h;
    l = tsplit.l;
    junction("tee", tsplit.r, tsplit.side);
  };
  const teeMerge = () => {
    if (!tsplit || !tsplit.segA) throw new Error(`${name} : TMRG sans TSPL \u2026 TALT`);
    const A2 = tsplit.endA, segB = path.splice(tsplit.start), B3 = {
      x,
      z,
      h,
      l
    };
    const side = B3.x !== A2.x || B3.z !== A2.z || B3.l !== A2.l ? 0 : B3.h === (A2.h + 3 & 3) ? 1 : B3.h === (A2.h + 1 & 3) ? -1 : 0;
    if (!side) throw new Error(`${name} : les deux voies de la bifurcation en T ne se rejoignent pas (directe : case ${A2.x},${A2.z} niveau ${A2.l} cap ${A2.h} ; branche : case ${B3.x},${B3.z} niveau ${B3.l} cap ${B3.h} ; attendu : la m\xEAme case et le m\xEAme niveau, la branche arrivant par le c\xF4t\xE9)`);
    const r = side > 0 ? A2.h : A2.h + 2 & 3;
    if (tsplit.botB) {
      pushPts(segB);
      x = B3.x;
      z = B3.z;
      h = B3.h;
      l = B3.l;
      junction("tee", r, side);
    } else {
      pushPts(tsplit.segA);
      x = A2.x;
      z = A2.z;
      h = A2.h;
      l = A2.l;
      junction("tee", r, 0);
    }
    tsplit = null;
  };
  function pushPts(pts) {
    if (!pts.length) return;
    if (path.length) pts = pts.slice(1);
    path.push(...pts);
  }
  const adv = (dir, n = 1) => {
    x += DIRS[dir][0] * n;
    z += DIRS[dir][1] * n;
  };
  const rot = (r, lx, lz) => rotVec(r, lx, lz, {
    x: 0,
    z: 0
  });
  const bigPiece = (type, mirror, size, laneCells) => {
    const e = rot(h, -mirror * laneCells, (size - 1) / 2);
    const ax = Math.round(x + 0.5 - e.x - size / 2), az = Math.round(z + 0.5 - e.z - size / 2);
    place(type, ax, az, l, h);
    const d = rot(h, 2 * mirror * laneCells, -size);
    x += d.x;
    z += d.z;
  };
  const platePiece = (type) => {
    const size = PIECES[type].size, e = rot(h, size % 2 ? 0 : -0.5, (size - 1) / 2);
    const added = place(type, Math.round(x + 0.5 - e.x - size / 2), Math.round(z + 0.5 - e.z - size / 2), l, h, false, true);
    const f = DIRS[h], y = baseY(added), pts = [];
    for (let i = 0; i <= 4 * size; i++) {
      const k = i / 4 - 0.5;
      pts.push([
        (x + 0.5 + f[0] * k) * CELL,
        y,
        (z + 0.5 + f[1] * k) * CELL,
        0
      ]);
    }
    pushPts(pts);
    adv(h, size);
  };
  const centered = (type, rev = false) => {
    const size = PIECES[type].size, e = rot(h, 0, (size - 1) / 2);
    place(type, Math.round(x + 0.5 - e.x - size / 2), Math.round(z + 0.5 - e.z - size / 2), l, rev ? h + 2 : h, rev);
    adv(h, size);
  };
  const junction = (type, r, turn) => {
    let J = tr.tilesAt(x, z).find((t) => PIECES[t.t].kind === "junction" && t.l === l);
    if (!J) J = place(type, x, z, l, r, false, true);
    const back = h + 2 & 3, out = turn ? h + (turn > 0 ? 1 : 3) & 3 : h;
    const arms = new Set([
      ...PIECES[J.t].arms
    ].map((a) => {
      const v = rot(J.r, ...{
        N: [
          0,
          -1
        ],
        S: [
          0,
          1
        ],
        E: [
          1,
          0
        ],
        W: [
          -1,
          0
        ]
      }[a]);
      return DIRS.findIndex((d) => d[0] === Math.round(v.x) && d[1] === Math.round(v.z));
    }));
    if (!arms.has(back) || !arms.has(out)) throw new Error(`${name} : le carrefour en (${x}, ${z}) n'a pas de bras dans ce sens`);
    const f = DIRS[h], rt = DIRS[h + 1 & 3], s = turn || 0, cx = (x + 0.5) * CELL, cz = (z + 0.5) * CELL, y = baseY(J), H = CELL / 2, pts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      if (!s) pts.push([
        cx + f[0] * H * (2 * u - 1),
        y,
        cz + f[1] * H * (2 * u - 1),
        0
      ]);
      else {
        const th = Math.PI / 2 * u, ax = cx - f[0] * H + s * rt[0] * H, az = cz - f[1] * H + s * rt[1] * H;
        pts.push([
          ax - s * rt[0] * H * dcos(th) + f[0] * H * dsin(th),
          y,
          az - s * rt[1] * H * dcos(th) + f[1] * H * dsin(th),
          0
        ]);
      }
    }
    pushPts(pts);
    h = out;
    adv(h);
  };
  const sbendPiece = (type) => {
    const P = PIECES[type], m = P.mirror, size = P.size;
    const e = rot(h, -m * (size - 1) / 2, (size - 1) / 2);
    place(type, Math.round(x + 0.5 - e.x - size / 2), Math.round(z + 0.5 - e.z - size / 2), l, h);
    if (cur.o === 1 || cur.o === 2) {
      const d2 = rot(h, 0, -size);
      x += d2.x;
      z += d2.z;
      l += (cur.o === 1 ? -1 : 1) * m * P.shift * Math.round(CELL / LEVEL_H);
      return;
    }
    const d = rot(h, m * P.shift, -size);
    x += d.x;
    z += d.z;
  };
  for (let tok of script.trim().split(/\s+/)) {
    const gsm = /\*(\d{1,2})$/.exec(tok);
    if (gsm) tok = tok.slice(0, -gsm[0].length);
    const gm = /^\[([A-Za-z0-9]+)\](-?\d*)(?:\.([a-z])(\d*))?([\^_#~=%<>(){}]*)$/.exec(tok);
    const m = gm ? [
      tok,
      "@" + gm[1],
      gm[2],
      gm[3],
      gm[4],
      gm[5]
    ] : /^([A-Za-z]+)(-?\d*)(?:\.([a-z])(\d*))?([\^_#~=%<>(){}]*)$/.exec(tok);
    if (!m) throw new Error("Instruction invalide : " + tok);
    let op = m[1];
    const n = m[2] ? parseInt(m[2], 10) : 1;
    cur = {
      s: "",
      p: 0,
      v: m[5].includes("^") ? 1 : 0,
      nb: m[5].includes("_") ? 1 : 0,
      tn: m[5].includes("#") ? 1 : 0,
      mv: m[5].includes("~") ? 1 : m[5].includes("=") ? 2 : m[5].includes("%") ? 3 : 0,
      o: m[5].includes("<") ? 1 : m[5].includes(">") ? 2 : m[5].includes("(") ? 3 : m[5].includes(")") ? 4 : m[5].includes("{") ? 5 : m[5].includes("}") ? 6 : 0
    };
    cur.mvTok = cur.mv ? ++moverTok : 0;
    if (gsm) cur.gs = +gsm[1];
    if (m[3]) {
      cur.s = SURF_CODE[m[3]];
      if (!cur.s) throw new Error("Rev\xEAtement inconnu : " + tok);
      cur.p = m[4] ? parseInt(m[4], 10) : 0;
    }
    if (op === "B") {
      op = "S";
      cur.s = "boost";
    }
    if (op === "I") {
      op = "S";
      cur.s = "ice";
    }
    if (op[0] === "@") {
      const id = op.slice(1), P = PIECES[id];
      if (!P) throw new Error("Pi\xE8ce inconnue : " + id);
      for (let i = 0; i < n; i++) {
        const sg = P.mirror < 0 ? -1 : 1, rise = P.rise || 0;
        if (P.kind === "sbend") sbendPiece(id);
        else if (P.kind === "area" && P.size > 1) platePiece(id);
        else if (P.hw && P.size > 1) centered(id);
        else if (P.kind === "arc" && P.size === 2) {
          const c = rot(h, 0.5 * sg, -0.5);
          place(id, Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
          const nx = rot(h, 2 * sg, -1);
          x += nx.x;
          z += nx.z;
          h = h + (sg > 0 ? 1 : 3) & 3;
        } else if (P.kind === "arc") {
          place(id, x, z, l, h);
          h = h + (sg > 0 ? 1 : 3) & 3;
          adv(h);
        } else if (P.size === 2) straight2(id);
        else {
          place(id, x, z, l, h);
          adv(h);
        }
        l += rise;
      }
      continue;
    }
    const simple = {
      S: "straight",
      C: "checkpoint",
      P: "platform",
      start: "start",
      finish: "finish"
    };
    if (simple[op]) {
      for (let i = 0; i < n; i++) {
        place(simple[op], x, z, l, h);
        adv(h);
      }
      continue;
    }
    switch (op) {
      case "R":
        place("curve", x, z, l, h);
        h = h + 1 & 3;
        adv(h);
        break;
      case "L":
        place("curve", x, z, l, h + 1, true);
        h = h + 3 & 3;
        adv(h);
        break;
      case "RR": {
        const c = rot(h, 0.5, -0.5);
        place("bigcurve", Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2, -1);
        x += nx.x;
        z += nx.z;
        h = h + 1 & 3;
        break;
      }
      case "LL": {
        const r = h + 1 & 3;
        const c = rot(r, -0.5, 0.5);
        place("bigcurve", Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, r, true);
        const nx = rot(r, -1, 2);
        x += nx.x;
        z += nx.z;
        h = h + 3 & 3;
        break;
      }
      case "O":
        bigPiece("loop", 1, 2, 0.5);
        break;
      case "OL":
        bigPiece("loopL", -1, 2, 0.5);
        break;
      case "OB":
        bigPiece("loopBig", 1, 3, 1);
        break;
      case "OBL":
        bigPiece("loopBigL", -1, 3, 1);
        break;
      case "OD":
        bigPiece("loopDouble", 1, 3, 1);
        break;
      case "ODL":
        bigPiece("loopDoubleL", -1, 3, 1);
        break;
      // Vrille (2 cases de long) : TW de l'endroit vers l'envers, TWB (sens inverse) de l'envers vers l'endroit.
      case "TW":
        twist2(false);
        break;
      case "TWB":
        twist2(true);
        break;
      case "QU":
        place("ramp90", x, z, l, h);
        adv(h);
        l += 2;
        break;
      case "WA":
        for (let i = 0; i < n; i++) {
          place("wall", x, z, l, h);
          l += 1;
        }
        break;
      case "CR":
        place("crest90", x, z, l, h);
        adv(h);
        l += 2;
        break;
      // Au plafond (^), une pente est retournée sous son niveau : elle descend dans son sens normal.
      case "U":
        for (let i = 0; i < n; i++) {
          if (cur.v) {
            l += 1;
            place("slope", x, z, l, h + 2, true);
          } else {
            place("slope", x, z, l, h);
            l += 1;
          }
          adv(h);
        }
        break;
      case "UU":
        if (cur.v) {
          l += 2;
          place("steep", x, z, l, h + 2, true);
        } else {
          place("steep", x, z, l, h);
          l += 2;
        }
        adv(h);
        break;
      case "D":
        for (let i = 0; i < n; i++) {
          if (cur.v) {
            place("slope", x, z, l, h);
            l -= 1;
          } else {
            l -= 1;
            place("slope", x, z, l, h + 2, true);
          }
          adv(h);
        }
        break;
      case "DD":
        if (cur.v) {
          place("steep", x, z, l, h);
          l -= 2;
        } else {
          l -= 2;
          place("steep", x, z, l, h + 2, true);
        }
        adv(h);
        break;
      case "G":
        adv(h, n);
        break;
      // ---- v1.5
      case "BR": {
        const c = rot(h, 0.5, -0.5);
        place("bank", Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2, -1);
        x += nx.x;
        z += nx.z;
        h = h + 1 & 3;
        break;
      }
      case "BL": {
        const r = h + 1 & 3;
        const c = rot(r, -0.5, 0.5);
        place("bank", Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, r, true);
        const nx = rot(r, -1, 2);
        x += nx.x;
        z += nx.z;
        h = h + 3 & 3;
        break;
      }
      case "BRR":
      case "BLL": {
        const sgn = op === "BRR" ? 1 : -1;
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push([
          x + side.x * i + fwd.x * j,
          z + side.z * i + fwd.z * j
        ]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (sgn > 0) place("bankBig", ax, az, l, h);
        else place("bankBig", ax, az, l, h + 1, true);
        x += fwd.x * 2 + side.x * 3;
        z += fwd.z * 2 + side.z * 3;
        h = h + (sgn > 0 ? 1 : 3) & 3;
        break;
      }
      // ---- Phase 2
      case "HR":
      case "HL": {
        const sgn = op === "HR" ? 1 : -1;
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push([
          x + side.x * i + fwd.x * j,
          z + side.z * i + fwd.z * j
        ]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (sgn > 0) place("hugecurve", ax, az, l, h);
        else place("hugecurve", ax, az, l, h + 1, true);
        x += fwd.x * 2 + side.x * 3;
        z += fwd.z * 2 + side.z * 3;
        h = h + (sgn > 0 ? 1 : 3) & 3;
        break;
      }
      // 0.9.67 : XR / XL virage géant plat (5×5, rayon 144 m)
      case "XR":
      case "XL": {
        const sgn = op === "XR" ? 1 : -1;
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) cells.push([
          x + side.x * i + fwd.x * j,
          z + side.z * i + fwd.z * j
        ]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (sgn > 0) place("giantcurve", ax, az, l, h);
        else place("giantcurve", ax, az, l, h + 1, true);
        x += fwd.x * 4 + side.x * 5;
        z += fwd.z * 4 + side.z * 5;
        h = h + (sgn > 0 ? 1 : 3) & 3;
        break;
      }
      // 0.11.4 : XBR / XBL virage géant RELEVÉ ; XUR / XUL n virage géant MONTANT, XDR / XDL n DESCENDANT (n : 0 = ½, 1, 2, 4 niveaux, comme CVR)
      case "XBR":
      case "XBL":
      case "XUR":
      case "XUL":
      case "XDR":
      case "XDL": {
        const sgn = op[2] === "R" ? 1 : -1, kind = op[1];
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) cells.push([
          x + side.x * i + fwd.x * j,
          z + side.z * i + fwd.z * j
        ]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (kind === "B") {
          if (sgn > 0) place("bankGiant", ax, az, l, h);
          else place("bankGiant", ax, az, l, h + 1, true);
        } else {
          const k = [
            "05",
            "1",
            "2",
            "4"
          ][n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3], r = k === "05" ? 0.5 : +k;
          place((kind === "U" ? "cvGiant" : "cvdGiant") + (sgn > 0 ? "" : "L") + k, ax, az, l, h);
          l += kind === "U" ? r : -r;
        }
        x += fwd.x * 4 + side.x * 5;
        z += fwd.z * 4 + side.z * 5;
        h = h + (sgn > 0 ? 1 : 3) & 3;
        break;
      }
      // 0.9.72 : looping modulaire LPR / LPL n : Montée en L, n murs (1 par défaut, 0 possible), Sommet de looping (↱ / ↰ : on redescend une colonne à
      // droite / à gauche), n murs à la descente, Montée en L parcourue à l'envers ; on repart dans la colonne voisine, au niveau de départ, même cap.
      case "LPR":
      case "LPL": {
        const sg = op === "LPR" ? 1 : -1, W3 = m[2] ? n : 1, l0 = l, f = DIRS[h], rt = DIRS[h + (sg > 0 ? 1 : 3) & 3];
        const c0 = [
          x,
          z
        ], c1 = [
          x + f[0],
          z + f[1]
        ], s0 = [
          x + rt[0],
          z + rt[1]
        ], s1 = [
          s0[0] + f[0],
          s0[1] + f[1]
        ], sb = [
          s0[0] - f[0],
          s0[1] - f[1]
        ];
        place("ramp90", c0[0], c0[1], l0, h);
        for (let i = 0; i < W3; i++) place("wall", c1[0], c1[1], l0 + 2 + i, h);
        const cells = [
          c0,
          c1,
          s0,
          s1
        ];
        place(sg > 0 ? "loopTop" : "loopTopL", Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), l0 + 2 + W3, h);
        for (let i = W3 - 1; i >= 0; i--) place("wall", sb[0], sb[1], l0 + 2 + i, h + 2, true);
        place("ramp90", s0[0], s0[1], l0, h + 2, true);
        x = s1[0];
        z = s1[1];
        l = l0;
        break;
      }
      // 0.9.72 : tube en virage TRR / TLL (2×2, rayon 48 m), entre des sections de tube (TI … TO).
      case "TRR":
      case "TLL": {
        const sg = op === "TRR" ? 1 : -1, c = rot(h, 0.5 * sg, -0.5);
        place(sg > 0 ? "tubeTurn" : "tubeTurnL", Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2 * sg, -1);
        x += nx.x;
        z += nx.z;
        h = h + (sg > 0 ? 1 : 3) & 3;
        break;
      }
      // 0.9.71 : carrefours. JX croisement tout droit, JXR / JXL en tournant ; JT carrefour en T, la branche à droite (JTL : à gauche), tout droit ;
      // JTD / JTG : on prend la branche (à droite / à gauche) ; JR / JL : on arrive par la branche du T et on tourne à droite / à gauche.
      // Repasser par un carrefour déjà posé (circuit en 8) : le même jeton, au même endroit et au même niveau.
      case "JX":
        junction("cross", h, 0);
        break;
      case "JXR":
        junction("cross", h, 1);
        break;
      case "JXL":
        junction("cross", h, -1);
        break;
      case "JT":
        junction("tee", h, 0);
        break;
      case "JTL":
        junction("tee", h + 2, 0);
        break;
      case "JTD":
        junction("tee", h, 1);
        break;
      case "JTG":
        junction("tee", h + 2, -1);
        break;
      case "JR":
        junction("tee", h + 1, 1);
        break;
      case "JL":
        junction("tee", h + 1, -1);
        break;
      // 0.9.70 : largeur de route : N route étroite (N3 : trois), NI rétrécissement (24 → 12 m), NO élargissement (12 → 24 m) ;
      // WI élargissement vers la route large (3×3, 24 → 56 m), W route large (3×3), WO retour à la largeur normale.
      case "N":
        for (let i = 0; i < n; i++) {
          place("narrow", x, z, l, h);
          adv(h);
        }
        break;
      case "NI":
        place("narrowIn", x, z, l, h);
        adv(h);
        break;
      case "NO":
        place("narrowIn", x, z, l, h + 2, true);
        adv(h);
        break;
      case "WI":
        centered("wideIn");
        break;
      case "W":
        for (let i = 0; i < n; i++) centered("wide");
        break;
      case "WO":
        centered("wideIn", true);
        break;
      // 0.9.68 : chicanes : ZR / ZL décalage d'une colonne à droite / à gauche, longueur 2 (défaut), 3 ou 4 cases (ZR3, ZL4…) ; ZZR / ZZL grand S (3×3, deux colonnes).
      case "ZR":
      case "ZL": {
        const len = n <= 2 ? 2 : n === 3 ? 3 : 4, base = len === 2 ? "sbend" : len === 3 ? "sbendLong" : "sbendFast";
        sbendPiece(op === "ZR" ? base : base + "L");
        break;
      }
      case "ZZR":
        sbendPiece("sbendWide");
        break;
      case "ZZL":
        sbendPiece("sbendWideL");
        break;
      case "UX":
        place("steep4", x, z, l, h);
        l += 4;
        adv(h);
        break;
      case "DX":
        l -= 4;
        place("steep4", x, z, l, h + 2, true);
        adv(h);
        break;
      case "CVR":
      case "CVL": {
        const k = [
          "05",
          "1",
          "2",
          "4"
        ][n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3];
        place(op === "CVR" ? "cv" + k : "cvL" + k, x, z, l, h);
        l += k === "05" ? 0.5 : +k;
        h = h + (op === "CVR" ? 1 : 3) & 3;
        adv(h);
        break;
      }
      case "CBR":
      case "CBL": {
        const k = [
          "05",
          "1",
          "2",
          "4"
        ][n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3];
        const sg = op === "CBR" ? 1 : -1;
        const c = rot(h, 0.5 * sg, -0.5);
        place(sg > 0 ? "cvBig" + k : "cvBigL" + k, Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2 * sg, -1);
        x += nx.x;
        z += nx.z;
        h = h + (sg > 0 ? 1 : 3) & 3;
        l += k === "05" ? 0.5 : +k;
        break;
      }
      case "OT":
        bigPiece("loopTriple", 1, 4, 1.5);
        break;
      case "OTL":
        bigPiece("loopTripleL", -1, 4, 1.5);
        break;
      case "OBT":
        bigPiece("loopBigTriple", 1, 4, 1.5);
        break;
      case "OBTL":
        bigPiece("loopBigTripleL", -1, 4, 1.5);
        break;
      case "OBD":
        bigPiece("loopBigDouble", 1, 3, 1);
        break;
      case "OBDL":
        bigPiece("loopBigDoubleL", -1, 3, 1);
        break;
      case "TB":
        straight2("tube");
        break;
      case "TI":
        place("tubeIn", x, z, l, h);
        adv(h);
        break;
      case "TM":
        for (let i = 0; i < n; i++) {
          place("tubeMid", x, z, l, h);
          adv(h);
        }
        break;
      case "TO":
        place("tubeIn", x, z, l, h + 2, true);
        adv(h);
        break;
      case "CK":
        straight2("cork");
        break;
      case "CKL":
        straight2("corkL");
        break;
      case "KR":
        place("cpCurve", x, z, l, h);
        h = h + 1 & 3;
        adv(h);
        break;
      case "KL":
        place("cpCurve", x, z, l, h + 1, true);
        h = h + 3 & 3;
        adv(h);
        break;
      case "GU":
        for (let i = 0; i < n; i++) {
          place("gentle", x, z, l, h);
          l += 0.5;
          adv(h);
        }
        break;
      case "GD":
        for (let i = 0; i < n; i++) {
          l -= 0.5;
          place("gentle", x, z, l, h + 2, true);
          adv(h);
        }
        break;
      case "GR":
      case "GC": {
        const mid = Math.floor((n - 1) / 2);
        const rz = rot(h, 0, -mid);
        place(op === "GR" ? "ring" : "cpRing", x + rz.x, z + rz.z, l, h, false, true, {
          s: "",
          p: 0,
          v: 0,
          nb: 0,
          tn: 0
        });
        adv(h, n);
        break;
      }
      case "Y":
        fork(n, 1, {
          ...cur
        });
        break;
      case "YL":
        fork(n, -1, {
          ...cur
        });
        break;
      case "SPL":
        splitOpen(1);
        break;
      case "SPLL":
        splitOpen(-1);
        break;
      case "ALT":
        splitAlt(false);
        break;
      case "ALTP":
        splitAlt(true);
        break;
      case "MRG":
        splitMerge();
        break;
      case "TSPL":
        teeOpen(1);
        break;
      case "TSPLL":
        teeOpen(-1);
        break;
      case "TALT":
        teeAlt(false);
        break;
      case "TALTP":
        teeAlt(true);
        break;
      case "TMRG":
        teeMerge();
        break;
      case "V":
        l += n;
        break;
      // 0.17.0 : LJR / LJL : la route reprend dans la colonne voisine (à droite / à gauche), même niveau, même cap, sans pièce entre les deux : la voie d'avant s'arrête
      // (un vide), on la quitte par-dessus la bordure, poussé par un ressort latéral (revêtement « spring »). Le chemin du pilote saute de colonne au même endroit.
      case "LJR":
      case "LJL": {
        const r = rot(h, op === "LJR" ? 1 : -1, 0);
        x += Math.round(r.x);
        z += Math.round(r.z);
        break;
      }
      default:
        throw new Error("Instruction inconnue : " + op);
    }
  }
  if (split) throw new Error(`${name} : bifurcation SPL sans MRG`);
  if (tsplit) throw new Error(`${name} : bifurcation en T (TSPL) sans TMRG`);
  for (const d of opts2.decos || []) tr.addDeco(d, {
    exact: true
  });
  tr.path = path;
  tr.turtle = {
    x,
    z,
    h,
    l
  };
  return tr;
}
function forkPath(tile, branch, reverse) {
  const P = PIECES[tile.t];
  const half = P.size * (CELL / 2);
  const y = tile.l * LEVEL_H + 0.4;
  const out = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const lx = forkBranchX(P, t, branch), lz = half - 2 * half * t;
    const w = {
      x: 0,
      z: 0
    };
    rotVec(tile.r, lx, lz, w);
    const cx = tile.x * CELL + half, cz = tile.z * CELL + half;
    out.push([
      w.x + cx,
      y,
      w.z + cz,
      0
    ]);
  }
  return reverse ? out.reverse() : out;
}

// js/version.js
var GAME_NAME = "Trackigami";
var FILE_PREFIX = GAME_NAME.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
var PHYS_VER = 39;

// js/tracks.js
var BUILTIN_TRACKS = [
  {
    // Chapitre 1 · 1/6 — SPRINT d'initiation (0.9.74 : refait AUTOUR des nouvelles pièces, pour servir de référence). Ouverture : départ sous une arche, deux boosters, puis un
    // slalom de chicanes rapides (droite, gauche) et un premier wall-ride (transitions douces 2×2). Bifurcation (petit saut tout droit, ou voie de côté), puis un CROISEMENT traversé deux fois : la route en repart pour une
    // boucle de trois virages géants et y revient de côté. Route large sous un portique en poutres entre quatre piliers, chicanes longues, un dernier virage géant ; arrivée entre deux
    // pylônes. Chevrons avant les virages, panneaux danger avant le croisement. Aucun virage serré : le chrono se joue sur la vitesse et la trajectoire.
    // 0.11.4 (familles) : la boucle du croisement : trois virages géants, celui du milieu RELEVÉ.
    id: "eclats",
    name: "Premiers \xC9clats",
    decor: "desert",
    difficulty: 1,
    profil: "sprint",
    appris: "D\xE9part : sous une arche, deux boosters \u2192 slalom de chicanes rapides. Au programme : premier wall-ride, bifurcation (petit saut ou voie de c\xF4t\xE9), croisement travers\xE9 deux fois (trois virages g\xE9ants, un relev\xE9), route large sous un portique, chicanes longues.",
    goal: {
      id: "under",
      t: 50.5
    },
    opts: {
      l: 8
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 ZR4 B ZL4 [tr01l] S2< [tr10l] C*1 S SPL U G1 D S ALT S4 MRG S JX S4 XR XBR XR S2 C*3 S JX C*1 WI W WO S ZR3 S ZL3 S XL S3 B finish*3",
    obst: [
      {
        k: "board_right",
        at: 0.05388,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.12571,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.38469,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.46219,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.70038,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.76087,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.75142,
        side: 36
      },
      {
        k: "pillar",
        at: 0.75142,
        side: -36
      },
      {
        k: "pillar",
        at: 0.7741,
        side: 36
      },
      {
        k: "pillar",
        at: 0.7741,
        side: -36
      },
      {
        k: "board_left",
        at: 0.91021,
        side: 24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 45.8,
      or: 48.2,
      argent: 55.4,
      bronze: 65
    }
  },
  {
    // Chapitre 3 · 1/6 — SPRINT EN MOTO (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : descente en moto vers le lagon. Deux sauts à anneau turbo (le second se reçoit
    // sur une PLAQUE, un banc de sable), chicanes rapides entre les deux, route large sous un portique, très grand virage plat, CROISEMENT traversé deux fois (boucle de trois
    // virages géants), grand S ; deux pyramides de roche à l'arrivée. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement : trois virages géants RELEVÉS.
    id: "lagon",
    name: "Lagon Turquoise",
    decor: "isles",
    difficulty: 1,
    profil: "sprint",
    appris: "D\xE9part : en moto, descente vers le lagon. Au programme : deux sauts \xE0 anneau turbo (le second re\xE7u sur une plaque), chicanes rapides, route large sous un portique, croisement travers\xE9 deux fois (boucle relev\xE9e), grand S.",
    goal: {
      id: "rings",
      n: 2
    },
    opts: {
      l: 8
    },
    params: {
      veh0: "moto"
    },
    pilot: {
      vCap: 66
    },
    script: "start*1 [cdi1] [dn2] [dn2] [cdo2] B S [crv1] UU GR2 DD [cdo1] B2 ZR4 S ZL4 S [crv1] UU GR2 V-2 [plate3]*10 S B C*2 WI W WO S HL S JX S4 XBR XBR XBR S2 C*3 S JX ZZR S B2 finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.1307,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.19912,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.35526,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.35175,
        side: 36
      },
      {
        k: "pillar",
        at: 0.35175,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.40088,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.45526,
        side: -24,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.96404,
        side: 28
      },
      {
        k: "pyramidS",
        at: 0.96404,
        side: -28
      }
    ],
    medals: {
      cristal: 45.9,
      or: 48.3,
      argent: 55.5,
      bronze: 65.2
    }
  },
  {
    // Chapitre 5 · 1/6 — SPRINT (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : sur la glace (glace, trois boosters, glace). Vague douce, grand S, très grand virage plat,
    // route large sous un portique entre des colonnes de glace, chicane rapide, second très grand virage plat, un TUBE qui tourne à droite puis à gauche, descente, chicane rapide ;
    // blocs de glace à l'arrivée. Aucun virage serré.
    id: "aurore",
    name: "Aurore Naissante",
    decor: "polar",
    difficulty: 1,
    profil: "sprint",
    appris: "D\xE9part : sur la glace, glace, trois boosters, glace. Au programme : grand S, tr\xE8s grands virages plats, route large sous un portique, chicanes rapides, tube qui tourne \xE0 droite puis \xE0 gauche, blocs de glace.",
    goal: {
      id: "under",
      t: 48.5
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 I2 B3 I2 S [crs1] S2 [cds1] B ZZR S2 HR S3 B C*3 WI W3 WO S ZR4 S2 HL S2 TI TM2 TRR TM TLL TM2 TO S B [cdi1] [dn2] [cdo1] S ZL4 S2 B2 finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.168,
        side: -20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.344,
        side: 0,
        s: 2
      },
      {
        k: "pillarThin",
        at: 0.338,
        side: 36
      },
      {
        k: "pillarThin",
        at: 0.338,
        side: -36
      },
      {
        k: "board_right",
        at: 0.392,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.52,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.862,
        side: 20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.95,
        side: 28
      },
      {
        k: "slab",
        at: 0.95,
        side: -28
      }
    ],
    medals: {
      cristal: 45.4,
      or: 47.8,
      argent: 54.9,
      bronze: 64.5
    }
  },
  {
    // Chapitre 2 · 1/6 — SPRINT (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → rampe de lancement avec un anneau turbo dans le saut. Puis un slalom
    // de chicanes rapides, une vague douce, le pont de lianes sans bordures à plus de 230 km/h, un S de virages relevés, une clairière (route large de 56 m sous un portique entre
    // quatre piliers) et un CROISEMENT traversé deux fois (boucle de trois virages géants). Chevrons avant les chicanes et les virages, panneau danger avant le croisement. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement MONTE d'un niveau puis redescend (virages géants inclinés).
    id: "lianes",
    name: "Lianes N\xE9on",
    decor: "jungle",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : trois boosters \u2192 rampe de lancement avec anneau turbo dans le saut. Au programme : chicanes rapides, pont de lianes sans bordures \xE0 plus de 230 km/h, S relev\xE9, route large sous un portique, croisement travers\xE9 deux fois, boucle en pente.",
    goal: {
      id: "rings",
      n: 1
    },
    opts: {
      l: 3
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 UU GR2 DD [cdo1] B2 ZR4 S ZL4 [crs1] S2 [cds1] B S2_ B_ S2_ BR S2 B BL S2 C*3 WI W WO S JX S4 XUR1 XR XDR1 S2 C*3 S JX S B2 finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.10948,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.19526,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.62415,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.61738,
        side: 36
      },
      {
        k: "pillar",
        at: 0.61738,
        side: -36
      },
      {
        k: "pillar",
        at: 0.63318,
        side: 36
      },
      {
        k: "pillar",
        at: 0.63318,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.65124,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.72573,
        side: -24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 46.2,
      or: 48.6,
      argent: 55.9,
      bronze: 65.6
    }
  },
  {
    // Chapitre 4 · 1/6 — SPEEDWAY (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : DÉPART SUR UN TAPIS ROULANT à +200 km/h (trois cases) entre deux façades : la voiture
    // est lancée à près de 290 km/h sans un seul booster. Très grands virages relevés, avenue large sous un portique, chicane rapide, wall-ride sur la façade d'une tour, grand S,
    // CROISEMENT traversé deux fois (boucle de trois virages géants) et seconde avenue large sous un portique. Aucun virage serré ; objectif : ne toucher aucune bordure.
    // 0.11.4 (familles) : la boucle du croisement : virages géants relevé, plat, relevé.
    id: "neons",
    name: "N\xE9ons Express",
    decor: "city",
    difficulty: 2,
    profil: "speedway",
    appris: "D\xE9part : tapis roulant \xE0 +200 km/h entre deux fa\xE7ades, sans booster. Au programme : tr\xE8s grands virages relev\xE9s, avenue large sous un portique, chicane rapide, wall-ride sur une tour, grand S, croisement travers\xE9 deux fois (deux virages g\xE9ants relev\xE9s).",
    goal: {
      id: "speed",
      v: 310
    },
    opts: {
      l: 4
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 S3.t201 S BRR S2 B BLL S2 WI W2 WO S ZR4 S C*2 B [tr02l] S4> [tr20l] BRR S2 ZZL S B BLL S2 JX S4 XBR XR XBR S2 C*3 S JX S B WI W WO S B2 finish*2",
    obst: [
      {
        k: "wallS",
        at: 0.02559,
        side: 26,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.02559,
        side: -26,
        rot: Math.PI / 2
      },
      {
        k: "gantry",
        at: 0.21231,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.20816,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.20816,
        side: -36
      },
      {
        k: "board_right",
        at: 0.23582,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.46819,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.59405,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.6397,
        side: -24,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.94952,
        side: 0,
        s: 2
      }
    ],
    medals: {
      cristal: 54,
      or: 56.8,
      argent: 65.3,
      bronze: 76.7
    }
  },
  {
    // Chapitre 6 · 1/6 — SPRINT (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, une colline douce (trois demi-niveaux montants puis descendants). Dos
    // d'âne, chicanes rapides, S relevé, deux pyramides de lave, route large sous un portique entre des piliers de basalte, très grand virage plat, TUBE qui tourne à droite puis à
    // gauche, descente, grand S. Aucun virage serré.
    id: "braises",
    name: "Braises",
    decor: "volcano",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : deux boosters, une colline douce. Au programme : chicanes rapides, S relev\xE9, route large sous un portique, tr\xE8s grand virage plat, tube qui tourne \xE0 droite puis \xE0 gauche, grand S.",
    goal: {
      id: "under",
      t: 47
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 GU3 GD3 B S [crs1] S2 [cds1] B ZR4 S ZL4 BR S BL S B C*3 WI W2 WO S2 HL S2 TI TM TRR TM TLL TM TO S B [cdi1] [dn2] [cdo1] S ZZR S B2 finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.19,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.27,
        side: 20,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.47,
        side: 28
      },
      {
        k: "pyramidS",
        at: 0.47,
        side: -28
      },
      {
        k: "gantry",
        at: 0.516,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.51,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.51,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.6,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.893,
        side: -20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 44,
      or: 46.4,
      argent: 53.3,
      bronze: 62.6
    }
  },
  {
    // Chapitre 1 · 2/6 — SPEEDWAY (0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : un booster et la vallée s'élargit aussitôt (route de 56 m sous un portique en poutres).
    // Trois fois la vallée s'élargit et se resserre, chaque fois sous un portique ; virages géants pris au-dessus de 200 km/h, chicanes rapides, wall-ride de 6 cases sur la paroi
    // du canyon le long d'une rangée de piliers, bifurcation (voie directe, ou grand saut à gauche). Chevrons avant les virages. Aucun virage serré.
    // 0.11.3 (wall-ride) : wall-ride en slalom : un bloc sur le bas du mur (passer dessus), puis un sur le haut (passer dessous).
    id: "canyon",
    name: "Canyon Corail",
    decor: "desert",
    difficulty: 2,
    profil: "speedway",
    appris: "D\xE9part : un booster \u2192 la vall\xE9e s\u2019\xE9largit aussit\xF4t (route de 56 m). Au programme : trois routes larges sous des portiques, virages g\xE9ants au-dessus de 200 km/h, chicanes rapides, wall-ride en slalom entre deux blocs, bifurcation : voie directe ou grand saut.",
    goal: {
      id: "speed",
      v: 250
    },
    opts: {
      l: 8
    },
    pilot: {
      vCap: 72
    },
    script: "start B WI W2 WO XR S ZR4 S2 [tr02l] S6> [tr20l] S C WI W WO XR S2 SPLL S4 ALT U G2 D MRG S2 XR WI W WO S ZL4 XL S2 B finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.048,
        side: 0,
        s: 2
      },
      {
        k: "gantry",
        at: 0.472,
        side: 0,
        s: 2
      },
      {
        k: "gantry",
        at: 0.788,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.3,
        side: -24
      },
      {
        k: "pillarBase",
        at: 0.33,
        side: -24
      },
      {
        k: "pillarBase",
        at: 0.36,
        side: -24
      },
      {
        k: "board_right",
        at: 0.095,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.505,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.735,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.905,
        side: 24,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.30991,
        wall: "bas",
        s: 2
      },
      {
        k: "block",
        at: 0.3629,
        wall: "haut",
        s: 2
      }
    ],
    medals: {
      cristal: 45.2,
      or: 47.6,
      argent: 54.7,
      bronze: 64.2
    }
  },
  {
    // Chapitre 7 · 1/6 — SPRINT (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : booster et sas en tube, puis une plaque de BASSE GRAVITÉ (40 %) : le grand saut à anneau
    // turbo traverse un vide de cinq cases et se reçoit cinq niveaux plus bas, sur une PLAQUE d'amarrage entre deux modules. Gravité normale, chicanes rapides, très grand virage
    // plat, route large sous un portique, CROISEMENT traversé deux fois (boucle de trois virages géants). Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement monte d'un demi-niveau puis redescend.
    id: "quai",
    name: "Quai d\u2019Amarrage",
    decor: "orbit",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : booster et sas en tube, puis basse gravit\xE9. Au programme : grand saut \xE0 anneau turbo re\xE7u sur une plaque d\u2019amarrage, chicanes rapides, route large sous un portique, croisement travers\xE9 deux fois, boucle en pente.",
    goal: {
      id: "rings",
      n: 1
    },
    opts: {
      l: 14
    },
    pilot: {
      vCap: 66
    },
    script: "start*3 B TI TM TO B S.g40 [crs1] UU GR2 G5 V-5 [plate3]*10 S7 S.g100 B C*2 ZR4 S ZL4 S HR S WI W WO S JX S4 XUR0 XR XDR0 S2 C*3 S JX B [cdi1] [dn2] [cdo1] B2 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.12976,
        side: 18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.20119,
        side: 60
      },
      {
        k: "block",
        at: 0.20119,
        side: -60
      },
      {
        k: "board_right",
        at: 0.32976,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.42024,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.56071,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.55595,
        side: 36
      },
      {
        k: "pillar",
        at: 0.55595,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.59405,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.67024,
        side: -24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 47.3,
      or: 49.8,
      argent: 57.2,
      bronze: 67.2
    }
  },
  {
    // Chapitre 1 · 3/6 — ACROBATIQUE (0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : chute libre immédiate, depuis l'arrêt (la voiture quitte la plateforme de départ et se
    // réceptionne sur une descente à 38°). Cinq sauts : quatre se reçoivent sur des PLAQUES bordées sur leurs côtés (dont un saut qui retombe deux niveaux plus bas, sans rampe de réception),
    // des chicanes longues entre les sauts, un wall-ride sur le mur gauche, une rampe à 38°, une bifurcation (sauter la terrasse ou descendre la pente) et un dernier saut à travers un anneau turbo. Chaque checkpoint
    // (entre deux pylônes) est suivi de deux boosters avant la rampe : on peut repartir À L'ARRÊT de chacun. Chevrons de montée avant les rampes.
    id: "tremplins",
    name: "Tremplins du Cr\xE9puscule",
    decor: "desert",
    difficulty: 2,
    profil: "acrobatique",
    appris: "D\xE9part : chute libre (la voiture quitte la plateforme de d\xE9part, \xE0 l\u2019arr\xEAt). Au programme : cinq sauts re\xE7us sur des plaques, chicanes, wall-ride, rampe \xE0 38\xB0, bifurcation : sauter la terrasse ou descendre la pente, dernier saut dans un anneau.",
    goal: {
      id: "perfect",
      n: 1
    },
    opts: {
      l: 24
    },
    pilot: {
      vCap: 60
    },
    script: "start V-5 [dn4] [cdo2] S C*3 B2 S [crv1] UU G2 DD [cdo1] [plate3]*10 ZR3 S C*3 B2 S [crv1] UU G2 V-2 [plate3]*10 S XR S [tr01s] S2< [tr10s] S C*3 B2 S [crv2] UX G2 DX DX [cdo2] [plate3]*10 ZL3 SPL S2 G1 V-2 S ALT [dn2] S3 MRG S XL S C*3 B2 S UU GR2 DD [cdo1] [plate2]*10 S2 finish",
    obst: [
      {
        k: "board_up",
        at: 0.1,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.31,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.495,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.875,
        side: -18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 55.9,
      or: 58.9,
      argent: 67.7,
      bronze: 79.5
    }
  },
  {
    // Chapitre 4 · 3/6 — ROLLERCOASTER (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → deux loopings décalés (droite, gauche). Wall-ride à gauche, chicane
    // longue, virage relevé, wall-ride à droite, grand looping, avenue large sous un portique, LOOPING MODULAIRE (deux murs de chaque côté), plongeon à 38°, TUBE qui tourne à droite
    // puis à gauche, chicane longue. Panneaux danger avant les loopings et le tube.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : sur le bas du mur gauche (passer dessus), sur le haut du mur droit (passer dessous).
    id: "hyper",
    name: "Hyperboucle",
    decor: "city",
    difficulty: 3,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters \u2192 deux loopings d\xE9cal\xE9s. Au programme : wall-rides des deux c\xF4t\xE9s, un bloc sur chaque mur, chicane longue, grand looping, avenue large sous un portique, looping modulaire, plongeon \xE0 38\xB0, tube qui tourne.",
    goal: {
      id: "air",
      t: 2
    },
    opts: {
      l: 12
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 O OL S2 B3 [tr01s] S4< [tr10s] S ZR3 S BR S2 B [tr02s] S4> [tr20s] S C*1 B OB S2 WI W WO S LPR2 S B [cdi2] DX [cdo2] S TI TM TRR TM TLL TM TO S ZL3 S B2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.025,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.28,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.49,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.581,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.576,
        side: 36
      },
      {
        k: "pillar",
        at: 0.576,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.6,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.762,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.925,
        side: 20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.23745,
        wall: "bas",
        s: 2
      },
      {
        k: "block",
        at: 0.43257,
        wall: "haut",
        s: 2
      }
    ],
    medals: {
      cristal: 49.6,
      or: 52.3,
      argent: 60.1,
      bronze: 70.5
    }
  },
  {
    // Chapitre 2 · 2/6 — SPEEDWAY (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : départ dans un tube accélérateur de trois sections. Très grands virages relevés, deux
    // routes larges sous des portiques (la canopée s'ouvre), un grand S, un wall-ride de cinq cases sur un tronc, une chicane longue, puis un TUBE qui tourne à droite puis à gauche
    // entre les branches. Chevrons avant les chicanes, panneau danger avant le tube. Aucun virage serré.
    // 0.11.3 (wall-ride) : wall-ride en slalom sur le tronc : un bloc en bas, puis un en haut.
    id: "canopee",
    name: "Canop\xE9e",
    decor: "jungle",
    difficulty: 3,
    profil: "speedway",
    appris: "D\xE9part : dans un tube acc\xE9l\xE9rateur de trois sections. Au programme : tr\xE8s grands virages relev\xE9s, deux routes larges sous des portiques, grand S, wall-ride en slalom sur un tronc, chicane longue, tube qui tourne \xE0 droite puis \xE0 gauche.",
    goal: {
      id: "under",
      t: 62
    },
    opts: {
      l: 5
    },
    pilot: {
      vCap: 64
    },
    script: "start*3 TI TM3.b TO BRR S B BLL S WI W2 WO S [crs1] S2 [cds1] S ZZR S [tr01l] S5< [tr10l] C*2 B BRR S ZL3 S [crs1] S [cds1] B BLL S2 TI TM TRR TM TLL TM TO S BRR S B WI W WO BLL S2 B2 finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.231,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.225,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.225,
        side: -36
      },
      {
        k: "board_right",
        at: 0.29,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.505,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.652,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.887,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.887,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.887,
        side: -36
      },
      {
        k: "block",
        at: 0.37583,
        wall: "bas",
        s: 2
      },
      {
        k: "block",
        at: 0.4012,
        wall: "haut",
        s: 2
      }
    ],
    medals: {
      cristal: 58,
      or: 61.1,
      argent: 70.2,
      bronze: 82.4
    }
  },
  {
    // Chapitre 2 · 3/6 — ACROBATIQUE (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et un champignon rebondissant (rebond à 200 %). Quatre rebonds en
    // escalier : chacun envoie la voiture deux niveaux plus haut, sur une PLAQUE bordée (trois grandes, une moyenne), suivie d'un grand virage et d'un checkpoint entre deux pylônes ;
    // chicanes longues entre les rebonds, descente à 38°, chicane rapide. Panneaux de montée avant chaque champignon. Réception parfaite possible à chaque rebond.
    id: "spores",
    name: "Spores",
    decor: "jungle",
    difficulty: 3,
    profil: "acrobatique",
    appris: "D\xE9part : deux boosters \u2192 un champignon rebondissant. Au programme : quatre rebonds en escalier re\xE7us sur des plaques, deux niveaux plus haut \xE0 chaque fois, chicanes longues entre les rebonds, descente \xE0 38\xB0, chicane rapide.",
    goal: {
      id: "perfect",
      n: 3
    },
    opts: {
      l: 2
    },
    script: "start*1 B2 S.j200 G1 V2 [plate3]*10 S2 RR C*3 B2 S.j200 G1 V2 [plate3]*10 S2 LL ZR3 C*3 B2 S.j200 G1 V2 [plate3]*10 S2 RR S ZL3 C*3 B2 S.j200 G1 V2 [plate2]*10 S2 LL S B [cdi2] DX [cdo2] B ZR4 S [crs1] S [cds1] B2 finish*3",
    obst: [
      {
        k: "board_up",
        at: 0.035,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.185,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.395,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.618,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.292,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.515,
        side: 20,
        rot: Math.PI
      },
      {
        k: "sign_down",
        at: 0.745,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 47.3,
      or: 49.7,
      argent: 57.2,
      bronze: 67.2
    }
  },
  {
    // Chapitre 3 · 2/6 — TECHNIQUE EN BATEAU (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : plaque bateau, puis des lacets sur l'eau. Retour à la voiture, wall-ride,
    // épingle, ROUTE ÉTROITE (12 m) sur une jetée entre des piliers fins, virages serrés, lacets descendants, deux chicanes serrées, CROISEMENT traversé deux fois (boucle de virages
    // serrés) ; on finit en bateau sur l'eau, pour l'objectif.
    id: "recif",
    name: "R\xE9cif",
    decor: "isles",
    difficulty: 3,
    profil: "technique",
    appris: "D\xE9part : plaque bateau, puis des lacets sur l\u2019eau. Au programme : wall-ride, \xE9pingle, route \xE9troite sur une jet\xE9e, chicanes serr\xE9es, croisement travers\xE9 deux fois, retour au bateau pour finir sur l\u2019eau.",
    goal: {
      id: "vehicle",
      v: "boat"
    },
    opts: {
      l: 4
    },
    pilot: {
      vCap: 60
    },
    script: "start*3 S.n S2.a R.a L.a R.a L.a S.a S.n B2 S [tr01s] S2< [tr10s] S3 R R B S2 NI N2 NO L S L B S3 [cvd05] [cvdL05] B ZR S ZL B C*1 JX R C*3 R R S JX R S B S C*3 S.n S2.a R.a L.a R.a L.a S2.a finish*2",
    obst: [
      {
        k: "sign_uturn",
        at: 0.318,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.38,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.405,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.405,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.42,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.42,
        side: -14
      },
      {
        k: "board_right",
        at: 0.575,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.625,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.688,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 59.7,
      or: 62.9,
      argent: 72.3,
      bronze: 84.8
    }
  },
  {
    // Chapitre 3 · 3/6 — ACROBATIQUE (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters, plaque DELTAPLANE et grand saut à anneau turbo (on plane jusqu'à la
    // descente). Retour à la voiture, saut à anneau reçu sur une PLAQUE, chicane longue, montée en hélice autour du phare (quatre grandes courbes montantes), route large au sommet sous
    // un portique, descente à 38°, chicane longue et dernier saut à anneau reçu sur une plaque.
    id: "phare",
    name: "Phare",
    decor: "isles",
    difficulty: 3,
    profil: "acrobatique",
    appris: "D\xE9part : plaque deltaplane, grand saut \xE0 anneau turbo. Au programme : saut re\xE7u sur une plaque, chicane longue, h\xE9lice autour du phare, route large au sommet, descente \xE0 38\xB0, dernier saut re\xE7u sur une plaque.",
    goal: {
      id: "rings",
      n: 2
    },
    opts: {
      l: 4
    },
    script: "start*2 B3 S.e UU GR4 DD S5 S.e S C*3 B2 S [crv1] UU GR1 V-2 [plate3]*10 S ZR3 S2 CBR2 CBR2 CBR2 CBR2 S C*3 WI W WO B [cdi2] DX [cdo2] B ZL3 S2 [crv1] UU GR1 V-2 [plate2]*10 S2 B finish*1",
    obst: [
      {
        k: "board_up",
        at: 0.29,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.372,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.47,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.664,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.658,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.658,
        side: -36
      },
      {
        k: "sign_down",
        at: 0.705,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.77,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.87,
        side: -18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 50.1,
      or: 52.7,
      argent: 60.7,
      bronze: 71.2
    }
  },
  {
    // Chapitre 2 · 4/6 — TECHNIQUE (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : bifurcation, la voie de droite passe sur une plaque MOTO. Lacets descendants, une route
    // ÉTROITE (12 m) entre des piliers fins, un wall-ride, des épingles en S, deux chicanes serrées, un CROISEMENT traversé deux fois (boucle de virages serrés autour) et une seconde
    // route étroite avant l'arrivée. Le circuit se finit en moto pour l'objectif.
    id: "serpent",
    name: "Serpent",
    decor: "jungle",
    difficulty: 3,
    profil: "technique",
    appris: "D\xE9part : bifurcation, la voie de droite passe sur une plaque moto. Au programme : lacets descendants, route \xE9troite entre des piliers, wall-ride, \xE9pingles en S, chicanes serr\xE9es, croisement travers\xE9 deux fois, seconde route \xE9troite.",
    goal: {
      id: "vehicle",
      v: "moto"
    },
    opts: {
      l: 8
    },
    script: "start*2 Y2.o B S [cvd05] [cvdL05] [cvd05] [cvdL05] B S NI N2 NO S.o S [tr01s] S2< [tr10s] S R L R L B S2 C*3 ZR S ZL B JX R C*3 R R S JX B S2 C S.o S R L R L B NI N NO S2 B finish*1",
    obst: [
      {
        k: "board_warn",
        at: 0.2,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.226,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.226,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.245,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.245,
        side: -14
      },
      {
        k: "board_right",
        at: 0.524,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.578,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.628,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.892,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 51.5,
      or: 54.2,
      argent: 62.4,
      bronze: 73.2
    }
  },
  {
    // Chapitre 6 · 2/6 — SPEEDWAY (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : un booster et un S relevé. Route large sous un portique, très grands virages relevés,
    // chicane rapide, wall-ride à droite, colonnes de basalte, descente, grand S, TUBE qui tourne à droite puis à gauche dans la coulée. Aucun virage serré ; objectif : ne toucher
    // aucune bordure.
    id: "coulee",
    name: "Coul\xE9e Ardente",
    decor: "volcano",
    difficulty: 3,
    profil: "speedway",
    appris: "D\xE9part : un booster et un S relev\xE9. Au programme : route large sous un portique, tr\xE8s grands virages relev\xE9s, chicane rapide, wall-ride, descente, grand S, tube qui tourne dans la coul\xE9e.",
    goal: {
      id: "speed",
      v: 240
    },
    opts: {
      l: 12
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 B BR S BL S WI W2 WO S BRR S B ZR4 S [tr02l] S4> [tr20l] BLL S2 C*2 B [cdi1] [dn2] [cdo1] ZZL S BRR S TI TM TRR TM TLL TM TO S BLL B2 finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.14,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.134,
        side: 36
      },
      {
        k: "pillar",
        at: 0.134,
        side: -36
      },
      {
        k: "board_right",
        at: 0.258,
        side: -20,
        rot: Math.PI
      },
      {
        k: "pillarBase",
        at: 0.52,
        side: 26
      },
      {
        k: "pillarBase",
        at: 0.52,
        side: -26
      },
      {
        k: "board_left",
        at: 0.577,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.7,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 45.4,
      or: 47.8,
      argent: 54.9,
      bronze: 64.5
    }
  },
  {
    // Chapitre 7 · 2/6 — TECHNIQUE EN MOTO (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : plaque MOTO, booster, épingles. Coursive ÉTROITE (12 m) entre des piliers
    // fins, deux chicanes serrées, wall-ride, deux modules en dalles, CROISEMENT traversé deux fois (boucle de virages serrés), seconde coursive étroite, descente. Le circuit se
    // finit en moto, pour l'objectif.
    id: "navette",
    name: "Navette",
    decor: "orbit",
    difficulty: 3,
    profil: "technique",
    appris: "D\xE9part : plaque moto, booster, \xE9pingles. Au programme : coursive \xE9troite entre des piliers, chicanes serr\xE9es, wall-ride, croisement travers\xE9 deux fois, seconde coursive \xE9troite.",
    goal: {
      id: "vehicle",
      v: "moto"
    },
    opts: {
      l: 8
    },
    script: "start*2 S.o B R L R L B S2 C*3 B NI N2 NO S R S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S NI N NO [cdi1] [dn2] [cdo1] S B finish*1",
    obst: [
      {
        k: "board_warn",
        at: 0.185,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.206,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.206,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.222,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.222,
        side: -14
      },
      {
        k: "board_right",
        at: 0.325,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.383,
        side: 16,
        rot: Math.PI
      },
      {
        k: "slab",
        at: 0.58,
        side: 24
      },
      {
        k: "slab",
        at: 0.58,
        side: -24
      },
      {
        k: "board_warn",
        at: 0.7,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.853,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 43.2,
      or: 45.4,
      argent: 52.2,
      bronze: 61.3
    }
  },
  {
    // Chapitre 4 · 2/6 — SPRINT (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : boulevard sans bordures, boosters. Dos d'âne, chicanes rapides, tunnel, très grand virage
    // plat, deux immeubles en blocs, avenue large sous un portique, chicanes longues, descente, un TUBE qui tourne à droite puis à gauche sous la ville, grand S. Aucun virage serré.
    id: "boulevard",
    name: "Boulevard Sans Fin",
    decor: "city",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : boulevard sans bordures, boosters. Au programme : chicanes rapides, tunnel, tr\xE8s grand virage plat, avenue large sous un portique, chicanes longues, tube qui tourne sous la ville, grand S.",
    goal: {
      id: "under",
      t: 47.5
    },
    opts: {
      l: 4
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2_ S3_ B_ S [crs1] S2 [cds1] B ZR4 S ZL4 S B2# S2# C*3 B S3 HR S2 WI W2 WO S ZR3 S2 ZL3 B [cdi1] [dn2] [cdo1] S TI TM TRR TM TLL TM TO S ZZR S B2 finish*1",
    obst: [
      {
        k: "board_right",
        at: 0.15,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.225,
        side: 20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.38,
        side: 28
      },
      {
        k: "block",
        at: 0.38,
        side: -28
      },
      {
        k: "gantry",
        at: 0.464,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.458,
        side: 36
      },
      {
        k: "pillar",
        at: 0.458,
        side: -36
      },
      {
        k: "board_right",
        at: 0.5,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.676,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 44.4,
      or: 46.8,
      argent: 53.8,
      bronze: 63.1
    }
  },
  {
    // Chapitre 1 · 4/6 — ROLLERCOASTER (spirale ; placé avant Lac Gelé pour que deux Rollercoasters ne se suivent pas ; 0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture :
    // trois boosters puis directement un LOOPING MODULAIRE (deux murs de chaque côté). Hélice montante de quatre grandes courbes inclinées (16 niveaux), checkpoint au sommet, plongeon
    // à 38°, slalom de wall-rides et chicanes longues, virage géant, un TUBE qui tourne à gauche puis à droite, bifurcation (tout droit, ou par le mur de droite), deux autres loopings
    // modulaires (quatre murs, puis aucun) ; arrivée sous une arche. Panneaux danger avant les loopings, chevrons avant les virages géants.
    id: "spirale",
    name: "Spirale Prismatique",
    decor: "desert",
    difficulty: 3,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters \u2192 directement un looping modulaire. Au programme : h\xE9lice de 16 niveaux, plongeon \xE0 38\xB0, wall-rides et chicanes, tube qui tourne, bifurcation : tout droit ou par le mur, trois loopings modulaires de hauteurs diff\xE9rentes.",
    goal: {
      id: "section",
      a: 2,
      t: 36.6
    },
    opts: {
      l: 2
    },
    pilot: {
      vCap: 52
    },
    script: "start B3 LPR2 S B CBR4 CBR4 CBR4 CBR4 S C [cdi2] DX DX DX [cdo2] B S [tr01s] S2< [tr10s] S ZR3 [tr02s] S3> [tr20s] S XL S C B TI TM TRR TM TLL TM TO S SPL S4 ALT [tr02s] S2> [tr20s] MRG S XR B S LPL4 S ZL3 [tr01s] S3< [tr10s] S B LPR0 S B2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.02,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.675,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.912,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.405,
        side: 24,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.647,
        side: -24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 68.9,
      or: 72.5,
      argent: 83.4,
      bronze: 97.9
    }
  },
  {
    // Chapitre 1 · 4/6 — TECHNIQUE (0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : une route étroite (12 m) qui mène à une épingle sur la glace. Deux NŒUDS EN 8 :
    // la route repasse chaque fois par le même croisement (lacets serrés autour), des chicanes en S, une seconde route étroite après le wall-ride, de la glace avant les épingles,
    // un checkpoint dans un virage et une bifurcation (ligne droite verglacée, ou détour qui accroche). Panneaux danger avant les croisements, demi-tour avant une épingle.
    id: "verglas",
    name: "Lac Gel\xE9",
    decor: "desert",
    difficulty: 3,
    profil: "technique",
    appris: "D\xE9part : sur une route \xE9troite, \xE9pingle sur la glace. Au programme : virages serr\xE9s, deux n\u0153uds en 8 par des croisements, chicanes en S, wall-ride, seconde route \xE9troite, glace avant les \xE9pingles, bifurcation : ligne verglac\xE9e ou d\xE9tour qui accroche.",
    goal: {
      id: "turbo",
      n: 2
    },
    opts: {
      l: 6
    },
    script: "start NI N NO L I B R L S B JX R C*3 R R S JX R B S2 L ZR ZL R S B C S R L JX L C*3 L L S JX L B S2 [tr01s] S2< [tr10s] NI N2 NO R S L B I S3 KR S R S2 B C SPLL I3 ALT S3 MRG S L B S2 R [cvd1] S KL S2 B finish",
    obst: [
      {
        k: "board_left",
        at: 0.03,
        side: 12,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.112,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.373,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.252,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.28,
        side: 16,
        rot: Math.PI
      },
      {
        k: "sign_uturn",
        at: 0.62,
        side: 12,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 79.2,
      or: 83.4,
      argent: 95.9,
      bronze: 112.6
    }
  },
  {
    // Chapitre 5 · 2/6 — ACROBATIQUE (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : glace, deux boosters, premier rebond (100 %). Quatre rebonds de plus en plus forts
    // (100, 150, 200, 200 %) qui descendent chacun de deux niveaux : deux se reçoivent sur la glace, deux sur des PLAQUES (des plaques de banquise, entre des blocs de glace) ;
    // wall-ride, chicanes longues, descente à 38°, route large sous un portique. Panneaux de montée avant chaque rebond.
    id: "banquise",
    name: "Banquise Rebondissante",
    decor: "polar",
    difficulty: 3,
    profil: "acrobatique",
    appris: "D\xE9part : glace, deux boosters, premier rebond. Au programme : quatre rebonds de plus en plus forts, r\xE9ceptions sur la glace et sur des plaques de banquise, wall-ride, chicanes longues, descente \xE0 38\xB0, route large.",
    goal: {
      id: "under",
      t: 47.5
    },
    opts: {
      l: 28
    },
    pilot: {
      vCap: 60
    },
    script: "start*3 I B2 S.j100 G1 V-2 S3.i C*3 B2 S.j150 G2 V-2 [plate3]*10 S C*3 B2 S.j200 G2 V-2 S3.i C*3 B2 S.j200 G2 V-2 [plate3]*10 S [tr01s] S3< [tr10s] S2 ZL3 S [cdi2] DX [cdo2] S2 ZR3 S WI W2 WO S ZL3 S B2 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.05,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.155,
        side: -18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.2,
        side: 60
      },
      {
        k: "block",
        at: 0.2,
        side: -60
      },
      {
        k: "board_up",
        at: 0.258,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.36,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.58,
        side: 20,
        rot: Math.PI
      },
      {
        k: "sign_down",
        at: 0.655,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.728,
        side: -20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.83,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.825,
        side: 36
      },
      {
        k: "pillar",
        at: 0.825,
        side: -36
      }
    ],
    medals: {
      cristal: 44,
      or: 46.3,
      argent: 53.2,
      bronze: 62.5
    }
  },
  {
    // Chapitre 2 · 5/6 — ROLLERCOASTER (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : départ AU PLAFOND (dans les racines), trois boosters, puis le mur gauche. Slalom
    // plafond → mur droit → plafond → mur gauche, plongeon à 38°, chicane longue, LOOPING MODULAIRE (deux murs de chaque côté), très grand virage relevé, dérive et vent, route large
    // sous un portique, un TUBE qui tourne à droite puis à gauche, chicane longue et double looping.
    id: "racines",
    name: "Racines Boueuses",
    decor: "jungle",
    difficulty: 3,
    profil: "rollercoaster",
    appris: "D\xE9part : au plafond, dans les racines, trois boosters puis le mur gauche. Au programme : slalom plafond-murs, plongeon \xE0 38\xB0, looping modulaire, route large sous un portique, tube qui tourne, double looping.",
    goal: {
      id: "section",
      a: 1,
      b: 2,
      t: 22.9
    },
    opts: {
      l: 10
    },
    script: "start^ B3^ [tr31s] S< [tr10s] [tr02s] S> [tr23s] S^ [tr31s] S< [tr10s] S C*1 B [cdi2] DX [cdo2] S ZR3 S LPR2 S BLL S S.d S.w100 S WI W WO S C*3 B2 TI TM TRR TM TLL TO S ZL3 B3 OD S2 B finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.288,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.335,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.58,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.575,
        side: 36
      },
      {
        k: "pillar",
        at: 0.575,
        side: -36
      },
      {
        k: "board_left",
        at: 0.78,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.845,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 49.8,
      or: 52.4,
      argent: 60.2,
      bronze: 70.7
    }
  },
  {
    // Chapitre 5 · 3/6 — TECHNIQUE (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : descente à 38° vers le glacier. Lacets sur la glace, route ÉTROITE (12 m) entre des
    // stalagmites, wall-ride, bosse AIMANTÉE (la voiture reste collée) entre deux cales de glace, deux chicanes serrées, épingles, CROISEMENT traversé deux fois (boucle de virages
    // serrés). Panneaux danger avant la route étroite et le croisement.
    id: "glacier",
    name: "Glacier Magn\xE9tique",
    decor: "polar",
    difficulty: 4,
    profil: "technique",
    appris: "D\xE9part : descente \xE0 38\xB0 vers le glacier. Au programme : lacets sur la glace, route \xE9troite entre des stalagmites, wall-ride, bosse aimant\xE9e, chicanes serr\xE9es, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 12
    },
    script: "start*1 [cdi2] DX [cdo2] S2 I S2 R B S2 L B S I S2 R S L C*3 B S NI N2 NO S [tr01s] S2< [tr10s] S2 R B S.m [crs1].m S [cds1].m L B ZR S ZL B S I S2 R S2 L B S2 JX R C*3 R R S JX R S2 B finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.31,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.332,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.332,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.345,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.345,
        side: -14
      },
      {
        k: "wedge",
        at: 0.53,
        side: 24
      },
      {
        k: "wedge",
        at: 0.53,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.6,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.645,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.83,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 61.2,
      or: 64.5,
      argent: 74.1,
      bronze: 87
    }
  },
  {
    // Chapitre 4 · 4/6 — TECHNIQUE (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : booster puis une montée en lacets (deux courbes montantes serrées). Épingles sans
    // bordures, quai ÉTROIT (12 m) entre des colonnes, wall-ride, chicane de tunnels, deux chicanes serrées, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers
    // l'arrivée.
    id: "metro",
    name: "M\xE9tro A\xE9rien",
    decor: "city",
    difficulty: 4,
    profil: "technique",
    appris: "D\xE9part : booster puis mont\xE9e en lacets. Au programme : \xE9pingles sans bordures, quai \xE9troit entre des colonnes, wall-ride, chicane de tunnels, chicanes serr\xE9es, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 2
    },
    script: "start*1 B CVR2 CVR2 S B R_ L_ R_ L_ S B C*3 B S2 R S R B S NI N2 NO S [tr01s] S2< [tr10s] S B L S R# L# R# L# S2# B ZR S ZL B JX R C*3 R R S JX R S B [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "board_warn",
        at: 0.3,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.322,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.322,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.337,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.337,
        side: -14
      },
      {
        k: "board_right",
        at: 0.645,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.7,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.75,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 55.5,
      or: 58.4,
      argent: 67.2,
      bronze: 78.9
    }
  },
  {
    // Chapitre 6 · 3/6 — TECHNIQUE (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : plaque de dérive (deux cases), booster. Épingles en dérive, route ÉTROITE (12 m) entre
    // des colonnes de basalte, wall-ride, deux murets, chicanes serrées, virage en dérive, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: "basalte",
    name: "Champs de Basalte",
    decor: "volcano",
    difficulty: 4,
    profil: "technique",
    appris: "D\xE9part : plaque de d\xE9rive, booster. Au programme : \xE9pingles en d\xE9rive, route \xE9troite entre des colonnes de basalte, wall-ride, chicanes serr\xE9es, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    script: "start*1 S2.d B S2 R S L S B R.d L.d S2 C*3 B NI N2 NO S [tr01s] S2< [tr10s] S2 R S2.d L B ZR S ZL B S2 R.d S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "board_warn",
        at: 0.25,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillar",
        at: 0.272,
        side: 16
      },
      {
        k: "pillar",
        at: 0.272,
        side: -16
      },
      {
        k: "pillar",
        at: 0.287,
        side: 16
      },
      {
        k: "pillar",
        at: 0.287,
        side: -16
      },
      {
        k: "wallSLow",
        at: 0.44,
        side: 24,
        rot: Math.PI / 2
      },
      {
        k: "wallSLow",
        at: 0.44,
        side: -24,
        rot: Math.PI / 2
      },
      {
        k: "board_right",
        at: 0.545,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.6,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.76,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 52.5,
      or: 55.2,
      argent: 63.5,
      bronze: 74.6
    }
  },
  {
    // Chapitre 2 · 6/6 — TECHNIQUE (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : départ dans un tunnel du temple, deux virages serrés. Allée de colonnes, tube, épingle,
    // descente, lacets en spirale, deux blocs de pierre avant la chicane de tunnels, ROUTE ÉTROITE (12 m), chicanes serrées, ARCHE PLEINE entre deux murs, épingle et un CROISEMENT
    // traversé deux fois (boucle de virages serrés). Panneaux : danger avant la route étroite et le croisement, demi-tour avant l'épingle.
    // 0.11.4 (familles) : bifurcation EN T : la voie directe saute un vide (rapide), la branche fait le tour (sûre, plus lente).
    id: "temple",
    name: "Temple",
    decor: "jungle",
    difficulty: 4,
    profil: "technique",
    appris: "D\xE9part : dans un tunnel du temple, deux virages serr\xE9s. Au programme : all\xE9e de colonnes, tube, lacets en spirale, chicane de tunnels, route \xE9troite, chicanes serr\xE9es, saut ou d\xE9tour en T, arche, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 1,
      a: 1,
      b: 2
    },
    opts: {
      l: 8
    },
    script: "start*3 S# R# R# B# S2# B S3 TI TM2 TO S R R B S2 [cdi1] [dn2] [cdo1] S C*2 S [cvd05] [cvd05] [cvd05] [cvd05] S2 B S R# L# R# L# S2# B NI N2 NO S ZR S R R S ZL B S2 C*1 L L B TSPL U G1 D TALT S L S3 L S TMRG JX R C*3 R R S JX R S B finish*3",
    obst: [
      {
        k: "pillarBase",
        at: 0.10141,
        side: 20
      },
      {
        k: "pillarBase",
        at: 0.10141,
        side: -20
      },
      {
        k: "pillarBase",
        at: 0.12149,
        side: 20
      },
      {
        k: "pillarBase",
        at: 0.12149,
        side: -20
      },
      {
        k: "sign_uturn",
        at: 0.42269,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.54116,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.60141,
        side: -20,
        rot: Math.PI
      },
      {
        k: "archS",
        at: 0.73193,
        side: 0
      },
      {
        k: "wallS",
        at: 0.7259,
        side: 26,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.7259,
        side: -26,
        rot: Math.PI / 2
      },
      {
        k: "block",
        at: 0.44277,
        side: 24
      },
      {
        k: "block",
        at: 0.44277,
        side: -24
      },
      {
        k: "board_warn",
        at: 0.8504,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 66.2,
      or: 69.7,
      argent: 80.2,
      bronze: 94.1
    }
  },
  {
    // Chapitre 4 · 5/6 — ACROBATIQUE (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → looping. Trois sauts de toit en toit : chacun se reçoit sur une
    // descente, les deux premiers suivis d'un toit en PLAQUE ; chicanes longues, wall-ride entre deux tours, avenue large sous un portique pour finir. Panneaux de montée avant
    // chaque rampe.
    id: "tours",
    name: "Tours Jumelles",
    decor: "city",
    difficulty: 4,
    profil: "acrobatique",
    appris: "D\xE9part : trois boosters \u2192 looping. Au programme : trois sauts de toit en toit, toits en plaques, chicanes longues, wall-ride entre deux tours, avenue large sous un portique.",
    goal: {
      id: "under",
      t: 47.5
    },
    opts: {
      l: 16
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B3 O S2 B2 [crv2] UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 [crv1] UU G2 DD [cdo1] [plate2]*10 S [tr01s] S2< [tr10s] S C*3 B2 [crv2] UX G2 DX DX [cdo2] WI W WO S ZL3 S3 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.215,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.37,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.455,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.73,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.833,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.827,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.827,
        side: -36
      },
      {
        k: "board_left",
        at: 0.87,
        side: 20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 43.7,
      or: 46,
      argent: 52.9,
      bronze: 62.1
    }
  },
  {
    // Chapitre 7 · 3/6 — ROLLERCOASTER (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : tire-bouchon à gauche dès la deuxième case. Grand double looping, chicane longue,
    // wall-rides gauche puis droite, TUBE qui tourne à droite puis à gauche entre les astéroïdes, LOOPING MODULAIRE (deux murs de chaque côté), route large sous un portique de
    // poutres, plongeon à 38°, chicane longue.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: "ceinture",
    name: "Ceinture d\u2019Ast\xE9ro\xEFdes",
    decor: "orbit",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : tire-bouchon \xE0 gauche d\xE8s la deuxi\xE8me case. Au programme : double looping, chicanes longues, wall-ride en bosse (monter, redescendre), wall-ride \xE0 droite, tube qui tourne, looping modulaire, route large, plongeon.",
    goal: {
      id: "speed",
      v: 250
    },
    opts: {
      l: 10
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 S CKL S B3 OBDL S2 C*1 ZR3 B2 [tr01s] ZL4< ZR4< [tr10s] S [tr02s] S3> [tr20s] S B TI TM TRR TM TLL TM TO S LPR2 S WI W WO S B [cdi2] DX [cdo2] S2 ZL3 S2 B2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.01085,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.08466,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.20912,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.54631,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.70839,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.84298,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.83864,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.83864,
        side: -36
      },
      {
        k: "board_left",
        at: 0.91534,
        side: 20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 46.9,
      or: 49.3,
      argent: 56.7,
      bronze: 66.6
    }
  },
  {
    // Chapitre 5 · 4/6 — ROLLERCOASTER (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : tire-bouchon dès la troisième case. Hélice montante de quatre grandes courbes
    // (16 niveaux), checkpoint au sommet, hélice descendante à gauche, double looping, route large sous un portique, wall-ride à gauche, chicane longue, wall-ride à droite, LOOPING
    // MODULAIRE (un mur de chaque côté), chicane longue.
    id: "helice",
    name: "Double H\xE9lice",
    decor: "polar",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : tire-bouchon d\xE8s la troisi\xE8me case. Au programme : double h\xE9lice (mont\xE9e, descente), double looping, route large sous un portique, wall-rides des deux c\xF4t\xE9s, chicanes longues, looping modulaire.",
    goal: {
      id: "section",
      a: 1,
      t: 54.2
    },
    opts: {
      l: 2
    },
    pilot: {
      vCap: 40
    },
    script: "start*2 S2 CK S B2 CBR4 CBR4 CBR4 CBR4 S S C*1 [cvdBigL2] [cvdBigL2] [cvdBigL2] [cvdBigL2] S B OD S WI W WO S [tr01s] S3< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 LPR1 S B2 ZL3 S finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.025,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.33,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.484,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.478,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.478,
        side: -36
      },
      {
        k: "board_right",
        at: 0.61,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.785,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.93,
        side: 20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 66.7,
      or: 70.2,
      argent: 80.8,
      bronze: 94.8
    }
  },
  {
    // Chapitre 6 · 4/6 — ROLLERCOASTER (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → tube, puis la CHEMINÉE (montée en L, mur de quatre niveaux, sommet).
    // Plongeon à 38°, grand looping, wall-rides gauche et droite, chicane longue, LOOPING MODULAIRE à gauche, route large sous un portique, TUBE qui tourne à droite puis à gauche,
    // route ÉTROITE et chicane longue pour finir.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: "cheminee",
    name: "Chemin\xE9e du Volcan",
    decor: "volcano",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters \u2192 tube, puis la chemin\xE9e (mur de quatre niveaux). Au programme : plongeon, grand looping, wall-ride en bosse (monter, redescendre), wall-ride, looping modulaire, route large, tube qui tourne, route \xE9troite.",
    goal: {
      id: "section",
      a: 1,
      t: 43.4
    },
    opts: {
      l: 2
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 TI TM2 TO QU WA4 CR S C*1 [cdi2] DX [cdo2] B OB S2 B [tr01s] ZL4< ZR4< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 LPL2 S WI W WO S TI TM TRR TM TLL TM TO S NI N2 NO S ZL3 S B2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.08646,
        side: 18,
        rot: Math.PI
      },
      {
        k: "sign_down",
        at: 0.18164,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.21247,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.46046,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.59718,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.72319,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.71783,
        side: 36
      },
      {
        k: "pillar",
        at: 0.71783,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.88941,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 47.5,
      or: 50,
      argent: 57.5,
      bronze: 67.5
    }
  },
  {
    // Chapitre 3 · 4/6 — ROLLERCOASTER (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : quatre boosters → TRIPLE looping. Wall-ride à gauche, chicane longue, wall-ride à
    // droite, grand double looping, LOOPING MODULAIRE à gauche (trois murs de chaque côté), TUBE qui tourne à droite puis à gauche, plongeon à 38°, route large sous un portique,
    // chicane longue. Panneaux danger avant chaque looping et avant le tube.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : en haut à gauche, en bas à droite.
    id: "vrille",
    name: "Tourbillon Tropical",
    decor: "isles",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : quatre boosters \u2192 triple looping. Au programme : wall-rides des deux c\xF4t\xE9s, un bloc sur chaque mur, chicane longue, double looping, looping modulaire, tube qui tourne, plongeon \xE0 38\xB0, route large sous un portique.",
    goal: {
      id: "speed",
      v: 245
    },
    opts: {
      l: 8
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B4 OBT S2 C*1 B2 [tr01s] S3< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B OBDL S C*3 B2 LPL3 S TI TM TRR TM TLL TM TO S B2 [cdi2] DX [cdo2] S WI W WO S ZL3 S B2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.03,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.295,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.42,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.555,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.692,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.91,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.905,
        side: 36
      },
      {
        k: "pillar",
        at: 0.905,
        side: -36
      },
      {
        k: "board_left",
        at: 0.926,
        side: 20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.26161,
        wall: "haut",
        s: 2
      },
      {
        k: "block",
        at: 0.38183,
        wall: "bas",
        s: 2
      }
    ],
    medals: {
      cristal: 52.7,
      or: 55.5,
      argent: 63.8,
      bronze: 74.9
    }
  },
  {
    // Chapitre 1 · 5/6 — ROLLERCOASTER (la finale du chapitre ; 0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis une montée verticale (montée en L,
    // mur de 3, sommet). Chute, virage relevé, slalom de wall-rides gauche / droite, LOOPING MODULAIRE à droite, chicane longue, arche mur → plafond → mur, virage géant, ROUTE LARGE
    // sous un portique, bifurcation (petit saut tout droit, ou par le mur de droite), un TUBE qui tourne, hélice montante à gauche, descente, second virage géant, ARCHE PLEINE entre
    // deux murs pleins, chicane longue et LOOPING MODULAIRE à gauche ; arrivée sous une arche. Plus de 20 cases sur un mur.
    id: "grandtour",
    name: "Le Grand Tour",
    decor: "desert",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters \u2192 mont\xE9e verticale (mont\xE9e en L, mur, sommet). Au programme : wall-rides, deux loopings modulaires, arche mur \u2192 plafond \u2192 mur, route large, bifurcation saut ou mur, tube qui tourne, virages g\xE9ants, arche pleine entre deux murs.",
    goal: {
      id: "section",
      a: 2,
      b: 3,
      t: 33.3
    },
    opts: {
      l: 3
    },
    script: "start B3 QU WA3 CR S [cdi2] DX [cdo2] B BRR S [tr01s] S3< [tr10s] S [tr02s] S3> [tr20s] S B2 LPR1 S C S ZR3 [tr01s] S2< [tr13s] S2^ [tr31s] S2< [tr10s] S2 XR S2 C WI W WO SPL U G1 D S ALT [tr02s] S2> [tr20s] MRG S B2 TI TLL TRR TO CBL2 CBL2 S [cdi1] [dn2] [cdo1] XR S2 C B3 ZL3 LPL1 S2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.3,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.905,
        side: -18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.605,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.6,
        side: 36
      },
      {
        k: "pillar",
        at: 0.6,
        side: -36
      },
      {
        k: "archS",
        at: 0.847,
        side: 0
      },
      {
        k: "wallS",
        at: 0.84,
        side: 26,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.84,
        side: -26,
        rot: Math.PI / 2
      },
      {
        k: "board_right",
        at: 0.555,
        side: -24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 78.2,
      or: 82.4,
      argent: 94.7,
      bronze: 111.2
    }
  },
  {
    // Chapitre 7 · 4/6 — SPEEDWAY EN DEUX TOURS (0.10.6 : refait AUTOUR des nouvelles pièces ; trois tours avant, l'anneau agrandi en fait deux). Ouverture : deux boosters puis
    // un tube, entre deux murs de la station. L'anneau : quatre très grands virages relevés, chicane serrée de part et d'autre du checkpoint, route large sous un portique, wall-ride
    // à gauche, chicanes longues puis rapides. Le circuit se referme : l'arrivée jouxte le départ. Objectif : ne toucher aucune bordure.
    id: "grandanneau",
    name: "Grand Anneau",
    decor: "orbit",
    difficulty: 4,
    profil: "speedway",
    appris: "D\xE9part : deux boosters puis un tube, entre deux murs de la station. Au programme : deux tours de l\u2019anneau, quatre tr\xE8s grands virages relev\xE9s, chicanes, route large sous un portique, wall-ride.",
    goal: {
      id: "section",
      a: 1,
      b: 2,
      t: 30.2
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    laps: 2,
    script: "start*2 B2 TB S2 BRR B ZR C*2 ZL B WI W WO BRR S [tr01l] S2< [tr10l] S BRR B ZR3 ZL3 S ZR4 ZL4 BRR finish*2",
    obst: [
      {
        k: "wallS",
        at: 0.01,
        side: 26,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.01,
        side: -26,
        rot: Math.PI / 2
      },
      {
        k: "board_right",
        at: 0.095,
        side: -20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.154,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.151,
        side: 36
      },
      {
        k: "pillar",
        at: 0.151,
        side: -36
      },
      {
        k: "board_right",
        at: 0.322,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.378,
        side: -20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 74.2,
      or: 78.1,
      argent: 89.9,
      bronze: 105.5
    }
  },
  {
    // Chapitre 3 · 5/6 — ACROBATIQUE en BASSE GRAVITÉ (50 % ; 0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : plaque de gravité, vide et chute de six niveaux. Trois grands
    // sauts lunaires reçus sur des descentes, les deux premiers suivis d'une PLAQUE bordée (des cratères en pyramide à côté), chicanes longues et dos d'âne entre les sauts, route
    // large sous un portique à l'arrivée. Panneaux de montée avant chaque rampe.
    id: "lunaire",
    name: "Sauts Lunaires",
    decor: "isles",
    difficulty: 4,
    profil: "acrobatique",
    appris: "D\xE9part : plaque de basse gravit\xE9, vide et chute de six niveaux. Au programme : trois grands sauts lunaires, plaques entre des crat\xE8res, chicanes longues, dos d\u2019\xE2ne, route large sous un portique.",
    goal: {
      id: "perfect",
      n: 2
    },
    opts: {
      l: 28
    },
    script: "start*2 S.g50 G2 V-6 [dn4] [cdo2] S C*3 B2 S [crv1] UU G3 DD [cdo1] [plate3]*10 ZR3 S [crs1] S2 [cds1] C*3 B2 S [crv1] UU G3 DD [cdo1] [plate3]*10 ZL3 S [crs1] S2 [cds1] C*3 B2 S [crv1] UU G3 DD [cdo1] S2 WI W WO S3 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.14,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.243,
        side: -20,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.228,
        side: 60
      },
      {
        k: "pyramidS",
        at: 0.228,
        side: -60
      },
      {
        k: "board_up",
        at: 0.455,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.56,
        side: 20,
        rot: Math.PI
      },
      {
        k: "wedge",
        at: 0.545,
        side: 60
      },
      {
        k: "board_up",
        at: 0.77,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.9,
        side: 0,
        s: 2
      },
      {
        k: "pillarThin",
        at: 0.895,
        side: 36
      },
      {
        k: "pillarThin",
        at: 0.895,
        side: -36
      }
    ],
    medals: {
      cristal: 51,
      or: 53.7,
      argent: 61.8,
      bronze: 72.5
    }
  },
  {
    // Chapitre 5 · 5/6 — SPEEDWAY (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : très grand virage relevé pris sans booster, puis trois boosters. Virages relevés en
    // couronne, deux routes larges sous des portiques, chicane rapide, wall-ride à droite, grand S, TUBE qui tourne à droite puis à gauche. Aucun virage serré ; objectif : ne toucher
    // aucune bordure.
    // 0.11.3 (wall-ride) : wall-ride en slalom : un bloc sur le haut du mur (passer dessous), puis un sur le bas (passer dessus).
    id: "couronne",
    name: "Couronne Bor\xE9ale",
    decor: "polar",
    difficulty: 5,
    profil: "speedway",
    appris: "D\xE9part : tr\xE8s grand virage relev\xE9 sans booster, puis trois boosters. Au programme : virages relev\xE9s en couronne, deux routes larges sous des portiques, chicane rapide, wall-ride en slalom entre deux blocs, grand S, tube qui tourne.",
    goal: {
      id: "speed",
      v: 240
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 BRR B3 S BLL S2 WI W2 WO S B BRR C*2 S ZR4 S [tr02l] S4> [tr20l] BLL B S2 ZZR S BRR B S2 TI TM TRR TM TLL TM TO S BLL B2 WI W WO S B2 finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.2,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.194,
        side: 36
      },
      {
        k: "pillar",
        at: 0.194,
        side: -36
      },
      {
        k: "board_right",
        at: 0.31,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.555,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.685,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.947,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.941,
        side: 36
      },
      {
        k: "pillar",
        at: 0.941,
        side: -36
      },
      {
        k: "block",
        at: 0.41077,
        wall: "haut",
        s: 2
      },
      {
        k: "block",
        at: 0.43732,
        wall: "bas",
        s: 2
      }
    ],
    medals: {
      cristal: 51.9,
      or: 54.7,
      argent: 62.9,
      bronze: 73.8
    }
  },
  {
    // Chapitre 6 · 5/6 — SPEEDWAY EN DEUX TOURS (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters puis une montée douce de deux niveaux. Le tour du cratère :
    // quatre très grands virages relevés, wall-ride, route large sous un portique, descente douce, chicanes rapides puis longues (deux pyramides de lave dans le cratère). Le circuit se
    // referme : l'arrivée jouxte le départ. Aucun virage serré ; objectif : ne toucher aucune bordure.
    id: "caldeira",
    name: "Caldeira",
    decor: "volcano",
    difficulty: 5,
    profil: "speedway",
    appris: "D\xE9part : deux boosters, mont\xE9e douce. Au programme : deux tours du crat\xE8re, quatre tr\xE8s grands virages relev\xE9s, wall-ride, route large sous un portique, chicanes rapides et longues.",
    goal: {
      id: "section",
      a: 0,
      b: 1,
      t: 22.4
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    laps: 2,
    script: "start*2 B2 GU4 S BRR B S [tr02l] S4> [tr20l] WI W WO BRR B S2 C*3 GD4 S BRR B ZR4 S ZL4 B ZR3 ZL3 S2 BRR finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.169,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.165,
        side: 36
      },
      {
        k: "pillar",
        at: 0.165,
        side: -36
      },
      {
        k: "pyramidS",
        at: 0.3,
        side: 60
      },
      {
        k: "pyramidS",
        at: 0.3,
        side: -60
      },
      {
        k: "board_right",
        at: 0.315,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.39,
        side: -20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 74,
      or: 77.9,
      argent: 89.6,
      bronze: 105.2
    }
  },
  {
    // Chapitre 5 · 6/6 — TECHNIQUE (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : poudreuse (deux cases), booster. Rafales de vent latéral, épingles, route ÉTROITE
    // (12 m) entre des piliers, vent fort, deux chicanes serrées, wall-ride, deux dalles de neige, poudreuse, CROISEMENT traversé deux fois (boucle de virages serrés), descente.
    id: "blizzard",
    name: "Blizzard",
    decor: "polar",
    difficulty: 5,
    profil: "technique",
    appris: "D\xE9part : poudreuse, booster. Au programme : vent lat\xE9ral, \xE9pingles, route \xE9troite entre des piliers, chicanes serr\xE9es, wall-ride, poudreuse, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 1,
      a: 1,
      b: 2
    },
    opts: {
      l: 8
    },
    script: "start*2 S2.p B S2 R S.w150 L S B S2.p R S L B C*3 B NI N2 NO S3.w120 R S R S B ZR S ZL B S2 [tr01s] S2< [tr10s] S L B S.p R S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*1",
    obst: [
      {
        k: "board_warn",
        at: 0.255,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.277,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.277,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.291,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.291,
        side: -14
      },
      {
        k: "board_right",
        at: 0.42,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.47,
        side: 16,
        rot: Math.PI
      },
      {
        k: "slab",
        at: 0.645,
        side: 24
      },
      {
        k: "slab",
        at: 0.645,
        side: -24
      },
      {
        k: "board_warn",
        at: 0.775,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 58.1,
      or: 61.1,
      argent: 70.3,
      bronze: 82.5
    }
  },
  {
    // Chapitre 4 · 6/6 — ROLLERCOASTER (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → LIFT HILL (deux montées droites de quatre niveaux, accélérées).
    // Viaduc au sommet, plongeon, grand looping, wall-ride à gauche, chicane longue, wall-ride à droite, LOOPING MODULAIRE à gauche, avenue large sous un portique, TUBE qui tourne
    // à droite puis à gauche, chicane longue.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend (chicanes rapides posées sur le mur).
    // 0.11.4 (familles) : bifurcation EN T au sommet : sauter le vide ou faire le tour par la branche.
    id: "viaduc",
    name: "Viaduc Vertical",
    decor: "city",
    difficulty: 5,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters \u2192 lift hill acc\xE9l\xE9r\xE9. Au programme : viaduc au sommet, saut ou d\xE9tour en T, plongeon, grand looping, wall-ride en bosse (monter, redescendre), wall-ride \xE0 droite, looping modulaire, avenue large sous un portique, tube qui tourne.",
    goal: {
      id: "air",
      t: 2
    },
    opts: {
      l: 2
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 [crv4] UX.b UX.b [cro4] TSPLL U G1 D TALT S R S3 R S TMRG C*1 S2 [cdi2] DX DX [cdo2] B OB S2 B [tr01s] ZL4< ZR4< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 LPL2 S WI W WO S TI TM TRR TM TLL TM TO S ZL3 S B2 finish*2",
    obst: [
      {
        k: "sign_down",
        at: 0.13072,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.17356,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.44978,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.59749,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.73929,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.73486,
        side: 36
      },
      {
        k: "pillar",
        at: 0.73486,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.75702,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.92393,
        side: 20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 51.2,
      or: 53.9,
      argent: 62,
      bronze: 72.7
    }
  },
  {
    // Chapitre 3 · 6/6 — SPEEDWAY (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : longue pente douce vers la mer (six demi-niveaux). Très grands virages relevés, route
    // large sous un portique, chicane rapide, wall-ride à droite, descente, CROISEMENT traversé deux fois (boucle de trois virages géants), grand S ; deux pyramides de roche à
    // l'arrivée. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement : virage géant relevé, puis montée et descente d'un niveau.
    id: "archipel",
    name: "Grand Archipel",
    decor: "isles",
    difficulty: 5,
    profil: "speedway",
    appris: "D\xE9part : longue pente douce vers la mer. Au programme : tr\xE8s grands virages relev\xE9s, route large sous un portique, chicane rapide, wall-ride, croisement travers\xE9 deux fois (boucle relev\xE9e puis en pente), grand S.",
    goal: {
      id: "under",
      t: 61.5
    },
    opts: {
      l: 8
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 GD6 BRR S B BLL S2 C*2 WI W2 WO S ZR4 S B [tr02l] S4> [tr20l] BRR S2 [cdi1] [dn2] [cdo1] B BLL S2 JX S4 XBR XUR1 XDR1 S2 C*3 S JX S B BRR S2 ZZL S B2 finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.23061,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.22507,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.22507,
        side: -36
      },
      {
        k: "board_right",
        at: 0.25,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.58657,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.63227,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.9259,
        side: 24,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.96745,
        side: 28
      },
      {
        k: "pyramidS",
        at: 0.96745,
        side: -28
      }
    ],
    medals: {
      cristal: 56.9,
      or: 59.9,
      argent: 68.9,
      bronze: 80.9
    }
  },
  {
    // Chapitre 7 · 5/6 — ACROBATIQUE (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters puis une plaque d'APESANTEUR (gravité à 20 %). Trois sauts de huit
    // cases, chacun reçu sur une longue descente de huit pentes ; le premier se prolonge sur une PLAQUE entre deux modules. Chicanes longues autour des wall-rides gauche et droite,
    // route large sous un portique pour finir. Panneaux de montée avant chaque rampe.
    id: "apesanteur",
    name: "Apesanteur",
    decor: "orbit",
    difficulty: 5,
    profil: "acrobatique",
    appris: "D\xE9part : deux boosters puis une plaque d\u2019apesanteur. Au programme : trois sauts de huit cases re\xE7us sur de longues descentes, une plaque entre deux modules, chicanes longues, wall-rides, route large.",
    goal: {
      id: "under",
      t: 76
    },
    opts: {
      l: 44
    },
    pilot: {
      vCap: 48
    },
    script: "start*2 B2 S.g20 [crv1] UU G8 D D D D D D D D [plate3]*10 C*3 B2 [crv1] UU G8 D D D D D D D D S ZR3 S [tr01s] S2< [tr10s] S ZL3 [tr02s] S2> [tr20s] S C*3 B2 [crv1] UU G8 D D D D D D D D S WI W WO S2 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.045,
        side: 18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.19,
        side: 60
      },
      {
        k: "block",
        at: 0.19,
        side: -60
      },
      {
        k: "board_right",
        at: 0.385,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.565,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.77,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.935,
        side: 0,
        s: 2
      },
      {
        k: "pillarThin",
        at: 0.93,
        side: 36
      },
      {
        k: "pillarThin",
        at: 0.93,
        side: -36
      }
    ],
    medals: {
      cristal: 69.8,
      or: 73.5,
      argent: 84.5,
      bronze: 99.2
    }
  },
  {
    // Chapitre 6 · 6/6 — ACROBATIQUE (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → rampe droite de quatre niveaux et un vide de deux cases. Quatre
    // sauts : les deux grands se reçoivent sur une descente suivie d'une PLAQUE de lave refroidie (entre des cônes), un saut à anneau turbo ; chicanes longues, wall-ride, route large
    // sous un portique pour finir. Panneaux de montée avant chaque rampe.
    id: "eruption",
    name: "\xC9ruption",
    decor: "volcano",
    difficulty: 5,
    profil: "acrobatique",
    appris: "D\xE9part : trois boosters \u2192 rampe de quatre niveaux et vide de deux cases. Au programme : quatre sauts, plaques de lave refroidie, saut \xE0 anneau turbo, chicanes longues, wall-ride, route large.",
    goal: {
      id: "under",
      t: 47.5
    },
    opts: {
      l: 16
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B3 UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 [crv1] UU GR2 DD [cdo1] S [tr01s] S2< [tr10s] S C*3 B2 [crv2] UX G2 DX DX [cdo2] [plate2]*10 S2 C*3 ZL3 B2 [crv1] UU G2 DD [cdo1] WI W WO S3 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.05,
        side: 18,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.15,
        side: 60
      },
      {
        k: "pyramidS",
        at: 0.15,
        side: -60
      },
      {
        k: "board_right",
        at: 0.205,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.3,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.57,
        side: 18,
        rot: Math.PI
      },
      {
        k: "wedge",
        at: 0.665,
        side: 60
      },
      {
        k: "board_left",
        at: 0.72,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.815,
        side: -18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.903,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.897,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.897,
        side: -36
      }
    ],
    medals: {
      cristal: 43.9,
      or: 46.2,
      argent: 53.1,
      bronze: 62.4
    }
  },
  {
    // Chapitre 7 · 6/6 — TECHNIQUE (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : départ sur une plateforme de la station. Épingles, coursive ÉTROITE (12 m) entre des
    // piliers fins, lacets en S, wall-ride, deux blocs de la station, chicanes serrées, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: "zenith",
    name: "Station Z\xE9nith",
    decor: "orbit",
    difficulty: 5,
    profil: "technique",
    appris: "D\xE9part : sur une plateforme de la station. Au programme : \xE9pingles, coursive \xE9troite entre des piliers, lacets en S, wall-ride, chicanes serr\xE9es, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    script: "start*2 P2 B S R B S L S R B S2 C*3 B NI N2 NO S L R L R B S2 [tr01s] S2< [tr10s] S3 L B ZR S ZL B S R B JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "board_warn",
        at: 0.232,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.254,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.254,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.269,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.269,
        side: -14
      },
      {
        k: "block",
        at: 0.53,
        side: 24
      },
      {
        k: "block",
        at: 0.53,
        side: -24
      },
      {
        k: "board_right",
        at: 0.605,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.66,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.756,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 51.9,
      or: 54.6,
      argent: 62.8,
      bronze: 73.7
    }
  },
  // ==== 0.9 : quatre nouveaux thèmes (6 circuits chacun) ============================
  // ---- Fonds marins : courants (tapis roulants), eau et bateau, bulles de verre ----
  {
    // Chapitre 8 · 1/6 — SPRINT (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, un CONTRE-COURANT (tapis à 40 %) puis un courant à 170 %. Dos d'âne,
    // chicanes rapides, très grand virage plat, courant, deux pyramides de corail, route large sous un portique, second très grand virage plat, un TUBE qui tourne à droite puis à
    // gauche, descente, grand S et chicane longue. Aucun virage serré.
    id: "courant",
    name: "Courant Chaud",
    decor: "reef",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : deux boosters, contre-courant puis courant. Au programme : chicanes rapides, tr\xE8s grands virages plats, route large sous un portique, tube qui tourne \xE0 droite puis \xE0 gauche, grand S.",
    goal: {
      id: "under",
      t: 47
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 S2.t40 S2.t170 S [crs1] S2 [cds1] B ZR4 S ZL4 S HR S3.t137 B C*3 WI W2 WO S2 HL S2 TI TM TRR TM TLL TM TO S B [cdi1] [dn2] [cdo1] S ZZR S2 ZL3 S B2 finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.16,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.24,
        side: 20,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.375,
        side: 28
      },
      {
        k: "pyramidS",
        at: 0.375,
        side: -28
      },
      {
        k: "gantry",
        at: 0.423,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.417,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.417,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.51,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.815,
        side: -20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 44.1,
      or: 46.4,
      argent: 53.4,
      bronze: 62.6
    }
  },
  {
    // Chapitre 8 · 2/6 — TECHNIQUE (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : booster puis un courant (tapis à 137 %). Lacets en S, passage ÉTROIT (12 m) entre
    // des coraux fins, pont de verre, deux chicanes serrées, deux cales de roche, wall-ride, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: "corail",
    name: "Jardin de Corail",
    decor: "reef",
    difficulty: 3,
    profil: "technique",
    appris: "D\xE9part : booster puis un courant. Au programme : lacets en S, passage \xE9troit entre des coraux, pont de verre, chicanes serr\xE9es, wall-ride, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 1,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    script: "start*1 B S2.t137 S2 R S L S R S L B C*3 B NI N2 NO S R S2.v S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "board_warn",
        at: 0.235,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.257,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.257,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.272,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.272,
        side: -14
      },
      {
        k: "board_right",
        at: 0.4,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.455,
        side: 16,
        rot: Math.PI
      },
      {
        k: "wedge",
        at: 0.52,
        side: 24
      },
      {
        k: "wedge",
        at: 0.52,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.76,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 51.9,
      or: 54.7,
      argent: 62.9,
      bronze: 73.8
    }
  },
  {
    // Chapitre 8 · 3/6 — ROLLERCOASTER (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → wall-ride à droite sur la coque. Morceaux de l'épave (mur en L,
    // poutre), double looping, wall-ride à gauche, chicane longue, LOOPING MODULAIRE (deux murs de chaque côté), route large sous un portique, chicane longue, TUBE qui tourne à
    // droite puis à gauche, passage ÉTROIT et plongeon à 38°.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : en bas à droite, en haut à gauche.
    id: "epave",
    name: "\xC9pave Engloutie",
    decor: "reef",
    difficulty: 3,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters \u2192 wall-ride sur la coque. Au programme : double looping, wall-rides des deux c\xF4t\xE9s, un bloc sur chaque mur, looping modulaire, route large, tube qui tourne, passage \xE9troit, plongeon.",
    goal: {
      id: "speed",
      v: 250
    },
    opts: {
      l: 12
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 [tr02s] S3> [tr20s] S C*1 B2 OD S2 B [tr01s] S3< [tr10s] S2 ZR3 S2 LPR2 S WI W WO S ZL3 S2 TI TM TRR TM TLL TM2 TO S NI N2 NO S B [cdi2] DX [cdo2] S3 B2 finish*2",
    obst: [
      {
        k: "wallSL",
        at: 0.115,
        side: 28
      },
      {
        k: "beamL",
        at: 0.115,
        side: -28
      },
      {
        k: "board_warn",
        at: 0.15,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.395,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.45,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.599,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.594,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.594,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.678,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.852,
        side: 16,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.0796,
        wall: "bas",
        s: 2
      },
      {
        k: "block",
        at: 0.33617,
        wall: "haut",
        s: 2
      }
    ],
    medals: {
      cristal: 44.7,
      or: 47,
      argent: 54.1,
      bronze: 63.5
    }
  },
  {
    // Chapitre 8 · 4/6 — ACROBATIQUE en GRAVITÉ LOURDE (130 % ; 0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : cinq boosters, plaque de gravité. Quatre sauts courts et
    // puissants reçus sur des descentes ; deux se prolongent sur une PLAQUE (entre des rochers) ; chicanes longues, wall-ride, route large sous un portique pour finir. Panneaux de
    // montée avant chaque rampe.
    id: "meduses",
    name: "M\xE9duses \xC9lectriques",
    decor: "reef",
    difficulty: 4,
    profil: "acrobatique",
    appris: "D\xE9part : cinq boosters, gravit\xE9 lourde. Au programme : quatre sauts courts et puissants, deux plaques entre des rochers, chicanes longues, wall-ride, route large sous un portique.",
    goal: {
      id: "under",
      t: 53
    },
    opts: {
      l: 24
    },
    pilot: {
      vCap: 62
    },
    script: "start*2 B5 S.g130 S2 [crv2] UX G1 DX DX [cdo2] [plate3]*10 S2 C*3 B3 [crv2] UX G1 DX DX [cdo2] S ZR3 S2 C*3 B3 [crv1] UU G1 DD [cdo1] [plate2]*10 S [tr01s] S2< [tr10s] S3 C*3 ZL3 B3 [crv2] UX G1 DX DX [cdo2] WI W WO S3 finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.11,
        side: 18,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.2,
        side: 60
      },
      {
        k: "pyramidS",
        at: 0.2,
        side: -60
      },
      {
        k: "board_up",
        at: 0.285,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.368,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.5,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.74,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.83,
        side: -18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.92,
        side: 0,
        s: 2
      },
      {
        k: "pillarThin",
        at: 0.915,
        side: 36
      },
      {
        k: "pillarThin",
        at: 0.915,
        side: -36
      }
    ],
    medals: {
      cristal: 49,
      or: 51.6,
      argent: 59.4,
      bronze: 69.7
    }
  },
  {
    // Chapitre 8 · 5/6 — ROLLERCOASTER (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : plongeon dans les abysses (deux descentes à 38°) puis un grand looping. Deux
    // rochers, wall-rides gauche et droite, chicane longue, remontée en hélice, LOOPING MODULAIRE à gauche, route large sous un portique, TUBE qui tourne à droite puis à gauche,
    // chicane longue.
    id: "abysses",
    name: "Abysses",
    decor: "reef",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : plongeon dans les abysses puis grand looping. Au programme : wall-rides des deux c\xF4t\xE9s, chicanes longues, remont\xE9e en h\xE9lice, looping modulaire, route large, tube qui tourne.",
    goal: {
      id: "section",
      a: 1,
      t: 37.3
    },
    opts: {
      l: 22
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B [cdi2] DX DX [cdo2] OB S2 C*1 B2 [tr01s] S3< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 CBR4 CBR4 B2 LPL2 S WI W WO S TI TM TRR TM TLL TM TO S ZL3 S B finish*2",
    obst: [
      {
        k: "sign_down",
        at: 0.012,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.06,
        side: -18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.175,
        side: 26
      },
      {
        k: "block",
        at: 0.175,
        side: -26
      },
      {
        k: "board_right",
        at: 0.29,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.52,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.691,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.686,
        side: 36
      },
      {
        k: "pillar",
        at: 0.686,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.717,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.915,
        side: 20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 43.7,
      or: 46,
      argent: 52.9,
      bronze: 62.1
    }
  },
  {
    // Chapitre 8 · 6/6 — SPEEDWAY (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et un pont de VERRE entre deux pyramides de corail. Très grands virages
    // relevés, route large sous un portique, chicane rapide, wall-ride à droite, courant, grand S, CROISEMENT traversé deux fois (boucle de trois virages géants). Aucun virage
    // serré ; objectif : ne toucher aucune bordure.
    // 0.11.4 (familles) : la boucle du croisement DESCEND d'un niveau puis remonte.
    id: "barriere",
    name: "Grande Barri\xE8re",
    decor: "reef",
    difficulty: 5,
    profil: "speedway",
    appris: "D\xE9part : deux boosters et un pont de verre. Au programme : tr\xE8s grands virages relev\xE9s, route large sous un portique, chicane rapide, wall-ride, grand S, croisement travers\xE9 deux fois, boucle qui plonge et remonte.",
    goal: {
      id: "speed",
      v: 265
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 B2 S3.v BRR S B BLL S2 WI W2 WO S C*2 B ZR4 S [tr02l] S4> [tr20l] BRR S2.t137 BLL B S ZZR S BRR S JX S4 XDR1 XR XUR1 S2 C*3 S JX S B2 finish*2",
    obst: [
      {
        k: "pyramidS",
        at: 0.0296,
        side: 28
      },
      {
        k: "pyramidS",
        at: 0.0296,
        side: -28
      },
      {
        k: "gantry",
        at: 0.2456,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.2408,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.2408,
        side: -36
      },
      {
        k: "board_right",
        at: 0.2904,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.6296,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.7544,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.8056,
        side: -24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 52.3,
      or: 55.1,
      argent: 63.4,
      bronze: 74.4
    }
  },
  // ---- Usine mécanique : obstacles, tapis, moteur coupé, ascenseurs ----
  {
    // Chapitre 9 · 1/6 — SPRINT (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis le MOTEUR COUPÉ (trois cases) entre deux murs de l'atelier. Tapis
    // roulant, dos d'âne, chicanes rapides, très grand virage plat, un BUMPER sur la droite, route large sous un portique de poutres, des PIQUES sur la gauche, TUBE qui tourne à
    // droite puis à gauche, chicanes longues, descente, grand S. Aucun virage serré.
    id: "chaine",
    name: "Cha\xEEne de Montage",
    decor: "factory",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : trois boosters puis moteur coup\xE9 entre deux murs. Au programme : tapis roulant, chicanes rapides, bumper, route large sous un portique, piques, tube qui tourne, chicanes longues, grand S.",
    goal: {
      id: "under",
      t: 48.5
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 S3.c B S2.t137 S [crs1] S2 [cds1] B ZR4 S ZL4 S HR S2 B C*3 WI W2 WO S HL S2 TI TM TRR TM TLL TM TO S ZR3 S ZL3 B [cdi1] [dn2] [cdo1] ZZR S B2 finish*2",
    obst: [
      {
        k: "bumper",
        at: 0.372,
        side: 7.5,
        s: 0.8
      },
      {
        k: "spikes",
        at: 0.497,
        side: -7.5,
        s: 0.7
      },
      {
        k: "wallS",
        at: 0.064,
        side: 26,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.064,
        side: -26,
        rot: Math.PI / 2
      },
      {
        k: "board_right",
        at: 0.19,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.27,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.432,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.426,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.426,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.506,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.736,
        side: -20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 45.5,
      or: 47.9,
      argent: 55,
      bronze: 64.6
    }
  },
  {
    // Chapitre 9 · 2/6 — TECHNIQUE (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : bifurcation, la voie de droite est accélérée. Lacets en S, passage ÉTROIT (12 m) entre
    // des piliers fins, ralentisseurs, deux chicanes serrées, un BUMPER entre deux blocs d'acier, wall-ride, CROISEMENT traversé deux fois (boucle de virages serrés), descente, des
    // PIQUES avant l'arrivée.
    id: "laminoir",
    name: "Laminoir",
    decor: "factory",
    difficulty: 3,
    profil: "technique",
    appris: "D\xE9part : bifurcation, voie de droite acc\xE9l\xE9r\xE9e. Au programme : lacets en S, passage \xE9troit entre des piliers, ralentisseurs, chicanes serr\xE9es, bumper, wall-ride, croisement travers\xE9 deux fois, piques.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    script: "start*1 Y2.b B S R S L S R S L B C*3 B NI N2 NO S R S2.x S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "bumper",
        at: 0.543,
        side: -7.5,
        s: 0.8
      },
      {
        k: "spikes",
        at: 0.958,
        side: 7.5,
        s: 0.7
      },
      {
        k: "board_warn",
        at: 0.265,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.287,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.287,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.301,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.301,
        side: -14
      },
      {
        k: "board_right",
        at: 0.425,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.477,
        side: 16,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.543,
        side: 24
      },
      {
        k: "block",
        at: 0.543,
        side: -24
      },
      {
        k: "board_warn",
        at: 0.768,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 58.6,
      or: 61.7,
      argent: 70.9,
      bronze: 83.3
    }
  },
  {
    // Chapitre 9 · 3/6 — ROLLERCOASTER (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une hélice montante de quatre courbes (les engrenages). Chicane
    // longue, TRIPLE looping à gauche, poutres en croix, wall-rides gauche puis droite, route large sous un portique, chicane longue, PIQUES ESCAMOTABLES, TUBE qui tourne à gauche
    // puis à droite, plongeon à 38°.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : en bas à gauche, en haut à droite.
    id: "engrenages",
    name: "Engrenages",
    decor: "factory",
    difficulty: 3,
    profil: "rollercoaster",
    appris: "D\xE9part : deux boosters et une h\xE9lice montante. Au programme : chicane longue, triple looping, wall-rides des deux c\xF4t\xE9s, un bloc sur chaque mur, route large sous un portique, piques escamotables, tube qui tourne, plongeon.",
    goal: {
      id: "air",
      t: 2
    },
    opts: {
      l: 10
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 CBR2 CBR2 CBR2 CBR2 S C*1 ZR3 B2 OTL S2 B [tr01s] S3< [tr10s] S [tr02s] S3> [tr20s] S2 WI W WO S ZL3 S2 TI TM TLL TM TRR TM TO S B [cdi2] DX [cdo2] S B2 finish*2",
    obst: [
      {
        k: "spikesPop",
        at: 0.605,
        side: 6.5,
        s: 0.75
      },
      {
        k: "board_right",
        at: 0.128,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.188,
        side: 18,
        rot: Math.PI
      },
      {
        k: "beamX",
        at: 0.375,
        side: 28
      },
      {
        k: "beamX",
        at: 0.375,
        side: -28
      },
      {
        k: "gantry",
        at: 0.631,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.626,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.626,
        side: -36
      },
      {
        k: "board_left",
        at: 0.657,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.72,
        side: 18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.45588,
        wall: "bas",
        s: 2
      },
      {
        k: "block",
        at: 0.55623,
        wall: "haut",
        s: 2
      }
    ],
    medals: {
      cristal: 46.6,
      or: 49,
      argent: 56.4,
      bronze: 66.2
    }
  },
  {
    // Chapitre 9 · 4/6 — SPEEDWAY (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters et un tunnel de quatre cases. Très grands virages relevés, un BUMPER, route
    // large sous un portique, chicane rapide, wall-ride à droite, moteur coupé, deux blocs de fonte, grand S, un second BUMPER avant un TUBE qui tourne à droite puis à gauche. Aucun
    // virage serré ; objectif : ne toucher aucune bordure.
    id: "fonderie",
    name: "Fonderie",
    decor: "factory",
    difficulty: 4,
    profil: "speedway",
    appris: "D\xE9part : trois boosters et un tunnel. Au programme : tr\xE8s grands virages relev\xE9s, deux bumpers, route large sous un portique, chicane rapide, wall-ride, moteur coup\xE9, grand S, tube qui tourne.",
    goal: {
      id: "nowall"
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 B3 S4# BRR S B BLL S2 WI W2 WO S C*2 B ZR4 S [tr02l] S4> [tr20l] BRR S2.c BLL B S ZZR S BRR S TI TM TRR TM TLL TM TO S B2 finish*2",
    obst: [
      {
        k: "bumper",
        at: 0.24,
        side: -7.5,
        s: 0.8
      },
      {
        k: "bumper",
        at: 0.78,
        side: 7.5,
        s: 0.8
      },
      {
        k: "gantry",
        at: 0.268,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.262,
        side: 36
      },
      {
        k: "pillar",
        at: 0.262,
        side: -36
      },
      {
        k: "board_right",
        at: 0.315,
        side: -20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.65,
        side: 28
      },
      {
        k: "block",
        at: 0.65,
        side: -28
      },
      {
        k: "board_right",
        at: 0.66,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.785,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 46.4,
      or: 48.8,
      argent: 56.1,
      bronze: 65.9
    }
  },
  {
    // Chapitre 9 · 5/6 — ACROBATIQUE (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une bande rebondissante (150 %). PIQUES ESCAMOTABLES, grand saut reçu
    // sur une descente puis une PLAQUE entre deux dalles de presse, chicane longue, rebond reçu sur une plaque, wall-ride, saut reçu sur une plaque, chicane longue, route large sous un
    // portique et un BUMPER pour finir. Panneaux de montée avant chaque saut.
    id: "presse",
    name: "Presse Hydraulique",
    decor: "factory",
    difficulty: 4,
    profil: "acrobatique",
    appris: "D\xE9part : deux boosters et une bande rebondissante. Au programme : piques escamotables, trois sauts re\xE7us sur des plaques, chicanes longues, wall-ride, route large sous un portique, bumper.",
    goal: {
      id: "under",
      t: 46.5
    },
    opts: {
      l: 20
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B2 S4.j150 S3 C*3 B2 [crv2] UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 S.j150 G2 V-2 [plate3]*10 S [tr01s] S2< [tr10s] S C*3 B2 [crv1] UU G2 DD [cdo1] [plate2]*10 S2 ZL3 S WI W WO S3 finish*2",
    obst: [
      {
        k: "spikesPop",
        at: 0.127,
        side: -6.5,
        s: 0.75
      },
      {
        k: "bumper",
        at: 0.945,
        side: 7.5,
        s: 0.8
      },
      {
        k: "board_up",
        at: 0.04,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.195,
        side: -18,
        rot: Math.PI
      },
      {
        k: "slab",
        at: 0.29,
        side: 60
      },
      {
        k: "slab",
        at: 0.29,
        side: -60
      },
      {
        k: "board_right",
        at: 0.355,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.445,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.69,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.805,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.906,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.9,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.9,
        side: -36
      }
    ],
    medals: {
      cristal: 43,
      or: 45.3,
      argent: 52.1,
      bronze: 61.1
    }
  },
  {
    // Chapitre 9 · 6/6 — TECHNIQUE (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, ralentisseurs, épingles en S. Deux blocs, passage ÉTROIT (12 m) entre
    // des piliers fins, moteur coupé, le MARTEAU qui balaie la route, wall-ride, deux chicanes serrées, des PIQUES, CROISEMENT traversé deux fois (boucle de virages serrés), un BUMPER
    // avant l'arrivée.
    id: "usinefolle",
    name: "Usine Folle",
    decor: "factory",
    difficulty: 5,
    profil: "technique",
    appris: "D\xE9part : deux boosters, ralentisseurs, \xE9pingles en S. Au programme : passage \xE9troit entre des piliers, moteur coup\xE9, marteau, wall-ride, chicanes serr\xE9es, piques, croisement travers\xE9 deux fois, bumper.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 8
    },
    script: "start*2 B2 S2.x R L R L B S2 C*3 B NI N2 NO S R S L B S2.c S2 [tr01s] S2< [tr10s] S R B ZR S ZL B S L B S JX R C*3 R R S JX R S R B [cdi1] [dn2] [cdo1] S B finish*1",
    obst: [
      {
        k: "hammer",
        at: 0.385,
        side: 0,
        s: 1
      },
      {
        k: "spikes",
        at: 0.673,
        side: 7.5,
        s: 0.7
      },
      {
        k: "bumper",
        at: 0.953,
        side: -7.5,
        s: 0.8
      },
      {
        k: "block",
        at: 0.155,
        side: 24
      },
      {
        k: "block",
        at: 0.155,
        side: -24
      },
      {
        k: "board_warn",
        at: 0.205,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.227,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.227,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.242,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.242,
        side: -14
      },
      {
        k: "board_right",
        at: 0.558,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.612,
        side: 16,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.73,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 52.3,
      or: 55.1,
      argent: 63.3,
      bronze: 74.3
    }
  },
  // ---- Ville dans les nuages : vent, deltaplane, gravité faible, sauts ----
  {
    // Chapitre 10 · 1/6 — SPRINT (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis un VENT latéral (trois cases, 150 %) entre deux dalles. Dos d'âne,
    // chicanes rapides, très grand virage plat, route large sous un portique, second très grand virage plat, TUBE qui tourne à droite puis à gauche dans les nuages, descente, grand
    // S et chicanes longues. Aucun virage serré.
    id: "envol",
    name: "Premier Envol",
    decor: "sky",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : trois boosters puis un vent lat\xE9ral entre deux dalles. Au programme : chicanes rapides, tr\xE8s grands virages plats, route large sous un portique, tube qui tourne, grand S, chicanes longues.",
    goal: {
      id: "under",
      t: 48
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B3 S3.w150 S [crs1] S2 [cds1] B ZR4 S ZL4 S HR S2 B C*3 WI W2 WO S2 HL S2 TI TM TRR TM TLL TM TO S B [cdi1] [dn2] [cdo1] ZZR S ZL3 S2 ZR3 S B2 finish*2",
    obst: [
      {
        k: "slab",
        at: 0.064,
        side: 26
      },
      {
        k: "slab",
        at: 0.064,
        side: -26
      },
      {
        k: "board_right",
        at: 0.155,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.233,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.395,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.389,
        side: 36
      },
      {
        k: "pillar",
        at: 0.389,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.483,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.76,
        side: -20,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 45.1,
      or: 47.5,
      argent: 54.6,
      bronze: 64.1
    }
  },
  {
    // Chapitre 10 · 2/6 — ACROBATIQUE SANS BORDURES (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → rampe sans bordures. Trois sauts d'île en île, chacun
    // reçu sur une descente puis une PLAQUE sans bordures (une île suspendue, entre des blocs flottants) ; deux sauts à anneau turbo, chicanes longues, wall-ride, route large sous un
    // portique et grand S, sans bordures non plus. Panneaux de montée avant chaque rampe.
    id: "suspendues",
    name: "\xCEles Suspendues",
    decor: "sky",
    difficulty: 3,
    profil: "acrobatique",
    appris: "D\xE9part : trois boosters \u2192 rampe sans bordures. Au programme : trois sauts d\u2019\xEEle en \xEEle re\xE7us sur des plaques sans bordures, anneaux turbo, chicanes longues, wall-ride, route large, grand S.",
    goal: {
      id: "under",
      t: 49.5
    },
    opts: {
      l: 20
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B3_ [crv1]_ UU_ GR2 DD_ [cdo1]_ [plate3]*0 S2_ C*3 B2_ [crv2]_ UX_ G2 DX_ DX_ [cdo2]_ [plate3]*0 S2_ ZR3_ C*3 B2_ [tr01s] S2< [tr10s] B_ S_ [crv1]_ UU_ GR2 DD_ [cdo1]_ [plate2]*0 S2_ ZL3_ S_ WI_ W2_ WO_ S_ ZZR_ S3_ finish*2",
    obst: [
      {
        k: "board_up",
        at: 0.055,
        side: 18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.13,
        side: 60
      },
      {
        k: "block",
        at: 0.13,
        side: -60
      },
      {
        k: "board_up",
        at: 0.22,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.358,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.61,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.72,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.827,
        side: 0,
        s: 2
      },
      {
        k: "pillarThin",
        at: 0.82,
        side: 36
      },
      {
        k: "pillarThin",
        at: 0.82,
        side: -36
      }
    ],
    medals: {
      cristal: 45.7,
      or: 48.2,
      argent: 55.4,
      bronze: 65
    }
  },
  {
    // Chapitre 10 · 3/6 — TECHNIQUE (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une RAFALE (vent à 180 %). Lacets en S dans le vent, passage ÉTROIT
    // (12 m) entre des piliers fins, deux chicanes serrées, wall-ride, deux murets coupe-vent, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: "rafales",
    name: "Rafales",
    decor: "sky",
    difficulty: 4,
    profil: "technique",
    appris: "D\xE9part : deux boosters et une rafale. Au programme : lacets dans le vent, passage \xE9troit entre des piliers, chicanes serr\xE9es, wall-ride, murets coupe-vent, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 1,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    script: "start*1 B2 S2.w180 S R S L S R B S2 C*3 B S.w150 S2 R S L B NI N2 NO S2.w120 S R S L B ZR S ZL B S [tr01s] S2< [tr10s] S3 R B S2 L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "board_warn",
        at: 0.296,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.316,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.316,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.33,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.33,
        side: -14
      },
      {
        k: "board_right",
        at: 0.44,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.49,
        side: 16,
        rot: Math.PI
      },
      {
        k: "wallSLow",
        at: 0.673,
        side: 24,
        rot: Math.PI / 2
      },
      {
        k: "wallSLow",
        at: 0.673,
        side: -24,
        rot: Math.PI / 2
      },
      {
        k: "board_warn",
        at: 0.784,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 59,
      or: 62.1,
      argent: 71.4,
      bronze: 83.8
    }
  },
  {
    // Chapitre 10 · 4/6 — ROLLERCOASTER (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters, gravité réduite (40 %) et un grand looping. Chicane longue,
    // wall-rides gauche et droite, LOOPING MODULAIRE à gauche, route large sous un portique, chicane longue, TUBE qui tourne à gauche puis à droite, passage ÉTROIT, plongeon à 38°
    // et retour à la gravité normale.
    // 0.11.3 (wall-ride) : le mur droit devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: "montgolfieres",
    name: "Montgolfi\xE8res",
    decor: "sky",
    difficulty: 4,
    profil: "rollercoaster",
    appris: "D\xE9part : trois boosters, gravit\xE9 r\xE9duite et grand looping. Au programme : chicanes longues, wall-ride en bosse \xE0 droite (monter, redescendre), wall-ride \xE0 gauche, looping modulaire, route large, tube qui tourne, passage \xE9troit, plongeon.",
    goal: {
      id: "air",
      t: 3
    },
    opts: {
      l: 10
    },
    pilot: {
      vCap: 58
    },
    script: "start*2 B3 S.g40 OB S2 C*1 ZR3 B2 [tr01s] S3< [tr10s] S [tr02s] ZR4> ZL4> [tr20s] S B LPL1 S WI W WO S ZL3 S TI TM TLL TM TRR TM TO S NI N2 NO S B [cdi2] DX [cdo2] S.g100 S2 B2 finish*2",
    obst: [
      {
        k: "board_warn",
        at: 0.03984,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.13359,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.48828,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.61016,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.60703,
        side: 36
      },
      {
        k: "pillar",
        at: 0.60703,
        side: -36
      },
      {
        k: "board_left",
        at: 0.63516,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.67891,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.85391,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 46.9,
      or: 49.4,
      argent: 56.8,
      bronze: 66.7
    }
  },
  {
    // Chapitre 10 · 5/6 — SPEEDWAY SANS BORDURES (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, vent latéral et un très grand virage relevé, sans bordures.
    // Deux murs coupe-vent, route large sous un portique, chicane rapide, wall-ride à droite, second vent, grand S et un TUBE qui tourne à droite puis à gauche. Aucun virage serré ;
    // objectif : ne toucher aucune bordure (il n'y en a presque pas).
    id: "pontvents",
    name: "Pont des Vents",
    decor: "sky",
    difficulty: 5,
    profil: "speedway",
    appris: "D\xE9part : deux boosters, vent lat\xE9ral, tr\xE8s grand virage relev\xE9 sans bordures. Au programme : murs coupe-vent, route large sous un portique, chicane rapide, wall-ride, grand S, tube qui tourne.",
    goal: {
      id: "speed",
      v: 240
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 B2_ S2.w150_ BRR_ S_ B_ BLL_ S2_ WI_ W2_ WO_ S_ C*2 B_ ZR4_ S_ [tr02l] S4> [tr20l] BRR_ S2.w100_ B_ BLL_ S_ ZZR_ S_ BRR_ S_ TI TM TRR TM TLL TM TO S_ B2 finish*2",
    obst: [
      {
        k: "wallS",
        at: 0.126,
        side: 28,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.126,
        side: -28,
        rot: Math.PI / 2
      },
      {
        k: "gantry",
        at: 0.247,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.241,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.241,
        side: -36
      },
      {
        k: "board_right",
        at: 0.296,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.65,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.777,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 43.8,
      or: 46.1,
      argent: 53,
      bronze: 62.2
    }
  },
  {
    // Chapitre 10 · 6/6 — ACROBATIQUE (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : plaque DELTAPLANE, ralentisseur et un vide : on plane six niveaux plus bas, au-dessus
    // de l'avenue de la cité (piliers et immeubles en blocs). Retour à la voiture, grand saut reçu sur une descente puis une PLAQUE, chicane longue, wall-ride, saut à anneau turbo
    // reçu sur une plaque, chicane longue, route large sous un portique.
    id: "cite",
    name: "Cit\xE9 C\xE9leste",
    decor: "sky",
    difficulty: 5,
    profil: "acrobatique",
    appris: "D\xE9part : plaque deltaplane, vol au-dessus de la cit\xE9. Au programme : grand saut re\xE7u sur une plaque, chicanes longues, wall-ride, saut \xE0 anneau turbo re\xE7u sur une plaque, route large.",
    goal: {
      id: "under",
      t: 50
    },
    opts: {
      l: 40
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 S.e S.x G2 V-6 [dn4] [cdo2] S10 S.e S2 C*3 B2 [crv2] UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 [tr01s] S2< [tr10s] S C*3 B2 [crv1] UU GR2 DD [cdo1] [plate2]*10 S2 ZL3 S WI W WO S3 finish*2",
    obst: [
      {
        k: "pillar",
        at: 0.12,
        side: 30
      },
      {
        k: "pillar",
        at: 0.12,
        side: -30
      },
      {
        k: "block",
        at: 0.165,
        side: 30
      },
      {
        k: "block",
        at: 0.165,
        side: -30
      },
      {
        k: "board_up",
        at: 0.3,
        side: 18,
        rot: Math.PI
      },
      {
        k: "slab",
        at: 0.395,
        side: 60
      },
      {
        k: "slab",
        at: 0.395,
        side: -60
      },
      {
        k: "board_right",
        at: 0.45,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_up",
        at: 0.695,
        side: -18,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.82,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.912,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.906,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.906,
        side: -36
      }
    ],
    medals: {
      cristal: 46.4,
      or: 48.8,
      argent: 56.1,
      bronze: 65.9
    }
  },
  // ---- Canyon de cristal : gravité inversée, plafonds, verre, volant inversé ----
  {
    // Chapitre 11 · 1/6 — SPRINT (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters puis le VOLANT INVERSÉ (trois cases) entre deux cristaux. Dos d'âne,
    // chicanes rapides, très grand virage plat, route large sous un portique, CROISEMENT traversé deux fois (boucle de trois virages géants), descente, grand S. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement monte d'un niveau dans un virage géant relevé, puis redescend.
    id: "galerie",
    name: "Galerie de Cristal",
    decor: "caves",
    difficulty: 2,
    profil: "sprint",
    appris: "D\xE9part : deux boosters puis volant invers\xE9 entre deux cristaux. Au programme : chicanes rapides, tr\xE8s grand virage plat, route large sous un portique, croisement travers\xE9 deux fois, boucle en pente relev\xE9e, grand S.",
    goal: {
      id: "under",
      t: 49.5
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 S3.y S2 [crs1] S2 [cds1] B ZR4 S ZL4 S HR S2 B C*3 WI W2 WO S2 JX S4 XUR1 XBR XDR1 S2 C*3 S JX S B [cdi1] [dn2] [cdo1] ZZR S B2 finish*2",
    obst: [
      {
        k: "pyramidS",
        at: 0.08473,
        side: 28
      },
      {
        k: "pyramidS",
        at: 0.08473,
        side: -28
      },
      {
        k: "board_right",
        at: 0.16004,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.23954,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.40272,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.39854,
        side: 36
      },
      {
        k: "pillar",
        at: 0.39854,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.45084,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.51778,
        side: -24,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 45.8,
      or: 48.2,
      argent: 55.4,
      bronze: 65
    }
  },
  {
    // Chapitre 11 · 2/6 — TECHNIQUE (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : booster puis une VRILLE avec inversion de gravité : la voiture roule au PLAFOND.
    // Lacets serrés au plafond, retour au sol par une seconde vrille, passage ÉTROIT (12 m) entre des stalactites, deux chicanes serrées, deux cales de cristal, wall-ride, CROISEMENT
    // traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: "plafond",
    name: "Plafond Renvers\xE9",
    decor: "caves",
    difficulty: 4,
    profil: "technique",
    appris: "D\xE9part : vrille avec inversion de gravit\xE9, on roule au plafond. Au programme : lacets au plafond, retour au sol, passage \xE9troit entre des stalactites, chicanes serr\xE9es, wall-ride, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 1,
      a: 1,
      b: 2
    },
    opts: {
      l: 8
    },
    script: "start*2 B TW.f S2^ B^ R^ S^ L^ S2^ R^ S^ L^ C^ B^ S2^ TWB.f S2 B NI N2 NO R S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S3 R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*1",
    obst: [
      {
        k: "board_warn",
        at: 0.34,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.367,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.367,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.38,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.38,
        side: -14
      },
      {
        k: "board_right",
        at: 0.452,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.5,
        side: 16,
        rot: Math.PI
      },
      {
        k: "wedge",
        at: 0.56,
        side: 24
      },
      {
        k: "wedge",
        at: 0.56,
        side: -24,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.79,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 56.4,
      or: 59.4,
      argent: 68.3,
      bronze: 80.1
    }
  },
  {
    // Chapitre 11 · 3/6 — ACROBATIQUE (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une plaque d'INVERSION DE GRAVITÉ : la voiture « tombe » au
    // plafond, huit niveaux plus haut. Cinq inversions sol ↔ plafond (dont un pont de verre au plafond) ; la dernière retombe de dix niveaux sur une PLAQUE entre deux cristaux.
    // Chicanes longues, route large sous un portique, wall-ride, passage ÉTROIT.
    id: "cristalfele",
    name: "Cristal F\xEAl\xE9",
    decor: "caves",
    difficulty: 4,
    profil: "acrobatique",
    appris: "D\xE9part : deux boosters et une inversion de gravit\xE9. Au programme : cinq inversions sol-plafond, pont de verre au plafond, chute de dix niveaux sur une plaque, chicanes longues, route large, passage \xE9troit.",
    goal: {
      id: "under",
      t: 47.5
    },
    opts: {
      l: 8
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B2 S.f V8 S4^ C^ B2^ S.f^ V-8 S4 C*3 B2 S.f V8 S2.v^ S2^ B2^ S.f^ V-8 S4 C*3 B2 S.f V10 S4^ B2^ S.f^ V-10 [plate3]*10 S2 ZR3 S WI W WO S ZL3 S2 [tr01s] S2< [tr10s] S NI N NO [cdi1] [dn2] [cdo1] S2 finish*2",
    obst: [
      {
        k: "pyramidS",
        at: 0.545,
        side: 60
      },
      {
        k: "pyramidS",
        at: 0.545,
        side: -60
      },
      {
        k: "board_right",
        at: 0.58,
        side: -20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.662,
        side: 0,
        s: 2
      },
      {
        k: "pillarThin",
        at: 0.656,
        side: 36
      },
      {
        k: "pillarThin",
        at: 0.656,
        side: -36
      },
      {
        k: "board_left",
        at: 0.695,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.88,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 43.9,
      or: 46.2,
      argent: 53.1,
      bronze: 62.3
    }
  },
  {
    // Chapitre 11 · 4/6 — SPEEDWAY (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis un S en miroir de très grands virages relevés (gauche, droite).
    // Route large sous un portique, chicane rapide, wall-ride à droite, pont de verre entre deux murs-miroirs, grand S vers la gauche, TUBE qui tourne à gauche puis à droite (en
    // miroir des autres tubes). Aucun virage serré ; objectif : ne toucher aucune bordure.
    id: "miroir",
    name: "Miroir",
    decor: "caves",
    difficulty: 4,
    profil: "speedway",
    appris: "D\xE9part : trois boosters puis un S en miroir. Au programme : route large sous un portique, chicane rapide, wall-ride, pont de verre entre deux murs-miroirs, grand S, tube qui tourne \xE0 gauche puis \xE0 droite.",
    goal: {
      id: "speed",
      v: 240
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 70
    },
    script: "start*3 B3 BLL S BRR S2 WI W2 WO S C*2 B ZR4 S [tr02l] S4> [tr20l] BRR S BLL S B2 S3.v B ZZL S BLL S BRR S TI TM TLL TM TRR TM TO S B2 finish*2",
    obst: [
      {
        k: "gantry",
        at: 0.206,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.2,
        side: 36
      },
      {
        k: "pillar",
        at: 0.2,
        side: -36
      },
      {
        k: "board_right",
        at: 0.25,
        side: -20,
        rot: Math.PI
      },
      {
        k: "wallS",
        at: 0.586,
        side: 28,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.586,
        side: -28,
        rot: Math.PI / 2
      },
      {
        k: "board_left",
        at: 0.608,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.8,
        side: 18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 47,
      or: 49.5,
      argent: 57,
      bronze: 66.9
    }
  },
  {
    // Chapitre 11 · 5/6 — ROLLERCOASTER (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : booster, descente, puis une VRILLE vers le plafond (pentes au plafond, booster),
    // retour au sol par une seconde vrille, double looping à gauche, deux cales de cristal, chicane longue, wall-rides gauche et droite, route large sous un portique, LOOPING
    // MODULAIRE, TUBE qui tourne à gauche puis à droite.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: "vrilles",
    name: "Vrilles Souterraines",
    decor: "caves",
    difficulty: 5,
    profil: "rollercoaster",
    appris: "D\xE9part : booster, descente, vrille vers le plafond. Au programme : pentes au plafond, retour au sol, double looping, chicanes longues, wall-ride en bosse (monter, redescendre), wall-ride \xE0 droite, route large, looping modulaire, tube qui tourne.",
    goal: {
      id: "section",
      a: 1,
      t: 33.5
    },
    opts: {
      l: 10
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B [cdi1] [dn2] [cdo1] TW.f S2^ D^ S2^ B^ S2^ U^ S^ TWB.f S2 B ODL S2 C*1 ZR3 B2 [tr01s] ZL4< ZR4< [tr10s] S [tr02s] S3> [tr20s] S2 WI W WO S ZL3 S2 LPR2 S2 TI TM TLL TM TRR TM TO S B2 finish*2",
    obst: [
      {
        k: "wedge",
        at: 0.30147,
        side: 26
      },
      {
        k: "wedge",
        at: 0.30147,
        side: -26,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.31083,
        side: -20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.63436,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.63035,
        side: 36
      },
      {
        k: "pillar",
        at: 0.63035,
        side: -36
      },
      {
        k: "board_left",
        at: 0.65441,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.7012,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.81885,
        side: -18,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 48.2,
      or: 50.7,
      argent: 58.3,
      bronze: 68.5
    }
  },
  {
    // Chapitre 11 · 6/6 — TECHNIQUE (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : booster et un VERRE très glissant (500 %), épingles en S. Passage ÉTROIT (12 m) entre
    // des stalactites, deux chicanes serrées, wall-ride, deux pyramides de cristal au cœur de la montagne, CROISEMENT traversé deux fois (boucle de virages serrés), descente.
    id: "coeur",
    name: "C\u0153ur de la Montagne",
    decor: "caves",
    difficulty: 5,
    profil: "technique",
    appris: "D\xE9part : booster et verre tr\xE8s glissant, \xE9pingles en S. Au programme : passage \xE9troit entre des stalactites, chicanes serr\xE9es, wall-ride, pyramides de cristal, croisement travers\xE9 deux fois.",
    goal: {
      id: "turbo",
      n: 1,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    script: "start*2 B S2.v500 S R L R L B S2 C*3 B NI N2 NO S R S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S3 R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3",
    obst: [
      {
        k: "board_warn",
        at: 0.212,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.234,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.234,
        side: -14
      },
      {
        k: "pillarThin",
        at: 0.249,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.249,
        side: -14
      },
      {
        k: "board_right",
        at: 0.35,
        side: -16,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.408,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pyramidS",
        at: 0.635,
        side: 24
      },
      {
        k: "pyramidS",
        at: 0.635,
        side: -24
      },
      {
        k: "board_warn",
        at: 0.75,
        side: 16,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 49.5,
      or: 52.1,
      argent: 59.9,
      bronze: 70.3
    }
  },
  // ---- Atelier des mécanismes (chapitre BONUS, 12e) : obstacles puis pièces mobiles, un à un ----
  {
    // Chapitre 12 (Atelier, bonus) · 1/6 — MÉCANISME : bumpers et piques fixes sur les bords : ils ne gênent que si l’on coupe les virages.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // route large sous un portique de poutres, grand S ; deux murs pleins au départ, deux blocs à l'arrivée.
    id: "garde",
    name: "Garde-Fous",
    decor: "atelier",
    difficulty: 1,
    profil: "atelier",
    meca: [
      "bumper",
      "spikes"
    ],
    appris: "D\xE9part : quatre boosters \u2192 vague. Au programme : bumpers (ils repoussent) et piques fixes sur les bords : rester sur la route les \xE9vite. Puis chicanes longues, route large sous un portique, grand S.",
    goal: {
      id: "nowall"
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B4 [cds1] S [crs1] S2 B HR S2 C S HL S B [cdi1] [dn2] [cdo1] B2 S ZR3 S ZL3 S WI W2 WO S2 ZZR S B finish*2",
    obst: [
      {
        k: "bumper",
        at: 0.15744,
        side: -7.5,
        s: 0.8
      },
      {
        k: "spikes",
        at: 0.28893,
        side: 7.5,
        s: 0.7
      },
      {
        k: "bumper",
        at: 0.41696,
        side: 7.5,
        s: 0.8
      },
      {
        k: "wallS",
        at: 0.07,
        side: 26,
        rot: Math.PI / 2
      },
      {
        k: "wallS",
        at: 0.07,
        side: -26,
        rot: Math.PI / 2
      },
      {
        k: "board_right",
        at: 0.515,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.6,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.761,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.755,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.755,
        side: -36
      },
      {
        k: "board_right",
        at: 0.85,
        side: -20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.95,
        side: 28
      },
      {
        k: "block",
        at: 0.95,
        side: -28
      }
    ],
    medals: {
      cristal: 33.5,
      or: 35.2,
      argent: 40.5,
      bronze: 47.6
    }
  },
  {
    // Chapitre 12 (Atelier, bonus) · 2/6 — MÉCANISME : piques escamotables en travers de la route : on passe quand elles sont rentrées.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // CROISEMENT traversé deux fois (boucle de trois virages géants), passage ÉTROIT entre des piliers fins.
    // 0.11.4 (familles) : le premier virage géant de la boucle est relevé.
    id: "cadence",
    name: "En Cadence",
    decor: "atelier",
    difficulty: 1,
    profil: "atelier",
    meca: [
      "spikesPop"
    ],
    appris: "D\xE9part : trois boosters \u2192 trois cases. Au programme : piques escamotables en travers de la route : on passe quand elles sont rentr\xE9es. Puis chicanes longues, croisement travers\xE9 deux fois (un virage g\xE9ant relev\xE9), passage \xE9troit.",
    goal: {
      id: "section",
      a: 1,
      b: 2,
      t: 29.3
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B3 S3 [crs1] S B HR S2 C S2 HL S B [cdi1] [dn2] [cdo1] B2 ZR3 S ZL3 S JX S4 XBR XR XR S2 C*3 S JX S NI N NO S B finish*2",
    obst: [
      {
        k: "spikesPop",
        at: 0.03638,
        side: 0,
        s: 1.1,
        ph: 0.583
      },
      {
        k: "spikesPop",
        at: 0.07629,
        side: 0,
        s: 1.1,
        ph: 0.167
      },
      {
        k: "board_right",
        at: 0.33451,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.47535,
        side: 18,
        rot: Math.PI
      },
      {
        k: "board_right",
        at: 0.55047,
        side: -24,
        rot: Math.PI
      },
      {
        k: "slab",
        at: 0.83451,
        side: 26
      },
      {
        k: "slab",
        at: 0.83451,
        side: -26
      },
      {
        k: "board_warn",
        at: 0.90962,
        side: 16,
        rot: Math.PI
      },
      {
        k: "pillarThin",
        at: 0.9284,
        side: 14
      },
      {
        k: "pillarThin",
        at: 0.9284,
        side: -14
      }
    ],
    medals: {
      cristal: 41.5,
      or: 43.7,
      argent: 50.3,
      bronze: 59
    }
  },
  {
    // Chapitre 12 (Atelier, bonus) · 3/6 — MÉCANISME : une boule balancier puis un mur coulissant : il faut lire leur rythme.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // route large sous un portique, TUBE qui tourne à droite puis à gauche ; deux blocs à l'arrivée.
    id: "pendule",
    name: "Le Pendule",
    decor: "atelier",
    difficulty: 2,
    profil: "atelier",
    meca: [
      "pendulum",
      "slider"
    ],
    appris: "D\xE9part : deux boosters \u2192 vague. Au programme : une boule balancier puis un mur coulissant : on lit leur rythme. Puis chicanes longues, route large sous un portique, tube qui tourne \xE0 droite puis \xE0 gauche.",
    goal: {
      id: "nowall"
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 [crs1] S2 [cds1] S2 HR S B C S2 HL S2 B [cdi1] [dn2] [cdo1] B2 S ZR3 S ZL3 S WI W WO S TI TM TRR TM TLL TM TO S B finish*2",
    obst: [
      {
        k: "pendulum",
        at: 0.0433,
        side: 0,
        s: 1,
        ph: 0
      },
      {
        k: "slider",
        at: 0.25279,
        side: 0,
        s: 1,
        ph: 0.75
      },
      {
        k: "board_right",
        at: 0.415,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.5,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.606,
        side: 0,
        s: 2
      },
      {
        k: "pillar",
        at: 0.6,
        side: 36
      },
      {
        k: "pillar",
        at: 0.6,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.65,
        side: 18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.96,
        side: 28
      },
      {
        k: "block",
        at: 0.96,
        side: -28
      }
    ],
    medals: {
      cristal: 34,
      or: 35.8,
      argent: 41.2,
      bronze: 48.3
    }
  },
  {
    // Chapitre 12 (Atelier, bonus) · 4/6 — MÉCANISME : un marteau tournant puis un balayeur : des obstacles qui tournent.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicane longue,
    // une PLAQUE bordée (entre deux blocs) traversée par la route, chicane longue, route large sous un portique.
    id: "rotors",
    name: "Rotors",
    decor: "atelier",
    difficulty: 2,
    profil: "atelier",
    meca: [
      "hammer",
      "sweeper"
    ],
    appris: "D\xE9part : trois cases \u2192 trois boosters. Au programme : un marteau tournant puis un balayeur : on entre juste apr\xE8s leur passage. Puis chicanes longues, une plaque travers\xE9e, route large sous un portique.",
    goal: {
      id: "norespawn"
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 62
    },
    script: "start*2 S3 B3 [cds1] S [crs1] S2 HR S B C S2 HL S B [cdi1] [dn2] [cdo1] B2 S ZR3 S [plate3]*10 S ZL3 S WI W WO S2 B finish*2",
    obst: [
      {
        k: "hammer",
        at: 0.0583,
        side: 0,
        s: 1,
        ph: 0.438
      },
      {
        k: "sweeper",
        at: 0.17138,
        side: 0,
        s: 1,
        ph: 0
      },
      {
        k: "board_right",
        at: 0.57,
        side: -20,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.69,
        side: 60
      },
      {
        k: "block",
        at: 0.69,
        side: -60
      },
      {
        k: "board_left",
        at: 0.74,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.873,
        side: 0,
        s: 2
      },
      {
        k: "pillarBase",
        at: 0.867,
        side: 36
      },
      {
        k: "pillarBase",
        at: 0.867,
        side: -36
      }
    ],
    medals: {
      cristal: 32.2,
      or: 33.9,
      argent: 38.9,
      bronze: 45.7
    }
  },
  {
    // Chapitre 12 (Atelier, bonus) · 5/6 — MÉCANISME : un ascenseur et une glissière : la route elle-même bouge.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // un petit LOOPING MODULAIRE (sans mur), route large sous un portique de poutres ; deux murs en L à l'arrivée.
    id: "montecharge",
    name: "Monte-Charge",
    decor: "atelier",
    difficulty: 3,
    profil: "atelier",
    meca: [
      "lift",
      "slide"
    ],
    appris: "D\xE9part : cinq boosters \u2192 vague. Au programme : la route bouge, un ascenseur (la dalle monte puis redescend) et une glissi\xE8re. Puis chicanes longues, petit looping modulaire, route large sous un portique.",
    goal: {
      id: "section",
      a: 1,
      t: 22.6
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 64
    },
    movers: [
      {
        ms: 100,
        ma: 1
      },
      {
        ms: 100,
        ma: 0.5
      }
    ],
    script: "start*2 B5 S [crs1] S2~ B HR S2= C S HL S B [cdi1] [dn2] [cdo1] B2 S ZR3 S ZL3 S LPR0 S WI W WO S2 B finish*2",
    obst: [
      {
        k: "board_right",
        at: 0.488,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.587,
        side: 20,
        rot: Math.PI
      },
      {
        k: "board_warn",
        at: 0.685,
        side: 18,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.882,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.876,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.876,
        side: -36
      },
      {
        k: "wallSL",
        at: 0.95,
        side: 28
      },
      {
        k: "wallSL",
        at: 0.95,
        side: -28,
        rot: Math.PI
      }
    ],
    medals: {
      cristal: 31,
      or: 32.7,
      argent: 37.6,
      bronze: 44.1
    }
  },
  {
    // Chapitre 12 (Atelier, bonus) · 6/6 — MÉCANISME : marteau, balancier et mur coulissant à la suite : tout le chapitre d’un coup.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes rapides,
    // route large sous un portique de poutres, TUBE qui tourne à droite puis à gauche ; deux blocs à l'arrivée.
    id: "grandatelier",
    name: "Le Grand Atelier",
    decor: "atelier",
    difficulty: 3,
    profil: "atelier",
    meca: [
      "hammer",
      "pendulum",
      "slider"
    ],
    appris: "D\xE9part : deux boosters \u2192 deux cases. Au programme : un marteau, un balancier puis un mur coulissant \xE0 la suite. Puis chicanes rapides, route large sous un portique, tube qui tourne \xE0 droite puis \xE0 gauche.",
    goal: {
      id: "norespawn"
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 56
    },
    script: "start*2 B2 S2 [cds1] S2 [crs1] S B HR S2 C S2 HL S2 B [cdi1] [dn2] [cdo1] B2 S ZR4 S ZL4 S WI W WO S TI TM TRR TM TLL TM TO S B finish*2",
    obst: [
      {
        k: "hammer",
        at: 0.0272,
        side: 0,
        s: 1,
        ph: 0.966
      },
      {
        k: "pendulum",
        at: 0.14637,
        side: 0,
        s: 1,
        ph: 0.7
      },
      {
        k: "slider",
        at: 0.26813,
        side: 0,
        s: 1,
        ph: 0.396
      },
      {
        k: "board_right",
        at: 0.415,
        side: -20,
        rot: Math.PI
      },
      {
        k: "board_left",
        at: 0.513,
        side: 20,
        rot: Math.PI
      },
      {
        k: "gantry",
        at: 0.635,
        side: 0,
        s: 2
      },
      {
        k: "beamPost",
        at: 0.629,
        side: 36
      },
      {
        k: "beamPost",
        at: 0.629,
        side: -36
      },
      {
        k: "board_warn",
        at: 0.675,
        side: 18,
        rot: Math.PI
      },
      {
        k: "block",
        at: 0.96,
        side: 28
      },
      {
        k: "block",
        at: 0.96,
        side: -28
      }
    ],
    medals: {
      cristal: 37.5,
      or: 39.4,
      argent: 45.3,
      bronze: 53.2
    }
  },
  // ---- 0.17.0 (COMPLETE-002, COMPLETE-011) : deux chapitres BONUS, chacun centré sur ce que la carrière n'employait pas ----------------------------------------------
  // Champ `chapitre` (themes.js : EXTRA_CHAPTERS) : ces circuits sont rangés APRÈS l'Atelier (les 72 d'avant gardent leur rang) mais s'ouvrent au milieu de la carrière
  // (career.js : BONUS). Chacun déclare dans `meca` la mécanique qu'il enseigne ; tools/contract.mjs vérifie qu'elle y est et que le pilote la vit. Mécanismes à rythme
  // (pièces mobiles) placés par recherche (tools/lab.mjs) : le pilote passe sans choc de 75 à 115 % de sa vitesse, et repart de chaque checkpoint.
  // Chapitre 13 · Les Éléments (ouvert par 4 médailles au chapitre 5)
  {
    // 13 · 1/6 — RESPIRATION : une AMBIANCE d'auteur (nuit brumeuse, musique du menu) et trois DÉCLENCHEURS (l'aube se lève au checkpoint, la brume se dissipe avant la
    // descente, un éclat à l'arrivée). Sprint sans difficulté : route large, chicanes rapides, deux virages énormes, grand S.
    id: "clairdelune",
    name: "Clair de Lune",
    decor: "isles",
    chapitre: "elements",
    difficulty: 1,
    profil: "sprint",
    meca: [
      "ambiance",
      "declencheurs"
    ],
    appris: "D\xE9part : une route large sous la lune. Au programme : une nuit brumeuse choisie par l\u2019auteur, l\u2019aube qui se l\xE8ve au checkpoint, la brume qui se dissipe avant la descente, chicanes rapides, grand S.",
    goal: {
      id: "under",
      t: 39
    },
    opts: {
      l: 4
    },
    pilot: {
      vCap: 66
    },
    params: {
      ambiance: {
        sky: "night",
        fog: "misty",
        music: "menu"
      },
      scripts: [
        {
          x: -16,
          z: -15,
          a: "sky",
          v: "dawn"
        },
        {
          x: -31,
          z: -21,
          a: "fog",
          v: "clear"
        },
        {
          x: -33,
          z: -31,
          a: "burst",
          v: "#ffd66b"
        }
      ]
    },
    script: "start*3 WI W WO B3 HL S B2 ZR4 S ZL4 S C*3 B2 WI W WO S HR S B2 [cdi1] [dn2] [cdo1] S ZZL S B2 finish*3",
    medals: {
      cristal: 34,
      or: 35.8,
      argent: 41.2,
      bronze: 48.4
    }
  },
  {
    // 13 · 2/6 — RESPIRATION : TROIS TOURS d'une boucle courte (le passage de la ligne est un point de retour à chaque tour). Quatre très grands virages relevés,
    // chicanes longues dans les deux sens, route large : on apprend la boucle, on la réussit au troisième tour.
    id: "manege",
    name: "Man\xE8ge",
    decor: "city",
    chapitre: "elements",
    difficulty: 1,
    profil: "speedway",
    meca: [
      "tours"
    ],
    appris: "D\xE9part : deux boosters \u2192 un virage relev\xE9. Au programme : trois tours d\u2019une boucle courte, quatre tr\xE8s grands virages relev\xE9s, chicanes longues, route large ; la ligne sert de point de retour \xE0 chaque tour.",
    goal: {
      id: "section",
      a: 0,
      b: 1,
      t: 21.7
    },
    opts: {
      l: 4
    },
    pilot: {
      vCap: 70
    },
    laps: 3,
    script: "start*2 B2 S2 B BRR B2 ZR3 ZL3 BRR S WI WO BRR C*2 B ZL3 ZR3 BRR finish*2",
    medals: {
      cristal: 77.5,
      or: 81.6,
      argent: 93.9,
      bronze: 110.2
    }
  },
  {
    // 13 · 3/6 — PLUIE : piste mouillée partout (moins d'adhérence) et FLAQUES qui glissent beaucoup ; la pluie forcit et faiblit pendant la course (envVary).
    // Mêmes flaques au même endroit pour tout le monde (graine). Ambiance : averse et brume.
    id: "averse",
    name: "Averse",
    decor: "jungle",
    chapitre: "elements",
    difficulty: 2,
    profil: "sprint",
    meca: [
      "pluie"
    ],
    appris: "D\xE9part : trois cases \u2192 chicane longue sous l\u2019averse. Au programme : piste mouill\xE9e et flaques qui glissent, une pluie qui forcit et faiblit, tr\xE8s grands virages, chicanes, route large, grand S.",
    goal: {
      id: "nowall"
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    params: {
      rain: 85,
      envSeed: 12,
      envVary: true,
      ambiance: {
        sky: "day",
        weather: "rain",
        fog: "misty"
      }
    },
    script: "start*2 S3 ZR3 B2 S ZL3 S B2 HR S2 C*3 B2 S2 [crs1] S2 [cds1] B HL S B2 WI W WO S ZZR S B2 finish*2",
    medals: {
      cristal: 32.6,
      or: 34.4,
      argent: 39.5,
      bronze: 46.4
    }
  },
  {
    // 13 · 4/6 — VENT et RAFALES : vent de 25 % vers le nord-ouest, rafales de 70 % dans la même direction. Selon le cap, il pousse, freine ou déporte (+5 s pour le
    // pilote par rapport au même circuit sans vent). Très grands virages relevés, wall-ride sur le mur droit, route large.
    id: "bourrasques",
    name: "Bourrasques",
    decor: "sky",
    chapitre: "elements",
    difficulty: 3,
    profil: "speedway",
    meca: [
      "vent",
      "rafales"
    ],
    appris: "D\xE9part : quatre boosters \u2192 virage relev\xE9. Au programme : vent constant et rafales qui poussent par \xE0-coups (selon le cap, il aide ou freine), tr\xE8s grands virages relev\xE9s, wall-ride, route large, chicanes.",
    goal: {
      id: "speed",
      v: 250
    },
    opts: {
      l: 8
    },
    pilot: {
      vCap: 70
    },
    params: {
      wind: 25,
      windDir: 315,
      gust: 70,
      envSeed: 5
    },
    script: "start*2 B4 BRR S2 B ZR4 S ZL4 B BLL S2 C*2 WI W WO S B BRR S2 B [tr02l] S4> [tr20l] S B BLL S2 C*3 ZR3 S ZL3 S B2 BRR S2 B2 finish*2",
    medals: {
      cristal: 49.1,
      or: 51.6,
      argent: 59.4,
      bronze: 69.7
    }
  },
  {
    // 13 · 5/6 — GIVRE : plaques de verglas (35 % d'adhérence) sur les lignes droites, de nuit sous la neige. Circuit technique : épingles, route étroite, wall-ride,
    // croisement traversé deux fois ; les plaques se voient et s'évitent (la graine 28 en met sur la trajectoire du pilote).
    id: "givre",
    name: "Nuit de Givre",
    decor: "polar",
    chapitre: "elements",
    difficulty: 3,
    profil: "technique",
    meca: [
      "givre"
    ],
    appris: "D\xE9part : deux boosters \u2192 \xE9pingles. Au programme : plaques de givre sur les lignes droites (on les \xE9vite ou on les traverse droit), route \xE9troite, wall-ride, croisement travers\xE9 deux fois, descente.",
    goal: {
      id: "turbo",
      n: 2,
      a: 1,
      b: 2
    },
    opts: {
      l: 6
    },
    params: {
      frost: 100,
      envSeed: 28,
      ambiance: {
        sky: "night",
        weather: "snow"
      }
    },
    script: "start*2 B2 R L R B S2 C*3 B NI N2 NO S R S L B ZR S ZL B C*3 S [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S NI N NO [cdi1] [dn2] [cdo1] S B finish*1",
    medals: {
      cristal: 47.5,
      or: 50,
      argent: 57.5,
      bronze: 67.5
    }
  },
  {
    // 13 · 6/6 — RESSORT et GRAVITÉ : trois RESSORTS LATÉRAUX au bout d'une voie qui s'arrête (LJR / LJL, track.js : la route reprend dans la colonne voisine) : à 150 %
    // ils font sauter d'une voie à l'autre par-dessus la bordure ; une plaque de basse GRAVITÉ (40 %) allonge le premier saut, une autre rend la gravité normale.
    id: "ressorts",
    name: "Ressorts",
    decor: "orbit",
    chapitre: "elements",
    difficulty: 4,
    profil: "acrobatique",
    meca: [
      "ressort",
      "gravite"
    ],
    appris: "D\xE9part : basse gravit\xE9 \u2192 grand saut re\xE7u sur une plaque. Au programme : trois ressorts lat\xE9raux qui font sauter d\u2019une voie \xE0 l\u2019autre (la voie s\u2019arr\xEAte : il faut le ressort), sauts re\xE7us sur des plaques, route large.",
    goal: {
      id: "perfect",
      n: 2
    },
    opts: {
      l: 12
    },
    pilot: {
      vCap: 60
    },
    script: "start*2 B2 S.g40 [crs1] UU GR2 G5 V-5 [plate3]*10 S3 S.g100 B S.r150 LJR S2 C*3 B2 S [crv1] UU G2 V-2 [plate3]*10 ZR3 S B S.r50 LJL S2 C*3 B2 S [crv2] UX G2 DX DX [cdo2] [plate3]*10 S B S.r150 LJR S2 ZL3 S WI W WO S B2 finish*2",
    medals: {
      cristal: 53.1,
      or: 55.9,
      argent: 64.3,
      bronze: 75.5
    }
  },
  // Chapitre 14 · Grandes Manœuvres (ouvert par 4 médailles au chapitre 9)
  {
    // 14 · 1/6 — RESPIRATION en MOTO : une plaque moto après le grand S, une boucle de virages géants et de chicanes rapides en moto, une seconde plaque rend la voiture.
    id: "balade",
    name: "Balade \xE0 Moto",
    decor: "desert",
    chapitre: "manoeuvres",
    difficulty: 1,
    profil: "sprint",
    meca: [
      "moto"
    ],
    appris: "D\xE9part : deux boosters, grand S, puis une plaque moto. Au programme : une boucle en moto (virages \xE9normes, chicanes rapides, bosses), retour en voiture sur une seconde plaque, route large.",
    goal: {
      id: "under",
      t: 36
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 66
    },
    script: "start*2 B2 ZZR S.o B2 S2 HL S B2 ZR4 S ZL4 S C*3 B2 S [crs1] S2 [cds1] B HR S2 B2 S.o S WI W WO S B2 finish*2",
    medals: {
      cristal: 31.5,
      or: 33.2,
      argent: 38.1,
      bronze: 44.8
    }
  },
  {
    // 14 · 2/6 — PORTES et INTERRUPTEURS (logique du circuit, js/sim/logic.js) : un mur plein barre la route (porte, groupe 2) ; l'interrupteur (pièce du groupe 1) l'ouvre,
    // elle se referme derrière au checkpoint. Le second interrupteur (groupe 3) ouvre la dernière porte (groupe 4) et fait apparaître le pont de l'arrivée (groupe 5, caché au
    // départ). Un retour au checkpoint remet portes et pont dans l'état du checkpoint (on repasse sur l'interrupteur). Sans la logique, le pilote ne finit pas.
    id: "interrupteurs",
    name: "Interrupteurs",
    decor: "factory",
    chapitre: "manoeuvres",
    difficulty: 2,
    profil: "atelier",
    meca: [
      "logic"
    ],
    appris: "D\xE9part : deux boosters, deux cases. Au programme : un interrupteur ouvre la porte devant (elle se referme derri\xE8re, au checkpoint), un second ouvre la derni\xE8re porte et fait appara\xEEtre le pont de l\u2019arriv\xE9e.",
    goal: {
      id: "section",
      a: 1,
      t: 21.3
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 62
    },
    script: "start*2 B2 S2 [crs1] S B2 S3 HR S2 C*3 S B2 S3 ZR3 S ZL3 S HL S B2 S3 WI W WO S2 B finish*2",
    medals: {
      cristal: 30.5,
      or: 32.1,
      argent: 36.9,
      bronze: 43.3
    },
    lgZones: [
      {
        g: 1,
        at: 0.0903
      },
      {
        g: 3,
        at: 0.6715
      },
      {
        g: 5,
        at: 0.9134
      },
      {
        g: 5,
        at: 0.935
      }
    ],
    obst: [
      {
        k: "wallS",
        at: 0.2,
        side: 0,
        s: 1.5,
        g: 2
      },
      {
        k: "wallS",
        at: 0.8,
        side: 0,
        s: 1.5,
        g: 4
      }
    ],
    lg: {
      off: [
        5
      ],
      rules: [
        {
          on: [
            "zone",
            1
          ],
          do: [
            [
              "hide",
              2
            ],
            [
              "fx",
              "sound",
              "ding"
            ]
          ]
        },
        {
          on: [
            "cp",
            1
          ],
          do: [
            [
              "show",
              2
            ]
          ]
        },
        {
          on: [
            "zone",
            3
          ],
          do: [
            [
              "hide",
              4
            ],
            [
              "show",
              5
            ],
            [
              "fx",
              "burst",
              "#ffd23e"
            ]
          ]
        }
      ]
    }
  },
  {
    // 14 · 3/6 — PIÈCES MOBILES : deux ASCENSEURS et deux GLISSIÈRES à des rythmes différents (vitesses 100, 35 et 100, 25 % ; amplitudes 1 niveau, ½ case).
    id: "plateaux",
    name: "Plateaux Mobiles",
    decor: "volcano",
    chapitre: "manoeuvres",
    difficulty: 3,
    profil: "atelier",
    meca: [
      "lift",
      "slide"
    ],
    appris: "D\xE9part : trois boosters \u2192 vague. Au programme : deux ascenseurs et deux glissi\xE8res, chacun \xE0 son rythme (on lit le mouvement avant d\u2019y entrer), tr\xE8s grands virages, chicanes longues, route large.",
    goal: {
      id: "section",
      a: 1,
      b: 2,
      t: 12.7
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 62
    },
    movers: [
      {
        ms: 100,
        ma: 1
      },
      {
        ms: 100,
        ma: 0.5
      },
      {
        ms: 35,
        ma: 1
      },
      {
        ms: 25,
        ma: 0.5
      }
    ],
    script: "start*2 B3 S2 [crs1] S2~ B HR S2= C S HL S B2 S2~ B ZR3 S ZL3 S2= C*3 S B2 WI W WO S2 B finish*2",
    medals: {
      cristal: 29.5,
      or: 31.1,
      argent: 35.8,
      bronze: 42
    }
  },
  {
    // 14 · 4/6 — RELAIS DE VÉHICULES : épingles en MOTO, retour en voiture, lacets en BATEAU sur l'eau, puis une plaque DELTAPLANE et un grand saut jusqu'à l'arrivée.
    id: "relais",
    name: "Relais",
    decor: "isles",
    chapitre: "manoeuvres",
    difficulty: 3,
    profil: "technique",
    meca: [
      "moto",
      "bateau",
      "deltaplane"
    ],
    appris: "D\xE9part : descente vers la plage. Au programme : \xE9pingles en moto, route \xE9troite, retour en voiture, lacets en bateau sur l\u2019eau, puis une plaque deltaplane et un grand saut jusqu\u2019\xE0 l\u2019arriv\xE9e.",
    goal: {
      id: "under",
      t: 58
    },
    opts: {
      l: 6
    },
    script: "start*2 [cdi1] [dn2] [cdo1] S.o B R L R L B S2 C*3 B NI N2 NO S.o S R B S L B S.n S2.a R.a L.a R.a L.a S.a S.n B2 S C*3 R B S2 ZR S ZL B S.e B2 UU GR4 DD S4 finish*2",
    medals: {
      cristal: 51.4,
      or: 54.2,
      argent: 62.3,
      bronze: 73.1
    }
  },
  {
    // 14 · 5/6 — AIGUILLAGE : une bifurcation (SPL … MRG) où le VÉHICULE est une décision : à gauche la route en voiture (épingles, boosters), à droite une plaque bateau,
    // l'eau tout droit, une plaque qui rend la voiture. Le pilote prend l'eau (46,3 s) ; par la route il met 48,0 s (tools/test-extension.mjs). L'objectif demande l'eau.
    id: "aiguillage",
    name: "Aiguillage",
    decor: "reef",
    chapitre: "manoeuvres",
    difficulty: 4,
    profil: "technique",
    meca: [
      "aiguillage",
      "bateau"
    ],
    appris: "D\xE9part : route \xE9troite, \xE9pingles. Au programme : un aiguillage : \xE0 gauche la route en voiture, \xE0 droite l\u2019eau en bateau (plus directe, plus rapide si l\u2019on tient la barre), \xE9pingles, chicanes.",
    goal: {
      id: "under",
      t: 47.5
    },
    opts: {
      l: 6
    },
    script: "start*2 B2 NI N NO R L B S2 C*3 B R S L B SPL B2 L R B R L B2 ALTP S.n S5.a S.n MRG B S2 R B S L C*3 B ZR S ZL B S2 R L B S2 finish*2",
    medals: {
      cristal: 44,
      or: 46.3,
      argent: 53.2,
      bronze: 62.5
    }
  },
  {
    // 14 · 6/6 — ÉPREUVE FINALE : sous la PLUIE au coucher du soleil, un tronçon en MOTO, un ASCENSEUR et une GLISSIÈRE, un INTERRUPTEUR qui ouvre la porte (elle se
    // referme derrière au checkpoint) et un second qui fait apparaître le pont d'après le checkpoint.
    id: "finale",
    name: "Grande Finale",
    decor: "caves",
    chapitre: "manoeuvres",
    difficulty: 5,
    profil: "atelier",
    meca: [
      "logic",
      "lift",
      "slide",
      "pluie",
      "moto"
    ],
    appris: "D\xE9part : tube de lancement. Au programme : sous la pluie, une moto, un ascenseur et une glissi\xE8re, un interrupteur qui ouvre la porte, un autre qui fait appara\xEEtre un pont : les deux chapitres d\u2019un coup.",
    goal: {
      id: "section",
      a: 1,
      b: 2,
      t: 15.3
    },
    opts: {
      l: 6
    },
    pilot: {
      vCap: 60
    },
    params: {
      rain: 60,
      envSeed: 33,
      ambiance: {
        sky: "sunset",
        weather: "rain"
      }
    },
    movers: [
      {
        ms: 80,
        ma: 1
      },
      {
        ms: 50,
        ma: 0.5
      }
    ],
    script: "start*2 TI TM TO B2 S2 S.o S2~ B HR S2= C*3 S B2 S3 ZR3 S ZL3 S.o S HL S B2 S3 C*3 B S2 WI W WO S2 B finish*2",
    medals: {
      cristal: 33.5,
      or: 35.2,
      argent: 40.5,
      bronze: 47.6
    },
    lgZones: [
      {
        g: 1,
        at: 0.4193
      },
      {
        g: 3,
        at: 0.6429
      },
      {
        g: 5,
        at: 0.8323
      },
      {
        g: 5,
        at: 0.8509
      }
    ],
    obst: [
      {
        k: "wallS",
        at: 0.7578,
        side: 0,
        s: 1.5,
        g: 2
      }
    ],
    lg: {
      off: [
        5
      ],
      rules: [
        {
          on: [
            "zone",
            1
          ],
          do: [
            [
              "hide",
              2
            ],
            [
              "fx",
              "sound",
              "ding"
            ]
          ]
        },
        {
          on: [
            "cp",
            2
          ],
          do: [
            [
              "show",
              2
            ]
          ]
        },
        {
          on: [
            "zone",
            3
          ],
          do: [
            [
              "show",
              5
            ],
            [
              "fx",
              "burst",
              "#ffb070"
            ]
          ]
        }
      ]
    }
  }
];
BUILTIN_TRACKS.sort((a, b) => CHAPTER_KEYS.indexOf(chapterKeyOf(a)) - CHAPTER_KEYS.indexOf(chapterKeyOf(b)) || a.difficulty - b.difficulty);
function wallSolid(t, def, o, i, a, ux, uz) {
  const tile = t.tilesAt(Math.floor(a[0] / CELL), Math.floor(a[2] / CELL)).find((x) => (x.o === 1 || x.o === 2) && PIECES[x.t].kind === "line" && !PIECES[x.t].rise);
  if (!tile) throw new Error(`${def.id} : obstacle \xAB ${o.k} \xBB sur un mur (at ${o.at}) : pas de ligne droite sur un mur \xE0 cet endroit`);
  const s = o.s || 1, side = (tile.o === 1 ? 1 : -1) * 4 * s, dy = o.wall === "bas" ? -8 * s : 0;
  const q = (v, st) => Math.round(v / st) * st;
  let k = Math.round(datan2(ux, uz) / (Math.PI / 8));
  while (k > 8) k -= 16;
  while (k <= -8) k += 16;
  t.addDeco({
    k: o.k,
    x: q(a[0] - uz * side, 0.5),
    y: q(a[1] + dy, 0.1),
    z: q(a[2] + ux * side, 0.5),
    ry: k * Math.PI / 8,
    s,
    c: o.c || 0,
    ph: 0
  }, {
    exact: true
  });
  const P = t.path, laps = def.laps > 1 ? def.laps : 1, one = laps > 1 ? (P.length - 1) / laps + 1 : P.length;
  if (!P.wallLine) P.wallLine = new Array(P.length).fill(0);
  const want = o.wall === "bas" ? 6 : -6, d = (j) => hypot2(P[j][0] - a[0], P[j][2] - a[2]);
  for (let j = i; j >= 0 && d(j) < 110 && !P.wallLine[j]; j--) for (let lap = 0; lap < laps; lap++) P.wallLine[j + lap * (one - 1)] = want;
  for (let j = i; j < one && d(j) < 4 * s + 6; j++) for (let lap = 0; lap < laps; lap++) P.wallLine[j + lap * (one - 1)] = want;
}
var BUILTIN_AUTHOR = "Copytrack";
function buildBuiltin(def) {
  const t = scriptTrack(def.name, def.script, {
    ...def.opts || {},
    decor: def.decor || "desert",
    ...def.movers ? {
      movers: def.movers
    } : {}
  });
  t.author = BUILTIN_AUTHOR;
  if (def.params) t.setParams(def.params);
  if (def.laps > 1) {
    t.laps = def.laps;
    const one = t.path.slice();
    for (let k = 1; k < def.laps; k++) t.path.push(...one.slice(1));
  }
  if (def.pilot && t.path) t.path.pilot = def.pilot;
  if (def.obst && t.path && t.path.length > 10) {
    const P = t.path, n = def.laps > 1 ? Math.floor(P.length / def.laps) : P.length;
    for (const o of def.obst) {
      const i = Math.min(n - 2, Math.floor(n * o.at));
      const a = P[i], b = P[i + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], l = hypot2(dx, dz) || 1;
      if (o.wall) continue;
      const q = (v, st) => Math.round(v / st) * st;
      let ry = q(datan2(dx / l, dz / l), Math.PI / 8);
      if (o.rot || !isObstacle(o.k)) {
        let k = Math.round((ry + (o.rot || 0)) / (Math.PI / 8));
        while (k > 8) k -= 16;
        while (k <= -8) k += 16;
        ry = k * Math.PI / 8;
      } else ry = +ry.toFixed(4);
      t.addDeco({
        k: o.k,
        x: q(a[0] + -dz / l * (o.side || 0), 0.5),
        y: q(a[1] + (o.dy || 0), 0.1),
        z: q(a[2] + dx / l * (o.side || 0), 0.5),
        ry,
        s: o.s || 1,
        c: o.c || 0,
        ph: o.ph || 0,
        ...o.g ? {
          g: o.g
        } : {}
      }, {
        exact: true
      });
    }
    for (const o of def.obst.filter((x) => x.wall).sort((x, y) => x.at - y.at)) {
      const i = Math.min(n - 2, Math.floor(n * o.at)), a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = hypot2(dx, dz) || 1;
      wallSolid(t, def, o, i, a, dx / l, dz / l);
    }
  }
  if (def.lgZones && t.path) {
    const P = t.path, n = def.laps > 1 ? Math.floor(P.length / def.laps) : P.length;
    for (const z of def.lgZones) {
      const a = P[Math.min(n - 1, Math.floor(n * z.at))];
      const near = t.tilesAt(Math.floor(a[0] / CELL), Math.floor(a[2] / CELL)).filter((x) => !PIECES[x.t].checkpoint).sort((u, v) => Math.abs(u.l * LEVEL_H - a[1]) - Math.abs(v.l * LEVEL_H - a[1]));
      if (!near.length) throw new Error(`${def.id} : zone du groupe ${z.g} (at ${z.at}) : aucune pi\xE8ce sous le chemin`);
      near[0].g = z.g;
    }
  }
  if (def.lg) t.setLogic(def.lg);
  return t;
}

// js/sim/params.js
var WIND_MAX = 0.5;
var DEFAULT_PARAMS = Object.freeze({
  grip: 1,
  windOn: false,
  windX: 0,
  windZ: 0
});
function paramsOf(track) {
  const g = track && track.grip != null ? track.grip : 100, w = track && track.wind ? track.wind : 0;
  if (g === 100 && !w) return DEFAULT_PARAMS;
  const a = (track.windDir || 0) * Math.PI / 180, k = w / 100 * CAR.wind * WIND_MAX;
  return Object.freeze({
    grip: g / 100,
    windOn: k > 0,
    windX: k * dsin(a),
    windZ: -k * dcos(a)
  });
}

// js/sim/env.js
var PUDDLE_GRIP = 0.5;
var RAIN_GRIP = 0.15;
var FROST_GRIP = 0.35;
var PATCH_RATE = 0.4;
function h01(seed, a, b, c, salt) {
  let x = Math.imul(seed + 40503, 2246822507) ^ Math.imul(a + 7, 3266489909) ^ Math.imul(b + 13, 668265263) ^ Math.imul(c + 101, 374761393) ^ Math.imul(salt + 1, 2654435761);
  x ^= x >>> 15;
  x = Math.imul(x, 739982445);
  x ^= x >>> 12;
  x = Math.imul(x, 695872825);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}
var cellKey = (cx, cz) => cx + 4096 << 13 | cz + 4096;
function patchesOf(track, rain, frost, seed) {
  const cells = /* @__PURE__ */ new Map(), list = [];
  for (const t of track.tiles) {
    const P = PIECES[t.t];
    if (!P || P.kind !== "line" || P.rise || P.size !== 1 || t.o || t.v || t.s || t.mv) continue;
    for (const [kind, amount, salt] of [
      [
        "puddle",
        rain,
        1
      ],
      [
        "frost",
        frost,
        2
      ]
    ]) {
      if (!amount || h01(seed, t.x, t.z, t.l, salt) >= amount / 100 * PATCH_RATE) continue;
      const c = tileCenter(t), along = (h01(seed, t.x, t.z, t.l, salt + 10) - 0.5) * (CELL - 12), side = (h01(seed, t.x, t.z, t.l, salt + 20) - 0.5) * (ROAD_HALF * 2 - 7);
      const r = 2.6 + h01(seed, t.x, t.z, t.l, salt + 30) * 2.4;
      const alongX = t.r % 2 === 1;
      const p = {
        kind,
        x: c.x + (alongX ? along : side),
        z: c.z + (alongX ? side : along),
        y: baseY(t),
        r,
        r2: r * r
      };
      list.push(p);
      const k = cellKey(t.x, t.z);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
      break;
    }
  }
  return {
    cells,
    list
  };
}
function envOf(track) {
  const rain = (track && track.rain) | 0, frost = (track && track.frost) | 0, gust = (track && track.gust) | 0;
  if (!rain && !frost && !gust) return null;
  const seed = track.envSeed | 0 || 0, vary = !!track.envVary;
  const { cells, list } = patchesOf(track, rain, frost, seed);
  const ph1 = h01(seed, 1, 2, 3, 40) * 6.283, ph2 = h01(seed, 4, 5, 6, 41) * 6.283, ph3 = h01(seed, 7, 8, 9, 42) * 6.283;
  const a = (track.windDir || 0) * Math.PI / 180, gk = gust / 100 * CAR.wind * WIND_MAX * 1.6, gx = dsin(a), gz = -dcos(a);
  const out = {
    x: 0,
    z: 0
  };
  return Object.freeze({
    rain,
    frost,
    gust,
    vary,
    seed,
    patches: list,
    // Intensité de la pluie (0 à 1) au pas `step` : constante, ou qui forcit et faiblit (période d'environ deux minutes) si les conditions varient.
    rainAt(step) {
      return rain ? rain / 100 * (vary ? 0.55 + 0.45 * dsin(step * DT * 0.05 + ph3) : 1) : 0;
    },
    // Multiplicateur d'adhérence au sol, à la position (x, y, z) de la voiture, au pas `step`.
    gripAt(x, y, z, step) {
      let k = 1;
      const w = this.rainAt(step);
      if (w) k *= 1 - RAIN_GRIP * w;
      const ps = cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (ps) {
        for (const p of ps) {
          const dx = x - p.x, dz = z - p.z, dy = y - p.y;
          if (dx * dx + dz * dz < p.r2 && dy < 2.5 && dy > -2.5) k *= p.kind === "frost" ? FROST_GRIP : 1 - PUDDLE_GRIP * w;
        }
      }
      return k;
    },
    // Dans quelle plaque est la voiture ? (effets : éclaboussures, crissement) ; null sinon.
    patchAt(x, y, z) {
      const ps = cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (ps) for (const p of ps) {
        const dx = x - p.x, dz = z - p.z, dy = y - p.y;
        if (dx * dx + dz * dz < p.r2 && dy < 2.5 && dy > -2.5) return p;
      }
      return null;
    },
    // Rafale au pas `step` : accélération dans le monde (m/s²), dans la direction du vent du circuit ; jamais à contre-sens.
    gustAt(step) {
      if (!gust) {
        out.x = 0;
        out.z = 0;
        return out;
      }
      const t = step * DT, s = 0.6 * dsin(t * 0.9 + ph1) + 0.4 * dsin(t * 2.3 + ph2), k = s > 0 ? s * gk : 0;
      out.x = gx * k;
      out.z = gz * k;
      return out;
    }
  });
}

// js/physics/vehicles/moto2.js
var MAX_LEAN = 0.95;
var LEAN_RATE = 2.4;
var LAG_COST = 0.3;
var TRANSFER = 0.35;
var WHEELIE_SPEED = 14;
function moto2Ground(phys, inp, vf, g, dt) {
  const latA = phys.omega * vf;
  const target = clamp(datan(latA / Math.max(1, g)), -MAX_LEAN, MAX_LEAN);
  const step = LEAN_RATE * dt;
  phys.lean += clamp(target - phys.lean, -step, step);
  const lag = Math.abs(target - phys.lean);
  let grip = 1 - LAG_COST * clamp(lag / 0.5, 0, 1);
  const leanK = Math.abs(phys.lean) / MAX_LEAN;
  if (inp.brake && vf > 2) grip *= 1 - 0.22 * leanK;
  let tr = clamp(-phys.mAx / Math.max(1, g) * TRANSFER, -0.25, 0.3);
  if (inp.throttle && !inp.brake && vf > 0 && vf < WHEELIE_SPEED && phys.mAx > 3) tr = Math.min(tr, -0.22);
  phys.v2F = clamp(1 + 2.2 * tr, 0.35, 1.6);
  phys.v2R = clamp(1 - 1.7 * tr, 0.45, 1.5);
  return grip;
}
function moto2Idle(phys, dt) {
  phys.lean -= clamp(phys.lean, -LEAN_RATE * dt, LEAN_RATE * dt);
  phys.v2F = 1;
  phys.v2R = 1;
}

// js/physics/vehicles/boat2.js
var WAVE_A = 0.55;
var K1 = 0.085;
var W1 = 1.6;
var K2 = 0.12;
var W22 = 1.15;
var CURRENT = 2.6;
var SLOPE_K = 0.75;
var C3 = {
  x: 0,
  z: 0
};
function waveAt(x, z, t) {
  return WAVE_A * (0.6 * dsin(x * K1 + t * W1) + 0.4 * dsin(z * K2 - t * W22 + x * 0.03));
}
var OUT = {
  dvf: 0,
  dvr: 0,
  grip: 1
};
function boat2Water(phys, tile, fx, fz, rx, rz, g, dt) {
  const p = phys.pos, t = phys.time;
  const sx = WAVE_A * 0.6 * K1 * dcos(p.x * K1 + t * W1) + WAVE_A * 0.4 * 0.03 * dcos(p.z * K2 - t * W22 + p.x * 0.03);
  const sz = WAVE_A * 0.4 * K2 * dcos(p.z * K2 - t * W22 + p.x * 0.03);
  const h = waveAt(p.x, p.z, t);
  const rise = (h - phys.heave) / dt;
  phys.heave = h;
  OUT.dvf = -g * SLOPE_K * (sx * fx + sz * fz) * dt;
  OUT.dvr = -g * SLOPE_K * (sx * rx + sz * rz) * dt;
  OUT.grip = rise > 0.4 ? Math.max(0.75, 1 - (rise - 0.4) * 0.12) : 1;
  if (tile) {
    rotVec(tile.r, 0, -1, C3);
    OUT.dvf += CURRENT * (C3.x * fx + C3.z * fz) * dt;
    OUT.dvr += CURRENT * (C3.x * rx + C3.z * rz) * dt;
  }
  return OUT;
}

// js/physics/vehicles/glider2.js
var THERMAL_RATE = 0.1;
var THERMAL_ACC = 7;
var THERMAL_R = 14;
var THERMAL_TOP = 26 * LEVEL_H;
var ALT0 = 18 * LEVEL_H;
var ALT_SPAN = 40 * LEVEL_H;
var ALT_MIN_K = 0.45;
var BIG = CELL * 2;
function hash01(seed, a, b, salt) {
  let x = Math.imul(seed + 9541, 2654435761) ^ Math.imul(a + 3, 2246822507) ^ Math.imul(b + 5, 3266489909) ^ Math.imul(salt + 11, 668265263);
  x ^= x >>> 15;
  x = Math.imul(x, 739982445);
  x ^= x >>> 12;
  x = Math.imul(x, 695872825);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}
function thermalOf(seed, cx, cz) {
  if (hash01(seed, cx, cz, 1) >= THERMAL_RATE) return null;
  return {
    x: (cx + 0.25 + hash01(seed, cx, cz, 2) * 0.5) * BIG,
    z: (cz + 0.25 + hash01(seed, cx, cz, 3) * 0.5) * BIG
  };
}
function thermalLift(seed, x, y, z) {
  if (y > THERMAL_TOP) return 0;
  const cx = Math.floor(x / BIG), cz = Math.floor(z / BIG);
  let a = 0;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const th = thermalOf(seed, cx + i, cz + j);
      if (!th) continue;
      const dx = x - th.x, dz = z - th.z, d2 = dx * dx + dz * dz;
      if (d2 < THERMAL_R * THERMAL_R) a += THERMAL_ACC * (1 - Math.sqrt(d2) / THERMAL_R);
    }
  }
  return a * (1 - y / THERMAL_TOP * 0.5);
}
function altitudeK(y) {
  if (y <= ALT0) return 1;
  return Math.max(ALT_MIN_K, 1 - (y - ALT0) / ALT_SPAN * (1 - ALT_MIN_K));
}

// js/physics/contact.js
var wallBounce = (K3, ap) => ap < K3.wallRest ? K3.wallE * ap / K3.wallRest : K3.wallE;
var wallFriction = (K3, ap) => K3.wallMu * ap * (1 + wallBounce(K3, ap));
var wallHardLoss = (K3, ap) => ap > K3.wallHardFrom ? Math.min(K3.wallHardMax, (ap - K3.wallHardFrom) * K3.wallHardK) : 0;
var wallSpinOf = (K3, ap) => ap > K3.wallSpinFrom ? Math.min(K3.wallSpinMax, (ap - K3.wallSpinFrom) * K3.wallSpin) : 0;
var wallStunOf = (K3, ap) => ap > K3.wallStunFrom ? Math.min(K3.wallStunMax, (ap - K3.wallStunFrom) * K3.wallStun) : 0;
function wallYawTarget(K3, ap, k, fx, fz, nx, nz, cy, sy) {
  const along = Math.abs(fx * -nz + fz * nx);
  const dn = -cy * nx + sy * nz;
  return -k * (dn >= 0 ? 1 : -1) * Math.min(K3.wallYawMax, K3.wallYaw * ap * along);
}

// js/physics/walls.js
var L1 = {
  lx: 0,
  lz: 0
};
var L2 = {
  lx: 0,
  lz: 0
};
var S1 = {};
var S2 = {};
var W12 = {
  x: 0,
  z: 0
};
var MOV = {};
var MQ1 = {};
var MQ2 = {};
var HIT = {
  dx: 0,
  dz: 0,
  nx: 0,
  nz: 0
};
var ED = {
  d: 0,
  nx: 0,
  nz: 0,
  on: false
};
var wallMethods = {
  _bounds() {
    const p = this.pos, v = this.vel;
    if (p.x < this.bx0) {
      p.x = this.bx0;
      if (v.x < 0) v.x = 0;
    }
    if (p.x > this.bx1) {
      p.x = this.bx1;
      if (v.x > 0) v.x = 0;
    }
    if (p.z < this.bz0) {
      p.z = this.bz0;
      if (v.z < 0) v.z = 0;
    }
    if (p.z > this.bz1) {
      p.z = this.bz1;
      if (v.z > 0) v.z = 0;
    }
  },
  // Bordures : la voiture glisse le long du mur, perd un peu de vitesse au choc,
  // et le choc freine sa rotation. Pas de réalignement automatique.
  // Toit d'un tunnel : une voiture qui saute à l'intérieur n'en sort pas par le haut (les parois la retiennent déjà sur les côtés).
  // Seule une voiture déjà dessous est retenue : celle qui survole le tunnel passe au-dessus.
  _tunnelRoof() {
    const inv = this.gSign < 0;
    const p = this.pos, q = this.prev, v = this.vel;
    const tiles = this.track.tilesAt(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      if (!tile.tn || tile.v || this.excl.has(tile) || !isFloor(tile)) continue;
      toLocal(tile, p.x, p.z, L1);
      sampleLocal(tile, L1.lx, L1.lz, S1);
      if (!S1.inFootprint || Math.abs(S1.d) > ROAD_HALF + RAIL_W) continue;
      const roof = S1.h + TUNNEL_TOP, top = inv ? p.y : p.y + CAR.height, qTop = inv ? q.y : q.y + CAR.height;
      if (top > roof && qTop <= roof + 0.05) {
        p.y = inv ? roof : roof - CAR.height;
        if (v.y > 0) v.y = -v.y * 0.2;
        if (inv) this._pinned = true;
      }
    }
  },
  // Dalles pleines (gravité normale, véhicule en l'air) : le dessous et la tranche d'une dalle arrêtent la voiture.
  // Sans cela, un deltaplane (ou un saut) qui arrive sous une rampe ou contre la face d'une plate-forme la traversait, ou était
  // téléporté dessus par l'aide de montée. Trois cas selon la position au pas précédent :
  //   au-dessus de la dalle  : réception normale (rien à faire) ;
  //   en dessous             : la voiture est plaquée sous la dalle (comme le toit d'un tunnel) ;
  //   hors de l'emprise      : choc de face, la voiture reste devant la tranche.
  _slabs() {
    if (this.gSign < 0 || this.grounded || this.rib) return;
    const p = this.pos, q = this.prev, v = this.vel, H = CAR.height;
    const tiles = this.track.tilesAt(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      if (tile.mv || tile.v || this.excl.has(tile) || !isFloor(tile) || PIECES[tile.t].kind === "loop") continue;
      const area = PIECES[tile.t].kind === "area";
      toLocal(tile, p.x, p.z, L1);
      sampleLocal(tile, L1.lx, L1.lz, S1);
      if (!S1.inFootprint || !area && Math.abs(S1.d) > ROAD_HALF) continue;
      const hP = S1.h;
      if (!(p.y < hP - 0.3 && p.y + H > hP - SLAB_T)) continue;
      toLocal(tile, q.x, q.z, L2);
      sampleLocal(tile, L2.lx, L2.lz, S2);
      const qIn = S2.inFootprint && (area || Math.abs(S2.d) <= ROAD_HALF);
      if (qIn) {
        const hQ = S2.h;
        if (q.y >= hQ - 0.3) continue;
        if (q.y + H <= hQ - SLAB_T + 0.3) {
          p.y = hP - SLAB_T - H;
          if (v.y > 0) v.y = -v.y * 0.2;
          this.ev.wall = Math.max(this.ev.wall, 2);
        }
        continue;
      }
      if (p.y >= hP - CAR.step) {
        p.y = hP + 0.02;
        continue;
      }
      const dx = p.x - q.x, dz = p.z - q.z, dl = hypot2(dx, dz);
      p.x = q.x;
      p.z = q.z;
      if (dl > 1e-6) {
        const nx = dx / dl, nz = dz / dl, vn = v.x * nx + v.z * nz;
        if (vn > 0) {
          v.x -= nx * vn * 1.2;
          v.z -= nz * vn * 1.2;
          this.ev.wall = Math.max(this.ev.wall, vn);
        }
      }
    }
  },
  // again : seconde passe du même pas (après un obstacle qui a poussé la voiture) : même correction de position et de vitesse, sans recompter le frottement ni l'arrêt.
  _walls(again = false) {
    const p = this.pos, v = this.vel, K3 = this.k;
    const fx = -dsin(this.yaw), fz = -dcos(this.yaw);
    const pfx = -dsin(this.prevYaw), pfz = -dcos(this.prevYaw);
    let hit = 0, touch = false, sx = 0, sz = 0, lnx = 0, lnz = 0, kHit = 1;
    for (let k = -1; k <= 1; k += 2) {
      const off = CAR.probe * k;
      for (let iter = 0; iter < 2; iter++) {
        const c = this._probe(p.x + fx * off, p.z + fz * off, this.prev.x + pfx * off, this.prev.z + pfz * off, p.y, p.x, p.z);
        if (!c) break;
        touch = true;
        lnx = c.nx;
        lnz = c.nz;
        p.x += c.dx;
        p.z += c.dz;
        const vn = v.x * c.nx + v.z * c.nz;
        if (vn < 0) {
          const ap = -vn;
          const e1 = 1 + wallBounce(K3, ap);
          v.x -= c.nx * vn * e1;
          v.z -= c.nz * vn * e1;
          const tx = v.x - c.nx * (v.x * c.nx + v.z * c.nz), tz = v.z - c.nz * (v.x * c.nx + v.z * c.nz), tl = Math.sqrt(tx * tx + tz * tz);
          if (tl > 1e-6) {
            const dv = Math.min(tl, wallFriction(K3, ap)) / tl;
            v.x -= tx * dv;
            v.z -= tz * dv;
          }
          const want = wallYawTarget(K3, ap, k, fx, fz, c.nx, c.nz, dcos(this.yaw), dsin(this.yaw)) * this._upSign();
          if (want * this.omega < want * want) this.omega = want;
          if (ap > hit) {
            hit = ap;
            sx = c.nx;
            sz = c.nz;
            kHit = k;
          }
        }
      }
    }
    if (!again) {
      if (touch && this.speed < 2.5) this.stuckT = Math.min(1, this.stuckT + DT);
      else this.stuckT = Math.max(0, this.stuckT - 2 * DT);
      this.unstick = 0;
      if (touch) {
        this.touchT = CAR.touchMemory;
        this.wnx = lnx;
        this.wnz = lnz;
      } else this.touchT = Math.max(0, this.touchT - DT);
      const near = touch || this.touchT > 0;
      if (near && this.speed < 4) this.crawlT = Math.min(1, this.crawlT + DT);
      else this.crawlT = Math.max(0, this.crawlT - 2 * DT);
      if (near && this.crawlT > 0.25) this.unstickT = 5;
      else if (this.unstickT > 0) this.unstickT = near ? this.unstickT - DT : this.unstickT - 3 * DT;
      if (near && this.unstickT > 0 && this.speed < 8) {
        const into = fx * this.wnx + fz * this.wnz;
        const cross = fx * this.wnz - fz * this.wnx;
        if (Math.abs(cross) > 0.15 || !this.unstickDir) this.unstickDir = cross >= 0 ? 1 : -1;
        if (into < 0.2) this.unstick = this.unstickDir * CAR.stuckAlign * Math.min(1, Math.max(0.25, (0.2 - into) * 3));
      }
      if (this.unstickT <= 0) this.unstickDir = 0;
    }
    if (touch && !again) {
      const k = Math.max(0, 1 - K3.wallScrape * DT);
      v.x *= k;
      v.y *= k;
      v.z *= k;
    }
    if (!again) this.wallRun = touch ? Math.min(2, this.wallRun + DT) : Math.max(0, this.wallRun - 0.5 * DT);
    const fresh = this.wallRun <= CAR.wallFresh || this.speed > CAR.wallFreshSpeed;
    if (hit > 0) {
      if (fresh) {
        const loss = wallHardLoss(K3, hit);
        v.x *= 1 - loss;
        v.y *= 1 - loss;
        v.z *= 1 - loss;
      }
      this.ev.wall = hit;
      const spin = fresh ? wallSpinOf(K3, hit) : 0;
      if (spin > 0) {
        const dn = -dcos(this.yaw) * sx + dsin(this.yaw) * sz;
        this.omega += -kHit * (dn >= 0 ? 1 : -1) * this._upSign() * spin;
      }
      const stun = fresh ? wallStunOf(K3, hit) : 0;
      if (stun > 0) this.stunT = Math.max(this.stunT, stun);
    }
  },
  // (mx, mz) : centre de la voiture, pour juger la hauteur d'une sonde sur une pièce en pente (voir _probeTile).
  _probe(x, z, px, pz, y, mx, mz) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const tiles = this.track.tilesAt(cx, cz);
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      if (tile.mv || this.excl.has(tile)) continue;
      if (this._probeTile(tile, x, z, px, pz, y, mx, mz)) return HIT;
    }
    if (!this.track.hasMovers) return this.track.hasSolids ? this._probeSolids(x, z, px, pz, y) : null;
    const time = this.time;
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      if (!tile.mv || this.excl.has(tile)) continue;
      const o = this.track.moverOffset(tile, time, MOV);
      if (o.a) {
        const q = this.track.moverLocal(o, x, z, MQ1), q2 = this.track.moverLocal(o, px, pz, MQ2);
        if (this._probeTile(tile, q.x, q.z, q2.x, q2.z, y - o.y)) {
          const c = dcos(o.a), sn = dsin(o.a), dx = HIT.dx, dz = HIT.dz, nx = HIT.nx, nz = HIT.nz;
          HIT.dx = c * dx + sn * dz;
          HIT.dz = -sn * dx + c * dz;
          HIT.nx = c * nx + sn * nz;
          HIT.nz = -sn * nx + c * nz;
          return HIT;
        }
      } else if (this._probeTile(tile, x - o.x, z - o.z, px - o.x, pz - o.z, y - o.y)) return HIT;
    }
    return this.track.hasSolids ? this._probeSolids(x, z, px, pz, y) : null;
  },
  // 0.9.69 : bordures d'une plaque (option eb, un bit par bord : pieces.js plateEdges). Une bordure occupe la bande [0, RAIL_W] à l'intérieur du bord, sur RAIL_H
  // de haut ; même hauteur jugée et même sortie (côté d'où vient la sonde) qu'une bordure de route.
  _probeEdges(tile, P, x, z, px, pz, y) {
    if (!(isFloor(tile) || isCeilingFloor(tile))) return false;
    toLocal(tile, x, z, L1);
    sampleLocal(tile, L1.lx, L1.lz, S1);
    const h = tile.v ? 2 * baseY(tile) - S1.h : S1.h, H = CAR.height, g = this.gSign;
    const ylo = g > 0 ? y : y - H, yhi = g > 0 ? y + H : y;
    if (tile.v ? ylo > h + SLAB_T + 0.2 || yhi < h - RAIL_H + 0.15 : ylo > h + RAIL_H - 0.15 || yhi < h - SLAB_T - 0.2) return false;
    toLocal(tile, px, pz, L2);
    const R = CAR.radius, edges = plateEdges(P);
    for (let i = 0; i < edges.length; i++) {
      if (!(tile.eb & 1 << i)) continue;
      edgeDist(edges[i], L1.lx, L1.lz, R, ED);
      if (!ED.on || ED.d - R >= RAIL_W || ED.d + R <= 0) continue;
      const dIn = ED.d, nx = ED.nx, nz = ED.nz;
      edgeDist(edges[i], L2.lx, L2.lz, R, ED);
      const inside = ED.d > RAIL_W * 0.5;
      const push = (inside ? RAIL_W + R : -R) - dIn;
      rotVec(tile.r, nx, nz, W12);
      HIT.dx = W12.x * push;
      HIT.dz = W12.z * push;
      HIT.nx = inside ? W12.x : -W12.x;
      HIT.nz = inside ? W12.z : -W12.z;
      return true;
    }
    return false;
  },
  // 0.9.68 : solides (piliers, poutres, murs, blocs : solids.js) : leurs côtés sont des bordures pour la sonde (même choc, même frottement).
  _probeSolids(x, z, px, pz, y) {
    const H = CAR.height, g = this.gSign, py = this.prev.y;
    const ylo = g > 0 ? y : y - H, yhi = g > 0 ? y + H : y, plo = g > 0 ? py : py - H;
    return solidSide(this.track.solidIndex, x, z, px, pz, ylo, yhi, plo, CAR.radius, SOLID_STEP, HIT, this.hiddenDecos) ? HIT : null;
  },
  // 0.9.68 : dessous d'un solide (une poutre au-dessus d'un tremplin) : une voiture qui saute dessous s'y cogne et retombe (gravité normale ; comme le dessous d'une dalle).
  _solidRoof() {
    if (this.gSign < 0 || this.grounded || !this.track.hasSolids) return;
    const p = this.pos, v = this.vel, H = CAR.height;
    const lo = solidCeiling(this.track.solidIndex, p.x, p.z, p.y, p.y + H, this.prev.y + H, this.hiddenDecos);
    if (!Number.isNaN(lo)) {
      p.y = lo - H;
      if (v.y > 0) v.y = -v.y * 0.2;
      this.ev.wall = Math.max(this.ev.wall, 2);
    }
  },
  _probeTile(tile, x, z, px, pz, y, mx, mz) {
    const P = PIECES[tile.t];
    if (P.kind === "area") return tile.eb ? this._probeEdges(tile, P, x, z, px, pz, y) : false;
    if (tile.nb && !tile.tn || !(isFloor(tile) || isCeilingFloor(tile))) return false;
    let dh = 0;
    if (P.rise && (this.grounded || this.airTime < 0.25) && mx !== void 0) {
      toLocal(tile, mx, mz, L2);
      sampleLocal(tile, L2.lx, L2.lz, S2);
      if (S2.inFootprint) dh = S2.h;
    }
    toLocal(tile, x, z, L1);
    sampleLocal(tile, L1.lx, L1.lz, S1);
    if (!S1.inFootprint) return false;
    if (dh) {
      dh = S1.h - dh;
      y += tile.v ? -dh : dh;
    }
    const H = CAR.height, gsg = this.gSign;
    const ylo = gsg > 0 ? y : y - H, yhi = gsg > 0 ? y + H : y;
    if (tile.v) {
      const hv = 2 * baseY(tile) - S1.h;
      if (ylo > hv + SLAB_T + 0.2 || yhi < hv - RAIL_H + 0.15) return false;
    } else if (ylo > S1.h + (tile.tn ? TUNNEL_TOP : RAIL_H) - 0.15 || yhi < S1.h - SLAB_T - 0.2) return false;
    const ad = Math.abs(S1.d), R = CAR.radius;
    const inner = ROAD_HALF, outer = ROAD_HALF + RAIL_W;
    if (ad + R <= inner || ad - R >= outer) return false;
    toLocal(tile, px, pz, L2);
    sampleLocal(tile, L2.lx, L2.lz, S2);
    const inside = Math.abs(S2.d) < (inner + outer) * 0.5;
    const sgn = S1.d >= 0 ? 1 : -1;
    const targetD = inside ? inner - R : outer + R;
    const push = (targetD - ad) * sgn;
    rotVec(tile.r, S1.gx, S1.gz, W12);
    HIT.dx = W12.x * push;
    HIT.dz = W12.z * push;
    const ns = inside ? -sgn : sgn;
    HIT.nx = W12.x * ns;
    HIT.nz = W12.z * ns;
    return true;
  }
};

// js/physics/obstacles.js
var OB = {};
var OL = {};
var RW = {};
var fin2 = Number.isFinite;
var obstacleMethods = {
  // Le temps des obstacles est le chrono de la course (this.clock = pas de course, fixé
  // par l'appelant avant chaque pas) : même mouvement en replay et après un retour (R).
  // L'index spatial (cases de 20 m) appartient au circuit : il est construit une fois par version du circuit,
  // pas par voiture ni par pas. Les cases voisines sont parcourues dans le même ordre qu'avant (ix puis iz, puis ordre du circuit) :
  // l'ordre compte, chaque contact corrige la position avant le test du suivant.
  _obstacles() {
    const track = this.track;
    if (!track.obstacles.length || this.hazardGrace > 0) return;
    const grid = track.obstacleGrid;
    const t = (this.clock || 0) * DT;
    const p = this.pos, n0 = this.n;
    const gx = Math.floor((p.x + n0.x * 0.8) / OBSTACLE_CELL), gz = Math.floor((p.z + n0.z * 0.8) / OBSTACLE_CELL);
    for (let ix = gx - 3; ix <= gx + 3; ix++) {
      for (let iz = gz - 3; iz <= gz + 3; iz++) {
        const bucket = grid.get(obstacleKey(ix, iz));
        if (bucket === void 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          if (this.hiddenDecos && this.hiddenDecos.has(bucket[i])) continue;
          if (this._obstacleContact(bucket[i], t)) return;
        }
      }
    }
  },
  // Contact de la voiture avec l'obstacle d au temps t (s). Renvoie true si le contact est létal (le pas se termine aussitôt).
  _obstacleContact(d, t) {
    const p = this.pos, v = this.vel, n0 = this.n;
    const cx = p.x + n0.x * 0.8, cy = p.y + n0.y * 0.8, cz = p.z + n0.z * 0.8;
    if (!d || !OBST[d.k] || !fin2(d.x) || !fin2(d.y) || !fin2(d.z) || !fin2(d.s || 1) || !fin2(d.ry || 0)) return false;
    if (Math.abs(cx - d.x) > 40 || Math.abs(cz - d.z) > 40) return false;
    const rr = obstacleRadius(d) + 3 + (d.rz ? 14 * (d.s || 1) : 0);
    const ox = cx - d.x, oz = cz - d.z;
    if (ox * ox + oz * oz > rr * rr) return false;
    const def = OBST[d.k], k = d.s || 1, rc = 1.4 / k;
    if (!(k > 0) || !fin2(rc)) return false;
    obstacleLocal(d, t, OB);
    toLocalObs(d, cx, cy, cz, OL);
    if (!(fin2(OB.x) && fin2(OB.y) && fin2(OB.z) && fin2(OB.vx) && fin2(OB.vy) && fin2(OB.vz) && fin2(OB.on) && fin2(OL.x) && fin2(OL.y) && fin2(OL.z))) return false;
    let nx = 0, ny = 0, nz = 0, pen = 0, ovx = 0, ovy = 0, ovz = 0;
    if (def.type === "spike") {
      if (OB.on < 0.4 || this.graceT > 0) return false;
      if (Math.abs(OL.x) < def.hx + rc * 0.6 && Math.abs(OL.z) < def.hz + rc * 0.6 && OL.y < def.hy * OB.on + rc && OL.y > -1.5) {
        this.ev.spike = true;
        this.ev.sink = true;
        return true;
      }
      return false;
    } else if (def.type === "ball") {
      const dx = OL.x - OB.x, dy = OL.y - OB.y, dz = OL.z;
      const dd = hypot3(dx, dy, dz);
      if (dd >= def.r + rc) return false;
      if (dd < 1e-6) {
        nx = 0;
        ny = 1;
        nz = 0;
        pen = def.r + rc;
      } else {
        nx = dx / dd;
        ny = dy / dd;
        nz = dz / dd;
        pen = def.r + rc - dd;
      }
      ovx = OB.vx;
      ovy = OB.vy;
    } else if (def.type === "box") {
      const qx = clamp(OL.x, OB.x - def.hx, OB.x + def.hx), qy = clamp(OL.y, 0, def.hy * 2), qz = clamp(OL.z, -def.hz, def.hz);
      const dx = OL.x - qx, dy = OL.y - qy, dz = OL.z - qz;
      const dd = hypot3(dx, dy, dz);
      if (dd >= rc) return false;
      if (dd < 1e-6) {
        const ex = def.hx - Math.abs(OL.x - OB.x);
        const ey0 = OL.y, ey1 = def.hy * 2 - OL.y;
        const ez = def.hz - Math.abs(OL.z);
        const upIsLocalUp = d.rz ? true : this.gSign > 0;
        const eUp = upIsLocalUp ? ey1 : ey0;
        const face = Math.min(ex, eUp, ez);
        if (face === eUp) {
          nx = 0;
          ny = upIsLocalUp ? 1 : -1;
          nz = 0;
        } else if (face === ez) {
          nx = 0;
          ny = 0;
          nz = OL.z >= 0 ? 1 : -1;
        } else {
          nx = OL.x >= OB.x ? 1 : -1;
          ny = 0;
          nz = 0;
        }
        pen = Math.max(0.01, rc + Math.max(0, face));
      } else {
        nx = dx / dd;
        ny = dy / dd;
        nz = dz / dd;
        pen = rc - dd;
      }
      ovx = OB.vx;
    } else if (def.type === "bar") {
      const ca = dcos(OB.a), sa = dsin(OB.a);
      const s = clamp(OL.x * ca + OL.z * sa, -def.len, def.len);
      const dx = OL.x - ca * s, dy = OL.y - def.y, dz = OL.z - sa * s;
      const dd = hypot3(dx, dy, dz);
      if (dd >= def.r + rc) return false;
      if (dd < 1e-6) {
        nx = -sa;
        ny = 0;
        nz = ca;
        pen = def.r + rc;
      } else {
        nx = dx / dd;
        ny = dy / dd;
        nz = dz / dd;
        pen = def.r + rc - dd;
      }
      ovx = -sa * s * OB.w;
      ovz = ca * s * OB.w;
    } else {
      if (OL.y > def.h + rc || OL.y < -1.5) return false;
      const dd = hypot2(OL.x, OL.z);
      if (dd >= def.r + rc) return false;
      if (dd < 1e-6) {
        nx = 1;
        nz = 0;
        pen = def.r + rc;
      } else {
        nx = OL.x / dd;
        nz = OL.z / dd;
        pen = def.r + rc - dd;
      }
    }
    const c = dcos(d.ry || 0), sn = dsin(d.ry || 0);
    if (d.rz) {
      rollLocalToWorld(d.rz, nx, ny, RW);
      nx = RW.x;
      ny = RW.y;
      rollLocalToWorld(d.rz, ovx, ovy, RW);
      ovx = RW.x;
      ovy = RW.y;
    }
    let wx = nx * c + nz * sn, wz = -nx * sn + nz * c, wy = ny;
    const vwx = (ovx * c + ovz * sn) * k, vwz = (-ovx * sn + ovz * c) * k, vwy = ovy * k;
    if (!(fin2(wx) && fin2(wy) && fin2(wz) && fin2(vwx) && fin2(vwy) && fin2(vwz))) return false;
    if (d.rz) {
      if (this.grounded) {
        const dn = wx * n0.x + wy * n0.y + wz * n0.z;
        if (dn < 0) {
          wx -= n0.x * dn;
          wy -= n0.y * dn;
          wz -= n0.z * dn;
          const hl = Math.sqrt(wx * wx + wy * wy + wz * wz);
          if (hl < 1e-6) return false;
          wx /= hl;
          wy /= hl;
          wz /= hl;
        }
      }
    } else if (this.grounded && wy * this.gSign < 0) {
      const hl = hypot2(wx, wz);
      if (hl < 1e-6) return false;
      wx /= hl;
      wz /= hl;
      wy = 0;
    }
    const correction = Math.min(pen * k, 2.5);
    p.x += wx * correction;
    p.y += wy * correction;
    p.z += wz * correction;
    const vn = (v.x - vwx) * wx + (v.y - vwy) * wy + (v.z - vwz) * wz;
    let add = 0;
    if (vn < -0.05) {
      add = -(1 + CAR.shockE) * vn;
      if (def.type === "post") {
        add = Math.max(add, Math.max(0, def.kick - add));
      } else {
        add += CAR.shockKick;
      }
    }
    if (add > 0) {
      v.x += wx * add;
      v.y += wy * add;
      v.z += wz * add;
      this.omega += (wx * this.fwd.z - wz * this.fwd.x) * add * 0.04;
      if ((d.rz ? wx * n0.x + wy * n0.y + wz * n0.z : wy * this.gSign) > 0.45) this.grounded = false;
      this.ev.shock = Math.max(this.ev.shock, add);
    }
    return false;
  }
};

// js/physics/ribbon.js
var FL = {};
var CC = {
  x: 0,
  z: 0
};
var TMP = {
  x: 0,
  z: 0
};
var BASIS = {
  e1x: 0,
  e1y: 0,
  e1z: 0,
  e2x: 0,
  e2y: 0,
  e2z: 0
};
var LAND = {
  dl: 0
};
var LAND_CONVERGED = 0.01;
var LAND_ALONG_MARGIN = 2;
var LAND_STEP = 2;
var LAND_TURN = Math.PI / 24;
var LAND_MIN = 32;
var LAND_MAX = 1024;
var LAND_ITERS = 24;
var LAND_EPS = 1e-5;
var samplesCache = /* @__PURE__ */ new WeakMap();
var LP = {};
var LF = {};
var MATCH_OFF = [
  0,
  1.5
];
var MATCH_D = [
  -0.6,
  0,
  0.6
];
var MATCH_X = [];
var MATCH_Z = [];
function frameWorld(tile, rib, u, F) {
  frameLocal(rib, u, FL);
  const c = tileCenter(tile, CC);
  const r = tile.r;
  rotVec(r, FL.px, FL.pz, TMP);
  F.px = TMP.x + c.x;
  F.pz = TMP.z + c.z;
  F.py = FL.py;
  rotVec(r, FL.tx, FL.tz, TMP);
  F.tx = TMP.x;
  F.tz = TMP.z;
  F.ty = FL.ty;
  rotVec(r, FL.nx, FL.nz, TMP);
  F.nx = TMP.x;
  F.nz = TMP.z;
  F.ny = FL.ny;
  rotVec(r, FL.rx, FL.rz, TMP);
  F.rx = TMP.x;
  F.rz = TMP.z;
  F.ry = FL.ry;
  F.ds = FL.ds;
  F.kc = FL.kc;
  F.hw = FL.hw;
  F.wrap = FL.wrap;
  return F;
}
var RIB_SOLID_H = 1.1;
var SHIT = {
  dx: 0,
  dz: 0,
  nx: 0,
  nz: 0,
  solid: null
};
var TUBE_TYPES = /* @__PURE__ */ new Set([
  "tube",
  "tubeIn",
  "tubeMid"
]);
var isTube = (tile) => TUBE_TYPES.has(tile.t) || !!PIECES[tile.t].tubeArc;
var TUBE_SKIN = 0.02;
var TUBE_BOUNCE = 0;
var RA = {
  r: 0,
  x: 0,
  y: 0,
  z: 0
};
var RB2 = {
  r: 0,
  x: 0,
  y: 0,
  z: 0
};
var TF = {};
var ribbonMethods = {
  // Coque d'un tube, voiture en vol (décrochée en haut, ou sautant dedans ; ou tombant dessus depuis l'extérieur). Avant 0.12.2 la coque n'avait
  // aucune collision : la voiture sortait par le haut, puis, en retombant, traversait la coque et se reposait AU FOND (une « téléportation »).
  // Désormais une voiture partie de l'intérieur y reste (elle rebondit sur la paroi et retombe au fond), une voiture venue de l'extérieur reste dehors.
  _tubeShell() {
    const p = this.pos, q = this.prev, v = this.vel;
    const tiles = this.track.tilesAt(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    for (const tile of tiles) {
      if (!isTube(tile) || this.excl.has(tile)) continue;
      const rib = ribbonOf(tile);
      let bu = 0, bd = Infinity;
      for (let i = 0; i <= 24; i++) {
        const F2 = frameWorld(tile, rib, i / 24, TF);
        const dx = p.x - F2.px, dy = p.y - F2.py, dz = p.z - F2.pz, d = dx * dx + dy * dy + dz * dz;
        if (d < bd) {
          bd = d;
          bu = i / 24;
        }
      }
      let u = bu;
      for (let it = 0; it < 4; it++) {
        const F2 = frameWorld(tile, rib, u, TF);
        u = clamp(u + ((p.x - F2.px) * F2.tx + (p.y - F2.py) * F2.ty + (p.z - F2.pz) * F2.tz) / F2.ds, 0, 1);
      }
      if (u <= 2e-3 || u >= 0.998) continue;
      const F = frameWorld(tile, rib, u, TF);
      if (!F.wrap || !(F.kc > 0)) continue;
      const R = 1 / F.kc, ax = F.px + F.nx * R, ay = F.py + F.ny * R, az = F.pz + F.nz * R;
      const radial = (x, y, z, out) => {
        let dx = x - ax, dy = y - ay, dz = z - az;
        const a = dx * F.tx + dy * F.ty + dz * F.tz;
        dx -= F.tx * a;
        dy -= F.ty * a;
        dz -= F.tz * a;
        out.r = hypot3(dx, dy, dz);
        out.x = dx;
        out.y = dy;
        out.z = dz;
        return out;
      };
      radial(p.x, p.y, p.z, RA);
      radial(q.x, q.y, q.z, RB2);
      if (RA.r < 1e-6) continue;
      let target, side;
      if (RB2.r < R + SLAB_T / 2) {
        const ceiling = -RA.y / RA.r * this.gSign < -0.2;
        if (RA.r <= R + (ceiling ? TUBE_SKIN : 0.3)) continue;
        target = R - TUBE_SKIN;
        side = 1;
      } else {
        if (RA.r >= R + SLAB_T) continue;
        target = R + SLAB_T + TUBE_SKIN;
        side = -1;
      }
      const ex = RA.x / RA.r, ey = RA.y / RA.r, ez = RA.z / RA.r;
      const push = target - RA.r;
      p.x += ex * push;
      p.y += ey * push;
      p.z += ez * push;
      const vr = v.x * ex + v.y * ey + v.z * ez;
      if (side * vr > 0) {
        const dv = vr * (1 + TUBE_BOUNCE);
        v.x -= ex * dv;
        v.y -= ey * dv;
        v.z -= ez * dv;
      }
    }
  },
  // Sur un ruban, l'état est exprimé dans le plan de la route :
  //   e1 = sens de parcours, e2 = droite, n = normale.
  //   vs, vd : vitesse le long de e1 / e2 ; psi : cap de la voiture par rapport à e1.
  // Le résultat est un tampon partagé : valable jusqu'au prochain appel (chaque appelant l'utilise aussitôt).
  _basis(R, F) {
    const d = R.dir;
    BASIS.e1x = F.tx * d;
    BASIS.e1y = F.ty * d;
    BASIS.e1z = F.tz * d;
    BASIS.e2x = F.rx * d;
    BASIS.e2y = F.ry * d;
    BASIS.e2z = F.rz * d;
    return BASIS;
  },
  // Détecte le franchissement d'une extrémité de ruban (plan perpendiculaire à la route).
  _tryEnterRibbon() {
    const p = this.pos, q = this.prev, v = this.vel;
    if (this.speed < 3) return false;
    const c1x = Math.floor(p.x / CELL), c1z = Math.floor(p.z / CELL);
    const c2x = Math.floor(q.x / CELL), c2z = Math.floor(q.z / CELL);
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1 && c1x === c2x && c1z === c2z) break;
      const tiles = pass === 0 ? this.track.tilesAt(c1x, c1z) : this.track.tilesAt(c2x, c2z);
      for (const tile of tiles) {
        if (!isRibbon(tile) || this.excl.has(tile)) continue;
        const rib = ribbonOf(tile);
        for (let end = 0; end < 2; end++) {
          const F = frameWorld(tile, rib, end, this.F);
          const sg = end === 0 ? 1 : -1;
          const tx = F.tx * sg, ty = F.ty * sg, tz = F.tz * sg;
          const dc = (p.x - F.px) * tx + (p.y - F.py) * ty + (p.z - F.pz) * tz;
          const dp = (q.x - F.px) * tx + (q.y - F.py) * ty + (q.z - F.pz) * tz;
          if (!(dp < 0 && dc >= 0)) continue;
          const dl = (p.x - F.px) * F.rx + (p.y - F.py) * F.ry + (p.z - F.pz) * F.rz;
          const dn = (p.x - F.px) * F.nx + (p.y - F.py) * F.ny + (p.z - F.pz) * F.nz;
          if (Math.abs(dl) > ROAD_HALF + 0.6 || dn < -1.4 || dn > 3.2) continue;
          const vs = v.x * tx + v.y * ty + v.z * tz;
          if (vs < 2.5) continue;
          if (this.grounded && this.n.x * F.nx + this.n.y * F.ny + this.n.z * F.nz < 0.35) continue;
          const R = {
            tile,
            rib,
            u: clamp(end === 0 ? dc / F.ds : 1 - dc / F.ds, 0, 1),
            dir: sg,
            dl: clamp(dl, -ROAD_HALF + 1, ROAD_HALF - 1),
            vs: 0,
            vd: 0,
            psi: 0
          };
          const B3 = this._basis(R, F);
          R.vs = v.x * B3.e1x + v.y * B3.e1y + v.z * B3.e1z;
          R.vd = v.x * B3.e2x + v.y * B3.e2y + v.z * B3.e2z;
          const h = this.fwd;
          R.psi = datan2(h.x * B3.e2x + h.y * B3.e2y + h.z * B3.e2z, h.x * B3.e1x + h.y * B3.e1y + h.z * B3.e1z);
          this.rib = R;
          this.ev.loopIn = true;
          this._ribPlace(R);
          return true;
        }
      }
    }
    return false;
  },
  // Recherche fine du point du ruban le plus proche de p (GAME-004) : n échantillons, n proportionnel à la longueur du ruban ET à sa rotation totale (calculé une fois
  // par ruban), puis affinage par projection sur la tangente, borné à l'intervalle des deux échantillons voisins (il ne saute pas d'une spire à l'autre), jusqu'à
  // convergence ou LAND_ITERS itérations. Déterministe : mêmes opérations, dans le même ordre, sur tous les moteurs.
  _closestRibbonU(tile, rib, p) {
    let n = samplesCache.get(rib);
    if (n === void 0) {
      let turn = 0, tx = 0, ty = 0, tz = 0;
      for (let i = 0; i <= 256; i++) {
        frameLocal(rib, i / 256, LF);
        if (i > 0) turn += dacos(clamp(tx * LF.tx + ty * LF.ty + tz * LF.tz, -1, 1));
        tx = LF.tx;
        ty = LF.ty;
        tz = LF.tz;
      }
      n = Math.min(LAND_MAX, Math.max(LAND_MIN, Math.ceil((rib.len || 0) / LAND_STEP), Math.ceil(turn / LAND_TURN)));
      samplesCache.set(rib, n);
    }
    const c = tileCenter(tile, CC), r = tile.r;
    let bi = 0, bd = Infinity;
    for (let i = 0; i <= n; i++) {
      rib.pos(i / n, LP);
      rotVec(r, LP.x, LP.z, TMP);
      const dx = p.x - (TMP.x + c.x), dy = p.y - LP.y, dz = p.z - (TMP.z + c.z);
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    const lo = Math.max(0, bi - 1) / n, hi = Math.min(n, bi + 1) / n;
    let u = bi / n;
    for (let it = 0; it < LAND_ITERS; it++) {
      const F = frameWorld(tile, rib, u, this.F);
      const dt = (p.x - F.px) * F.tx + (p.y - F.py) * F.ty + (p.z - F.pz) * F.tz;
      const nu = clamp(u + dt / F.ds, lo, hi);
      if (Math.abs(dt) < LAND_EPS || nu === u) break;
      u = nu;
    }
    return u;
  },
  // Atterrissage en plein milieu d'un ruban (retombée sur le haut d'un L, au fond d'un looping...).
  _tryLandRibbon() {
    const p = this.pos, q = this.prev, v = this.vel;
    const tiles = this.track.tilesAt(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    for (const tile of tiles) {
      if (!isRibbon(tile) || this.excl.has(tile)) continue;
      const rib = ribbonOf(tile);
      let bu = -1, bd = Infinity;
      for (let i = 0; i <= 32; i++) {
        const F2 = frameWorld(tile, rib, i / 32, this.F);
        const dx = p.x - F2.px, dy = p.y - F2.py, dz = p.z - F2.pz;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bd) {
          bd = d;
          bu = i / 32;
        }
      }
      let u = bu;
      for (let it = 0; it < 4; it++) {
        const F2 = frameWorld(tile, rib, u, this.F);
        const dt = (p.x - F2.px) * F2.tx + (p.y - F2.py) * F2.ty + (p.z - F2.pz) * F2.tz;
        u = clamp(u + dt / F2.ds, 0, 1);
      }
      let F = frameWorld(tile, rib, u, this.F);
      let along = (p.x - F.px) * F.tx + (p.y - F.py) * F.ty + (p.z - F.pz) * F.tz;
      if (Math.abs(along) > LAND_CONVERGED) {
        u = this._closestRibbonU(tile, rib, p);
        F = frameWorld(tile, rib, u, this.F);
        along = (p.x - F.px) * F.tx + (p.y - F.py) * F.ty + (p.z - F.pz) * F.tz;
      }
      if (u <= 2e-3 || u >= 0.998) continue;
      if (Math.abs(along) > this.speed * DT + LAND_ALONG_MARGIN) continue;
      const dl = (p.x - F.px) * F.rx + (p.y - F.py) * F.ry + (p.z - F.pz) * F.rz;
      if (F.kc > 1e-4) {
        LAND.dl = dl;
        this._cross(LAND, F);
      } else {
        F.qx = F.px;
        F.qy = F.py;
        F.qz = F.pz;
      }
      if (F.ny * this.gSign < 0.2) continue;
      const dn = (p.x - F.qx) * F.nx + (p.y - F.qy) * F.ny + (p.z - F.qz) * F.nz;
      const dq = (q.x - F.qx) * F.nx + (q.y - F.qy) * F.ny + (q.z - F.qz) * F.nz;
      const vn = v.x * F.nx + v.y * F.ny + v.z * F.nz;
      if (!(dn <= 0.05 && dq >= -0.3 && dn > -1.5 && vn < 0)) continue;
      if (Math.abs(dl) > ROAD_HALF + (hasNoRails(tile) ? 0 : 0.3)) continue;
      const vt = v.x * F.tx + v.y * F.ty + v.z * F.tz;
      const R = {
        tile,
        rib,
        u,
        dir: vt >= 0 ? 1 : -1,
        dl: 0,
        vs: 0,
        vd: 0,
        psi: 0
      };
      R.dl = clamp(dl * R.dir, -ROAD_HALF + 1, ROAD_HALF - 1) * R.dir;
      const B3 = this._basis(R, F);
      R.vs = v.x * B3.e1x + v.y * B3.e1y + v.z * B3.e1z;
      R.vd = v.x * B3.e2x + v.y * B3.e2y + v.z * B3.e2z;
      const h = this.fwd;
      R.psi = datan2(h.x * B3.e2x + h.y * B3.e2y + h.z * B3.e2z, h.x * B3.e1x + h.y * B3.e1y + h.z * B3.e1z);
      this.ev.land = -vn;
      const kq = this._landing(F.nx, F.ny, F.nz);
      R.vs *= kq;
      R.vd *= kq;
      this.rib = R;
      this._ribPlace(R);
      return true;
    }
    return false;
  },
  // Section courbe (tube) : repère de la route au point de la voiture.
  // Avec kc = courbure transversale et phi = kc * dl, la chaussée remonte de chaque côté :
  // position = centre + r sin(phi)/kc + n (1 - cos(phi))/kc, normale tournée de phi.
  // Remplit F.qx/qy/qz (point de contact) et remplace n et r par leurs valeurs locales.
  _cross(R, F) {
    const kc = F.kc || 0;
    if (F.wrap && kc > 0) {
      const C4 = 2 * Math.PI / kc;
      R.dl = ((R.dl + C4 / 2) % C4 + C4) % C4 - C4 / 2;
    }
    let X = R.dl, Y = 0, c = 1, s = 0;
    if (kc > 1e-5) {
      const phi = kc * R.dl;
      c = dcos(phi);
      s = dsin(phi);
      X = s / kc;
      Y = (1 - c) / kc;
    }
    F.qx = F.px + F.rx * X + F.nx * Y;
    F.qy = F.py + F.ry * X + F.ny * Y;
    F.qz = F.pz + F.rz * X + F.nz * Y;
    if (s !== 0) {
      const nx = F.nx * c - F.rx * s, ny = F.ny * c - F.ry * s, nz = F.nz * c - F.rz * s;
      const rx = F.rx * c + F.nx * s, ry = F.ry * c + F.ny * s, rz = F.rz * c + F.nz * s;
      F.nx = nx;
      F.ny = ny;
      F.nz = nz;
      F.rx = rx;
      F.ry = ry;
      F.rz = rz;
    }
    F.cc = c;
    F.cs = s;
    return F;
  },
  _ribStep(inp) {
    const R = this.rib, dt = DT, tile = R.tile, rib = R.rib;
    if (this.excl.has(tile)) {
      this._ribPlace(R);
      this._ribDetach();
      return;
    }
    const F = frameWorld(tile, rib, R.u, this.F);
    const dU = 6e-3;
    const u0 = Math.max(0, R.u - dU), u1 = Math.min(1, R.u + dU);
    const A0 = frameWorld(tile, rib, u0, this.F0), A2 = frameWorld(tile, rib, u1, this.F2);
    const k = 1 / (F.ds * (u1 - u0));
    const kg0 = ((A2.tx - A0.tx) * F.rx + (A2.ty - A0.ty) * F.ry + (A2.tz - A0.tz) * F.rz) * k;
    const kn0 = ((A2.tx - A0.tx) * F.nx + (A2.ty - A0.ty) * F.ny + (A2.tz - A0.tz) * F.nz) * k;
    this._cross(R, F);
    const kc = F.kc || 0;
    const kn = kn0 * F.cc - kg0 * F.cs, kg = kg0 * F.cc + kn0 * F.cs;
    const B3 = this._basis(R, F);
    if (tile.s === "flip" || ribbonInverts(tile)) {
      const ng = F.ny >= -0.05 ? 1 : -1;
      if (ng !== this.gSign) {
        this.gSign = ng;
        this.ev.flip = true;
      }
    }
    const g = this.g * this.gSign;
    const sidePiece = isSideTile(tile);
    R.vs -= g * B3.e1y * dt;
    R.vd -= g * B3.e2y * dt;
    R.sag = sidePiece ? SIDE_DROP * g * B3.e2y / Math.max(Math.abs(R.vs), 20) : 0;
    R.psi -= R.sag * dt;
    if (sidePiece && Math.abs(F.ny) < 0.7 && Math.abs(R.vs) < SIDE_MIN_SPEED) {
      R.lowT = (R.lowT || 0) + dt;
      if (R.lowT > SIDE_GRACE) {
        this.ev.wallOff = true;
        this._ribPlace(R);
        this._ribDetach();
        return;
      }
    } else if (R.lowT) R.lowT = Math.max(0, R.lowT - 2 * dt);
    R.psi -= R.dir * kg * R.vs * dt;
    R.kg = kg;
    const mod = tile.s, f = tileParam(tile) / 100;
    const C4 = surfaceCoeffs(mod, f);
    const extraDrag = C4.extraDrag, vmaxK = C4.vmaxK, rearK = C4.rearK;
    let gripK = C4.grip, tractK = C4.traction, beltE1 = 0;
    if (this.stunT > 0) {
      gripK *= CAR.stunGrip;
      tractK *= CAR.stunTraction;
    }
    const P = this.params;
    let envGrip = P.grip;
    if (P.grip !== 1) gripK *= P.grip;
    if (P.windOn) {
      R.vs += (P.windX * B3.e1x + P.windZ * B3.e1z) * dt;
      R.vd += (P.windX * B3.e2x + P.windZ * B3.e2z) * dt;
    }
    const E = this.env;
    if (E) {
      const st = this.clock || 0;
      if (E.rain && mod !== "water") {
        const eg = 1 - RAIN_GRIP * E.rainAt(st);
        gripK *= eg;
        envGrip *= eg;
      }
      if (E.gust) {
        const g2 = E.gustAt(st);
        R.vs += (g2.x * B3.e1x + g2.z * B3.e1z) * dt;
        R.vd += (g2.x * B3.e2x + g2.z * B3.e2z) * dt;
      }
    }
    this.envGrip = envGrip;
    if (mod === "boost") this._boostPad(f);
    else if (mod === "gravity") this._gravityPad(f);
    else if (mod === "wind") {
      const a = (tileParam(tile) - 100) / 100 * CAR.wind;
      rotVec(tile.r, 1, 0, TMP);
      R.vs += (TMP.x * B3.e1x + TMP.z * B3.e1z) * a * dt;
      R.vd += (TMP.x * B3.e2x + TMP.z * B3.e2z) * a * dt;
    } else if (mod === "conveyor") beltE1 = beltSpeed(tileParam(tile)) * R.dir;
    else if (mod === "spring" && this.plateLock !== "spring") {
      this.plateLock = "spring";
      this.ev.spring = true;
      R.vd += (tileParam(tile) - 100) / 100 * CAR.spring * R.dir;
    } else if (PLATES[mod]) this._transformPlate(mod);
    else this._timedMods(mod);
    if (!PLATES[mod] && mod !== "spring" && mod !== "flip") this.plateLock = "";
    R.vs += beltE1 - this.beltS;
    this.beltS = beltE1;
    let press = R.vs * R.vs * kn + R.vd * R.vd * kc + g * F.ny;
    if (sidePiece) press += SIDE_AERO * R.vs * R.vs * Math.sqrt(Math.max(0, 1 - F.ny * F.ny));
    const gAbs = this.g;
    const lPiece = tile.t === "wall" || tile.t === "ramp90" || tile.t === "crest90" || !!sidePiece;
    const guided = tile.t === "twist";
    const load = lPiece ? clamp(press / gAbs, 0, 1.6) : press > 0 || guided ? 1 : 0;
    this.press = press;
    R.vs -= beltE1;
    const c = dcos(R.psi), s = dsin(R.psi);
    let vx = R.vs * c + R.vd * s, vy = -R.vs * s + R.vd * c;
    const ax = (this._longitudinal(vx, inp, this.k.maxSpeed * vmaxK, Math.min(1, load) * tractK, extraDrag, dt, Math.min(1, load), mod === "slow") - vx) / dt;
    this.rearK = rearK;
    const t = this._tires(vx, vy, this.omega, ax, load * gripK, dt);
    this.rearK = 1;
    vx = t.vx;
    vy = t.vy;
    this.omega = t.w + this._driftAssist(vx, vy, dt);
    R.vs = vx * c - vy * s + beltE1;
    R.vd = vx * s + vy * c;
    if (this._glassCheck(mod === "glass", tile, dt)) {
      this._ribPlace(R);
      this._ribDetach();
      return;
    }
    if (this.ev.sink) {
      this._ribPlace(R);
      return;
    }
    R.psi += this.omega * dt;
    this.yawRate = -this.omega;
    this.fwdSpeed = vx;
    this.slip = Math.abs(vy);
    this.slipV = vy;
    R.dl += R.dir * R.vd * dt;
    const hw = F.hw || ROAD_HALF;
    if (F.wrap) {
    } else if (hasNoRails(tile) || Math.abs(R.dl) > hw + 1.5) {
      if (Math.abs(R.dl) > hw + 0.3) {
        this._ribPlace(R);
        this._ribDetach();
        return;
      }
    } else {
      const lim = hw - CAR.radius - 0.2;
      if (Math.abs(R.dl) > lim) {
        const side = Math.sign(R.dl) * R.dir;
        const into = R.vd * side;
        const K3 = this.k;
        R.vs *= Math.max(0, 1 - K3.wallScrape * dt);
        if (into > 0) {
          if (into > 2) this.ev.wall = into;
          R.vd -= side * into * (1 + wallBounce(K3, into));
          const dv = Math.min(Math.abs(R.vs), wallFriction(K3, into));
          R.vs -= Math.sign(R.vs) * dv;
          R.vs *= 1 - wallHardLoss(K3, into);
          const spin = wallSpinOf(K3, into);
          if (spin > 0) R.psi += -side * spin * 0.3;
          const stun = wallStunOf(K3, into);
          if (stun > 0) this.stunT = Math.max(this.stunT, stun);
        }
        R.dl = clamp(R.dl, -lim, lim);
        R.pinT = Math.abs(this.fwdSpeed) < 4 ? Math.min(1, (R.pinT || 0) + dt) : 0;
        if (R.pinT > 0.25 && dsin(R.psi) * side > -0.2) R.psi -= side * (dcos(R.psi) >= 0 ? 1 : -1) * CAR.stuckAlign * dt;
      } else if (R.pinT) R.pinT = Math.max(0, R.pinT - 2 * dt);
    }
    const uBefore = R.u;
    R.u += R.dir * R.vs * dt / F.ds;
    if (R.u > 1 || R.u < 0) {
      this._ribEnd(R.u > 1 ? 1 : 0);
      return;
    }
    const mu = rib.minU || 0;
    if (tile.t === "crest90" && R.dir === 1) {
      if (uBefore < rib.lipU && R.u >= rib.lipU && R.vs > 3) {
        this._ribPlace(R);
        const hop = clamp(R.vs * R.vs / CAR.lipHopK, CAR.lipHopMin, CAR.lipHopMax);
        this.vel.y += Math.sqrt(2 * this.g * hop) * this.gSign;
        this._ribDetach("crest");
        return;
      }
    } else if (press < -0.6 && R.u > mu && R.u < 1 - mu && mod !== "magnet") {
      this._ribPlace(R);
      this._ribDetach();
      return;
    }
    this._ribPlace(R);
    this._ribObstacles(R);
    if (this.rib === R) this._ribSolids(R);
  },
  // 0.11.3 (wall-ride) : solides (blocs, piliers, murs…) contre une voiture sur un ruban : avant, ils n'arrêtaient qu'une voiture au sol, celle d'un mur les traversait.
  // Même sonde qu'au sol (solids.js, solidSide), sur la tranche verticale de la voiture (sur un mur, sa largeur) ; même choc qu'une bordure (inélastique, frottement de
  // Coulomb, perte des chocs violents), puis retour dans le repère du ruban. Un bloc posé sur le bas d'un mur oblige donc à passer AU-DESSUS.
  _ribSolids(R) {
    if (!this.track.hasSolids) return;
    const p = this.pos, v = this.vel, q = this.prev, K3 = this.k;
    if (!solidSide(this.track.solidIndex, p.x, p.z, q.x, q.z, p.y - RIB_SOLID_H, p.y + RIB_SOLID_H, q.y - RIB_SOLID_H, CAR.radius, 0, SHIT, this.hiddenDecos)) return;
    const x0 = p.x, z0 = p.z;
    p.x += SHIT.dx;
    p.z += SHIT.dz;
    const into = -(v.x * SHIT.nx + v.z * SHIT.nz);
    if (into > 0) {
      if (into > 2) this.ev.wall = Math.max(this.ev.wall, into);
      const k = into * (1 + wallBounce(K3, into));
      v.x += SHIT.nx * k;
      v.z += SHIT.nz * k;
      const sp = hypot3(v.x, v.y, v.z);
      if (sp > 1e-6) {
        const f = Math.max(0, sp - wallFriction(K3, into)) / sp * (1 - wallHardLoss(K3, into));
        v.x *= f;
        v.y *= f;
        v.z *= f;
      }
      const stun = wallStunOf(K3, into);
      if (stun > 0) this.stunT = Math.max(this.stunT, stun);
    }
    this._ribFromWorld(R, p.x - x0, 0, p.z - z0);
  },
  // Ramène dans le repère du ruban un déplacement monde (dx, dy, dz) déjà appliqué et la vitesse monde de la voiture (abscisse u, écart dl, vitesses vs / vd).
  _ribFromWorld(R, dx, dy, dz) {
    const v = this.vel;
    const F = this._cross(R, frameWorld(R.tile, R.rib, R.u, this.F));
    const B3 = this._basis(R, F);
    R.vs = v.x * B3.e1x + v.y * B3.e1y + v.z * B3.e1z;
    R.vd = v.x * B3.e2x + v.y * B3.e2y + v.z * B3.e2z;
    R.u = clamp(R.u + R.dir * (dx * B3.e1x + dy * B3.e1y + dz * B3.e1z) / F.ds, 0, 1);
    if (!F.wrap) {
      const lim = (F.hw || ROAD_HALF) - 0.2;
      R.dl = clamp(R.dl + R.dir * (dx * B3.e2x + dy * B3.e2y + dz * B3.e2z), -lim, lim);
    } else R.dl += R.dir * (dx * B3.e2x + dy * B3.e2y + dz * B3.e2z);
    this._ribPlace(R);
  },
  // Obstacles (piques, bumpers, marteaux...) sur un ruban (looping, mur, tube, vrille) : avant 0.9.48 ils n'agissaient que sur les routes
  // posées au sol (_collide n'est jamais appelé en mode ruban) : la voiture les traversait. Le contact est calculé comme au sol (même
  // fonction), puis le déplacement et la vitesse obtenus sont ramenés dans le repère du ruban (abscisse u, écart latéral dl, vitesses vs / vd).
  // Un choc ne détache jamais la voiture du ruban (comme un mur) : seule la physique du ruban décide du décrochage.
  _ribObstacles(R) {
    if (!this.track.obstacles.length || this.hazardGrace > 0) return;
    const p = this.pos;
    const x0 = p.x, y0 = p.y, z0 = p.z;
    this._obstacles();
    if (this.ev.sink) return;
    const dx = p.x - x0, dy = p.y - y0, dz = p.z - z0;
    if (dx === 0 && dy === 0 && dz === 0 && this.ev.shock === 0) {
      this.grounded = true;
      return;
    }
    this._ribFromWorld(R, dx, dy, dz);
  },
  // Place la voiture sur le ruban (position, vitesse, orientation monde).
  _ribPlace(R) {
    const F = this._cross(R, frameWorld(R.tile, R.rib, R.u, this.F));
    const B3 = this._basis(R, F);
    const p = this.pos, v = this.vel;
    p.x = F.qx;
    p.y = F.qy;
    p.z = F.qz;
    v.x = B3.e1x * R.vs + B3.e2x * R.vd;
    v.y = B3.e1y * R.vs + B3.e2y * R.vd;
    v.z = B3.e1z * R.vs + B3.e2z * R.vd;
    this.n.x = F.nx;
    this.n.y = F.ny;
    this.n.z = F.nz;
    const c = dcos(R.psi), s = dsin(R.psi);
    this.fwd.x = B3.e1x * c + B3.e2x * s;
    this.fwd.y = B3.e1y * c + B3.e2y * s;
    this.fwd.z = B3.e1z * c + B3.e2z * s;
    if (hypot2(this.fwd.x, this.fwd.z) > 0.3) this.yaw = datan2(-this.fwd.x, -this.fwd.z);
    this.grounded = true;
    this.surfType = "road";
    this.surfMod = R.tile.s || "";
  },
  _ribDetach(why = "") {
    this.pitch = dasin(clamp(this.fwd.y, -1, 1));
    this.pitchRate = 0;
    this.airTime = 0;
    this.airLean = 0;
    this.airYawW = 0;
    const t = this.rib && this.rib.tile;
    this.fallWhy = why ? why : this.ev.wallOff ? "wall" : t && PIECES[t.t].kind === "loop" ? "loop" : t && t.t === "twist" ? "twist" : t && t.v ? "inv" : "crest";
    this.rib = null;
    this.grounded = false;
    this.ev.loopFall = true;
  },
  // Fin de ruban : passe au ruban suivant s'il est raccordé, sinon retour au sol.
  _ribEnd(endU) {
    const R = this.rib;
    R.u = endU;
    this._ribPlace(R);
    const F = frameWorld(R.tile, R.rib, endU, this.F);
    const d = endU === 1 ? 1 : -1;
    const fx = F.tx * d, fy = F.ty * d, fz = F.tz * d;
    const px = this.pos.x, py = this.pos.y, pz = this.pos.z;
    const next = this._matchRibbon(R.tile, F, fx, fy, fz);
    if (next) {
      const N = {
        tile: next.tile,
        rib: next.rib,
        u: next.end,
        dir: next.end === 0 ? 1 : -1,
        dl: 0,
        vs: 0,
        vd: 0,
        psi: R.psi
      };
      const F2 = frameWorld(next.tile, next.rib, next.end, this.F2);
      const v = this.vel;
      if (F.kc > 1e-4 && F2.kc > 1e-4) {
        N.dl = R.dl * Math.sign(F.rx * F2.rx + F.ry * F2.ry + F.rz * F2.rz || 1);
      } else {
        N.dl = clamp((px - F2.px) * F2.rx + (py - F2.py) * F2.ry + (pz - F2.pz) * F2.rz, -ROAD_HALF + 1, ROAD_HALF - 1);
      }
      this._cross(N, F2);
      const B22 = this._basis(N, F2);
      N.vs = v.x * B22.e1x + v.y * B22.e1y + v.z * B22.e1z;
      N.vd = v.x * B22.e2x + v.y * B22.e2y + v.z * B22.e2z;
      const h2 = this.fwd;
      N.psi = datan2(h2.x * B22.e2x + h2.y * B22.e2y + h2.z * B22.e2z, h2.x * B22.e1x + h2.y * B22.e1y + h2.z * B22.e1z);
      this.rib = N;
      this._ribPlace(N);
      return;
    }
    this.rib = null;
    this.ev.loopOut = true;
    const h = this.fwd;
    if (hypot2(h.x, h.z) > 0.2) this.yaw = datan2(-h.x, -h.z);
    this.prevYaw = this.yaw;
    const gsx = this.gSign;
    if (this.n.y * gsx > 0.6 && F.ny * gsx > 0.6) {
      this.grounded = true;
      this.vel.y = gsx > 0 ? Math.min(this.vel.y, 0) : Math.max(this.vel.y, 0);
      this.n.x = 0;
      this.n.y = gsx;
      this.n.z = 0;
    } else {
      this.grounded = false;
    }
    this._updateFwd();
  },
  _matchRibbon(curTile, F, fx, fy, fz) {
    const seen = /* @__PURE__ */ new Set();
    const px = F.px, py = F.py, pz = F.pz;
    let nc = 0;
    for (let a = 0; a < 2; a++) {
      const off = MATCH_OFF[a];
      for (let b = 0; b < 3; b++) {
        for (let d = 0; d < 3; d++) {
          const cx = Math.floor((px + fx * off + MATCH_D[b]) / CELL) + 0, cz = Math.floor((pz + fz * off + MATCH_D[d]) / CELL) + 0;
          let dup = false;
          for (let i = 0; i < nc; i++) if (MATCH_X[i] === cx && MATCH_Z[i] === cz) {
            dup = true;
            break;
          }
          if (!dup) {
            MATCH_X[nc] = cx;
            MATCH_Z[nc] = cz;
            nc++;
          }
        }
      }
    }
    for (let ci = 0; ci < nc; ci++) {
      const cx = MATCH_X[ci], cz = MATCH_Z[ci];
      for (const tile of this.track.tilesAt(cx, cz)) {
        if (tile === curTile || seen.has(tile) || !isRibbon(tile) || this.excl.has(tile)) continue;
        seen.add(tile);
        const rib = ribbonOf(tile);
        for (let end = 0; end < 2; end++) {
          const G = frameWorld(tile, rib, end, this.F3);
          const dist = hypot3(G.px - px, G.py - py, G.pz - pz);
          if (dist > 3.5) continue;
          const sg = end === 0 ? 1 : -1;
          if (G.tx * sg * fx + G.ty * sg * fy + G.tz * sg * fz < 0.7) continue;
          if (G.nx * F.nx + G.ny * F.ny + G.nz * F.nz < 0.6) continue;
          return {
            tile,
            rib,
            end
          };
        }
      }
    }
    return null;
  }
};

// js/physics.js
var smoothSpeed = (v) => {
  const t = clamp((Math.abs(v) - 12) / 18, 0, 1);
  return t * t * (3 - 2 * t);
};
var L12 = {
  lx: 0,
  lz: 0
};
var L22 = {
  lx: 0,
  lz: 0
};
var S12 = {};
var W13 = {
  x: 0,
  z: 0
};
var BELT = {
  x: 0,
  z: 0
};
var MOV2 = {};
var TMP2 = {
  x: 0,
  z: 0
};
var BK = {
  vx: 0,
  vy: 0,
  w: 0
};
var AIR_BRAKE_DECAY = dexp(-CAR.airBrake * DT);
var AIR_SPIN_DECAY = dexp(-CAR.airSpin * DT);
var AIR_LEAN_K = 1 - dexp(-DT / CAR.airLeanT);
var AIR_LEAN_BACK_K = 1 - dexp(-DT / CAR.airLeanBackT);
var AIR_YAW_K = 1 - dexp(-DT / CAR.airYawT);
var CarPhysics = class {
  constructor(track) {
    this.track = track;
    this.params = paramsOf(track);
    this.env = envOf(track);
    this._specs = specsOf(track && track.pm);
    this.v2 = v2Of(track);
    this.envGrip = 1;
    this.lean = 0;
    this.mAx = 0;
    this.heave = 0;
    this.v2F = 0;
    this.v2R = 0;
    this.pos = {
      x: 0,
      y: 0,
      z: 0
    };
    this.prev = {
      x: 0,
      y: 0,
      z: 0
    };
    this.vel = {
      x: 0,
      y: 0,
      z: 0
    };
    this.n = {
      x: 0,
      y: 1,
      z: 0
    };
    this.fwd = {
      x: 0,
      y: 0,
      z: -1
    };
    this.surf = {};
    this.surfM = {};
    this.F = {};
    this.F0 = {};
    this.F2 = {};
    this.F3 = {};
    this.ev = {
      wall: 0,
      land: 0,
      boostHit: false,
      bounce: false,
      loopIn: false,
      loopOut: false,
      loopFall: false,
      transform: false,
      gravity: false,
      miniTurbo: 0,
      landQ: "",
      sink: false,
      ring: false,
      flip: false,
      glass: false,
      spring: false,
      reverse: false,
      cut: false,
      spike: false,
      shock: 0,
      invalid: false
    };
    this.rib = null;
    this.vehicle = "car";
    this.gravMul = 1;
    this.glassTime = /* @__PURE__ */ new Map();
    this.brokenVer = 0;
    this.broken = /* @__PURE__ */ new Set();
    this.excl = this.broken;
    this.hiddenDecos = null;
    this.setBounds();
    this.place(0, 0.4, 0, 0);
  }
  // Logique du circuit (sim/logic.js) : les pièces et décorations des groupes cachés n'ont plus de collision. Les ensembles sont tenus à jour par le
  // moteur de logique ; sans logique, rien de tout cela n'existe et this.excl reste l'ensemble du verre brisé (mêmes calculs qu'avant, au bit près).
  setLogicExclusion(tiles, decos) {
    const broken = () => this.broken;
    this.excl = {
      has: (t) => broken().has(t) || tiles.has(t)
    };
    this.hiddenDecos = decos;
  }
  get g() {
    return CAR.gravity * this.gravMul;
  }
  // Chrono de la course (s) : donne la position des pièces mobiles et des obstacles. this.clock = pas de course, fixé par l'appelant
  // avant chaque pas (même valeur en course, en replay, après un retour au checkpoint et dans la vérification en ligne).
  get time() {
    return (this.clock || 0) * DT;
  }
  // Réglages du véhicule actuel (voiture ou moto).
  get k() {
    const S4 = this._specs || SPECS;
    return S4[this.vehicle] || S4.car;
  }
  // Hors piste : sur le terrain, ou perdue dans le ciel en gravité inversée.
  get offTrack() {
    return this.grounded && this.surfType === "ground" && !this.track.offroad || this.lost;
  }
  get mode() {
    return this.rib ? "ribbon" : "ground";
  }
  setBounds() {
    const b = this.track.bounds();
    const m = CELL * 3;
    this.bx0 = b.minX - m;
    this.bx1 = b.maxX + m;
    this.skyY = b.maxY + 140;
    this.floorY = b.minY - 60;
    this.bz0 = b.minZ - m;
    this.bz1 = b.maxZ + m;
  }
  // (Re)pose la voiture à l'arrêt en (x, y, z), cap yaw, sens de gravité gs, avec le véhicule `vehicle` (départ : celui du circuit ; retour au
  // checkpoint : celui du point de retour). Le véhicule est posé ICI, avant la lecture du sol, parce que la plaque sous la voiture en dépend (voir plus bas).
  place(x, y, z, yaw, gs = 1, vehicle = "car") {
    this.pos.x = x;
    this.pos.y = y;
    this.pos.z = z;
    this.prev.x = x;
    this.prev.y = y;
    this.prev.z = z;
    this.vel.x = 0;
    this.vel.y = 0;
    this.vel.z = 0;
    this.yaw = yaw;
    this.prevYaw = yaw;
    this.yawRate = 0;
    this.omega = 0;
    this.steer = 0;
    this.steerAngle = 0;
    this.boost = 0;
    this.boostF = 1;
    this.slip = 0;
    this.airTime = 0;
    this.fwdSpeed = 0;
    this.driftT = 0;
    this.bounceCD = 0;
    this.driftCharge = 0;
    this.slipV = 0;
    this.xfer = 0;
    this.prevSteerIn = 0;
    this.wallT = 0;
    this.stunT = 0;
    this.stuckT = 0;
    this.wallRun = 0;
    this.pinT = 0;
    this._pinned = false;
    this.unstick = 0;
    this.unstickT = 0;
    this.unstickDir = 0;
    this.crawlT = 0;
    this.touchT = 0;
    this.wnx = 0;
    this.wnz = 0;
    this.wallPrev = 0;
    this.envGrip = 1;
    this.pitch = 0;
    this.pitchRate = 0;
    this.tipNext = false;
    this.landQ = "";
    this.aoa = 0.08;
    this.glidePitch = 0;
    this.bankT = 0;
    this.airLean = 0;
    this.airYawW = 0;
    if (this.v2) {
      this.lean = 0;
      this.mAx = 0;
      this.heave = 0;
      this.v2F = 1;
      this.v2R = 1;
    }
    this.rib = null;
    this.gravMul = 1;
    this.vehicle = vehicle;
    this.gSign = gs < 0 ? -1 : 1;
    this.lost = false;
    this._flipNow = false;
    this._springNow = false;
    this.cutT = 0;
    this.glassTime.clear();
    this.broken.clear();
    this.brokenVer++;
    this.graceT = 1.5;
    this.beltX = 0;
    this.beltZ = 0;
    this.beltS = 0;
    this.plateLock = "";
    this.sinkT = 0;
    this.hazardGrace = 0.8;
    const s = this.gSign > 0 ? this.track.surfaceAt(x, y + 0.5, z, this.surf, 3, this.excl, this.time) : this.track.ceilingSurfaceAt(x, y - 0.5, z, this.surf, 3, this.excl);
    if (this.gSign < 0) {
      this.n.x = 0;
      this.n.y = -1;
      this.n.z = 0;
      if (!Number.isFinite(s.h)) {
        s.h = y;
        s.type = "none";
      }
    }
    this.pos.y = s.h;
    this.prev.y = s.h;
    this.grounded = true;
    this._setGround(s, false);
    if (PLATES[this.surfMod] && PLATES[this.surfMod] === this.vehicle) this.plateLock = this.surfMod;
    this.glassSafe = null;
    this._updateFwd();
  }
  get speed() {
    const v = this.vel;
    return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  }
  // Sens du « haut » local de la voiture : +1 toit vers le ciel, -1 retournée. Le volant fait tourner la voiture
  // AUTOUR de ce haut-là, pas autour du haut du monde (au plafond, la droite du pilote est la gauche du monde).
  // Au sol on le lit sur la normale du contact ; en l'air, c'est l'assiette, qui suit le sens de la gravité.
  _upSign() {
    if (this.grounded) {
      const ny = this.n.y;
      if (ny > 0.05) return 1;
      if (ny < -0.05) return -1;
    }
    return this.gSign;
  }
  _updateFwd() {
    if (this.rib) return;
    this.fwd.x = -dsin(this.yaw);
    this.fwd.y = 0;
    this.fwd.z = -dcos(this.yaw);
  }
  _setGround(s, triggers = true) {
    this.n.x = s.nx;
    this.n.y = s.ny;
    this.n.z = s.nz;
    this.surfType = s.type;
    this.surfMod = s.mod || "";
    this.surfTile = s.tile;
    if (triggers && this.glassSafe && s.tile !== this.glassSafe) this.glassSafe = null;
    this.surfPct = s.tile ? tileParam({
      s: s.mod || "",
      p: s.p
    }) : 100;
    this.surfP = this.surfPct / 100;
    this.surfLx = s.lx;
    this.surfLz = s.lz;
    if (!triggers || !s.tile) return;
    const mod = this.surfMod;
    if (this._timedMods(mod)) return;
    if (mod === "spring") {
      if (this.plateLock !== "spring") {
        this.plateLock = "spring";
        this.lockTile = s.tile;
        this._springNow = true;
        this.ev.spring = true;
      }
      return;
    }
    if (mod === "boost") this._boostPad(this.surfP);
    else if (mod === "gravity") this._gravityPad(this.surfP);
    else if (mod === "flip" && this.plateLock !== "flip") {
      this.plateLock = "flip";
      this.lockTile = s.tile;
      this.gSign = -this.gSign;
      this._flipNow = true;
      this.ev.flip = true;
      return;
    }
    if (mod === "flip") return;
    if (PLATES[mod]) this._transformPlate(mod);
    else this.plateLock = "";
  }
  // Pastilles et plaques : mêmes effets au sol (_setGround) et sur un ruban (_ribStep).
  _boostPad(f) {
    if (this.boost < CAR.boostTime - 0.2) this.ev.boostHit = true;
    this.boost = CAR.boostTime;
    this.boostF = f;
  }
  _gravityPad(f) {
    if (Math.abs(f - this.gravMul) > 0.01) {
      this.gravMul = f;
      this.ev.gravity = true;
    }
  }
  // Plaques de transformation (moto, bateau, deltaplane) : une suite de plaques collées ne compte que pour UNE transformation ;
  // repasser sur la même plaque ramène la voiture.
  _transformPlate(mod) {
    if (this.plateLock === mod) return;
    this.plateLock = mod;
    this.vehicle = this.vehicle === PLATES[mod] ? "car" : PLATES[mod];
    this.ev.transform = true;
  }
  // Revêtements qui modifient les commandes (volant inversé, moteur coupé) : actifs tant
  // qu'on roule dessus, puis encore un court instant.
  _timedMods(mod) {
    if (mod === "reverse") {
      if (this.surfMod !== mod) this.ev.reverse = true;
      return true;
    }
    if (mod === "cut") {
      if (this.cutT <= 0) this.ev.cut = true;
      this.cutT = CAR.cutTime;
      return true;
    }
    return false;
  }
  // Sens et vitesse du tapis roulant au point (lx, lz) de la pièce (repère monde).
  _pct(tile) {
    return tile === this.surfTile ? this.surfPct : tileParam(tile);
  }
  _belt(tile, lx, lz, out) {
    sampleLocal(tile, lx, lz, S12);
    const sp = beltSpeed(this._pct(tile));
    rotVec(tile.r, S12.gz, -S12.gx, W13);
    out.x = W13.x * sp;
    out.z = W13.z * sp;
    return out;
  }
  // Verre fragile (Phase 3) : plus de condition de vitesse. Chaque dalle a un compte à rebours de contact CUMULÉ (réglage de la
  // pièce, en secondes). Quand il est écoulé, la dalle est brisée : elle n'a plus aucune collision (la voiture tombe) jusqu'au
  // prochain (re)départ, qui la restaure. Renvoie true à l'instant où la dalle cède.
  _glassCheck(on, tile, dt) {
    if (!on || !tile || this.graceT > 0 || this.broken.has(tile) || tile === this.glassSafe) return false;
    const t = (this.glassTime.get(tile) || 0) + dt;
    this.glassTime.set(tile, t);
    if (t < glassSeconds(this._pct(tile))) return false;
    this.broken.add(tile);
    this.brokenVer++;
    this.ev.glass = true;
    this.ev.glassTile = tile;
    return true;
  }
  // ---------------------------------------------------------------- Pneus
  // Angle des roues avant (PHYS_VER 36, loi mesurée) : l'angle PERMIS diminue avec la vitesse, min(steerMax, steerC · v^−steerN) ;
  // c'est lui, et non l'adhérence, qui borne le virage. En glisse établie (drift), les roues partent en plus vers la trajectoire de l'essieu avant
  // (counter, rad) : contre-braquage automatique, le volant ne fait qu'ajouter son angle permis par-dessus.
  // L'adhérence d'AMBIANCE (envGrip : pluie, flaques, givre, adhérence de tout le circuit) réduit aussi cet angle : l'angle permis est une enveloppe
  // d'accélération latérale (v²·δ/L), qu'une route mouillée rétrécit. Sans cela, la voiture étant bornée par le volant bien avant ses pneus, la pluie ne
  // changerait rien en virage. Les revêtements (glace…) n'y entrent pas : leurs pneus glissent déjà.
  _steerAngle(speed, drift, counter = 0) {
    const K3 = this.k;
    const max = Math.min(K3.steerMax, K3.steerC * this.envGrip * dpow(Math.max(1, speed), -K3.steerN));
    return this.steer * max + drift * K3.autoCounter * counter;
  }
  // Modèle bicyclette, repère voiture (x avant, y droite, w lacet > 0 = vers la droite).
  // ax : accélération longitudinale (moteur, freins) ; grip : multiplicateur d'adhérence.
  _tires(vx, vy, w, ax, grip, dt) {
    const drift = this.driftT, K3 = this.k;
    const counter = vx > 1.5 ? clamp(datan2(vy + K3.a * w, Math.max(vx, 6)), -0.6, 0.6) : 0;
    const delta = this._steerAngle(Math.abs(vx), drift, counter);
    this.steerAngle = delta;
    const L4 = K3.a + K3.b;
    const gd = 1 - K3.driftGrip * drift;
    let maxF = K3.latGrip * grip * K3.frontShare * gd;
    let maxR = K3.latGrip * grip * gd * (1 - K3.frontShare) * (1 - (1 - K3.driftRear) * drift) * (this.rearK ?? 1) * (1 - CAR.xferRear * this.xfer);
    const lt = clamp(ax / CAR.xferAx, -1, 1);
    maxR *= 1 + CAR.xferLong * lt;
    maxF *= 1 - CAR.xferLong * 0.6 * lt;
    if (this.v2F) {
      maxF *= this.v2F;
      maxR *= this.v2R;
    }
    if (Math.abs(vx) < 1.5) {
      vx += ax * dt;
      const lateralDamp = clamp(0.35 + grip * 0.3, 0.35, 0.85);
      BK.vx = vx;
      BK.vy = vy * lateralDamp;
      BK.w = vx * dtan(delta) / L4 * clamp(grip, 0.2, 1);
      if (this.stuckT > CAR.stuckAfter) BK.w = this.steer * CAR.stuckPivot * clamp((this.stuckT - CAR.stuckAfter) * 4, 0, 1);
      return BK;
    }
    const den = Math.max(Math.abs(vx), 6);
    const sgn = vx >= 0 ? 1 : -1;
    const af = datan2(vy + K3.a * w, den) - delta * sgn;
    const ar = datan2(vy - K3.b * w, den);
    const Ff = clamp(-K3.corner * af, -maxF, maxF);
    const Fr = clamp(-K3.corner * ar, -maxR, maxR);
    const cd = dcos(delta), sd = dsin(delta);
    const scrub = Ff * sd, cap = ax > 0 && Math.abs(delta) > CAR.scrubAngle && Math.abs(vx) < CAR.scrubSpeed ? ax * CAR.scrubShare : Infinity;
    vx += (ax - (scrub > cap ? cap : scrub)) * dt;
    vy += (Ff * cd + Fr) * dt;
    w += ((K3.a * Ff * cd - K3.b * Fr) / K3.yawK - w * K3.yawDamp) * dt;
    BK.vx = vx;
    BK.vy = vy;
    BK.w = w;
    return BK;
  }
  // État physique cohérent : nombres finis et ni position ni vitesse démesurées (une valeur NaN ou infinie se propage à tout, positions, rendu, caméra).
  _sane() {
    const p = this.pos, v = this.vel;
    return Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z + this.yaw + this.omega + this.pitch + this.steer) && Math.abs(p.x) < 1e6 && Math.abs(p.y) < 1e6 && Math.abs(p.z) < 1e6 && Math.abs(v.x) < 1e4 && Math.abs(v.y) < 1e4 && Math.abs(v.z) < 1e4;
  }
  // Un pas de physique. Si l'état devient incohérent (ev.invalid), la course demande un retour au checkpoint (comme une noyade) : le même contrôle
  // tourne au rejeu et sur le serveur, la décision est donc la même partout.
  step(inp) {
    this._stepCore(inp);
    if (!this._sane()) this.ev.invalid = true;
    else if (this.gSign > 0 && this.pos.y < this.floorY) this.lost = true;
  }
  _stepCore(inp) {
    this._beginStep();
    inp = this._controls(inp);
    this._driftState(inp);
    if (this.v2 && (this.vehicle !== "moto" || !this.grounded || this.rib)) moto2Idle(this, DT);
    if (this.rib) {
      this.unstick = 0;
      this._ribStep(inp);
      return;
    }
    if (this.grounded) {
      if (this._driveGround(inp)) return;
    } else this._flyAir(inp);
    if (this._collide()) return;
    this._roadContact();
  }
  // Début de pas : minuteries, évènements remis à zéro, position précédente.
  _beginStep() {
    const dt = DT, p = this.pos, ev = this.ev;
    if (this.graceT > 0) this.graceT -= dt;
    this.wallPrev = ev.wall;
    ev.wall = 0;
    ev.land = 0;
    ev.boostHit = false;
    ev.bounce = false;
    if (this.hazardGrace > 0) this.hazardGrace = Math.max(0, this.hazardGrace - dt);
    ev.loopIn = false;
    ev.loopOut = false;
    ev.loopFall = false;
    ev.transform = false;
    ev.gravity = false;
    ev.miniTurbo = 0;
    ev.landQ = "";
    ev.sink = false;
    ev.ring = false;
    ev.flip = false;
    ev.glass = false;
    ev.glassTile = null;
    ev.spring = false;
    ev.reverse = false;
    ev.cut = false;
    ev.spike = false;
    ev.shock = 0;
    ev.wallOff = false;
    ev.invalid = false;
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.z = p.z;
    this.prevYaw = this.yaw;
  }
  // Commandes : volant inversé / moteur coupé, volant progressif, minuteries du boost, du rebond et du choc. Renvoie les commandes à appliquer.
  _controls(inp) {
    const dt = DT;
    const reverseActive = this.rib ? this.rib.tile.s === "reverse" : this.grounded && this.surfMod === "reverse";
    if (reverseActive) inp = {
      ...inp,
      steer: -(inp.steer || 0)
    };
    if (this.cutT > 0) {
      this.cutT -= dt;
      if (inp.throttle) inp = {
        ...inp,
        throttle: false
      };
    }
    const target = clamp(inp.steer || 0, -1, 1);
    const back = Math.abs(target) < Math.abs(this.steer) || target * this.steer < 0;
    const K3 = this.k;
    const sr = (back ? K3.steerOut : K3.steerIn) * dt;
    this.steer += clamp(target - this.steer, -sr, sr);
    if (this.boost > 0) this.boost = Math.max(0, this.boost - dt);
    if (this.bounceCD > 0) this.bounceCD -= dt;
    if (this.stunT > 0) this.stunT = Math.max(0, this.stunT - dt);
    return inp;
  }
  // État de dérapage et mini-turbo (phase 2, PHYS_VER 35). Le dérapage est une MÉCANIQUE DE PILOTAGE, plus un freinage :
  //  - Déclenchement : frein + volant franchement tourné à vitesse suffisante, AVEC ou SANS les gaz (frein bref pour décrocher l'arrière, puis gaz). Avant : gaz levés obligatoires et freinage
  //    plein pendant toute la glisse (150 → 23 km/h en 1 s).
  //  - Entretien : tant que le volant reste tourné, la glisse dure (longtemps sous les gaz, moins longtemps sans) ; le freinage y est presque annulé (driftBrake) : la vitesse se conserve.
  //  - Sortie PROGRESSIVE : volant relâché ou contre-braqué (volant du côté où la voiture glisse), l'adhérence de l'arrière revient en ~0,5 s (avant : instantanément).
  //  - Mini-turbo : la durée d'une glisse CONTRÔLÉE (angle de glisse entre 6° et 45°, vitesse > 10 m/s, sans choc de mur) se charge ; une glisse qui part en tête-à-queue ou finit au mur ne donne rien.
  _driftState(inp) {
    const dt = DT, K3 = this.k, ev = this.ev;
    const turning = Math.abs(this.steer) > 0.5;
    const fast = this.fwdSpeed > K3.driftMin;
    const sa = datan2(this.slip, Math.max(Math.abs(this.fwdSpeed), 4));
    const counter = this.steer * this.slipV > 0 && Math.abs(this.steer) > 0.25 && sa > 0.12;
    if (inp.brake && turning && fast && this.grounded && !counter) {
      this.driftT = Math.min(1, this.driftT + dt * K3.driftBuild);
    } else if (this.driftT > 0 && !counter && Math.abs(this.steer) > 0.3 && this.fwdSpeed > K3.driftMin * 0.6 && this.grounded) {
      this.driftT = Math.max(0, this.driftT - dt * (inp.throttle ? K3.driftHoldGas : K3.driftHold));
    } else {
      this.driftT = Math.max(0, this.driftT - dt * (counter ? K3.driftCounter : K3.driftOut));
    }
    this.wallT = this.wallPrev > 3 ? 0.4 : Math.max(0, this.wallT - dt);
    if (this.wallT > 0) this.driftCharge = 0;
    const controlled = sa > CAR.mtAngleMin && sa < CAR.mtAngleMax;
    if (this.driftT > 0.5 && this.grounded && controlled && this.fwdSpeed > 10 && this.wallT <= 0) {
      this.driftCharge += dt * clamp(sa / CAR.mtAngleRef, 0.6, 1.3);
    } else if (this.driftT < 0.25 || this.driftCharge > 0 && sa < CAR.mtAngleMin) {
      if (this.driftCharge >= CAR.mtTime1 && this.grounded && sa < CAR.mtAngleMax) {
        const lvl = this.driftCharge >= CAR.mtTime2 ? 2 : 1;
        const f = lvl === 2 ? CAR.mtF2 : CAR.mtF1;
        this.boostF = this.boost > 0 ? Math.max(this.boostF, f) : f;
        this.boost = Math.max(this.boost, lvl === 2 ? CAR.mtT2 : CAR.mtT1);
        ev.miniTurbo = lvl;
      }
      this.driftCharge = 0;
    } else if (this.driftT <= 0.5 && !controlled) this.driftCharge = Math.max(0, this.driftCharge - 2 * dt);
    const reversal = (inp.steer || 0) * this.prevSteerIn < 0 && Math.abs(this.prevSteerIn) > 0.3;
    const dSteer = reversal ? Math.abs(this.steer - this.prevSteerIn) / dt : 0;
    this.prevSteerIn = this.steer;
    const kick = clamp((dSteer - CAR.xferRate) / CAR.xferRate, 0, 1) * smoothSpeed(this.fwdSpeed);
    this.xfer = kick > this.xfer ? kick : Math.max(0, this.xfer - dt * CAR.xferOut);
  }
  // Pilotage de la glisse : tant que le dérapage est établi, un couple de rappel tient l'ANGLE DE GLISSE près de la valeur que le volant demande (plein volant = driftAngle, volant au centre
  // = 0, contre-braquage = la glisse se referme). Sans lui, le modèle de pneus n'a que deux états : « sur rails » (≤ 6°) ou tête-à-queue (> 50°) ; avec lui l'angle se CONTRÔLE, donc se
  // maintient, se corrige et se récupère. vx, vy : vitesses d'avance et latérale (repère voiture, y à droite). Renvoie la variation de lacet (rad/s) de ce pas.
  _driftAssist(vx, vy, dt) {
    const d = this.driftT;
    if (d <= 0.05 || vx < 6) return 0;
    const K3 = this.k;
    const beta = datan2(vy, vx);
    const want = -this.steer * K3.driftAngle;
    return clamp((beta - want) * K3.driftAssist, -K3.driftAssistMax, K3.driftAssistMax) * d * dt;
  }
  // Voiture posée sur une route ou sur le terrain : dynamique dans le plan du sol, revêtement, tapis, pièces mobiles. Renvoie true si le pas se termine ici (noyade).
  _driveGround(inp) {
    const dt = DT, v = this.vel, K3 = this.k;
    let fx = -dsin(this.yaw), fy = 0, fz = -dcos(this.yaw);
    const n = this.n;
    const d = fx * n.x + fy * n.y + fz * n.z;
    fx -= n.x * d;
    fy -= n.y * d;
    fz -= n.z * d;
    let len = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
    fx /= len;
    fy /= len;
    fz /= len;
    let rx = fy * n.z - fz * n.y, ry = fz * n.x - fx * n.z, rz = fx * n.y - fy * n.x;
    len = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    rx /= len;
    ry /= len;
    rz /= len;
    let belt = this.surfMod === "conveyor" && this.surfTile ? this._belt(this.surfTile, this.surfLx, this.surfLz, BELT) : null;
    if (this.surfTile && this.surfTile.mv >= 2) {
      const o = this.track.moverOffset(this.surfTile, this.time, MOV2);
      if (!belt) {
        belt = BELT;
        BELT.x = 0;
        BELT.z = 0;
      }
      if (this.surfTile.mv === 2) {
        belt.x += o.vx;
        belt.z += o.vz;
      } else {
        belt.x += o.w * (this.pos.z - o.cz);
        belt.z -= o.w * (this.pos.x - o.cx);
        this.yaw += o.w * dt;
      }
    }
    if (belt) {
      v.x += belt.x - this.beltX;
      v.z += belt.z - this.beltZ;
      this.beltX = belt.x;
      this.beltZ = belt.z;
      v.x -= belt.x;
      v.z -= belt.z;
    } else {
      this.beltX = 0;
      this.beltZ = 0;
    }
    let vf = v.x * fx + v.y * fy + v.z * fz;
    let vr = v.x * rx + v.y * ry + v.z * rz;
    const g = this.g * this.gSign;
    vf -= g * fy * dt;
    vr -= g * ry * dt;
    const mod = this.surfMod, f = this.surfP;
    const ground = this.surfType === "ground";
    const C4 = surfaceCoeffs(ground ? "" : mod, f);
    let grip = C4.grip, traction = C4.traction, vmaxK = C4.vmaxK, extraDrag = C4.extraDrag;
    const rearK = C4.rearK;
    if (this.stunT > 0) {
      grip *= CAR.stunGrip;
      traction *= CAR.stunTraction;
    }
    if (ground) {
      grip = 0.55;
      traction = 0.7;
      vmaxK = 0.45;
      extraDrag = 5;
    } else if (mod === "water" || mod === "boat" && this.vehicle === "boat") {
      if (this.vehicle === "boat") {
        grip = 0.85;
        traction = 1;
        vmaxK = 1;
      } else {
        grip = 0.35;
        traction = 0.3;
        vmaxK = 0.3;
        extraDrag = 9;
        if (this.graceT <= 0 && Math.abs(vf) < 5) this.sinkT += dt;
        else this.sinkT = Math.max(0, this.sinkT - dt);
        if (this.sinkT > 1.2) {
          this.sinkT = 0;
          this.ev.sink = true;
        }
      }
    } else if (mod === "wind") {
      const a = (this._pct(this.surfTile) - 100) / 100 * CAR.wind;
      rotVec(this.surfTile.r, 1, 0, TMP2);
      vf += (TMP2.x * fx + TMP2.z * fz) * a * dt;
      vr += (TMP2.x * rx + TMP2.z * rz) * a * dt;
    }
    const wet = mod === "water" || mod === "boat";
    if (this.vehicle === "boat" && !wet) {
      grip = Math.min(grip, 0.8);
      traction *= 0.4;
      vmaxK = Math.min(vmaxK, 0.3);
      extraDrag += 7;
    }
    if (!wet) this.sinkT = 0;
    const P = this.params;
    let envGrip = P.grip;
    if (P.grip !== 1) grip *= P.grip;
    if (P.windOn) {
      vf += (P.windX * fx + P.windZ * fz) * dt;
      vr += (P.windX * rx + P.windZ * rz) * dt;
    }
    const E = this.env;
    if (E) {
      const st = this.clock || 0;
      if (!wet) {
        const eg = E.gripAt(this.pos.x, this.pos.y, this.pos.z, st);
        grip *= eg;
        envGrip *= eg;
      }
      if (E.gust) {
        const g2 = E.gustAt(st);
        vf += (g2.x * fx + g2.z * fz) * dt;
        vr += (g2.x * rx + g2.z * rz) * dt;
      }
    }
    if (this.v2) {
      if (this.vehicle === "moto") {
        const m = moto2Ground(this, inp, vf, this.g, dt);
        grip *= m;
        envGrip *= m;
      }
      if (this.vehicle === "boat" && wet) {
        const b = boat2Water(this, this.surfTile, fx, fz, rx, rz, this.g, dt);
        vf += b.dvf;
        vr += b.dvr;
        grip *= b.grip;
        envGrip *= b.grip;
      } else this.heave = 0;
    }
    const ax = (this._longitudinal(vf, inp, K3.maxSpeed * vmaxK, traction, extraDrag, dt, 1, !ground && mod === "slow" || this.vehicle === "boat" && !wet) - vf) / dt;
    if (this.v2) this.mAx = ax;
    this.rearK = rearK;
    this.envGrip = envGrip;
    const r = this._tires(vf, vr, this.omega, ax, grip, dt);
    this.rearK = 1;
    vf = r.vx;
    vr = r.vy;
    this.omega = r.w + this._driftAssist(vf, vr, dt);
    const us = this._upSign();
    if (this.unstick) {
      const want = this.unstick * us;
      if (want * this.omega < want * want) this.omega = want;
    }
    this.yaw -= this.omega * us * dt;
    this.yawRate = -this.omega * us;
    v.x = fx * vf + rx * vr;
    v.y = fy * vf + ry * vr;
    v.z = fz * vf + rz * vr;
    if (belt) {
      v.x += belt.x;
      v.z += belt.z;
    }
    if (this._glassCheck(mod === "glass", this.surfTile, dt)) this.grounded = false;
    if (this.ev.sink) return true;
    this.slip = Math.abs(vr);
    this.slipV = vr;
    this.fwdSpeed = vf;
    this.airTime = 0;
    this.pitch = dasin(clamp(fy, -1, 1));
    this.pitchRate = 0;
    this.tipNext = false;
    this.airLean = 0;
    this.airYawW = 0;
    return false;
  }
  // En l'air : trajectoire balistique, rotation, tangage, vol plané.
  _flyAir(inp) {
    const dt = DT, v = this.vel;
    let fx = -dsin(this.yaw), fz = -dcos(this.yaw);
    const airBrake = !!inp.brake && this.vehicle !== "glider";
    if (this.vehicle === "glider") {
      this._glide(inp, dt);
      fx = -dsin(this.yaw);
      fz = -dcos(this.yaw);
    } else v.y -= this.g * this.gSign * dt;
    if (airBrake) this.omega *= AIR_BRAKE_DECAY;
    const us = this._upSign();
    if (this.vehicle !== "glider") this.airYawW += (clamp(this.steer, -1, 1) * CAR.airYaw - this.airYawW) * AIR_YAW_K;
    else this.airYawW = 0;
    this.yaw -= (this.omega + this.airYawW) * us * dt;
    this.yawRate = -(this.omega + this.airYawW) * us;
    this.steerAngle = this._steerAngle(hypot2(v.x, v.z), this.driftT);
    const k = 1 - 6e-4 * this.speed * dt;
    v.x *= k;
    v.y *= k;
    v.z *= k;
    this.slip = 0;
    this.fwdSpeed = v.x * fx + v.z * fz;
    this.airTime += dt;
    if (this.vehicle === "glider") {
      this.pitch = this.glidePitch;
      this.tipNext = false;
    } else {
      if (this.tipNext) {
        this.tipNext = false;
        this.pitchRate -= this.gSign * CAR.airTip / (hypot2(v.x, v.z) + CAR.airTipV0);
      }
      this.pitchRate *= airBrake ? AIR_BRAKE_DECAY : AIR_SPIN_DECAY;
      const lt = airBrake && !inp.throttle ? this.gSign * CAR.airLean : inp.throttle && !airBrake ? -this.gSign * CAR.airLean : 0;
      const lean = this.airLean + (lt - this.airLean) * (lt ? AIR_LEAN_K : AIR_LEAN_BACK_K);
      this.pitch += this.pitchRate * dt + (lean - this.airLean);
      this.airLean = lean;
      if (Math.abs(this.pitch) > 1.4) {
        this.pitch = clamp(this.pitch, -1.4, 1.4);
        this.pitchRate = 0;
      }
    }
  }
  // Déplacement puis collisions (anneaux, entrée de ruban, murs, toits, dalles, obstacles, limites). Renvoie true si le pas se termine ici.
  _collide() {
    const dt = DT, p = this.pos, v = this.vel;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    this._rings();
    if (this.ev.sink) return true;
    if (this._tryEnterRibbon()) return true;
    if (!this.grounded && this._tryLandRibbon()) return true;
    if (!this.grounded) this._tubeShell();
    this._walls();
    this._pinned = false;
    this._tunnelRoof();
    this._slabs();
    this._solidRoof();
    this.pinT = this._pinned ? this.pinT + DT : Math.max(0, this.pinT - 2 * DT);
    if (this.pinT > 1) this.lost = true;
    const ox = p.x, oy = p.y, oz = p.z;
    this._obstacles();
    if (this.ev.sink) return true;
    if (p.x !== ox || p.y !== oy || p.z !== oz) this._walls(true);
    this._bounds();
    return false;
  }
  // Contact avec la chaussée : adhérence, décollage, réception, revêtements à effet unique (rebond, inversion, ressort).
  _roadContact() {
    const dt = DT, p = this.pos, v = this.vel, ev = this.ev;
    const gs = this.gSign;
    const s = gs > 0 ? this.track.surfaceAt(p.x, p.y, p.z, this.surf, CAR.step, this.excl, this.time, this.hiddenDecos) : this.track.ceilingSurfaceAt(p.x, p.y, p.z, this.surf, CAR.step, this.excl);
    const gap = gs * (p.y - s.h);
    const vn = v.x * s.nx + v.y * s.ny + v.z * s.nz;
    const magnet = s.mod === "magnet";
    const launch = magnet ? Infinity : CAR.launch;
    const snap = magnet ? CAR.step : CAR.snap;
    if (!this.grounded) {
      const m = gs > 0 ? this.track.surfaceAt(p.x, p.y, p.z, this.surfM, CAR.magnetRange, this.excl, this.time, this.hiddenDecos) : this.track.ceilingSurfaceAt(p.x, p.y, p.z, this.surfM, CAR.magnetRange, this.excl);
      const mg = gs * (p.y - m.h);
      if (m.mod === "magnet" && mg > 0.02 && mg < CAR.magnetRange) {
        const a = CAR.magnetAcc * (1 - mg / CAR.magnetRange) * dt;
        v.x -= m.nx * a;
        v.y -= m.ny * a;
        v.z -= m.nz * a;
      }
    }
    const stick = vn < launch;
    if (this.grounded && gap < snap && gap > -CAR.step && stick) {
      p.y = s.h;
      const sp = this.speed;
      v.x -= s.nx * vn;
      v.y -= s.ny * vn;
      v.z -= s.nz * vn;
      const sp2 = this.speed;
      if (sp2 > 1e-4) {
        const k = sp / sp2;
        v.x *= k;
        v.y *= k;
        v.z *= k;
      }
      this._setGround(s);
    } else if (!this.grounded && gap <= 0.02 && gap > -CAR.step && vn <= 0.5) {
      p.y = s.h;
      if ((this.plateLock === "flip" || this.plateLock === "spring") && s.tile !== this.lockTile) this.plateLock = "";
      if (vn < 0) {
        v.x -= s.nx * vn;
        v.y -= s.ny * vn;
        v.z -= s.nz * vn;
        ev.land = -vn;
        const k = this._landing(s.nx, s.ny, s.nz);
        v.x *= k;
        v.y *= k;
        v.z *= k;
      }
      this.grounded = true;
      this._setGround(s);
    } else {
      if (this.grounded) this.tipNext = true;
      this.grounded = false;
    }
    if (this.grounded && this.surfMod === "bounce" && this.bounceCD <= 0) {
      const n = this.n;
      const vn2 = v.x * n.x + v.y * n.y + v.z * n.z;
      const add = Math.max(0, CAR.bounce * this.surfP - vn2);
      v.x += n.x * add;
      v.y += n.y * add;
      v.z += n.z * add;
      this.grounded = false;
      this.bounceCD = 0.4;
      ev.bounce = true;
    }
    if (this._flipNow) {
      this._flipNow = false;
      const n = this.n;
      v.x += n.x * CAR.flipKick;
      v.y += n.y * CAR.flipKick;
      v.z += n.z * CAR.flipKick;
      this.grounded = false;
      this.pitch = dasin(clamp(this.fwd.y, -1, 1));
      this.airTime = 0;
    }
    if (this._springNow) {
      this._springNow = false;
      const t = this.surfTile;
      if (t) {
        sampleLocal(t, this.surfLx, this.surfLz, S12);
        rotVec(t.r, S12.gx, S12.gz, W13);
        const k = (this._pct(t) - 100) / 100 * CAR.spring;
        const n = this.n;
        v.x += W13.x * k + n.x * CAR.springHop;
        v.y += n.y * CAR.springHop;
        v.z += W13.z * k + n.z * CAR.springHop;
        this.grounded = false;
        this.pitch = dasin(clamp(this.fwd.y, -1, 1));
        this.airTime = 0;
      }
    }
    if (gs < 0 && !this.grounded && p.y > this.skyY) this.lost = true;
    this._updateFwd();
  }
  // Nouvelle vitesse longitudinale : moteur, freins, résistances.
  // load : part du poids qui appuie les roues sur la route (1 au sol, 0 sur un mur vertical).
  // crawl : revêtement dont la résistance peut dépasser la poussée du moteur (ralentisseur à 100 % et plus : 14 m/s² contre 14 ; bateau hors de l'eau : 7 contre 4).
  // Avant 0.9.59 un véhicule qui s'y arrêtait ne repartait plus jamais, gaz à fond (0,1 m/s). Sous les gaz, il garde maintenant au moins CAR.crawlAccel jusqu'à
  // CAR.crawlSpeed : il traverse au pas. Au-dessus de cette vitesse, rien ne change (le ralentisseur freine toujours autant).
  _longitudinal(vf, inp, vmax, traction, extraDrag, dt, load = 1, crawl = false) {
    const K3 = this.k;
    const vf0 = vf;
    let a = 0;
    const thrust = K3.accel * traction;
    if (inp.throttle) {
      if (vf < -0.5) a += K3.brake * traction;
      else a += thrust;
    }
    if (inp.brake) {
      if (vf > 0.5) a -= (K3.brake + K3.brakeV * vf) * traction * (1 - CAR.driftBrake * this.driftT) * (1 - CAR.brakeCorner * Math.abs(this.steer) * smoothSpeed(vf));
      else if (!inp.throttle) {
        const x = Math.max(0, -vf) / CAR.reverseMax;
        a -= CAR.reverseAccel * traction * (1 - x);
      }
    }
    if (this.boost > 0) {
      const f = this.boostF;
      const vb = K3.maxSpeed + (CAR.boostSpeed - K3.maxSpeed) * f;
      const x = Math.max(0, vf) / vb;
      a += CAR.boostAccel * f * Math.max(0, 1 - x * x);
    }
    let res = CAR.roll * load + CAR.drag * vf * vf + extraDrag * load + thrust / vmax * Math.abs(vf);
    res += 4 * this.driftT * load;
    const dvr = res * dt;
    if (Math.abs(vf) <= dvr) vf = 0;
    else vf -= Math.sign(vf) * dvr;
    vf += a * dt;
    if (crawl && inp.throttle && vf0 > -0.5 && vf < CAR.crawlSpeed) {
      const up = Math.min(CAR.crawlSpeed, vf0 + CAR.crawlAccel * load * dt);
      if (vf < up) vf = up;
    }
    return vf;
  }
  // ---------------------------------------------------------------- Obstacles
  // ---------------------------------------------------------------- Rubans
  // Vol plané du deltaplane : portance perpendiculaire à la vitesse, traînée,
  // incidence pilotée (gaz = piquer, frein = cabrer), virage incliné au volant.
  _glide(inp, dt) {
    const v = this.vel, G = GLIDE;
    const hv = hypot2(v.x, v.z);
    const sp = Math.max(1e-3, hypot2(hv, v.y));
    const aoaT = inp.brake ? G.up : inp.throttle ? G.down : G.trim;
    this.aoa += (aoaT - this.aoa) * Math.min(1, dt * 3);
    let L4 = G.lift * sp * sp * Math.max(0, 0.6 + 4 * this.aoa);
    L4 = Math.min(L4, G.liftMaxG * this.g);
    if (this.v2) L4 *= altitudeK(this.pos.y);
    const D = G.drag * sp * sp + G.induced * L4;
    const dx = v.x / sp, dy = v.y / sp, dz = v.z / sp;
    const gu = this.gSign;
    let lx = -dx * dy * gu, ly = (1 - dy * dy) * gu, lz = -dz * dy * gu;
    const ll = hypot3(lx, ly, lz) || 1;
    lx /= ll;
    ly /= ll;
    lz /= ll;
    v.x += (L4 * lx - D * dx) * dt;
    v.y += (L4 * ly - D * dy - this.g * gu) * dt;
    v.z += (L4 * lz - D * dz) * dt;
    if (this.v2) {
      v.y += thermalLift(this.track.envSeed | 0, this.pos.x, this.pos.y, this.pos.z) * gu * dt;
      const P = this.params;
      if (P.windOn) {
        v.x += P.windX * dt;
        v.z += P.windZ * dt;
      }
      if (this.env && this.env.gust) {
        const w = this.env.gustAt(this.clock || 0);
        v.x += w.x * dt;
        v.z += w.z * dt;
      }
    }
    this.bankT = (this.bankT || 0) + (this.steer - (this.bankT || 0)) * Math.min(1, dt * G.turnRamp);
    const yr = this.bankT * G.turn * Math.min(1, hv / G.turnSpeed);
    const a = -yr * gu * dt, c = dcos(a), s = dsin(a);
    const vx = v.x * c + v.z * s, vz = v.z * c - v.x * s;
    v.x = vx;
    v.z = vz;
    this.yaw += a;
    this.omega = yr;
    const traj = datan2(v.y, Math.max(1e-3, hypot2(v.x, v.z)));
    this.glidePitch = traj + this.aoa;
  }
  // Anneaux turbo : traverser le disque donne une poussée.
  _rings() {
    const p = this.pos, q = this.prev;
    const tiles = this.track.tilesAt(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    for (const tile of tiles) {
      if (tile.t !== "ring" && !tile.tb) continue;
      if (this.excl !== this.broken && this.excl.has(tile)) continue;
      toLocal(tile, p.x, p.z, L12);
      toLocal(tile, q.x, q.z, L22);
      if (L12.lz * L22.lz > 0 || L12.lz === L22.lz) continue;
      const k = L22.lz / (L22.lz - L12.lz);
      const lx = L22.lx + (L12.lx - L22.lx) * k, y = q.y + (p.y - q.y) * k;
      const cy = tile.l * LEVEL_H + ROAD_TOP + RING_Y;
      if (hypot2(lx, y - cy) > RING_R) continue;
      this.boost = Math.max(this.boost, 1.3);
      this.boostF = Math.max(this.boost > 0 ? this.boostF : 0, 0.9);
      this.ev.ring = true;
      this.ev.boostHit = true;
    }
  }
  // Qualité de la réception : nez aligné avec la route et voiture dans l'axe de sa
  // trajectoire = aucune perte ; nez planté ou réception de travers = perte de vitesse.
  // Renvoie le facteur appliqué à la vitesse.
  _landing(nx, ny, nz) {
    if (this.airTime < 0.35) return 1;
    const v = this.vel;
    const c = dcos(this.pitch), sn = dsin(this.pitch);
    const fx = -dsin(this.yaw) * c, fy = sn, fz = -dcos(this.yaw) * c;
    const mis = Math.abs(dasin(clamp(fx * nx + fy * ny + fz * nz, -1, 1)));
    const hv = hypot2(v.x, v.z);
    let side = 0;
    if (hv > 4) {
      const hx = -dsin(this.yaw), hz = -dcos(this.yaw);
      side = dacos(clamp((v.x * hx + v.z * hz) / hv, -1, 1));
      if (side > Math.PI / 2) side = Math.PI - side;
    }
    const loss = clamp((mis - CAR.landOk) * 0.45, 0, 0.35) + clamp((side - 0.35) * 0.3, 0, 0.2);
    if (mis < 0.12 && side < 0.15 && this.airTime > 0.6) this.ev.landQ = "perfect";
    else if (loss > 0.12) this.ev.landQ = "bad";
    else this.ev.landQ = "ok";
    this.landQ = this.ev.landQ;
    this.pitchRate = 0;
    return 1 - loss;
  }
};
Object.assign(CarPhysics.prototype, wallMethods, obstacleMethods, ribbonMethods);

// js/raceLogic.js
var L3 = {
  lx: 0,
  lz: 0
};
function respawnGs(tile, phys) {
  if (tile.v) return -1;
  return phys.rib ? phys.gSign : 1;
}
var S3 = {};
var RaceLogic = class {
  constructor(track, opts2 = {}) {
    this.track = track;
    this.laps = Math.max(1, track.laps || 1);
    this.partial = !!opts2.partial;
    this.cps = track.tiles.filter((t) => cpKind(t));
    this.startTile = track.startTile;
    this.reset();
  }
  spawnPoint() {
    const t = this.startTile;
    if (!t) return {
      x: CELL / 2,
      y: 0.4,
      z: CELL / 2,
      yaw: 0
    };
    const c = tileCenter(t);
    const back = 4;
    const fx = [
      0,
      1,
      0,
      -1
    ][t.r], fz = [
      -1,
      0,
      1,
      0
    ][t.r];
    return {
      x: c.x - fx * back,
      y: baseY(t),
      z: c.z - fz * back,
      yaw: -t.r * Math.PI / 2,
      gs: t.v || this.track.flip0 ? -1 : 1
    };
  }
  reset() {
    if (this.ext) this.ext.reset();
    this.lastGround = null;
    this.collected = /* @__PURE__ */ new Set();
    this.splits = [];
    this.finished = false;
    this.steps = 0;
    this.lap = 1;
    this.respawn = {
      ...startState(this.track, this.spawnPoint()),
      snap: this._snap()
    };
    this.inFinish = false;
  }
  // État de course au passage d'un checkpoint : y revenir remet le chrono à ce temps.
  _snap() {
    const s = {
      steps: this.steps,
      splits: this.splits.length,
      collected: [
        ...this.collected
      ],
      lap: this.lap
    };
    if (this.ext) s.ext = this.ext.snapshot();
    return s;
  }
  // Retour au dernier checkpoint passé (touche R ou réapparition automatique) :
  // le chrono, les temps intermédiaires et le tour reviennent à ce moment-là.
  // keepClock (multijoueur) : le chronomètre NE revient PAS en arrière, il continue de tourner : le retour au
  // checkpoint coûte donc tout le temps perdu (pénalité). Les checkpoints, le tour et les temps intermédiaires
  // reviennent, eux, à l'état du checkpoint.
  rewind({ keepClock = false } = {}) {
    const s = this.respawn.snap;
    const r = this.respawn;
    this.lastGround = s && s.steps > 0 ? {
      x: r.x,
      y: r.y,
      z: r.z,
      yaw: r.yaw,
      gs: r.gs || 1,
      vehicle: r.vehicle || "car",
      vel: r.vel,
      fwd: r.fwd,
      steps: s.steps
    } : null;
    if (s) {
      if (!keepClock) this.steps = s.steps;
      this.splits.length = Math.min(this.splits.length, s.splits);
      this.collected = new Set(s.collected);
      this.lap = s.lap;
      if (this.ext && s.ext) this.ext.restore(s.ext);
    }
    this.finished = false;
    this.inFinish = false;
    return r;
  }
  // Point de réapparition d'un checkpoint aérien : la dernière route roulable traversée
  // (mémorisée par la course), sinon l'anneau lui-même au niveau de sa base.
  // Le point de retour est l'état d'UN instant (TECH-001) : la position du dernier sol, le véhicule ET la vitesse qu'avait la voiture à ce moment-là, avec le
  // chrono de ce moment (snap.steps, voir update). Avant, le véhicule était celui de l'anneau (une plaque entre les deux l'annulait aussitôt : retour en voiture,
  // chute… sans fin) et la voiture repartait à l'arrêt, souvent à quelques mètres du vide qu'elle venait de sauter : saut impossible, chute, retour… sans fin,
  // en voiture comme en deltaplane. Le reste de l'état est celui de tout (re)départ (place : rotation, glisse, turbo à zéro).
  _ringRespawn(tile, phys) {
    if (this.lastGround) {
      const g = this.lastGround;
      return {
        x: g.x,
        y: g.y,
        z: g.z,
        yaw: g.yaw,
        gs: g.gs || 1,
        vehicle: g.vehicle,
        vel: g.vel,
        fwd: g.fwd
      };
    }
    const c = tileCenter(tile), gs = tile.v ? -1 : 1, y = baseY(tile);
    if (!this.track.offroad) {
      const s = gs > 0 ? this.track.surfaceAt(c.x, y + 0.5, c.z, S3, 3, phys.excl, phys.time) : this.track.ceilingSurfaceAt(c.x, y - 0.5, c.z, S3, 3, phys.excl);
      if (s.type !== "road") return null;
    }
    return {
      x: c.x,
      y,
      z: c.z,
      yaw: phys.yaw,
      gs,
      vehicle: phys.vehicle
    };
  }
  get time() {
    return this.steps * DT;
  }
  // À appeler après chaque pas physique pendant la course.
  update(phys) {
    if (this.finished) return null;
    this.steps++;
    const p = phys.pos;
    if (phys.grounded && !phys.rib && phys.surfType === "road" && this.steps % 30 === 0) {
      this.lastGround = {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: phys.yaw,
        gs: phys.gSign,
        vehicle: phys.vehicle,
        vel: [
          phys.vel.x,
          phys.vel.y,
          phys.vel.z
        ],
        fwd: phys.fwdSpeed,
        steps: this.steps
      };
    }
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    let event = null;
    let onFinish = false;
    for (const tile of this.track.tilesAt(cx, cz)) {
      if (this.excluded && this.excluded.has(tile)) continue;
      const P = PIECES[tile.t];
      const ck = cpKind(tile);
      const sp = ck ? "checkpoint" : P.special;
      if (sp !== "checkpoint" && sp !== "finish") continue;
      const h = baseY(tile);
      if (ck === "ring") {
        if (this.collected.has(tile)) continue;
        toLocal(tile, p.x, p.z, L3);
        const lz1 = L3.lz, lx1 = L3.lx;
        toLocal(tile, phys.prev.x, phys.prev.z, L3);
        if (lz1 * L3.lz > 0 || lz1 === L3.lz) continue;
        const k = L3.lz / (L3.lz - lz1);
        const lx = L3.lx + (lx1 - L3.lx) * k, y = phys.prev.y + (p.y - phys.prev.y) * k;
        if (hypot2(lx, y - (h + RING_Y)) > RING_R + 0.5) continue;
        const gl = this.lastGround;
        const snap = this._snap();
        snap.pre = true;
        if (gl) snap.steps = gl.steps;
        const rr = this._ringRespawn(tile, phys);
        this.collected.add(tile);
        this.splits.push(this.steps);
        this.respawn = rr ? {
          ...rr,
          grav: phys.gravMul,
          snap
        } : {
          ...this.respawn,
          snap
        };
        event = {
          type: "checkpoint",
          index: this.splits.length,
          steps: this.steps
        };
        continue;
      }
      if (tile.v ? p.y > h + 1.5 || p.y < h - LEVEL_H * 1.5 : p.y < h - 1.5 || p.y > h + LEVEL_H * 1.5) continue;
      toLocal(tile, p.x, p.z, L3);
      sampleLocal(tile, L3.lx, L3.lz, S3);
      if (!S3.inFootprint || Math.abs(S3.d) > ROAD_HALF + 1.5) continue;
      if (sp === "checkpoint" && !this.collected.has(tile)) {
        this.collected.add(tile);
        this.splits.push(this.steps);
        let c = tileCenter(tile);
        if (P.kind === "area" && P.shape) {
          const g = areaCentroid(P);
          c = localToWorld(tile, g.x, g.z);
        }
        if (!P.special && P.kind === "arc") {
          const a = arcParams(P), ang = Math.PI * 1.25;
          c = localToWorld(tile, a.cx + a.R * dcos(ang), a.cz + a.R * dsin(ang));
        }
        let base = -tile.r * Math.PI / 2;
        if (!P.special && P.kind === "arc") base -= Math.PI / 4;
        let yaw = base;
        let da = phys.yaw - base;
        if (!Number.isFinite(da)) da = 0;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > Math.PI / 2) yaw = base + Math.PI;
        this.respawn = {
          x: c.x,
          y: h,
          z: c.z,
          yaw,
          vehicle: phys.vehicle,
          grav: phys.gravMul,
          gs: respawnGs(tile, phys),
          snap: this._snap()
        };
        event = {
          type: "checkpoint",
          index: this.splits.length,
          steps: this.steps
        };
      } else if (sp === "finish") {
        onFinish = true;
        if (this.inFinish) continue;
        if (this.partial || this.collected.size >= this.cps.length) {
          if (this.lap < this.laps && !this.partial) {
            this.lap++;
            this.collected.clear();
            this.splits.push(this.steps);
            let rx = p.x, rz = p.z;
            const lim = ROAD_HALF - 1.2;
            if (!this.track.offroad && Math.abs(L3.lx) > lim) {
              const w = localToWorld(tile, L3.lx > 0 ? lim : -lim, L3.lz);
              rx = w.x;
              rz = w.z;
            }
            this.respawn = {
              x: rx,
              y: h,
              z: rz,
              yaw: phys.yaw,
              vehicle: phys.vehicle,
              grav: phys.gravMul,
              gs: respawnGs(tile, phys),
              snap: this._snap()
            };
            event = {
              type: "lap",
              lap: this.lap,
              laps: this.laps,
              index: this.splits.length,
              steps: this.steps
            };
          } else {
            this.finished = true;
            event = {
              type: "finish",
              steps: this.steps
            };
          }
        } else {
          event = {
            type: "missing",
            remaining: this.cps.length - this.collected.size
          };
        }
      }
    }
    this.inFinish = onFinish;
    return event;
  }
};
function startState(track, sp) {
  const st = {
    ...sp,
    vehicle: track.veh0 || "car",
    grav: (track.g0 || 100) / 100
  };
  const v0 = (track.v0 || 0) / 3.6;
  if (v0 > 0) {
    st.vel = [
      -dsin(sp.yaw) * v0,
      0,
      -dcos(sp.yaw) * v0
    ];
    st.fwd = v0;
  }
  return st;
}
function placeState(phys, r) {
  phys.place(r.x, r.y, r.z, r.yaw, r.gs || 1, r.vehicle || "car");
  phys.gravMul = r.grav || 1;
  if (r.vel) {
    phys.vel.x = r.vel[0];
    phys.vel.y = r.vel[1];
    phys.vel.z = r.vel[2];
    phys.fwdSpeed = r.fwd || 0;
  }
}
function placeAtStart(phys, logic, sp = logic.spawnPoint()) {
  placeState(phys, startState(logic.track, sp));
}

// js/simulation.js
function placeAtRespawn(phys, r) {
  placeState(phys, r);
  phys.glassSafe = phys.surfMod === "glass" && phys.surfTile ? phys.surfTile : null;
}
var Simulation = class {
  // partial : test depuis le curseur (pas besoin des checkpoints). offTrackLimit : temps hors piste (s) avant la réapparition automatique.
  // Physics : autre classe de physique (0.35.0 : l'essai de la physique réaliste, physics/real.js, passé par la course ; jamais en ligne, au rejeu ni sur le serveur).
  constructor(track, { partial = false, offTrackLimit = OFF_TRACK_RESPAWN_S, Physics = CarPhysics } = {}) {
    this.track = track;
    this.phys = new Physics(track);
    this.logic = new RaceLogic(track, {
      partial
    });
    this.lgc = createLogic(track, this.phys, this.logic);
    if (this.lgc) this.logic.ext = this.lgc;
    this.offTrackLimit = offTrackLimit;
    this.groundT = 0;
    this.idle = 0;
    this.sank = false;
    this.lost = "";
  }
  // (Re)départ : règles remises à zéro, voiture au point de départ avec les paramètres du niveau. spawn : point de départ imposé
  // (test depuis le curseur de l'éditeur), qui sert aussi de point de retour.
  start(spawn = null) {
    const T = this.track;
    this.logic.reset();
    const sp = spawn || this.logic.spawnPoint();
    if (spawn) this.logic.respawn = startState(T, sp);
    placeAtStart(this.phys, this.logic, sp);
    this.groundT = 0;
    this.idle = 0;
    this.sank = false;
    this.lost = "";
    return sp;
  }
  // Retour au dernier checkpoint (touche R, hors piste, noyade). keepClock : le chrono continue de tourner (multijoueur).
  rewind({ keepClock = false } = {}) {
    const r = this.logic.rewind({
      keepClock
    });
    placeAtRespawn(this.phys, r);
    if (keepClock && this.lgc && r.snap && r.snap.ext) this.lgc.catchUp();
    this.groundT = 0;
    this.sank = false;
    this.lost = "";
    return r;
  }
  // Phase 1 d'un pas : horloge de la course puis physique.
  drive(inp) {
    this.phys.clock = this.logic.steps + (this.logic.finished ? this.idle++ : 0);
    this.phys.step(inp);
    this.sank = this.phys.ev.sink || this.phys.ev.invalid;
  }
  // Phase 2 d'un pas : règles de course puis suivi du hors-piste. Renvoie l'évènement de course (checkpoint, tour, arrivée...) ou null.
  score() {
    const before = this.logic.respawn;
    const ev = this.logic.update(this.phys);
    if (this.lgc) {
      this.lgc.onStep(ev);
      const r = this.logic.respawn;
      if (r !== before && r.snap && !r.snap.pre) {
        r.snap.ext = this.lgc.snapshot();
        r.grav = this.phys.gravMul;
      }
    }
    if (this.phys.offTrack) this.groundT += DT;
    else this.groundT = 0;
    const crossed = !!ev && ev.type === "finish";
    this.lost = crossed ? "" : this.sank ? "sink" : this.groundT > this.offTrackLimit ? "offTrack" : "";
    return ev;
  }
  step(inp) {
    this.drive(inp);
    return this.score();
  }
};

// js/autopilot.js
var AIR_NONE = 0;
var AIR_BRAKE = 1;
var AIR_GAS = 2;
var AIR_DAMP = 3;
var Autopilot = class {
  constructor(path, opts2 = {}) {
    this.path = path;
    this.idx = 0;
    this.latLimit = opts2.latLimit ?? CAR.latGrip * 0.62;
    this.brakeDecel = opts2.brakeDecel ?? 10;
    this.vCap = opts2.vCap ?? (path.pilot && path.pilot.vCap) ?? 52;
    this.steerMargin = opts2.steerMargin ?? 0.85;
    this.envGrip = 1;
    this.K = CAR;
    this.yawDamp = opts2.yawDamp ?? 0.25;
    this.lookK = opts2.lookK ?? 0.35;
    this.steerGain = opts2.steerGain ?? 3.6;
    this.lane = opts2.lane || null;
    this.laneRoomRaw = opts2.laneRoom || null;
    this.traffic = null;
    this.trafficSelf = -1;
    this._shift = 0;
    this._capV = Infinity;
    this.launch = Math.max(0, opts2.launch | 0);
    this._t = 0;
    const n = path.length;
    this.dist = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const a = path[i - 1], b = path[i];
      this.dist[i] = this.dist[i - 1] + hypot3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    this.radius = new Float32Array(n).fill(1e4);
    this.radiusGeo = new Float32Array(n).fill(1e4);
    for (let i = 1; i < n - 1; i++) {
      const a = path[Math.max(0, i - 2)], b = path[i], c = path[Math.min(n - 1, i + 2)];
      if (a[3] === 1 || b[3] === 1 || c[3] === 1) continue;
      const h1 = datan2(b[2] - a[2], b[0] - a[0]);
      const h2 = datan2(c[2] - b[2], c[0] - b[0]);
      let dh = h2 - h1;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const len = hypot2(b[0] - a[0], b[2] - a[2]) * 0.5 + hypot2(c[0] - b[0], c[2] - b[2]) * 0.5;
      if (Math.abs(dh) > 1e-3 && len > 0.5) {
        this.radiusGeo[i] = Math.max(2, len / Math.abs(dh));
        this.radius[i] = this.radiusGeo[i] * (b[3] === 2 ? 1.7 : 1);
      }
    }
    if (this.lane) this._prepLane();
  }
  // Part du couloir permise en chaque point (0 à 1) : 0 sur un ruban et à moins de LANE_RIB m de lui, réduite dans un virage serré (rayon < 40 m) et au-dessus du
  // vide (un saut : deux points éloignés en hauteur de plus de 1,5 m par mètre parcouru, ou un trou de plus de 30 m entre deux points).
  _prepLane() {
    const path = this.path, n = path.length, d = this.dist, LANE_RIB = 45;
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const q = path[i];
      let k = q[3] === 1 ? 0 : Math.min(1, Math.max(0, (this.radiusGeo[i] - 30) / 60));
      if (i > 0) {
        const a = path[i - 1], h = hypot2(q[0] - a[0], q[2] - a[2]);
        if (h > 30 || Math.abs(q[1] - a[1]) > 1.5 * Math.max(1, h)) k = 0;
      }
      raw[i] = k;
    }
    const slope = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const a = path[i - 1], q = path[i], h = hypot2(q[0] - a[0], q[2] - a[2]);
      slope[i] = h > 0.3 ? datan2(q[1] - a[1], h) : slope[i - 1];
    }
    for (let i = 1, j = 1; i < n; i++) {
      while (j < n - 1 && d[j] - d[i] < 15) j++;
      if (slope[i] - slope[j] > 0.06) {
        for (let k = i; k >= 0 && d[i] - d[k] <= 40; k--) raw[k] = 0;
        for (let k = i; k < n && d[k] - d[i] <= 120; k++) raw[k] = 0;
      }
    }
    const out = new Float32Array(n);
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      while (d[i] - d[lo] > LANE_RIB) lo++;
      while (hi < n - 1 && d[hi + 1] - d[i] <= LANE_RIB) hi++;
      let m = 1;
      for (let j = lo; j <= hi; j++) if (raw[j] < m) {
        const w = Math.abs(d[j] - d[i]) / LANE_RIB;
        m = Math.min(m, raw[j] + (1 - raw[j]) * w);
      }
      out[i] = m;
    }
    this.laneK = out;
    if (this.laneRoomRaw) {
      const LANE_SLOPE = 0.12, R2 = this.laneRoomRaw, rl = new Float32Array(n), rr = new Float32Array(n);
      for (const [src, dst] of [
        [
          R2.left,
          rl
        ],
        [
          R2.right,
          rr
        ]
      ]) {
        for (let i = 0; i < n; i++) dst[i] = src[i] || 0;
        for (let i = 1; i < n; i++) dst[i] = Math.min(dst[i], dst[i - 1] + (d[i] - d[i - 1]) * LANE_SLOPE);
        for (let i = n - 2; i >= 0; i--) dst[i] = Math.min(dst[i], dst[i + 1] + (d[i + 1] - d[i]) * LANE_SLOPE);
      }
      this.roomL = rl;
      this.roomR = rr;
    }
    const R = this.laneRoomRaw, calm = new Float32Array(n);
    for (let i = n - 1, j = n - 1; i >= 0; i--) {
      while (j > i && d[j] - d[i] > 80) j--;
      let m = 1;
      for (let k = i; k <= j; k++) {
        const v = R && !(R.left[k] > 0 || R.right[k] > 0) ? 0 : out[k];
        if (v < m) m = v;
      }
      calm[i] = m;
    }
    this.calmAhead = calm;
  }
  // Décalage latéral visé (m, + = à droite) au point k du tracé.
  _laneAt(k) {
    const L4 = this.lane, d = this.dist[k];
    const blend = Math.min(1, d / Math.max(1, L4.start || 150));
    const own = (L4.to || 0) + (L4.amp || 0) * dsin(d / Math.max(20, L4.len || 200) * 2 * Math.PI + (L4.phase || 0));
    if (this._laneOffUntil != null && d < this._laneOffUntil) return 0;
    const off = ((L4.base || 0) * (1 - blend) + own * blend) * this.laneK[k];
    return this.roomR ? Math.max(-this.roomL[k], Math.min(this.roomR[k], off)) : off;
  }
  // Évitement (0.34.0) : off = décalage voulu (couloir) au point visé j ; renvoie le décalage à viser compte tenu des autres bots. Une voiture devant, sur ma ligne et
  // que je rattrape : je la double du côté où je suis déjà (sinon l'autre), si la route y a la place (roomL / roomR) ; sinon je la suis (vitesse plafonnée, _capV).
  // Le changement de ligne est progressif (SHIFT_STEP m par pas). Seulement + − × ÷ et sqrt (dmath) : le même résultat sur toutes les machines.
  _avoid(phys, off, j) {
    const T = this.traffic, SHIFT_STEP = 0.05, GAP = 3;
    let want = off;
    if (T && T.length > 1) {
      const path = this.path, i = this.idx, n = path.length, a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], q = path[i];
      const tx = b[0] - a[0], tz = b[2] - a[2], tl = hypot2(tx, tz);
      if (tl > 0.1) {
        const ux = tx / tl, uz = tz / tl, rx = -uz, rz = ux, p = phys.pos, v = phys.vel;
        const mySp = v.x * ux + v.z * uz, kj = this.laneK[j], roomL = this.roomL ? this.roomL[j] * kj : 0, roomR = this.roomR ? this.roomR[j] * kj : 0;
        for (let k = 0; k < T.length; k++) {
          const o = T[k];
          if (k === this.trafficSelf || o.done || Math.abs(o.y - p.y) > 2.5) continue;
          const along = (o.x - p.x) * ux + (o.z - p.z) * uz, oSp = o.vx * ux + o.vz * uz;
          if (along < -4 || along > 10 + Math.max(0, mySp - oSp) * 1.2) continue;
          const lat = (o.x - q[0]) * rx + (o.z - q[2]) * rz;
          if (Math.abs(lat - want) >= GAP - 0.1) continue;
          const left = lat - GAP, right = lat + GAP, okL = left >= -roomL, okR = right <= roomR;
          const goL = want <= lat;
          if (goL ? okL : okR) want = goL ? left : right;
          else if (goL ? okR : okL) want = goL ? right : left;
        }
      }
    }
    const d = want - off - this._shift;
    this._shift += d > SHIFT_STEP ? SHIFT_STEP : d < -SHIFT_STEP ? -SHIFT_STEP : d;
    return off + this._shift * this.laneK[j];
  }
  // Hauteur du chemin le plus proche plus loin devant (approximation du sol d'arrivée).
  _groundBelow(y) {
    let best = -Infinity;
    for (let k = this.idx; k < Math.min(this.path.length, this.idx + 60); k++) {
      const q = this.path[k];
      if (q[1] <= y + 0.5 && q[1] > best) best = q[1];
    }
    return best === -Infinity ? y : best;
  }
  // Pente (rad) du chemin à une distance donnée.
  _pathSlopeAt(d) {
    const path = this.path, n = path.length;
    let k = this.idx;
    while (k < n - 2 && this.dist[k] < d) k++;
    const a = path[Math.max(0, k - 2)], b = path[Math.min(n - 1, k + 2)];
    const h = hypot2(b[0] - a[0], b[2] - a[2]);
    return h > 0.5 ? datan2(b[1] - a[1], h) : 0;
  }
  // En l'air (PHYS_VER 37) : le pilote cherche où il retombe (sa trajectoire balistique contre le chemin devant) et son assiette à ce moment-là si la rotation
  // continue ; si elle l'amènerait au-delà de la pente de la réception (plus piqué en tournant vers le bas, plus cabré en tournant vers le haut), il freine.
  // Il relâche dès que la rotation restante l'y amène : le frein n'agit que sur la rotation, pas sur la vitesse. En gravité inversée : rien (pas de plafond prévu).
  _airControl(phys) {
    if (phys.gSign < 0 || phys.vehicle === "glider") return AIR_NONE;
    const p = phys.pos, v = phys.vel, path = this.path, n = path.length, hv = hypot2(v.x, v.z);
    if (hv < 2) return AIR_NONE;
    const ux = v.x / hv, uz = v.z / hv, g = phys.g;
    for (let k = this.idx; k < n && k < this.idx + 240; k++) {
      const q = path[k], d = (q[0] - p.x) * ux + (q[2] - p.z) * uz;
      if (d <= 1) continue;
      const t = d / hv;
      if (p.y + v.y * t - 0.5 * g * t * t > q[1] + 0.3) continue;
      const a = path[Math.max(0, k - 2)], b = path[Math.min(n - 1, k + 2)], h = hypot2(b[0] - a[0], b[2] - a[2]);
      const slope = h > 0.5 ? datan2(b[1] - a[1], h) : 0;
      if (phys.airTime + t < 0.35) return AIR_NONE;
      const pr = phys.pitchRate, kS = CAR.airSpin;
      const err = phys.pitch + pr * (1 - dexp(-kS * t)) / kS - slope;
      const tol = Math.abs(phys.omega) > 0.1 ? CAR.landOk * 0.8 : 0.03;
      if (Math.abs(err) > tol && err * pr > 0) return AIR_DAMP;
      return AIR_NONE;
    }
    return AIR_NONE;
  }
  // Point de reprise (départ, réapparition) : le point du tracé le plus proche, cherché sur TOUT le tracé (0.9.67 : avant, les 400 premiers points seulement ;
  // sur un circuit long, un checkpoint au-delà se raccrochait au premier passage voisin et le pilote faisait demi-tour), parmi ceux orientés dans le sens
  // de la voiture (un tronçon voisin parcouru dans l'autre sens n'est pas un point de reprise).
  reset(phys) {
    this.idx = 0;
    if (!phys) return;
    const p = phys.pos, path = this.path, fx = -dsin(phys.yaw), fz = -dcos(phys.yaw);
    let best = 0, bd = Infinity;
    for (let i = 0; i < path.length; i++) {
      const q = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const dx = q[0] - p.x, dz = q[2] - p.z, dy = (q[1] - p.y) * 3;
      const d = dx * dx + dz * dz + dy * dy;
      if (d >= bd) continue;
      const tx = b[0] - a[0], tz = b[2] - a[2];
      if (tx * fx + tz * fz < 0 && d > 25) continue;
      bd = d;
      best = i;
    }
    this.idx = best;
  }
  _progress(phys, range = 40) {
    const p = phys.pos, path = this.path;
    let best = this.idx, bd = Infinity;
    const end = Math.min(path.length - 1, this.idx + range);
    for (let i = this.idx; i <= end; i++) {
      const q = path[i];
      const dx = q[0] - p.x, dz = q[2] - p.z, dy = (q[1] - p.y) * 3;
      const d = dx * dx + dz * dz + dy * dy;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    this.idx = best;
  }
  // En gravité inversée (au plafond), la droite du pilote est la gauche du monde et
  // « nez en haut » vise le bas : on traduit les commandes calculées en repère monde.
  control(phys) {
    if (this._t < this.launch) {
      this._t++;
      return {
        throttle: false,
        brake: false,
        steer: 0,
        drift: false
      };
    }
    const c = this._control(phys);
    if (phys.rib) {
    } else if (phys.gSign < 0) c.steer = -c.steer;
    const reverseActive = phys.rib ? phys.rib.tile.s === "reverse" : phys.grounded && phys.surfMod === "reverse";
    if (reverseActive) c.steer = -c.steer;
    return c;
  }
  // Vitesse cible selon les courbes à venir (adhérence, et angle de braquage permis à cette vitesse : PHYS_VER 36).
  _vTarget(v) {
    const path = this.path;
    let vTarget = this.vCap;
    const horizon = 15 + v * v / (2 * this.brakeDecel);
    for (let k = this.idx; k < path.length && this.dist[k] - this.dist[this.idx] < horizon; k++) {
      const vMax = Math.min(Math.sqrt(this.latLimit * this.radius[k]), steerLimitSpeed(this.K, this.radiusGeo[k], this.envGrip) * this.steerMargin);
      const dd = this.dist[k] - this.dist[this.idx];
      const allowed2 = Math.sqrt(vMax * vMax + 2 * this.brakeDecel * dd);
      if (allowed2 < vTarget) vTarget = allowed2;
    }
    return vTarget;
  }
  _control(phys) {
    this._progress(phys);
    this.envGrip = phys.envGrip ?? 1;
    this.K = phys.k || CAR;
    if (phys.rib) {
      const R = phys.rib;
      const d2 = R.dir * R.dl;
      const vs = Math.max(8, Math.abs(R.vs));
      const wl = this.path.wallLine && R.sag ? this.path.wallLine[this.idx] || 0 : 0;
      const tgt = wl ? wl * Math.sign(R.sag) * phys.gSign : 0;
      const psiDes = dasin(Math.max(-0.5, Math.min(0.5, -(wl ? 1.8 : 1.2) * (d2 - tgt) / vs)));
      const travel = isSideTile(R.tile) && Math.abs(R.vs) > 5 ? datan2(R.vd, Math.abs(R.vs)) : R.psi;
      const K3 = this.K, L4 = K3.a + K3.b, vAbs = Math.abs(R.vs);
      const dMax = Math.min(K3.steerMax, K3.steerC * this.envGrip * dpow(Math.max(1, vAbs), -K3.steerN));
      const ff = rolledRibbon(R.tile) ? datan(L4 * (R.dir * (R.kg || 0) + (R.sag || 0) / Math.max(8, vAbs))) / Math.max(1e-3, dMax) : 0;
      const st2 = ff + (psiDes - travel) * 6 - phys.omega * 0.35;
      const vT = rolledRibbon(R.tile) ? this.vCap : this._vTarget(Math.abs(R.vs));
      return {
        throttle: Math.abs(R.vs) < Math.min(this.vCap, vT - 0.5),
        brake: Math.abs(R.vs) > vT + 6,
        steer: Math.max(-1, Math.min(1, st2)),
        drift: false
      };
    }
    const path = this.path, p = phys.pos;
    if (!phys.grounded && phys.vehicle === "glider") {
      let j2 = this.idx;
      while (j2 < path.length - 1 && this.dist[j2] - this.dist[this.idx] < 30) j2++;
      const tq2 = path[j2];
      const fx2 = -dsin(phys.yaw), fz2 = -dcos(phys.yaw);
      const tx2 = tq2[0] - p.x, tz2 = tq2[2] - p.z;
      const ang2 = datan2(fx2 * tz2 - fz2 * tx2, fx2 * tx2 + fz2 * tz2);
      const hv = Math.max(8, hypot2(phys.vel.x, phys.vel.z));
      const wantVy = (tq2[1] + 3 - p.y) / (Math.max(10, hypot2(tx2, tz2)) / hv);
      let landK = -1;
      for (let k = this.idx + 1; k < path.length && k < this.idx + 80; k++) {
        if (hypot2(path[k][0] - path[k - 1][0], path[k][2] - path[k - 1][2]) > 30) {
          landK = k;
          break;
        }
      }
      let low, high;
      if (landK > 0 && landK > j2) {
        const rest = hypot2(path[landK][0] - p.x, path[landK][2] - p.z);
        const want = path[landK][1] + 3 + rest / 9;
        low = p.y < want;
        high = p.y > want + 4;
      } else {
        low = phys.vel.y < wantVy + 2;
        high = phys.vel.y > wantVy + 6;
      }
      const dive = phys.speed < 24 || high && phys.speed < 42;
      const pull = !dive && (low || phys.speed > 56);
      return {
        throttle: dive,
        brake: pull,
        steer: Math.max(-1, Math.min(1, ang2 * 2.2)),
        drift: false
      };
    }
    if (!phys.grounded) {
      const a = this._airControl(phys);
      return {
        throttle: a === AIR_GAS || a === AIR_DAMP,
        brake: a === AIR_BRAKE || a === AIR_DAMP,
        steer: 0,
        drift: false
      };
    }
    const v = Math.max(0, phys.fwdSpeed);
    const look = 8 + v * this.lookK;
    let j = this.idx;
    while (j < path.length - 1 && this.dist[j] - this.dist[this.idx] < look && path[j + 1][3] !== 1) j++;
    if (path[j + 1] && path[j + 1][3] === 1 && j === this.idx) j++;
    let tq = path[j];
    const short = look - (this.dist[j] - this.dist[this.idx]);
    if (short > 2 && j > 0 && path[j + 1] && path[j + 1][3] === 1) {
      const a = path[j - 1], ex = tq[0] - a[0], ez = tq[2] - a[2], el = hypot2(ex, ez);
      if (el > 0.1) tq = [
        tq[0] + ex / el * short,
        tq[1],
        tq[2] + ez / el * short
      ];
    }
    this._capV = Infinity;
    if (this.lane && short <= 2) {
      const off = this._avoid(phys, this._laneAt(j), j), a = path[Math.max(0, j - 1)], b = path[Math.min(path.length - 1, j + 1)], ex = b[0] - a[0], ez = b[2] - a[2], el = hypot2(ex, ez);
      if (off && el > 0.1) tq = [
        tq[0] - ez / el * off,
        tq[1],
        tq[2] + ex / el * off
      ];
    }
    const fx = -dsin(phys.yaw), fz = -dcos(phys.yaw);
    const tx = tq[0] - p.x, tz = tq[2] - p.z;
    const cross = fx * tz - fz * tx;
    const dot = fx * tx + fz * tz;
    const ang = datan2(cross, dot);
    const steer = Math.max(-1, Math.min(1, ang * this.steerGain - (phys.omega || 0) * this.yawDamp));
    const vTarget = Math.min(this._vTarget(v), this._capV);
    if (this.lane) {
      this._slowT = v < 6 && vTarget > 15 ? (this._slowT || 0) + 1 : 0;
      if (this._slowT > 60) {
        this._laneOffUntil = this.dist[this.idx] + 150;
        this._slowT = 0;
      }
    }
    const throttle = v < vTarget - 0.5;
    const brake = v > vTarget + 2.5;
    let st = steer;
    if (brake && Math.abs(st) > 0.45) st = Math.sign(st) * 0.45;
    return {
      throttle,
      brake,
      steer: st,
      drift: false
    };
  }
};

// js/daily.js
function dayKey(d = /* @__PURE__ */ new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}
function rng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
var BLOCKS = [
  [
    "S",
    5,
    0
  ],
  [
    "S2",
    5,
    0
  ],
  [
    "S3",
    2,
    0
  ],
  [
    "R",
    5,
    0
  ],
  [
    "L",
    5,
    0
  ],
  [
    "RR",
    3,
    0
  ],
  [
    "LL",
    3,
    0
  ],
  [
    "BR",
    1.2,
    0
  ],
  [
    "BL",
    1.2,
    0
  ],
  [
    "S.b",
    2.5,
    0
  ],
  [
    "S2.i",
    0.8,
    0
  ],
  [
    "S.d",
    0.6,
    0
  ],
  [
    "S.s",
    0.5,
    0
  ],
  [
    "S2.t",
    0.7,
    0
  ],
  [
    "S2.p",
    0.4,
    0
  ],
  [
    "S2.v",
    0.3,
    0
  ],
  [
    "U S",
    1.6,
    1
  ],
  [
    "D S",
    1.6,
    -1,
    1
  ],
  [
    "GU2 S",
    0.8,
    1
  ],
  [
    "GD2 S",
    0.8,
    -1,
    1
  ],
  [
    "S2 UU G2 DD S",
    1.2,
    0
  ],
  [
    "S UU GR2 DD S",
    0.6,
    0
  ],
  [
    "O S",
    0.9,
    0
  ],
  [
    "OL S",
    0.9,
    0
  ],
  [
    "CK S",
    0.5,
    0
  ],
  [
    "CKL S",
    0.5,
    0
  ],
  [
    "TB S",
    0.4,
    0
  ],
  [
    "TI TM2 TO S",
    0.5,
    0
  ],
  [
    "Y2.b S",
    0.7,
    0
  ],
  [
    "S.o S2 R S2 S.o",
    0.4,
    0
  ]
];
function pick(r, list) {
  const tot = list.reduce((a, b) => a + b[1], 0);
  let x = r() * tot;
  for (const b of list) {
    x -= b[1];
    if (x <= 0) return b;
  }
  return list[list.length - 1];
}
function tryBuild(tokens, decor) {
  try {
    return scriptTrack("D\xE9fi du jour", tokens.join(" "), {
      decor
    });
  } catch {
    return null;
  }
}
function botTime(track, latK = 0.8) {
  const sim = new Simulation(track, {
    offTrackLimit: 0.3
  });
  sim.start();
  const bot = new Autopilot(track.path, {
    latLimit: CAR.latGrip * latK,
    brakeDecel: 36
  });
  bot.reset(sim.phys);
  for (let i = 0; i < 120 * 120; i++) {
    const ev = sim.step(bot.control(sim.phys));
    if (ev && ev.type === "finish") return sim.logic.time;
    if (sim.lost) return null;
  }
  return null;
}
var cache3 = /* @__PURE__ */ new Map();
function dailyChallenge(day = dayKey()) {
  if (cache3.has(day)) return cache3.get(day);
  const decors = DAILY_DECORS;
  for (let attempt = 0; attempt < 40; attempt++) {
    const r = rng(day + "#" + attempt);
    const decor = decors[Math.floor(r() * decors.length)];
    const tokens = [
      "start",
      "S2"
    ];
    let level = 0, sinceCp = 0, cps = 0;
    const target = 22 + Math.floor(r() * 8);
    let fails = 0;
    while (tokens.length < target && fails < 60) {
      const ok = BLOCKS.filter((b2) => (b2[3] || 0) <= level);
      const b = pick(r, ok);
      let tok = b[0];
      if (sinceCp >= 6 && cps < 3) tok = (r() < 0.3 ? r() < 0.5 ? "KR" : "KL" : "C") + " " + tok;
      const next = [
        ...tokens,
        tok
      ];
      if (tryBuild([
        ...next,
        "S",
        "finish"
      ], decor)) {
        tokens.push(tok);
        level += b[2];
        if (tok.startsWith("C ") || tok.startsWith("KR") || tok.startsWith("KL")) {
          sinceCp = 0;
          cps++;
        } else sinceCp++;
      } else fails++;
    }
    while (level > 0) {
      const t2 = [
        ...tokens,
        "D S"
      ];
      if (!tryBuild([
        ...t2,
        "finish"
      ], decor)) break;
      tokens.push("D S");
      level--;
    }
    const track = tryBuild([
      ...tokens,
      "S",
      "finish"
    ], decor);
    if (!track || track.tiles.length < 32) continue;
    const t80 = botTime(track, 0.8);
    if (t80 == null) continue;
    const t100 = botTime(track, 1) || t80 * 0.97;
    const r1 = (x) => Math.round(x * 10) / 10;
    const medals = {
      cristal: Math.floor(Math.min(t100, t80) * 0.97 * 10) / 10,
      or: r1(t80),
      argent: r1(t80 * 1.15),
      bronze: r1(t80 * 1.35)
    };
    track.name = `D\xE9fi du ${day.split("-").reverse().join("/")}`;
    const out = {
      day,
      track,
      medals,
      key: "daily-" + day,
      script: tokens.join(" ")
    };
    cache3.set(day, out);
    return out;
  }
  return null;
}

// js/pace.js
var BASE_V_CAP = 52;
var BASE_STEER_MARGIN = 0.85;
var PACE_MIN = 0.3;
var PACE_MAX = 1.6;
function paceOptions(pace, path, latLimit) {
  const p = Math.max(PACE_MIN, Math.min(PACE_MAX, +pace || 1));
  const base = path && path.pilot && path.pilot.vCap || BASE_V_CAP;
  return {
    latLimit: latLimit * p,
    steerMargin: BASE_STEER_MARGIN * p,
    vCap: base * (p < 1 ? 0.5 + 0.5 * p : p)
  };
}

// js/ghostFormat.js
var GHOST_EVERY = 4;
var GHOST_STRIDE = 7;
var GHOST_VEHICLES = [
  "car",
  "moto",
  "boat",
  "glider"
];
function poseQuat(p, out = [
  0,
  0,
  0,
  1
]) {
  let ux = p.n.x, uy = p.n.y, uz = p.n.z;
  if (!p.grounded) {
    ux = 0;
    uy = 1;
    uz = 0;
  }
  let fx = p.fwd.x, fy = p.fwd.y, fz = p.fwd.z;
  const d = fx * ux + fy * uy + fz * uz;
  fx -= ux * d;
  fy -= uy * d;
  fz -= uz * d;
  if (fx * fx + fy * fy + fz * fz < 1e-6) {
    fx = -dsin(p.yaw);
    fy = 0;
    fz = -dcos(p.yaw);
  }
  let l = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
  fx /= l;
  fy /= l;
  fz /= l;
  let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux;
  l = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
  rx /= l;
  ry /= l;
  rz /= l;
  const m11 = rx, m12 = ux, m13 = -fx, m21 = ry, m22 = uy, m23 = -fy, m31 = rz, m32 = uz, m33 = -fz;
  const tr = m11 + m22 + m33;
  let x, y, z, w;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    w = 0.25 / s;
    x = (m32 - m23) * s;
    y = (m13 - m31) * s;
    z = (m21 - m12) * s;
  } else if (m11 > m22 && m11 > m33) {
    const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
    w = (m32 - m23) / s;
    x = 0.25 * s;
    y = (m12 + m21) / s;
    z = (m13 + m31) / s;
  } else if (m22 > m33) {
    const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
    w = (m13 - m31) / s;
    x = (m12 + m21) / s;
    y = 0.25 * s;
    z = (m23 + m32) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
    w = (m21 - m12) / s;
    x = (m13 + m31) / s;
    y = (m23 + m32) / s;
    z = 0.25 * s;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  out[3] = w;
  return out;
}
function encodeFloats(arr) {
  if (!ArrayBuffer.isView(arr)) return "";
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let bin = "";
  const CH = 32768;
  for (let i = 0; i < bytes.length; i += CH) {
    const slice = bytes.subarray(i, Math.min(i + CH, bytes.length));
    bin += String.fromCharCode.apply(null, slice);
  }
  return btoa(bin);
}

// js/replay.js
function decodeInputs(b64) {
  const bin = atob(b64);
  const steer = [], flags = [];
  let total = 0;
  for (let i = 0; i + 2 < bin.length; i += 3) total += bin.charCodeAt(i);
  if (total > MAX_RUN_STEPS) throw new Error("Enregistrement trop long.");
  for (let i = 0; i + 2 < bin.length; i += 3) {
    const n = bin.charCodeAt(i), s = bin.charCodeAt(i + 1) << 24 >> 24, f = bin.charCodeAt(i + 2);
    for (let k = 0; k < n; k++) {
      steer.push(s);
      flags.push(f);
    }
  }
  return {
    steer,
    flags,
    length: steer.length
  };
}
function inputAt(rep, k) {
  if (!rep || k >= rep.length) return {
    steer: 0,
    throttle: false,
    brake: true,
    drift: false,
    respawn: false
  };
  const f = rep.flags[k];
  return {
    steer: rep.steer[k] / 100,
    throttle: !!(f & 1),
    brake: !!(f & 2),
    drift: false,
    respawn: !!(f & 4)
  };
}
var HIST_STRIDE = 17;
var VEH_IDS = [
  "car",
  "moto",
  "boat",
  "glider"
];
var GhostRunner = class {
  // ghost : enregistre aussi le fantôme (une pose tous les GHOST_EVERY pas, comme la course en direct) : c'est ce que la fonction serveur range avec un record.
  // pace : rythme du pilote automatique (js/pace.js) ; absent, le pilote est celui d'avant (le fantôme or, à l'identique).
  // spawnAt(logic) : place de départ imposée (bot du multijoueur sur la grille : net/bots.js) ; absent, le départ du circuit, comme avant.
  // driver : réglages du pilote ajoutés à ceux du rythme (bots du multijoueur : couloir latéral, style ; net/bots.js) ; absent, le pilote d'avant.
  constructor(track, { inputs = null, bot = false, latK = 0.8, ghost = false, pace = null, spawnAt = null, driver = null } = {}) {
    this.spawnAt = spawnAt;
    this.gRec = ghost ? [] : null;
    this.gVeh = [];
    this._q = [
      0,
      0,
      0,
      1
    ];
    this.sim = new Simulation(track);
    this.phys = this.sim.phys;
    this.logic = this.sim.logic;
    this.rep = inputs ? decodeInputs(inputs) : null;
    this.bot = bot && track.path ? new Autopilot(track.path, {
      ...pace == null ? {
        latLimit: 56 * latK
      } : paceOptions(pace, track.path, 56 * latK),
      ...driver || {}
    }) : null;
    this.hist = new Float32Array(HIST_STRIDE * 1024);
    this.reset();
  }
  reset() {
    if (this.spawnAt) {
      this.logic.reset();
      this.sim.start(this.spawnAt(this.logic));
      this.logic.respawn.snap = this.logic._snap();
    } else this.sim.start();
    if (this.bot) this.bot.reset(this.phys);
    this.k = 0;
    this.done = false;
    this._record(0);
  }
  step() {
    if (this.done) return;
    const inp = this.bot ? this.bot.control(this.phys) : inputAt(this.rep, this.k);
    if (inp.respawn) {
      this.sim.rewind();
      this._gTrim();
    }
    const ev = this.sim.step(inp);
    if (this.gRec) this._gSample();
    if (this.sim.lost) {
      this.sim.rewind();
      this._gTrim();
    }
    if (ev && ev.type === "finish") this.done = true;
    if (this.rep && this.k >= this.rep.length + 240) this.done = true;
    this.k++;
    this._record(this.k);
  }
  // Fantôme enregistré (comme RaceSession) : un échantillon quand le chrono tombe sur un multiple de GHOST_EVERY ; un retour au checkpoint efface ce qui suit le checkpoint.
  _gSample() {
    const steps = this.logic.steps;
    if (steps % GHOST_EVERY !== 0) return;
    const p = this.phys, q = poseQuat(p, this._q);
    const vid = GHOST_VEHICLES.indexOf(p.vehicle), last = this.gVeh.length ? this.gVeh[this.gVeh.length - 1][1] : 0;
    if (vid !== last) this.gVeh.push([
      this.gRec.length / GHOST_STRIDE,
      vid
    ]);
    this.gRec.push(p.pos.x, p.pos.y, p.pos.z, q[0], q[1], q[2], q[3]);
  }
  _gTrim() {
    if (!this.gRec) return;
    this.gRec.length = Math.min(this.gRec.length, Math.floor(this.logic.steps / GHOST_EVERY) * GHOST_STRIDE);
    while (this.gVeh.length && this.gVeh[this.gVeh.length - 1][0] >= this.gRec.length / GHOST_STRIDE) this.gVeh.pop();
  }
  // Le fantôme enregistré : { data: Float32Array, veh } (nécessite l'option ghost).
  ghostResult() {
    return {
      data: new Float32Array(this.gRec),
      veh: this.gVeh.map((c) => c.slice())
    };
  }
  // Avance jusqu'au pas k (les lignes de l'historique jusque-là existent) ; renvoie false si le fantôme a terminé avant.
  seek(k) {
    while (this.k < k && !this.done) this.step();
    return k <= this.k;
  }
  _record(k) {
    if ((k + 1) * HIST_STRIDE > this.hist.length) {
      const h2 = new Float32Array(this.hist.length * 2);
      h2.set(this.hist);
      this.hist = h2;
    }
    const p = this.phys, h = this.hist, o = k * HIST_STRIDE;
    h[o] = p.pos.x;
    h[o + 1] = p.pos.y;
    h[o + 2] = p.pos.z;
    h[o + 3] = p.prev.x;
    h[o + 4] = p.prev.y;
    h[o + 5] = p.prev.z;
    h[o + 6] = p.n.x;
    h[o + 7] = p.n.y;
    h[o + 8] = p.n.z;
    h[o + 9] = p.fwd.x;
    h[o + 10] = p.fwd.y;
    h[o + 11] = p.fwd.z;
    h[o + 12] = p.yaw;
    h[o + 13] = p.grounded ? 1 : 0;
    h[o + 14] = VEH_IDS.indexOf(p.vehicle);
    h[o + 15] = this.done ? 1 : 0;
    h[o + 16] = 0;
  }
  // Ce qu'il faut pour dessiner la voiture après k pas (out : pos, prev, n, fwd, yaw, grounded, vehicle, done). Avance le fantôme si besoin.
  poseAt(k, out) {
    this.seek(k);
    const i = Math.min(k, this.k), h = this.hist, o = i * HIST_STRIDE;
    out.pos.x = h[o];
    out.pos.y = h[o + 1];
    out.pos.z = h[o + 2];
    out.prev.x = h[o + 3];
    out.prev.y = h[o + 4];
    out.prev.z = h[o + 5];
    out.n.x = h[o + 6];
    out.n.y = h[o + 7];
    out.n.z = h[o + 8];
    out.fwd.x = h[o + 9];
    out.fwd.y = h[o + 10];
    out.fwd.z = h[o + 11];
    out.yaw = h[o + 12];
    out.grounded = h[o + 13] === 1;
    out.vehicle = VEH_IDS[h[o + 14]] || "car";
    out.done = k > this.k || h[o + 15] === 1;
    return out;
  }
};

// js/rulesCore.js
var VEHICLE_CHOICES = [
  [
    "",
    "Celui du circuit"
  ],
  [
    "car",
    "Voiture"
  ],
  [
    "moto",
    "Moto"
  ],
  [
    "boat",
    "Bateau"
  ],
  [
    "glider",
    "Deltaplane"
  ]
];
var DEFAULT_RULES = Object.freeze({
  laps: 0,
  g0: 0,
  veh0: "",
  v0: -1,
  offroad: -1,
  obstacles: "",
  sameCars: 0
});
var VEHICLES2 = VEHICLE_CHOICES.map(([k]) => k).filter(Boolean);
var int2 = (v, lo, hi, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
};
function sanitizeRules(r) {
  const o = r && typeof r === "object" ? r : {};
  return {
    laps: o.laps ? int2(o.laps, 1, 5, 0) : 0,
    g0: o.g0 ? int2(o.g0, 15, 250, 0) : 0,
    veh0: VEHICLES2.includes(o.veh0) ? o.veh0 : "",
    v0: o.v0 >= 0 ? int2(o.v0, 0, 300, -1) : -1,
    offroad: o.offroad === 1 || o.offroad === true ? 1 : o.offroad === 0 || o.offroad === false ? 0 : -1,
    obstacles: o.obstacles === "off" ? "off" : "",
    sameCars: o.sameCars ? 1 : 0,
    ...extraRules(o)
  };
}
function extraRules(o) {
  const out = {};
  const grip = o.grip ? int2(o.grip, 25, 150, 0) : 0;
  if (grip && grip !== 100) out.grip = grip;
  const wind = o.wind ? int2(o.wind, 0, 100, 0) : 0;
  if (wind) {
    out.wind = wind;
    out.windDir = (Math.round(int2(o.windDir, -3600, 3600, 0) / 15) * 15 % 360 + 360) % 360;
  }
  for (const k of [
    "rain",
    "frost",
    "gust"
  ]) {
    const v = o[k] ? int2(o[k], 0, 100, 0) : 0;
    if (v) out[k] = v;
  }
  if (out.rain || out.frost || out.gust) {
    const seed = o.envSeed ? int2(o.envSeed, 0, 999, 0) : 0;
    if (seed) out.envSeed = seed;
    if (out.rain && o.envVary) out.envVary = true;
  }
  if (+o.vm === 2) out.vm = 2;
  if (o.pm === "arcade" || o.pm === "sim") out.pm = o.pm;
  return out;
}
function usesVehicles(track) {
  const V = [
    "moto",
    "boat",
    "glider"
  ];
  return V.includes(track.veh0) || track.tiles.some((t) => V.includes(t.s) || V.includes(t.s2));
}
var isDefaultRules = (r) => JSON.stringify(sanitizeRules(r)) === JSON.stringify(DEFAULT_RULES);
function applyRules(track, rules) {
  const r = sanitizeRules(rules);
  if (isDefaultRules(r)) return track;
  const t = track.clone();
  if (track.path) t.path = track.path;
  const p = {};
  if (r.g0) p.g0 = r.g0;
  if (r.veh0) p.veh0 = r.veh0;
  if (r.v0 >= 0) p.v0 = r.v0;
  if (r.offroad >= 0) p.offroad = r.offroad;
  if (r.grip) p.grip = r.grip;
  if (r.wind) {
    p.wind = r.wind;
    p.windDir = r.windDir;
  }
  if (r.pm) p.pm = r.pm;
  if (r.vm && usesVehicles(track)) p.vm = r.vm;
  if (r.rain || r.frost || r.gust) Object.assign(p, {
    rain: r.rain || 0,
    frost: r.frost || 0,
    gust: r.gust || 0,
    envSeed: r.envSeed || 0,
    envVary: !!r.envVary
  });
  t.setParams(p);
  if (r.laps && t.laps > 1) {
    if (t.path) {
      const L4 = Math.round((t.path.length - 1) / t.laps) + 1, one = t.path.slice(0, L4), pilot = t.path.pilot;
      const path = one.slice();
      for (let k = 1; k < r.laps; k++) path.push(...one.slice(1));
      if (pilot) path.pilot = pilot;
      t.path = path;
    }
    t.laps = r.laps;
  }
  if (r.obstacles === "off") {
    for (const d of t.decos.slice()) if (isObstacle(d.k)) t.removeDeco(d);
  }
  return t;
}

// js/variants.js
var VARIANT_VER = "v1";
var WIND_DIRS = [
  "n",
  "ne",
  "e",
  "se",
  "s",
  "so",
  "o",
  "no"
];
var RAIN_SEED = 17;
var VARIANTS = {
  as: {
    re: /^1$/,
    tag: true,
    rule: () => ({})
  },
  duel: {
    re: /^[1-9][0-9]{0,9}$/,
    tag: true,
    rule: () => ({})
  },
  g: {
    values: [
      "40",
      "70",
      "130",
      "180"
    ],
    rule: (v) => ({
      g0: +v
    })
  },
  gp: {
    values: [
      "60",
      "80"
    ],
    rule: (v) => ({
      grip: +v
    })
  },
  lap: {
    values: [
      "1",
      "2",
      "3",
      "4",
      "5"
    ],
    rule: (v) => ({
      laps: +v
    })
  },
  obs: {
    values: [
      "0"
    ],
    rule: () => ({
      obstacles: "off"
    })
  },
  off: {
    values: [
      "0",
      "1"
    ],
    rule: (v) => ({
      offroad: +v
    })
  },
  pm: {
    values: [
      "arcade",
      "sim"
    ],
    rule: (v) => ({
      pm: v
    })
  },
  rn: {
    values: [
      "60"
    ],
    rule: (v) => ({
      rain: +v,
      envSeed: RAIN_SEED
    })
  },
  sea: {
    re: /^[1-9][0-9]{0,3}$/,
    tag: true,
    rule: () => ({})
  },
  tour: {
    re: /^[1-9][0-9]{0,9}$/,
    tag: true,
    rule: () => ({})
  },
  v0: {
    values: [
      "0",
      "100",
      "200"
    ],
    rule: (v) => ({
      v0: +v
    })
  },
  veh: {
    values: [
      "car",
      "moto",
      "boat",
      "glider"
    ],
    rule: (v) => ({
      veh0: v
    })
  },
  vm: {
    values: [
      "2"
    ],
    rule: () => ({
      vm: 2
    })
  },
  wd: {
    values: WIND_DIRS,
    rule: (v) => ({
      wind: 25,
      windDir: WIND_DIRS.indexOf(v) * 45
    })
  }
};
var NAMES = Object.keys(VARIANTS).sort();
var allowed = (n, val) => VARIANTS[n].values ? VARIANTS[n].values.includes(val) : VARIANTS[n].re.test(val);
function rulesOfVariant(v) {
  const r = {};
  for (const n of NAMES) if (v[n] != null) Object.assign(r, VARIANTS[n].rule(String(v[n])));
  return r;
}
function formatVariant(v) {
  const parts = [];
  for (const n of Object.keys(v || {})) if (!Object.hasOwn(VARIANTS, n)) throw new Error("Cat\xE9gorie de record inconnue.");
  for (const n of NAMES) {
    if (v[n] == null) continue;
    const val = String(v[n]);
    if (!allowed(n, val)) throw new Error("Cat\xE9gorie de record inconnue.");
    parts.push(`${n}-${val}`);
  }
  return parts.length ? `${VARIANT_VER}.${parts.join(".")}` : "";
}
function parseVariant(s) {
  const str = String(s || "");
  const m = /^v1((?:\.[a-z0-9]+-[a-z0-9]+)+)$/.exec(str);
  if (!m) throw new Error("Cat\xE9gorie de record inconnue.");
  const v = {};
  for (const p of m[1].slice(1).split(".")) {
    const i = p.indexOf("-"), n = p.slice(0, i), val = p.slice(i + 1);
    if (!Object.hasOwn(VARIANTS, n) || Object.hasOwn(v, n) || !allowed(n, val)) throw new Error("Cat\xE9gorie de record inconnue.");
    v[n] = val;
  }
  if (formatVariant(v) !== str) throw new Error("Cat\xE9gorie de record inconnue.");
  return v;
}
function splitKey(key2) {
  const k = String(key2 || ""), i = k.indexOf("~");
  return i < 0 ? {
    base: k,
    variant: ""
  } : {
    base: k.slice(0, i),
    variant: k.slice(i + 1)
  };
}
function applyVariant(track, v) {
  const names = Object.keys(v || {}).filter((n) => v[n] != null);
  if (names.length && names.every((n) => VARIANTS[n] && VARIANTS[n].tag)) return track;
  const t = applyRules(track, rulesOfVariant(v));
  if (t === track || t.signature() === track.signature() && t.laps === track.laps) throw new Error("Cette cat\xE9gorie ne change rien sur ce circuit.");
  return t;
}

// js/seasons.js
var SEASON_EPOCH = Date.UTC(2026, 10, 9);
var SEASON_MS = 7 * 864e5;
var SEASON_TRACKS = 3;
var SEASON_GRACE_MS = 10 * 6e4;
var seasonBounds = (n) => ({
  starts: SEASON_EPOCH + (n - 1) * SEASON_MS,
  ends: SEASON_EPOCH + n * SEASON_MS
});
var SEASON_POOL_1 = Object.freeze([
  "eclats",
  "canyon",
  "tremplins",
  "spirale",
  "verglas",
  "grandtour",
  "lianes",
  "canopee",
  "spores",
  "serpent",
  "racines",
  "temple",
  "lagon",
  "recif",
  "phare",
  "vrille",
  "lunaire",
  "archipel",
  "neons",
  "boulevard",
  "hyper",
  "metro",
  "tours",
  "viaduc",
  "aurore",
  "banquise",
  "glacier",
  "helice",
  "couronne",
  "blizzard",
  "braises",
  "coulee",
  "basalte",
  "cheminee",
  "caldeira",
  "eruption",
  "quai",
  "navette",
  "ceinture",
  "grandanneau",
  "apesanteur",
  "zenith",
  "courant",
  "corail",
  "epave",
  "meduses",
  "abysses",
  "barriere",
  "chaine",
  "laminoir",
  "engrenages",
  "fonderie",
  "presse",
  "usinefolle",
  "envol",
  "suspendues",
  "rafales",
  "montgolfieres",
  "pontvents",
  "cite",
  "galerie",
  "plafond",
  "cristalfele",
  "miroir",
  "vrilles",
  "coeur"
]);
var SEASON_POOL_2 = Object.freeze([
  ...SEASON_POOL_1,
  "clairdelune",
  "manege",
  "averse",
  "bourrasques",
  "givre",
  "ressorts",
  "balade",
  "interrupteurs",
  "plateaux",
  "relais",
  "aiguillage",
  "finale"
]);
var SEASON_POOLS = Object.freeze([
  Object.freeze({
    from: 1,
    ids: SEASON_POOL_1
  }),
  Object.freeze({
    from: 16,
    decided: "2026-11-25",
    ids: SEASON_POOL_2
  })
]);
function seasonPoolIds(n) {
  let ids = SEASON_POOLS[0].ids;
  for (const p of SEASON_POOLS) if (n >= p.from) ids = p.ids;
  return ids;
}
function seasonTracks(n) {
  const pool = seasonPoolIds(n).map((id) => BUILTIN_TRACKS.find((d) => d.id === id));
  if (pool.some((d) => !d)) throw new Error("Saison " + n + " : un circuit du pool n\u2019existe pas.");
  const r = rng("season#" + n), out = [];
  while (out.length < SEASON_TRACKS) {
    const d = pool[Math.floor(r() * pool.length)];
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
function seasonOpen(n, t = Date.now()) {
  const { starts, ends } = seasonBounds(n);
  if (!(n >= 1) || t < starts) return "Cette saison n\u2019a pas encore commenc\xE9.";
  if (t >= ends + SEASON_GRACE_MS) return "Cette saison est termin\xE9e : les temps ne comptent plus.";
  return "";
}

// js/officialCopy.js
var COPY_PUBLISH_REFUSAL = "Ce circuit est identique \xE0 un circuit officiel : modifie-le avant de le publier (une copie non modifi\xE9e n\u2019est pas ton travail).";
var texts = null;
function isOfficialCircuit(track) {
  if (!texts) texts = new Set(BUILTIN_TRACKS.map((d) => buildBuiltin(d).signatureText()));
  return texts.has(track.signatureText());
}

// js/chain.js
var CHAIN_LEGS = 6;
var MAX_LEG_SECONDS = MAX_RUN_SECONDS;
var MAX_CHAIN_INPUTS_CHARS = 4e5;
var CHAIN_SEP = ",";
var CHAIN_TIME_TOLERANCE = 3e-3;
var CHAIN_KEY_RE = /^ch-([a-z]{1,20})-([0-9a-z]{1,16})(?:~([a-z0-9.-]{1,40}))?$/;
var chainChapters = () => Math.min(CHAPTER_KEYS.length, Math.floor(BUILTIN_TRACKS.length / CHAIN_LEGS));
function chainLegIndexes(ch) {
  if (!Number.isInteger(ch) || ch < 0 || ch >= chainChapters()) throw new Error("Chapitre inconnu.");
  return Array.from({
    length: CHAIN_LEGS
  }, (_, i) => ch * CHAIN_LEGS + i);
}
function chainKeyFrom(ch, keys) {
  if (!Array.isArray(keys) || keys.length !== CHAIN_LEGS || keys.some((k) => typeof k !== "string" || !k.startsWith("b-"))) throw new Error("Encha\xEEnement invalide.");
  return `ch-${CHAPTER_KEYS[ch]}-${hashString(keys.join("|"))}`;
}
function chainForKey(key2) {
  const m = CHAIN_KEY_RE.exec(String(key2 || ""));
  if (!m) throw new Error("Cl\xE9 d\u2019encha\xEEnement invalide.");
  const { base, variant } = splitKey(key2);
  let aided = false;
  if (variant) {
    const v = parseVariant(variant);
    if (Object.keys(v).length !== 1 || v.as !== "1") throw new Error("Cette cat\xE9gorie n\u2019existe pas pour un encha\xEEnement.");
    aided = true;
  }
  const ch = CHAPTER_KEYS.indexOf(m[1]);
  if (ch < 0 || ch >= chainChapters()) throw new Error("Chapitre inconnu.");
  const defs = chainLegIndexes(ch).map((i) => BUILTIN_TRACKS[i]);
  const tracks = defs.map((d) => buildBuiltin(d));
  const keys = defs.map((d, i) => `b-${d.id}-${hashString(tracks[i].encode())}`);
  if (chainKeyFrom(ch, keys) !== base) throw new Error("Version de l\u2019encha\xEEnement diff\xE9rente : mets le jeu \xE0 jour.");
  return {
    ch,
    chapter: m[1],
    base,
    aided,
    keys,
    tracks,
    name: `Chapitre ${ch + 1} \xB7 d'une traite${aided ? " (aides)" : ""}`
  };
}
var chainTime = (steps) => steps.reduce((a, b) => a + b, 0) * DT;
function chainSplits(steps) {
  let s = 0;
  return steps.map((x) => s += x);
}
var B64 = /^[A-Za-z0-9+/]+={0,2}$/;
function chainShapeError({ legs, times, time }) {
  if (!Array.isArray(legs) || legs.length !== CHAIN_LEGS || !Array.isArray(times) || times.length !== CHAIN_LEGS) return `Un encha\xEEnement compte exactement ${CHAIN_LEGS} manches.`;
  let chars = CHAIN_LEGS - 1;
  for (const l of legs) {
    if (typeof l !== "string" || !l || !B64.test(l)) return "Commandes d\u2019une manche invalides.";
    chars += l.length;
  }
  if (chars > MAX_CHAIN_INPUTS_CHARS) return "Encha\xEEnement trop long (commandes).";
  let sum = 0;
  for (const t of times) {
    if (typeof t !== "number" || !Number.isFinite(t) || t <= 0 || t > MAX_LEG_SECONDS) return "Temps d\u2019une manche invalide.";
    sum += t;
  }
  if (typeof time !== "number" || !Number.isFinite(time) || time <= 0 || time > MAX_CHAIN_SECONDS) return "Temps total invalide ou trop long.";
  if (!(Math.abs(sum - time) <= CHAIN_TIME_TOLERANCE)) return "Le temps total n\u2019est pas la somme des manches.";
  return "";
}

// js/verify.js
var unknownPieces = (track) => !!(track && track.lost && track.lost.unknown > 0);
var UNKNOWN_MSG = "Ce serveur ne conna\xEEt pas toutes les pi\xE8ces de ce circuit (version plus r\xE9cente du jeu) : son temps ne peut pas \xEAtre v\xE9rifi\xE9 ici.";
function trackForKey(key2, code = "", now = Date.now()) {
  key2 = String(key2 || "");
  const { base, variant } = splitKey(key2);
  if (key2.includes("~")) {
    const off = trackForKey(base, code, now);
    const v = parseVariant(variant);
    if (v.duel != null || v.tour != null) {
      if (Object.keys(v).length !== 1 || off.kind !== "builtin") throw new Error("Comp\xE9tition possible seulement sur un circuit de la carri\xE8re.");
      const kind = v.duel != null ? "duel" : "tour";
      return {
        ...off,
        name: `${off.name} \xB7 ${kind === "duel" ? "duel" : "tournoi"} ${v[kind]}`,
        variant: v,
        competition: {
          kind,
          id: +v[kind],
          base
        }
      };
    }
    if (v.sea != null) {
      const n = +v.sea;
      if (Object.keys(v).length !== 1 || off.kind !== "builtin" || !seasonTracks(n).some((d) => base.startsWith(`b-${d.id}-`))) throw new Error("Ce circuit ne fait pas partie de cette saison.");
      const closed = seasonOpen(n, now);
      if (closed) throw new Error(closed);
      return {
        ...off,
        name: `${off.name} \xB7 saison ${n}`,
        variant: v,
        season: n
      };
    }
    return {
      ...off,
      track: applyVariant(off.track, v),
      name: `${off.name} \xB7 ${variant}`,
      variant: v
    };
  }
  if (key2.startsWith("b-")) {
    const def = BUILTIN_TRACKS.find((d) => key2.startsWith(`b-${d.id}-`));
    if (!def) throw new Error("Circuit int\xE9gr\xE9 inconnu.");
    const track = buildBuiltin(def);
    if (`b-${def.id}-${hashString(track.encode())}` !== key2) throw new Error("Version du circuit diff\xE9rente : mets le jeu \xE0 jour.");
    return {
      track,
      kind: "builtin",
      name: def.name
    };
  }
  if (key2.startsWith("daily-")) {
    const day = key2.slice(6);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("D\xE9fi du jour introuvable.");
    const t = Date.parse(day + "T00:00:00Z");
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day) throw new Error("D\xE9fi du jour introuvable.");
    const today = Math.floor(now / 864e5) * 864e5;
    if (Math.abs(t - today) > 864e5) throw new Error("D\xE9fi du jour hors dates valides.");
    const c = dailyChallenge(day);
    if (!c || c.key !== key2) throw new Error("D\xE9fi du jour introuvable.");
    return {
      track: c.track,
      kind: "daily",
      name: c.track.name
    };
  }
  if (key2.startsWith("u-")) {
    const track = Track.decode(code);
    if (track.userKey !== key2) throw new Error(unknownPieces(track) ? UNKNOWN_MSG : "Le code du circuit ne correspond pas.");
    return {
      track,
      kind: "user",
      name: track.name,
      sigText: track.signatureText()
    };
  }
  throw new Error("Cl\xE9 de circuit invalide.");
}
function replayRun(track, inputs, { ghost = false } = {}) {
  if (!inputs || inputs.length > MAX_INPUTS_CHARS) return null;
  let rep;
  try {
    rep = decodeInputs(inputs);
  } catch {
    return null;
  }
  if (!rep.length || rep.length > MAX_RUN_STEPS) return null;
  const g = new GhostRunner(track, {
    inputs,
    ghost
  });
  while (!g.done && g.k < MAX_RUN_STEPS) g.step();
  if (!g.logic.finished) return null;
  const out = {
    time: g.logic.time,
    splits: g.logic.splits.slice()
  };
  if (ghost) {
    const r = g.ghostResult();
    out.ghost = encodeFloats(r.data);
    out.ghostVeh = r.veh;
  }
  return out;
}
var versionError = (physVer) => ({
  ok: false,
  error: `Version du jeu diff\xE9rente (jeu ${physVer}, serveur ${PHYS_VER}) : recharge le jeu pour le mettre \xE0 jour.`,
  versionMismatch: true,
  serverPhysVer: PHYS_VER
});
function verifyRun({ trackKey, code, inputs, time, physVer, withGhost = false }) {
  if (physVer !== PHYS_VER) return versionError(physVer);
  let t;
  try {
    t = trackForKey(trackKey, code);
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
  const run = replayRun(t.track, inputs, {
    ghost: withGhost
  });
  if (run == null) return {
    ok: false,
    error: "La course rejou\xE9e n\u2019atteint pas l\u2019arriv\xE9e."
  };
  if (!(Math.abs(run.time - time) <= 5e-4)) return {
    ok: false,
    error: "Le temps ne correspond pas \xE0 la course rejou\xE9e."
  };
  return {
    ok: true,
    time: run.time,
    splits: run.splits,
    name: t.name,
    kind: t.kind,
    ...t.sigText ? {
      sigText: t.sigText
    } : {},
    ...t.season ? {
      season: t.season
    } : {},
    ...t.competition ? {
      competition: t.competition
    } : {},
    ...withGhost ? {
      ghost: run.ghost,
      ghostVeh: run.ghostVeh
    } : {}
  };
}
var AUTHOR_TIME_TOLERANCE = 1e-3;
function verifyPublish({ code, inputs, time, physVer }) {
  if (physVer !== PHYS_VER) return versionError(physVer);
  let track;
  try {
    track = Track.decode(String(code || ""));
  } catch (e) {
    return {
      ok: false,
      error: "Code de circuit invalide : " + e.message
    };
  }
  if (unknownPieces(track)) return {
    ok: false,
    error: UNKNOWN_MSG
  };
  if (isOfficialCircuit(track)) return {
    ok: false,
    error: COPY_PUBLISH_REFUSAL
  };
  if (!track.verified) return {
    ok: false,
    error: "Circuit non v\xE9rifi\xE9 : termine-le d\u2019abord depuis l\u2019\xE9diteur (\xAB \u2714 V\xE9rifier \xBB)."
  };
  const run = replayRun(track, inputs);
  if (run == null) return {
    ok: false,
    error: "La course de v\xE9rification rejou\xE9e n\u2019atteint pas l\u2019arriv\xE9e."
  };
  if (!(Math.abs(run.time - time) <= 5e-4)) return {
    ok: false,
    error: "Le temps ne correspond pas \xE0 la course rejou\xE9e."
  };
  if (!(Math.abs(run.time - track.vt) <= AUTHOR_TIME_TOLERANCE)) return {
    ok: false,
    error: "Le temps de l\u2019auteur inscrit dans le circuit ne correspond pas \xE0 la course rejou\xE9e."
  };
  return {
    ok: true,
    time: run.time,
    key: track.userKey,
    signature: track.signature(),
    sigText: track.signatureText(),
    name: track.name,
    decor: track.decor,
    pieces: track.tiles.length,
    laps: track.laps || 1
  };
}
function verifyChain({ trackKey, legs, times, time, physVer }) {
  if (physVer !== PHYS_VER) return versionError(physVer);
  const shape = chainShapeError({
    legs,
    times,
    time
  });
  if (shape) return {
    ok: false,
    error: shape
  };
  let c;
  try {
    c = chainForKey(trackKey);
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
  const steps = [];
  for (let i = 0; i < legs.length; i++) {
    const run = replayRun(c.tracks[i], legs[i]);
    if (run == null) return {
      ok: false,
      error: `La manche ${i + 1} rejou\xE9e n\u2019atteint pas l\u2019arriv\xE9e.`,
      leg: i
    };
    if (!(Math.abs(run.time - times[i]) <= 5e-4)) return {
      ok: false,
      error: `Le temps de la manche ${i + 1} ne correspond pas \xE0 la course rejou\xE9e.`,
      leg: i
    };
    steps.push(Math.round(run.time / DT));
  }
  const total = chainTime(steps);
  if (!(Math.abs(total - time) <= 5e-4)) return {
    ok: false,
    error: "Le temps total ne correspond pas aux manches rejou\xE9es."
  };
  return {
    ok: true,
    time: total,
    splits: chainSplits(steps),
    inputs: legs.join(CHAIN_SEP),
    name: c.name,
    kind: "chain",
    aided: c.aided
  };
}

// supabase/functions/submit-score/handler.js
var MAX_BODY_CHARS = MAX_INPUTS_CHARS + MAX_TRACK_CODE_CHARS + 4096;
var RATE_LIMIT = {
  max: 8,
  windowMs: 6e4,
  globalMax: 600,
  anonMax: 400
};
var MAX_GHOST_CHARS = 8e5;
var CHAIN_RATE_LIMIT = {
  max: 3,
  windowMs: 6e5,
  globalMax: 600,
  anonMax: 400
};
async function readBodyLimited(req, maxBytes) {
  if (!req.body) {
    const t = await req.text();
    return new TextEncoder().encode(t).length > maxBytes ? null : t;
  }
  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
      }
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.byteLength;
  }
  return new TextDecoder().decode(all);
}
var TRACK_KEY_RE = /^[A-Za-z0-9_~.:-]{1,80}$/;
var BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
var sha256hex = async (text) => [
  ...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))
].map((b) => b.toString(16).padStart(2, "0")).join("");
var dbMessage = async (r) => {
  try {
    const j = JSON.parse(await r.text());
    return String(j && j.message || "");
  } catch {
    return "";
  }
};
var UPSTREAM_TIMEOUT_MS = 8e3;
var Upstream = class extends Error {
};
function createHandler({ supabaseUrl, serviceKey, fetch: rawFetch = globalThis.fetch, allowedOrigin = "*", now = Date.now, rateLimit = RATE_LIMIT, log = console.error, upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS, build: build2 = null, chainRateLimit = CHAIN_RATE_LIMIT }) {
  const buildStamp = () => {
    const b = build2 ?? globalThis.__COPYTRACK_BUILD__;
    return typeof b === "string" && /^[0-9a-f]{16}$/.test(b) ? b : null;
  };
  const fetchImpl = async (url, init = {}) => {
    try {
      return await rawFetch(url, {
        ...init,
        signal: AbortSignal.timeout(upstreamTimeoutMs)
      });
    } catch (e) {
      throw new Upstream(e && e.message);
    }
  };
  const cors = {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin"
  };
  const json = (status, body, extra = {}) => new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extra
    }
  });
  const db = (path, init = {}) => fetchImpl(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      ...init.headers ?? {}
    }
  });
  const rpc = (name, args) => db(`rpc/${name}`, {
    method: "POST",
    body: JSON.stringify(args)
  });
  function brake(lim) {
    const hits = /* @__PURE__ */ new Map();
    return (uid) => {
      const t = now();
      const recent = (hits.get(uid) ?? []).filter((x) => t - x < lim.windowMs);
      if (recent.length >= lim.max) {
        hits.set(uid, recent);
        return Math.ceil((lim.windowMs - (t - recent[0])) / 1e3);
      }
      recent.push(t);
      hits.set(uid, recent);
      if (hits.size > 5e3) {
        for (const [k, v] of hits) if (!v.some((x) => t - x < lim.windowMs)) hits.delete(k);
      }
      return 0;
    };
  }
  const tooFast = brake(rateLimit);
  const tooFastChain = brake(chainRateLimit);
  let lastWarn = 0;
  async function sharedWait(uid, anon, kind = "submit", lim = rateLimit, dflt = RATE_LIMIT) {
    try {
      const r = await rpc("rate_check", {
        k: kind,
        p: uid,
        max_hits: lim.max,
        window_s: Math.round(lim.windowMs / 1e3),
        global_max: lim.globalMax ?? dflt.globalMax,
        is_anon: anon,
        anon_max: lim.anonMax ?? dflt.anonMax
      });
      if (!r.ok) throw new Error("rpc " + r.status);
      const n = await r.json();
      if (!Number.isInteger(n) || n < 0) throw new Error("r\xE9ponse inattendue");
      return {
        wait: n
      };
    } catch (e) {
      const t = now();
      if (t - lastWarn > 6e4) {
        lastWarn = t;
        log("submit-score : limite partag\xE9e indisponible (\xE9tape SQL 15 appliqu\xE9e ?) :", e && e.message);
      }
      return {
        down: true
      };
    }
  }
  async function failWrite(r, what) {
    const msg = await dbMessage(r);
    if (/Trop de temps enregistrés/.test(msg)) return json(422, {
      error: "Limite de 2 000 temps enregistr\xE9s atteinte : efface d\u2019anciens records pour en ajouter.",
      capReached: true
    });
    if (/Trop de publications/.test(msg)) return json(429, {
      error: msg
    }, {
      "Retry-After": "3600"
    });
    if (/Trop de circuits publiés/.test(msg)) return json(422, {
      error: msg,
      trackCap: true
    });
    if (/^Compte suspendu/.test(msg)) return json(403, {
      error: msg,
      suspended: true
    });
    log("submit-score :", what, r.status, msg);
    return json(500, {
      error: "Enregistrement impossible."
    });
  }
  return async function handle(req) {
    if (req.method === "OPTIONS") return new Response("ok", {
      headers: cors
    });
    if (req.method === "GET") return json(200, {
      ok: true,
      service: "submit-score",
      physVer: PHYS_VER,
      build: buildStamp(),
      rate: {
        max: rateLimit.max,
        windowS: Math.round(rateLimit.windowMs / 1e3),
        globalMax: rateLimit.globalMax,
        anonMax: rateLimit.anonMax
      },
      actions: [
        "submit",
        "publish-track",
        "submit-chain"
      ],
      chain: {
        legs: 6,
        maxSeconds: MAX_CHAIN_SECONDS,
        maxInputs: MAX_CHAIN_INPUTS_CHARS
      }
    });
    if (req.method !== "POST") return json(405, {
      error: "M\xE9thode non autoris\xE9e."
    });
    try {
      if (!supabaseUrl || !serviceKey) return json(500, {
        error: "Fonction mal configur\xE9e (cl\xE9s Supabase absentes)."
      });
      const declared = Number(req.headers.get("content-length") ?? 0);
      if (declared > MAX_BODY_CHARS) return json(413, {
        error: "Requ\xEAte trop volumineuse."
      });
      const ures = await fetchImpl(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: req.headers.get("Authorization") ?? "",
          apikey: serviceKey
        }
      });
      if (!ures.ok) return json(401, {
        error: "Non connect\xE9."
      });
      let user;
      try {
        user = await ures.json();
      } catch (e) {
        throw new Upstream(e && e.message);
      }
      const uid = String((user && user.id) ?? "");
      if (!/^[0-9a-f-]{36}$/.test(uid)) return json(401, {
        error: "Non connect\xE9."
      });
      const anon = user.is_anonymous === true;
      let wait = tooFast(uid);
      if (!wait) {
        const shared = await sharedWait(uid, anon);
        if (shared.down) return json(503, {
          error: "Service de scores momentan\xE9ment indisponible : r\xE9essaie dans un instant."
        }, {
          "Retry-After": "30"
        });
        wait = shared.wait;
      }
      if (wait) return json(429, {
        error: `Trop de courses envoy\xE9es : r\xE9essaie dans ${wait} s.`
      }, {
        "Retry-After": String(wait)
      });
      const text = await readBodyLimited(req, MAX_BODY_CHARS);
      if (text === null) return json(413, {
        error: "Requ\xEAte trop volumineuse."
      });
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return json(400, {
          error: "Requ\xEAte invalide."
        });
      }
      const { action = "submit", trackKey, code = "", inputs, time, physVer } = body ?? {};
      if (action !== "submit" && action !== "publish-track" && action !== "submit-chain") return json(400, {
        error: "Action inconnue."
      });
      if (action === "submit-chain") return await chain({
        uid,
        anon,
        body
      });
      const publishing = action === "publish-track";
      if (!publishing && (typeof trackKey !== "string" || !TRACK_KEY_RE.test(trackKey)) || typeof inputs !== "string" || !inputs || inputs.length > MAX_INPUTS_CHARS || !BASE64_RE.test(inputs) || typeof time !== "number" || !Number.isFinite(time) || time <= 0 || time > MAX_RUN_SECONDS || !Number.isInteger(physVer) || physVer < 0 || physVer > 1e5) {
        return json(400, {
          error: "Requ\xEAte invalide."
        });
      }
      if (typeof code !== "string" || code.length > MAX_TRACK_CODE_CHARS) return json(400, {
        error: "Code de circuit invalide."
      });
      const profRes = await db(`players?id=eq.${uid}&select=id`);
      const prof = profRes.ok ? await profRes.json() : null;
      if (!Array.isArray(prof) || !prof.length) return json(400, {
        error: "Profil pilote manquant."
      });
      if (publishing) return await publish({
        uid,
        body,
        code,
        inputs,
        time,
        physVer
      });
      const res = verifyRun({
        trackKey,
        code,
        inputs,
        time,
        physVer,
        withGhost: true
      });
      if (!res.ok || typeof res.time !== "number") return json(422, {
        error: res.error ?? "Course non confirm\xE9e.",
        ...res.versionMismatch ? {
          versionMismatch: true,
          serverPhysVer: res.serverPhysVer ?? PHYS_VER
        } : {}
      });
      const simTime = res.time;
      if (res.competition) {
        const { kind, id, base } = res.competition;
        const w2 = await rpc("competition_open", {
          kind,
          cid: id,
          p: uid,
          base
        });
        if (!w2.ok) return json(422, {
          error: "Comp\xE9titions indisponibles sur ce serveur (\xE9tape SQL 12)."
        });
        const why = await w2.json();
        if (why !== "") return json(422, {
          error: typeof why === "string" && why ? why : "Comp\xE9tition ferm\xE9e."
        });
      }
      const ghost = typeof res.ghost === "string" && res.ghost.length <= MAX_GHOST_CHARS ? res.ghost : null;
      const splits = Array.isArray(res.splits) && res.splits.length <= 400 ? res.splits : null;
      const strong = typeof res.sigText === "string" ? await sha256hex("copytrack-circuit-v1|" + res.sigText) : null;
      const w = await rpc("submit_best", {
        p: uid,
        tk: trackKey,
        t: simTime,
        inp: inputs,
        pv: physVer,
        tname: String(res.name ?? "").slice(0, 60),
        sp: splits,
        gh: ghost,
        gveh: ghost ? res.ghostVeh ?? [] : null,
        strong
      });
      if (!w.ok) return await failWrite(w, "submit_best");
      const out = await w.json();
      if (out && out.status === "collision") return json(409, {
        error: "Ce code de circuit ne correspond pas au circuit d\xE9j\xE0 enregistr\xE9 sous cette cl\xE9.",
        collision: true
      });
      if (!out || out.status !== "ok") {
        log("submit-score : r\xE9ponse submit_best inattendue", out);
        return json(500, {
          error: "Enregistrement impossible."
        });
      }
      return json(200, {
        ok: true,
        improved: !!out.improved,
        best: out.best,
        rank: out.rank,
        total: out.total
      });
    } catch (e) {
      log("submit-score :", e);
      if (e instanceof Upstream) return json(503, {
        error: "Service momentan\xE9ment indisponible : r\xE9essaie dans un instant."
      }, {
        "Retry-After": "10"
      });
      return json(500, {
        error: "Erreur interne."
      });
    }
  };
  async function chain({ uid, anon, body }) {
    const { trackKey, legs, times, time, physVer } = body;
    if (typeof trackKey !== "string" || !TRACK_KEY_RE.test(trackKey) || !CHAIN_KEY_RE.test(trackKey) || !Array.isArray(legs) || !Array.isArray(times) || legs.some((l) => typeof l !== "string" || !BASE64_RE.test(l)) || !Number.isInteger(physVer) || physVer < 0 || physVer > 1e5) {
      return json(400, {
        error: "Requ\xEAte invalide."
      });
    }
    const profRes = await db(`players?id=eq.${uid}&select=id`);
    const prof = profRes.ok ? await profRes.json() : null;
    if (!Array.isArray(prof) || !prof.length) return json(400, {
      error: "Profil pilote manquant."
    });
    let wait = tooFastChain(uid);
    if (!wait) {
      const shared = await sharedWait(uid, anon, "chain", chainRateLimit, CHAIN_RATE_LIMIT);
      if (shared.down) return json(503, {
        error: "Service de scores momentan\xE9ment indisponible : r\xE9essaie dans un instant."
      }, {
        "Retry-After": "30"
      });
      wait = shared.wait;
    }
    if (wait) return json(429, {
      error: `Trop d\u2019encha\xEEnements envoy\xE9s : r\xE9essaie dans ${wait} s.`
    }, {
      "Retry-After": String(wait)
    });
    const res = verifyChain({
      trackKey,
      legs,
      times,
      time,
      physVer
    });
    if (!res.ok) return json(422, {
      error: res.error ?? "Encha\xEEnement non confirm\xE9.",
      ...res.versionMismatch ? {
        versionMismatch: true,
        serverPhysVer: res.serverPhysVer ?? PHYS_VER
      } : {}
    });
    const w = await rpc("submit_best", {
      p: uid,
      tk: trackKey,
      t: res.time,
      inp: res.inputs,
      pv: physVer,
      tname: String(res.name).slice(0, 60),
      sp: res.splits,
      gh: null,
      gveh: null,
      strong: null
    });
    if (!w.ok) return await failWrite(w, "submit_best (encha\xEEnement)");
    const out = await w.json();
    if (!out || out.status !== "ok") {
      log("submit-score : r\xE9ponse submit_best inattendue (encha\xEEnement)", out);
      return json(500, {
        error: "Enregistrement impossible."
      });
    }
    return json(200, {
      ok: true,
      improved: !!out.improved,
      best: out.best,
      rank: out.rank,
      total: out.total,
      time: res.time
    });
  }
  async function publish({ uid, body, code, inputs, time, physVer }) {
    if (code.length > MAX_PUBLISH_CHARS) return json(413, {
      error: `Circuit trop gros (${code.length} / ${MAX_PUBLISH_CHARS} caract\xE8res).`
    });
    const res = verifyPublish({
      code,
      inputs,
      time,
      physVer
    });
    if (!res.ok) return json(422, {
      error: res.error,
      ...res.versionMismatch ? {
        versionMismatch: true,
        serverPhysVer: res.serverPhysVer ?? PHYS_VER
      } : {}
    });
    if (res.pieces < 2 || res.pieces > MAX_PUBLISH_PIECES) return json(422, {
      error: `Circuit trop gros ou trop petit (${res.pieces} pi\xE8ces, de 2 \xE0 ${MAX_PUBLISH_PIECES}).`
    });
    const clean = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
    const name = clean(body.name, 40) || clean(res.name, 40) || "Sans titre";
    const desc = clean(body.description, 200);
    const decor = clean(res.decor, 20);
    const strong = await sha256hex("copytrack-circuit-v1|" + res.sigText);
    const w = await rpc("publish_track", {
      p: uid,
      nm: name,
      dc: decor,
      cd: code,
      sg: res.signature,
      atime: res.time,
      pc: res.pieces,
      lp: res.laps,
      ds: desc,
      strong
    });
    if (!w.ok) return await failWrite(w, "publish_track");
    const out = await w.json();
    if (out && out.status === "taken") return json(409, {
      error: "Ce circuit est d\xE9j\xE0 publi\xE9 par un autre pilote.",
      taken: true
    });
    if (out && out.status === "collision") return json(409, {
      error: "Ce code de circuit ne correspond pas au circuit d\xE9j\xE0 enregistr\xE9 sous cette cl\xE9.",
      collision: true
    });
    if (!out || out.status !== "created" && out.status !== "updated") {
      log("submit-score : r\xE9ponse publish_track inattendue", out);
      return json(500, {
        error: "Publication impossible."
      });
    }
    return json(200, {
      ok: true,
      id: out.id,
      status: out.status,
      authorTime: res.time,
      authorVerified: true
    });
  }
}

// supabase/functions/submit-score/server.ts
Deno.serve(createHandler({
  supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
  serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  allowedOrigin: Deno.env.get("ALLOWED_ORIGIN") ?? "*"
}));
globalThis.__COPYTRACK_BUILD__ = "ff6ed741f18f586e";
