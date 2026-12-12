// Définition des pièces de circuit, des revêtements et de leur géométrie
// "analytique" (utilisée à la fois par la physique et par les maillages).
//
// Repère local d'une pièce : la route d'une pièce droite va du bord sud (+z)
// vers le bord nord (-z). Un virage entre par le sud et sort par l'est
// (virage à droite). La rotation r (0..3) oriente le nord local vers la
// direction de grille r.
//
// Types de pièces :
//  line / arc / area : sol « classique » (physique au sol)
//  loop              : deux voies d'accès au sol + un ruban (looping)
//  ribbon            : tout un ruban 3D (vrille, quart de cercle, mur, sommet,
//                      virage relevé, tube, tire-bouchon)
//  fork              : bifurcation (une entrée, deux sorties) au sol
//  ring              : anneau flottant (turbo ou checkpoint aérien)
// Une pièce line/arc peut aussi être posée « à l'envers » (drapeau v) : elle
// devient alors un ruban au plafond.
import { CELL, HALF, LEVEL_H, ROAD_TOP, LOOP_R, LOOP_LANE, ROAD_HALF, RAIL_W, SURF_PHYS, WORLD_SCALE } from './constants.js';
import { datan2, dcos, dsin, hypot2 } from './dmath.js';

// 0.9.11 : les pièces ne sont plus écrites en mètres fixes mais en proportion de la case (CELL = 24 m avant la 0.9.11, 32 m depuis) : K = 1 reproduit l'ancien monde.
const K = WORLD_SCALE;

export const PIECES = {
  straight:   { label: 'Ligne droite', kind: 'line', size: 1, rise: 0 },
  curve:      { label: 'Virage serré', kind: 'arc', size: 1, rise: 0 },
  bigcurve:   { label: 'Grand virage', kind: 'arc', size: 2, rise: 0 },
  slope:      { label: 'Pente', kind: 'line', size: 1, rise: 1 },
  steep:      { label: 'Tremplin', kind: 'line', size: 1, rise: 2 },
  checkpoint: { label: 'Checkpoint', kind: 'line', size: 1, rise: 0, special: 'checkpoint', clearance: 1 },
  start:      { label: 'Départ', kind: 'line', size: 1, rise: 0, special: 'start', clearance: 1 },
  finish:     { label: 'Arrivée', kind: 'line', size: 1, rise: 0, special: 'finish', clearance: 1 },
  platform:   { label: 'Plateforme', kind: 'area', size: 1, rise: 0 },
  loop:       { label: 'Looping ↱', kind: 'loop', size: 2, rise: 0, clearance: 5, mirror: 1, R: LOOP_R, lane: LOOP_LANE, turns: 1 },
  loopL:      { label: 'Looping ↰', kind: 'loop', size: 2, rise: 0, clearance: 5, mirror: -1, R: LOOP_R, lane: LOOP_LANE, turns: 1 },
  loopBig:    { label: 'Grand looping ↱', kind: 'loop', size: 3, rise: 0, clearance: 7, mirror: 1, R: 18 * K, lane: CELL, turns: 1 },
  loopBigL:   { label: 'Grand looping ↰', kind: 'loop', size: 3, rise: 0, clearance: 7, mirror: -1, R: 18 * K, lane: CELL, turns: 1 },
  loopDouble: { label: 'Double looping ↱', kind: 'loop', size: 3, rise: 0, clearance: 5, mirror: 1, R: 12 * K, lane: CELL, turns: 2 },
  loopDoubleL:{ label: 'Double looping ↰', kind: 'loop', size: 3, rise: 0, clearance: 5, mirror: -1, R: 12 * K, lane: CELL, turns: 2 },
  // Vrille : demi-tour de roulis sur 2 cases (comme le tire-bouchon : la route est dans la colonne de gauche de l'empreinte 2×2).
  // La route balance jusqu'à ±9 m autour de son axe : elle réserve 2 niveaux au-dessus d'elle.
  twist:      { label: 'Vrille', kind: 'ribbon', size: 2, rise: 0, clearance: 2 },
  ramp90:     { label: 'Montée en L', kind: 'ribbon', size: 1, rise: 1 },
  wall:       { label: 'Mur vertical', kind: 'ribbon', size: 1, rise: 0 },
  crest90:    { label: 'Sommet du L', kind: 'ribbon', size: 1, rise: 1 },
  // v1.5
  bank:       { label: 'Virage relevé', kind: 'ribbon', size: 2, rise: 0, clearance: 2, arc: true, bank: 0.42 },
  bankBig:    { label: 'Très grand virage relevé', kind: 'ribbon', size: 3, rise: 0, clearance: 2, arc: true, bank: 0.5 },
  tube:       { label: 'Tube', kind: 'ribbon', size: 2, rise: 0, clearance: 4 },
  // 0.7 : tube modulaire (entrée, sections à enchaîner, sortie = entrée retournée).
  tubeIn:     { label: 'Entrée de tube', kind: 'ribbon', size: 1, rise: 0, clearance: 4 },
  tubeMid:    { label: 'Section de tube', kind: 'ribbon', size: 1, rise: 0, clearance: 4, tubeSurf: true },
  cork:       { label: 'Tire-bouchon ↻', kind: 'ribbon', size: 2, rise: 0, clearance: 4, mirror: 1 },
  corkL:      { label: 'Tire-bouchon ↺', kind: 'ribbon', size: 2, rise: 0, clearance: 4, mirror: -1 },
  fork:       { label: 'Bifurcation ⑂→', kind: 'fork', size: 2, rise: 0, mirror: 1 },
  forkL:      { label: 'Bifurcation ←⑂', kind: 'fork', size: 2, rise: 0, mirror: -1 },
  // PROTOTYPE « élan » (2) : bifurcation LONGUE (3×3) : la voie déportée s'écarte d'une colonne sur trois cases (plus douce, se prend plus vite).
  forkLong:   { label: 'Bifurcation longue ⑂→', kind: 'fork', size: 3, rise: 0, mirror: 1 },
  forkLongL:  { label: 'Bifurcation longue ←⑂', kind: 'fork', size: 3, rise: 0, mirror: -1 },
  ring:       { label: 'Anneau turbo', kind: 'ring', size: 1, rise: 0, clearance: 2 },
  cpRing:     { label: 'Checkpoint aérien', kind: 'ring', size: 1, rise: 0, clearance: 2, special: 'checkpoint' },
  cpCurve:    { label: 'Checkpoint en virage', kind: 'arc', size: 1, rise: 0, clearance: 1, special: 'checkpoint' },
  gentle:     { label: 'Pente douce (½ niveau)', kind: 'line', size: 1, rise: 0.5 },
  // Phase 2 : nouvelles pièces (ajoutées en fin de PIECE_ORDER, les anciens codes restent lisibles).
  steep4:     { label: 'Ligne droite · inclinaison 4', kind: 'line', size: 1, rise: 4 },
  hugecurve:  { label: 'Très grand virage plat', kind: 'arc', size: 3, rise: 0 },
  // 0.9.67 : virage géant 5×5 (rayon 144 m) : avec le braquage borné selon la vitesse (loi mesurée), le seul virage qui se prenne vers 280 km/h.
  giantcurve: { label: 'Virage géant', kind: 'arc', size: 5, rise: 0 },
  // 0.9.68 : chicanes (courbes en S latérales, voir sbendParams) : la route entre au sud de la première colonne et ressort au nord, décalée de
  // `shift` cases vers la droite (→, mirror 1) ou la gauche (←, mirror −1). Deux arcs de même rayon, opposés et tangents au milieu ; plates.
  sbend:      { label: 'Chicane →', kind: 'sbend', size: 2, rise: 0, mirror: 1, shift: 1 },
  sbendL:     { label: 'Chicane ←', kind: 'sbend', size: 2, rise: 0, mirror: -1, shift: 1 },
  sbendLong:  { label: 'Chicane longue →', kind: 'sbend', size: 3, rise: 0, mirror: 1, shift: 1 },
  sbendLongL: { label: 'Chicane longue ←', kind: 'sbend', size: 3, rise: 0, mirror: -1, shift: 1 },
  sbendFast:  { label: 'Chicane rapide →', kind: 'sbend', size: 4, rise: 0, mirror: 1, shift: 1 },
  sbendFastL: { label: 'Chicane rapide ←', kind: 'sbend', size: 4, rise: 0, mirror: -1, shift: 1 },
  sbendWide:  { label: 'Grand S →', kind: 'sbend', size: 3, rise: 0, mirror: 1, shift: 2 },
  sbendWideL: { label: 'Grand S ←', kind: 'sbend', size: 3, rise: 0, mirror: -1, shift: 2 },
  // 0.9.69 : plaques (surfaces libres, comme la plateforme) : carrées 2×2 et 3×3, triangles et quarts de disque de 1 à 3 cases (voir plateShape).
  // Toute la plaque se roule ; des bordures se posent au choix sur chacun de ses bords (option eb).
  plate2:     { label: 'Plaque 2×2', kind: 'area', size: 2, rise: 0 },
  plate3:     { label: 'Plaque 3×3', kind: 'area', size: 3, rise: 0 },
  tri1:       { label: 'Plaque triangle', kind: 'area', size: 1, rise: 0, shape: 'tri' },
  tri2:       { label: 'Plaque triangle 2×2', kind: 'area', size: 2, rise: 0, shape: 'tri' },
  tri3:       { label: 'Plaque triangle 3×3', kind: 'area', size: 3, rise: 0, shape: 'tri' },
  sec1:       { label: 'Plaque quart de disque', kind: 'area', size: 1, rise: 0, shape: 'sec' },
  sec2:       { label: 'Plaque quart de disque 2×2', kind: 'area', size: 2, rise: 0, shape: 'sec' },
  sec3:       { label: 'Plaque quart de disque 3×3', kind: 'area', size: 3, rise: 0, shape: 'sec' },
  // 0.9.70 : largeur de route variable (hw : demi-largeur de la chaussée à l'entrée et à la sortie, 12 m d'ordinaire ; voir roadHalf). Lignes droites plates.
  // Rétrécissement et élargissement se posent dans les deux sens (à l'envers : la route s'élargit ou se resserre).
  narrow:     { label: 'Route étroite', kind: 'line', size: 1, rise: 0, hw: [6, 6] },
  narrowIn:   { label: 'Rétrécissement', kind: 'line', size: 1, rise: 0, hw: [12, 6] },
  wideIn:     { label: 'Élargissement', kind: 'line', size: 3, rise: 0, hw: [12, 28] },
  wide:       { label: 'Route large', kind: 'line', size: 3, rise: 0, hw: [28, 28] },
  // PROTOTYPE « élan » (2) : élargissement DÉCALÉ : on entre par la colonne de gauche (→) ou de droite (←) de la pièce et l'on en sort en route large centrée :
  // la route s'élargit surtout d'un côté. off : position de l'axe en cases (entrée, sortie).
  wideInR:    { label: 'Élargissement décalé →', kind: 'line', size: 3, rise: 0, hw: [12, 28], off: [-1, 0] },
  wideInL:    { label: 'Élargissement décalé ←', kind: 'line', size: 3, rise: 0, hw: [12, 28], off: [1, 0] },
  // PROTOTYPE « élan » (2) : départ et arrivée en route large, et posés sur une zone (toute la dalle est la ligne).
  startW:     { label: 'Départ large', kind: 'line', size: 3, rise: 0, hw: [28, 28], special: 'start', clearance: 1 },
  finishW:    { label: 'Arrivée large', kind: 'line', size: 3, rise: 0, hw: [28, 28], special: 'finish', clearance: 1 },
  startZ:     { label: 'Départ sur zone', kind: 'area', size: 1, rise: 0, special: 'start', clearance: 1 },
  finishZ:    { label: 'Arrivée sur zone', kind: 'area', size: 1, rise: 0, special: 'finish', clearance: 1 },
  // 0.9.71 : carrefours au même niveau (arms : bras de route présents, repère local : N = avant (−z), S = arrière (+z, l'entrée), E = droite, W = gauche).
  // La chaussée est l'union du carré central et des bras (voir junctionSample) ; les bordures suivent tout son contour.
  cross:      { label: 'Croisement', kind: 'junction', size: 1, rise: 0, arms: 'NSEW' },
  tee:        { label: 'Carrefour en T', kind: 'junction', size: 1, rise: 0, arms: 'NSE' },
  // 0.9.72 : looping modulaire : la Montée en L (ramp90) mène à des murs verticaux, autant qu'on veut, puis ce SOMMET (demi-cercle de 16 m de rayon qui
  // passe par-dessus et redescend une colonne à côté, à droite ↱ ou à gauche ↰), puis d'autres murs et une Montée en L parcourue à l'envers. Empreinte 2×2 :
  // il commence au milieu de l'empreinte (bord avant de la Montée en L), dans la colonne de gauche (↱) ou de droite (↰), et redescend au bord arrière.
  loopTop:    { label: 'Sommet de looping ↱', kind: 'ribbon', size: 2, rise: 0, clearance: 3, mirror: 1, loopTop: true },
  loopTopL:   { label: 'Sommet de looping ↰', kind: 'ribbon', size: 2, rise: 0, clearance: 3, mirror: -1, loopTop: true },
  // 0.9.72 : tube en virage (2×2, rayon 48 m, tube de 8 m de rayon, comme la section de tube) : s'enchaîne aux sections de tube.
  tubeTurn:   { label: 'Tube en virage ↱', kind: 'ribbon', size: 2, rise: 0, clearance: 4, mirror: 1, tubeArc: true },
  tubeTurnL:  { label: 'Tube en virage ↰', kind: 'ribbon', size: 2, rise: 0, clearance: 4, mirror: -1, tubeArc: true },
  // « Courbe » : un tremplin courbé (virage montant). Serré = 1 case, grand = 2×2.
  cv05:       { label: 'Courbe serrée · inclinaison ½', kind: 'arc', size: 1, rise: 0.5 },
  cv1:        { label: 'Courbe serrée · inclinaison 1', kind: 'arc', size: 1, rise: 1 },
  cv2:        { label: 'Courbe serrée · inclinaison 2', kind: 'arc', size: 1, rise: 2 },
  cv4:        { label: 'Courbe serrée · inclinaison 4', kind: 'arc', size: 1, rise: 4 },
  cvBig05:    { label: 'Grande courbe · inclinaison ½', kind: 'arc', size: 2, rise: 0.5 },
  cvBig1:     { label: 'Grande courbe · inclinaison 1', kind: 'arc', size: 2, rise: 1 },
  cvBig2:     { label: 'Grande courbe · inclinaison 2', kind: 'arc', size: 2, rise: 2 },
  cvBig4:     { label: 'Grande courbe · inclinaison 4', kind: 'arc', size: 2, rise: 4 },
  // Versions gauche : une rampe courbe n'est pas symétrique (parcourue à l'envers elle descend), il faut donc un miroir.
  cvL05:      { label: 'Courbe serrée ↰ · inclinaison ½', kind: 'arc', size: 1, rise: 0.5, mirror: -1 },
  cvL1:       { label: 'Courbe serrée ↰ · inclinaison 1', kind: 'arc', size: 1, rise: 1, mirror: -1 },
  cvL2:       { label: 'Courbe serrée ↰ · inclinaison 2', kind: 'arc', size: 1, rise: 2, mirror: -1 },
  cvL4:       { label: 'Courbe serrée ↰ · inclinaison 4', kind: 'arc', size: 1, rise: 4, mirror: -1 },
  cvBigL05:   { label: 'Grande courbe ↰ · inclinaison ½', kind: 'arc', size: 2, rise: 0.5, mirror: -1 },
  cvBigL1:    { label: 'Grande courbe ↰ · inclinaison 1', kind: 'arc', size: 2, rise: 1, mirror: -1 },
  cvBigL2:    { label: 'Grande courbe ↰ · inclinaison 2', kind: 'arc', size: 2, rise: 2, mirror: -1 },
  cvBigL4:    { label: 'Grande courbe ↰ · inclinaison 4', kind: 'arc', size: 2, rise: 4, mirror: -1 },
  // Loopings à 2 et 3 boucles : le décalage latéral total (lane) est choisi pour garder ≥ 24 m entre deux tours.
  loopBigDouble:  { label: 'Grand looping ×2 ↱', kind: 'loop', size: 3, rise: 0, clearance: 7, mirror: 1, R: 18 * K, lane: CELL, turns: 2 },
  loopBigDoubleL: { label: 'Grand looping ×2 ↰', kind: 'loop', size: 3, rise: 0, clearance: 7, mirror: -1, R: 18 * K, lane: CELL, turns: 2 },
  loopTriple:     { label: 'Triple looping ↱', kind: 'loop', size: 4, rise: 0, clearance: 5, mirror: 1, R: 12 * K, lane: 1.5 * CELL, turns: 3 },
  loopTripleL:    { label: 'Triple looping ↰', kind: 'loop', size: 4, rise: 0, clearance: 5, mirror: -1, R: 12 * K, lane: 1.5 * CELL, turns: 3 },
  loopBigTriple:  { label: 'Grand looping ×3 ↱', kind: 'loop', size: 4, rise: 0, clearance: 7, mirror: 1, R: 18 * K, lane: 1.5 * CELL, turns: 3 },
  loopBigTripleL: { label: 'Grand looping ×3 ↰', kind: 'loop', size: 4, rise: 0, clearance: 7, mirror: -1, R: 18 * K, lane: 1.5 * CELL, turns: 3 },
  // « Courbe » (0.9.2) : une rampe dont le profil se courbe PROGRESSIVEMENT vers le haut. Plate à l'entrée (elle se raccorde à une route
  // plate sans cassure), de plus en plus raide ensuite : h(t) = rise · t² (Bézier quadratique, point de contrôle au ras du sol à l'entrée).
  // Pente en sortie = 2·rise / longueur ; parcourue à l'envers, elle descend et s'aplatit à l'arrivée (atterrissage en douceur).
  crv05:      { label: 'Courbe · inclinaison ½', kind: 'line', size: 1, rise: 0.5, curv: 1 },
  crv1:       { label: 'Courbe · inclinaison 1', kind: 'line', size: 1, rise: 1, curv: 1 },
  crv2:       { label: 'Courbe · inclinaison 2', kind: 'line', size: 1, rise: 2, curv: 1 },
  crv4:       { label: 'Courbe · inclinaison 4', kind: 'line', size: 1, rise: 4, curv: 1 },
  // Anciennes pièces à 90° (0.9.2) : elles ne sont plus posées (Track.normalize les convertit en pièce + orientation, voir LEGACY_TILE) ; leurs
  // définitions ne servent qu'à garder leur numéro dans PIECE_ORDER. `below` : niveaux réservés SOUS la pièce (la moitié basse du plan descend de 9 m).
  rollL:      { label: 'Transition côté ↰', kind: 'ribbon', size: 1, rise: 0, clearance: 2, below: 2, noRails: true },
  rollR:      { label: 'Transition côté ↱', kind: 'ribbon', size: 1, rise: 0, clearance: 2, below: 2, noRails: true },
  sideL:      { label: 'Ligne droite côté ↰', kind: 'ribbon', size: 1, rise: 0, clearance: 2, below: 2, noRails: true },
  sideR:      { label: 'Ligne droite côté ↱', kind: 'ribbon', size: 1, rise: 0, clearance: 2, below: 2, noRails: true },
};

