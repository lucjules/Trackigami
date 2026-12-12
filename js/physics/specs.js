// Réglages des véhicules et des revêtements pour la physique (voiture, moto, bateau, deltaplane) : des nombres, aucune logique.
// Le modèle de pneus, de rubans et de collisions qui les utilise est dans physics.js et physics/.
import { SURF_PHYS } from '../constants.js';
import { clamp } from '../mathutil.js';
import { dpow } from '../dmath.js';

export const CAR = {
  accel: SURF_PHYS.engineAccel,   // poussée constante (m/s²) ; traînée linéaire accel / maxSpeed (1/s) : voir SURF_PHYS (lois de conduite revues, PHYS_VER 36)
  maxSpeed: SURF_PHYS.maxSpeed,       // vitesse limite sous les gaz (m/s), approchée exponentiellement
  boostSpeed: SURF_PHYS.boostSpeed,
  boostAccel: SURF_PHYS.boostAccel,
  boostTime: SURF_PHYS.boostTime,
  brake: 52,          // frein (m/s²) à l'arrêt… (référence : 3,3 × la poussée)
  brakeV: 0.5,        // … plus brakeV × v (m/s² par m/s) : le frein mord plus fort à haute vitesse (référence : 66 + 0,38·v, traînée comprise)
  reverseAccel: 8,    // marche arrière : poussée (référence : ½ poussée avant)…
  reverseMax: 15,     // … vers cette vitesse (m/s), même loi linéaire
  roll: 0,
  drag: 0,
  // Châssis (modèle bicyclette)
  a: 1.35,            // centre de gravité -> essieu avant (m)
  b: 1.4,             // centre de gravité -> essieu arrière (m)
  yawK: 1.9,          // inertie de lacet ramenée à la masse (m²)
  corner: 500,        // rigidité de dérive d'un essieu (m/s² par rad) ; PHYS_VER 36 : 230 -> 500, pneus raides : la voiture suit presque la géométrie
                      // de son braquage (référence : dérive du châssis de 1° à 200 km/h, rayon = empattement / angle)
  latGrip: 80,        // adhérence latérale totale (m/s²), partagée avant / arrière (0.9.11 : 56 -> 80, la voiture tient mieux dans les virages)
  frontShare: 0.42,   // part avant (0.9.11 : 0,48 -> 0,42 : l'arrière accroche plus que l'avant, la voiture PERD l'avant avant de partir en tête-à-queue : pardonne un volant tardif)
  // Braquage maxi des roues (PHYS_VER 36, loi MESURÉE) : min(steerMax, steerC · v^−steerN), v en m/s. 23,5° jusqu'à 47 km/h, 7,0° à
  // 100 km/h, 2,7° à 200, 1,4° à 290 : c’est l’angle permis qui limite le virage, pas l’adhérence (accélération latérale ≈ 35 m/s² à 100 km/h, 56 à 290).
  steerMax: 0.41,
  steerC: 22.93,
  steerN: 1.566,
  driftGrip: 0.5,    // part de l'adhérence latérale perdue par les deux essieux en plein dérapage : la glisse décrit un virage plus large et CONSERVE la vitesse (à 8 g d'adhérence, glisser de 20° coûtait 27 m/s²)
  driftRear: 0.6,     // adhérence arrière restante en plein dérapage, EN PLUS (l'arrière décroche avant l'avant : avant 0,65 seul)
  autoCounter: 1,     // PHYS_VER 36 : contre-braquage AUTOMATIQUE en glisse (mesuré) : établie, la glisse oriente les roues avant vers la trajectoire
                      // de l'essieu avant ; le volant ajoute son angle permis par-dessus (remplace driftSteer, le braquage en plus qu'il fallait doser)
  driftMin: 12,       // vitesse mini (m/s) pour qu'un freinage en virage fasse déraper
  driftBrake: 0.9,    // part du freinage absorbée par la glisse quand on dérape (avant : 0,75, et le frein restait entier pendant toute la glisse en pratique)
  brakeCorner: 0.65,  // part du freinage perdue à plein volant et à vitesse (cercle de friction) : freiner pour décrocher ne coûte plus 150 → 23 km/h
  driftAngle: 0.22,   // angle de glisse (rad, 16°) tenu à plein volant pendant un dérapage ; le volant le règle (voir physics.js : _driftAssist)
  driftAssist: 30,    // raideur du pilotage de la glisse (rad/s² par rad d'écart)
  driftAssistMax: 14, //   … plafond (rad/s²)
  driftBuild: 8,      // vitesse d'établissement du dérapage (1 / s) : 0,125 s pour décrocher
  driftHold: 1.0,     // durée de vie de la glisse sans les gaz, volant tenu (1 / s)
  driftHoldGas: 0.55, //   … avec les gaz (PHYS_VER 36 : 0,12 -> 0,55 : la glisse se REFERME d'elle-même en ≈ 1,5 s)
  driftOut: 2.2,      // sortie de glisse volant relâché (1 / s) : l'arrière raccroche en ~0,5 s (avant : 3,5 /s)
  driftCounter: 3.0,  // sortie de glisse en contre-braquant (1 / s)
  yawDamp: 0.6,
  steerIn: 10,        // vitesse de braquage (référence : plein braquage en 0,1 s, retour au centre au même rythme)
  steerOut: 10,       // retour au centre
  gravity: SURF_PHYS.gravity,
  snap: 0.7,
  step: 1.6,
  magnetRange: 4,     // aimant : portée de l'attraction au-dessus d'une route aimantée (m)
  magnetAcc: 80,      // ... et accélération maximale vers la route, le long de sa normale (m/s²)
  launch: 0.6,        // vitesse normale (m/s) au-delà de laquelle la route « tombe » sous la voiture : elle décolle (0.9.11 : 2,0 -> 0,6, sans exemption d'angle)
  // PHYS_VER 37 (mesuré) : en l'air, RIEN ne redresse la voiture : la rotation acquise au décollage est gardée tout le vol. L'aérofrein (le frein, seul ou
  // avec les gaz) l'amortit (mesure de référence : tangage 28 → 7 °/s en 1,6 s) : freiner au bon moment pour arriver à plat (ou à la pente de la réception) fait
  // gagner des dixièmes. Depuis la 0.12.3, les pédales et le volant agissent aussi un peu (voir airLean, airYaw). Avant (PHYS_VER 36) : un ressort d'assiette
  // rapprochait l'assiette de la trajectoire (15 %) puis, près du sol, de la pente de la route (35 %) : la voiture se posait d'elle-même, le frein ne servait presque à rien.
  airBrake: 1.0,     // amortissement de la rotation par l'aérofrein (1/s), tangage et lacet
  airSpin: 0.1,      // amortissement naturel de la rotation en vol (1/s) : mesuré 28,6 → 22,6 °/s en 2 s
  // Bascule aux pédales en l'air (0.12.3, PHYS_VER 38 ; avant : 0,5 °/s², imperceptible) : tant qu'on appuie, la voiture penche vers un angle BORNÉ (gaz : le nez
  // descend ; frein : il remonte, en plus de l'aérofrein) ; relâcher la ramène doucement. La bascule s'ajoute à la rotation gardée du décollage sans jamais dépasser
  // ±airLean : impossible de faire un tour complet aux pédales. Elle compte à la réception, comme l'assiette (petit contrôle pour se poser à la pente de la route).
  airLean: 0.38,     // bascule maximale aux pédales (rad, ≈ 22°)
  airLeanT: 0.45,    // temps pour s'en approcher en appuyant (s ; 90 % en ≈ 1 s)
  airLeanBackT: 0.7, // temps pour revenir quand on relâche (s)
  // Volant en l'air (0.12.3) : une rotation douce, comme le vent sur une voile, qui s'arrête quand on lâche le volant (la rotation du décollage, elle, reste gardée).
  airYaw: 0.45,      // lacet maximal au volant (rad/s, ≈ 26 °/s)
  airYawT: 0.35,     // temps de montée et de retombée (s)
  // Bascule au décollage : quand la route s'arrête sous la voiture, l'avant n'est plus porté alors que l'arrière l'est encore : la voiture part en piqué. Mesure de référence (bord
  // de route plat) : 65 °/s à 39 km/h, 38 °/s à 78 km/h, 26 °/s à 140 km/h, 16 °/s à 225 km/h, soit airTip / (v + airTipV0) rad/s.
  airTip: 18.4,      // (rad·m/s)
  airTipV0: 5.5,     // (m/s)
  landOk: 0.5,      // PROTOTYPE « élan » (avant 0,38) : écart d'angle toléré à la réception (rad) sans perte de vitesse (une bosse de pente passe)
  // Mini-turbo (phase 2) : une glisse CONTRÔLÉE se charge ; la récompense dépend de sa durée (et un peu de son angle, plafonné). Avant : +6 / +16 km/h pour 100 km/h perdus.
  mtTime1: 0.45,     // charge (s) pour le niveau 1 (PHYS_VER 36 : 0,6 -> 0,45 ; les glisses se referment d'elles-mêmes en ≈ 1 s)
  mtTime2: 0.85,     // charge (s) pour le niveau 2 (PHYS_VER 36 : 1,4 -> 0,85 : la glisse se referme d'elle-même ; volant rendu tôt ≈ 0,7-0,8 s de charge, volant tenu à fond jusqu'au bout ≈ 0,9 s)
  mtAngleMin: 0.06,  // angle de glisse (rad) sous lequel la voiture n'est pas vraiment en glisse (≈ 3,5°)
  mtAngleMax: 0.8,   // … au-delà (≈ 46°) c'est un tête-à-queue : ni charge ni récompense
  mtAngleRef: 0.17,  // angle de référence de la charge (≈ 10°, l'angle tenu à demi-volant) : plus de glisse charge plus vite, de 0,6 à 1,3 fois
  mtF1: 0.9, mtT1: 0.8,     // niveau 1 : puissance (part du turbo plein) et durée (s) ≈ +20 km/h
  mtF2: 1.0, mtT2: 1.3,      // niveau 2 ≈ +40 km/h
  // Transfert de charge (phase 2) : un coup de volant brusque, un freinage ou une accélération déplacent l'appui et font varier l'adhérence de l'arrière.
  xferRate: 9,       // vitesse de volant (unité / s) au-delà de laquelle une INVERSION du volant compte comme un coup de volant (le clavier va à 8 /s, revient à 13 /s)
  xferOut: 3.5,      // retour à la normale (1 / s)
  xferRear: 0.25,    // part de l'adhérence arrière perdue au maximum
  xferAx: 40,        // accélération longitudinale (m/s²) qui donne le transfert maximal
  xferLong: 0.05,    // part de l'adhérence déplacée au transfert maximal (faible : à 0,1 le pilote de référence de « récif » frôlait une bordure)
  flipKick: 7,        // impulsion donnée par une plaque d'inversion de gravité (m/s)
  lipHopMin: 2,      // saut en haut d'un L : hauteur mini (m)
  lipHopMax: 4,      // hauteur maxi (m), atteinte vers 180 km/h
  lipHopK: 600,      // hauteur = vitesse² / lipHopK, bornée
  bounce: SURF_PHYS.bounce,         // vitesse verticale donnée par un revêtement Rebond (100 %)
  wind: SURF_PHYS.wind,             // accélération latérale du vent à pleine force (m/s²)
  spring: SURF_PHYS.spring,         // poussée latérale du ressort à pleine force (m/s) : à 150 %, saut d’une voie (24 m)
  springHop: 11,      // saut du ressort (passe par-dessus la bordure)
  cutTime: 1.0,       // moteur coupé : durée après la dernière plaque
  shockE: 0.5,        // obstacles : rebond (0 = mou, 1 = élastique)
  shockKick: 6,       // ... et petite poussée en plus pour bien sentir le choc
  // 0.9.4 : un mur se paie. Choc = rebond + perte de vitesse proportionnelle à l'impact + coup de volant forcé + moteur et adhérence
  // réduits un instant (la voiture « encaisse »), et frottement continu tant qu'on racle.
  // Phase 2 (PHYS_VER 35) : le contact d'un mur est une RÉPONSE À UN IMPACT, proportionnelle à la composante normale de la vitesse (ap = vitesse d'approche, m/s), et non plus une perte
  // globale de vitesse doublée d'un frottement continu de 2 /s (un frôlement de 2° à 200 km/h passait à 51 km/h en 0,5 s puis restait collé à 23 km/h : mesuré, docs/AUDIT-PHASE2-PHYSIQUE.md).
  //   frôlement  (ap < 4 m/s)   : rebond sur la composante normale + frottement de Coulomb sur la tangente ; ni rotation ni encaissement ; l'élan est conservé
  //   modéré     (4 à 12 m/s)   : en plus une rotation et un encaissement croissants (la voiture se récupère)
  //   violent    (> 12 m/s)     : en plus une perte de vitesse globale croissante, plafonnée
  wallE: 0,            // PHYS_VER 36 (mesuré) : choc INÉLASTIQUE, aucun rebond (avant : 0,35)
  wallRest: 2,        //   … seuil de restitution : sous cette vitesse d'approche (m/s) le rebond croît linéairement de 0 à wallE (un simple appui ne rebondit pas ; contact.js : wallBounce)
  wallMu: 0.7,         // frottement de Coulomb : perte de vitesse le long du mur = wallMu × ap (référence : μ ≈ 0,7 ; avant : 0,2)
  wallScrape: 0.12,   // frottement visqueux de contact (part de la vitesse perdue par seconde de contact) : racler longtemps freine, sans jamais clouer la voiture (avant : 2,0 /s)
  wallYaw: 0.25,      // couple du contact : rotation cible (rad/s) par m/s d'approche et par unité de parallélisme avec le mur (contact.js : wallYawTarget)
  wallYawMax: 1.2,    //   … plafond (rad/s)
  wallHardFrom: 12,   // ap (m/s) à partir duquel le choc est « violent » : perte globale de vitesse en plus
  wallHardK: 0.016,   //   … par m/s d'ap au-delà
  wallHardMax: 0,      // PHYS_VER 36 : pas de perte globale en plus (référence : le frottement explique toute la perte ; avant : 0,4)
  wallSpinFrom: 6,    // ap (m/s) à partir duquel un choc ajoute une rotation brutale (modéré et violent)
  wallSpin: 0.1,      // rotation ajoutée (rad/s par m/s d'ap au-delà du seuil), bornée par wallSpinMax
  wallSpinMax: 0,      // PHYS_VER 36 : pas de rotation brutale : la voiture s'ALIGNE sur le mur (wallYaw) ; avant : 2,5
  wallStunFrom: 4,    // ap (m/s) à partir duquel la voiture « encaisse » (moteur et adhérence réduits un instant)
  wallStun: 0.035,    // durée de l'encaissement (s par m/s d'ap au-delà du seuil) ; bornée à wallStunMax
  wallStunMax: 0,      // PHYS_VER 36 : pas d'encaissement (moteur et adhérence intacts après un choc) ; avant : 0,6
  stuckAfter: 0.35,   // 0.9.48 : voiture plaquée contre un mur à l'arrêt depuis ce délai (s) : le volant la fait pivoter sur place
  stuckPivot: 1.2,    // vitesse de pivot (rad/s, à fond de volant)
  wallFresh: 0.12,    // 0.9.58 : durée (s) d'un contact avec un mur pendant laquelle un choc « coûte » (perte de vitesse, rotation, moteur coupé) ; au-delà c'est du frottement (wallScrape)
  wallFreshSpeed: 8,  //   … et seulement sous cette vitesse (m/s) : racler un mur à vive allure coûte comme avant
  scrubAngle: 0.4,    // 0.9.58 : braquage (rad) au-delà duquel la poussée longitudinale « de frottement » du pneu avant est plafonnée à basse vitesse (voir _tires)
  scrubSpeed: 8,      //   … en dessous de cette vitesse (m/s)
  scrubShare: 0.6,    //   … à cette part de la poussée du moteur : volant à fond, la voiture finit toujours par accélérer au lieu de tourner à 2 m/s sans fin
  crawlSpeed: 3,      // 0.9.59 : sur un ralentisseur (ou pour un bateau hors de l'eau), la résistance dépasse la poussée du moteur : une voiture arrêtée ne repartait JAMAIS.
  crawlAccel: 3,      //   Sous les gaz elle garde donc au moins cette accélération (m/s²) jusqu'à cette vitesse (m/s, 11 km/h) : très lente, jamais prisonnière (voir _longitudinal)
  touchMemory: 0.2,   // phase 2 : durée (s) pendant laquelle un contact de mur reste « récent » pour le dégagement automatique (le contact d'une voiture pressée clignote)
  stuckAlign: 1.4,    // 0.9.54 : voiture plaquée nez au mur : le contact la fait pivoter d'elle-même vers la tangente du mur (rad/s), sans qu'il faille braquer
  stunTraction: 0.5,  // poussée du moteur pendant l'encaissement (avant : 0,3)
  stunGrip: 0.75,     // adhérence pendant l'encaissement (avant : 0,6)
  radius: 1.0,
  probe: 1.25,
  height: 1.3,
};

