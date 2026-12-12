// Circuits intégrés (créations originales), décrits avec le constructeur "tortue"
// (voir scriptTrack dans track.js). Les temps de médailles sont en secondes.
// 0.9 : 66 circuits, 11 chapitres de 6 (un par thème), du plus facile au plus dur. 0.9.9 : les 66 sont refaits (refonte du level design). 0.9.15 : un 12e chapitre BONUS, l'Atelier des mécanismes (6 circuits).
// Chaque circuit a un `profil` (sprint, speedway, technique, rollercoaster, acrobatique), une ouverture qui n'est celle d'aucun autre, et respecte le contrat
// de tools/contract.mjs (mesuré sur la course du pilote automatique). Le commentaire au-dessus de chaque circuit décrit son ouverture et ce qu'il enseigne ;
// goal = objectif bonus ; pilot.vCap = vitesse visée du pilote qui sert à calibrer les médailles (or = son temps).
// ATTENTION : l'ordre de ce fichier n'est PAS celui de la carrière. La liste est triée en bas de fichier (chapitre selon CHAPTER_KEYS : le décor, ou le champ `chapitre` des chapitres bonus
// de la 0.17.0, puis difficulté) :
// pour retrouver le numéro d'un circuit, utiliser BUILTIN_TRACKS.findIndex() après import, jamais la position dans le texte.
import { scriptTrack } from './track.js';
import { CHAPTER_KEYS, chapterKeyOf } from './themes.js';
import { datan2, hypot2 } from './dmath.js';
import { CELL, LEVEL_H } from './constants.js';
import { PIECES } from './pieces.js';
import { isObstacle } from './obstacles.js';
import { GAME_NAME } from './version.js';