// ---- 0.9.3 : pentes descendantes, raccords doux de pente, virages descendants, transitions d'orientation --------------------------
// Profil vertical d'une rampe : h(t) = rise · H(t), t = avancée 0..1 le long de la pièce, rise signé (négatif : la pièce DESCEND).
//   l : droite (pente constante)               i : entrée douce — plate au départ, de plus en plus raide (la pente finale vaut 2·rise / longueur)
//   o : sortie douce — raide au départ, plate à l'arrivée   s : en S — plate aux deux bouts (raccord entre deux niveaux)
// Une « entrée douce » de rise ½ / 1 / 2 se raccorde donc à une droite de pente 1 / 2 / 4 ; la « sortie douce » correspondante la ramène à plat.
const V_PROFILES = {
  l: { H: (t) => t, D: () => 1 },
  i: { H: (t) => t * t, D: (t) => 2 * t },
  o: { H: (t) => 2 * t - t * t, D: (t) => 2 - 2 * t },
  s: { H: (t) => t * t * (3 - 2 * t), D: (t) => 6 * t * (1 - t) },
};
export const profOf = (p) => p.prof || (p.curv ? 'i' : 'l');
export const profH = (p, t) => V_PROFILES[profOf(p)].H(t);
export const profD = (p, t) => V_PROFILES[profOf(p)].D(t);

const RISES = [0.5, 1, 2, 4];
const rtag = (r) => (r === 0.5 ? '05' : String(r));
const rtxt = (r) => (r === 0.5 ? '½' : String(r));
// Ordre figé de ces types (voir PIECE_ORDER) : ne jamais le modifier, seulement ajouter à la suite.
export const GEN_IDS = [];
const gen = (id, def) => { PIECES[id] = def; GEN_IDS.push(id); };
for (const r of RISES) gen('dn' + rtag(r), { label: `Pente descendante ${rtxt(r)}`, kind: 'line', size: 1, rise: -r });
for (const r of RISES) gen('cro' + rtag(r), { label: `Courbe · fin de montée ${rtxt(r)}`, kind: 'line', size: 1, rise: r, prof: 'o' });
for (const r of RISES) gen('cdi' + rtag(r), { label: `Courbe · début de descente ${rtxt(r)}`, kind: 'line', size: 1, rise: -r, prof: 'i' });
for (const r of RISES) gen('cdo' + rtag(r), { label: `Courbe · fin de descente ${rtxt(r)}`, kind: 'line', size: 1, rise: -r, prof: 'o' });
for (const r of [0.5, 1]) gen('crs' + rtag(r), { label: `Courbe en S · montée ${rtxt(r)}`, kind: 'line', size: 1, rise: r, prof: 's' });
for (const r of [0.5, 1]) gen('cds' + rtag(r), { label: `Courbe en S · descente ${rtxt(r)}`, kind: 'line', size: 1, rise: -r, prof: 's' });
// Virages descendants (serré 1 case, grand 2×2 ; ↱ / ↰) : l'inverse des virages montants.
for (const [pre, size, mir, lab] of [['cvd', 1, 1, 'serré'], ['cvdBig', 2, 1, 'grand'], ['cvdL', 1, -1, 'serré ↰'], ['cvdBigL', 2, -1, 'grand ↰']]) {
  for (const r of RISES) gen(pre + rtag(r), { label: `Virage descendant ${lab} · ${rtxt(r)}`, kind: 'arc', size, rise: -r, ...(mir < 0 ? { mirror: -1 } : {}) });
}

