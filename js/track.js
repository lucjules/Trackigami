// Modèle de circuit : liste de pièces posées sur une grille, index spatial,
// requêtes de surface pour la physique, sérialisation en code partageable.
import { CELL, DIRS, MAX_LEVEL, LEVEL_H, MAX_DECOS, VEHICLES } from './constants.js';
import { PIECES, MAX_O, PIECE_ORDER, SURFACE_CODES, SURFACE_ALIAS, LEGACY_SURFACE, LEGACY_PIECE, SURFACES, surfaceAllowed, flagAllowed, forkBranchX, rotVec, moverParams, clampMover, THEMES, LEGACY_TILE, plateAllEdges, baseY } from './pieces.js';
import { centerlineWorld, rollLevels, minGroundLevel } from './ribbons.js';
import { isObstacle, buildObstacleGrid } from './obstacles.js';
import { isSolid, buildSolidGrid } from './solids.js';
import { DECO_ORDER } from './decoData.js';
import { packDecoParts, unpackDecoParts } from './customDeco.js';
import { DECORS, DEFAULT_DECOR } from './themes.js';
import { dcos, dsin } from './dmath.js';
import { scriptsToArray, scriptsFromArray, sanitizeScripts } from './scripts.js';
import { DEFAULT_AMBIANCE, cleanAmbiance, ambianceToArray, ambianceFromArray } from './ambiance.js';
import { COLOR_KEYS, MP, W2, cleanColors } from './track/shared.js';
import { surfaceMethods } from './track/surfaces.js';
import { editMethods } from './track/edit.js';
export { normalizeDeco } from './track/edit.js';
import { sanitizeLogic, logicToArray, logicFromArray, logicSig } from './sim/logic.js';
import { PROFILE_IDS } from './physics/profiles.js';
export const MAX_CELL = 4000;          // bornes de la grille, en cases (voir Track.normalize)
export const MAX_GROUP = 63;          // groupes 1 à 63 (pièces et décorations) : voir setGroupName, usedGroups

const EMPTY = Object.freeze([]);

const key = (x, z) => ((x + 4096) << 13) | (z + 4096);

// ---- Règles de course (« paramètres du niveau ») ---------------------------------------------------------------------------------------
// UNE table décrit chaque règle : champ du circuit, valeur par défaut, nettoyage, clé dans le code de partage et étiquette dans la signature.
// Ajouter une règle = une ligne ici (et son champ dans le formulaire de l'éditeur) ; le constructeur, clear, clone, setParams, signature, encode,
// decode et l'historique de l'éditeur s'en déduisent. L'ordre est celui de la signature et du code de partage : ne pas le changer.
const clampInt = (v, lo, hi, fallback) => Math.max(lo, Math.min(hi, Math.round(+v || fallback)));

export const RULES = [
  { key: 'offroad', def: 0, clean: (v) => (v ? 1 : 0), code: 'or', sig: (v) => (v ? '#O' : '') },                          // 1 : rouler hors piste est permis (pas de retour au checkpoint)
  { key: 'v0', def: 0, clean: (v) => clampInt(v, 0, 300, 0), code: 'v0', sig: (v) => (v ? '#V' + v : '') },               // vitesse de départ (km/h)
  { key: 'g0', def: 100, clean: (v) => clampInt(v, 15, 250, 100), code: 'g0', sig: (v) => (v !== 100 ? '#G' + v : '') },   // gravité de départ (%)
  { key: 'veh0', def: 'car', clean: (v) => (VEHICLES.includes(v) ? v : 'car'), code: 've', sig: (v) => (v !== 'car' ? '#E' + v : '') },   // véhicule de départ
  { key: 'flip0', def: false, clean: (v) => !!v, code: 'ig', sig: (v) => (v ? '#I' : ''), v4: true },                      // la course démarre en gravité inversée (au plafond) ; v4 : exige le format 4
  // Paramètres de simulation (Trackigami Evolution, E8 ; sim/params.js) : à leur valeur par défaut, rien ne change (ni la course, ni la signature, ni le code).
  { key: 'grip', def: 100, clean: (v) => clampInt(v, 25, 150, 100), code: 'gp', sig: (v) => (v !== 100 ? '#P' + v : ''), v4: true },     // adhérence de toute la piste (%)
  { key: 'wind', def: 0, clean: (v) => clampInt(v, 0, 100, 0), code: 'wd', sig: (v) => (v ? '#W' + v : ''), v4: true },                 // vent sur toute la piste (% de sa force maxi)
  { key: 'windDir', def: 0, clean: (v) => (((Math.round((+v || 0) / 15) * 15) % 360) + 360) % 360, code: 'wa', sig: (v) => (v ? '#A' + v : ''), v4: true },   // vers où il souffle (degrés : 0 nord, 90 est)
  // Environnements déterministes (Trackigami Evolution, E19 ; sim/env.js) : absents par défaut, ils n'entrent ni dans la course, ni dans la signature.
  { key: 'rain', def: 0, clean: (v) => clampInt(v, 0, 100, 0), code: 'rn', sig: (v) => (v ? '#R' + v : ''), v4: true },                 // pluie (%) : piste mouillée, flaques
  { key: 'frost', def: 0, clean: (v) => clampInt(v, 0, 100, 0), code: 'fr', sig: (v) => (v ? '#F' + v : ''), v4: true },                // givre (%) : plaques de verglas
  { key: 'gust', def: 0, clean: (v) => clampInt(v, 0, 100, 0), code: 'gu', sig: (v) => (v ? '#U' + v : ''), v4: true },                 // rafales (%), dans la direction du vent
  { key: 'envSeed', def: 0, clean: (v) => clampInt(v, 0, 999, 0), code: 'es', sig: (v) => (v ? '#S' + v : ''), v4: true },              // graine des flaques, plaques et rafales
  { key: 'envVary', def: false, clean: (v) => !!v, code: 'ev', sig: (v) => (v ? '#Y' : ''), v4: true },                                 // la pluie forcit et faiblit pendant la course
  // Véhicules v2 et profils physiques (Trackigami Evolution, E20 ; physics/profiles.js, physics/vehicles/) : absents par défaut, rien ne change.
  { key: 'vm', def: 1, clean: (v) => (+v === 2 ? 2 : 1), code: 'vm', sig: (v) => (v === 2 ? '#M2' : ''), v4: true },                       // modèles de véhicules (1 : ceux de toujours, 2 : v2)
  { key: 'pm', def: '', clean: (v) => (PROFILE_IDS.includes(v) ? v : ''), code: 'pm', sig: (v) => (v ? '#Q' + v : ''), v4: true },         // profil physique ('' : Classique)
];

// Champs d'une pièce, dans l'ordre des instantanés de l'historique de l'éditeur (en mémoire seulement : jamais écrits, l'ordre est libre), avec
// leur valeur par défaut. Chaque champ produit par Track.normalize doit y figurer : un test (tools/test-circuit.mjs) le vérifie.
export const TILE_FIELDS = [
  ['t', ''], ['x', 0], ['z', 0], ['l', 0], ['r', 0], ['s', ''], ['p', 0], ['v', 0], ['nb', 0], ['tn', 0], ['mv', 0], ['cp', 0], ['th', 0],
  ['ms', 0], ['ma', 0], ['col', null], ['s2', ''], ['p2', 0], ['tb', 0], ['o', 0], ['g', 0], ['gs', 0], ['eb', 0],
];

export const tileToRow = (t) => TILE_FIELDS.map(([k, def]) => (t[k] ?? def));

export const rowToTile = (row) => Object.fromEntries(TILE_FIELDS.map(([k], i) => [k, row[i]]));

export class Track {
  constructor(name = 'Nouveau circuit', tiles = []) {
    this.name = name;
    this.author = '';
    this.decor = DEFAULT_DECOR;
    this.tiles = [];
    this.decos = [];
    this.index = new Map();
    this.version = 0;
    this.laps = 1;    // nombre de tours (circuit fermé)
    // Paramètres du niveau : la description (affichée dans la communauté) et les règles de course (table RULES)
    this.desc = '';
    this.scripts = [];                          // déclencheurs visuels et sonores posés sur des cases (scripts.js ; hors signature)
    this.ambiance = { ...DEFAULT_AMBIANCE };    // moment de la journée, brume, musique (visuel et sonore : hors signature, voir ambiance.js)
    this.groups = {};                           // noms des groupes { numéro: nom } (éditeur : calques ; hors signature)
    this.lg = null;                             // logique du circuit (sim/logic.js) : null = aucune ; sinon elle entre dans la signature
    this.resetRules();
    this.vt = 0;      // temps de vérification (secondes) de l'auteur
    this.vh = '';     // signature du circuit au moment de la vérification
    // Phase 8 (TECH-052) : garde de placement de l'éditeur (js/placement.js), consultée par les modifications de pièce du modèle (_reshape : options, orientation,
    // mouvement ; setMover) : (pièce candidate normalisée, pièce remplacée) → vrai si permis. null hors de l'éditeur (course, serveur) ; jamais copiée par clone().
    this.placementGuard = null;
    for (const t of tiles) this.add(t);
  }