export const BUILTIN_TRACKS = [
  {
    // Chapitre 1 · 1/6 — SPRINT d'initiation (0.9.74 : refait AUTOUR des nouvelles pièces, pour servir de référence). Ouverture : départ sous une arche, deux boosters, puis un
    // slalom de chicanes rapides (droite, gauche) et un premier wall-ride (transitions douces 2×2). Bifurcation (petit saut tout droit, ou voie de côté), puis un CROISEMENT traversé deux fois : la route en repart pour une
    // boucle de trois virages géants et y revient de côté. Route large sous un portique en poutres entre quatre piliers, chicanes longues, un dernier virage géant ; arrivée entre deux
    // pylônes. Chevrons avant les virages, panneaux danger avant le croisement. Aucun virage serré : le chrono se joue sur la vitesse et la trajectoire.
    // 0.11.4 (familles) : la boucle du croisement : trois virages géants, celui du milieu RELEVÉ.
    id: 'eclats', name: 'Premiers Éclats', decor: 'desert', difficulty: 1, profil: 'sprint',
    appris: 'Départ : sous une arche, deux boosters → slalom de chicanes rapides. Au programme : premier wall-ride, bifurcation (petit saut ou voie de côté), croisement traversé deux fois (trois virages géants, un relevé), route large sous un portique, chicanes longues.',
    goal: { id: 'under', t: 50.5 },
    opts: { l: 8 }, pilot: { vCap: 66 },
    script: 'start*2 B2 ZR4 B ZL4 [tr01l] S2< [tr10l] C*1 S SPL U G1 D S ALT S4 MRG S JX S4 XR XBR XR S2 C*3 S JX C*1 WI W WO S ZR3 S ZL3 S XL S3 B finish*3',
    obst: [{ k: 'board_right', at: 0.05388, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.12571, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.38469, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.46219, side: -24, rot: Math.PI }, { k: 'board_warn', at: 0.70038, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.76087, side: 0, s: 2 }, { k: 'pillar', at: 0.75142, side: 36 }, { k: 'pillar', at: 0.75142, side: -36 }, { k: 'pillar', at: 0.7741, side: 36 }, { k: 'pillar', at: 0.7741, side: -36 }, { k: 'board_left', at: 0.91021, side: 24, rot: Math.PI }],
    medals: { cristal: 45.8, or: 48.2, argent: 55.4, bronze: 65 },
  },
  {
    // Chapitre 3 · 1/6 — SPRINT EN MOTO (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : descente en moto vers le lagon. Deux sauts à anneau turbo (le second se reçoit
    // sur une PLAQUE, un banc de sable), chicanes rapides entre les deux, route large sous un portique, très grand virage plat, CROISEMENT traversé deux fois (boucle de trois
    // virages géants), grand S ; deux pyramides de roche à l'arrivée. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement : trois virages géants RELEVÉS.
    id: 'lagon', name: 'Lagon Turquoise', decor: 'isles', difficulty: 1, profil: 'sprint',
    appris: 'Départ : en moto, descente vers le lagon. Au programme : deux sauts à anneau turbo (le second reçu sur une plaque), chicanes rapides, route large sous un portique, croisement traversé deux fois (boucle relevée), grand S.',
    goal: { id: 'rings', n: 2 },
    opts: { l: 8 }, params: { veh0: 'moto' }, pilot: { vCap: 66 },
    script: 'start*1 [cdi1] [dn2] [dn2] [cdo2] B S [crv1] UU GR2 DD [cdo1] B2 ZR4 S ZL4 S [crv1] UU GR2 V-2 [plate3]*10 S B C*2 WI W WO S HL S JX S4 XBR XBR XBR S2 C*3 S JX ZZR S B2 finish*2',
    obst: [{ k: 'board_right', at: 0.1307, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.19912, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.35526, side: 0, s: 2 }, { k: 'pillar', at: 0.35175, side: 36 }, { k: 'pillar', at: 0.35175, side: -36 }, { k: 'board_warn', at: 0.40088, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.45526, side: -24, rot: Math.PI }, { k: 'pyramidS', at: 0.96404, side: 28 }, { k: 'pyramidS', at: 0.96404, side: -28 }],
    medals: { cristal: 45.9, or: 48.3, argent: 55.5, bronze: 65.2 },
  },
  {
    // Chapitre 5 · 1/6 — SPRINT (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : sur la glace (glace, trois boosters, glace). Vague douce, grand S, très grand virage plat,
    // route large sous un portique entre des colonnes de glace, chicane rapide, second très grand virage plat, un TUBE qui tourne à droite puis à gauche, descente, chicane rapide ;
    // blocs de glace à l'arrivée. Aucun virage serré.
    id: 'aurore', name: 'Aurore Naissante', decor: 'polar', difficulty: 1, profil: 'sprint',
    appris: 'Départ : sur la glace, glace, trois boosters, glace. Au programme : grand S, très grands virages plats, route large sous un portique, chicanes rapides, tube qui tourne à droite puis à gauche, blocs de glace.',
    goal: { id: 'under', t: 48.5 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 I2 B3 I2 S [crs1] S2 [cds1] B ZZR S2 HR S3 B C*3 WI W3 WO S ZR4 S2 HL S2 TI TM2 TRR TM TLL TM2 TO S B [cdi1] [dn2] [cdo1] S ZL4 S2 B2 finish*2',
    obst: [{ k: 'board_right', at: 0.168, side: -20, rot: Math.PI }, { k: 'gantry', at: 0.344, side: 0, s: 2 }, { k: 'pillarThin', at: 0.338, side: 36 }, { k: 'pillarThin', at: 0.338, side: -36 }, { k: 'board_right', at: 0.392, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.52, side: 18, rot: Math.PI }, { k: 'board_left', at: 0.862, side: 20, rot: Math.PI }, { k: 'block', at: 0.95, side: 28 }, { k: 'slab', at: 0.95, side: -28 }],
    medals: { cristal: 45.4, or: 47.8, argent: 54.9, bronze: 64.5 },
  },
  {
    // Chapitre 2 · 1/6 — SPRINT (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → rampe de lancement avec un anneau turbo dans le saut. Puis un slalom
    // de chicanes rapides, une vague douce, le pont de lianes sans bordures à plus de 230 km/h, un S de virages relevés, une clairière (route large de 56 m sous un portique entre
    // quatre piliers) et un CROISEMENT traversé deux fois (boucle de trois virages géants). Chevrons avant les chicanes et les virages, panneau danger avant le croisement. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement MONTE d'un niveau puis redescend (virages géants inclinés).
    id: 'lianes', name: 'Lianes Néon', decor: 'jungle', difficulty: 2, profil: 'sprint',
    appris: 'Départ : trois boosters → rampe de lancement avec anneau turbo dans le saut. Au programme : chicanes rapides, pont de lianes sans bordures à plus de 230 km/h, S relevé, route large sous un portique, croisement traversé deux fois, boucle en pente.',
    goal: { id: 'rings', n: 1 },
    opts: { l: 3 }, pilot: { vCap: 66 },
    script: 'start*2 B3 UU GR2 DD [cdo1] B2 ZR4 S ZL4 [crs1] S2 [cds1] B S2_ B_ S2_ BR S2 B BL S2 C*3 WI W WO S JX S4 XUR1 XR XDR1 S2 C*3 S JX S B2 finish*2',
    obst: [{ k: 'board_right', at: 0.10948, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.19526, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.62415, side: 0, s: 2 }, { k: 'pillar', at: 0.61738, side: 36 }, { k: 'pillar', at: 0.61738, side: -36 }, { k: 'pillar', at: 0.63318, side: 36 }, { k: 'pillar', at: 0.63318, side: -36 }, { k: 'board_warn', at: 0.65124, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.72573, side: -24, rot: Math.PI }],
    medals: { cristal: 46.2, or: 48.6, argent: 55.9, bronze: 65.6 },
  },
  {
    // Chapitre 4 · 1/6 — SPEEDWAY (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : DÉPART SUR UN TAPIS ROULANT à +200 km/h (trois cases) entre deux façades : la voiture
    // est lancée à près de 290 km/h sans un seul booster. Très grands virages relevés, avenue large sous un portique, chicane rapide, wall-ride sur la façade d'une tour, grand S,
    // CROISEMENT traversé deux fois (boucle de trois virages géants) et seconde avenue large sous un portique. Aucun virage serré ; objectif : ne toucher aucune bordure.
    // 0.11.4 (familles) : la boucle du croisement : virages géants relevé, plat, relevé.
    id: 'neons', name: 'Néons Express', decor: 'city', difficulty: 2, profil: 'speedway',
    appris: 'Départ : tapis roulant à +200 km/h entre deux façades, sans booster. Au programme : très grands virages relevés, avenue large sous un portique, chicane rapide, wall-ride sur une tour, grand S, croisement traversé deux fois (deux virages géants relevés).',
    goal: { id: 'speed', v: 310 },
    opts: { l: 4 }, pilot: { vCap: 70 },
    script: 'start*3 S3.t201 S BRR S2 B BLL S2 WI W2 WO S ZR4 S C*2 B [tr02l] S4> [tr20l] BRR S2 ZZL S B BLL S2 JX S4 XBR XR XBR S2 C*3 S JX S B WI W WO S B2 finish*2',
    obst: [{ k: 'wallS', at: 0.02559, side: 26, rot: Math.PI / 2 }, { k: 'wallS', at: 0.02559, side: -26, rot: Math.PI / 2 }, { k: 'gantry', at: 0.21231, side: 0, s: 2 }, { k: 'pillarBase', at: 0.20816, side: 36 }, { k: 'pillarBase', at: 0.20816, side: -36 }, { k: 'board_right', at: 0.23582, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.46819, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.59405, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.6397, side: -24, rot: Math.PI }, { k: 'gantry', at: 0.94952, side: 0, s: 2 }],
    medals: { cristal: 54, or: 56.8, argent: 65.3, bronze: 76.7 },
  },
  {
    // Chapitre 6 · 1/6 — SPRINT (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, une colline douce (trois demi-niveaux montants puis descendants). Dos
    // d'âne, chicanes rapides, S relevé, deux pyramides de lave, route large sous un portique entre des piliers de basalte, très grand virage plat, TUBE qui tourne à droite puis à
    // gauche, descente, grand S. Aucun virage serré.
    id: 'braises', name: 'Braises', decor: 'volcano', difficulty: 2, profil: 'sprint',
    appris: 'Départ : deux boosters, une colline douce. Au programme : chicanes rapides, S relevé, route large sous un portique, très grand virage plat, tube qui tourne à droite puis à gauche, grand S.',
    goal: { id: 'under', t: 47 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B2 GU3 GD3 B S [crs1] S2 [cds1] B ZR4 S ZL4 BR S BL S B C*3 WI W2 WO S2 HL S2 TI TM TRR TM TLL TM TO S B [cdi1] [dn2] [cdo1] S ZZR S B2 finish*2',
    obst: [{ k: 'board_right', at: 0.19, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.27, side: 20, rot: Math.PI }, { k: 'pyramidS', at: 0.47, side: 28 }, { k: 'pyramidS', at: 0.47, side: -28 }, { k: 'gantry', at: 0.516, side: 0, s: 2 }, { k: 'pillarBase', at: 0.51, side: 36 }, { k: 'pillarBase', at: 0.51, side: -36 }, { k: 'board_warn', at: 0.6, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.893, side: -20, rot: Math.PI }],
    medals: { cristal: 44, or: 46.4, argent: 53.3, bronze: 62.6 },
  },
  {
    // Chapitre 1 · 2/6 — SPEEDWAY (0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : un booster et la vallée s'élargit aussitôt (route de 56 m sous un portique en poutres).
    // Trois fois la vallée s'élargit et se resserre, chaque fois sous un portique ; virages géants pris au-dessus de 200 km/h, chicanes rapides, wall-ride de 6 cases sur la paroi
    // du canyon le long d'une rangée de piliers, bifurcation (voie directe, ou grand saut à gauche). Chevrons avant les virages. Aucun virage serré.
    // 0.11.3 (wall-ride) : wall-ride en slalom : un bloc sur le bas du mur (passer dessus), puis un sur le haut (passer dessous).
    id: 'canyon', name: 'Canyon Corail', decor: 'desert', difficulty: 2, profil: 'speedway',
    appris: 'Départ : un booster → la vallée s’élargit aussitôt (route de 56 m). Au programme : trois routes larges sous des portiques, virages géants au-dessus de 200 km/h, chicanes rapides, wall-ride en slalom entre deux blocs, bifurcation : voie directe ou grand saut.',
    goal: { id: 'speed', v: 250 },
    opts: { l: 8 }, pilot: { vCap: 72 },
    script: 'start B WI W2 WO XR S ZR4 S2 [tr02l] S6> [tr20l] S C WI W WO XR S2 SPLL S4 ALT U G2 D MRG S2 XR WI W WO S ZL4 XL S2 B finish*2',
    obst: [{ k: 'gantry', at: 0.048, side: 0, s: 2 }, { k: 'gantry', at: 0.472, side: 0, s: 2 }, { k: 'gantry', at: 0.788, side: 0, s: 2 }, { k: 'pillarBase', at: 0.3, side: -24 }, { k: 'pillarBase', at: 0.33, side: -24 }, { k: 'pillarBase', at: 0.36, side: -24 }, { k: 'board_right', at: 0.095, side: -24, rot: Math.PI }, { k: 'board_right', at: 0.505, side: -24, rot: Math.PI }, { k: 'board_right', at: 0.735, side: -24, rot: Math.PI }, { k: 'board_left', at: 0.905, side: 24, rot: Math.PI }, { k: 'block', at: 0.30991, wall: 'bas', s: 2 }, { k: 'block', at: 0.3629, wall: 'haut', s: 2 }],
    medals: { cristal: 45.2, or: 47.6, argent: 54.7, bronze: 64.2 },
  },
  {
    // Chapitre 7 · 1/6 — SPRINT (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : booster et sas en tube, puis une plaque de BASSE GRAVITÉ (40 %) : le grand saut à anneau
    // turbo traverse un vide de cinq cases et se reçoit cinq niveaux plus bas, sur une PLAQUE d'amarrage entre deux modules. Gravité normale, chicanes rapides, très grand virage
    // plat, route large sous un portique, CROISEMENT traversé deux fois (boucle de trois virages géants). Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement monte d'un demi-niveau puis redescend.
    id: 'quai', name: 'Quai d’Amarrage', decor: 'orbit', difficulty: 2, profil: 'sprint',
    appris: 'Départ : booster et sas en tube, puis basse gravité. Au programme : grand saut à anneau turbo reçu sur une plaque d’amarrage, chicanes rapides, route large sous un portique, croisement traversé deux fois, boucle en pente.',
    goal: { id: 'rings', n: 1 },
    opts: { l: 14 }, pilot: { vCap: 66 },
    script: 'start*3 B TI TM TO B S.g40 [crs1] UU GR2 G5 V-5 [plate3]*10 S7 S.g100 B C*2 ZR4 S ZL4 S HR S WI W WO S JX S4 XUR0 XR XDR0 S2 C*3 S JX B [cdi1] [dn2] [cdo1] B2 finish*2',
    obst: [{ k: 'board_up', at: 0.12976, side: 18, rot: Math.PI }, { k: 'block', at: 0.20119, side: 60 }, { k: 'block', at: 0.20119, side: -60 }, { k: 'board_right', at: 0.32976, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.42024, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.56071, side: 0, s: 2 }, { k: 'pillar', at: 0.55595, side: 36 }, { k: 'pillar', at: 0.55595, side: -36 }, { k: 'board_warn', at: 0.59405, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.67024, side: -24, rot: Math.PI }],
    medals: { cristal: 47.3, or: 49.8, argent: 57.2, bronze: 67.2 },
  },
  {
    // Chapitre 1 · 3/6 — ACROBATIQUE (0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : chute libre immédiate, depuis l'arrêt (la voiture quitte la plateforme de départ et se
    // réceptionne sur une descente à 38°). Cinq sauts : quatre se reçoivent sur des PLAQUES bordées sur leurs côtés (dont un saut qui retombe deux niveaux plus bas, sans rampe de réception),
    // des chicanes longues entre les sauts, un wall-ride sur le mur gauche, une rampe à 38°, une bifurcation (sauter la terrasse ou descendre la pente) et un dernier saut à travers un anneau turbo. Chaque checkpoint
    // (entre deux pylônes) est suivi de deux boosters avant la rampe : on peut repartir À L'ARRÊT de chacun. Chevrons de montée avant les rampes.
    id: 'tremplins', name: 'Tremplins du Crépuscule', decor: 'desert', difficulty: 2, profil: 'acrobatique',
    appris: 'Départ : chute libre (la voiture quitte la plateforme de départ, à l’arrêt). Au programme : cinq sauts reçus sur des plaques, chicanes, wall-ride, rampe à 38°, bifurcation : sauter la terrasse ou descendre la pente, dernier saut dans un anneau.',
    goal: { id: 'perfect', n: 1 },
    opts: { l: 24 }, pilot: { vCap: 60 },
    script: 'start V-5 [dn4] [cdo2] S C*3 B2 S [crv1] UU G2 DD [cdo1] [plate3]*10 ZR3 S C*3 B2 S [crv1] UU G2 V-2 [plate3]*10 S XR S [tr01s] S2< [tr10s] S C*3 B2 S [crv2] UX G2 DX DX [cdo2] [plate3]*10 ZL3 SPL S2 G1 V-2 S ALT [dn2] S3 MRG S XL S C*3 B2 S UU GR2 DD [cdo1] [plate2]*10 S2 finish',
    obst: [{ k: 'board_up', at: 0.1, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.31, side: -18, rot: Math.PI }, { k: 'board_up', at: 0.495, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.875, side: -18, rot: Math.PI }],
    medals: { cristal: 55.9, or: 58.9, argent: 67.7, bronze: 79.5 },
  },
  {
    // Chapitre 4 · 3/6 — ROLLERCOASTER (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → deux loopings décalés (droite, gauche). Wall-ride à gauche, chicane
    // longue, virage relevé, wall-ride à droite, grand looping, avenue large sous un portique, LOOPING MODULAIRE (deux murs de chaque côté), plongeon à 38°, TUBE qui tourne à droite
    // puis à gauche, chicane longue. Panneaux danger avant les loopings et le tube.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : sur le bas du mur gauche (passer dessus), sur le haut du mur droit (passer dessous).
    id: 'hyper', name: 'Hyperboucle', decor: 'city', difficulty: 3, profil: 'rollercoaster',
    appris: 'Départ : trois boosters → deux loopings décalés. Au programme : wall-rides des deux côtés, un bloc sur chaque mur, chicane longue, grand looping, avenue large sous un portique, looping modulaire, plongeon à 38°, tube qui tourne.',
    goal: { id: 'air', t: 2 },
    opts: { l: 12 }, pilot: { vCap: 66 },
    script: 'start*2 B3 O OL S2 B3 [tr01s] S4< [tr10s] S ZR3 S BR S2 B [tr02s] S4> [tr20s] S C*1 B OB S2 WI W WO S LPR2 S B [cdi2] DX [cdo2] S TI TM TRR TM TLL TM TO S ZL3 S B2 finish*2',
    obst: [{ k: 'board_warn', at: 0.025, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.28, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.49, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.581, side: 0, s: 2 }, { k: 'pillar', at: 0.576, side: 36 }, { k: 'pillar', at: 0.576, side: -36 }, { k: 'board_warn', at: 0.6, side: -18, rot: Math.PI }, { k: 'board_warn', at: 0.762, side: 18, rot: Math.PI }, { k: 'board_left', at: 0.925, side: 20, rot: Math.PI }, { k: 'block', at: 0.23745, wall: 'bas', s: 2 }, { k: 'block', at: 0.43257, wall: 'haut', s: 2 }],
    medals: { cristal: 49.6, or: 52.3, argent: 60.1, bronze: 70.5 },
  },
  {
    // Chapitre 2 · 2/6 — SPEEDWAY (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : départ dans un tube accélérateur de trois sections. Très grands virages relevés, deux
    // routes larges sous des portiques (la canopée s'ouvre), un grand S, un wall-ride de cinq cases sur un tronc, une chicane longue, puis un TUBE qui tourne à droite puis à gauche
    // entre les branches. Chevrons avant les chicanes, panneau danger avant le tube. Aucun virage serré.
    // 0.11.3 (wall-ride) : wall-ride en slalom sur le tronc : un bloc en bas, puis un en haut.
    id: 'canopee', name: 'Canopée', decor: 'jungle', difficulty: 3, profil: 'speedway',
    appris: 'Départ : dans un tube accélérateur de trois sections. Au programme : très grands virages relevés, deux routes larges sous des portiques, grand S, wall-ride en slalom sur un tronc, chicane longue, tube qui tourne à droite puis à gauche.',
    goal: { id: 'under', t: 62 },
    opts: { l: 5 }, pilot: { vCap: 64 },
    script: 'start*3 TI TM3.b TO BRR S B BLL S WI W2 WO S [crs1] S2 [cds1] S ZZR S [tr01l] S5< [tr10l] C*2 B BRR S ZL3 S [crs1] S [cds1] B BLL S2 TI TM TRR TM TLL TM TO S BRR S B WI W WO BLL S2 B2 finish*2',
    obst: [{ k: 'gantry', at: 0.231, side: 0, s: 2 }, { k: 'pillarBase', at: 0.225, side: 36 }, { k: 'pillarBase', at: 0.225, side: -36 }, { k: 'board_right', at: 0.29, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.505, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.652, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.887, side: 0, s: 2 }, { k: 'pillarBase', at: 0.887, side: 36 }, { k: 'pillarBase', at: 0.887, side: -36 }, { k: 'block', at: 0.37583, wall: 'bas', s: 2 }, { k: 'block', at: 0.4012, wall: 'haut', s: 2 }],
    medals: { cristal: 58, or: 61.1, argent: 70.2, bronze: 82.4 },
  },
  {
    // Chapitre 2 · 3/6 — ACROBATIQUE (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et un champignon rebondissant (rebond à 200 %). Quatre rebonds en
    // escalier : chacun envoie la voiture deux niveaux plus haut, sur une PLAQUE bordée (trois grandes, une moyenne), suivie d'un grand virage et d'un checkpoint entre deux pylônes ;
    // chicanes longues entre les rebonds, descente à 38°, chicane rapide. Panneaux de montée avant chaque champignon. Réception parfaite possible à chaque rebond.
    id: 'spores', name: 'Spores', decor: 'jungle', difficulty: 3, profil: 'acrobatique',
    appris: 'Départ : deux boosters → un champignon rebondissant. Au programme : quatre rebonds en escalier reçus sur des plaques, deux niveaux plus haut à chaque fois, chicanes longues entre les rebonds, descente à 38°, chicane rapide.',
    goal: { id: 'perfect', n: 3 },
    opts: { l: 2 },
    script: 'start*1 B2 S.j200 G1 V2 [plate3]*10 S2 RR C*3 B2 S.j200 G1 V2 [plate3]*10 S2 LL ZR3 C*3 B2 S.j200 G1 V2 [plate3]*10 S2 RR S ZL3 C*3 B2 S.j200 G1 V2 [plate2]*10 S2 LL S B [cdi2] DX [cdo2] B ZR4 S [crs1] S [cds1] B2 finish*3',
    obst: [{ k: 'board_up', at: 0.035, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.185, side: -18, rot: Math.PI }, { k: 'board_up', at: 0.395, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.618, side: -18, rot: Math.PI }, { k: 'board_right', at: 0.292, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.515, side: 20, rot: Math.PI }, { k: 'sign_down', at: 0.745, side: 18, rot: Math.PI }],
    medals: { cristal: 47.3, or: 49.7, argent: 57.2, bronze: 67.2 },
  },
  {
    // Chapitre 3 · 2/6 — TECHNIQUE EN BATEAU (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : plaque bateau, puis des lacets sur l'eau. Retour à la voiture, wall-ride,
    // épingle, ROUTE ÉTROITE (12 m) sur une jetée entre des piliers fins, virages serrés, lacets descendants, deux chicanes serrées, CROISEMENT traversé deux fois (boucle de virages
    // serrés) ; on finit en bateau sur l'eau, pour l'objectif.
    id: 'recif', name: 'Récif', decor: 'isles', difficulty: 3, profil: 'technique',
    appris: 'Départ : plaque bateau, puis des lacets sur l’eau. Au programme : wall-ride, épingle, route étroite sur une jetée, chicanes serrées, croisement traversé deux fois, retour au bateau pour finir sur l’eau.',
    goal: { id: 'vehicle', v: 'boat' },
    opts: { l: 4 },
    pilot: { vCap: 60 },
    script: 'start*3 S.n S2.a R.a L.a R.a L.a S.a S.n B2 S [tr01s] S2< [tr10s] S3 R R B S2 NI N2 NO L S L B S3 [cvd05] [cvdL05] B ZR S ZL B C*1 JX R C*3 R R S JX R S B S C*3 S.n S2.a R.a L.a R.a L.a S2.a finish*2',
    obst: [{ k: 'sign_uturn', at: 0.318, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.38, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.405, side: 14 }, { k: 'pillarThin', at: 0.405, side: -14 }, { k: 'pillarThin', at: 0.42, side: 14 }, { k: 'pillarThin', at: 0.42, side: -14 }, { k: 'board_right', at: 0.575, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.625, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.688, side: 16, rot: Math.PI }],
    medals: { cristal: 59.7, or: 62.9, argent: 72.3, bronze: 84.8 },
  },
  {
    // Chapitre 3 · 3/6 — ACROBATIQUE (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters, plaque DELTAPLANE et grand saut à anneau turbo (on plane jusqu'à la
    // descente). Retour à la voiture, saut à anneau reçu sur une PLAQUE, chicane longue, montée en hélice autour du phare (quatre grandes courbes montantes), route large au sommet sous
    // un portique, descente à 38°, chicane longue et dernier saut à anneau reçu sur une plaque.
    id: 'phare', name: 'Phare', decor: 'isles', difficulty: 3, profil: 'acrobatique',
    appris: 'Départ : plaque deltaplane, grand saut à anneau turbo. Au programme : saut reçu sur une plaque, chicane longue, hélice autour du phare, route large au sommet, descente à 38°, dernier saut reçu sur une plaque.',
    goal: { id: 'rings', n: 2 },
    opts: { l: 4 },
    script: 'start*2 B3 S.e UU GR4 DD S5 S.e S C*3 B2 S [crv1] UU GR1 V-2 [plate3]*10 S ZR3 S2 CBR2 CBR2 CBR2 CBR2 S C*3 WI W WO B [cdi2] DX [cdo2] B ZL3 S2 [crv1] UU GR1 V-2 [plate2]*10 S2 B finish*1',
    obst: [{ k: 'board_up', at: 0.29, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.372, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.47, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.664, side: 0, s: 2 }, { k: 'pillarBase', at: 0.658, side: 36 }, { k: 'pillarBase', at: 0.658, side: -36 }, { k: 'sign_down', at: 0.705, side: 18, rot: Math.PI }, { k: 'board_left', at: 0.77, side: 20, rot: Math.PI }, { k: 'board_up', at: 0.87, side: -18, rot: Math.PI }],
    medals: { cristal: 50.1, or: 52.7, argent: 60.7, bronze: 71.2 },
  },
  {
    // Chapitre 2 · 4/6 — TECHNIQUE (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : bifurcation, la voie de droite passe sur une plaque MOTO. Lacets descendants, une route
    // ÉTROITE (12 m) entre des piliers fins, un wall-ride, des épingles en S, deux chicanes serrées, un CROISEMENT traversé deux fois (boucle de virages serrés autour) et une seconde
    // route étroite avant l'arrivée. Le circuit se finit en moto pour l'objectif.
    id: 'serpent', name: 'Serpent', decor: 'jungle', difficulty: 3, profil: 'technique',
    appris: 'Départ : bifurcation, la voie de droite passe sur une plaque moto. Au programme : lacets descendants, route étroite entre des piliers, wall-ride, épingles en S, chicanes serrées, croisement traversé deux fois, seconde route étroite.',
    goal: { id: 'vehicle', v: 'moto' },
    opts: { l: 8 },
    script: 'start*2 Y2.o B S [cvd05] [cvdL05] [cvd05] [cvdL05] B S NI N2 NO S.o S [tr01s] S2< [tr10s] S R L R L B S2 C*3 ZR S ZL B JX R C*3 R R S JX B S2 C S.o S R L R L B NI N NO S2 B finish*1',
    obst: [{ k: 'board_warn', at: 0.2, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.226, side: 14 }, { k: 'pillarThin', at: 0.226, side: -14 }, { k: 'pillarThin', at: 0.245, side: 14 }, { k: 'pillarThin', at: 0.245, side: -14 }, { k: 'board_right', at: 0.524, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.578, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.628, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.892, side: 16, rot: Math.PI }],
    medals: { cristal: 51.5, or: 54.2, argent: 62.4, bronze: 73.2 },
  },
  {
    // Chapitre 6 · 2/6 — SPEEDWAY (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : un booster et un S relevé. Route large sous un portique, très grands virages relevés,
    // chicane rapide, wall-ride à droite, colonnes de basalte, descente, grand S, TUBE qui tourne à droite puis à gauche dans la coulée. Aucun virage serré ; objectif : ne toucher
    // aucune bordure.
    id: 'coulee', name: 'Coulée Ardente', decor: 'volcano', difficulty: 3, profil: 'speedway',
    appris: 'Départ : un booster et un S relevé. Au programme : route large sous un portique, très grands virages relevés, chicane rapide, wall-ride, descente, grand S, tube qui tourne dans la coulée.',
    goal: { id: 'speed', v: 240 },
    opts: { l: 12 }, pilot: { vCap: 70 },
    script: 'start*3 B BR S BL S WI W2 WO S BRR S B ZR4 S [tr02l] S4> [tr20l] BLL S2 C*2 B [cdi1] [dn2] [cdo1] ZZL S BRR S TI TM TRR TM TLL TM TO S BLL B2 finish*2',
    obst: [{ k: 'gantry', at: 0.14, side: 0, s: 2 }, { k: 'pillar', at: 0.134, side: 36 }, { k: 'pillar', at: 0.134, side: -36 }, { k: 'board_right', at: 0.258, side: -20, rot: Math.PI }, { k: 'pillarBase', at: 0.52, side: 26 }, { k: 'pillarBase', at: 0.52, side: -26 }, { k: 'board_left', at: 0.577, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.7, side: 18, rot: Math.PI }],
    medals: { cristal: 45.4, or: 47.8, argent: 54.9, bronze: 64.5 },
  },
  {
    // Chapitre 7 · 2/6 — TECHNIQUE EN MOTO (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : plaque MOTO, booster, épingles. Coursive ÉTROITE (12 m) entre des piliers
    // fins, deux chicanes serrées, wall-ride, deux modules en dalles, CROISEMENT traversé deux fois (boucle de virages serrés), seconde coursive étroite, descente. Le circuit se
    // finit en moto, pour l'objectif.
    id: 'navette', name: 'Navette', decor: 'orbit', difficulty: 3, profil: 'technique',
    appris: 'Départ : plaque moto, booster, épingles. Au programme : coursive étroite entre des piliers, chicanes serrées, wall-ride, croisement traversé deux fois, seconde coursive étroite.',
    goal: { id: 'vehicle', v: 'moto' },
    opts: { l: 8 },
    script: 'start*2 S.o B R L R L B S2 C*3 B NI N2 NO S R S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S NI N NO [cdi1] [dn2] [cdo1] S B finish*1',
    obst: [{ k: 'board_warn', at: 0.185, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.206, side: 14 }, { k: 'pillarThin', at: 0.206, side: -14 }, { k: 'pillarThin', at: 0.222, side: 14 }, { k: 'pillarThin', at: 0.222, side: -14 }, { k: 'board_right', at: 0.325, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.383, side: 16, rot: Math.PI }, { k: 'slab', at: 0.58, side: 24 }, { k: 'slab', at: 0.58, side: -24 }, { k: 'board_warn', at: 0.7, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.853, side: 16, rot: Math.PI }],
    medals: { cristal: 43.2, or: 45.4, argent: 52.2, bronze: 61.3 },
  },
  {
    // Chapitre 4 · 2/6 — SPRINT (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : boulevard sans bordures, boosters. Dos d'âne, chicanes rapides, tunnel, très grand virage
    // plat, deux immeubles en blocs, avenue large sous un portique, chicanes longues, descente, un TUBE qui tourne à droite puis à gauche sous la ville, grand S. Aucun virage serré.
    id: 'boulevard', name: 'Boulevard Sans Fin', decor: 'city', difficulty: 2, profil: 'sprint',
    appris: 'Départ : boulevard sans bordures, boosters. Au programme : chicanes rapides, tunnel, très grand virage plat, avenue large sous un portique, chicanes longues, tube qui tourne sous la ville, grand S.',
    goal: { id: 'under', t: 47.5 },
    opts: { l: 4 }, pilot: { vCap: 66 },
    script: 'start*2 B2_ S3_ B_ S [crs1] S2 [cds1] B ZR4 S ZL4 S B2# S2# C*3 B S3 HR S2 WI W2 WO S ZR3 S2 ZL3 B [cdi1] [dn2] [cdo1] S TI TM TRR TM TLL TM TO S ZZR S B2 finish*1',
    obst: [{ k: 'board_right', at: 0.15, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.225, side: 20, rot: Math.PI }, { k: 'block', at: 0.38, side: 28 }, { k: 'block', at: 0.38, side: -28 }, { k: 'gantry', at: 0.464, side: 0, s: 2 }, { k: 'pillar', at: 0.458, side: 36 }, { k: 'pillar', at: 0.458, side: -36 }, { k: 'board_right', at: 0.5, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.676, side: 18, rot: Math.PI }],
    medals: { cristal: 44.4, or: 46.8, argent: 53.8, bronze: 63.1 },
  },
  {
    // Chapitre 1 · 4/6 — ROLLERCOASTER (spirale ; placé avant Lac Gelé pour que deux Rollercoasters ne se suivent pas ; 0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture :
    // trois boosters puis directement un LOOPING MODULAIRE (deux murs de chaque côté). Hélice montante de quatre grandes courbes inclinées (16 niveaux), checkpoint au sommet, plongeon
    // à 38°, slalom de wall-rides et chicanes longues, virage géant, un TUBE qui tourne à gauche puis à droite, bifurcation (tout droit, ou par le mur de droite), deux autres loopings
    // modulaires (quatre murs, puis aucun) ; arrivée sous une arche. Panneaux danger avant les loopings, chevrons avant les virages géants.
    id: 'spirale', name: 'Spirale Prismatique', decor: 'desert', difficulty: 3, profil: 'rollercoaster',
    appris: 'Départ : trois boosters → directement un looping modulaire. Au programme : hélice de 16 niveaux, plongeon à 38°, wall-rides et chicanes, tube qui tourne, bifurcation : tout droit ou par le mur, trois loopings modulaires de hauteurs différentes.',
    goal: { id: 'section', a: 2, t: 36.6 },
    opts: { l: 2 },
    pilot: { vCap: 52 },
    script: 'start B3 LPR2 S B CBR4 CBR4 CBR4 CBR4 S C [cdi2] DX DX DX [cdo2] B S [tr01s] S2< [tr10s] S ZR3 [tr02s] S3> [tr20s] S XL S C B TI TM TRR TM TLL TM TO S SPL S4 ALT [tr02s] S2> [tr20s] MRG S XR B S LPL4 S ZL3 [tr01s] S3< [tr10s] S B LPR0 S B2 finish*2',
    obst: [{ k: 'board_warn', at: 0.02, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.675, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.912, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.405, side: 24, rot: Math.PI }, { k: 'board_right', at: 0.647, side: -24, rot: Math.PI }],
    medals: { cristal: 68.9, or: 72.5, argent: 83.4, bronze: 97.9 },
  },
  {
    // Chapitre 1 · 4/6 — TECHNIQUE (0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : une route étroite (12 m) qui mène à une épingle sur la glace. Deux NŒUDS EN 8 :
    // la route repasse chaque fois par le même croisement (lacets serrés autour), des chicanes en S, une seconde route étroite après le wall-ride, de la glace avant les épingles,
    // un checkpoint dans un virage et une bifurcation (ligne droite verglacée, ou détour qui accroche). Panneaux danger avant les croisements, demi-tour avant une épingle.
    id: 'verglas', name: 'Lac Gelé', decor: 'desert', difficulty: 3, profil: 'technique',
    appris: 'Départ : sur une route étroite, épingle sur la glace. Au programme : virages serrés, deux nœuds en 8 par des croisements, chicanes en S, wall-ride, seconde route étroite, glace avant les épingles, bifurcation : ligne verglacée ou détour qui accroche.',
    goal: { id: 'turbo', n: 2 },
    opts: { l: 6 },
    script: 'start NI N NO L I B R L S B JX R C*3 R R S JX R B S2 L ZR ZL R S B C S R L JX L C*3 L L S JX L B S2 [tr01s] S2< [tr10s] NI N2 NO R S L B I S3 KR S R S2 B C SPLL I3 ALT S3 MRG S L B S2 R [cvd1] S KL S2 B finish',
    obst: [{ k: 'board_left', at: 0.03, side: 12, rot: Math.PI }, { k: 'board_warn', at: 0.112, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.373, side: 16, rot: Math.PI }, { k: 'board_right', at: 0.252, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.28, side: 16, rot: Math.PI }, { k: 'sign_uturn', at: 0.62, side: 12, rot: Math.PI }],
    medals: { cristal: 79.2, or: 83.4, argent: 95.9, bronze: 112.6 },
  },
  {
    // Chapitre 5 · 2/6 — ACROBATIQUE (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : glace, deux boosters, premier rebond (100 %). Quatre rebonds de plus en plus forts
    // (100, 150, 200, 200 %) qui descendent chacun de deux niveaux : deux se reçoivent sur la glace, deux sur des PLAQUES (des plaques de banquise, entre des blocs de glace) ;
    // wall-ride, chicanes longues, descente à 38°, route large sous un portique. Panneaux de montée avant chaque rebond.
    id: 'banquise', name: 'Banquise Rebondissante', decor: 'polar', difficulty: 3, profil: 'acrobatique',
    appris: 'Départ : glace, deux boosters, premier rebond. Au programme : quatre rebonds de plus en plus forts, réceptions sur la glace et sur des plaques de banquise, wall-ride, chicanes longues, descente à 38°, route large.',
    goal: { id: 'under', t: 47.5 },
    opts: { l: 28 }, pilot: { vCap: 60 },
    script: 'start*3 I B2 S.j100 G1 V-2 S3.i C*3 B2 S.j150 G2 V-2 [plate3]*10 S C*3 B2 S.j200 G2 V-2 S3.i C*3 B2 S.j200 G2 V-2 [plate3]*10 S [tr01s] S3< [tr10s] S2 ZL3 S [cdi2] DX [cdo2] S2 ZR3 S WI W2 WO S ZL3 S B2 finish*2',
    obst: [{ k: 'board_up', at: 0.05, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.155, side: -18, rot: Math.PI }, { k: 'block', at: 0.2, side: 60 }, { k: 'block', at: 0.2, side: -60 }, { k: 'board_up', at: 0.258, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.36, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.58, side: 20, rot: Math.PI }, { k: 'sign_down', at: 0.655, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.728, side: -20, rot: Math.PI }, { k: 'gantry', at: 0.83, side: 0, s: 2 }, { k: 'pillar', at: 0.825, side: 36 }, { k: 'pillar', at: 0.825, side: -36 }],
    medals: { cristal: 44, or: 46.3, argent: 53.2, bronze: 62.5 },
  },
  {
    // Chapitre 2 · 5/6 — ROLLERCOASTER (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : départ AU PLAFOND (dans les racines), trois boosters, puis le mur gauche. Slalom
    // plafond → mur droit → plafond → mur gauche, plongeon à 38°, chicane longue, LOOPING MODULAIRE (deux murs de chaque côté), très grand virage relevé, dérive et vent, route large
    // sous un portique, un TUBE qui tourne à droite puis à gauche, chicane longue et double looping.
    id: 'racines', name: 'Racines Boueuses', decor: 'jungle', difficulty: 3, profil: 'rollercoaster',
    appris: 'Départ : au plafond, dans les racines, trois boosters puis le mur gauche. Au programme : slalom plafond-murs, plongeon à 38°, looping modulaire, route large sous un portique, tube qui tourne, double looping.',
    goal: { id: 'section', a: 1, b: 2, t: 22.9 },
    opts: { l: 10 },
    script: 'start^ B3^ [tr31s] S< [tr10s] [tr02s] S> [tr23s] S^ [tr31s] S< [tr10s] S C*1 B [cdi2] DX [cdo2] S ZR3 S LPR2 S BLL S S.d S.w100 S WI W WO S C*3 B2 TI TM TRR TM TLL TO S ZL3 B3 OD S2 B finish*2',
    obst: [{ k: 'board_right', at: 0.288, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.335, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.58, side: 0, s: 2 }, { k: 'pillar', at: 0.575, side: 36 }, { k: 'pillar', at: 0.575, side: -36 }, { k: 'board_left', at: 0.78, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.845, side: 18, rot: Math.PI }],
    medals: { cristal: 49.8, or: 52.4, argent: 60.2, bronze: 70.7 },
  },
  {
    // Chapitre 5 · 3/6 — TECHNIQUE (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : descente à 38° vers le glacier. Lacets sur la glace, route ÉTROITE (12 m) entre des
    // stalagmites, wall-ride, bosse AIMANTÉE (la voiture reste collée) entre deux cales de glace, deux chicanes serrées, épingles, CROISEMENT traversé deux fois (boucle de virages
    // serrés). Panneaux danger avant la route étroite et le croisement.
    id: 'glacier', name: 'Glacier Magnétique', decor: 'polar', difficulty: 4, profil: 'technique',
    appris: 'Départ : descente à 38° vers le glacier. Au programme : lacets sur la glace, route étroite entre des stalagmites, wall-ride, bosse aimantée, chicanes serrées, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 12 },
    script: 'start*1 [cdi2] DX [cdo2] S2 I S2 R B S2 L B S I S2 R S L C*3 B S NI N2 NO S [tr01s] S2< [tr10s] S2 R B S.m [crs1].m S [cds1].m L B ZR S ZL B S I S2 R S2 L B S2 JX R C*3 R R S JX R S2 B finish*2',
    obst: [{ k: 'board_warn', at: 0.31, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.332, side: 14 }, { k: 'pillarThin', at: 0.332, side: -14 }, { k: 'pillarThin', at: 0.345, side: 14 }, { k: 'pillarThin', at: 0.345, side: -14 }, { k: 'wedge', at: 0.53, side: 24 }, { k: 'wedge', at: 0.53, side: -24, rot: Math.PI }, { k: 'board_right', at: 0.6, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.645, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.83, side: 16, rot: Math.PI }],
    medals: { cristal: 61.2, or: 64.5, argent: 74.1, bronze: 87 },
  },
  {
    // Chapitre 4 · 4/6 — TECHNIQUE (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : booster puis une montée en lacets (deux courbes montantes serrées). Épingles sans
    // bordures, quai ÉTROIT (12 m) entre des colonnes, wall-ride, chicane de tunnels, deux chicanes serrées, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers
    // l'arrivée.
    id: 'metro', name: 'Métro Aérien', decor: 'city', difficulty: 4, profil: 'technique',
    appris: 'Départ : booster puis montée en lacets. Au programme : épingles sans bordures, quai étroit entre des colonnes, wall-ride, chicane de tunnels, chicanes serrées, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 2 },
    script: 'start*1 B CVR2 CVR2 S B R_ L_ R_ L_ S B C*3 B S2 R S R B S NI N2 NO S [tr01s] S2< [tr10s] S B L S R# L# R# L# S2# B ZR S ZL B JX R C*3 R R S JX R S B [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'board_warn', at: 0.3, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.322, side: 14 }, { k: 'pillarThin', at: 0.322, side: -14 }, { k: 'pillarThin', at: 0.337, side: 14 }, { k: 'pillarThin', at: 0.337, side: -14 }, { k: 'board_right', at: 0.645, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.7, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.75, side: 16, rot: Math.PI }],
    medals: { cristal: 55.5, or: 58.4, argent: 67.2, bronze: 78.9 },
  },
  {
    // Chapitre 6 · 3/6 — TECHNIQUE (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : plaque de dérive (deux cases), booster. Épingles en dérive, route ÉTROITE (12 m) entre
    // des colonnes de basalte, wall-ride, deux murets, chicanes serrées, virage en dérive, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: 'basalte', name: 'Champs de Basalte', decor: 'volcano', difficulty: 4, profil: 'technique',
    appris: 'Départ : plaque de dérive, booster. Au programme : épingles en dérive, route étroite entre des colonnes de basalte, wall-ride, chicanes serrées, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 6 },
    script: 'start*1 S2.d B S2 R S L S B R.d L.d S2 C*3 B NI N2 NO S [tr01s] S2< [tr10s] S2 R S2.d L B ZR S ZL B S2 R.d S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'board_warn', at: 0.25, side: 16, rot: Math.PI }, { k: 'pillar', at: 0.272, side: 16 }, { k: 'pillar', at: 0.272, side: -16 }, { k: 'pillar', at: 0.287, side: 16 }, { k: 'pillar', at: 0.287, side: -16 }, { k: 'wallSLow', at: 0.44, side: 24, rot: Math.PI / 2 }, { k: 'wallSLow', at: 0.44, side: -24, rot: Math.PI / 2 }, { k: 'board_right', at: 0.545, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.6, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.76, side: 16, rot: Math.PI }],
    medals: { cristal: 52.5, or: 55.2, argent: 63.5, bronze: 74.6 },
  },
  {
    // Chapitre 2 · 6/6 — TECHNIQUE (0.10.1 : refait AUTOUR des nouvelles pièces). Ouverture : départ dans un tunnel du temple, deux virages serrés. Allée de colonnes, tube, épingle,
    // descente, lacets en spirale, deux blocs de pierre avant la chicane de tunnels, ROUTE ÉTROITE (12 m), chicanes serrées, ARCHE PLEINE entre deux murs, épingle et un CROISEMENT
    // traversé deux fois (boucle de virages serrés). Panneaux : danger avant la route étroite et le croisement, demi-tour avant l'épingle.
    // 0.11.4 (familles) : bifurcation EN T : la voie directe saute un vide (rapide), la branche fait le tour (sûre, plus lente).
    id: 'temple', name: 'Temple', decor: 'jungle', difficulty: 4, profil: 'technique',
    appris: 'Départ : dans un tunnel du temple, deux virages serrés. Au programme : allée de colonnes, tube, lacets en spirale, chicane de tunnels, route étroite, chicanes serrées, saut ou détour en T, arche, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 1, a: 1, b: 2 },
    opts: { l: 8 },
    script: 'start*3 S# R# R# B# S2# B S3 TI TM2 TO S R R B S2 [cdi1] [dn2] [cdo1] S C*2 S [cvd05] [cvd05] [cvd05] [cvd05] S2 B S R# L# R# L# S2# B NI N2 NO S ZR S R R S ZL B S2 C*1 L L B TSPL U G1 D TALT S L S3 L S TMRG JX R C*3 R R S JX R S B finish*3',
    obst: [{ k: 'pillarBase', at: 0.10141, side: 20 }, { k: 'pillarBase', at: 0.10141, side: -20 }, { k: 'pillarBase', at: 0.12149, side: 20 }, { k: 'pillarBase', at: 0.12149, side: -20 }, { k: 'sign_uturn', at: 0.42269, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.54116, side: 16, rot: Math.PI }, { k: 'board_right', at: 0.60141, side: -20, rot: Math.PI }, { k: 'archS', at: 0.73193, side: 0 }, { k: 'wallS', at: 0.7259, side: 26, rot: Math.PI / 2 }, { k: 'wallS', at: 0.7259, side: -26, rot: Math.PI / 2 }, { k: 'block', at: 0.44277, side: 24 }, { k: 'block', at: 0.44277, side: -24 }, { k: 'board_warn', at: 0.8504, side: 18, rot: Math.PI }],
    medals: { cristal: 66.2, or: 69.7, argent: 80.2, bronze: 94.1 },
  },
  {
    // Chapitre 4 · 5/6 — ACROBATIQUE (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → looping. Trois sauts de toit en toit : chacun se reçoit sur une
    // descente, les deux premiers suivis d'un toit en PLAQUE ; chicanes longues, wall-ride entre deux tours, avenue large sous un portique pour finir. Panneaux de montée avant
    // chaque rampe.
    id: 'tours', name: 'Tours Jumelles', decor: 'city', difficulty: 4, profil: 'acrobatique',
    appris: 'Départ : trois boosters → looping. Au programme : trois sauts de toit en toit, toits en plaques, chicanes longues, wall-ride entre deux tours, avenue large sous un portique.',
    goal: { id: 'under', t: 47.5 },
    opts: { l: 16 }, pilot: { vCap: 60 },
    script: 'start*2 B3 O S2 B2 [crv2] UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 [crv1] UU G2 DD [cdo1] [plate2]*10 S [tr01s] S2< [tr10s] S C*3 B2 [crv2] UX G2 DX DX [cdo2] WI W WO S ZL3 S3 finish*2',
    obst: [{ k: 'board_up', at: 0.215, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.37, side: -20, rot: Math.PI }, { k: 'board_up', at: 0.455, side: -18, rot: Math.PI }, { k: 'board_up', at: 0.73, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.833, side: 0, s: 2 }, { k: 'pillarBase', at: 0.827, side: 36 }, { k: 'pillarBase', at: 0.827, side: -36 }, { k: 'board_left', at: 0.87, side: 20, rot: Math.PI }],
    medals: { cristal: 43.7, or: 46, argent: 52.9, bronze: 62.1 },
  },
  {
    // Chapitre 7 · 3/6 — ROLLERCOASTER (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : tire-bouchon à gauche dès la deuxième case. Grand double looping, chicane longue,
    // wall-rides gauche puis droite, TUBE qui tourne à droite puis à gauche entre les astéroïdes, LOOPING MODULAIRE (deux murs de chaque côté), route large sous un portique de
    // poutres, plongeon à 38°, chicane longue.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: 'ceinture', name: 'Ceinture d’Astéroïdes', decor: 'orbit', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : tire-bouchon à gauche dès la deuxième case. Au programme : double looping, chicanes longues, wall-ride en bosse (monter, redescendre), wall-ride à droite, tube qui tourne, looping modulaire, route large, plongeon.',
    goal: { id: 'speed', v: 250 },
    opts: { l: 10 }, pilot: { vCap: 66 },
    script: 'start*2 S CKL S B3 OBDL S2 C*1 ZR3 B2 [tr01s] ZL4< ZR4< [tr10s] S [tr02s] S3> [tr20s] S B TI TM TRR TM TLL TM TO S LPR2 S WI W WO S B [cdi2] DX [cdo2] S2 ZL3 S2 B2 finish*2',
    obst: [{ k: 'board_warn', at: 0.01085, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.08466, side: -18, rot: Math.PI }, { k: 'board_right', at: 0.20912, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.54631, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.70839, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.84298, side: 0, s: 2 }, { k: 'beamPost', at: 0.83864, side: 36 }, { k: 'beamPost', at: 0.83864, side: -36 }, { k: 'board_left', at: 0.91534, side: 20, rot: Math.PI }],
    medals: { cristal: 46.9, or: 49.3, argent: 56.7, bronze: 66.6 },
  },
  {
    // Chapitre 5 · 4/6 — ROLLERCOASTER (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : tire-bouchon dès la troisième case. Hélice montante de quatre grandes courbes
    // (16 niveaux), checkpoint au sommet, hélice descendante à gauche, double looping, route large sous un portique, wall-ride à gauche, chicane longue, wall-ride à droite, LOOPING
    // MODULAIRE (un mur de chaque côté), chicane longue.
    id: 'helice', name: 'Double Hélice', decor: 'polar', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : tire-bouchon dès la troisième case. Au programme : double hélice (montée, descente), double looping, route large sous un portique, wall-rides des deux côtés, chicanes longues, looping modulaire.',
    goal: { id: 'section', a: 1, t: 54.2 },
    opts: { l: 2 }, pilot: { vCap: 40 },
    script: 'start*2 S2 CK S B2 CBR4 CBR4 CBR4 CBR4 S S C*1 [cvdBigL2] [cvdBigL2] [cvdBigL2] [cvdBigL2] S B OD S WI W WO S [tr01s] S3< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 LPR1 S B2 ZL3 S finish*2',
    obst: [{ k: 'board_warn', at: 0.025, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.33, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.484, side: 0, s: 2 }, { k: 'pillarBase', at: 0.478, side: 36 }, { k: 'pillarBase', at: 0.478, side: -36 }, { k: 'board_right', at: 0.61, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.785, side: 18, rot: Math.PI }, { k: 'board_left', at: 0.93, side: 20, rot: Math.PI }],
    medals: { cristal: 66.7, or: 70.2, argent: 80.8, bronze: 94.8 },
  },
  {
    // Chapitre 6 · 4/6 — ROLLERCOASTER (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → tube, puis la CHEMINÉE (montée en L, mur de quatre niveaux, sommet).
    // Plongeon à 38°, grand looping, wall-rides gauche et droite, chicane longue, LOOPING MODULAIRE à gauche, route large sous un portique, TUBE qui tourne à droite puis à gauche,
    // route ÉTROITE et chicane longue pour finir.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: 'cheminee', name: 'Cheminée du Volcan', decor: 'volcano', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : trois boosters → tube, puis la cheminée (mur de quatre niveaux). Au programme : plongeon, grand looping, wall-ride en bosse (monter, redescendre), wall-ride, looping modulaire, route large, tube qui tourne, route étroite.',
    goal: { id: 'section', a: 1, t: 43.4 },
    opts: { l: 2 }, pilot: { vCap: 66 },
    script: 'start*2 B3 TI TM2 TO QU WA4 CR S C*1 [cdi2] DX [cdo2] B OB S2 B [tr01s] ZL4< ZR4< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 LPL2 S WI W WO S TI TM TRR TM TLL TM TO S NI N2 NO S ZL3 S B2 finish*2',
    obst: [{ k: 'board_warn', at: 0.08646, side: 18, rot: Math.PI }, { k: 'sign_down', at: 0.18164, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.21247, side: -18, rot: Math.PI }, { k: 'board_right', at: 0.46046, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.59718, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.72319, side: 0, s: 2 }, { k: 'pillar', at: 0.71783, side: 36 }, { k: 'pillar', at: 0.71783, side: -36 }, { k: 'board_warn', at: 0.88941, side: 16, rot: Math.PI }],
    medals: { cristal: 47.5, or: 50, argent: 57.5, bronze: 67.5 },
  },
  {
    // Chapitre 3 · 4/6 — ROLLERCOASTER (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : quatre boosters → TRIPLE looping. Wall-ride à gauche, chicane longue, wall-ride à
    // droite, grand double looping, LOOPING MODULAIRE à gauche (trois murs de chaque côté), TUBE qui tourne à droite puis à gauche, plongeon à 38°, route large sous un portique,
    // chicane longue. Panneaux danger avant chaque looping et avant le tube.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : en haut à gauche, en bas à droite.
    id: 'vrille', name: 'Tourbillon Tropical', decor: 'isles', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : quatre boosters → triple looping. Au programme : wall-rides des deux côtés, un bloc sur chaque mur, chicane longue, double looping, looping modulaire, tube qui tourne, plongeon à 38°, route large sous un portique.',
    goal: { id: 'speed', v: 245 },
    opts: { l: 8 }, pilot: { vCap: 66 },
    script: 'start*2 B4 OBT S2 C*1 B2 [tr01s] S3< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B OBDL S C*3 B2 LPL3 S TI TM TRR TM TLL TM TO S B2 [cdi2] DX [cdo2] S WI W WO S ZL3 S B2 finish*2',
    obst: [{ k: 'board_warn', at: 0.03, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.295, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.42, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.555, side: -18, rot: Math.PI }, { k: 'board_warn', at: 0.692, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.91, side: 0, s: 2 }, { k: 'pillar', at: 0.905, side: 36 }, { k: 'pillar', at: 0.905, side: -36 }, { k: 'board_left', at: 0.926, side: 20, rot: Math.PI }, { k: 'block', at: 0.26161, wall: 'haut', s: 2 }, { k: 'block', at: 0.38183, wall: 'bas', s: 2 }],
    medals: { cristal: 52.7, or: 55.5, argent: 63.8, bronze: 74.9 },
  },
  {
    // Chapitre 1 · 5/6 — ROLLERCOASTER (la finale du chapitre ; 0.9.74 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis une montée verticale (montée en L,
    // mur de 3, sommet). Chute, virage relevé, slalom de wall-rides gauche / droite, LOOPING MODULAIRE à droite, chicane longue, arche mur → plafond → mur, virage géant, ROUTE LARGE
    // sous un portique, bifurcation (petit saut tout droit, ou par le mur de droite), un TUBE qui tourne, hélice montante à gauche, descente, second virage géant, ARCHE PLEINE entre
    // deux murs pleins, chicane longue et LOOPING MODULAIRE à gauche ; arrivée sous une arche. Plus de 20 cases sur un mur.
    id: 'grandtour', name: 'Le Grand Tour', decor: 'desert', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : trois boosters → montée verticale (montée en L, mur, sommet). Au programme : wall-rides, deux loopings modulaires, arche mur → plafond → mur, route large, bifurcation saut ou mur, tube qui tourne, virages géants, arche pleine entre deux murs.',
    goal: { id: 'section', a: 2, b: 3, t: 33.3 },
    opts: { l: 3 },
    script: 'start B3 QU WA3 CR S [cdi2] DX [cdo2] B BRR S [tr01s] S3< [tr10s] S [tr02s] S3> [tr20s] S B2 LPR1 S C S ZR3 [tr01s] S2< [tr13s] S2^ [tr31s] S2< [tr10s] S2 XR S2 C WI W WO SPL U G1 D S ALT [tr02s] S2> [tr20s] MRG S B2 TI TLL TRR TO CBL2 CBL2 S [cdi1] [dn2] [cdo1] XR S2 C B3 ZL3 LPL1 S2 finish*2',
    obst: [{ k: 'board_warn', at: 0.3, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.905, side: -18, rot: Math.PI }, { k: 'gantry', at: 0.605, side: 0, s: 2 }, { k: 'pillar', at: 0.6, side: 36 }, { k: 'pillar', at: 0.6, side: -36 }, { k: 'archS', at: 0.847, side: 0 }, { k: 'wallS', at: 0.84, side: 26, rot: Math.PI / 2 }, { k: 'wallS', at: 0.84, side: -26, rot: Math.PI / 2 }, { k: 'board_right', at: 0.555, side: -24, rot: Math.PI }],
    medals: { cristal: 78.2, or: 82.4, argent: 94.7, bronze: 111.2 },
  },
  {
    // Chapitre 7 · 4/6 — SPEEDWAY EN DEUX TOURS (0.10.6 : refait AUTOUR des nouvelles pièces ; trois tours avant, l'anneau agrandi en fait deux). Ouverture : deux boosters puis
    // un tube, entre deux murs de la station. L'anneau : quatre très grands virages relevés, chicane serrée de part et d'autre du checkpoint, route large sous un portique, wall-ride
    // à gauche, chicanes longues puis rapides. Le circuit se referme : l'arrivée jouxte le départ. Objectif : ne toucher aucune bordure.
    id: 'grandanneau', name: 'Grand Anneau', decor: 'orbit', difficulty: 4, profil: 'speedway',
    appris: 'Départ : deux boosters puis un tube, entre deux murs de la station. Au programme : deux tours de l’anneau, quatre très grands virages relevés, chicanes, route large sous un portique, wall-ride.',
    goal: { id: 'section', a: 1, b: 2, t: 30.2 },
    opts: { l: 6 }, pilot: { vCap: 70 }, laps: 2,
    script: 'start*2 B2 TB S2 BRR B ZR C*2 ZL B WI W WO BRR S [tr01l] S2< [tr10l] S BRR B ZR3 ZL3 S ZR4 ZL4 BRR finish*2',
    obst: [{ k: 'wallS', at: 0.01, side: 26, rot: Math.PI / 2 }, { k: 'wallS', at: 0.01, side: -26, rot: Math.PI / 2 }, { k: 'board_right', at: 0.095, side: -20, rot: Math.PI }, { k: 'gantry', at: 0.154, side: 0, s: 2 }, { k: 'pillar', at: 0.151, side: 36 }, { k: 'pillar', at: 0.151, side: -36 }, { k: 'board_right', at: 0.322, side: -20, rot: Math.PI }, { k: 'board_right', at: 0.378, side: -20, rot: Math.PI }],
    medals: { cristal: 74.2, or: 78.1, argent: 89.9, bronze: 105.5 },
  },
  {
    // Chapitre 3 · 5/6 — ACROBATIQUE en BASSE GRAVITÉ (50 % ; 0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : plaque de gravité, vide et chute de six niveaux. Trois grands
    // sauts lunaires reçus sur des descentes, les deux premiers suivis d'une PLAQUE bordée (des cratères en pyramide à côté), chicanes longues et dos d'âne entre les sauts, route
    // large sous un portique à l'arrivée. Panneaux de montée avant chaque rampe.
    id: 'lunaire', name: 'Sauts Lunaires', decor: 'isles', difficulty: 4, profil: 'acrobatique',
    appris: 'Départ : plaque de basse gravité, vide et chute de six niveaux. Au programme : trois grands sauts lunaires, plaques entre des cratères, chicanes longues, dos d’âne, route large sous un portique.',
    goal: { id: 'perfect', n: 2 },
    opts: { l: 28 },
    script: 'start*2 S.g50 G2 V-6 [dn4] [cdo2] S C*3 B2 S [crv1] UU G3 DD [cdo1] [plate3]*10 ZR3 S [crs1] S2 [cds1] C*3 B2 S [crv1] UU G3 DD [cdo1] [plate3]*10 ZL3 S [crs1] S2 [cds1] C*3 B2 S [crv1] UU G3 DD [cdo1] S2 WI W WO S3 finish*2',
    obst: [{ k: 'board_up', at: 0.14, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.243, side: -20, rot: Math.PI }, { k: 'pyramidS', at: 0.228, side: 60 }, { k: 'pyramidS', at: 0.228, side: -60 }, { k: 'board_up', at: 0.455, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.56, side: 20, rot: Math.PI }, { k: 'wedge', at: 0.545, side: 60 }, { k: 'board_up', at: 0.77, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.9, side: 0, s: 2 }, { k: 'pillarThin', at: 0.895, side: 36 }, { k: 'pillarThin', at: 0.895, side: -36 }],
    medals: { cristal: 51, or: 53.7, argent: 61.8, bronze: 72.5 },
  },
  {
    // Chapitre 5 · 5/6 — SPEEDWAY (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : très grand virage relevé pris sans booster, puis trois boosters. Virages relevés en
    // couronne, deux routes larges sous des portiques, chicane rapide, wall-ride à droite, grand S, TUBE qui tourne à droite puis à gauche. Aucun virage serré ; objectif : ne toucher
    // aucune bordure.
    // 0.11.3 (wall-ride) : wall-ride en slalom : un bloc sur le haut du mur (passer dessous), puis un sur le bas (passer dessus).
    id: 'couronne', name: 'Couronne Boréale', decor: 'polar', difficulty: 5, profil: 'speedway',
    appris: 'Départ : très grand virage relevé sans booster, puis trois boosters. Au programme : virages relevés en couronne, deux routes larges sous des portiques, chicane rapide, wall-ride en slalom entre deux blocs, grand S, tube qui tourne.',
    goal: { id: 'speed', v: 240 },
    opts: { l: 6 }, pilot: { vCap: 70 },
    script: 'start*3 BRR B3 S BLL S2 WI W2 WO S B BRR C*2 S ZR4 S [tr02l] S4> [tr20l] BLL B S2 ZZR S BRR B S2 TI TM TRR TM TLL TM TO S BLL B2 WI W WO S B2 finish*2',
    obst: [{ k: 'gantry', at: 0.2, side: 0, s: 2 }, { k: 'pillar', at: 0.194, side: 36 }, { k: 'pillar', at: 0.194, side: -36 }, { k: 'board_right', at: 0.31, side: -20, rot: Math.PI }, { k: 'board_right', at: 0.555, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.685, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.947, side: 0, s: 2 }, { k: 'pillar', at: 0.941, side: 36 }, { k: 'pillar', at: 0.941, side: -36 }, { k: 'block', at: 0.41077, wall: 'haut', s: 2 }, { k: 'block', at: 0.43732, wall: 'bas', s: 2 }],
    medals: { cristal: 51.9, or: 54.7, argent: 62.9, bronze: 73.8 },
  },
  {
    // Chapitre 6 · 5/6 — SPEEDWAY EN DEUX TOURS (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters puis une montée douce de deux niveaux. Le tour du cratère :
    // quatre très grands virages relevés, wall-ride, route large sous un portique, descente douce, chicanes rapides puis longues (deux pyramides de lave dans le cratère). Le circuit se
    // referme : l'arrivée jouxte le départ. Aucun virage serré ; objectif : ne toucher aucune bordure.
    id: 'caldeira', name: 'Caldeira', decor: 'volcano', difficulty: 5, profil: 'speedway',
    appris: 'Départ : deux boosters, montée douce. Au programme : deux tours du cratère, quatre très grands virages relevés, wall-ride, route large sous un portique, chicanes rapides et longues.',
    goal: { id: 'section', a: 0, b: 1, t: 22.4 },
    opts: { l: 6 }, pilot: { vCap: 70 }, laps: 2,
    script: 'start*2 B2 GU4 S BRR B S [tr02l] S4> [tr20l] WI W WO BRR B S2 C*3 GD4 S BRR B ZR4 S ZL4 B ZR3 ZL3 S2 BRR finish*2',
    obst: [{ k: 'gantry', at: 0.169, side: 0, s: 2 }, { k: 'pillar', at: 0.165, side: 36 }, { k: 'pillar', at: 0.165, side: -36 }, { k: 'pyramidS', at: 0.3, side: 60 }, { k: 'pyramidS', at: 0.3, side: -60 }, { k: 'board_right', at: 0.315, side: -20, rot: Math.PI }, { k: 'board_right', at: 0.39, side: -20, rot: Math.PI }],
    medals: { cristal: 74, or: 77.9, argent: 89.6, bronze: 105.2 },
  },
  {
    // Chapitre 5 · 6/6 — TECHNIQUE (0.10.4 : refait AUTOUR des nouvelles pièces). Ouverture : poudreuse (deux cases), booster. Rafales de vent latéral, épingles, route ÉTROITE
    // (12 m) entre des piliers, vent fort, deux chicanes serrées, wall-ride, deux dalles de neige, poudreuse, CROISEMENT traversé deux fois (boucle de virages serrés), descente.
    id: 'blizzard', name: 'Blizzard', decor: 'polar', difficulty: 5, profil: 'technique',
    appris: 'Départ : poudreuse, booster. Au programme : vent latéral, épingles, route étroite entre des piliers, chicanes serrées, wall-ride, poudreuse, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 1, a: 1, b: 2 },
    opts: { l: 8 },
    script: 'start*2 S2.p B S2 R S.w150 L S B S2.p R S L B C*3 B NI N2 NO S3.w120 R S R S B ZR S ZL B S2 [tr01s] S2< [tr10s] S L B S.p R S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*1',
    obst: [{ k: 'board_warn', at: 0.255, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.277, side: 14 }, { k: 'pillarThin', at: 0.277, side: -14 }, { k: 'pillarThin', at: 0.291, side: 14 }, { k: 'pillarThin', at: 0.291, side: -14 }, { k: 'board_right', at: 0.42, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.47, side: 16, rot: Math.PI }, { k: 'slab', at: 0.645, side: 24 }, { k: 'slab', at: 0.645, side: -24 }, { k: 'board_warn', at: 0.775, side: 16, rot: Math.PI }],
    medals: { cristal: 58.1, or: 61.1, argent: 70.3, bronze: 82.5 },
  },
  {
    // Chapitre 4 · 6/6 — ROLLERCOASTER (0.10.3 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → LIFT HILL (deux montées droites de quatre niveaux, accélérées).
    // Viaduc au sommet, plongeon, grand looping, wall-ride à gauche, chicane longue, wall-ride à droite, LOOPING MODULAIRE à gauche, avenue large sous un portique, TUBE qui tourne
    // à droite puis à gauche, chicane longue.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend (chicanes rapides posées sur le mur).
    // 0.11.4 (familles) : bifurcation EN T au sommet : sauter le vide ou faire le tour par la branche.
    id: 'viaduc', name: 'Viaduc Vertical', decor: 'city', difficulty: 5, profil: 'rollercoaster',
    appris: 'Départ : trois boosters → lift hill accéléré. Au programme : viaduc au sommet, saut ou détour en T, plongeon, grand looping, wall-ride en bosse (monter, redescendre), wall-ride à droite, looping modulaire, avenue large sous un portique, tube qui tourne.',
    goal: { id: 'air', t: 2 },
    opts: { l: 2 }, pilot: { vCap: 66 },
    script: 'start*2 B3 [crv4] UX.b UX.b [cro4] TSPLL U G1 D TALT S R S3 R S TMRG C*1 S2 [cdi2] DX DX [cdo2] B OB S2 B [tr01s] ZL4< ZR4< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 LPL2 S WI W WO S TI TM TRR TM TLL TM TO S ZL3 S B2 finish*2',
    obst: [{ k: 'sign_down', at: 0.13072, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.17356, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.44978, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.59749, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.73929, side: 0, s: 2 }, { k: 'pillar', at: 0.73486, side: 36 }, { k: 'pillar', at: 0.73486, side: -36 }, { k: 'board_warn', at: 0.75702, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.92393, side: 20, rot: Math.PI }],
    medals: { cristal: 51.2, or: 53.9, argent: 62, bronze: 72.7 },
  },
  {
    // Chapitre 3 · 6/6 — SPEEDWAY (0.10.2 : refait AUTOUR des nouvelles pièces). Ouverture : longue pente douce vers la mer (six demi-niveaux). Très grands virages relevés, route
    // large sous un portique, chicane rapide, wall-ride à droite, descente, CROISEMENT traversé deux fois (boucle de trois virages géants), grand S ; deux pyramides de roche à
    // l'arrivée. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement : virage géant relevé, puis montée et descente d'un niveau.
    id: 'archipel', name: 'Grand Archipel', decor: 'isles', difficulty: 5, profil: 'speedway',
    appris: 'Départ : longue pente douce vers la mer. Au programme : très grands virages relevés, route large sous un portique, chicane rapide, wall-ride, croisement traversé deux fois (boucle relevée puis en pente), grand S.',
    goal: { id: 'under', t: 61.5 },
    opts: { l: 8 }, pilot: { vCap: 70 },
    script: 'start*3 GD6 BRR S B BLL S2 C*2 WI W2 WO S ZR4 S B [tr02l] S4> [tr20l] BRR S2 [cdi1] [dn2] [cdo1] B BLL S2 JX S4 XBR XUR1 XDR1 S2 C*3 S JX S B BRR S2 ZZL S B2 finish*2',
    obst: [{ k: 'gantry', at: 0.23061, side: 0, s: 2 }, { k: 'pillarBase', at: 0.22507, side: 36 }, { k: 'pillarBase', at: 0.22507, side: -36 }, { k: 'board_right', at: 0.25, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.58657, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.63227, side: -24, rot: Math.PI }, { k: 'board_left', at: 0.9259, side: 24, rot: Math.PI }, { k: 'pyramidS', at: 0.96745, side: 28 }, { k: 'pyramidS', at: 0.96745, side: -28 }],
    medals: { cristal: 56.9, or: 59.9, argent: 68.9, bronze: 80.9 },
  },
  {
    // Chapitre 7 · 5/6 — ACROBATIQUE (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters puis une plaque d'APESANTEUR (gravité à 20 %). Trois sauts de huit
    // cases, chacun reçu sur une longue descente de huit pentes ; le premier se prolonge sur une PLAQUE entre deux modules. Chicanes longues autour des wall-rides gauche et droite,
    // route large sous un portique pour finir. Panneaux de montée avant chaque rampe.
    id: 'apesanteur', name: 'Apesanteur', decor: 'orbit', difficulty: 5, profil: 'acrobatique',
    appris: 'Départ : deux boosters puis une plaque d’apesanteur. Au programme : trois sauts de huit cases reçus sur de longues descentes, une plaque entre deux modules, chicanes longues, wall-rides, route large.',
    goal: { id: 'under', t: 76 },
    opts: { l: 44 }, pilot: { vCap: 48 },
    script: 'start*2 B2 S.g20 [crv1] UU G8 D D D D D D D D [plate3]*10 C*3 B2 [crv1] UU G8 D D D D D D D D S ZR3 S [tr01s] S2< [tr10s] S ZL3 [tr02s] S2> [tr20s] S C*3 B2 [crv1] UU G8 D D D D D D D D S WI W WO S2 finish*2',
    obst: [{ k: 'board_up', at: 0.045, side: 18, rot: Math.PI }, { k: 'block', at: 0.19, side: 60 }, { k: 'block', at: 0.19, side: -60 }, { k: 'board_right', at: 0.385, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.565, side: 20, rot: Math.PI }, { k: 'board_up', at: 0.77, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.935, side: 0, s: 2 }, { k: 'pillarThin', at: 0.93, side: 36 }, { k: 'pillarThin', at: 0.93, side: -36 }],
    medals: { cristal: 69.8, or: 73.5, argent: 84.5, bronze: 99.2 },
  },
  {
    // Chapitre 6 · 6/6 — ACROBATIQUE (0.10.5 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → rampe droite de quatre niveaux et un vide de deux cases. Quatre
    // sauts : les deux grands se reçoivent sur une descente suivie d'une PLAQUE de lave refroidie (entre des cônes), un saut à anneau turbo ; chicanes longues, wall-ride, route large
    // sous un portique pour finir. Panneaux de montée avant chaque rampe.
    id: 'eruption', name: 'Éruption', decor: 'volcano', difficulty: 5, profil: 'acrobatique',
    appris: 'Départ : trois boosters → rampe de quatre niveaux et vide de deux cases. Au programme : quatre sauts, plaques de lave refroidie, saut à anneau turbo, chicanes longues, wall-ride, route large.',
    goal: { id: 'under', t: 47.5 },
    opts: { l: 16 }, pilot: { vCap: 60 },
    script: 'start*2 B3 UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 [crv1] UU GR2 DD [cdo1] S [tr01s] S2< [tr10s] S C*3 B2 [crv2] UX G2 DX DX [cdo2] [plate2]*10 S2 C*3 ZL3 B2 [crv1] UU G2 DD [cdo1] WI W WO S3 finish*2',
    obst: [{ k: 'board_up', at: 0.05, side: 18, rot: Math.PI }, { k: 'pyramidS', at: 0.15, side: 60 }, { k: 'pyramidS', at: 0.15, side: -60 }, { k: 'board_right', at: 0.205, side: -20, rot: Math.PI }, { k: 'board_up', at: 0.3, side: -18, rot: Math.PI }, { k: 'board_up', at: 0.57, side: 18, rot: Math.PI }, { k: 'wedge', at: 0.665, side: 60 }, { k: 'board_left', at: 0.72, side: 20, rot: Math.PI }, { k: 'board_up', at: 0.815, side: -18, rot: Math.PI }, { k: 'gantry', at: 0.903, side: 0, s: 2 }, { k: 'pillarBase', at: 0.897, side: 36 }, { k: 'pillarBase', at: 0.897, side: -36 }],
    medals: { cristal: 43.9, or: 46.2, argent: 53.1, bronze: 62.4 },
  },
  {
    // Chapitre 7 · 6/6 — TECHNIQUE (0.10.6 : refait AUTOUR des nouvelles pièces). Ouverture : départ sur une plateforme de la station. Épingles, coursive ÉTROITE (12 m) entre des
    // piliers fins, lacets en S, wall-ride, deux blocs de la station, chicanes serrées, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: 'zenith', name: 'Station Zénith', decor: 'orbit', difficulty: 5, profil: 'technique',
    appris: 'Départ : sur une plateforme de la station. Au programme : épingles, coursive étroite entre des piliers, lacets en S, wall-ride, chicanes serrées, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 6 },
    script: 'start*2 P2 B S R B S L S R B S2 C*3 B NI N2 NO S L R L R B S2 [tr01s] S2< [tr10s] S3 L B ZR S ZL B S R B JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'board_warn', at: 0.232, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.254, side: 14 }, { k: 'pillarThin', at: 0.254, side: -14 }, { k: 'pillarThin', at: 0.269, side: 14 }, { k: 'pillarThin', at: 0.269, side: -14 }, { k: 'block', at: 0.53, side: 24 }, { k: 'block', at: 0.53, side: -24 }, { k: 'board_right', at: 0.605, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.66, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.756, side: 16, rot: Math.PI }],
    medals: { cristal: 51.9, or: 54.6, argent: 62.8, bronze: 73.7 },
  },
  // ==== 0.9 : quatre nouveaux thèmes (6 circuits chacun) ============================
  // ---- Fonds marins : courants (tapis roulants), eau et bateau, bulles de verre ----
  {
    // Chapitre 8 · 1/6 — SPRINT (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, un CONTRE-COURANT (tapis à 40 %) puis un courant à 170 %. Dos d'âne,
    // chicanes rapides, très grand virage plat, courant, deux pyramides de corail, route large sous un portique, second très grand virage plat, un TUBE qui tourne à droite puis à
    // gauche, descente, grand S et chicane longue. Aucun virage serré.
    id: 'courant', name: 'Courant Chaud', decor: 'reef', difficulty: 2, profil: 'sprint',
    appris: 'Départ : deux boosters, contre-courant puis courant. Au programme : chicanes rapides, très grands virages plats, route large sous un portique, tube qui tourne à droite puis à gauche, grand S.',
    goal: { id: 'under', t: 47 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B2 S2.t40 S2.t170 S [crs1] S2 [cds1] B ZR4 S ZL4 S HR S3.t137 B C*3 WI W2 WO S2 HL S2 TI TM TRR TM TLL TM TO S B [cdi1] [dn2] [cdo1] S ZZR S2 ZL3 S B2 finish*2',
    obst: [{ k: 'board_right', at: 0.16, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.24, side: 20, rot: Math.PI }, { k: 'pyramidS', at: 0.375, side: 28 }, { k: 'pyramidS', at: 0.375, side: -28 }, { k: 'gantry', at: 0.423, side: 0, s: 2 }, { k: 'pillarBase', at: 0.417, side: 36 }, { k: 'pillarBase', at: 0.417, side: -36 }, { k: 'board_warn', at: 0.51, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.815, side: -20, rot: Math.PI }],
    medals: { cristal: 44.1, or: 46.4, argent: 53.4, bronze: 62.6 },
  },
  {
    // Chapitre 8 · 2/6 — TECHNIQUE (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : booster puis un courant (tapis à 137 %). Lacets en S, passage ÉTROIT (12 m) entre
    // des coraux fins, pont de verre, deux chicanes serrées, deux cales de roche, wall-ride, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: 'corail', name: 'Jardin de Corail', decor: 'reef', difficulty: 3, profil: 'technique',
    appris: 'Départ : booster puis un courant. Au programme : lacets en S, passage étroit entre des coraux, pont de verre, chicanes serrées, wall-ride, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 1, a: 1, b: 2 },
    opts: { l: 6 },
    script: 'start*1 B S2.t137 S2 R S L S R S L B C*3 B NI N2 NO S R S2.v S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'board_warn', at: 0.235, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.257, side: 14 }, { k: 'pillarThin', at: 0.257, side: -14 }, { k: 'pillarThin', at: 0.272, side: 14 }, { k: 'pillarThin', at: 0.272, side: -14 }, { k: 'board_right', at: 0.4, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.455, side: 16, rot: Math.PI }, { k: 'wedge', at: 0.52, side: 24 }, { k: 'wedge', at: 0.52, side: -24, rot: Math.PI }, { k: 'board_warn', at: 0.76, side: 16, rot: Math.PI }],
    medals: { cristal: 51.9, or: 54.7, argent: 62.9, bronze: 73.8 },
  },
  {
    // Chapitre 8 · 3/6 — ROLLERCOASTER (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → wall-ride à droite sur la coque. Morceaux de l'épave (mur en L,
    // poutre), double looping, wall-ride à gauche, chicane longue, LOOPING MODULAIRE (deux murs de chaque côté), route large sous un portique, chicane longue, TUBE qui tourne à
    // droite puis à gauche, passage ÉTROIT et plongeon à 38°.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : en bas à droite, en haut à gauche.
    id: 'epave', name: 'Épave Engloutie', decor: 'reef', difficulty: 3, profil: 'rollercoaster',
    appris: 'Départ : trois boosters → wall-ride sur la coque. Au programme : double looping, wall-rides des deux côtés, un bloc sur chaque mur, looping modulaire, route large, tube qui tourne, passage étroit, plongeon.',
    goal: { id: 'speed', v: 250 },
    opts: { l: 12 }, pilot: { vCap: 66 },
    script: 'start*2 B3 [tr02s] S3> [tr20s] S C*1 B2 OD S2 B [tr01s] S3< [tr10s] S2 ZR3 S2 LPR2 S WI W WO S ZL3 S2 TI TM TRR TM TLL TM2 TO S NI N2 NO S B [cdi2] DX [cdo2] S3 B2 finish*2',
    obst: [{ k: 'wallSL', at: 0.115, side: 28 }, { k: 'beamL', at: 0.115, side: -28 }, { k: 'board_warn', at: 0.15, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.395, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.45, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.599, side: 0, s: 2 }, { k: 'beamPost', at: 0.594, side: 36 }, { k: 'beamPost', at: 0.594, side: -36 }, { k: 'board_warn', at: 0.678, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.852, side: 16, rot: Math.PI }, { k: 'block', at: 0.0796, wall: 'bas', s: 2 }, { k: 'block', at: 0.33617, wall: 'haut', s: 2 }],
    medals: { cristal: 44.7, or: 47, argent: 54.1, bronze: 63.5 },
  },
  {
    // Chapitre 8 · 4/6 — ACROBATIQUE en GRAVITÉ LOURDE (130 % ; 0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : cinq boosters, plaque de gravité. Quatre sauts courts et
    // puissants reçus sur des descentes ; deux se prolongent sur une PLAQUE (entre des rochers) ; chicanes longues, wall-ride, route large sous un portique pour finir. Panneaux de
    // montée avant chaque rampe.
    id: 'meduses', name: 'Méduses Électriques', decor: 'reef', difficulty: 4, profil: 'acrobatique',
    appris: 'Départ : cinq boosters, gravité lourde. Au programme : quatre sauts courts et puissants, deux plaques entre des rochers, chicanes longues, wall-ride, route large sous un portique.',
    goal: { id: 'under', t: 53 },
    opts: { l: 24 }, pilot: { vCap: 62 },
    script: 'start*2 B5 S.g130 S2 [crv2] UX G1 DX DX [cdo2] [plate3]*10 S2 C*3 B3 [crv2] UX G1 DX DX [cdo2] S ZR3 S2 C*3 B3 [crv1] UU G1 DD [cdo1] [plate2]*10 S [tr01s] S2< [tr10s] S3 C*3 ZL3 B3 [crv2] UX G1 DX DX [cdo2] WI W WO S3 finish*2',
    obst: [{ k: 'board_up', at: 0.11, side: 18, rot: Math.PI }, { k: 'pyramidS', at: 0.2, side: 60 }, { k: 'pyramidS', at: 0.2, side: -60 }, { k: 'board_up', at: 0.285, side: -18, rot: Math.PI }, { k: 'board_right', at: 0.368, side: -20, rot: Math.PI }, { k: 'board_up', at: 0.5, side: 18, rot: Math.PI }, { k: 'board_left', at: 0.74, side: 20, rot: Math.PI }, { k: 'board_up', at: 0.83, side: -18, rot: Math.PI }, { k: 'gantry', at: 0.92, side: 0, s: 2 }, { k: 'pillarThin', at: 0.915, side: 36 }, { k: 'pillarThin', at: 0.915, side: -36 }],
    medals: { cristal: 49, or: 51.6, argent: 59.4, bronze: 69.7 },
  },
  {
    // Chapitre 8 · 5/6 — ROLLERCOASTER (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : plongeon dans les abysses (deux descentes à 38°) puis un grand looping. Deux
    // rochers, wall-rides gauche et droite, chicane longue, remontée en hélice, LOOPING MODULAIRE à gauche, route large sous un portique, TUBE qui tourne à droite puis à gauche,
    // chicane longue.
    id: 'abysses', name: 'Abysses', decor: 'reef', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : plongeon dans les abysses puis grand looping. Au programme : wall-rides des deux côtés, chicanes longues, remontée en hélice, looping modulaire, route large, tube qui tourne.',
    goal: { id: 'section', a: 1, t: 37.3 },
    opts: { l: 22 }, pilot: { vCap: 66 },
    script: 'start*2 B [cdi2] DX DX [cdo2] OB S2 C*1 B2 [tr01s] S3< [tr10s] S ZR3 S [tr02s] S3> [tr20s] S B2 CBR4 CBR4 B2 LPL2 S WI W WO S TI TM TRR TM TLL TM TO S ZL3 S B finish*2',
    obst: [{ k: 'sign_down', at: 0.012, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.06, side: -18, rot: Math.PI }, { k: 'block', at: 0.175, side: 26 }, { k: 'block', at: 0.175, side: -26 }, { k: 'board_right', at: 0.29, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.52, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.691, side: 0, s: 2 }, { k: 'pillar', at: 0.686, side: 36 }, { k: 'pillar', at: 0.686, side: -36 }, { k: 'board_warn', at: 0.717, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.915, side: 20, rot: Math.PI }],
    medals: { cristal: 43.7, or: 46, argent: 52.9, bronze: 62.1 },
  },
  {
    // Chapitre 8 · 6/6 — SPEEDWAY (0.10.7 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et un pont de VERRE entre deux pyramides de corail. Très grands virages
    // relevés, route large sous un portique, chicane rapide, wall-ride à droite, courant, grand S, CROISEMENT traversé deux fois (boucle de trois virages géants). Aucun virage
    // serré ; objectif : ne toucher aucune bordure.
    // 0.11.4 (familles) : la boucle du croisement DESCEND d'un niveau puis remonte.
    id: 'barriere', name: 'Grande Barrière', decor: 'reef', difficulty: 5, profil: 'speedway',
    appris: 'Départ : deux boosters et un pont de verre. Au programme : très grands virages relevés, route large sous un portique, chicane rapide, wall-ride, grand S, croisement traversé deux fois, boucle qui plonge et remonte.',
    goal: { id: 'speed', v: 265 },
    opts: { l: 6 }, pilot: { vCap: 70 },
    script: 'start*3 B2 S3.v BRR S B BLL S2 WI W2 WO S C*2 B ZR4 S [tr02l] S4> [tr20l] BRR S2.t137 BLL B S ZZR S BRR S JX S4 XDR1 XR XUR1 S2 C*3 S JX S B2 finish*2',
    obst: [{ k: 'pyramidS', at: 0.0296, side: 28 }, { k: 'pyramidS', at: 0.0296, side: -28 }, { k: 'gantry', at: 0.2456, side: 0, s: 2 }, { k: 'pillarBase', at: 0.2408, side: 36 }, { k: 'pillarBase', at: 0.2408, side: -36 }, { k: 'board_right', at: 0.2904, side: -20, rot: Math.PI }, { k: 'board_right', at: 0.6296, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.7544, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.8056, side: -24, rot: Math.PI }],
    medals: { cristal: 52.3, or: 55.1, argent: 63.4, bronze: 74.4 },
  },
  // ---- Usine mécanique : obstacles, tapis, moteur coupé, ascenseurs ----
  {
    // Chapitre 9 · 1/6 — SPRINT (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis le MOTEUR COUPÉ (trois cases) entre deux murs de l'atelier. Tapis
    // roulant, dos d'âne, chicanes rapides, très grand virage plat, un BUMPER sur la droite, route large sous un portique de poutres, des PIQUES sur la gauche, TUBE qui tourne à
    // droite puis à gauche, chicanes longues, descente, grand S. Aucun virage serré.
    id: 'chaine', name: 'Chaîne de Montage', decor: 'factory', difficulty: 2, profil: 'sprint',
    appris: 'Départ : trois boosters puis moteur coupé entre deux murs. Au programme : tapis roulant, chicanes rapides, bumper, route large sous un portique, piques, tube qui tourne, chicanes longues, grand S.',
    goal: { id: 'under', t: 48.5 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B3 S3.c B S2.t137 S [crs1] S2 [cds1] B ZR4 S ZL4 S HR S2 B C*3 WI W2 WO S HL S2 TI TM TRR TM TLL TM TO S ZR3 S ZL3 B [cdi1] [dn2] [cdo1] ZZR S B2 finish*2',
    obst: [{ k: 'bumper', at: 0.372, side: 7.5, s: 0.8 }, { k: 'spikes', at: 0.497, side: -7.5, s: 0.7 }, { k: 'wallS', at: 0.064, side: 26, rot: Math.PI / 2 }, { k: 'wallS', at: 0.064, side: -26, rot: Math.PI / 2 }, { k: 'board_right', at: 0.19, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.27, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.432, side: 0, s: 2 }, { k: 'beamPost', at: 0.426, side: 36 }, { k: 'beamPost', at: 0.426, side: -36 }, { k: 'board_warn', at: 0.506, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.736, side: -20, rot: Math.PI }],
    medals: { cristal: 45.5, or: 47.9, argent: 55, bronze: 64.6 },
  },
  {
    // Chapitre 9 · 2/6 — TECHNIQUE (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : bifurcation, la voie de droite est accélérée. Lacets en S, passage ÉTROIT (12 m) entre
    // des piliers fins, ralentisseurs, deux chicanes serrées, un BUMPER entre deux blocs d'acier, wall-ride, CROISEMENT traversé deux fois (boucle de virages serrés), descente, des
    // PIQUES avant l'arrivée.
    id: 'laminoir', name: 'Laminoir', decor: 'factory', difficulty: 3, profil: 'technique',
    appris: 'Départ : bifurcation, voie de droite accélérée. Au programme : lacets en S, passage étroit entre des piliers, ralentisseurs, chicanes serrées, bumper, wall-ride, croisement traversé deux fois, piques.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 6 },
    script: 'start*1 Y2.b B S R S L S R S L B C*3 B NI N2 NO S R S2.x S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'bumper', at: 0.543, side: -7.5, s: 0.8 }, { k: 'spikes', at: 0.958, side: 7.5, s: 0.7 }, { k: 'board_warn', at: 0.265, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.287, side: 14 }, { k: 'pillarThin', at: 0.287, side: -14 }, { k: 'pillarThin', at: 0.301, side: 14 }, { k: 'pillarThin', at: 0.301, side: -14 }, { k: 'board_right', at: 0.425, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.477, side: 16, rot: Math.PI }, { k: 'block', at: 0.543, side: 24 }, { k: 'block', at: 0.543, side: -24 }, { k: 'board_warn', at: 0.768, side: 16, rot: Math.PI }],
    medals: { cristal: 58.6, or: 61.7, argent: 70.9, bronze: 83.3 },
  },
  {
    // Chapitre 9 · 3/6 — ROLLERCOASTER (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une hélice montante de quatre courbes (les engrenages). Chicane
    // longue, TRIPLE looping à gauche, poutres en croix, wall-rides gauche puis droite, route large sous un portique, chicane longue, PIQUES ESCAMOTABLES, TUBE qui tourne à gauche
    // puis à droite, plongeon à 38°.
    // 0.11.3 (wall-ride) : un bloc sur chaque mur : en bas à gauche, en haut à droite.
    id: 'engrenages', name: 'Engrenages', decor: 'factory', difficulty: 3, profil: 'rollercoaster',
    appris: 'Départ : deux boosters et une hélice montante. Au programme : chicane longue, triple looping, wall-rides des deux côtés, un bloc sur chaque mur, route large sous un portique, piques escamotables, tube qui tourne, plongeon.',
    goal: { id: 'air', t: 2 },
    opts: { l: 10 }, pilot: { vCap: 66 },
    script: 'start*2 B2 CBR2 CBR2 CBR2 CBR2 S C*1 ZR3 B2 OTL S2 B [tr01s] S3< [tr10s] S [tr02s] S3> [tr20s] S2 WI W WO S ZL3 S2 TI TM TLL TM TRR TM TO S B [cdi2] DX [cdo2] S B2 finish*2',
    obst: [{ k: 'spikesPop', at: 0.605, side: 6.5, s: 0.75 }, { k: 'board_right', at: 0.128, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.188, side: 18, rot: Math.PI }, { k: 'beamX', at: 0.375, side: 28 }, { k: 'beamX', at: 0.375, side: -28 }, { k: 'gantry', at: 0.631, side: 0, s: 2 }, { k: 'beamPost', at: 0.626, side: 36 }, { k: 'beamPost', at: 0.626, side: -36 }, { k: 'board_left', at: 0.657, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.72, side: 18, rot: Math.PI }, { k: 'block', at: 0.45588, wall: 'bas', s: 2 }, { k: 'block', at: 0.55623, wall: 'haut', s: 2 }],
    medals: { cristal: 46.6, or: 49, argent: 56.4, bronze: 66.2 },
  },
  {
    // Chapitre 9 · 4/6 — SPEEDWAY (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters et un tunnel de quatre cases. Très grands virages relevés, un BUMPER, route
    // large sous un portique, chicane rapide, wall-ride à droite, moteur coupé, deux blocs de fonte, grand S, un second BUMPER avant un TUBE qui tourne à droite puis à gauche. Aucun
    // virage serré ; objectif : ne toucher aucune bordure.
    id: 'fonderie', name: 'Fonderie', decor: 'factory', difficulty: 4, profil: 'speedway',
    appris: 'Départ : trois boosters et un tunnel. Au programme : très grands virages relevés, deux bumpers, route large sous un portique, chicane rapide, wall-ride, moteur coupé, grand S, tube qui tourne.',
    goal: { id: 'nowall' },
    opts: { l: 6 }, pilot: { vCap: 70 },
    script: 'start*3 B3 S4# BRR S B BLL S2 WI W2 WO S C*2 B ZR4 S [tr02l] S4> [tr20l] BRR S2.c BLL B S ZZR S BRR S TI TM TRR TM TLL TM TO S B2 finish*2',
    obst: [{ k: 'bumper', at: 0.24, side: -7.5, s: 0.8 }, { k: 'bumper', at: 0.78, side: 7.5, s: 0.8 }, { k: 'gantry', at: 0.268, side: 0, s: 2 }, { k: 'pillar', at: 0.262, side: 36 }, { k: 'pillar', at: 0.262, side: -36 }, { k: 'board_right', at: 0.315, side: -20, rot: Math.PI }, { k: 'block', at: 0.65, side: 28 }, { k: 'block', at: 0.65, side: -28 }, { k: 'board_right', at: 0.66, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.785, side: 18, rot: Math.PI }],
    medals: { cristal: 46.4, or: 48.8, argent: 56.1, bronze: 65.9 },
  },
  {
    // Chapitre 9 · 5/6 — ACROBATIQUE (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une bande rebondissante (150 %). PIQUES ESCAMOTABLES, grand saut reçu
    // sur une descente puis une PLAQUE entre deux dalles de presse, chicane longue, rebond reçu sur une plaque, wall-ride, saut reçu sur une plaque, chicane longue, route large sous un
    // portique et un BUMPER pour finir. Panneaux de montée avant chaque saut.
    id: 'presse', name: 'Presse Hydraulique', decor: 'factory', difficulty: 4, profil: 'acrobatique',
    appris: 'Départ : deux boosters et une bande rebondissante. Au programme : piques escamotables, trois sauts reçus sur des plaques, chicanes longues, wall-ride, route large sous un portique, bumper.',
    goal: { id: 'under', t: 46.5 },
    opts: { l: 20 }, pilot: { vCap: 60 },
    script: 'start*2 B2 S4.j150 S3 C*3 B2 [crv2] UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 S.j150 G2 V-2 [plate3]*10 S [tr01s] S2< [tr10s] S C*3 B2 [crv1] UU G2 DD [cdo1] [plate2]*10 S2 ZL3 S WI W WO S3 finish*2',
    obst: [{ k: 'spikesPop', at: 0.127, side: -6.5, s: 0.75 }, { k: 'bumper', at: 0.945, side: 7.5, s: 0.8 }, { k: 'board_up', at: 0.04, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.195, side: -18, rot: Math.PI }, { k: 'slab', at: 0.29, side: 60 }, { k: 'slab', at: 0.29, side: -60 }, { k: 'board_right', at: 0.355, side: -20, rot: Math.PI }, { k: 'board_up', at: 0.445, side: 18, rot: Math.PI }, { k: 'board_up', at: 0.69, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.805, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.906, side: 0, s: 2 }, { k: 'pillarBase', at: 0.9, side: 36 }, { k: 'pillarBase', at: 0.9, side: -36 }],
    medals: { cristal: 43, or: 45.3, argent: 52.1, bronze: 61.1 },
  },
  {
    // Chapitre 9 · 6/6 — TECHNIQUE (0.10.8 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, ralentisseurs, épingles en S. Deux blocs, passage ÉTROIT (12 m) entre
    // des piliers fins, moteur coupé, le MARTEAU qui balaie la route, wall-ride, deux chicanes serrées, des PIQUES, CROISEMENT traversé deux fois (boucle de virages serrés), un BUMPER
    // avant l'arrivée.
    id: 'usinefolle', name: 'Usine Folle', decor: 'factory', difficulty: 5, profil: 'technique',
    appris: 'Départ : deux boosters, ralentisseurs, épingles en S. Au programme : passage étroit entre des piliers, moteur coupé, marteau, wall-ride, chicanes serrées, piques, croisement traversé deux fois, bumper.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 8 },
    script: 'start*2 B2 S2.x R L R L B S2 C*3 B NI N2 NO S R S L B S2.c S2 [tr01s] S2< [tr10s] S R B ZR S ZL B S L B S JX R C*3 R R S JX R S R B [cdi1] [dn2] [cdo1] S B finish*1',
    obst: [{ k: 'hammer', at: 0.385, side: 0, s: 1 }, { k: 'spikes', at: 0.673, side: 7.5, s: 0.7 }, { k: 'bumper', at: 0.953, side: -7.5, s: 0.8 }, { k: 'block', at: 0.155, side: 24 }, { k: 'block', at: 0.155, side: -24 }, { k: 'board_warn', at: 0.205, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.227, side: 14 }, { k: 'pillarThin', at: 0.227, side: -14 }, { k: 'pillarThin', at: 0.242, side: 14 }, { k: 'pillarThin', at: 0.242, side: -14 }, { k: 'board_right', at: 0.558, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.612, side: 16, rot: Math.PI }, { k: 'board_warn', at: 0.73, side: 16, rot: Math.PI }],
    medals: { cristal: 52.3, or: 55.1, argent: 63.3, bronze: 74.3 },
  },
  // ---- Ville dans les nuages : vent, deltaplane, gravité faible, sauts ----
  {
    // Chapitre 10 · 1/6 — SPRINT (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis un VENT latéral (trois cases, 150 %) entre deux dalles. Dos d'âne,
    // chicanes rapides, très grand virage plat, route large sous un portique, second très grand virage plat, TUBE qui tourne à droite puis à gauche dans les nuages, descente, grand
    // S et chicanes longues. Aucun virage serré.
    id: 'envol', name: 'Premier Envol', decor: 'sky', difficulty: 2, profil: 'sprint',
    appris: 'Départ : trois boosters puis un vent latéral entre deux dalles. Au programme : chicanes rapides, très grands virages plats, route large sous un portique, tube qui tourne, grand S, chicanes longues.',
    goal: { id: 'under', t: 48 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B3 S3.w150 S [crs1] S2 [cds1] B ZR4 S ZL4 S HR S2 B C*3 WI W2 WO S2 HL S2 TI TM TRR TM TLL TM TO S B [cdi1] [dn2] [cdo1] ZZR S ZL3 S2 ZR3 S B2 finish*2',
    obst: [{ k: 'slab', at: 0.064, side: 26 }, { k: 'slab', at: 0.064, side: -26 }, { k: 'board_right', at: 0.155, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.233, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.395, side: 0, s: 2 }, { k: 'pillar', at: 0.389, side: 36 }, { k: 'pillar', at: 0.389, side: -36 }, { k: 'board_warn', at: 0.483, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.76, side: -20, rot: Math.PI }],
    medals: { cristal: 45.1, or: 47.5, argent: 54.6, bronze: 64.1 },
  },
  {
    // Chapitre 10 · 2/6 — ACROBATIQUE SANS BORDURES (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters → rampe sans bordures. Trois sauts d'île en île, chacun
    // reçu sur une descente puis une PLAQUE sans bordures (une île suspendue, entre des blocs flottants) ; deux sauts à anneau turbo, chicanes longues, wall-ride, route large sous un
    // portique et grand S, sans bordures non plus. Panneaux de montée avant chaque rampe.
    id: 'suspendues', name: 'Îles Suspendues', decor: 'sky', difficulty: 3, profil: 'acrobatique',
    appris: 'Départ : trois boosters → rampe sans bordures. Au programme : trois sauts d’île en île reçus sur des plaques sans bordures, anneaux turbo, chicanes longues, wall-ride, route large, grand S.',
    goal: { id: 'under', t: 49.5 },
    opts: { l: 20 }, pilot: { vCap: 60 },
    script: 'start*2 B3_ [crv1]_ UU_ GR2 DD_ [cdo1]_ [plate3]*0 S2_ C*3 B2_ [crv2]_ UX_ G2 DX_ DX_ [cdo2]_ [plate3]*0 S2_ ZR3_ C*3 B2_ [tr01s] S2< [tr10s] B_ S_ [crv1]_ UU_ GR2 DD_ [cdo1]_ [plate2]*0 S2_ ZL3_ S_ WI_ W2_ WO_ S_ ZZR_ S3_ finish*2',
    obst: [{ k: 'board_up', at: 0.055, side: 18, rot: Math.PI }, { k: 'block', at: 0.13, side: 60 }, { k: 'block', at: 0.13, side: -60 }, { k: 'board_up', at: 0.22, side: -18, rot: Math.PI }, { k: 'board_right', at: 0.358, side: -20, rot: Math.PI }, { k: 'board_up', at: 0.61, side: 18, rot: Math.PI }, { k: 'board_left', at: 0.72, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.827, side: 0, s: 2 }, { k: 'pillarThin', at: 0.82, side: 36 }, { k: 'pillarThin', at: 0.82, side: -36 }],
    medals: { cristal: 45.7, or: 48.2, argent: 55.4, bronze: 65 },
  },
  {
    // Chapitre 10 · 3/6 — TECHNIQUE (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une RAFALE (vent à 180 %). Lacets en S dans le vent, passage ÉTROIT
    // (12 m) entre des piliers fins, deux chicanes serrées, wall-ride, deux murets coupe-vent, CROISEMENT traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: 'rafales', name: 'Rafales', decor: 'sky', difficulty: 4, profil: 'technique',
    appris: 'Départ : deux boosters et une rafale. Au programme : lacets dans le vent, passage étroit entre des piliers, chicanes serrées, wall-ride, murets coupe-vent, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 1, a: 1, b: 2 },
    opts: { l: 6 },
    script: 'start*1 B2 S2.w180 S R S L S R B S2 C*3 B S.w150 S2 R S L B NI N2 NO S2.w120 S R S L B ZR S ZL B S [tr01s] S2< [tr10s] S3 R B S2 L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'board_warn', at: 0.296, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.316, side: 14 }, { k: 'pillarThin', at: 0.316, side: -14 }, { k: 'pillarThin', at: 0.33, side: 14 }, { k: 'pillarThin', at: 0.33, side: -14 }, { k: 'board_right', at: 0.44, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.49, side: 16, rot: Math.PI }, { k: 'wallSLow', at: 0.673, side: 24, rot: Math.PI / 2 }, { k: 'wallSLow', at: 0.673, side: -24, rot: Math.PI / 2 }, { k: 'board_warn', at: 0.784, side: 16, rot: Math.PI }],
    medals: { cristal: 59, or: 62.1, argent: 71.4, bronze: 83.8 },
  },
  {
    // Chapitre 10 · 4/6 — ROLLERCOASTER (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters, gravité réduite (40 %) et un grand looping. Chicane longue,
    // wall-rides gauche et droite, LOOPING MODULAIRE à gauche, route large sous un portique, chicane longue, TUBE qui tourne à gauche puis à droite, passage ÉTROIT, plongeon à 38°
    // et retour à la gravité normale.
    // 0.11.3 (wall-ride) : le mur droit devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: 'montgolfieres', name: 'Montgolfières', decor: 'sky', difficulty: 4, profil: 'rollercoaster',
    appris: 'Départ : trois boosters, gravité réduite et grand looping. Au programme : chicanes longues, wall-ride en bosse à droite (monter, redescendre), wall-ride à gauche, looping modulaire, route large, tube qui tourne, passage étroit, plongeon.',
    goal: { id: 'air', t: 3 },
    opts: { l: 10 }, pilot: { vCap: 58 },
    script: 'start*2 B3 S.g40 OB S2 C*1 ZR3 B2 [tr01s] S3< [tr10s] S [tr02s] ZR4> ZL4> [tr20s] S B LPL1 S WI W WO S ZL3 S TI TM TLL TM TRR TM TO S NI N2 NO S B [cdi2] DX [cdo2] S.g100 S2 B2 finish*2',
    obst: [{ k: 'board_warn', at: 0.03984, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.13359, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.48828, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.61016, side: 0, s: 2 }, { k: 'pillar', at: 0.60703, side: 36 }, { k: 'pillar', at: 0.60703, side: -36 }, { k: 'board_left', at: 0.63516, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.67891, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.85391, side: 16, rot: Math.PI }],
    medals: { cristal: 46.9, or: 49.4, argent: 56.8, bronze: 66.7 },
  },
  {
    // Chapitre 10 · 5/6 — SPEEDWAY SANS BORDURES (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters, vent latéral et un très grand virage relevé, sans bordures.
    // Deux murs coupe-vent, route large sous un portique, chicane rapide, wall-ride à droite, second vent, grand S et un TUBE qui tourne à droite puis à gauche. Aucun virage serré ;
    // objectif : ne toucher aucune bordure (il n'y en a presque pas).
    id: 'pontvents', name: 'Pont des Vents', decor: 'sky', difficulty: 5, profil: 'speedway',
    appris: 'Départ : deux boosters, vent latéral, très grand virage relevé sans bordures. Au programme : murs coupe-vent, route large sous un portique, chicane rapide, wall-ride, grand S, tube qui tourne.',
    goal: { id: 'speed', v: 240 },
    opts: { l: 6 }, pilot: { vCap: 70 },
    script: 'start*3 B2_ S2.w150_ BRR_ S_ B_ BLL_ S2_ WI_ W2_ WO_ S_ C*2 B_ ZR4_ S_ [tr02l] S4> [tr20l] BRR_ S2.w100_ B_ BLL_ S_ ZZR_ S_ BRR_ S_ TI TM TRR TM TLL TM TO S_ B2 finish*2',
    obst: [{ k: 'wallS', at: 0.126, side: 28, rot: Math.PI / 2 }, { k: 'wallS', at: 0.126, side: -28, rot: Math.PI / 2 }, { k: 'gantry', at: 0.247, side: 0, s: 2 }, { k: 'pillarBase', at: 0.241, side: 36 }, { k: 'pillarBase', at: 0.241, side: -36 }, { k: 'board_right', at: 0.296, side: -20, rot: Math.PI }, { k: 'board_right', at: 0.65, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.777, side: 18, rot: Math.PI }],
    medals: { cristal: 43.8, or: 46.1, argent: 53, bronze: 62.2 },
  },
  {
    // Chapitre 10 · 6/6 — ACROBATIQUE (0.10.9 : refait AUTOUR des nouvelles pièces). Ouverture : plaque DELTAPLANE, ralentisseur et un vide : on plane six niveaux plus bas, au-dessus
    // de l'avenue de la cité (piliers et immeubles en blocs). Retour à la voiture, grand saut reçu sur une descente puis une PLAQUE, chicane longue, wall-ride, saut à anneau turbo
    // reçu sur une plaque, chicane longue, route large sous un portique.
    id: 'cite', name: 'Cité Céleste', decor: 'sky', difficulty: 5, profil: 'acrobatique',
    appris: 'Départ : plaque deltaplane, vol au-dessus de la cité. Au programme : grand saut reçu sur une plaque, chicanes longues, wall-ride, saut à anneau turbo reçu sur une plaque, route large.',
    goal: { id: 'under', t: 50 },
    opts: { l: 40 }, pilot: { vCap: 60 },
    script: 'start*2 S.e S.x G2 V-6 [dn4] [cdo2] S10 S.e S2 C*3 B2 [crv2] UX G2 DX DX [cdo2] [plate3]*10 S2 C*3 ZR3 B2 [tr01s] S2< [tr10s] S C*3 B2 [crv1] UU GR2 DD [cdo1] [plate2]*10 S2 ZL3 S WI W WO S3 finish*2',
    obst: [{ k: 'pillar', at: 0.12, side: 30 }, { k: 'pillar', at: 0.12, side: -30 }, { k: 'block', at: 0.165, side: 30 }, { k: 'block', at: 0.165, side: -30 }, { k: 'board_up', at: 0.3, side: 18, rot: Math.PI }, { k: 'slab', at: 0.395, side: 60 }, { k: 'slab', at: 0.395, side: -60 }, { k: 'board_right', at: 0.45, side: -20, rot: Math.PI }, { k: 'board_up', at: 0.695, side: -18, rot: Math.PI }, { k: 'board_left', at: 0.82, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.912, side: 0, s: 2 }, { k: 'pillarBase', at: 0.906, side: 36 }, { k: 'pillarBase', at: 0.906, side: -36 }],
    medals: { cristal: 46.4, or: 48.8, argent: 56.1, bronze: 65.9 },
  },
  // ---- Canyon de cristal : gravité inversée, plafonds, verre, volant inversé ----
  {
    // Chapitre 11 · 1/6 — SPRINT (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters puis le VOLANT INVERSÉ (trois cases) entre deux cristaux. Dos d'âne,
    // chicanes rapides, très grand virage plat, route large sous un portique, CROISEMENT traversé deux fois (boucle de trois virages géants), descente, grand S. Aucun virage serré.
    // 0.11.4 (familles) : la boucle du croisement monte d'un niveau dans un virage géant relevé, puis redescend.
    id: 'galerie', name: 'Galerie de Cristal', decor: 'caves', difficulty: 2, profil: 'sprint',
    appris: 'Départ : deux boosters puis volant inversé entre deux cristaux. Au programme : chicanes rapides, très grand virage plat, route large sous un portique, croisement traversé deux fois, boucle en pente relevée, grand S.',
    goal: { id: 'under', t: 49.5 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B2 S3.y S2 [crs1] S2 [cds1] B ZR4 S ZL4 S HR S2 B C*3 WI W2 WO S2 JX S4 XUR1 XBR XDR1 S2 C*3 S JX S B [cdi1] [dn2] [cdo1] ZZR S B2 finish*2',
    obst: [{ k: 'pyramidS', at: 0.08473, side: 28 }, { k: 'pyramidS', at: 0.08473, side: -28 }, { k: 'board_right', at: 0.16004, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.23954, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.40272, side: 0, s: 2 }, { k: 'pillar', at: 0.39854, side: 36 }, { k: 'pillar', at: 0.39854, side: -36 }, { k: 'board_warn', at: 0.45084, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.51778, side: -24, rot: Math.PI }],
    medals: { cristal: 45.8, or: 48.2, argent: 55.4, bronze: 65 },
  },
  {
    // Chapitre 11 · 2/6 — TECHNIQUE (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : booster puis une VRILLE avec inversion de gravité : la voiture roule au PLAFOND.
    // Lacets serrés au plafond, retour au sol par une seconde vrille, passage ÉTROIT (12 m) entre des stalactites, deux chicanes serrées, deux cales de cristal, wall-ride, CROISEMENT
    // traversé deux fois (boucle de virages serrés), descente vers l'arrivée.
    id: 'plafond', name: 'Plafond Renversé', decor: 'caves', difficulty: 4, profil: 'technique',
    appris: 'Départ : vrille avec inversion de gravité, on roule au plafond. Au programme : lacets au plafond, retour au sol, passage étroit entre des stalactites, chicanes serrées, wall-ride, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 1, a: 1, b: 2 },
    opts: { l: 8 },
    script: 'start*2 B TW.f S2^ B^ R^ S^ L^ S2^ R^ S^ L^ C^ B^ S2^ TWB.f S2 B NI N2 NO R S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S3 R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*1',
    obst: [{ k: 'board_warn', at: 0.34, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.367, side: 14 }, { k: 'pillarThin', at: 0.367, side: -14 }, { k: 'pillarThin', at: 0.38, side: 14 }, { k: 'pillarThin', at: 0.38, side: -14 }, { k: 'board_right', at: 0.452, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.5, side: 16, rot: Math.PI }, { k: 'wedge', at: 0.56, side: 24 }, { k: 'wedge', at: 0.56, side: -24, rot: Math.PI }, { k: 'board_warn', at: 0.79, side: 16, rot: Math.PI }],
    medals: { cristal: 56.4, or: 59.4, argent: 68.3, bronze: 80.1 },
  },
  {
    // Chapitre 11 · 3/6 — ACROBATIQUE (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : deux boosters et une plaque d'INVERSION DE GRAVITÉ : la voiture « tombe » au
    // plafond, huit niveaux plus haut. Cinq inversions sol ↔ plafond (dont un pont de verre au plafond) ; la dernière retombe de dix niveaux sur une PLAQUE entre deux cristaux.
    // Chicanes longues, route large sous un portique, wall-ride, passage ÉTROIT.
    id: 'cristalfele', name: 'Cristal Fêlé', decor: 'caves', difficulty: 4, profil: 'acrobatique',
    appris: 'Départ : deux boosters et une inversion de gravité. Au programme : cinq inversions sol-plafond, pont de verre au plafond, chute de dix niveaux sur une plaque, chicanes longues, route large, passage étroit.',
    goal: { id: 'under', t: 47.5 },
    opts: { l: 8 }, pilot: { vCap: 60 },
    script: 'start*2 B2 S.f V8 S4^ C^ B2^ S.f^ V-8 S4 C*3 B2 S.f V8 S2.v^ S2^ B2^ S.f^ V-8 S4 C*3 B2 S.f V10 S4^ B2^ S.f^ V-10 [plate3]*10 S2 ZR3 S WI W WO S ZL3 S2 [tr01s] S2< [tr10s] S NI N NO [cdi1] [dn2] [cdo1] S2 finish*2',
    obst: [{ k: 'pyramidS', at: 0.545, side: 60 }, { k: 'pyramidS', at: 0.545, side: -60 }, { k: 'board_right', at: 0.58, side: -20, rot: Math.PI }, { k: 'gantry', at: 0.662, side: 0, s: 2 }, { k: 'pillarThin', at: 0.656, side: 36 }, { k: 'pillarThin', at: 0.656, side: -36 }, { k: 'board_left', at: 0.695, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.88, side: 16, rot: Math.PI }],
    medals: { cristal: 43.9, or: 46.2, argent: 53.1, bronze: 62.3 },
  },
  {
    // Chapitre 11 · 4/6 — SPEEDWAY (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : trois boosters puis un S en miroir de très grands virages relevés (gauche, droite).
    // Route large sous un portique, chicane rapide, wall-ride à droite, pont de verre entre deux murs-miroirs, grand S vers la gauche, TUBE qui tourne à gauche puis à droite (en
    // miroir des autres tubes). Aucun virage serré ; objectif : ne toucher aucune bordure.
    id: 'miroir', name: 'Miroir', decor: 'caves', difficulty: 4, profil: 'speedway',
    appris: 'Départ : trois boosters puis un S en miroir. Au programme : route large sous un portique, chicane rapide, wall-ride, pont de verre entre deux murs-miroirs, grand S, tube qui tourne à gauche puis à droite.',
    goal: { id: 'speed', v: 240 },
    opts: { l: 6 }, pilot: { vCap: 70 },
    script: 'start*3 B3 BLL S BRR S2 WI W2 WO S C*2 B ZR4 S [tr02l] S4> [tr20l] BRR S BLL S B2 S3.v B ZZL S BLL S BRR S TI TM TLL TM TRR TM TO S B2 finish*2',
    obst: [{ k: 'gantry', at: 0.206, side: 0, s: 2 }, { k: 'pillar', at: 0.2, side: 36 }, { k: 'pillar', at: 0.2, side: -36 }, { k: 'board_right', at: 0.25, side: -20, rot: Math.PI }, { k: 'wallS', at: 0.586, side: 28, rot: Math.PI / 2 }, { k: 'wallS', at: 0.586, side: -28, rot: Math.PI / 2 }, { k: 'board_left', at: 0.608, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.8, side: 18, rot: Math.PI }],
    medals: { cristal: 47, or: 49.5, argent: 57, bronze: 66.9 },
  },
  {
    // Chapitre 11 · 5/6 — ROLLERCOASTER (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : booster, descente, puis une VRILLE vers le plafond (pentes au plafond, booster),
    // retour au sol par une seconde vrille, double looping à gauche, deux cales de cristal, chicane longue, wall-rides gauche et droite, route large sous un portique, LOOPING
    // MODULAIRE, TUBE qui tourne à gauche puis à droite.
    // 0.11.3 (wall-ride) : le mur gauche devient une BOSSE : la route monte de 32 m le long du mur, puis redescend.
    id: 'vrilles', name: 'Vrilles Souterraines', decor: 'caves', difficulty: 5, profil: 'rollercoaster',
    appris: 'Départ : booster, descente, vrille vers le plafond. Au programme : pentes au plafond, retour au sol, double looping, chicanes longues, wall-ride en bosse (monter, redescendre), wall-ride à droite, route large, looping modulaire, tube qui tourne.',
    goal: { id: 'section', a: 1, t: 33.5 },
    opts: { l: 10 }, pilot: { vCap: 66 },
    script: 'start*2 B [cdi1] [dn2] [cdo1] TW.f S2^ D^ S2^ B^ S2^ U^ S^ TWB.f S2 B ODL S2 C*1 ZR3 B2 [tr01s] ZL4< ZR4< [tr10s] S [tr02s] S3> [tr20s] S2 WI W WO S ZL3 S2 LPR2 S2 TI TM TLL TM TRR TM TO S B2 finish*2',
    obst: [{ k: 'wedge', at: 0.30147, side: 26 }, { k: 'wedge', at: 0.30147, side: -26, rot: Math.PI }, { k: 'board_right', at: 0.31083, side: -20, rot: Math.PI }, { k: 'gantry', at: 0.63436, side: 0, s: 2 }, { k: 'pillar', at: 0.63035, side: 36 }, { k: 'pillar', at: 0.63035, side: -36 }, { k: 'board_left', at: 0.65441, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.7012, side: 18, rot: Math.PI }, { k: 'board_warn', at: 0.81885, side: -18, rot: Math.PI }],
    medals: { cristal: 48.2, or: 50.7, argent: 58.3, bronze: 68.5 },
  },
  {
    // Chapitre 11 · 6/6 — TECHNIQUE (0.10.10 : refait AUTOUR des nouvelles pièces). Ouverture : booster et un VERRE très glissant (500 %), épingles en S. Passage ÉTROIT (12 m) entre
    // des stalactites, deux chicanes serrées, wall-ride, deux pyramides de cristal au cœur de la montagne, CROISEMENT traversé deux fois (boucle de virages serrés), descente.
    id: 'coeur', name: 'Cœur de la Montagne', decor: 'caves', difficulty: 5, profil: 'technique',
    appris: 'Départ : booster et verre très glissant, épingles en S. Au programme : passage étroit entre des stalactites, chicanes serrées, wall-ride, pyramides de cristal, croisement traversé deux fois.',
    goal: { id: 'turbo', n: 1, a: 1, b: 2 },
    opts: { l: 6 },
    script: 'start*2 B S2.v500 S R L R L B S2 C*3 B NI N2 NO S R S L B ZR S ZL B S2 [tr01s] S2< [tr10s] S3 R B S L B S JX R C*3 R R S JX R S [cdi1] [dn2] [cdo1] S B finish*3',
    obst: [{ k: 'board_warn', at: 0.212, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.234, side: 14 }, { k: 'pillarThin', at: 0.234, side: -14 }, { k: 'pillarThin', at: 0.249, side: 14 }, { k: 'pillarThin', at: 0.249, side: -14 }, { k: 'board_right', at: 0.35, side: -16, rot: Math.PI }, { k: 'board_left', at: 0.408, side: 16, rot: Math.PI }, { k: 'pyramidS', at: 0.635, side: 24 }, { k: 'pyramidS', at: 0.635, side: -24 }, { k: 'board_warn', at: 0.75, side: 16, rot: Math.PI }],
    medals: { cristal: 49.5, or: 52.1, argent: 59.9, bronze: 70.3 },
  },
  // ---- Atelier des mécanismes (chapitre BONUS, 12e) : obstacles puis pièces mobiles, un à un ----
  {
    // Chapitre 12 (Atelier, bonus) · 1/6 — MÉCANISME : bumpers et piques fixes sur les bords : ils ne gênent que si l’on coupe les virages.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // route large sous un portique de poutres, grand S ; deux murs pleins au départ, deux blocs à l'arrivée.
    id: 'garde', name: 'Garde-Fous', decor: 'atelier', difficulty: 1, profil: 'atelier',
    meca: ['bumper', 'spikes'],
    appris: 'Départ : quatre boosters → vague. Au programme : bumpers (ils repoussent) et piques fixes sur les bords : rester sur la route les évite. Puis chicanes longues, route large sous un portique, grand S.',
    goal: { id: 'nowall' },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B4 [cds1] S [crs1] S2 B HR S2 C S HL S B [cdi1] [dn2] [cdo1] B2 S ZR3 S ZL3 S WI W2 WO S2 ZZR S B finish*2',
    obst: [{ k: 'bumper', at: 0.15744, side: -7.5, s: 0.8 }, { k: 'spikes', at: 0.28893, side: 7.5, s: 0.7 }, { k: 'bumper', at: 0.41696, side: 7.5, s: 0.8 }, { k: 'wallS', at: 0.07, side: 26, rot: Math.PI / 2 }, { k: 'wallS', at: 0.07, side: -26, rot: Math.PI / 2 }, { k: 'board_right', at: 0.515, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.6, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.761, side: 0, s: 2 }, { k: 'beamPost', at: 0.755, side: 36 }, { k: 'beamPost', at: 0.755, side: -36 }, { k: 'board_right', at: 0.85, side: -20, rot: Math.PI }, { k: 'block', at: 0.95, side: 28 }, { k: 'block', at: 0.95, side: -28 }],
    medals: { cristal: 33.5, or: 35.2, argent: 40.5, bronze: 47.6 },
  },
  {
    // Chapitre 12 (Atelier, bonus) · 2/6 — MÉCANISME : piques escamotables en travers de la route : on passe quand elles sont rentrées.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // CROISEMENT traversé deux fois (boucle de trois virages géants), passage ÉTROIT entre des piliers fins.
    // 0.11.4 (familles) : le premier virage géant de la boucle est relevé.
    id: 'cadence', name: 'En Cadence', decor: 'atelier', difficulty: 1, profil: 'atelier',
    meca: ['spikesPop'],
    appris: 'Départ : trois boosters → trois cases. Au programme : piques escamotables en travers de la route : on passe quand elles sont rentrées. Puis chicanes longues, croisement traversé deux fois (un virage géant relevé), passage étroit.',
    goal: { id: 'section', a: 1, b: 2, t: 29.3 },
    opts: { l: 6 }, pilot: { vCap: 60 },
    script: 'start*2 B3 S3 [crs1] S B HR S2 C S2 HL S B [cdi1] [dn2] [cdo1] B2 ZR3 S ZL3 S JX S4 XBR XR XR S2 C*3 S JX S NI N NO S B finish*2',
    obst: [{ k: 'spikesPop', at: 0.03638, side: 0, s: 1.1, ph: 0.583 }, { k: 'spikesPop', at: 0.07629, side: 0, s: 1.1, ph: 0.167 }, { k: 'board_right', at: 0.33451, side: -20, rot: Math.PI }, { k: 'board_warn', at: 0.47535, side: 18, rot: Math.PI }, { k: 'board_right', at: 0.55047, side: -24, rot: Math.PI }, { k: 'slab', at: 0.83451, side: 26 }, { k: 'slab', at: 0.83451, side: -26 }, { k: 'board_warn', at: 0.90962, side: 16, rot: Math.PI }, { k: 'pillarThin', at: 0.9284, side: 14 }, { k: 'pillarThin', at: 0.9284, side: -14 }],
    medals: { cristal: 41.5, or: 43.7, argent: 50.3, bronze: 59 },
  },
  {
    // Chapitre 12 (Atelier, bonus) · 3/6 — MÉCANISME : une boule balancier puis un mur coulissant : il faut lire leur rythme.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // route large sous un portique, TUBE qui tourne à droite puis à gauche ; deux blocs à l'arrivée.
    id: 'pendule', name: 'Le Pendule', decor: 'atelier', difficulty: 2, profil: 'atelier',
    meca: ['pendulum', 'slider'],
    appris: 'Départ : deux boosters → vague. Au programme : une boule balancier puis un mur coulissant : on lit leur rythme. Puis chicanes longues, route large sous un portique, tube qui tourne à droite puis à gauche.',
    goal: { id: 'nowall' },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B2 [crs1] S2 [cds1] S2 HR S B C S2 HL S2 B [cdi1] [dn2] [cdo1] B2 S ZR3 S ZL3 S WI W WO S TI TM TRR TM TLL TM TO S B finish*2',
    obst: [{ k: 'pendulum', at: 0.0433, side: 0, s: 1, ph: 0 }, { k: 'slider', at: 0.25279, side: 0, s: 1, ph: 0.75 }, { k: 'board_right', at: 0.415, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.5, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.606, side: 0, s: 2 }, { k: 'pillar', at: 0.6, side: 36 }, { k: 'pillar', at: 0.6, side: -36 }, { k: 'board_warn', at: 0.65, side: 18, rot: Math.PI }, { k: 'block', at: 0.96, side: 28 }, { k: 'block', at: 0.96, side: -28 }],
    medals: { cristal: 34, or: 35.8, argent: 41.2, bronze: 48.3 },
  },
  {
    // Chapitre 12 (Atelier, bonus) · 4/6 — MÉCANISME : un marteau tournant puis un balayeur : des obstacles qui tournent.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicane longue,
    // une PLAQUE bordée (entre deux blocs) traversée par la route, chicane longue, route large sous un portique.
    id: 'rotors', name: 'Rotors', decor: 'atelier', difficulty: 2, profil: 'atelier',
    meca: ['hammer', 'sweeper'],
    appris: 'Départ : trois cases → trois boosters. Au programme : un marteau tournant puis un balayeur : on entre juste après leur passage. Puis chicanes longues, une plaque traversée, route large sous un portique.',
    goal: { id: 'norespawn' },
    opts: { l: 6 }, pilot: { vCap: 62 },
    script: 'start*2 S3 B3 [cds1] S [crs1] S2 HR S B C S2 HL S B [cdi1] [dn2] [cdo1] B2 S ZR3 S [plate3]*10 S ZL3 S WI W WO S2 B finish*2',
    obst: [{ k: 'hammer', at: 0.0583, side: 0, s: 1, ph: 0.438 }, { k: 'sweeper', at: 0.17138, side: 0, s: 1, ph: 0 }, { k: 'board_right', at: 0.57, side: -20, rot: Math.PI }, { k: 'block', at: 0.69, side: 60 }, { k: 'block', at: 0.69, side: -60 }, { k: 'board_left', at: 0.74, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.873, side: 0, s: 2 }, { k: 'pillarBase', at: 0.867, side: 36 }, { k: 'pillarBase', at: 0.867, side: -36 }],
    medals: { cristal: 32.2, or: 33.9, argent: 38.9, bronze: 45.7 },
  },
  {
    // Chapitre 12 (Atelier, bonus) · 5/6 — MÉCANISME : un ascenseur et une glissière : la route elle-même bouge.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes longues,
    // un petit LOOPING MODULAIRE (sans mur), route large sous un portique de poutres ; deux murs en L à l'arrivée.
    id: 'montecharge', name: 'Monte-Charge', decor: 'atelier', difficulty: 3, profil: 'atelier',
    meca: ['lift', 'slide'],
    appris: 'Départ : cinq boosters → vague. Au programme : la route bouge, un ascenseur (la dalle monte puis redescend) et une glissière. Puis chicanes longues, petit looping modulaire, route large sous un portique.',
    goal: { id: 'section', a: 1, t: 22.6 },
    opts: { l: 6 }, pilot: { vCap: 64 },
    movers: [{ ms: 100, ma: 1 }, { ms: 100, ma: 0.5 }],      // PHYS_VER 36 : glissière d'une demi-case (avant une case) : se décaler de 32 m à 220 km/h demande ~170 m avec le braquage borné selon la vitesse
    script: 'start*2 B5 S [crs1] S2~ B HR S2= C S HL S B [cdi1] [dn2] [cdo1] B2 S ZR3 S ZL3 S LPR0 S WI W WO S2 B finish*2',
    obst: [{ k: 'board_right', at: 0.488, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.587, side: 20, rot: Math.PI }, { k: 'board_warn', at: 0.685, side: 18, rot: Math.PI }, { k: 'gantry', at: 0.882, side: 0, s: 2 }, { k: 'beamPost', at: 0.876, side: 36 }, { k: 'beamPost', at: 0.876, side: -36 }, { k: 'wallSL', at: 0.95, side: 28 }, { k: 'wallSL', at: 0.95, side: -28, rot: Math.PI }],
    medals: { cristal: 31, or: 32.7, argent: 37.6, bronze: 44.1 },
  },
  {
    // Chapitre 12 (Atelier, bonus) · 6/6 — MÉCANISME : marteau, balancier et mur coulissant à la suite : tout le chapitre d’un coup.
    // Placé par recherche (tools/lab.mjs) : le pilote passe sans choc à 90, 100 et 110 % de sa vitesse ; les phases des obstacles laissent une fenêtre de passage large.
    // 0.10.11 : la leçon d'abord (tracé et obstacles d'origine, au même point du chemin, donc au même instant), puis une vitrine des nouvelles pièces : chicanes rapides,
    // route large sous un portique de poutres, TUBE qui tourne à droite puis à gauche ; deux blocs à l'arrivée.
    id: 'grandatelier', name: 'Le Grand Atelier', decor: 'atelier', difficulty: 3, profil: 'atelier',
    meca: ['hammer', 'pendulum', 'slider'],
    appris: 'Départ : deux boosters → deux cases. Au programme : un marteau, un balancier puis un mur coulissant à la suite. Puis chicanes rapides, route large sous un portique, tube qui tourne à droite puis à gauche.',
    goal: { id: 'norespawn' },
    opts: { l: 6 }, pilot: { vCap: 56 },
    script: 'start*2 B2 S2 [cds1] S2 [crs1] S B HR S2 C S2 HL S2 B [cdi1] [dn2] [cdo1] B2 S ZR4 S ZL4 S WI W WO S TI TM TRR TM TLL TM TO S B finish*2',
    obst: [{ k: 'hammer', at: 0.0272, side: 0, s: 1, ph: 0.966 }, { k: 'pendulum', at: 0.14637, side: 0, s: 1, ph: 0.7 }, { k: 'slider', at: 0.26813, side: 0, s: 1, ph: 0.396 }, { k: 'board_right', at: 0.415, side: -20, rot: Math.PI }, { k: 'board_left', at: 0.513, side: 20, rot: Math.PI }, { k: 'gantry', at: 0.635, side: 0, s: 2 }, { k: 'beamPost', at: 0.629, side: 36 }, { k: 'beamPost', at: 0.629, side: -36 }, { k: 'board_warn', at: 0.675, side: 18, rot: Math.PI }, { k: 'block', at: 0.96, side: 28 }, { k: 'block', at: 0.96, side: -28 }],
    medals: { cristal: 37.5, or: 39.4, argent: 45.3, bronze: 53.2 },
  },
  // ---- 0.17.0 (COMPLETE-002, COMPLETE-011) : deux chapitres BONUS, chacun centré sur ce que la carrière n'employait pas ----------------------------------------------
  // Champ `chapitre` (themes.js : EXTRA_CHAPTERS) : ces circuits sont rangés APRÈS l'Atelier (les 72 d'avant gardent leur rang) mais s'ouvrent au milieu de la carrière
  // (career.js : BONUS). Chacun déclare dans `meca` la mécanique qu'il enseigne ; tools/contract.mjs vérifie qu'elle y est et que le pilote la vit. Mécanismes à rythme
  // (pièces mobiles) placés par recherche (tools/lab.mjs) : le pilote passe sans choc de 75 à 115 % de sa vitesse, et repart de chaque checkpoint.
  // Chapitre 13 · Les Éléments (ouvert par 4 médailles au chapitre 5)
  {
    // 13 · 1/6 — RESPIRATION : une AMBIANCE d'auteur (nuit brumeuse, musique du menu) et trois DÉCLENCHEURS (l'aube se lève au checkpoint, la brume se dissipe avant la
    // descente, un éclat à l'arrivée). Sprint sans difficulté : route large, chicanes rapides, deux virages énormes, grand S.
    id: 'clairdelune', name: 'Clair de Lune', decor: 'isles', chapitre: 'elements', difficulty: 1, profil: 'sprint',
    meca: ['ambiance', 'declencheurs'],
    appris: 'Départ : une route large sous la lune. Au programme : une nuit brumeuse choisie par l’auteur, l’aube qui se lève au checkpoint, la brume qui se dissipe avant la descente, chicanes rapides, grand S.',
    goal: { id: 'under', t: 39 },
    opts: { l: 4 }, pilot: { vCap: 66 },
    params: { ambiance: { sky: 'night', fog: 'misty', music: 'menu' }, scripts: [{ x: -16, z: -15, a: 'sky', v: 'dawn' }, { x: -31, z: -21, a: 'fog', v: 'clear' }, { x: -33, z: -31, a: 'burst', v: '#ffd66b' }] },
    script: 'start*3 WI W WO B3 HL S B2 ZR4 S ZL4 S C*3 B2 WI W WO S HR S B2 [cdi1] [dn2] [cdo1] S ZZL S B2 finish*3',
    medals: { cristal: 34, or: 35.8, argent: 41.2, bronze: 48.4 },
  },
  {
    // 13 · 2/6 — RESPIRATION : TROIS TOURS d'une boucle courte (le passage de la ligne est un point de retour à chaque tour). Quatre très grands virages relevés,
    // chicanes longues dans les deux sens, route large : on apprend la boucle, on la réussit au troisième tour.
    id: 'manege', name: 'Manège', decor: 'city', chapitre: 'elements', difficulty: 1, profil: 'speedway',
    meca: ['tours'],
    appris: 'Départ : deux boosters → un virage relevé. Au programme : trois tours d’une boucle courte, quatre très grands virages relevés, chicanes longues, route large ; la ligne sert de point de retour à chaque tour.',
    goal: { id: 'section', a: 0, b: 1, t: 21.7 },
    opts: { l: 4 }, pilot: { vCap: 70 }, laps: 3,
    script: 'start*2 B2 S2 B BRR B2 ZR3 ZL3 BRR S WI WO BRR C*2 B ZL3 ZR3 BRR finish*2',
    medals: { cristal: 77.5, or: 81.6, argent: 93.9, bronze: 110.2 },
  },
  {
    // 13 · 3/6 — PLUIE : piste mouillée partout (moins d'adhérence) et FLAQUES qui glissent beaucoup ; la pluie forcit et faiblit pendant la course (envVary).
    // Mêmes flaques au même endroit pour tout le monde (graine). Ambiance : averse et brume.
    id: 'averse', name: 'Averse', decor: 'jungle', chapitre: 'elements', difficulty: 2, profil: 'sprint',
    meca: ['pluie'],
    appris: 'Départ : trois cases → chicane longue sous l’averse. Au programme : piste mouillée et flaques qui glissent, une pluie qui forcit et faiblit, très grands virages, chicanes, route large, grand S.',
    goal: { id: 'nowall' },
    opts: { l: 6 }, pilot: { vCap: 66 },
    params: { rain: 85, envSeed: 12, envVary: true, ambiance: { sky: 'day', weather: 'rain', fog: 'misty' } },
    script: 'start*2 S3 ZR3 B2 S ZL3 S B2 HR S2 C*3 B2 S2 [crs1] S2 [cds1] B HL S B2 WI W WO S ZZR S B2 finish*2',
    medals: { cristal: 32.6, or: 34.4, argent: 39.5, bronze: 46.4 },
  },
  {
    // 13 · 4/6 — VENT et RAFALES : vent de 25 % vers le nord-ouest, rafales de 70 % dans la même direction. Selon le cap, il pousse, freine ou déporte (+5 s pour le
    // pilote par rapport au même circuit sans vent). Très grands virages relevés, wall-ride sur le mur droit, route large.
    id: 'bourrasques', name: 'Bourrasques', decor: 'sky', chapitre: 'elements', difficulty: 3, profil: 'speedway',
    meca: ['vent', 'rafales'],
    appris: 'Départ : quatre boosters → virage relevé. Au programme : vent constant et rafales qui poussent par à-coups (selon le cap, il aide ou freine), très grands virages relevés, wall-ride, route large, chicanes.',
    goal: { id: 'speed', v: 250 },
    opts: { l: 8 }, pilot: { vCap: 70 },
    params: { wind: 25, windDir: 315, gust: 70, envSeed: 5 },
    script: 'start*2 B4 BRR S2 B ZR4 S ZL4 B BLL S2 C*2 WI W WO S B BRR S2 B [tr02l] S4> [tr20l] S B BLL S2 C*3 ZR3 S ZL3 S B2 BRR S2 B2 finish*2',
    medals: { cristal: 49.1, or: 51.6, argent: 59.4, bronze: 69.7 },
  },
  {
    // 13 · 5/6 — GIVRE : plaques de verglas (35 % d'adhérence) sur les lignes droites, de nuit sous la neige. Circuit technique : épingles, route étroite, wall-ride,
    // croisement traversé deux fois ; les plaques se voient et s'évitent (la graine 28 en met sur la trajectoire du pilote).
    id: 'givre', name: 'Nuit de Givre', decor: 'polar', chapitre: 'elements', difficulty: 3, profil: 'technique',
    meca: ['givre'],
    appris: 'Départ : deux boosters → épingles. Au programme : plaques de givre sur les lignes droites (on les évite ou on les traverse droit), route étroite, wall-ride, croisement traversé deux fois, descente.',
    goal: { id: 'turbo', n: 2, a: 1, b: 2 },
    opts: { l: 6 },
    params: { frost: 100, envSeed: 28, ambiance: { sky: 'night', weather: 'snow' } },
    script: 'start*2 B2 R L R B S2 C*3 B NI N2 NO S R S L B ZR S ZL B C*3 S [tr01s] S2< [tr10s] S R B S L B S JX R C*3 R R S JX R S NI N NO [cdi1] [dn2] [cdo1] S B finish*1',
    medals: { cristal: 47.5, or: 50, argent: 57.5, bronze: 67.5 },
  },
  {
    // 13 · 6/6 — RESSORT et GRAVITÉ : trois RESSORTS LATÉRAUX au bout d'une voie qui s'arrête (LJR / LJL, track.js : la route reprend dans la colonne voisine) : à 150 %
    // ils font sauter d'une voie à l'autre par-dessus la bordure ; une plaque de basse GRAVITÉ (40 %) allonge le premier saut, une autre rend la gravité normale.
    id: 'ressorts', name: 'Ressorts', decor: 'orbit', chapitre: 'elements', difficulty: 4, profil: 'acrobatique',
    meca: ['ressort', 'gravite'],
    appris: 'Départ : basse gravité → grand saut reçu sur une plaque. Au programme : trois ressorts latéraux qui font sauter d’une voie à l’autre (la voie s’arrête : il faut le ressort), sauts reçus sur des plaques, route large.',
    goal: { id: 'perfect', n: 2 },
    opts: { l: 12 }, pilot: { vCap: 60 },
    script: 'start*2 B2 S.g40 [crs1] UU GR2 G5 V-5 [plate3]*10 S3 S.g100 B S.r150 LJR S2 C*3 B2 S [crv1] UU G2 V-2 [plate3]*10 ZR3 S B S.r50 LJL S2 C*3 B2 S [crv2] UX G2 DX DX [cdo2] [plate3]*10 S B S.r150 LJR S2 ZL3 S WI W WO S B2 finish*2',
    medals: { cristal: 53.1, or: 55.9, argent: 64.3, bronze: 75.5 },
  },
  // Chapitre 14 · Grandes Manœuvres (ouvert par 4 médailles au chapitre 9)
  {
    // 14 · 1/6 — RESPIRATION en MOTO : une plaque moto après le grand S, une boucle de virages géants et de chicanes rapides en moto, une seconde plaque rend la voiture.
    id: 'balade', name: 'Balade à Moto', decor: 'desert', chapitre: 'manoeuvres', difficulty: 1, profil: 'sprint',
    meca: ['moto'],
    appris: 'Départ : deux boosters, grand S, puis une plaque moto. Au programme : une boucle en moto (virages énormes, chicanes rapides, bosses), retour en voiture sur une seconde plaque, route large.',
    goal: { id: 'under', t: 36 },
    opts: { l: 6 }, pilot: { vCap: 66 },
    script: 'start*2 B2 ZZR S.o B2 S2 HL S B2 ZR4 S ZL4 S C*3 B2 S [crs1] S2 [cds1] B HR S2 B2 S.o S WI W WO S B2 finish*2',
    medals: { cristal: 31.5, or: 33.2, argent: 38.1, bronze: 44.8 },
  },
  {
    // 14 · 2/6 — PORTES et INTERRUPTEURS (logique du circuit, js/sim/logic.js) : un mur plein barre la route (porte, groupe 2) ; l'interrupteur (pièce du groupe 1) l'ouvre,
    // elle se referme derrière au checkpoint. Le second interrupteur (groupe 3) ouvre la dernière porte (groupe 4) et fait apparaître le pont de l'arrivée (groupe 5, caché au
    // départ). Un retour au checkpoint remet portes et pont dans l'état du checkpoint (on repasse sur l'interrupteur). Sans la logique, le pilote ne finit pas.
    id: 'interrupteurs', name: 'Interrupteurs', decor: 'factory', chapitre: 'manoeuvres', difficulty: 2, profil: 'atelier',
    meca: ['logic'],
    appris: 'Départ : deux boosters, deux cases. Au programme : un interrupteur ouvre la porte devant (elle se referme derrière, au checkpoint), un second ouvre la dernière porte et fait apparaître le pont de l’arrivée.',
    goal: { id: 'section', a: 1, t: 21.3 },
    opts: { l: 6 }, pilot: { vCap: 62 },
    script: 'start*2 B2 S2 [crs1] S B2 S3 HR S2 C*3 S B2 S3 ZR3 S ZL3 S HL S B2 S3 WI W WO S2 B finish*2',
    medals: { cristal: 30.5, or: 32.1, argent: 36.9, bronze: 43.3 },
    lgZones: [{ g: 1, at: 0.0903 }, { g: 3, at: 0.6715 }, { g: 5, at: 0.9134 }, { g: 5, at: 0.935 }],
    obst: [{ k: 'wallS', at: 0.2, side: 0, s: 1.5, g: 2 }, { k: 'wallS', at: 0.8, side: 0, s: 1.5, g: 4 }],
    lg: { off: [5], rules: [{ on: ['zone', 1], do: [['hide', 2], ['fx', 'sound', 'ding']] }, { on: ['cp', 1], do: [['show', 2]] }, { on: ['zone', 3], do: [['hide', 4], ['show', 5], ['fx', 'burst', '#ffd23e']] }] },
  },
  {
    // 14 · 3/6 — PIÈCES MOBILES : deux ASCENSEURS et deux GLISSIÈRES à des rythmes différents (vitesses 100, 35 et 100, 25 % ; amplitudes 1 niveau, ½ case).
    id: 'plateaux', name: 'Plateaux Mobiles', decor: 'volcano', chapitre: 'manoeuvres', difficulty: 3, profil: 'atelier',
    meca: ['lift', 'slide'],
    appris: 'Départ : trois boosters → vague. Au programme : deux ascenseurs et deux glissières, chacun à son rythme (on lit le mouvement avant d’y entrer), très grands virages, chicanes longues, route large.',
    goal: { id: 'section', a: 1, b: 2, t: 12.7 },
    opts: { l: 6 }, pilot: { vCap: 62 },
    movers: [{ ms: 100, ma: 1 }, { ms: 100, ma: 0.5 }, { ms: 35, ma: 1 }, { ms: 25, ma: 0.5 }],
    script: 'start*2 B3 S2 [crs1] S2~ B HR S2= C S HL S B2 S2~ B ZR3 S ZL3 S2= C*3 S B2 WI W WO S2 B finish*2',
    medals: { cristal: 29.5, or: 31.1, argent: 35.8, bronze: 42 },
  },
  {
    // 14 · 4/6 — RELAIS DE VÉHICULES : épingles en MOTO, retour en voiture, lacets en BATEAU sur l'eau, puis une plaque DELTAPLANE et un grand saut jusqu'à l'arrivée.
    id: 'relais', name: 'Relais', decor: 'isles', chapitre: 'manoeuvres', difficulty: 3, profil: 'technique',
    meca: ['moto', 'bateau', 'deltaplane'],
    appris: 'Départ : descente vers la plage. Au programme : épingles en moto, route étroite, retour en voiture, lacets en bateau sur l’eau, puis une plaque deltaplane et un grand saut jusqu’à l’arrivée.',
    goal: { id: 'under', t: 58 },
    opts: { l: 6 },
    script: 'start*2 [cdi1] [dn2] [cdo1] S.o B R L R L B S2 C*3 B NI N2 NO S.o S R B S L B S.n S2.a R.a L.a R.a L.a S.a S.n B2 S C*3 R B S2 ZR S ZL B S.e B2 UU GR4 DD S4 finish*2',
    medals: { cristal: 51.4, or: 54.2, argent: 62.3, bronze: 73.1 },
  },
  {
    // 14 · 5/6 — AIGUILLAGE : une bifurcation (SPL … MRG) où le VÉHICULE est une décision : à gauche la route en voiture (épingles, boosters), à droite une plaque bateau,
    // l'eau tout droit, une plaque qui rend la voiture. Le pilote prend l'eau (46,3 s) ; par la route il met 48,0 s (tools/test-extension.mjs). L'objectif demande l'eau.
    id: 'aiguillage', name: 'Aiguillage', decor: 'reef', chapitre: 'manoeuvres', difficulty: 4, profil: 'technique',
    meca: ['aiguillage', 'bateau'],
    appris: 'Départ : route étroite, épingles. Au programme : un aiguillage : à gauche la route en voiture, à droite l’eau en bateau (plus directe, plus rapide si l’on tient la barre), épingles, chicanes.',
    goal: { id: 'under', t: 47.5 },
    opts: { l: 6 },
    script: 'start*2 B2 NI N NO R L B S2 C*3 B R S L B SPL B2 L R B R L B2 ALTP S.n S5.a S.n MRG B S2 R B S L C*3 B ZR S ZL B S2 R L B S2 finish*2',
    medals: { cristal: 44, or: 46.3, argent: 53.2, bronze: 62.5 },
  },
  {
    // 14 · 6/6 — ÉPREUVE FINALE : sous la PLUIE au coucher du soleil, un tronçon en MOTO, un ASCENSEUR et une GLISSIÈRE, un INTERRUPTEUR qui ouvre la porte (elle se
    // referme derrière au checkpoint) et un second qui fait apparaître le pont d'après le checkpoint.
    id: 'finale', name: 'Grande Finale', decor: 'caves', chapitre: 'manoeuvres', difficulty: 5, profil: 'atelier',
    meca: ['logic', 'lift', 'slide', 'pluie', 'moto'],
    appris: 'Départ : tube de lancement. Au programme : sous la pluie, une moto, un ascenseur et une glissière, un interrupteur qui ouvre la porte, un autre qui fait apparaître un pont : les deux chapitres d’un coup.',
    goal: { id: 'section', a: 1, b: 2, t: 15.3 },
    opts: { l: 6 }, pilot: { vCap: 60 },
    params: { rain: 60, envSeed: 33, ambiance: { sky: 'sunset', weather: 'rain' } },
    movers: [{ ms: 80, ma: 1 }, { ms: 50, ma: 0.5 }],
    script: 'start*2 TI TM TO B2 S2 S.o S2~ B HR S2= C*3 S B2 S3 ZR3 S ZL3 S.o S HL S B2 S3 C*3 B S2 WI W WO S2 B finish*2',
    medals: { cristal: 33.5, or: 35.2, argent: 40.5, bronze: 47.6 },
    lgZones: [{ g: 1, at: 0.4193 }, { g: 3, at: 0.6429 }, { g: 5, at: 0.8323 }, { g: 5, at: 0.8509 }],
    obst: [{ k: 'wallS', at: 0.7578, side: 0, s: 1.5, g: 2 }],
    lg: { off: [5], rules: [{ on: ['zone', 1], do: [['hide', 2], ['fx', 'sound', 'ding']] }, { on: ['cp', 2], do: [['show', 2]] }, { on: ['zone', 3], do: [['show', 5], ['fx', 'burst', '#ffb070']] }] },
  },
];

// 0.9 : un chapitre de carrière = un thème. Chapitres du plus facile au plus dur, et
// dans chaque chapitre du plus facile au plus dur (tri stable : l'ordre d'écriture
// départage les circuits de même difficulté).
// 0.17.0 : la clé du chapitre est `chapitre` s'il existe (chapitres bonus qui ne sont pas un décor : EXTRA_CHAPTERS, rangés après l'Atelier), sinon le décor : l'ordre des
// 72 circuits d'avant est inchangé (aucun n'a de champ `chapitre`).
BUILTIN_TRACKS.sort((a, b) => CHAPTER_KEYS.indexOf(chapterKeyOf(a)) - CHAPTER_KEYS.indexOf(chapterKeyOf(b)) || a.difficulty - b.difficulty);

// 0.11.3 (wall-ride) : solide posé SUR un mur (obst { k, at, wall: 'bas' | 'haut', s }) : collé à la paroi, sur le bas du mur (il faut passer AU-DESSUS) ou sur le haut (il faut
// passer DESSOUS), et la ligne du pilote automatique monte ou descend de 6 m sur les 110 m qui précèdent et le long du bloc (t.path.wallLine, hauteur visée en m, + = vers le
// haut du mur). Le bloc fait 8·s m de côté et s'arrête au milieu du mur : la moitié libre (12 m) laisse passer la voiture avec de la marge.
function wallSolid(t, def, o, i, a, ux, uz) {
  const tile = t.tilesAt(Math.floor(a[0] / CELL), Math.floor(a[2] / CELL)).find((x) => (x.o === 1 || x.o === 2) && PIECES[x.t].kind === 'line' && !PIECES[x.t].rise);
  if (!tile) { console.warn(`${def.id} : obstacle « ${o.k} » sur un mur (at ${o.at}) : pas de ligne droite sur un mur à cet endroit (PROTOTYPE : obstacle omis)`); return; }
  const s = o.s || 1, side = (tile.o === 1 ? 1 : -1) * 4 * s, dy = o.wall === 'bas' ? -8 * s : 0;
  const q = (v, st) => Math.round(v / st) * st;
  let k = Math.round(datan2(ux, uz) / (Math.PI / 8)); while (k > 8) k -= 16; while (k <= -8) k += 16;
  t.addDeco({ k: o.k, x: q(a[0] - uz * side, 0.5), y: q(a[1] + dy, 0.1), z: q(a[2] + ux * side, 0.5), ry: (k * Math.PI) / 8, s, c: o.c || 0, ph: 0 }, { exact: true });      // (circuit généré : valeurs exactes, voir normalizeDeco)
  const P = t.path, laps = def.laps > 1 ? def.laps : 1, one = laps > 1 ? (P.length - 1) / laps + 1 : P.length;
  if (!P.wallLine) P.wallLine = new Array(P.length).fill(0);
  const want = o.wall === 'bas' ? 6 : -6, d = (j) => hypot2(P[j][0] - a[0], P[j][2] - a[2]);
  for (let j = i; j >= 0 && d(j) < 110 && !P.wallLine[j]; j--) for (let lap = 0; lap < laps; lap++) P.wallLine[j + lap * (one - 1)] = want;      // (sans empiéter sur la ligne d'un bloc précédent)
  for (let j = i; j < one && d(j) < 4 * s + 6; j++) for (let lap = 0; lap < laps; lap++) P.wallLine[j + lap * (one - 1)] = want;
}

// Auteur des circuits officiels tel qu'il est ÉCRIT dans leur code : il entre dans l'empreinte de ce code, donc dans leur clé de classement
// (b-<id>-<empreinte>, js/verify.js). Le changer effacerait tous les records et classements : il garde l'ancien nom du jeu, et l'écran montre
// le nom actuel (authorLabel, GAME_NAME).
export const BUILTIN_AUTHOR = 'Copytrack';
export const authorLabel = (a) => (a === BUILTIN_AUTHOR ? GAME_NAME : a);

export function buildBuiltin(def) {
  const t = scriptTrack(def.name, def.script, { ...(def.opts || {}), decor: def.decor || 'desert', ...(def.movers ? { movers: def.movers } : {}) });
  t.author = BUILTIN_AUTHOR;
  if (def.params) t.setParams(def.params);
  // Circuit à plusieurs tours : le chemin du pilote automatique est répété.
  if (def.laps > 1) {
    t.laps = def.laps;
    const one = t.path.slice();
    for (let k = 1; k < def.laps; k++) t.path.push(...one.slice(1));
  }
  // Réglage du pilote automatique propre au circuit (vitesse maximale visée) : sauts ou glace calés pour une vitesse précise.
  if (def.pilot && t.path) t.path.pilot = def.pilot;
  // Obstacles posés le long du parcours : at = fraction du chemin, side = décalage latéral (m). 0.9.73 : aussi les panneaux et les solides (piliers, murs,
  // cales…) ; rot = rotation ajoutée au cap de la route (π : un panneau tourné vers le pilote qui arrive), dy = hauteur au-dessus de la route.
  if (def.obst && t.path && t.path.length > 10) {
    const P = t.path, n = def.laps > 1 ? Math.floor(P.length / def.laps) : P.length;
    for (const o of def.obst) {
      const i = Math.min(n - 2, Math.floor(n * o.at));
      const a = P[i], b = P[i + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], l = hypot2(dx, dz) || 1;
      if (o.wall) continue;      // (posés après, dans l'ordre du chemin : wallSolid)
      // Valeurs arrondies : le calcul flottant peut différer d'un moteur JavaScript à l'autre
      // (navigateur / serveur) ; l'empreinte du circuit doit être identique partout.
      const q = (v, st) => Math.round(v / st) * st;
      let ry = q(datan2(dx / l, dz / l), Math.PI / 8);
      // Panneaux et solides (0.9.74) : cap (+ rot) sur la grille de π/8, ramené dans ]−π, π] (π exact : quatre quarts de tour dans l'éditeur redonnent le même cap).
      // Obstacles : calcul d'avant, inchangé au bit près.
      if (o.rot || !isObstacle(o.k)) { let k = Math.round((ry + (o.rot || 0)) / (Math.PI / 8)); while (k > 8) k -= 16; while (k <= -8) k += 16; ry = (k * Math.PI) / 8; } else ry = +ry.toFixed(4);
      // (circuit généré : valeurs exactes, jouées depuis la mémoire ; voir track/edit.js, normalizeDeco)
      // 0.17.0 : g = groupe de la logique du circuit (une porte qu'une règle cache ou montre) ; absent sur les 72 circuits d'avant, dont le code ne change pas.
      t.addDeco({ k: o.k, x: q(a[0] + (-dz / l) * (o.side || 0), 0.5), y: q(a[1] + (o.dy || 0), 0.1), z: q(a[2] + (dx / l) * (o.side || 0), 0.5), ry, s: o.s || 1, c: o.c || 0, ph: o.ph || 0, ...(o.g ? { g: o.g } : {}) }, { exact: true });
    }
    for (const o of def.obst.filter((x) => x.wall).sort((x, y) => x.at - y.at)) {
      const i = Math.min(n - 2, Math.floor(n * o.at)), a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = hypot2(dx, dz) || 1;
      wallSolid(t, def, o, i, a, dx / l, dz / l);
    }
  }
  // 0.17.0 (COMPLETE-002) : logique du circuit (js/sim/logic.js), pour les circuits à portes et interrupteurs. def.lgZones = [{ g, at }] : la pièce du chemin du
  // pilote au point `at` (fraction du chemin, comme les obstacles) rejoint le groupe g (un interrupteur : la règle ['zone', g] se déclenche quand la voiture y entre) ;
  // def.lg = les règles. Les 72 circuits d'avant n'ont ni l'un ni l'autre : leur code (et donc leur clé) ne change pas.
  if (def.lgZones && t.path) {
    const P = t.path, n = def.laps > 1 ? Math.floor(P.length / def.laps) : P.length;
    for (const z of def.lgZones) {
      const a = P[Math.min(n - 1, Math.floor(n * z.at))];
      const near = t.tilesAt(Math.floor(a[0] / CELL), Math.floor(a[2] / CELL)).filter((x) => !PIECES[x.t].checkpoint).sort((u, v) => Math.abs(u.l * LEVEL_H - a[1]) - Math.abs(v.l * LEVEL_H - a[1]));
      if (!near.length) throw new Error(`${def.id} : zone du groupe ${z.g} (at ${z.at}) : aucune pièce sous le chemin`);
      near[0].g = z.g;
    }
  }
  if (def.lg) t.setLogic(def.lg);
  return t;
}