// 0.11.4 : la famille Virage complétée pour le virage géant (5×5, rayon 144 m) : relevé, et incliné (montée / descente de ½ à 4 niveaux, ↱ / ↰).
export const GIANT_IDS = ['bankGiant'];
PIECES.bankGiant = { label: 'Virage géant relevé', kind: 'ribbon', size: 5, rise: 0, clearance: 2, arc: true, bank: 0.5 };
for (const [pre, mir, dn, lab] of [['cvGiant', 1, 1, 'montant'], ['cvGiantL', -1, 1, 'montant ↰'], ['cvdGiant', 1, -1, 'descendant'], ['cvdGiantL', -1, -1, 'descendant ↰']]) {
  for (const r of RISES) { const id = pre + rtag(r); PIECES[id] = { label: `Virage géant ${lab} · ${rtxt(r)}`, kind: 'arc', size: 5, rise: dn * r, ...(mir < 0 ? { mirror: -1 } : {}) }; GIANT_IDS.push(id); }
}

// Phase 3 : rubans qu'on peut rouler autour de leur axe d'entrée (loopings sur un mur / latéraux / inclinés, vrilles et tire-bouchons inclinés…).
for (const id of Object.keys(PIECES)) {
  const P = PIECES[id];
  if (P.kind === 'loop' || id === 'twist' || id === 'cork' || id === 'corkL') P.rollable = true;
  // 0.11.3 (wall-ride) : la chicane aussi. Roulée sur un mur, son décalage d'une (deux) colonne(s) devient une MONTÉE ou une DESCENTE de 32 m (64 m) le long du mur,
  // en S lisse : la route « passe en hauteur ». (Inclinée à 45° ou en surplomb, la sortie tomberait hors de la grille : rollFits la refuse.)
  if (P.kind === 'sbend') P.rollable = true;
}

// Orientation d'une route : roulis ψ autour de l'axe de la route : normale = cos ψ · (haut de la route) + sin ψ · (droite de la route).
// Ids d'orientation (utilisés par les transitions et la matrice) :
//   0 sol · 1 mur gauche (+90°) · 2 mur droit (−90°) · 3 plafond (±180°, drapeau v) ·
//   4 incliné gauche (+45°) · 5 incliné droit (−45°) · 6 surplomb gauche (+135°) · 7 surplomb droit (−135°)   [phase 3]
// La pièce porte son roulis dans `tile.o` : 1, 2 (90°, depuis la 0.9.3) et, depuis la phase 3, 3 (+45°), 4 (−45°), 5 (+135°), 6 (−135°). Le plafond reste le drapeau `v`.
export const ORIENTS = [
  { id: 0, label: 'Sol' }, { id: 1, label: 'Mur gauche' }, { id: 2, label: 'Mur droit' }, { id: 3, label: 'Plafond' },
  { id: 4, label: 'Incliné gauche 45°' }, { id: 5, label: 'Incliné droit 45°' }, { id: 6, label: 'Surplomb gauche 135°' }, { id: 7, label: 'Surplomb droit 135°' },
];
const D45 = Math.PI / 4;
const ORI_ANGLE = [0, 2 * D45, -2 * D45, 4 * D45, D45, -D45, 3 * D45, -3 * D45];      // par id d'orientation (le plafond : voir oriAngle)
// Valeur de tile.o -> id d'orientation, et inverse.
export const O_TO_ORI = [0, 1, 2, 4, 5, 6, 7];
export const ORI_TO_O = [0, 1, 2, 0, 3, 4, 5, 6];
export const MAX_O = 6;
export const oriAngle = (code, other = 0) => (code === 3 ? (other === 2 || other === 5 || other === 7 ? -Math.PI : Math.PI) : ORI_ANGLE[code] || 0);
// Roulis (rad) d'une pièce posée avec tile.o.
export const rollOfO = (o) => ORI_ANGLE[O_TO_ORI[o | 0]] || 0;
export const tileOri = (tile) => (tile.v ? 3 : O_TO_ORI[tile.o | 0] || 0);
// Passages d'une orientation à une autre : « 01 » = du sol au mur gauche… Franche : 1 case ; douce : 2×2 (la route dans la colonne de gauche).
export const ROLL_PASSAGES = ['01', '10', '02', '20', '13', '31', '23', '32'];
// Phase 3 : passages de 45° entre deux orientations voisines de l'anneau 0 · 4 · 1 · 6 · 3 · 7 · 2 · 5 · 0 (une case, progressifs : deux fois moins de roulis qu'une franche).
export const ROLL_PASSAGES45 = ['04', '40', '41', '14', '16', '61', '63', '36', '37', '73', '72', '27', '25', '52', '50', '05'];
const ORI_NAME = ['sol', 'mur gauche', 'mur droit', 'plafond', 'incliné gauche', 'incliné droit', 'surplomb gauche', 'surplomb droit'];
export const ORI_NAMES = ORI_NAME;
for (const long of [false, true]) {
  for (const pas of ROLL_PASSAGES) {
    const a = +pas[0], b = +pas[1];
    gen(`tr${pas}${long ? 'l' : 's'}`, {
      label: `Transition ${ORI_NAME[a]} → ${ORI_NAME[b]}${long ? ' (douce 2×2)' : ''}`, kind: 'ribbon', size: long ? 2 : 1, rise: 0, clearance: 2, below: 2,
      roll: [a, b], rollLong: long, noRails: true,
      // Entre un mur et le plafond, la gravité suit la route (comme un revêtement « Inversion de gravité ») : sans cela la voiture
      // tomberait du plafond, ou resterait en gravité inversée en revenant sur le mur.
      ...(a === 3 || b === 3 ? { autoFlip: true } : {}),
    });
  }
}
// (phase 3 : à la suite de GEN_IDS dans PIECE_ORDER, jamais avant : l'index d'un type est celui des circuits sauvegardés)
export const GEN45_IDS = [];
const gen45 = (id, def) => { PIECES[id] = def; GEN45_IDS.push(id); };
for (const pas of ROLL_PASSAGES45) {
  const a = +pas[0], b = +pas[1];
  gen45(`tr${pas}s`, { label: `Transition ${ORI_NAME[a]} → ${ORI_NAME[b]} (45°)`, kind: 'ribbon', size: 1, rise: 0, clearance: 2, below: 2, roll: [a, b], rollLong: false, noRails: true });
}
// ---- 0.12.0 : familles complètes (largeur × inclinaison × profil, virages très grands inclinés, virages relevés inclinés) ---------------------------
// Chaque famille de l'éditeur (families.js) a maintenant toutes ses combinaisons, sauf celles que la géométrie interdit (documentées là-bas). Types
// GÉNÉRÉS, rangés dans FAMILY12_IDS dans un ordre figé (PIECE_ORDER : seulement ajouter à la suite).
//  Largeur : étroite (12 m, hw 6, mêmes empreintes que la route normale) et large (56 m, hw 28). Une route large occupe 3 colonnes : sa ligne droite fait
//  3×3 et son « inclinaison » est une PENTE (niveaux par case) : en montée 1 elle gagne 3 niveaux, comme trois pentes 1 à la suite. Ses virages gardent les rayons
//  de la route normale (grand 48 m, très grand 80 m, géant 144 m) avec une empreinte plus grande d'une case : l'entrée est au milieu de trois colonnes (arcOff,
//  voir arcParams). Pas de virage serré large (rayon 16 m < demi-largeur 28 m). Les routes étroites et larges ne se posent ni à l'envers, ni sur un mur
//  (noV, flagAllowed) : leurs bordures, portiques et rubans supposent 24 m de chaussée.
export const FAMILY12_IDS = [];
const gen12 = (id, def) => { PIECES[id] = def; FAMILY12_IDS.push(id); };
const W_HW = { n: [6, 6], w: [28, 28] };
const W_TXT = { n: 'étroite', w: 'large' };
// Raccords doux en S de 2 et 4 niveaux (route normale), qui manquaient à la famille Courbe.
for (const r of [2, 4]) gen12('crs' + rtag(r), { label: `Courbe en S · montée ${rtxt(r)}`, kind: 'line', size: 1, rise: r, prof: 's' });
for (const r of [2, 4]) gen12('cds' + rtag(r), { label: `Courbe en S · descente ${rtxt(r)}`, kind: 'line', size: 1, rise: -r, prof: 's' });
// Lignes droites et courbes étroites (1 case) et larges (3×3 : montée ×3).
for (const w of ['n', 'w']) {
  const size = w === 'w' ? 3 : 1, k = size, wl = W_TXT[w];
  for (const r of RISES) gen12(`${w}slU${rtag(r)}`, { label: `Route ${wl} · montée ${rtxt(r)}`, kind: 'line', size, rise: r * k, hw: W_HW[w], noV: true });
  for (const r of RISES) gen12(`${w}slD${rtag(r)}`, { label: `Route ${wl} · descente ${rtxt(r)}`, kind: 'line', size, rise: -r * k, hw: W_HW[w], noV: true });
  for (const [pre, sg, prof, lab] of [['crv', 1, 'i', 'début de montée'], ['cro', 1, 'o', 'fin de montée'], ['crs', 1, 's', 'montée en S'], ['cdi', -1, 'i', 'début de descente'], ['cdo', -1, 'o', 'fin de descente'], ['cds', -1, 's', 'descente en S']]) {
    for (const r of RISES) gen12(`${w}${pre}${rtag(r)}`, { label: `Courbe ${wl} · ${lab} ${rtxt(r)}`, kind: 'line', size, rise: sg * r * k, prof, hw: W_HW[w], noV: true });
  }
}
// Changement de largeur qui manquait : de la route étroite à la route large (12 → 56 m ; tourné d'un demi-tour : 56 → 12).
gen12('wideInN', { label: 'Élargissement depuis étroite', kind: 'line', size: 3, rise: 0, hw: [6, 28], noV: true });
// Virages : très grand (3×3, 80 m) incliné, comme les autres rayons.
for (const [pre, mir, dn, lab] of [['cvHuge', 1, 1, 'montant'], ['cvHugeL', -1, 1, 'montant ↰'], ['cvdHuge', 1, -1, 'descendant'], ['cvdHugeL', -1, -1, 'descendant ↰']]) {
  for (const r of RISES) gen12(pre + rtag(r), { label: `Très grand virage ${lab} · ${rtxt(r)}`, kind: 'arc', size: 3, rise: dn * r, ...(mir < 0 ? { mirror: -1 } : {}) });
}
// Virages étroits (mêmes empreintes et rayons que la route normale) et larges (rayon de la route normale, empreinte +1 case), plats et inclinés.
const TURN_SIZES = { s: [1, 'serré'], m: [2, 'grand'], l: [3, 'très grand'], xl: [5, 'géant'] };
const TURN_TAG = { s: '', m: 'Big', l: 'Huge', xl: 'Giant' };
const TURN_FLAT = { s: 'curve', m: 'bigcurve', l: 'hugecurve', xl: 'giantcurve' };
for (const w of ['n', 'w']) {
  for (const [sz, [size0, lab]] of Object.entries(TURN_SIZES)) {
    if (w === 'w' && sz === 's') continue;
    const size = w === 'w' ? size0 + 1 : size0, extra = { hw: W_HW[w], noV: true, ...(w === 'w' ? { arcOff: 1 } : {}) };
    gen12(w + TURN_FLAT[sz], { label: `Virage ${lab} · route ${W_TXT[w]}`, kind: 'arc', size, rise: 0, ...extra });
    for (const [mid, mir, dn, sens] of [['', 1, 1, 'montant'], ['L', -1, 1, 'montant ↰'], ['d', 1, -1, 'descendant'], ['dL', -1, -1, 'descendant ↰']]) {
      const pre = mid.startsWith('d') ? `${w}cvd${TURN_TAG[sz]}${mid.slice(1)}` : `${w}cv${TURN_TAG[sz]}${mid}`;
      for (const r of RISES) gen12(pre + rtag(r), { label: `Virage ${lab} ${sens} · ${rtxt(r)} · route ${W_TXT[w]}`, kind: 'arc', size, rise: dn * r, ...(mir < 0 ? { mirror: -1 } : {}), ...extra });
    }
  }
}
// Virages relevés inclinés (grand, très grand, géant) : la route penche vers l'intérieur ET monte ou descend (hélice relevée), ↱ / ↰.
for (const [base, size, bank, lab] of [['bank', 2, 0.42, 'grand'], ['bankBig', 3, 0.5, 'très grand'], ['bankGiant', 5, 0.5, 'géant']]) {
  for (const [mid, mir, dn, sens] of [['U', 1, 1, 'montant'], ['UL', -1, 1, 'montant ↰'], ['D', 1, -1, 'descendant'], ['DL', -1, -1, 'descendant ↰']]) {
    for (const r of RISES) gen12(`${base}${mid}${rtag(r)}`, { label: `Virage ${lab} relevé ${sens} · ${rtxt(r)}`, kind: 'ribbon', size, rise: dn * r, clearance: 2 + Math.max(0, Math.ceil(dn * r)), arc: true, bank, ...(mir < 0 ? { mirror: -1 } : {}) });
  }
}
// Transitions de 90° entre orientations inclinées (45° ↔ 135° du même côté, et entre les deux côtés en passant par le haut ou le bas : 4·6, 6·7, 7·5, 5·4) :
// la famille Transition avait les 90° autour du sol et du plafond, pas ceux-là. Mêmes formes (franche 1 case, douce 2×2) que les autres 90°.
export const ROLL_PASSAGES90D = ['46', '64', '67', '76', '75', '57', '54', '45'];
for (const long of [false, true]) {
  for (const pas of ROLL_PASSAGES90D) {
    const a = +pas[0], b = +pas[1];
    gen12(`tr${pas}${long ? 'l' : 's'}`, { label: `Transition ${ORI_NAME[a]} → ${ORI_NAME[b]}${long ? ' (douce 2×2)' : ''}`, kind: 'ribbon', size: long ? 2 : 1, rise: 0, clearance: 2, below: 2, roll: [a, b], rollLong: long, noRails: true });
  }
}
// Chicane rapide (4×4) au grand décalage de deux colonnes, qui manquait à la famille Chicane.
gen12('sbendFastWide', { label: 'Grand S rapide →', kind: 'sbend', size: 4, rise: 0, mirror: 1, shift: 2 });
gen12('sbendFastWideL', { label: 'Grand S rapide ←', kind: 'sbend', size: 4, rise: 0, mirror: -1, shift: 2 });
PIECES.sbendFastWide.rollable = PIECES.sbendFastWideL.rollable = true;      // (comme les autres chicanes : wall-ride, voir plus haut)