// Réglages propres à la moto (plaque moto) : plus vive et plus agile que la voiture,
// un peu moins rapide en pointe. Les personnalisations du garage, elles, ne changent rien.
export const MOTO = {
  ...CAR,
  accel: SURF_PHYS.engineAccel * (10 / 11),
  maxSpeed: SURF_PHYS.maxSpeed * (90 / 95),
  brake: 44,          // freine un peu moins (une seule roue avant)
  brakeV: 0.42,
  a: 1.15, b: 1.2,    // empattement plus court : tourne plus serré
  yawK: 1.25,         // plus légère, change de cap plus vite
  latGrip: 78,        // penche dans les virages : un peu plus d'appui latéral
  frontShare: 0.45,
  steerMax: 0.47,     // braque plus à basse vitesse (même proportion qu'avant PHYS_VER 36 : 0,75 / 0,65)
  steerC: 29.1,       // et garde plus de braquage à haute vitesse (66 / 52 de la voiture)
  driftRear: 0.76,    // glisse moins au freinage en virage
  steerIn: 11,
  steerOut: 11,
};

// Bateau (plaque bateau) : rapide sur l'eau, glisse un peu, se traîne sur la route.
const BOAT = {
  ...CAR,
  accel: SURF_PHYS.engineAccel * (8 / 11),
  maxSpeed: SURF_PHYS.maxSpeed * (85 / 95),
  brake: 32,
  brakeV: 0.3,
  latGrip: 58,        // la coque glisse plus qu'un pneu
  frontShare: 0.41,
  steerMax: 0.35,
  steerC: 21.2,
  yawK: 2.1,
  yawDamp: 0.9,
  driftRear: 0.7,
};

