// Signature visuelle « pliage » (COMPLETE-021) : le calendrier et les formes des animations qui « déplient » le circuit. Module PUR (aucun rendu, aucun import) : testé sous Node ;
// trackMesh.js l'applique aux tronçons du maillage (TrackView.foldIn / settle), les écrans l'ont en CSS (css/style.css : screen-fold). VISUEL SEULEMENT : aucune physique, aucun chrono,
// aucune commande n'y touche ; coupé quand les animations sont réduites (a11y.js, App.motionOff).
//
//   départ    chaque tronçon du circuit se déplie depuis son bord le plus proche du départ (une dalle debout qui se couche en grandissant), l'un après l'autre en s'éloignant du départ :
//             FOLD_TOTAL (1,5 s) au plus, soit moins que le décompte (1,65 s) : le circuit est entier au « GO ».
//   pose      dans l'éditeur, le tronçon reconstruit par une pose « s'assoit » (SETTLE_TOTAL, 0,22 s).
export const FOLD_DURATION = 0.7;       // s : durée du dépliage d'UN tronçon
export const FOLD_STAGGER = 0.8;        // s : écart entre le tronçon le plus proche du départ et le plus lointain
export const FOLD_TOTAL = FOLD_DURATION + FOLD_STAGGER;
export const FOLD_ANGLE = 1.1;          // rad : inclinaison de départ d'un tronçon (il se couche jusqu'à 0)
export const FOLD_SCALE0 = 0.15;        // taille de départ (il grandit jusqu'à 1)
export const SETTLE_TOTAL = 0.22;       // s : durée de la pose d'une pièce dans l'éditeur
export const SETTLE_SQUASH = 0.6;       // hauteur de départ de la pose (il grandit jusqu'à 1)
export const SETTLE_MAX_CHUNKS = 6;     // au-delà (chargement, collage, remplissage) : pas d'animation, tout change d'un coup

export const easeOutCubic = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
// Petit dépassement (« s'assoit ») : monte à ~1,06 puis revient à 1.
export const easeOutBack = (x) => { const t = Math.min(1, Math.max(0, x)) - 1, c = 1.4; return 1 + (c + 1) * t * t * t + c * t * t; };

// Retard (s) de chaque tronçon : proportionnel à sa distance au départ, de 0 (le plus proche) à FOLD_STAGGER (le plus lointain). centers : [{ x, z }].
export function foldDelays(centers, origin, stagger = FOLD_STAGGER) {
  const d = centers.map((c) => Math.hypot(c.x - origin.x, c.z - origin.z));
  const near = Math.min(...d), far = Math.max(...d), span = far - near;
  return d.map((v) => (span > 1e-9 ? ((v - near) / span) * stagger : 0));
}

// État d'un tronçon au temps t (s depuis le début) : { e (0 à 1, avancement adouci), done, started }.
export function foldPhase(t, delay, duration = FOLD_DURATION) {
  const x = (t - delay) / duration;
  return { e: easeOutCubic(x), done: x >= 1, started: x > 0 };
}

// Inclinaison (rad) et taille d'un tronçon d'avancement e : entier à e = 1 (angle 0, taille 1) ; couché progressivement.
export const foldAngle = (e, angle0 = FOLD_ANGLE) => (1 - e) * angle0;
export const foldScale = (e, scale0 = FOLD_SCALE0) => scale0 + (1 - scale0) * e;
// Hauteur de la pose (éditeur) : de SETTLE_SQUASH à 1 avec un léger dépassement.
export const settleScale = (x) => SETTLE_SQUASH + (1 - SETTLE_SQUASH) * easeOutBack(x);

// L'animation est-elle permise ? Jamais quand les animations sont réduites.
export const foldAllowed = (motionOff) => !motionOff;