// ---- PROTOTYPE « élan » -------------------------------------------------------------------------------------------------------------------
// Largeurs : les demi-largeurs écrites pour la route de 24 m (hw 6, 12, 28) suivent la route actuelle (ROAD_HALF).
{ const F = ROAD_HALF / 12; for (const p of Object.values(PIECES)) if (p.hw) p.hw = p.hw.map((v) => v * F); }
// Pentes de terrain : dalles roulables d'un bord à l'autre (pas de route, pas de bordure), qui se posent côte à côte sans couture pour bâtir
// collines, plateaux et cuvettes. Forme (u : de gauche à droite, w : de l'arrière vers l'avant, 0..1) :
//   pente   h = S·w            pied   h = (S/2)·w²  (plat → pente S)     sommet  h = S·(w − w²/2)  (pente S → plat)
//   coin extérieur  h = S·min(u, w)  (angle saillant d'un plateau)       coin intérieur  h = S·max(u, w)  (angle rentrant)
// S = inclinaison en niveaux par case (1 ou 2) ; la hauteur totale (rise) est S, ou S/2 pour le pied et le sommet.
export const TERRAIN_IDS = [];
for (const S of [1, 2]) {
  for (const [pre, lab, form, rise] of [['tsl', 'Pente de terrain', 'ramp', S], ['tin', 'Pied de pente', 'in', S / 2], ['tout', 'Haut de pente', 'out', S / 2], ['tcx', 'Coin extérieur de pente', 'outer', S], ['tcv', 'Coin intérieur de pente', 'inner', S]]) {
    const id = pre + S;
    PIECES[id] = { label: `${lab} · ${S}`, kind: 'area', size: 1, rise, terrain: form, slopeS: S };
    TERRAIN_IDS.push(id);
  }
}
// PROTOTYPE « élan » (2) : demi-pentes en diagonale. Même profil que la pente (S·w), mais l'emprise est un TRIANGLE (la case coupée en diagonale) :
// elles bordent une zone en pente d'un contour à 45°, comme la plaque triangle borde une zone plate. B = bord bas entier, H = bord haut entier ; L / R = côté gardé.
for (const S of [1, 2]) {
  for (const [f, lab] of [['dBL', 'bas, gauche'], ['dBR', 'bas, droite'], ['dHL', 'haut, gauche'], ['dHR', 'haut, droite']]) {
    const id = 'tdg' + f.slice(1) + S;
    PIECES[id] = { label: `Demi-pente en diagonale (${lab}) · ${S}`, kind: 'area', size: 1, rise: S, terrain: f, slopeS: S, edgeMask: { dBL: 12, dBR: 6, dHL: 9, dHR: 3 }[f] };
    TERRAIN_IDS.push(id);
  }
}
// PROTOTYPE « élan » (2) : quart de tube de zone : arc de cercle qui monte de QP_RISE niveaux sur une case, de plat à ~77° au bord haut. Le coin intérieur est une
// cuvette (le profil tourne autour du coin bas), le coin extérieur un dôme arrondi. Posé face à une pente, c'est un demi-tube géant.
export const QP_RISE = 4;
for (const [id, f, lab] of [['tqp', 'qp', 'Quart de tube'], ['tqpo', 'qpo', 'Quart de tube · coin extérieur'], ['tqpi', 'qpi', 'Quart de tube · coin intérieur']]) {
  PIECES[id] = { label: lab, kind: 'area', size: 1, rise: QP_RISE, terrain: f, slopeS: QP_RISE };
  TERRAIN_IDS.push(id);
}
// Profil du quart de tube (en niveaux) et sa dérivée, t ∈ [0, 1] le long de la case.
const QP_TAU = (QP_RISE * LEVEL_H) / CELL, QP_RC = (CELL * (1 + QP_TAU * QP_TAU)) / (2 * QP_TAU);
function qpF(t, o) {
  const x = t * CELL, r = Math.sqrt(QP_RC * QP_RC - x * x);
  o.f = (QP_RC - r) / LEVEL_H; o.d = (x * CELL) / r / LEVEL_H;
  return o;
}
const QF = { f: 0, d: 0 };
// Emprise d'une pente de terrain (les demi-pentes en diagonale n'en couvrent que la moitié).
export function terrainIn(p, u, w) {
  const e = 1e-6;
  switch (p.terrain) {
    case 'dBL': return u + w <= 1 + e;
    case 'dBR': return u >= w - e;
    case 'dHL': return u <= w + e;
    case 'dHR': return u + w >= 1 - e;
    default: return true;
  }
}
// Hauteur (en niveaux) et dérivées d'une pente de terrain au point (u, w).
export function terrainH(p, u, w, out) {
  u = u < 0 ? 0 : u > 1 ? 1 : u; w = w < 0 ? 0 : w > 1 ? 1 : w;
  const S = p.slopeS;
  switch (p.terrain) {
    case 'ramp': out.H = S * w; out.Hu = 0; out.Hw = S; break;
    case 'in': out.H = (S / 2) * w * w; out.Hu = 0; out.Hw = S * w; break;
    case 'out': out.H = S * (w - (w * w) / 2); out.Hu = 0; out.Hw = S * (1 - w); break;
    case 'outer': if (u < w) { out.H = S * u; out.Hu = S; out.Hw = 0; } else { out.H = S * w; out.Hu = 0; out.Hw = S; } break;
    case 'inner': if (u > w) { out.H = S * u; out.Hu = S; out.Hw = 0; } else { out.H = S * w; out.Hu = 0; out.Hw = S; } break;
    case 'qp': qpF(w, QF); out.H = QF.f; out.Hu = 0; out.Hw = QF.d; break;
    case 'qpi': {      // cuvette : le profil tourne autour du coin bas (u = w = 0)
      const r = Math.sqrt(u * u + w * w);
      if (r >= 1) { out.H = QP_RISE; out.Hu = 0; out.Hw = 0; break; }
      qpF(r, QF); out.H = QF.f;
      out.Hu = r > 1e-9 ? (QF.d * u) / r : 0; out.Hw = r > 1e-9 ? (QF.d * w) / r : 0;
      break;
    }
    case 'qpo': {      // dôme : le profil tourne autour du coin haut (u = w = 1)
      const a = 1 - u, b = 1 - w, q = Math.sqrt(a * a + b * b), r = 1 - q;
      if (r <= 0) { out.H = 0; out.Hu = 0; out.Hw = 0; break; }
      qpF(r, QF); out.H = QF.f;
      out.Hu = q > 1e-9 ? (QF.d * a) / q : 0; out.Hw = q > 1e-9 ? (QF.d * b) / q : 0;
      break;
    }
    default: out.H = S * w; out.Hu = 0; out.Hw = S; break;      // demi-pentes en diagonale : le profil de la pente
  }
  return out;
}
const TH = { H: 0, Hu: 0, Hw: 0 };

// Anciens types de la 0.9.2 (routes « sur le côté ») : toujours lisibles, convertis à la lecture en pièce + orientation.
//   rollL / rollR : transitions sol → mur droit / gauche ;  sideL / sideR : ligne droite sur un mur droit / gauche.
export const LEGACY_TILE = {
  rollL: { t: 'tr02s' }, rollR: { t: 'tr01s' },
  sideL: { t: 'straight', o: 2 }, sideR: { t: 'straight', o: 1 },
};

// Rayon de l'anneau (turbo / checkpoint aérien) et hauteur de son centre au-dessus du niveau.
export const RING_R = 7;
export const RING_Y = 6;

// Anciennes pièces de la v1.0 devenues des revêtements sur une ligne droite.
export const LEGACY_SURFACE = { boost: 'boost', ice: 'ice' };
// Pièces retirées (gardées dans PIECE_ORDER pour lire les anciens codes) : remplacées.
export const LEGACY_PIECE = { halfpipe: 'straight' };