// Voiture-deltaplane (plaque deltaplane) : une voiture un peu plus lourde au sol,
// qui plane en l'air et s'y dirige en inclinant l'aile.
const GLIDER = {
  ...CAR,
  accel: SURF_PHYS.engineAccel * (8 / 11),
  maxSpeed: SURF_PHYS.maxSpeed * (90 / 95),
};
export const SPECS = { car: CAR, moto: MOTO, boat: BOAT, glider: GLIDER };

// Vitesse maximale (m/s) à laquelle l'angle de braquage permis (min(steerMax, steerC · v^−steerN)) suffit encore pour un virage de rayon r (m) :
// angle utile ≈ empattement / r. Sert au pilote automatique (autopilot.js) ; seulement des opérations déterministes (dmath).
// g : adhérence d'ambiance (pluie, flaques, givre, adhérence de tout le circuit), qui borne aussi l'angle permis (voir physics.js, _steerAngle).
export function steerLimitSpeed(K, r, g = 1) {
  const need = (K.a + K.b) / Math.max(1, r);
  if (need >= K.steerMax) return 1;
  return dpow(K.steerC * g / need, 1 / K.steerN);
}

// Vol plané : portance proportionnelle à v² et à l'incidence, traînée, virage incliné.
export const GLIDE = {
  lift: 0.021,         // portance (m/s² par (m/s)²) à incidence de vol
  liftMaxG: 1.6,       // portance maxi (en g)
  drag: 0.0009,        // traînée de forme
  induced: 0.03,       // traînée induite (part de la portance)
  trim: 0.08,          // incidence sans action (rad)
  up: 0.34,            // incidence en cabrant (frein)
  down: -0.16,         // incidence en piquant (gaz)
  turn: 1.7,           // vitesse de virage maxi (rad/s) (0.9.2 : 0,95 -> 1,7, le deltaplane vire beaucoup plus franchement)
  turnSpeed: 9,        // vitesse (m/s) à partir de laquelle il vire à plein régime
  turnRamp: 7,         // réactivité du roulis (1/s)
};
// Route sur le côté (pièces 90°) : appui aérodynamique (m/s² par (m/s)²) ajouté à l'appui réel. Pour tenir contre la gravité sur un
// plan vertical il faut environ 21 m/s (75 km/h) ; en dessous, la voiture glisse le long du plan et tombe par le bord.
export const SIDE_AERO = 0.03;
// PHYS_VER 37 (aucune gravité « collée » à la route) : sur un mur, la gravité tire PLEINEMENT vers le bas du mur, et le nez de la voiture
// PIQUE vers le bas (le poids l'emporte sur l'appui) : SIDE_DROP · g / v rad/s, d'autant plus vite qu'elle est lente. Mains lâchées, la voiture finit par
// plonger et tomber du mur ; il faut tenir le volant un peu vers le haut pour garder sa ligne, et plus pour monter. Les pneus gardent toute leur adhérence :
// un virage posé sur un mur se pilote comme au sol. Avant (PHYS_VER 36) : SIDE_HOLD annulait la gravité au-dessus de 80 km/h et la route guidait le cap.
export const SIDE_DROP = 0.5;
// 0.9.4 : vitesse minimale sur un mur. En dessous (108 km/h), la gravité reprend toute la paroi ; si l'élan manque encore SIDE_GRACE secondes
// une fois la route penchée de plus de 45°, la voiture décroche et tombe (vitesse conservée : elle quitte le mur comme une balle).
export const SIDE_MIN_SPEED = 30;
export const SIDE_GRACE = 0.3;