  static cellsOf(t) {
    const s = PIECES[t.t].size;
    const out = [];
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) out.push([t.x + i, t.z + j]);
    // Glissière : elle balaie aussi les cases voisines sur son côté droit (amplitude en cases ; 1 par défaut).
    if (t.mv === 2) {
      rotVec(t.r, 1, 0, W2);
      const n = Math.max(1, Math.ceil(moverParams(t, MP).amp / s - 1e-9));
      for (let k = 1; k <= n; k++) {
        const dx = Math.round(W2.x) * s * k, dz = Math.round(W2.z) * s * k;
        for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) out.push([t.x + i + dx, t.z + j + dz]);
      }
    }
    // Rotation : la pièce balaie un disque de rayon demi-diagonale ; on réserve une couronne d'une case autour d'elle.
    if (t.mv === 3) {
      for (let i = -1; i <= s; i++) for (let j = -1; j <= s; j++) if (i < 0 || j < 0 || i >= s || j >= s) out.push([t.x + i, t.z + j]);
    }
    return out;
  }

  // Plage de niveaux occupée (inclusive). Portiques et loopings réservent de la hauteur.
  // 0.9.3 : `rise` est signé (une pente descendante occupe les niveaux en dessous de son niveau d'entrée) ; une route sur un mur
  // (orientation o) réserve 2 niveaux au-dessus et au-dessous (le plan vertical mesure 18 m de haut, centré sur l'axe de la route).
  static range(t) {
    const p = PIECES[t.t];
    const up = Math.max(0, p.rise || 0), down = Math.min(0, p.rise || 0);
    // Un checkpoint en option réserve la hauteur de son portique (1 niveau) ou de son anneau (2 niveaux).
    let h = up + Math.max(p.clearance || 0, t.cp === 2 || t.tb ? 2 : t.cp === 1 ? 1 : 0, t.o ? 2 : 0);
    let below = Math.max(p.below || 0, t.o ? 2 : 0);       // pièces qui descendent sous leur niveau (plan vertical : 9 m plus bas)
    // Phase 3 : un ruban roulé (looping sur un mur, vrille inclinée…) occupe l'étendue verticale de sa géométrie roulée (le décalage d'un looping devient une hélice de plusieurs niveaux).
    if (t.o && p.rollable) { const [lo, hi] = rollLevels(t); below = Math.max(below, lo); h = Math.max(h, hi); }
    // Une pièce à l'envers est retournée sous son niveau : elle occupe les niveaux en dessous.
    if (t.v) return [t.l - h, t.l - down + below];
    return [t.l + down - below, t.l + h + (t.mv === 1 ? Math.ceil(moverParams(t, MP).amp) : 0)];   // l'ascenseur monte de 2 niveaux (réglable)
  }

  // Convertit une pièce (éventuellement au format v1.0 / v1.1) en pièce v1.2 / Phase 2.
  // Champs optionnels de la Phase 2 : cp (checkpoint 1 portique / 2 anneau), th (thème), ms / ma (vitesse et amplitude du
  // mouvement, 0 = valeur par défaut), col (couleurs personnalisées), s2 / p2 (2e revêtement d'une bifurcation).
  static normalize(t) {
    let type = t.t, s = SURFACE_ALIAS[t.s] || t.s || '';
    if (LEGACY_SURFACE[type]) { s = LEGACY_SURFACE[type]; type = 'straight'; }
    if (LEGACY_PIECE[type]) type = LEGACY_PIECE[type];
    // 0.9.2 : les anciennes pièces « route sur le côté » deviennent une pièce ordinaire + son orientation (même géométrie, même physique).
    let ori = t.o | 0;
    const lg = LEGACY_TILE[type];
    if (lg) { type = lg.t; if (lg.o) ori = lg.o; }
    if (!PIECES[type]) throw new Error('Pièce inconnue : ' + type);
    // Cases bornées à ±MAX_CELL : l'index spatial range (x, z) sur 13 bits chacun (voir `key`), et la physique refuse une position au-delà de 1 000 km (CarPhysics._sane).
    // Un code fabriqué avec x = 2 000 000 000 donnait des clés d'index en collision et une course en « incident physique » permanent. Aucun circuit réel n'en approche
    // (4 000 cases = 128 km).
    const cell = (v) => Math.max(-MAX_CELL, Math.min(MAX_CELL, v | 0));
    const tile = {
      t: type, x: cell(t.x), z: cell(t.z), l: Math.max(0, Math.min(MAX_LEVEL, Math.round((+t.l || 0) * 2) / 2)), r: t.r & 3,
      s: '', p: 0, v: 0, o: 0, nb: 0, tn: 0, mv: 0, cp: 0, tb: 0, th: 0, ms: 0, ma: 0, col: null, s2: '', p2: 0, gs: 0, eb: 0,
      g: Math.max(0, Math.min(MAX_GROUP, t.g | 0)),      // groupe (calque de l'éditeur ; logique du circuit, E10) : 0 = aucun
    };
    tile.v = t.v && flagAllowed(type, 'v') ? 1 : 0;
    // Orientation (mur gauche 1 / droit 2) : exclusive du plafond, du tunnel, du checkpoint, de l'anneau et du mouvement.
    tile.o = ori >= 1 && ori <= MAX_O && !tile.v && flagAllowed(type, 'o', tile, ori) ? ori : 0;
    tile.nb = PIECES[type].noRails || (t.nb && flagAllowed(type, 'nb')) ? 1 : 0;
    tile.tn = t.tn && flagAllowed(type, 'tn', tile) ? 1 : 0;
    tile.mv = t.mv && flagAllowed(type, 'mv', tile) ? (t.mv | 0) & 3 : 0;
    if (tile.mv) { const m = clampMover(tile.mv, t.ms, t.ma); tile.ms = m.ms; tile.ma = m.ma; }
    // Le mouvement prime sur le checkpoint (une pièce mobile ne peut pas porter de checkpoint).
    tile.cp = t.cp && flagAllowed(type, 'cp', tile, t.cp | 0) ? (t.cp | 0) : 0;
    tile.tb = t.tb && flagAllowed(type, 'tb', tile) ? 1 : 0;
    tile.th = THEMES.some((h) => h.id === (t.th | 0)) && flagAllowed(type, 'th') ? (t.th | 0) : 0;
    tile.gs = (t.gs | 0) > 0 && flagAllowed(type, 'gs', tile, t.gs | 0) ? (t.gs | 0) : 0;      // (après le checkpoint : le style suit le portique)
    tile.eb = (t.eb | 0) > 0 && flagAllowed(type, 'eb', tile, t.eb | 0) ? (t.eb | 0) & plateAllEdges(PIECES[type]) : 0;      // 0.9.69 : bordures d'une plaque (un bit par bord)
    tile.col = cleanColors(t.col);
    if (surfaceAllowed(type, s, tile.o)) {
      tile.s = s;
      const S2 = SURFACES[s];
      if (S2 && S2.def != null) tile.p = Math.max(S2.min, Math.min(S2.max, +t.p || S2.def));      // (+ : un réglage non numérique dans un code fabriqué donnait NaN)
    }
    // Bifurcation : un 2e revêtement pour la voie déportée (la 1re voie garde s).
    if (PIECES[type].kind === 'fork' && t.s2 && (t.s2 === '-' || surfaceAllowed(type, t.s2, tile.o))) {
      tile.s2 = t.s2 === '-' ? '-' : (SURFACE_ALIAS[t.s2] || t.s2);
      const S3 = SURFACES[tile.s2];
      if (S3 && S3.def != null) tile.p2 = Math.max(S3.min, Math.min(S3.max, +t.p2 || S3.def));
    }
    return tile;
  }

  tilesAt(x, z) {
    return this.index.get(key(x, z)) || EMPTY;
  }

  // Une pièce (notamment à l'envers) ne doit pas descendre sous le sol ni dépasser le plafond.
  static inBounds(t) {
    const [lo, hi] = Track.range(t);
    // À l'envers, la voiture pend sous la chaussée : il faut au moins un niveau sous la pièce.
    return lo >= (t.v ? 1 : 0) && hi <= MAX_LEVEL + 6;
  }

  // Pose permise DANS L'ÉDITEUR (0.12.2) : dans les niveaux, et sans que la chaussée passe sous le terrain (la vrille, le tire-bouchon, les loopings
  // double et triple plongent sous leur niveau). Les circuits générés (défis du jour, circuits intégrés) gardent la règle d'avant (inBounds) :
  // ils doivent se reconstruire à l'identique ; une pièce enterrée d'un ancien circuit est montrée dans une fosse (scenery/pits.js).
  static placeable(t) {
    return Track.inBounds(t) && (t.v || t.o || t.l >= minGroundLevel(t.t));
  }

  // Pièces gênées par t. Phase 3 : un anneau flottant (pièce « anneau » : turbo ou ancien checkpoint aérien) peut être posé
  // sur des cases déjà occupées par une autre pièce, et inversement ; deux anneaux ne se superposent pas.
  conflicts(t) {
    const [lo, hi] = Track.range(t);
    const ring = PIECES[t.t].kind === 'ring';
    const set = new Set();
    for (const [x, z] of Track.cellsOf(t)) {
      for (const o of this.tilesAt(x, z)) {
        if (o === t) continue;
        if ((ring || PIECES[o.t].kind === 'ring') && !(ring && PIECES[o.t].kind === 'ring')) continue;
        const [a, b] = Track.range(o);
        if (a <= hi && lo <= b) set.add(o);
      }
    }
    return [...set];
  }

  add(t) {
    return this._insert(Track.normalize(t));
  }

  _insert(tile) {
    this.tiles.push(tile);
    for (const [x, z] of Track.cellsOf(tile)) {
      const k = key(x, z);
      let arr = this.index.get(k);
      if (!arr) this.index.set(k, (arr = []));
      arr.push(tile);
    }
    this.version++;
    return tile;
  }

  remove(tile) {
    const i = this.tiles.indexOf(tile);
    if (i < 0) return;
    this.tiles.splice(i, 1);
    for (const [x, z] of Track.cellsOf(tile)) {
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
    if (this._obsV !== this.version) { this._obs = this.decos.filter((d) => isObstacle(d.k)); this._obsV = this.version; }
    return this._obs;
  }

  // Index spatial des obstacles (voir obstacles.js), reconstruit quand le circuit change : partagé par toutes les voitures.
  get obstacleGrid() {
    if (this._ogV !== this.version) { this._og = buildObstacleGrid(this.obstacles); this._ogV = this.version; }
    return this._og;
  }

  // 0.9.68 : index des solides (piliers, poutres, murs, blocs : solids.js), reconstruit quand le circuit change ; partagé par toutes les voitures.
  get solidIndex() {
    if (this._sgV !== this.version) { this._sg = buildSolidGrid(this.decos); this._sgV = this.version; }
    return this._sg;
  }
  get hasSolids() { return this.solidIndex.list.length > 0; }

  clear() {
    this.tiles = [];
    this.decos = [];
    this.index.clear();
    this.vt = 0; this.vh = '';
    this.laps = 1;
    this.desc = '';
    this.ambiance = { ...DEFAULT_AMBIANCE };
    this.scripts = [];
    this.groups = {};
    this.lg = null;
    this.resetRules();
    this.version++;
  }

  get startTile() {
    return this.tiles.find((t) => PIECES[t.t].special === 'start') || null;      // (PROTOTYPE : départ large ou sur zone)
  }

  count(type) {
    let n = 0;
    for (const t of this.tiles) if (t.t === type) n++;
    return n;
  }

  // test : lancement d'un essai depuis l'éditeur ; l'arrivée n'est alors pas obligatoire (on roule librement).
  validate({ test = false } = {}) {
    const errors = [];
    const starts = this.tiles.filter((t) => PIECES[t.t].special === 'start').length;
    if (starts === 0) errors.push('Il faut une pièce « Départ ».');
    if (starts > 1) errors.push('Il ne peut y avoir qu’un seul départ.');
    if (!test && !this.tiles.some((t) => PIECES[t.t].special === 'finish')) errors.push('Il faut au moins une pièce « Arrivée ».');
    return errors;
  }

  bounds() {
    if (!this.tiles.length) return { minX: -CELL * 2, maxX: CELL * 2, minZ: -CELL * 2, maxZ: CELL * 2, maxY: 0, minY: 0 };
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxL = 0, minL = 0;
    for (const t of this.tiles) {
      const s = PIECES[t.t].size;
      minX = Math.min(minX, t.x * CELL);
      minZ = Math.min(minZ, t.z * CELL);
      maxX = Math.max(maxX, (t.x + s) * CELL);
      maxZ = Math.max(maxZ, (t.z + s) * CELL);
      maxL = Math.max(maxL, Track.range(t)[1]);
      minL = Math.min(minL, Track.range(t)[0]);
    }
    return { minX, maxX, minZ, maxZ, maxY: maxL * LEVEL_H, minY: minL * LEVEL_H };
  }

  // Le circuit a-t-il des pièces mobiles ? (mis en cache par version : évite de balayer la case une seconde fois pour rien)
  get hasMovers() {
    if (this._mvV !== this.version) { this._hasMv = this.tiles.some((t) => t.mv); this._mvV = this.version; }
    return this._hasMv;
  }

  // Règles de course remises à leurs valeurs par défaut.
  resetRules() {
    for (const r of RULES) this[r.key] = r.def;
  }

  // Les règles de course actuelles : { offroad, v0, g0, veh0, flip0 }.
  rulesState() {
    return Object.fromEntries(RULES.map((r) => [r.key, this[r.key]]));
  }

  // Paramètres du niveau, bornés : la description et les règles de course (les champs absents ou `undefined` restent inchangés ;
  // accepte aussi un autre circuit, dont on lit les mêmes champs).
  setParams(p = {}) {
    if (p.desc !== undefined) this.desc = String(p.desc || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (p.ambiance !== undefined) this.ambiance = cleanAmbiance(p.ambiance);
    if (p.scripts !== undefined) this.scripts = sanitizeScripts(p.scripts);
    for (const r of RULES) if (p[r.key] !== undefined) this[r.key] = r.clean(p[r.key]);
    this.version++;      // (0.12.0 : les règles de course comptent pour le vérificateur de l'éditeur, qui met ses constats en cache par version)
  }

  // Signature du contenu (pièces, décorations, règles de course), utilisée pour la
  // vérification et comme clé des classements en ligne. Le nom, la description et l'auteur
  // n'en font pas partie : on peut les modifier sans perdre la vérification ni les temps.
  signature() { return hashString(this.signatureText()); }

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
    const parts = this.tiles
      .map((t) => `${t.t}:${t.x}:${t.z}:${t.l}:${t.r}:${t.s}:${t.p}:${t.v}${t.nb}${t.tn}${t.mv ? 'm' + t.mv : ''}${tileExtras(t)}`)
      .sort()
      .join('|');
    // (0.9.68 : un solide compte pour la physique : sa hauteur et son cap aussi)
    const d = this.decos.map((o) => (isObstacle(o.k) ? `${o.k}:${o.x.toFixed(2)}:${o.z.toFixed(2)}:${o.s.toFixed(2)}:${o.y.toFixed(2)}:${o.ry.toFixed(3)}:${o.ph || 0}${o.rz ? ':z' + o.rz.toFixed(3) : ''}`
      : isSolid(o.k) ? `${o.k}:${o.x.toFixed(2)}:${o.z.toFixed(2)}:${o.s.toFixed(2)}:${o.y.toFixed(2)}:${o.ry.toFixed(3)}`
      : `${o.k}:${(+o.x.toFixed(2)).toFixed(1)}:${(+o.z.toFixed(2)).toFixed(1)}:${+o.s.toFixed(2)}`)).join('|');
    const rules = RULES.map((r) => r.sig(this[r.key])).join('');
    return this.decor + '#' + parts + '#' + d + (this.laps > 1 ? '#L' + this.laps : '') + rules + this._logicSig();
  }

  // Logique du circuit : elle change la course, donc la signature ; avec elle, l'appartenance des pièces et décorations aux groupes aussi (une
  // règle « cache le groupe 2 » n'a pas le même effet selon ce qu'il contient). Sans logique : rien (les signatures d'avant ne bougent pas).
  // Phase 7 (TECH-039) : une pièce est repérée par son TYPE autant que par sa case : un anneau et la route sur laquelle il est posé occupent la même case (x:z:l) ; déplacer un groupe
  // de l'un à l'autre changeait la physique, pas la signature.
  _logicSig(legacy = false) {
    const L = logicSig(this.lg);
    if (!L) return '';
    const m = this.tiles.filter((t) => t.g).map((t) => `${legacy ? '' : t.t + ':'}${t.x}:${t.z}:${t.l}:${t.g}`).sort().join(',') + '/' + this.decos.map((o, i) => (o.g ? `${i}:${o.g}` : '')).filter(Boolean).join(',');
    return '#LG' + hashString(L + '|' + m);
  }

  // L'ancien texte de signature, FIGÉ (algorithme d'avant la phase 7 : obstacles et solides à 0,1 m et 0,01 rad, roulis au centième, groupes repérés par x:z:l). NE PLUS LE MODIFIER :
  // les records, courses et fantômes locaux d'avant la 0.16.6 sont rangés sous la clé u-… qu'il donne (js/keyAlias.js les retrouve). flipPi : l'ancienne normalisation du roulis de π
  // alternait entre +3,142 et −3,142 à chaque lecture du code (TECH-002) : les deux clés ont pu servir.
  legacySignatureText(flipPi = false) {
    const parts = this.tiles
      .map((t) => `${t.t}:${t.x}:${t.z}:${t.l}:${t.r}:${t.s}:${t.p}:${t.v}${t.nb}${t.tn}${t.mv ? 'm' + t.mv : ''}${tileExtras(t)}`)
      .sort()
      .join('|');
    const roll = (v) => (flipPi && v === 3.142 ? -v : v);
    const d = this.decos.map((o) => `${o.k}:${o.x.toFixed(1)}:${o.z.toFixed(1)}:${o.s}${isObstacle(o.k) ? `:${o.y.toFixed(1)}:${o.ry.toFixed(2)}:${o.ph || 0}${o.rz ? ':z' + roll(o.rz).toFixed(2) : ''}` : isSolid(o.k) ? `:${o.y.toFixed(1)}:${o.ry.toFixed(2)}` : ''}`).join('|');
    const rules = RULES.map((r) => r.sig(this[r.key])).join('');
    return this.decor + '#' + parts + '#' + d + (this.laps > 1 ? '#L' + this.laps : '') + rules + this._logicSig(true);
  }

  setLogic(lg) { this.lg = sanitizeLogic(lg); this.version++; }

  // Clé de classement d'un circuit de joueur : stable si on renomme le circuit.
  get userKey() {
    return 'u-' + this.signature();
  }

  // Où chercher un record local de ce circuit, la clé actuelle d'abord : la clé actuelle, celles d'avant la phase 7 (legacyUserKeys) et la toute première (empreinte du code, avant la signature).
  userRecordKeys() { return [this.userKey, ...this.legacyUserKeys(), 'u-' + hashString(this.encode())]; }

  // Les clés u-… que CE circuit avait avant la phase 7 (signature « legacy »), sans la clé actuelle : [] pour un circuit sans obstacle, solide ni groupe de logique (sa clé n'a pas
  // bougé). Un circuit avec un obstacle roulé de π en a deux (TECH-002 : l'ancien code alternait entre +3,142 et −3,142). Voir js/keyAlias.js (records locaux retrouvés sous la nouvelle clé).
  legacyUserKeys() {
    const cur = this.userKey, out = [];
    const add = (flip) => { const k = 'u-' + hashString(this.legacySignatureText(flip)); if (k !== cur && !out.includes(k)) out.push(k); };
    add(false);
    if (this.decos.some((o) => isObstacle(o.k) && o.rz === 3.142)) add(true);
    return out;
  }

  get verified() {
    return this.vt > 0 && this.vh === this.signature();
  }

  setVerified(time) {
    this.vt = Math.round(time * 1000) / 1000;
    this.vh = this.signature();
  }

  // Médailles déduites du temps de l'auteur (0.9) : cristal = son temps, les autres plus lentes.
  get derivedMedals() {
    if (!this.verified) return null;
    // Arrondi au centième supérieur : l'auteur obtient bien le cristal avec son propre temps.
    const t = this.vt, r2 = (x) => Math.ceil(x * 100 - 1e-6) / 100;
    return { cristal: r2(t), or: r2(t * 1.08), argent: r2(t * 1.2), bronze: r2(t * 1.4) };
  }

  clone() {
    const t = new Track(this.name, this.tiles);
    t.author = this.author;
    t.decor = this.decor;
    t.decos = this.decos.map((d) => ({ ...d }));
    t.vt = this.vt; t.vh = this.vh;
    t.laps = this.laps;
    t.desc = this.desc;
    t.ambiance = { ...this.ambiance };
    t.scripts = this.scripts.map((s) => ({ ...s }));
    t.groups = { ...this.groups };
    t.lg = this.lg ? JSON.parse(JSON.stringify(this.lg)) : null;
    for (const r of RULES) t[r.key] = this[r.key];
    return t;
  }

  // ---- Groupes (calques de l'éditeur ; la logique du circuit s'en sert, E10) -----------------------------------------------------------------
  setGroupName(g, name) {
    g = g | 0;
    if (g < 1 || g > MAX_GROUP) return;
    const n = String(name == null ? '' : name).replace(/[^\p{L}\p{N} _'’.!?-]/gu, '').trim().slice(0, 24);
    if (n) this.groups[g] = n; else delete this.groups[g];
  }
  groupNames() { return Object.keys(this.groups).map(Number).filter((g) => g >= 1 && g <= MAX_GROUP).sort((a, b) => a - b).map((g) => [g, this.groups[g]]); }
  // Numéros de groupe utilisés par des pièces ou des décorations (triés).
  usedGroups() {
    const s = new Set();
    for (const t of this.tiles) if (t.g) s.add(t.g);
    for (const d of this.decos) if (d.g) s.add(d.g);
    return [...s].sort((a, b) => a - b);
  }

  // Numéros de groupe CITÉS par la logique du circuit (cachés au départ, cibles de zone, conditions, actions), même si aucune pièce n'y est rangée (TECH-038).
  logicGroups() {
    const L = sanitizeLogic(this.lg), s = new Set();
    if (!L) return [];
    for (const g of L.off) s.add(g);
    for (const r of L.rules) {
      if (r.on[0] === 'zone') s.add(r.on[1]);
      for (const c of r.if) if (c[0] === 'shown' || c[0] === 'hidden') s.add(c[1]);
      for (const a of r.do) if (a[0] === 'show' || a[0] === 'hide' || a[0] === 'toggle') s.add(a[1]);
    }
    return [...s].sort((a, b) => a - b);
  }
  // Groupes RÉSERVÉS : ceux qui contiennent quelque chose, qui ont un nom ou que la logique cite (un « nouveau groupe » ne doit jamais en réutiliser un).
  reservedGroups() {
    return [...new Set([...this.usedGroups(), ...this.groupNames().map(([g]) => g), ...this.logicGroups()])].sort((a, b) => a - b);
  }

  // ---- Sérialisation -----------------------------------------------------
  encode() {
    const arr = [];
    const extras = [];
    this.tiles.forEach((t, idx) => {
      arr.push(
        PIECE_ORDER.indexOf(t.t), t.x, t.z, t.l, t.r,
        Math.max(0, SURFACE_CODES.indexOf(t.s || '')), t.p || 0,
        (t.v ? 1 : 0) | (t.nb ? 2 : 0) | (t.tn ? 4 : 0) | ((t.mv | 0) << 3),
      );
      // Phase 2 : champs optionnels, rangés à part (par index de pièce) ; absents = valeurs par défaut.
      const e = { i: idx };
      if (t.cp) e.cp = t.cp;
      if (t.o) e.o = t.o;
      if (t.tb) e.tb = 1;
      if (t.th) e.th = t.th;
      if (t.gs) e.gs = t.gs;
      if (t.eb) e.eb = t.eb;
      if (t.ms) e.ms = t.ms;
      if (t.ma) e.ma = t.ma;
      if (t.s2) { e.s2 = t.s2 === '-' ? -1 : Math.max(0, SURFACE_CODES.indexOf(t.s2)); if (t.p2) e.p2 = t.p2; }
      if (t.col) e.col = Object.fromEntries(COLOR_KEYS.filter((k) => t.col[k]).map((k) => [k, t.col[k].slice(1)]));
      if (t.g) e.g = t.g;
      if (Object.keys(e).length > 1) extras.push(e);
    });
    const decos = this.decos.map((d) => [
      DECO_ORDER.indexOf(d.k), +d.x.toFixed(2), +d.y.toFixed(2), +d.z.toFixed(2), +d.ry.toFixed(3), +d.s.toFixed(2), d.c, d.u || 0,
      // (groupe : 12e valeur ; les précédentes sont alors toutes écrites)
      // (inclinaison et roulis : 13e et 14e valeurs, écrites seulement s'ils servent ; toutes les précédentes sont alors écrites)
      ...(d.rx || d.rz ? [d.ph || 0, d.cc ? d.cc.slice(1) : '', d.cp && d.cp.length ? packDecoParts(d.cp) : 0, d.g || 0, +(d.rx || 0).toFixed(3), +(d.rz || 0).toFixed(3)]
        : d.g ? [d.ph || 0, d.cc ? d.cc.slice(1) : '', d.cp && d.cp.length ? packDecoParts(d.cp) : 0, d.g]
        : d.cp && d.cp.length ? [d.ph || 0, d.cc ? d.cc.slice(1) : '', packDecoParts(d.cp)] : [...(d.ph || d.cc ? [d.ph || 0] : []), ...(d.cc ? [d.cc.slice(1)] : [])]),
    ]);
    // v3 tant que rien de la Phase 2 n'est utilisé : les codes existants ne changent pas.
    const data = { v: extras.length || this.decos.some((d) => d.cc || d.cp || d.g || d.rx || d.rz) || this.groupNames().length || this.lg || RULES.some((r) => r.v4 && this[r.key] !== r.def) ? 4 : 3, n: this.name, a: this.author || '', d: this.decor, t: arr };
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
    if (this.verified) { data.vt = this.vt; data.vh = this.vh; }
    return 'SHW3:' + b64encode(JSON.stringify(data));
  }

  // Accepte les codes v1.0 (SHW1), v1.1 (SHW2) et v1.2 (SHW3), bruts ou dans un lien.
  static decode(code) {
    let s = String(code || '').trim();
    const hash = s.indexOf('#t=');
    if (hash >= 0) s = s.slice(hash + 3);
    s = decodeURIComponent(s);
    if (/^SHW\d:/.test(s)) s = s.slice(5);
    const data = JSON.parse(b64decode(s));
    const stride = data && data.v >= 3 ? 8 : data && data.v >= 2 ? 6 : 5;
    if (!data || !Array.isArray(data.t) || data.t.length % stride) throw new Error('Code de circuit invalide');
    const tr = new Track(String(data.n || 'Circuit importé').slice(0, 40));
    tr.author = String(data.a || '').slice(0, 30);
    tr.decor = DECORS[data.d] ? data.d : DEFAULT_DECOR;
    const extras = new Map();
    if (Array.isArray(data.e)) for (const e of data.e) if (e && Number.isInteger(e.i)) extras.set(e.i, e);
    // Ce que la lecture n'a PAS pu garder (phase 4) : pièces inconnues (code d'une version plus récente), pièces qui en recouvrent une autre, options retirées par la normalisation
    // (un roulis ou un revêtement que ce jeu ne connaît pas), décorations inconnues ou en trop. Un circuit sans perte se relit à l'identique ; avec perte, l'appelant le DIT au
    // lieu de réenregistrer sans bruit un circuit tronqué.
    const lost = { unknown: 0, overlap: 0, options: 0, decos: 0 };
    for (let i = 0; i < data.t.length; i += stride) {
      const type = PIECE_ORDER[data.t[i]];
      if (!type) { lost.unknown++; continue; }
      const tile = { t: type, x: data.t[i + 1], z: data.t[i + 2], l: data.t[i + 3], r: data.t[i + 4], s: '' };
      const ex = extras.get(i / stride);
      if (ex) {
        tile.cp = ex.cp | 0; tile.o = ex.o | 0; tile.tb = ex.tb | 0; tile.th = ex.th | 0; tile.gs = ex.gs | 0; tile.eb = ex.eb | 0; tile.ms = ex.ms | 0; tile.ma = +ex.ma || 0; tile.g = ex.g | 0;
        if (ex.s2) { tile.s2 = ex.s2 === -1 ? '-' : SURFACE_CODES[ex.s2] || ''; tile.p2 = ex.p2 | 0; }
        if (ex.col && typeof ex.col === 'object') tile.col = Object.fromEntries(COLOR_KEYS.filter((k) => typeof ex.col[k] === 'string').map((k) => [k, '#' + ex.col[k]]));
      }
      if (stride >= 6) tile.s = SURFACE_CODES[data.t[i + 5]] || '';
      if (stride >= 8) {
        tile.p = data.t[i + 6];
        const f = data.t[i + 7] | 0;
        tile.v = f & 1; tile.nb = (f >> 1) & 1; tile.tn = (f >> 2) & 1; tile.mv = (f >> 3) & 3;
      }
      const norm = Track.normalize(tile);
      if (tr.conflicts(norm).length) { lost.overlap++; continue; }
      // (les anciens types convertis à la lecture — pièces 90°, revêtements-pièces, doublons de revêtement — ne sont pas des pertes : leur conversion est voulue)
      const legacy = LEGACY_TILE[tile.t] || LEGACY_SURFACE[tile.t] || LEGACY_PIECE[tile.t];
      if (!legacy && ((tile.o | 0) !== norm.o || (tile.v ? 1 : 0) !== norm.v || (tile.tn ? 1 : 0) !== norm.tn || ((tile.mv | 0) !== norm.mv) || ((tile.cp | 0) !== norm.cp) || ((tile.tb | 0) !== norm.tb) || ((tile.eb | 0) !== norm.eb) || ((SURFACE_ALIAS[tile.s] || tile.s || '') !== norm.s))) lost.options++;
      tr.add(tile);
    }
    if (Array.isArray(data.o)) {
      lost.decos += Math.max(0, data.o.length - MAX_DECOS);
      for (const o of data.o.slice(0, MAX_DECOS)) {
        const k = DECO_ORDER[o[0]];
        if (!k) { lost.decos++; continue; }
        const u = typeof o[7] === 'string' && /^https?:\/\//i.test(o[7]) ? o[7] : '';
        // (TECH-060 : une décoration que addDeco refuse — position illisible, pièce perso vide ou en trop — est PERDUE, comme une décoration inconnue : elle est comptée)
        if (!tr.addDeco({ k, x: o[1], y: o[2], z: o[3], ry: o[4], s: o[5], c: o[6], u, ph: +o[8] || 0, cc: typeof o[9] === 'string' && o[9] ? '#' + o[9] : '', cp: k === 'custom' ? unpackDecoParts(o[10]) : undefined, g: o[11] | 0, rx: +o[12] || 0, rz: +o[13] || 0 })) lost.decos++;
      }
    }
    tr.laps = Math.max(1, Math.min(9, data.lp | 0 || 1));
    tr.setParams({ desc: data.ds, ambiance: ambianceFromArray(data.am), scripts: scriptsFromArray(data.sc), ...Object.fromEntries(RULES.map((r) => [r.key, data[r.code]])) });
    if (Array.isArray(data.gn)) for (const e of data.gn.slice(0, MAX_GROUP)) if (Array.isArray(e)) tr.setGroupName(e[0], e[1]);
    tr.lg = logicFromArray(data.lg);
    if (data.vt > 0 && data.vh) { tr.vt = +data.vt; tr.vh = String(data.vh); }
    tr.lost = lost;
    return tr;
  }
}

// Les familles de méthodes vivent dans track/ ; elles s'ajoutent au prototype (`this` est l'instance).
Object.assign(Track.prototype, surfaceMethods, editMethods);


// Suffixe de signature des champs de la Phase 2 : vide tant qu'ils ont leur valeur par défaut (les anciennes signatures ne changent pas).
// Les couleurs et le thème n'ont aucun effet sur le jeu ni sur les temps : ils restent hors de la signature (modifier une couleur
// ne doit pas invalider la vérification d'un circuit).
function tileExtras(t) {
  let e = '';
  if (t.cp) e += 'c' + t.cp;
  if (t.tb) e += 'b';
  if (t.o) e += 'o' + t.o;
  if (t.mv && (t.ms || t.ma)) e += `s${t.ms || 0}a${t.ma || 0}`;
  if (t.s2) e += `f${t.s2}:${t.p2 || 0}`;
  if (t.eb) e += 'e' + t.eb;      // (0.9.69 : bordures d'une plaque : elles arrêtent la voiture)
  return e;
}

// Ce que la lecture d'un code n'a pas pu garder (voir Track.decode, `lost`), en données : [[catégorie, nombre], …] dans l'ordre d'affichage ; [] si rien n'a été perdu.
// Catégories : unknown (pièces d'une version plus récente), options (options de pièce inconnues), overlap (pièces qui en recouvrent une autre), decos (décorations inconnues,
// en trop, ou refusées à la lecture). Le texte, lui, se fabrique de ce côté (lossText, en français) ou dans la langue du joueur (js/lossMessage.js : le noyau n'importe pas i18n).
export function lossParts(track) {
  const l = track && track.lost;
  if (!l) return [];
  return [['unknown', l.unknown], ['options', l.options], ['overlap', l.overlap], ['decos', l.decos]].filter(([, n]) => n);
}

// Phrase qui dit ce que la lecture d'un code n'a pas pu garder (voir Track.decode, `lost`), '' si rien n'a été perdu. `blocking` : vrai quand ENREGISTRER ce circuit effacerait de
// l'information qu'une version plus récente du jeu saurait lire (pièces, options ou décorations inconnues) : l'importeur refuse alors plutôt que de réécrire un circuit tronqué.
const LOSS_FR = {
  unknown: (n) => `${n} pièce(s) d'une version plus récente du jeu`,
  options: (n) => `${n} option(s) de pièce inconnues de cette version`,
  overlap: (n) => `${n} pièce(s) qui en recouvrent une autre`,
  decos: (n) => `${n} décoration(s)`,
};
export function lossText(track) {
  const parts = lossParts(track).map(([k, n]) => LOSS_FR[k](n));
  return parts.length ? 'Ce code contient ' + parts.join(', ') + ' que ce jeu ne peut pas lire.' : '';
}
// (TECH-060 : les décorations perdues bloquent comme les pièces et les options : avant, éditer puis enregistrer le code d'une version plus récente les effaçait sans avertissement.
// Un circuit qui ne perd que des pièces qui en recouvrent une autre (overlap) ne bloque pas : rien d'une version plus récente n'est perdu.)
export const lossBlocking = (track) => !!(track && track.lost && (track.lost.unknown || track.lost.options || track.lost.decos));

export function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64decode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// ---- Construction "à la tortue" -------------------------------------------
// Décrit un circuit comme une suite d'instructions :
//   start finish        départ / arrivée            C  checkpoint
//   S3                  3 lignes droites            P  plateforme
//   R / L               virage serré droite / gauche
//   RR / LL             grand virage droite / gauche (2x2)
//   U / D               pente montante / descendante
//   UU / DD             tremplin montant / descendant (2 niveaux)
//   O / OL              looping décalé à droite / à gauche (2x2)
//   OB / OBL            grand looping (3x3)    OD / ODL  double looping (3x3)
//   TW / TWB            vrille endroit -> envers / envers -> endroit
//   QU  WA3  CR         montée en L, mur de 3 niveaux, sommet du L
//   G2                  vide de 2 cases (saut)       V-2  change le niveau
// Suffixe de revêtement : .i verglas  .b accélérateur  .j rebond  .m aimant
//   .d dérive  .x ralentisseur  .w vent  .g gravité  .o plaque moto
//   avec un paramètre en % : "S.b150" accélérateur à 150 %, "S.g25" gravité à 25 %.
// Drapeaux en fin de jeton : ^ à l'envers   _ sans bordures   # tunnel
//   ex. "S3.i" = 3 droites verglacées, "S2^_" = 2 droites à l'envers sans bordures.
// Raccourcis historiques : B = S.b, I = S.i.
//
// v1.5 :
//   BR / BL             virage relevé droite / gauche (2x2)   BRR / BLL  très grand virage relevé (3x3)
//   TB                  tube (2x2)        CK / CKL  tire-bouchon (2x2)
//   TI TM4 TO           tube modulaire : entrée, 4 sections (où l'on peut faire des tours), sortie
//   KR / KL             checkpoint dans un virage droite / gauche
//   GU / GD             pente douce (½ niveau) montante / descendante
//   GR2 / GC2           vide de 2 cases avec un anneau turbo / un checkpoint aérien au milieu
//   Y3.b / YL3.b        bifurcation : deux voies parallèles de 3 cases puis jonction ;
//                       la voie déportée (à droite, ou à gauche pour YL) reçoit le revêtement
//                       et c'est elle que suit le pilote automatique
//   0.9.67 : SPL … ALT … MRG   bifurcation à DEUX CHEMINS LIBRES puis fusion : après SPL (voie déportée à droite ; SPLL : à gauche), les
//                       instructions tracent la voie directe ; ALT passe à la voie déportée (ALTP : c'est elle que suit le pilote
//                       automatique, sinon il suit la directe) ; MRG pose la fusion. Les deux voies doivent finir côte à côte (la
//                       déportée du même côté qu'au départ), dans le même sens et au même niveau : ex. une voie qui saute un vide, l'autre qui en fait le tour.
//   Phase 2 : HR / HL très grand virage plat (3x3)   UX / DX  ligne droite inclinée de 4 niveaux (montée / descente)
//   0.9.67 : XR / XL virage géant plat (5x5, rayon 144 m) ; 0.11.4 : XBR / XBL relevé, XUR / XUL n montant, XDR / XDL n descendant (n comme CVR)
//   0.9.68 : suffixe *n : style du portique d'un départ, d'une arrivée ou d'un checkpoint : *1 ligne au sol, *2 arche, *3 pylônes (ex. start*2 C*3 finish*1)
//   0.9.69 : sur une plaque, *n est le masque de ses bordures (un bit par bord, *15 : tout autour), ex. [plate2]*15 P*5
//   0.9.72 : LPR / LPL n looping modulaire (n murs de chaque côté, on ressort une colonne à droite / à gauche) ; TRR / TLL tube en virage (2×2)
//   0.11.4 : TSPL … TALT … TMRG bifurcation EN T : un T (branche à droite ; TSPLL : à gauche), la voie directe tout droit, puis (TALT) celle de la branche ; elles se
//            rejoignent à un second T (TMRG), la branche arrivant par le côté de la case qui suit la directe. TALTP : le pilote automatique suit la branche.
//   0.9.71 : JX croisement (JXR / JXL : en tournant), JT / JTL carrefour en T tout droit (branche à droite / à gauche), JTD / JTG prendre la branche,
//            JR / JL arriver par la branche et tourner ; repasser par un carrefour déjà posé (circuit en 8) : même jeton au même endroit
//   0.9.70 : N route étroite (12 m), NI rétrécissement, NO retour à 24 m ; WI élargissement (3×3), W route large (56 m, 3×3), WO retour à 24 m
//   0.9.68 : ZR / ZL chicane (la route se décale d'une colonne à droite / à gauche, même cap) : ZR = 2 cases de long, ZR3 longue, ZR4 rapide ;
//            ZZR / ZZL grand S (3×3, deux colonnes)
//   0.11.3 : chicane posée sur un mur (ZR< ZL< ZR4> …) : la route MONTE ou DESCEND de 5 niveaux (32 m) le long du mur, même colonne (mur gauche : ZL monte, ZR descend ;
//            mur droit : l'inverse) ; ZZ : 10 niveaux. Une bosse : ZL4< ZR4<. (Obstacle de circuit posé sur un mur : tracks.js, obst { wall: 'bas' | 'haut' }.)
//   CVR / CVL  courbe montante serrée droite / gauche, CBR / CBL grande courbe montante (2x2) : le nombre est l'inclinaison
//   (0 = ½, 1, 2, 4), ex. CVR2, CBL0.   OT / OTL / OBT / OBTL / OBD / OBDL : looping triple, grand ×3, grand ×2
//   suffixes : .a eau  .n plaque bateau  .e plaque deltaplane  .f inversion de gravité
//              .t tapis roulant  .r ressort latéral  .v verre  .p poudreuse  .y volant inversé  .c moteur coupé
//   0.9.3 : [id] place n'importe quelle pièce par son identifiant (ex. [dn1] pente descendante, [cro1] fin de montée douce, [tr01s] sol → mur gauche,
//           [cvd1] virage descendant) et suit son dénivelé ; drapeaux < mur gauche et > mur droit (ex. "S3<" : 3 droites sur le mur gauche).
const SURF_CODE = { i: 'ice', b: 'boost', j: 'bounce', m: 'magnet', d: 'drift', x: 'slow', w: 'wind', g: 'gravity', o: 'moto', a: 'water', n: 'boat', e: 'glider', f: 'flip', t: 'conveyor', r: 'spring', v: 'glass', p: 'powder', y: 'reverse', c: 'cut' };

export function scriptTrack(name, script, opts = {}) {
  const tr = new Track(name);
  tr.decor = opts.decor || DEFAULT_DECOR;
  let x = opts.x || 0, z = opts.z || 0, h = opts.h || 0, l = opts.l || 0;
  const path = [];
  let cur = { s: '', p: 0, v: 0, nb: 0, tn: 0 };
  let moverTok = 0;       // numéro de l'instruction à pièce mobile (opts.movers[n - 1] = { ms, ma } : vitesse en % et amplitude de ses pièces)
  const place = (t, px, pz, lv, r, reverse = false, noPath = false, curOver = null) => {
    const tile = { t, x: px, z: pz, l: lv, r: r & 3, ...(curOver || cur) };
    if (PIECES[t].kind === 'area' && tile.gs) { tile.eb = tile.gs; tile.gs = 0; }      // (0.9.69 : sur une plaque, « *n » est le masque des bordures)
    const mp = cur.mv && opts.movers ? opts.movers[cur.mvTok - 1] : null;
    if (mp) { tile.ms = mp.ms || 0; tile.ma = mp.ma || 0; }
    if (cur.s && !surfaceAllowed(t, cur.s, cur.o | 0)) throw new Error(`${name} : revêtement ${cur.s} interdit sur ${t}`);
    for (const f of ['v', 'nb', 'tn', 'mv']) if (cur[f] && !flagAllowed(t, f, tile)) throw new Error(`${name} : drapeau ${f} interdit sur ${t}`);
    if (cur.o && !flagAllowed(t, 'o', tile, cur.o)) throw new Error(`${name} : orientation ${cur.o} interdite sur ${t}`);
    if (tile.gs && !flagAllowed(t, 'gs', tile, tile.gs)) throw new Error(`${name} : style de portique ${tile.gs} impossible sur ${t}`);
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
  // Pièce 2x2 « en ligne droite » sur la colonne gauche (tube, tire-bouchon) :
  // la case d'entrée est la case courante, la pièce déborde sur la colonne de droite.
  const straight2 = (type) => {
    const c = rot(h, 0.5, -0.5);
    place(type, Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
    adv(h, 2);
  };
  // Vrille : pièce 2×2 dont la route est dans la colonne de gauche. rev : parcourue dans l'autre sens (pièce tournée de 180°,
  // la route passe alors dans la colonne de droite ; on garde la même case d'entrée).
  const twist2 = (rev) => {
    const r = rev ? h + 2 : h;
    const e = rot(r, -0.5, rev ? -0.5 : 0.5);              // case d'entrée dans le repère de la pièce
    place('twist', Math.round(x + 0.5 - e.x - 1), Math.round(z + 0.5 - e.z - 1), l, r, rev);
    adv(h, 2);
  };
  // Bifurcation (+ voies parallèles + jonction). side = 1 : voie B à droite.
  const fork = (n, side, surf) => {
    const right = rot(h, side, 0);
    const bx = x + right.x, bz = z + right.z;
    const t1 = side > 0 ? 'fork' : 'forkL', t2 = side > 0 ? 'forkL' : 'fork';
    const plain = { s: '', p: 0, v: 0, nb: 0, tn: 0 };
    const fwd = rot(h, 0, -1);
    const step = (k) => [fwd.x * k, fwd.z * k];
    // Ancre d'un bloc 2x2 : coin minimal des cases (voies A et B, rangées k et k + 1).
    const block = (k) => {
      const cells = [];
      for (const [cx, cz] of [[x, z], [bx, bz]]) for (const kk of [k, k + 1]) cells.push([cx + fwd.x * kk, cz + fwd.z * kk]);
      return [Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1]))];
    };
    const [fx0, fz0] = block(0);
    const fT = place(t1, fx0, fz0, l, h, false, true, plain);
    // Voies parallèles (A = colonne d'entrée, B = colonne déportée).
    const lanesStart = 2;
    for (let i = 0; i < n; i++) {
      const [ox, oz] = step(lanesStart + i);
      place('straight', x + ox, z + oz, l, h, false, true, plain);
      place('straight', bx + ox, bz + oz, l, h, false, true, surf);
    }
    // Jonction : bifurcation miroir tournée de 180°, sortie dans la colonne A.
    const jA = block(lanesStart + n);
    const jT = place(t2, jA[0], jA[1], l, h + 2, false, true, plain);
    // Chemin du pilote : branche B (déportée).
    const pushPts = (pts) => { if (path.length) pts.shift(); path.push(...pts); };
    pushPts(forkPath(fT, 1, false));
    for (let i = 0; i <= n; i++) {
      const [ox, oz] = step(lanesStart + i);
      const c0 = { x: (bx + ox + 0.5) * CELL, z: (bz + oz + 0.5) * CELL };
      const back = rot(h, 0, 0.5);
      path.push([c0.x + back.x * CELL, l * LEVEL_H + 0.4, c0.z + back.z * CELL, 0]);
    }
    pushPts(forkPath(jT, 1, true));
    adv(h, lanesStart + n + 2);
  };
  // 0.9.67 : bifurcation à deux chemins libres (SPL / SPLL … ALT / ALTP … MRG). split : état de la fourche ouverte (une seule à la fois).
  let split = null;
  const plainSurf = () => ({ s: '', p: 0, v: 0, nb: 0, tn: 0 });
  const splitOpen = (side) => {
    if (split) throw new Error(`${name} : bifurcation déjà ouverte (SPL … MRG ne s'imbriquent pas)`);
    const right = rot(h, side, 0), fwd = rot(h, 0, -1);
    const cells = [];
    for (const [cx, cz] of [[x, z], [x + right.x, z + right.z]]) for (const k of [0, 1]) cells.push([cx + fwd.x * k, cz + fwd.z * k]);
    const fT = place(side > 0 ? 'fork' : 'forkL', Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), l, h, false, true, plainSurf());
    split = { side, h, l, fT, bx: x + right.x + fwd.x * 2, bz: z + right.z + fwd.z * 2, start: path.length, segA: null, endA: null, botB: false };
    pushPts(forkPath(fT, 0, false));
    x += fwd.x * 2; z += fwd.z * 2;
  };
  const splitAlt = (botB) => {
    if (!split || split.segA) throw new Error(`${name} : ALT sans SPL (ou deux fois)`);
    split.segA = path.splice(split.start);
    split.endA = { x, z, h, l };
    split.botB = botB;
    x = split.bx; z = split.bz; h = split.h; l = split.l;
    pushPts(forkPath(split.fT, 1, false));
  };
  const splitMerge = () => {
    if (!split || !split.segA) throw new Error(`${name} : MRG sans SPL … ALT`);
    const A = split.endA, segB = path.splice(split.start);
    const right = rot(A.h, split.side, 0), fwd = rot(A.h, 0, -1);
    if (h !== A.h || l !== A.l || x !== A.x + right.x || z !== A.z + right.z) {
      throw new Error(`${name} : les deux voies de la bifurcation ne se rejoignent pas (directe : case ${A.x},${A.z} niveau ${A.l} cap ${A.h} ; déportée : case ${x},${z} niveau ${l} cap ${h} ; attendu : déportée à côté de la directe, même niveau, même cap)`);
    }
    const cells = [];
    for (const [cx, cz] of [[A.x, A.z], [x, z]]) for (const k of [0, 1]) cells.push([cx + fwd.x * k, cz + fwd.z * k]);
    const jT = place(split.side > 0 ? 'forkL' : 'fork', Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), A.l, A.h + 2, false, true, plainSurf());
    const branch = split.botB ? 1 : 0;
    pushPts(branch ? segB : split.segA);
    pushPts(forkPath(jT, branch, true));
    x = A.x + fwd.x * 2; z = A.z + fwd.z * 2; h = A.h; l = A.l;
    split = null;
  };
  // 0.11.4 : bifurcation EN T (TSPL / TSPLL … TALT / TALTP … TMRG) : un carrefour en T où l'on arrive par le pied ; la voie directe continue tout droit, la voie de la
  // branche tourne (à droite : TSPL ; à gauche : TSPLL). Les deux voies se rejoignent à un second T posé au bout de la directe, où la branche arrive par le côté.
  let tsplit = null;
  const teeOpen = (side) => {
    if (tsplit) throw new Error(`${name} : bifurcation en T déjà ouverte (TSPL … TMRG ne s'imbriquent pas)`);
    const r = side > 0 ? h : (h + 2) & 3;
    tsplit = { side, r, x, z, h, l, start: path.length, segA: null, endA: null, botB: false };
    junction('tee', r, 0);
  };
  const teeAlt = (botB) => {
    if (!tsplit || tsplit.segA) throw new Error(`${name} : TALT sans TSPL (ou deux fois)`);
    tsplit.segA = path.splice(tsplit.start);
    tsplit.endA = { x, z, h, l };
    tsplit.botB = botB;
    x = tsplit.x; z = tsplit.z; h = tsplit.h; l = tsplit.l;
    junction('tee', tsplit.r, tsplit.side);
  };
  const teeMerge = () => {
    if (!tsplit || !tsplit.segA) throw new Error(`${name} : TMRG sans TSPL … TALT`);
    const A = tsplit.endA, segB = path.splice(tsplit.start), B = { x, z, h, l };
    // (la position courante est la case où se pose la pièce suivante : les deux voies doivent y arriver, la directe tout droit, la branche par le côté)
    const side = B.x !== A.x || B.z !== A.z || B.l !== A.l ? 0 : B.h === ((A.h + 3) & 3) ? 1 : B.h === ((A.h + 1) & 3) ? -1 : 0;
    if (!side) throw new Error(`${name} : les deux voies de la bifurcation en T ne se rejoignent pas (directe : case ${A.x},${A.z} niveau ${A.l} cap ${A.h} ; branche : case ${B.x},${B.z} niveau ${B.l} cap ${B.h} ; attendu : la même case et le même niveau, la branche arrivant par le côté)`);
    const r = side > 0 ? A.h : (A.h + 2) & 3;
    if (tsplit.botB) { pushPts(segB); x = B.x; z = B.z; h = B.h; l = B.l; junction('tee', r, side); }
    else { pushPts(tsplit.segA); x = A.x; z = A.z; h = A.h; l = A.l; junction('tee', r, 0); }
    // la branche non suivie par le pilote : le T de fusion doit exister quel que soit le chemin du pilote (posé ci-dessus)
    tsplit = null;
  };
  // Ajoute des points au chemin du pilote en évitant le doublon de raccord.
  function pushPts(pts) { if (!pts.length) return; if (path.length) pts = pts.slice(1); path.push(...pts); }
  const adv = (dir, n = 1) => { x += DIRS[dir][0] * n; z += DIRS[dir][1] * n; };
  const rot = (r, lx, lz) => rotVec(r, lx, lz, { x: 0, z: 0 });
  // Pièce de taille size : ancre à partir de la case d'entrée et du décalage latéral des voies.
  const bigPiece = (type, mirror, size, laneCells) => {
    const e = rot(h, -mirror * laneCells, (size - 1) / 2);
    const ax = Math.round(x + 0.5 - e.x - size / 2), az = Math.round(z + 0.5 - e.z - size / 2);
    place(type, ax, az, l, h);
    const d = rot(h, 2 * mirror * laneCells, -size);
    x += d.x; z += d.z;
  };
  // 0.9.69 : plaque de plusieurs cases : la route y entre par le milieu de son bord arrière (taille paire : la colonne de gauche des deux du milieu)
  // et en ressort en face ; le tracé du pilote suit la colonne.
  const platePiece = (type) => {
    const size = PIECES[type].size, e = rot(h, size % 2 ? 0 : -0.5, (size - 1) / 2);
    const added = place(type, Math.round(x + 0.5 - e.x - size / 2), Math.round(z + 0.5 - e.z - size / 2), l, h, false, true);
    const f = DIRS[h], y = baseY(added), pts = [];
    for (let i = 0; i <= 4 * size; i++) { const k = i / 4 - 0.5; pts.push([(x + 0.5 + f[0] * k) * CELL, y, (z + 0.5 + f[1] * k) * CELL, 0]); }
    pushPts(pts);
    adv(h, size);
  };
  // 0.9.70 : ligne droite de plusieurs cases centrée sur la colonne courante (route large, élargissement) ; rev : parcourue à l'envers (pièce tournée
  // d'un demi-tour : l'élargissement devient un rétrécissement).
  const centered = (type, rev = false) => {
    const size = PIECES[type].size, e = rot(h, 0, (size - 1) / 2);
    place(type, Math.round(x + 0.5 - e.x - size / 2), Math.round(z + 0.5 - e.z - size / 2), l, rev ? h + 2 : h, rev);
    adv(h, size);
  };
  // 0.9.71 : carrefour dans la case courante (au niveau courant) : r = rotation de la pièce, turn = 0 tout droit, 1 à droite, −1 à gauche. Un carrefour
  // déjà posé là (deuxième passage d'un circuit en 8) est réutilisé, à condition d'avoir les bras voulus. Le tracé du pilote est posé ici (droit ou en
  // quart de cercle de 16 m, comme le virage serré).
  const junction = (type, r, turn) => {
    let J = tr.tilesAt(x, z).find((t) => PIECES[t.t].kind === 'junction' && t.l === l);
    if (!J) J = place(type, x, z, l, r, false, true);
    const back = (h + 2) & 3, out = turn ? (h + (turn > 0 ? 1 : 3)) & 3 : h;
    const arms = new Set([...PIECES[J.t].arms].map((a) => { const v = rot(J.r, ...{ N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[a]); return DIRS.findIndex((d) => d[0] === Math.round(v.x) && d[1] === Math.round(v.z)); }));
    if (!arms.has(back) || !arms.has(out)) throw new Error(`${name} : le carrefour en (${x}, ${z}) n'a pas de bras dans ce sens`);
    const f = DIRS[h], rt = DIRS[(h + 1) & 3], s = turn || 0, cx = (x + 0.5) * CELL, cz = (z + 0.5) * CELL, y = baseY(J), H = CELL / 2, pts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      if (!s) pts.push([cx + f[0] * H * (2 * u - 1), y, cz + f[1] * H * (2 * u - 1), 0]);
      else {
        const th = (Math.PI / 2) * u, ax = cx - f[0] * H + s * rt[0] * H, az = cz - f[1] * H + s * rt[1] * H;
        pts.push([ax - s * rt[0] * H * dcos(th) + f[0] * H * dsin(th), y, az - s * rt[1] * H * dcos(th) + f[1] * H * dsin(th), 0]);
      }
    }
    pushPts(pts);
    h = out; adv(h);
  };
  // 0.9.68 : chicane : entrée dans la première colonne (côté opposé au décalage), sortie `shift` colonnes plus loin, même cap.
  // 0.11.3 : posée sur un mur (ZR< ZL> …), la chicane roulée ne se décale plus : elle MONTE ou DESCEND de `shift` × 5 niveaux le long du mur (mur gauche : vers la droite =
  // vers le bas, puisque le toit de la voiture pointe vers la droite ; mur droit : l'inverse).
  const sbendPiece = (type) => {
    const P = PIECES[type], m = P.mirror, size = P.size;
    const e = rot(h, -m * (size - 1) / 2, (size - 1) / 2);
    place(type, Math.round(x + 0.5 - e.x - size / 2), Math.round(z + 0.5 - e.z - size / 2), l, h);
    if (cur.o === 1 || cur.o === 2) {
      const d = rot(h, 0, -size);
      x += d.x; z += d.z;
      l += (cur.o === 1 ? -1 : 1) * m * P.shift * Math.round(CELL / LEVEL_H);
      return;
    }
    const d = rot(h, m * P.shift, -size);
    x += d.x; z += d.z;
  };

  for (let tok of script.trim().split(/\s+/)) {
    // 0.9.68 : « *n » en fin de jeton : style du portique (1 ligne au sol, 2 arche, 3 pylônes) d'un départ, d'une arrivée ou d'un checkpoint (ex. start*2, C*3).
    const gsm = /\*(\d{1,2})$/.exec(tok);
    if (gsm) tok = tok.slice(0, -gsm[0].length);
    // [id] : n'importe quelle pièce par son identifiant (ex. [dn1] [cro2] [tr01s] [cvd1]) ; le niveau suit la pente de la pièce.
    const gm = /^\[([A-Za-z0-9]+)\](-?\d*)(?:\.([a-z])(\d*))?([\^_#~=%<>(){}]*)$/.exec(tok);
    const m = gm ? [tok, '@' + gm[1], gm[2], gm[3], gm[4], gm[5]] : /^([A-Za-z]+)(-?\d*)(?:\.([a-z])(\d*))?([\^_#~=%<>(){}]*)$/.exec(tok);
    if (!m) throw new Error('Instruction invalide : ' + tok);
    let op = m[1];
    const n = m[2] ? parseInt(m[2], 10) : 1;
    cur = {
      s: '', p: 0, v: m[5].includes('^') ? 1 : 0, nb: m[5].includes('_') ? 1 : 0, tn: m[5].includes('#') ? 1 : 0, mv: m[5].includes('~') ? 1 : m[5].includes('=') ? 2 : m[5].includes('%') ? 3 : 0,
      o: m[5].includes('<') ? 1 : m[5].includes('>') ? 2 : m[5].includes('(') ? 3 : m[5].includes(')') ? 4 : m[5].includes('{') ? 5 : m[5].includes('}') ? 6 : 0,      // < : mur gauche, > : mur droit ; ( ) : incliné 45° gauche / droit ; { } : surplomb 135° gauche / droit
    };
    cur.mvTok = cur.mv ? ++moverTok : 0;
    if (gsm) cur.gs = +gsm[1];
    if (m[3]) {
      cur.s = SURF_CODE[m[3]];
      if (!cur.s) throw new Error('Revêtement inconnu : ' + tok);
      cur.p = m[4] ? parseInt(m[4], 10) : 0;
    }
    if (op === 'B') { op = 'S'; cur.s = 'boost'; }
    if (op === 'I') { op = 'S'; cur.s = 'ice'; }
    if (op[0] === '@') {
      const id = op.slice(1), P = PIECES[id];
      if (!P) throw new Error('Pièce inconnue : ' + id);
      for (let i = 0; i < n; i++) {
        const sg = P.mirror < 0 ? -1 : 1, rise = P.rise || 0;
        if (P.kind === 'sbend') sbendPiece(id);
        else if (P.kind === 'area' && P.size > 1) platePiece(id);
        else if (P.hw && P.size > 1) centered(id);
        else if (P.kind === 'arc' && P.size === 2) {
          const c = rot(h, 0.5 * sg, -0.5);
          place(id, Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
          const nx = rot(h, 2 * sg, -1);
          x += nx.x; z += nx.z; h = (h + (sg > 0 ? 1 : 3)) & 3;
        } else if (P.kind === 'arc') {
          place(id, x, z, l, h);
          h = (h + (sg > 0 ? 1 : 3)) & 3; adv(h);
        } else if (P.size === 2) straight2(id);
        else { place(id, x, z, l, h); adv(h); }
        l += rise;
      }
      continue;
    }
    const simple = { S: 'straight', C: 'checkpoint', P: 'platform', start: 'start', finish: 'finish' };
    if (simple[op]) {
      for (let i = 0; i < n; i++) { place(simple[op], x, z, l, h); adv(h); }
      continue;
    }
    switch (op) {
      case 'R':
        place('curve', x, z, l, h);
        h = (h + 1) & 3; adv(h);
        break;
      case 'L':
        place('curve', x, z, l, h + 1, true);
        h = (h + 3) & 3; adv(h);
        break;
      case 'RR': {
        const c = rot(h, 0.5, -0.5);
        place('bigcurve', Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2, -1);
        x += nx.x; z += nx.z; h = (h + 1) & 3;
        break;
      }
      case 'LL': {
        const r = (h + 1) & 3;
        const c = rot(r, -0.5, 0.5);
        place('bigcurve', Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, r, true);
        const nx = rot(r, -1, 2);
        x += nx.x; z += nx.z; h = (h + 3) & 3;
        break;
      }
      case 'O': bigPiece('loop', 1, 2, 0.5); break;
      case 'OL': bigPiece('loopL', -1, 2, 0.5); break;
      case 'OB': bigPiece('loopBig', 1, 3, 1); break;
      case 'OBL': bigPiece('loopBigL', -1, 3, 1); break;
      case 'OD': bigPiece('loopDouble', 1, 3, 1); break;
      case 'ODL': bigPiece('loopDoubleL', -1, 3, 1); break;
      // Vrille (2 cases de long) : TW de l'endroit vers l'envers, TWB (sens inverse) de l'envers vers l'endroit.
      case 'TW': twist2(false); break;
      case 'TWB': twist2(true); break;
      case 'QU': place('ramp90', x, z, l, h); adv(h); l += 2; break;
      case 'WA': for (let i = 0; i < n; i++) { place('wall', x, z, l, h); l += 1; } break;
      case 'CR': place('crest90', x, z, l, h); adv(h); l += 2; break;
      // Au plafond (^), une pente est retournée sous son niveau : elle descend dans son sens normal.
      case 'U': for (let i = 0; i < n; i++) { if (cur.v) { l += 1; place('slope', x, z, l, h + 2, true); } else { place('slope', x, z, l, h); l += 1; } adv(h); } break;
      case 'UU': if (cur.v) { l += 2; place('steep', x, z, l, h + 2, true); } else { place('steep', x, z, l, h); l += 2; } adv(h); break;
      case 'D': for (let i = 0; i < n; i++) { if (cur.v) { place('slope', x, z, l, h); l -= 1; } else { l -= 1; place('slope', x, z, l, h + 2, true); } adv(h); } break;
      case 'DD': if (cur.v) { place('steep', x, z, l, h); l -= 2; } else { l -= 2; place('steep', x, z, l, h + 2, true); } adv(h); break;
      case 'G': adv(h, n); break;
      // ---- v1.5
      case 'BR': {
        const c = rot(h, 0.5, -0.5);
        place('bank', Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2, -1);
        x += nx.x; z += nx.z; h = (h + 1) & 3;
        break;
      }
      case 'BL': {
        const r = (h + 1) & 3;
        const c = rot(r, -0.5, 0.5);
        place('bank', Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, r, true);
        const nx = rot(r, -1, 2);
        x += nx.x; z += nx.z; h = (h + 3) & 3;
        break;
      }
      case 'BRR': case 'BLL': {
        // Très grand virage relevé (3x3) : bloc de cases devant et sur le côté du virage.
        const sgn = op === 'BRR' ? 1 : -1;
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push([x + side.x * i + fwd.x * j, z + side.z * i + fwd.z * j]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (sgn > 0) place('bankBig', ax, az, l, h);
        else place('bankBig', ax, az, l, h + 1, true);
        x += fwd.x * 2 + side.x * 3; z += fwd.z * 2 + side.z * 3;
        h = (h + (sgn > 0 ? 1 : 3)) & 3;
        break;
      }
      // ---- Phase 2
      case 'HR': case 'HL': {
        const sgn = op === 'HR' ? 1 : -1;
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push([x + side.x * i + fwd.x * j, z + side.z * i + fwd.z * j]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (sgn > 0) place('hugecurve', ax, az, l, h); else place('hugecurve', ax, az, l, h + 1, true);
        x += fwd.x * 2 + side.x * 3; z += fwd.z * 2 + side.z * 3;
        h = (h + (sgn > 0 ? 1 : 3)) & 3;
        break;
      }
      // 0.9.67 : XR / XL virage géant plat (5×5, rayon 144 m)
      case 'XR': case 'XL': {
        const sgn = op === 'XR' ? 1 : -1;
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) cells.push([x + side.x * i + fwd.x * j, z + side.z * i + fwd.z * j]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (sgn > 0) place('giantcurve', ax, az, l, h); else place('giantcurve', ax, az, l, h + 1, true);
        x += fwd.x * 4 + side.x * 5; z += fwd.z * 4 + side.z * 5;
        h = (h + (sgn > 0 ? 1 : 3)) & 3;
        break;
      }
      // 0.11.4 : XBR / XBL virage géant RELEVÉ ; XUR / XUL n virage géant MONTANT, XDR / XDL n DESCENDANT (n : 0 = ½, 1, 2, 4 niveaux, comme CVR)
      case 'XBR': case 'XBL': case 'XUR': case 'XUL': case 'XDR': case 'XDL': {
        const sgn = op[2] === 'R' ? 1 : -1, kind = op[1];
        const fwd = rot(h, 0, -1), side = rot(h, sgn, 0);
        const cells = [];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) cells.push([x + side.x * i + fwd.x * j, z + side.z * i + fwd.z * j]);
        const ax = Math.min(...cells.map((c) => c[0])), az = Math.min(...cells.map((c) => c[1]));
        if (kind === 'B') { if (sgn > 0) place('bankGiant', ax, az, l, h); else place('bankGiant', ax, az, l, h + 1, true); }
        else {
          const k = ['05', '1', '2', '4'][n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3], r = k === '05' ? 0.5 : +k;
          place((kind === 'U' ? 'cvGiant' : 'cvdGiant') + (sgn > 0 ? '' : 'L') + k, ax, az, l, h);      // (niveau d'entrée ; la pièce monte ou descend de r)
          l += kind === 'U' ? r : -r;
        }
        x += fwd.x * 4 + side.x * 5; z += fwd.z * 4 + side.z * 5;
        h = (h + (sgn > 0 ? 1 : 3)) & 3;
        break;
      }
      // 0.9.72 : looping modulaire LPR / LPL n : Montée en L, n murs (1 par défaut, 0 possible), Sommet de looping (↱ / ↰ : on redescend une colonne à
      // droite / à gauche), n murs à la descente, Montée en L parcourue à l'envers ; on repart dans la colonne voisine, au niveau de départ, même cap.
      case 'LPR': case 'LPL': {
        const sg = op === 'LPR' ? 1 : -1, W = m[2] ? n : 1, l0 = l, f = DIRS[h], rt = DIRS[(h + (sg > 0 ? 1 : 3)) & 3];
        const c0 = [x, z], c1 = [x + f[0], z + f[1]], s0 = [x + rt[0], z + rt[1]], s1 = [s0[0] + f[0], s0[1] + f[1]], sb = [s0[0] - f[0], s0[1] - f[1]];
        place('ramp90', c0[0], c0[1], l0, h);
        for (let i = 0; i < W; i++) place('wall', c1[0], c1[1], l0 + 2 + i, h);
        const cells = [c0, c1, s0, s1];
        place(sg > 0 ? 'loopTop' : 'loopTopL', Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), l0 + 2 + W, h);
        for (let i = W - 1; i >= 0; i--) place('wall', sb[0], sb[1], l0 + 2 + i, h + 2, true);
        place('ramp90', s0[0], s0[1], l0, h + 2, true);
        x = s1[0]; z = s1[1]; l = l0;
        break;
      }
      // 0.9.72 : tube en virage TRR / TLL (2×2, rayon 48 m), entre des sections de tube (TI … TO).
      case 'TRR': case 'TLL': {
        const sg = op === 'TRR' ? 1 : -1, c = rot(h, 0.5 * sg, -0.5);
        place(sg > 0 ? 'tubeTurn' : 'tubeTurnL', Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2 * sg, -1);
        x += nx.x; z += nx.z; h = (h + (sg > 0 ? 1 : 3)) & 3;
        break;
      }
      // 0.9.71 : carrefours. JX croisement tout droit, JXR / JXL en tournant ; JT carrefour en T, la branche à droite (JTL : à gauche), tout droit ;
      // JTD / JTG : on prend la branche (à droite / à gauche) ; JR / JL : on arrive par la branche du T et on tourne à droite / à gauche.
      // Repasser par un carrefour déjà posé (circuit en 8) : le même jeton, au même endroit et au même niveau.
      case 'JX': junction('cross', h, 0); break;
      case 'JXR': junction('cross', h, 1); break;
      case 'JXL': junction('cross', h, -1); break;
      case 'JT': junction('tee', h, 0); break;
      case 'JTL': junction('tee', h + 2, 0); break;
      case 'JTD': junction('tee', h, 1); break;
      case 'JTG': junction('tee', h + 2, -1); break;
      case 'JR': junction('tee', h + 1, 1); break;
      case 'JL': junction('tee', h + 1, -1); break;
      // 0.9.70 : largeur de route : N route étroite (N3 : trois), NI rétrécissement (24 → 12 m), NO élargissement (12 → 24 m) ;
      // WI élargissement vers la route large (3×3, 24 → 56 m), W route large (3×3), WO retour à la largeur normale.
      case 'N': for (let i = 0; i < n; i++) { place('narrow', x, z, l, h); adv(h); } break;
      case 'NI': place('narrowIn', x, z, l, h); adv(h); break;
      case 'NO': place('narrowIn', x, z, l, h + 2, true); adv(h); break;
      case 'WI': centered('wideIn'); break;
      case 'W': for (let i = 0; i < n; i++) centered('wide'); break;
      case 'WO': centered('wideIn', true); break;
      // 0.9.68 : chicanes : ZR / ZL décalage d'une colonne à droite / à gauche, longueur 2 (défaut), 3 ou 4 cases (ZR3, ZL4…) ; ZZR / ZZL grand S (3×3, deux colonnes).
      case 'ZR': case 'ZL': {
        const len = n <= 2 ? 2 : n === 3 ? 3 : 4, base = len === 2 ? 'sbend' : len === 3 ? 'sbendLong' : 'sbendFast';
        sbendPiece(op === 'ZR' ? base : base + 'L');
        break;
      }
      case 'ZZR': sbendPiece('sbendWide'); break;
      case 'ZZL': sbendPiece('sbendWideL'); break;
      case 'UX': place('steep4', x, z, l, h); l += 4; adv(h); break;
      case 'DX': l -= 4; place('steep4', x, z, l, h + 2, true); adv(h); break;
      case 'CVR': case 'CVL': {
        const k = ['05', '1', '2', '4'][n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3];
        place(op === 'CVR' ? 'cv' + k : 'cvL' + k, x, z, l, h);
        l += k === '05' ? 0.5 : +k;
        h = (h + (op === 'CVR' ? 1 : 3)) & 3; adv(h);
        break;
      }
      case 'CBR': case 'CBL': {
        const k = ['05', '1', '2', '4'][n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3];
        const sg = op === 'CBR' ? 1 : -1;
        const c = rot(h, 0.5 * sg, -0.5);
        place(sg > 0 ? 'cvBig' + k : 'cvBigL' + k, Math.round(x + 0.5 + c.x - 1), Math.round(z + 0.5 + c.z - 1), l, h);
        const nx = rot(h, 2 * sg, -1);
        x += nx.x; z += nx.z; h = (h + (sg > 0 ? 1 : 3)) & 3;
        l += k === '05' ? 0.5 : +k;
        break;
      }
      case 'OT': bigPiece('loopTriple', 1, 4, 1.5); break;
      case 'OTL': bigPiece('loopTripleL', -1, 4, 1.5); break;
      case 'OBT': bigPiece('loopBigTriple', 1, 4, 1.5); break;
      case 'OBTL': bigPiece('loopBigTripleL', -1, 4, 1.5); break;
      case 'OBD': bigPiece('loopBigDouble', 1, 3, 1); break;
      case 'OBDL': bigPiece('loopBigDoubleL', -1, 3, 1); break;
      case 'TB': straight2('tube'); break;
      case 'TI': place('tubeIn', x, z, l, h); adv(h); break;
      case 'TM': for (let i = 0; i < n; i++) { place('tubeMid', x, z, l, h); adv(h); } break;
      case 'TO': place('tubeIn', x, z, l, h + 2, true); adv(h); break;
      case 'CK': straight2('cork'); break;
      case 'CKL': straight2('corkL'); break;
      case 'KR': place('cpCurve', x, z, l, h); h = (h + 1) & 3; adv(h); break;
      case 'KL': place('cpCurve', x, z, l, h + 1, true); h = (h + 3) & 3; adv(h); break;
      case 'GU': for (let i = 0; i < n; i++) { place('gentle', x, z, l, h); l += 0.5; adv(h); } break;
      case 'GD': for (let i = 0; i < n; i++) { l -= 0.5; place('gentle', x, z, l, h + 2, true); adv(h); } break;
      case 'GR': case 'GC': {
        const mid = Math.floor((n - 1) / 2);
        const rz = rot(h, 0, -mid);
        place(op === 'GR' ? 'ring' : 'cpRing', x + rz.x, z + rz.z, l, h, false, true, { s: '', p: 0, v: 0, nb: 0, tn: 0 });
        adv(h, n);
        break;
      }
      case 'Y': fork(n, 1, { ...cur }); break;
      case 'YL': fork(n, -1, { ...cur }); break;
      case 'SPL': splitOpen(1); break;
      case 'SPLL': splitOpen(-1); break;
      case 'ALT': splitAlt(false); break;
      case 'ALTP': splitAlt(true); break;
      case 'MRG': splitMerge(); break;
      case 'TSPL': teeOpen(1); break;
      case 'TSPLL': teeOpen(-1); break;
      case 'TALT': teeAlt(false); break;
      case 'TALTP': teeAlt(true); break;
      case 'TMRG': teeMerge(); break;
      case 'V': l += n; break;
      // 0.17.0 : LJR / LJL : la route reprend dans la colonne voisine (à droite / à gauche), même niveau, même cap, sans pièce entre les deux : la voie d'avant s'arrête
      // (un vide), on la quitte par-dessus la bordure, poussé par un ressort latéral (revêtement « spring »). Le chemin du pilote saute de colonne au même endroit.
      case 'LJR': case 'LJL': { const r = rot(h, op === 'LJR' ? 1 : -1, 0); x += Math.round(r.x); z += Math.round(r.z); break; }
      default: throw new Error('Instruction inconnue : ' + op);
    }
  }
  if (split) throw new Error(`${name} : bifurcation SPL sans MRG`);
  if (tsplit) throw new Error(`${name} : bifurcation en T (TSPL) sans TMRG`);
  for (const d of opts.decos || []) tr.addDeco(d, { exact: true });      // (circuit généré : valeurs exactes, voir track/edit.js, normalizeDeco)
  tr.path = path;
  tr.turtle = { x, z, h, l };   // position finale (sert à refermer les circuits à tours)
  return tr;
}

// Points (monde) d'une branche de bifurcation : 0 = tout droit, 1 = déportée.
function forkPath(tile, branch, reverse) {
  const P = PIECES[tile.t];
  const half = P.size * (CELL / 2);
  const y = tile.l * LEVEL_H + 0.4;
  const out = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const lx = forkBranchX(P, t, branch), lz = half - 2 * half * t;
    const w = { x: 0, z: 0 };
    rotVec(tile.r, lx, lz, w);
    const cx = tile.x * CELL + half, cz = tile.z * CELL + half;
    out.push([w.x + cx, y, w.z + cz, 0]);
  }
  return reverse ? out.reverse() : out;
}