// Ordre utilisé pour la sérialisation : ne jamais réordonner, seulement ajouter.
export const PIECE_ORDER = [
  'straight', 'curve', 'bigcurve', 'slope', 'steep', 'boost',
  'checkpoint', 'start', 'finish', 'platform', 'ice', 'loop', 'loopL',
  'loopBig', 'loopBigL', 'loopDouble', 'loopDoubleL', 'twist', 'ramp90', 'wall', 'crest90',
  'bank', 'bankBig', 'halfpipe', 'tube', 'cork', 'corkL', 'fork', 'forkL', 'ring', 'cpRing', 'cpCurve', 'gentle',
  'tubeIn', 'tubeMid',
  // Phase 2 (à la suite : ne jamais réordonner)
  'steep4', 'hugecurve', 'cv05', 'cv1', 'cv2', 'cv4', 'cvBig05', 'cvBig1', 'cvBig2', 'cvBig4',
  'loopBigDouble', 'loopBigDoubleL', 'loopTriple', 'loopTripleL', 'loopBigTriple', 'loopBigTripleL',
  'cvL05', 'cvL1', 'cvL2', 'cvL4', 'cvBigL05', 'cvBigL1', 'cvBigL2', 'cvBigL4',
  // 0.9.2 (à la suite : ne jamais réordonner)
  'crv05', 'crv1', 'crv2', 'crv4', 'rollL', 'rollR', 'sideL', 'sideR',
  // 0.9.3 (à la suite : ne jamais réordonner ; l'ordre est celui de GEN_IDS, vérifié par les tests)
  ...GEN_IDS,
  // Phase 3 (0.9.62) : transitions de 45° (à la suite : ne jamais réordonner)
  ...GEN45_IDS,
  // 0.9.67 (à la suite : ne jamais réordonner)
  'giantcurve',
  // 0.9.68 : chicanes (à la suite : ne jamais réordonner)
  'sbend', 'sbendL', 'sbendLong', 'sbendLongL', 'sbendFast', 'sbendFastL', 'sbendWide', 'sbendWideL',
  // 0.9.69 : plaques (à la suite : ne jamais réordonner)
  'plate2', 'plate3', 'tri1', 'tri2', 'tri3', 'sec1', 'sec2', 'sec3',
  // 0.9.70 : largeur de route variable (à la suite : ne jamais réordonner)
  'narrow', 'narrowIn', 'wideIn', 'wide',
  // 0.9.71 : carrefours (à la suite : ne jamais réordonner)
  'cross', 'tee',
  // 0.9.72 : looping modulaire, tube en virage (à la suite : ne jamais réordonner)
  'loopTop', 'loopTopL', 'tubeTurn', 'tubeTurnL',
  // 0.11.4 : virage géant relevé et inclinés (à la suite : ne jamais réordonner)
  ...GIANT_IDS,
  // 0.12.0 : familles complètes (à la suite : ne jamais réordonner ; l'ordre est celui de FAMILY12_IDS)
  ...FAMILY12_IDS,
  // PROTOTYPE « élan » : pentes de terrain
  ...TERRAIN_IDS,
  'startW', 'finishW', 'startZ', 'finishZ', 'wideInR', 'wideInL', 'forkLong', 'forkLongL',      // PROTOTYPE « élan » (2)
];

// Revêtements. def/min/max : paramètre en % (intensité). inv : autorisé à l'envers.
// flat : pièces plates uniquement. c : couleurs [faible, normal, fort].
export const SURFACES = {
  '':      { label: 'Normal' },
  ice:     { label: 'Verglas', param: 'Glisse', def: 100, min: 25, max: 200, c: ['#d7f1fb', '#a7e0f5', '#6cc8f0'] },
  boost:   { label: 'Accélérateur', param: 'Puissance', def: 100, min: 5, max: 200, inv: true, c: ['#3a7bff', '#36e9ff', '#fff25a'] },
  bounce:  { label: 'Rebond', param: 'Hauteur', def: 100, min: 30, max: 200, flat: true, c: ['#a05fff', '#ff5fd2', '#ff9f5f'] },
  // 0.9 : plus de réglage, l'aimant colle toujours au maximum.
  magnet:  { label: 'Aimant', c: ['#b48cff', '#b48cff', '#b48cff'] },
  drift:   { label: 'Dérive', param: 'Glisse', def: 100, min: 30, max: 200, c: ['#ffb84d', '#ff8c42', '#ff5a3c'] },
  slow:    { label: 'Ralentisseur', param: 'Freinage', def: 100, min: 30, max: 300, inv: true, c: ['#ffc84d', '#ff6b57', '#c4172e'] },
  wind:    { label: 'Vent latéral', param: '← Force →', def: 150, min: 1, max: 200, c: ['#7fe9ff', '#bfefff', '#ffffff'] },
  gravity: { label: 'Gravité', param: 'Gravité', def: 40, min: 15, max: 250, c: ['#7dffb2', '#a7ffe0', '#b06bff'] },
  moto:    { label: 'Plaque moto', c: ['#ff9f1c', '#ff9f1c', '#ff9f1c'] },
  // v1.5
  water:   { label: 'Eau', flat: true, c: ['#3fa7ff', '#3fa7ff', '#3fa7ff'] },
  boat:    { label: 'Plaque bateau', flat: true, c: ['#3fd0ff', '#3fd0ff', '#3fd0ff'] },
  glider:  { label: 'Plaque deltaplane', c: ['#f5f5f5', '#f5f5f5', '#f5f5f5'] },
  // 0.9 : inverse le sens de la gravité (une 2e plaque la remet à l'endroit).
  flip:    { label: 'Inversion de gravité', c: ['#ff4fd8', '#ff4fd8', '#ff4fd8'] },
  // Phase 3 : réglage de -200 à +200 km/h (p = 1 → -200, p = 101 → 0, p = 201 → +200 ; 2 km/h par cran).
  conveyor: { label: 'Tapis roulant', param: '↓ Vitesse ↑', def: 150, min: 1, max: 201, c: ['#ffd23e', '#ffd23e', '#ffd23e'] },
  spring:  { label: 'Ressort latéral', param: '← Force →', def: 150, min: 1, max: 200, c: ['#5dff8a', '#5dff8a', '#5dff8a'] },
  // Phase 3 : plus de vitesse mini. La dalle cède après `p` centièmes de seconde de contact cumulé (150 = 1,5 s), puis n'a plus de collision.
  glass:   { label: 'Verre fragile', param: 'Résiste', def: 150, min: 30, max: 500, inv: true, c: ['#d9f4ff', '#a8e4ff', '#6fcfff'] },
  powder:  { label: 'Poudreuse', param: 'Épaisseur', def: 100, min: 30, max: 250, inv: true, c: ['#ffffff', '#e4f1ff', '#bcd9ff'] },
  reverse: { label: 'Volant inversé', c: ['#c05fff', '#c05fff', '#c05fff'] },
  cut:     { label: 'Moteur coupé', c: ['#ff3b3b', '#ff3b3b', '#ff3b3b'] },
};
// Revêtements proposés dans l'éditeur (une seule entrée par revêtement : plus de doublons « Tapis roulant » / « Volant inversé »).
export const SURFACE_ORDER = ['', 'ice', 'boost', 'bounce', 'magnet', 'drift', 'slow', 'wind', 'gravity', 'moto', 'water', 'boat', 'glider', 'flip', 'conveyor', 'spring', 'glass', 'powder', 'reverse', 'cut'];
// Ordre de SÉRIALISATION des revêtements : ne jamais réordonner ni retirer, seulement ajouter (les anciens codes de circuit
// s'y réfèrent par numéro). « tread » et « invert » sont d'anciens doublons : on sait encore les lire, on ne les propose plus.
export const SURFACE_CODES = ['', 'ice', 'boost', 'bounce', 'sand', 'magnet', 'mud', 'drift', 'slow', 'wind', 'gravity', 'moto', 'water', 'boat', 'glider', 'flip', 'conveyor', 'tread', 'spring', 'glass', 'powder', 'reverse', 'invert', 'cut'];
export const SURFACE_ALIAS = { tread: 'conveyor', invert: 'reverse' };
// Plaques de transformation : véhicule obtenu (repasser sur la même plaque ramène la voiture).
export const PLATES = { moto: 'moto', boat: 'boat', glider: 'glider' };

export function tileParam(tile) {
  const S = SURFACES[tile.s];
  if (!S || S.def == null) return 100;
  return tile.p || S.def;
}

// Vitesse du tapis roulant (m/s, signée) pour un réglage p : -200 km/h à +200 km/h.
export const beltSpeed = (p) => ((p - 101) / 100) * SURF_PHYS.belt;
// Durée de contact cumulé (s) avant que le verre fragile ne cède.
export const glassSeconds = (p) => p / 100;
// Hauteur sous voûte d'un tunnel (m) au-dessus de la chaussée : le tunnel est fermé par des parois et un toit.
export const TUNNEL_TOP = ROAD_HALF + RAIL_W + 0.9;

// Valeur d'un réglage de revêtement avec une unité réelle quand elle existe (km/h, m/s², m, s), sinon en %.
const fmt1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
export function paramText(s, p) {
  const S = SURFACES[s];
  if (!S || S.def == null) return '';
  const v = p || S.def;
  switch (s) {
    case 'conveyor': { const k = Math.round(2 * (v - 101)); return `${k > 0 ? '+' : ''}${k} km/h`; }
    case 'wind': { const a = ((v - 100) / 100) * SURF_PHYS.wind; return Math.abs(a) < 0.05 ? 'nul' : `${a > 0 ? '→' : '←'} ${fmt1(Math.abs(a))} m/s²`; }
    case 'spring': { const k = ((v - 100) / 100) * SURF_PHYS.spring * 3.6; return Math.abs(k) < 0.5 ? 'nulle' : `${k > 0 ? '→' : '←'} ${Math.round(Math.abs(k))} km/h`; }
    case 'glass': return `${fmt1(glassSeconds(v))} s`;
    case 'boost': return `≈ +${Math.round(SURF_PHYS.boostAccel * (v / 100) * SURF_PHYS.boostTime * 3.6)} km/h`;
    case 'bounce': { const vb = SURF_PHYS.bounce * (v / 100); return `${fmt1(vb * vb / (2 * SURF_PHYS.gravity))} m`; }
    case 'gravity': return `${fmt1(SURF_PHYS.gravity * (v / 100))} m/s²`;
    default: return `${v} %`;
  }
}

export function isRibbonKind(type) {
  const k = PIECES[type].kind;
  return k === 'ribbon' || k === 'loop';
}

// Route « sur le côté » : roulée à 90° autour de son axe (mur gauche / droit, ou transition d'orientation). La gravité ne change pas :
// l’appui vient de la vitesse (voir physics/ribbon.js, SIDE_DROP).
export function isSideTile(tile) {
  const p = PIECES[tile.t];
  return !!(tile.o || p.roll);
}

// Route roulée (mur, 45°, surplomb, transitions) ou pièce « attraction » qui tourne autour de son axe (loopings, vrilles, tire-bouchons, sommet de looping
// modulaire) : la projection au sol de son tracé ne dit rien du virage à prendre. Le pilote automatique n'y règle pas sa vitesse sur cette projection.
// (Jusqu'à PHYS_VER 36, `headingGuided` : la route y guidait aussi le cap de la voiture. PHYS_VER 37 : plus aucune aide, il faut braquer.)
export function rolledRibbon(tile) {
  const p = PIECES[tile.t];
  return !!(tile.o || p.roll || p.rollable || p.loopTop);
}

// Une ligne ou un virage posé sur un mur (tile.o) se parcourt en mode ruban, comme une transition.
export const isOriented = (tile) => !!tile.o && (PIECES[tile.t].kind === 'line' || PIECES[tile.t].kind === 'arc' || !!PIECES[tile.t].rollable);
// Branché par ribbons.js (qui connaît la géométrie) : (type, val) -> la pièce roulée tient-elle dans son empreinte ?
export const rollFitHook = { fits: null };

// Sol roulable (physique « au sol ») ? Les rubans, les routes sur un mur et les routes à l'envers ne le sont pas.
export function isFloor(tile) {
  const k = PIECES[tile.t].kind;
  return !tile.v && !tile.o && k !== 'ribbon' && k !== 'ring';
}

// Sol « au plafond » (pièce posée à l'envers) : roulable seulement en gravité inversée.
export function isCeilingFloor(tile) {
  const k = PIECES[tile.t].kind;
  return !!tile.v && !tile.o && k !== 'ribbon' && k !== 'ring';
}

// Pièce parcourue en mode ruban (au moins en partie) ?
export function isRibbon(tile) {
  return isRibbonKind(tile.t) || isOriented(tile);
}