// Coefficients des revêtements : UNE seule source pour le sol et pour les rubans (loopings, tubes, plafond...).
// Ils ne dépendent ni du sens de la gravité ni de la position de la voiture : endroit ou envers, mêmes valeurs.
// f = paramètre de la pièce (1 = 100 %). Les effets propres à un repère (vent, tapis, eau, plaques) restent à l'appelant.
const COEF = { grip: 1, traction: 1, vmaxK: 1, extraDrag: 0, rearK: 1 };
export function surfaceCoeffs(mod, f, out = COEF) {
  out.grip = 1; out.traction = 1; out.vmaxK = 1; out.extraDrag = 0; out.rearK = 1;
  switch (mod) {
    case 'ice': out.grip = clamp(0.2 / f, 0.05, 0.85); out.traction = 0.45; break;
    case 'magnet': out.grip = 1.6; break;
    // Dérive : l'arrière n'accroche presque plus (l'avant, si) : au moindre coup de volant la voiture part en glisse.
    // PHYS_VER 36 : 0,95 − 0,42·f -> 0,85 − 0,5·f (borné 0,12-0,75) : le braquage borné selon la vitesse ne demande plus assez à l'arrière pour le faire décrocher ;
    // à 100 % l'arrière tient 35 % de son adhérence et la voiture repart en glisse au volant, comme avant.
    case 'drift': out.rearK = clamp(0.85 - 0.5 * f, 0.12, 0.75); break;
    case 'slow': out.extraDrag = SURF_PHYS.engineAccel * f; break;      // résistance = poussée du moteur à 100 % (PHYS_VER 36 : 14 -> 16, la poussée)
    // Poudreuse : on s'enfonce un peu, l'adhérence est molle et le moteur patine.
    case 'powder': out.grip = clamp(0.62 / Math.sqrt(f), 0.3, 0.9); out.traction = 0.75; out.vmaxK = clamp(1 - 0.28 * f, 0.4, 1); out.extraDrag = 2.5 * f; break;
    default: break;
  }
  return out;
}