// Sans bordures : choix de la pièce, pièces à plan vertical, ou route sur un mur (les rebords sortiraient sur le côté).
export const hasNoRails = (tile) => !!(tile.nb || tile.o || PIECES[tile.t].noRails);

// Options qui ne vont pas ensemble : { drapeau : [drapeaux incompatibles avec lui] } (relation symétrique ; le mouvement et le tunnel, eux, cohabitent).
// C'est la SEULE description de ces exclusions ; trois comportements s'en déduisent :
//   - flagAllowed : sur une pièce où l'un est déjà posé, l'autre est refusé ;
//   - Track.toggleFlag : le plafond (v) et l'orientation (o) retirent les incompatibles (le dernier choix l'emporte) ;
//   - armOption : avant la pose, chaque option choisie retire les incompatibles.
// Cas particulier : un checkpoint de valeur 2 (l'ancien anneau aérien) est aussi incompatible avec le plafond.
export const OPTION_CONFLICTS = {
  v: ['o', 'tn', 'mv', 'tb'],
  o: ['v', 'tn', 'mv', 'cp', 'tb'],
  tn: ['v', 'o', 'cp', 'tb'],
  mv: ['v', 'o', 'cp', 'tb'],
  cp: ['o', 'tn', 'mv', 'tb'],
  tb: ['v', 'o', 'tn', 'mv', 'cp'],
};
const hasConflict = (flag, tile) => !!tile && OPTION_CONFLICTS[flag].some((f) => tile[f]);

// Retire de `opts` (une pièce ou un jeu d'options) tout ce qui est incompatible avec `flag` : c'est ce que fait « le dernier choix l'emporte ».
// Un mouvement retiré perd aussi ses réglages (vitesse, amplitude) quand l'objet en porte.
export function clearConflicts(opts, flag) {
  for (const f of OPTION_CONFLICTS[flag] || []) {
    opts[f] = 0;
    if (f === 'mv' && 'ms' in opts) { opts.ms = 0; opts.ma = 0; }
  }
  if (flag === 'v' && opts.cp === 2) opts.cp = 0;            // l'anneau aérien ne va pas au plafond
  if (flag === 'cp' && opts.cp === 2) opts.v = 0;
  return opts;
}

// Options « armées » dans l'éditeur avant la pose (elles s'ajoutent à la pièce choisie, aperçu compris) : bascule l'option `flag` (valeur `val` pour les
// choix exclusifs : orientation, checkpoint, thème, mouvement) et retire ce qui lui est incompatible. Renvoie un nouvel objet.
export function armOption(opts, flag, val) {
  const o = { v: 0, o: 0, nb: 0, tn: 0, mv: 0, cp: 0, tb: 0, th: 0, gs: 0, eb: 0, ...opts };
  if (flag === 'o') {
    // Orientation : sol, mur gauche (1), mur droit (2) ; le plafond est le drapeau v. Un seul choix à la fois.
    o.o = val === 0 || o.o === val ? 0 : val;
    if (val === 0) o.v = 0;                                   // « Sol » : remet aussi la pièce à l'endroit
  } else {
    const bool = flag === 'v' || flag === 'nb' || flag === 'tn';
    if (bool) o[flag] = o[flag] ? 0 : 1; else o[flag] = o[flag] === val ? 0 : val;
  }
  if (o[flag]) clearConflicts(o, flag);
  return o;
}

// Drapeaux possibles : v (à l'envers), nb (sans bordures), tn (tunnel), mv (mouvement 1/2/3),
// cp (checkpoint : 1 portique, 2 anneau aérien), th (thème visuel), gs (style du portique, visuel : 0.9.68).
export function flagAllowed(type, flag, tile = null, val = 0) {
  const p = PIECES[type];
  if (!p) return false;
  const lineLike = p.kind === 'line' || p.kind === 'arc';
  // 0.9 : toutes les pièces peuvent être posées à l'envers (retournées sous leur niveau). 0.12.0 : sauf les nouvelles routes étroites et larges (noV).
  if (flag === 'v') return !p.noV;
  // Phase 2 : le thème est purement visuel, toute pièce de route en profite.
  if (flag === 'th') return p.kind !== 'ring';
  // 0.9.68 : style du portique (visuel) : là où il y a un portique (départ, arrivée, checkpoint en pièce ou en option sur une route). Sans pièce
  // posée (choix d'options avant la pose), toute ligne ou tout virage, qui peut recevoir l'option Checkpoint.
  // 0.9.70 : route de largeur variable : à l'envers, sans bordures, thème ; pas de tunnel, de mur, de mouvement, de checkpoint ni d'anneau (ils supposent 24 m de chaussée).
  if (p.hw && flag !== 'nb') return false;
  // 0.9.69 : bordures d'une plaque (masque de bits, un par bord : voir plateEdges).
  if (flag === 'eb') return p.kind === 'area' && (val | 0) >= 0 && (val | 0) <= 15;      // (le masque est ensuite ramené aux bords de la forme : Track.normalize)
  if (flag === 'gs') {
    if (!(val >= 0 && val < GATE_STYLES.length) || !lineLike || p.kind === 'ring') return false;
    if (p.special === 'start' || p.special === 'finish' || p.special === 'checkpoint') return true;
    return !tile || tile.cp === 1;
  }
  if (p.kind === 'ring' || p.kind === 'fork') return false;
  // 0.9.71 : un carrefour se pose à l'envers ou sans bordures (thème : plus haut) ; rien d'autre.
  if (p.kind === 'junction') return flag === 'nb';
  // 0.9.68 : une chicane se pose à l'envers, sans bordures ou sous un tunnel (sa géométrie est une bande de route ordinaire) ; ni mouvement, ni checkpoint.
  // 0.11.3 : et sur un mur gauche ou droit (roulis, plus bas) : wall-ride qui monte ou descend.
  if (p.kind === 'sbend' && flag !== 'o') return flag === 'nb' || flag === 'tn';
  // 0.9.3 : orientation « mur gauche / droit » : une ligne ou un virage ordinaire peut être posé sur un mur (val 1 = gauche, 2 = droit).
  // Une route sur un mur n'a ni tunnel, ni checkpoint, ni anneau, ni mouvement, ni bordures ; le plafond (v) se choisit à part.
  // Phase 3 : le roulis (val 1..6 : ±90°, ±45°, ±135°) s'applique à toute ligne / tout virage ordinaire ET aux rubans « roulables » (loopings, tire-bouchons, vrilles, virages relevés)
  // dont la géométrie roulée tient dans l'empreinte de la pièce (ribbons.js : rollFits, branché par rollFitHook).
  if (flag === 'o') {
    if (!(val >= 1 && val <= MAX_O) || p.special || p.noRails || hasConflict('o', tile)) return false;
    if (lineLike) return true;
    return !!p.rollable && (!rollFitHook.fits || rollFitHook.fits(type, val));
  }
  // (0.9.68 : aussi le départ, l'arrivée et le checkpoint : portique sans bordures, comme sur une plaque)
  if (flag === 'nb') return !p.noRails && (lineLike || (p.kind === 'ribbon' && !type.startsWith('tube') && !p.loopTop));
  if (flag === 'tn') return lineLike && !p.special && !hasConflict('tn', tile);
  // Pièce mobile : route « simple » (droite, virage, pente, plateforme), pas à l'envers, pas de checkpoint dessus.
  if (flag === 'mv') return (lineLike || p.kind === 'area') && !p.special && !hasConflict('mv', tile);
  // Checkpoint en option : sur une route plate (ligne ou virage) ; l'anneau aérien seulement sur une ligne droite à l'endroit.
  if (flag === 'cp') {
    // 0.9.2 : le checkpoint est une simple case à cocher (portique sur route, balise sur plateforme). L'ancien anneau aérien (val 2)
    // n'est plus proposé ; les anciens circuits qui l'utilisent continuent de fonctionner (voir cpKind).
    if (!((lineLike || p.kind === 'area') && !p.special && !p.rise) || hasConflict('cp', tile)) return false;
    if (val === 2) return p.kind === 'line' && !(tile && tile.v);
    return true;
  }
  // Anneau turbo en option (Phase 3) : comme le checkpoint aérien, sur une ligne droite plate à l'endroit.
  if (flag === 'tb') return p.kind === 'line' && !p.special && !p.rise && !hasConflict('tb', tile);
  return false;
}

// Genre de checkpoint d'une pièce : 'gate' (portique), 'ring' (anneau aérien) ou null.
// Les anciennes pièces « Checkpoint » restent valables ; la nouvelle manière est l'option cp.
export function cpKind(tile) {
  const P = PIECES[tile.t];
  if (P.special === 'checkpoint') return P.kind === 'ring' ? 'ring' : 'gate';
  if (tile.cp === 2 && P.kind === 'line') return 'ring';
  if (tile.cp === 1 && (P.kind === 'line' || P.kind === 'arc')) return 'gate';
  if (tile.cp === 1 && P.kind === 'area') return 'pad';       // plateforme : balise au sol (pas de sens de route pour un portique)
  return null;
}

// ---- Pièces mobiles : paramètres (vitesse en %, amplitude) ----------------------------------------------------
//  Ascenseur : monte de `amp` niveaux et redescend ; Glissière : se décale de `amp` cases ; Rotation : tourne de `amp` degrés
//  (360 = tour complet continu, sinon va-et-vient). `speed` : 100 % = la période de base ; négatif = sens inverse (rotation).
export const MOVER = {
  1: { label: 'Ascenseur', period: 6, speed: { def: 100, min: 25, max: 300 }, amp: { def: 2, min: 0.5, max: 8, step: 0.5, unit: ' niv.' } },
  2: { label: 'Glissière', period: 5, speed: { def: 100, min: 25, max: 300 }, amp: { def: 1, min: 0.5, max: 3, step: 0.5, unit: ' case(s)' } },
  3: { label: 'Rotation', period: 12, speed: { def: 100, min: -300, max: 300 }, amp: { def: 360, min: 45, max: 360, step: 45, unit: '°' } },
};
export function moverParams(tile, out = {}) {
  const M = MOVER[tile.mv];
  out.speed = M ? (tile.ms || M.speed.def) : 0;
  out.amp = M ? (tile.ma || M.amp.def) : 0;
  return out;
}
// Valeurs bornées (renvoie 0 = « valeur par défaut » pour garder les codes de circuit compacts).
export function clampMover(mv, ms, ma) {
  const M = MOVER[mv];
  if (!M) return { ms: 0, ma: 0 };
  let s = Math.round(+ms || 0), a = Math.round((+ma || 0) * 2) / 2;
  if (s) {
    const lo = M.speed.min < 0 ? -M.speed.max : M.speed.min;
    s = Math.max(lo, Math.min(M.speed.max, s));
    if (M.speed.min < 0 && Math.abs(s) < 25) s = s < 0 ? -25 : 25;
    if (s === M.speed.def) s = 0;
  }
  if (a) { a = Math.max(M.amp.min, Math.min(M.amp.max, a)); if (a === M.amp.def) a = 0; }
  return { ms: s, ma: a };
}

// 0.9.68 : styles du portique de départ, d'arrivée ou de checkpoint (option « Portique », sans effet sur le jeu ni sur la signature).
export const GATE_STYLES = [
  { id: 0, label: 'Portique' },
  { id: 1, label: 'Ligne au sol' },
  { id: 2, label: 'Arche' },
  { id: 3, label: 'Pylônes' },
];

// Thèmes visuels d'une pièce (option « Thème », sans effet sur le jeu).
export const THEMES = [
  { id: 0, label: 'Classique' },
  { id: 1, label: 'Herbe' },
  { id: 2, label: 'Sable' },
  { id: 3, label: 'Roche' },
];

export function surfaceAllowed(type, s, o = 0) {
  if (!s) return true;
  const p = PIECES[type];
  const S = SURFACES[s];
  if (!p || !S) return false;
  return surfaceRule(p, S, s, o) === '';
}

// 0.9 : tous les revêtements vont sur toutes les pièces de route, sauf quelques cas
// physiquement impossibles. Renvoie '' si c'est permis, sinon la raison (tableau de
// compatibilité de l'éditeur). v (pièce à l'envers) ne change rien : au plafond, en
// gravité inversée, les revêtements marchent pareil.
export function surfaceRule(p, S, s, o = 0) {
  if (p.kind === 'ring') return 'pas de route dans un anneau';
  const curved = p.kind === 'loop' || p.kind === 'ribbon' || !!o;      // une route sur un mur n'est pas plate
  if (S.flat && (p.rise || curved)) return 'seulement sur du plat';
  // Phase 3 : l'eau va aussi sur le Départ (course commencée en bateau) ; la plaque bateau est elle-même sur l'eau.
  if (s === 'water' && (p.special === 'finish' || p.kind === 'fork')) return 'pas sur l’arrivée ni une bifurcation';
  return '';
}

export function baseY(tile) {
  return tile.l * LEVEL_H + ROAD_TOP;
}

export function tileCenter(tile, out = {}) {
  const h = PIECES[tile.t].size * HALF;
  out.x = tile.x * CELL + h;
  out.z = tile.z * CELL + h;
  return out;
}

const C = { x: 0, z: 0 };

// Monde -> local (position)
export function toLocal(tile, wx, wz, out) {
  tileCenter(tile, C);
  return toLocalVec(tile.r, wx - C.x, wz - C.z, out);
}

// Monde -> local (vecteur)
function toLocalVec(r, dx, dz, out) {
  switch (r & 3) {
    case 0: out.lx = dx; out.lz = dz; break;
    case 1: out.lx = dz; out.lz = -dx; break;
    case 2: out.lx = -dx; out.lz = -dz; break;
    default: out.lx = -dz; out.lz = dx;
  }
  return out;
}

// Local -> monde (vecteur)
export function rotVec(r, lx, lz, out) {
  switch (r & 3) {
    case 0: out.x = lx; out.z = lz; break;
    case 1: out.x = -lz; out.z = lx; break;
    case 2: out.x = -lx; out.z = -lz; break;
    default: out.x = lz; out.z = -lx;
  }
  return out;
}

export function localToWorld(tile, lx, lz, out = {}) {
  tileCenter(tile, C);
  const cx = C.x, cz = C.z;
  rotVec(tile.r, lx, lz, out);
  out.x += cx;
  out.z += cz;
  return out;
}

export function arcParams(p) {
  // Centre de l'arc au coin de la pièce, rayon (taille − ½) case : 16 m (1×1), 48 m (2×2), 80 m (3×3), 144 m (5×5).
  // 0.12.0 : virage de route large (arcOff 1) : l'entrée est au milieu des TROIS premières colonnes, le rayon celui de la route normale d'une case de moins.
  return { cx: p.size * HALF, cz: p.size * HALF, R: (p.size - 0.5 - (p.arcOff || 0)) * CELL };
}

// Échantillonne la géométrie au sol d'une pièce au point local (lx, lz).
//  d       : écart latéral signé par rapport à la ligne centrale
//  gx, gz  : gradient (local) de d
//  h       : altitude de la chaussée
//  n*      : normale locale de la chaussée
//  along   : progression 0..1 le long de la pièce
export function sampleLocal(tile, lx, lz, out) {
  const p = PIECES[tile.t];
  const half = p.size * HALF;
  out.inFootprint = lx >= -half && lx <= half && lz >= -half && lz <= half;
  const base = baseY(tile);
  out.nx = 0; out.ny = 1; out.nz = 0;
  out.h = base;
  out.gx = 1; out.gz = 0;
  if (p.kind === 'line') {
    const len = 2 * half;
    const rise = p.rise * LEVEL_H;
    let t = (half - lz) / len;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    out.d = lx;
    if (p.hw) widthRemap(p, lx, lz, half, out);
    // Profil vertical (voir V_PROFILES) : droite, entrée douce, sortie douce ou S. Pente = rise · H'(t) / longueur.
    out.h = base + rise * profH(p, t);
    const k = rise * profD(p, t) / len;
    const inv = 1 / Math.sqrt(1 + k * k);
    out.ny = inv; out.nz = k * inv;
    out.along = t;
  } else if (p.kind === 'arc') {
    const a = arcParams(p);
    // Version gauche (mirror < 0) : on calcule dans le repère miroir (x -> -x) puis on retourne les vecteurs.
    const mir = p.mirror < 0 ? -1 : 1;
    const dx = mir * lx - a.cx, dz = lz - a.cz;
    const dist = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    out.d = dist - a.R; out.gx = (mir * dx) / dist; out.gz = dz / dist;
    // 0.12.0 : virage étroit ou large (largeur constante) : même recalage que la ligne droite (widthRemap) : |d| − ROAD_HALF = distance exacte au bord.
    if (p.hw) { const e = Math.abs(out.d) - p.hw[0], dd = ROAD_HALF + e; out.d = dd > 0 ? (out.d < 0 ? -dd : dd) : 0; }
    let ang = datan2(dz, dx);
    if (ang < 0) ang += Math.PI * 2;
    out.along = (ang - Math.PI) / (Math.PI / 2);
    if (p.rise) {
      // Courbe montante : l'altitude ne dépend que de l'angle (la chaussée est horizontale en travers, comme une rampe hélicoïdale).
      // Pente le long de la route = (dh/dθ) / rayon ; la normale se penche vers l'arrière de la marche.
      const t = out.along < 0 ? 0 : out.along > 1 ? 1 : out.along;
      const rise = p.rise * LEVEL_H;
      out.h = base + rise * t;
      const k = rise / ((Math.PI / 2) * dist);
      const inv = 1 / Math.sqrt(1 + k * k);
      const tx = -dsin(ang), tz = dcos(ang);
      out.nx = -mir * k * tx * inv; out.ny = inv; out.nz = -k * tz * inv;
    }
  } else if (p.kind === 'fork') {
    forkSample(p, lx, lz, out);
  } else if (p.kind === 'sbend') {
    sbendSample(p, lx, lz, out);
  } else if (p.kind === 'junction') {
    junctionSample(p, lx, lz, out);
  } else if (p.kind === 'area' && p.terrain) {
    // PROTOTYPE : pente de terrain (voir terrainH) : la dalle entière porte la voiture, son altitude et sa normale suivent la forme.
    const L = 2 * half, R = LEVEL_H;
    terrainH(p, (lx + half) / L, (half - lz) / L, TH);
    if (out.inFootprint && !terrainIn(p, (lx + half) / L, (half - lz) / L)) out.inFootprint = false;
    out.h = base + R * TH.H;
    const dx = (R * TH.Hu) / L, dz = -(R * TH.Hw) / L, inv = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    out.nx = -dx * inv; out.ny = inv; out.nz = -dz * inv;
    out.d = 0;
    out.along = (half - lz) / L;
  } else if (p.kind === 'area' && p.shape) {
    // 0.9.69 : plaque triangulaire ou en quart de disque : seule sa forme porte la voiture.
    if (out.inFootprint) out.inFootprint = inPlate(p, lx, lz);
    out.d = 0;
    out.along = (half - lz) / (2 * half);
  } else if (p.kind === 'loop') {
    // Seules les deux voies d'accès au sol sont des surfaces « normales ».
    const lane = lz >= 0 ? -p.mirror * p.lane : p.mirror * p.lane;
    out.d = lx - lane;
    out.along = (half - lz) / (2 * half);
  } else {
    out.d = 0;
    out.along = (half - lz) / (2 * half);
  }
  return out;
}

// ---- Bifurcation -------------------------------------------------------------
// Pièce 2x2 : entrée au sud de la colonne gauche (x = -12, ou +12 en miroir).
// Branche A : tout droit. Branche B : glisse d'une colonne (S doux) vers l'autre côté.
const smoothF = (t) => t * t * (3 - 2 * t);
export function forkBranchX(p, t, branch) {
  const x0 = -p.mirror * HALF * (p.size - 1);      // (voie directe dans la colonne extérieure : ½ case pour la 2×2, une case pour la longue)
  return branch === 0 ? x0 : x0 + p.mirror * CELL * smoothF(t);
}
// Écart entre les deux lignes centrales à l'avancée t.
export function forkSep(t) {
  return CELL * smoothF(t);
}
function forkSample(p, lx, lz, out) {
  const half = p.size * HALF;
  let t = (half - lz) / (2 * half);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.along = t;
  const xa = forkBranchX(p, t, 0), xb = forkBranchX(p, t, 1);
  // Pente de la branche B (dérivée de x par rapport à -lz).
  const slope = p.mirror * CELL * 6 * t * (1 - t) / (2 * half);
  const cb = 1 / Math.sqrt(1 + slope * slope);
  const da = lx - xa, db = (lx - xb) * cb;
  const sep = forkSep(t);
  const between = (lx - xa) * (lx - xb) < 0;
  if (between && sep < 2 * ROAD_HALF + 0.05) {
    // Les deux chaussées se touchent encore : tout l'entre-deux est de la route, sans muret.
    out.d = 0; out.gx = 1; out.gz = 0;
  } else if (Math.abs(da) <= Math.abs(db)) {
    out.d = da; out.gx = 1; out.gz = 0;
  } else {
    out.d = db; out.gx = cb; out.gz = slope * cb;
  }
  // Revêtement : la voie directe est dessinée PAR-DESSUS (la déportée est 8 cm plus bas). Tant que le point est sur la chaussée directe c'est
  // SON revêtement qui compte ; celui de la voie déportée ne commence que là où elle dépasse. (Avant : la voie « la plus proche » gagnait,
  // donc dès l'entrée de la pièce toute la moitié droite de la voie directe prenait le revêtement de la voie déportée.)
  out.branch = Math.abs(da) <= ROAD_HALF ? 0 : 1;
}

// ---- Chicane (0.9.68) ------------------------------------------------------------------------------------------------------------------------
// Courbe en S latérale dans une empreinte size × size : entrée au sud de la colonne x0 = −mirror·(size − 1)·½ case, sortie au nord décalée de
// D = shift cases. Deux arcs de même rayon R, de sens opposés, tangents au point d'inflexion M (milieu de la pièce) : c'est le S de plus faible
// courbure qui raccorde deux routes parallèles (R = (D² + L²) / 4D, L = longueur de la pièce) : 40 m (2×2), 80 m (3×3, 1 case), 136 m (4×4),
// 52 m (3×3, 2 cases). Les centres C1, M et C2 sont alignés. Toute la géométrie (physique, rendu, ligne centrale) vient d'ici.
const SB = new Map();
export function sbendParams(p) {
  let g = SB.get(p);
  if (g) return g;
  const half = p.size * HALF, m = p.mirror < 0 ? -1 : 1, D = p.shift * CELL, L = 2 * half;
  const R = (D * D + L * L) / (4 * D);
  const x0 = -m * (half - HALF), x1 = x0 + m * D;
  g = {
    half, m, D, L, R, x0, x1,
    c1x: x0 + m * R, c1z: half,              // centre du premier arc (du côté du décalage)
    c2x: x1 - m * R, c2z: -half,             // centre du second (de l'autre côté)
    phi: datan2(half, Math.sqrt(R * R - half * half)),     // angle de chaque arc
    mx: (x0 + x1) / 2,                       // point d'inflexion M = (mx, 0)
    tmx: (m * L) / (2 * R), tmz: (D - 2 * R) / (2 * R),     // cap de la route en M (vecteur unitaire)
  };
  SB.set(p, g);
  return g;
}

// Point de la ligne centrale à l'avancée u (0..1, proportionnelle à la longueur) : position (x, z) et cap unitaire (tx, tz), en local.
export function sbendPoint(p, u, out = {}) {
  const g = sbendParams(p);
  if (u <= 0.5) {
    const th = 2 * u * g.phi, c = dcos(th), s = dsin(th);
    out.x = g.c1x - g.m * g.R * c; out.z = g.c1z - g.R * s;
    out.tx = g.m * s; out.tz = -c;
  } else {
    const th = 2 * (1 - u) * g.phi, c = dcos(th), s = dsin(th);
    out.x = g.c2x + g.m * g.R * c; out.z = g.c2z + g.R * s;
    out.tx = g.m * s; out.tz = -c;
  }
  return out;
}

// Échantillon au sol : écart latéral EXACT (distance au bon arc, positive à droite du sens de marche) et son gradient ; avancée par l'angle parcouru.
function sbendSample(p, lx, lz, out) {
  const g = sbendParams(p);
  const first = (lx - g.mx) * g.tmx + lz * g.tmz < 0;      // avant la normale en M : premier arc
  const dx = lx - (first ? g.c1x : g.c2x), dz = lz - (first ? g.c1z : g.c2z);
  const r = hypot2(dx, dz) || 1e-6;
  const sg = first ? -g.m : g.m;        // premier arc : le centre est à droite (m = 1), un point plus à droite en est plus proche
  out.d = sg * (r - g.R);
  out.gx = (sg * dx) / r; out.gz = (sg * dz) / r;
  const a = first ? 0.5 * datan2(-dz, -g.m * dx) / g.phi : 1 - 0.5 * datan2(dz, g.m * dx) / g.phi;
  out.along = a < 0 ? 0 : a > 1 ? 1 : a;
}

// ---- Plaques (0.9.69) -------------------------------------------------------------------------------------------------------------------------
// Forme d'une plaque dans son empreinte [−h, h]² (h = size · ½ case) : 'sq' carré plein ; 'tri' triangle rectangle d'angle droit au coin (−h, +h)
// (sommets (−h, −h), (−h, +h), (+h, +h) : la moitié du carré à gauche de la diagonale) ; 'sec' quart de disque de centre (−h, +h) et de rayon 2h.
// Les quatre caps (tile.r) donnent les quatre coins.
export const plateShape = (p) => p.shape || 'sq';
export function inPlate(p, lx, lz) {
  const h = p.size * HALF, sh = plateShape(p);
  if (sh === 'tri') return lx <= lz + 1e-9;
  if (sh === 'sec') { const dx = lx + h, dz = lz - h; return dx * dx + dz * dz <= 4 * h * h + 1e-6; }
  return true;
}

// Bords d'une plaque (repère local), dans l'ordre des bits de l'option eb. Segment : de (ax, az) à (bx, bz), normale (nx, nz) vers l'INTÉRIEUR ;
// arc : centre (cx, cz), rayon R, quart de disque vers +x / −z depuis le centre (l'intérieur est du côté du centre).
const EDGES = new Map();
export function plateEdges(p) {
  let e = EDGES.get(p);
  if (e) return e;
  const h = p.size * HALF, sh = plateShape(p);
  const seg = (ax, az, bx, bz, cx, cz) => {
    const tx = bx - ax, tz = bz - az, len = Math.sqrt(tx * tx + tz * tz);
    let nx = -tz / len, nz = tx / len;
    if ((cx - ax) * nx + (cz - az) * nz < 0) { nx = -nx; nz = -nz; }
    return { t: 'seg', ax, az, bx, bz, tx: tx / len, tz: tz / len, len, nx, nz };
  };
  if (sh === 'tri') {
    const cx = -h / 3, cz = h / 3;
    e = [seg(-h, h, -h, -h, cx, cz), seg(-h, h, h, h, cx, cz), seg(h, h, -h, -h, cx, cz)];
  } else if (sh === 'sec') {
    e = [seg(-h, h, -h, -h, 0, 0), seg(-h, h, h, h, 0, 0), { t: 'arc', cx: -h, cz: h, R: 2 * h }];
  } else e = [seg(-h, -h, h, -h, 0, 0), seg(h, -h, h, h, 0, 0), seg(-h, h, h, h, 0, 0), seg(-h, -h, -h, h, 0, 0)];
  EDGES.set(p, e);
  return e;
}
// Masque « tous les bords » d'une plaque.
export const plateAllEdges = (p) => ((1 << plateEdges(p).length) - 1) & (p.edgeMask ?? 15);      // (PROTOTYPE : une demi-pente en diagonale n'a que deux bords droits)

// Distance d'un point au bord e, comptée vers l'intérieur de la plaque (négative dehors), sa normale intérieure (nx, nz) et `on` : le point est en face
// du bord (à `slack` près), c'est-à-dire qu'il peut le toucher. Pour un arc : l'intérieur est du côté du centre.
export function edgeDist(e, x, z, slack, out) {
  if (e.t === 'seg') {
    const rx = x - e.ax, rz = z - e.az, s = rx * e.tx + rz * e.tz;
    out.d = rx * e.nx + rz * e.nz; out.nx = e.nx; out.nz = e.nz;
    out.on = s >= -slack && s <= e.len + slack;
  } else {
    const dx = x - e.cx, dz = z - e.cz, r = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    out.d = e.R - r; out.nx = -dx / r; out.nz = -dz / r;
    out.on = dx >= -slack && dz <= slack;
  }
  return out;
}

// Contour d'une plaque (repère local) : polygone convexe ; un quart de disque a 8 côtés par case de rayon (rendu, mini-carte).
export function plateOutline(p) {
  const h = p.size * HALF, sh = plateShape(p);
  if (sh === 'tri') return [[-h, -h], [-h, h], [h, h]];
  if (sh === 'sec') {
    const n = 8 * p.size, pts = [[-h, h]];
    for (let i = 0; i <= n; i++) { const a = (Math.PI / 2) * (i / n); pts.push([-h + 2 * h * dcos(a), h - 2 * h * dsin(a)]); }
    return pts;
  }
  return [[-h, -h], [-h, h], [h, h], [h, -h]];
}

// Centre de gravité d'une plaque (repère local) : point de retour d'un checkpoint posé dessus, centre de sa balise.
export function areaCentroid(p) {
  const h = p.size * HALF, sh = plateShape(p);
  if (sh === 'tri') return { x: -h / 3, z: h / 3 };
  if (sh === 'sec') { const k = (8 * h) / (3 * Math.PI); return { x: -h + k, z: h - k }; }
  return { x: 0, z: 0 };
}

// ---- Largeur de route variable (0.9.70) -----------------------------------------------------------------------------------------------------
// Demi-largeur de la chaussée à l'avancée t (0 entrée, 1 sortie) ; ROAD_HALF (12 m) pour toutes les autres pièces.
// PROTOTYPE « élan » (2) : décalage latéral de l'axe d'une route (m, repère local), t ∈ [0, 1] le long de la pièce.
export const lineOff = (p, t) => (p.off ? CELL * (p.off[0] + (p.off[1] - p.off[0]) * (t < 0 ? 0 : t > 1 ? 1 : t)) : 0);
export function roadHalf(p, t) {
  if (!p.hw) return ROAD_HALF;
  return p.hw[0] + (p.hw[1] - p.hw[0]) * (t < 0 ? 0 : t > 1 ? 1 : t);
}
// L'écart latéral d est RECALÉ sur le bord réel : |d| − ROAD_HALF est la distance perpendiculaire (exacte, bord en biais compris) au bord de la chaussée,
// positive dehors. Ainsi le sol (|d| ≤ ROAD_HALF), les bordures (bande ROAD_HALF..ROAD_HALF + RAIL_W), les dalles et les checkpoints marchent sans
// cas particulier ; le gradient reste unitaire (la normale du bord). Au milieu d'une route large, d vaut 0 ; d'une route étroite, il saute de ±(12 − 6) :
// sans effet, seul le bord compte.
function widthRemap(p, lx, lz, half, out) {
  const w0 = p.hw[0], w1 = p.hw[1];
  let t = (half - lz) / (2 * half);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  // PROTOTYPE « élan » (2) : axe décalé (élargissement décalé) : chaque bord a sa propre pente k (la demi-largeur vue de ce côté croît de k par mètre).
  const o0 = p.off ? p.off[0] * CELL : 0, o1 = p.off ? p.off[1] * CELL : 0, oc = o0 + (o1 - o0) * t;
  const sg = lx - oc >= 0 ? 1 : -1, k = (w1 - w0 + sg * (o1 - o0)) / (2 * half);
  const hw = sg * oc + w0 + (w1 - w0) * t, c = 1 / Math.sqrt(1 + k * k);
  const e = (sg * lx - hw) * c;
  const d = ROAD_HALF + e;
  out.d = d > 0 ? sg * d : 0;
  out.gx = c; out.gz = sg * k * c;
  return out;
}

// ---- Carrefours (0.9.71) -------------------------------------------------------------------------------------------------------------------
// Chaussée = carré central [−12, 12]² et, pour chaque bras présent, le rectangle qui le prolonge jusqu'au bord de la case. Pavés dans le repère local.
const JRECT = { N: [-ROAD_HALF, -HALF, ROAD_HALF, -ROAD_HALF], S: [-ROAD_HALF, ROAD_HALF, ROAD_HALF, HALF], E: [ROAD_HALF, -ROAD_HALF, HALF, ROAD_HALF], W: [-HALF, -ROAD_HALF, -ROAD_HALF, ROAD_HALF] };
const JR = new Map();
export function junctionRects(p) {
  let r = JR.get(p);
  if (!r) { r = [[-ROAD_HALF, -ROAD_HALF, ROAD_HALF, ROAD_HALF], ...[...p.arms].map((a) => JRECT[a])]; JR.set(p, r); }
  return r;
}
// Bout d'un bras : position (repère local, au bord de la case) et direction SORTANTE.
export const JUNCTION_ENDS = { N: [0, -HALF, 0, -1], S: [0, HALF, 0, 1], E: [HALF, 0, 1, 0], W: [-HALF, 0, -1, 0] };
// Écart latéral d'un carrefour : 0 sur la chaussée ; dehors, ROAD_HALF + la distance (exacte) à la chaussée, et le gradient est la direction qui s'en éloigne.
// Ainsi le sol (|d| ≤ ROAD_HALF) et les bordures (bande ROAD_HALF..ROAD_HALF + RAIL_W) suivent tout le contour ; entre deux bras, la bordure fait un angle droit plein.
function junctionSample(p, lx, lz, out) {
  const half = p.size * HALF;
  out.along = (half - lz) / (2 * half);
  let best = Infinity, bx = 0, bz = 0;
  for (const [x0, z0, x1, z1] of junctionRects(p)) {
    const qx = lx < x0 ? x0 : lx > x1 ? x1 : lx, qz = lz < z0 ? z0 : lz > z1 ? z1 : lz;
    const dx = lx - qx, dz = lz - qz, dd = dx * dx + dz * dz;
    if (dd < best) { best = dd; bx = dx; bz = dz; }
    if (dd === 0) break;
  }
  if (best === 0) { out.d = 0; out.gx = 1; out.gz = 0; return; }
  const e = Math.sqrt(best);
  out.d = ROAD_HALF + e; out.gx = bx / e; out.gz = bz / e;
}
