// Bots du multijoueur (0.32.0) : des voitures pilotées par le pilote automatique du jeu, pour avoir de la concurrence même à deux (ou seul).
//
// Principe : un bot n'est PAS un joueur réseau. C'est une seconde simulation, déterministe (GhostRunner avec bot: true, comme le fantôme de médaille), que CHAQUE
// joueur calcule chez lui à partir des mêmes données : le circuit, la place du bot sur la grille et son rythme. La physique est déterministe (c'est elle que le serveur
// rejoue pour vérifier les records) : tous les joueurs voient donc le même bot au même endroit, au décalage du départ commun près, sans aucun paquet envoyé.
// L'hôte n'annonce que la LISTE des bots (identifiant, nom, niveau), dans le championnat ; chacun note l'arrivée d'un bot quand SA simulation la franchit, et la clôture
// de manche de l'hôte (rend) fait foi pour tous, comme pour les joueurs.
//
// Limites : un bot ne pousse personne (il traverse les voitures, comme un fantôme) ; il ne court que sur les circuits intégrés (ils ont une ligne centrale à suivre).
// Module pur (testé sous Node) : ni réseau, ni rendu.
import { GHOST_PACES, GHOST_PACE_ORDER } from '../ghostPaces.js';
import { PACE_MIN, PACE_MAX } from '../pace.js';
import { PIECES, toLocal, sampleLocal } from '../pieces.js';
import { CELL, ROAD_HALF } from '../constants.js';
import { hypot2 } from '../dmath.js';

export const MAX_BOTS = 7;
export const BOT_LEVELS = ['bronze', 'argent', 'or', 'cristal'];                  // du plus facile au plus dur (les médailles de la carrière)
export const BOT_LEVEL_CHOICES = ['bronze', 'argent', 'or', 'cristal', 'mix'];    // « mix » : des niveaux variés, du plus fort au plus faible
export const BOT_LEVEL_LABELS = { bronze: 'Débutants (bronze)', argent: 'Bons (argent)', or: 'Rapides (or)', cristal: 'Redoutables (cristal)', mix: 'Mélangés' };
// Rythme du pilote quand le circuit n'est pas dans la table calibrée (js/ghostPaces.js) : la médiane des rythmes de la table, à peu près.
export const DEFAULT_PACES = { bronze: 0.56, argent: 0.74, or: 1, cristal: 1.07 };
export const BOT_NAMES = ['Turbo', 'Comète', 'Origami', 'Zéphyr', 'Piston', 'Néon', 'Boulon', 'Éclair', 'Rafale', 'Pixel', 'Mistral', 'Nova'];
export const BOT_COLORS = ['#9aa4b8', '#c9a3ff', '#ffb38a', '#9be7c4', '#f5e07a', '#8ad8ff', '#ff9fb6'];
const BOT_RE = /^bot:[1-7]$/;

export const isBotId = (id) => typeof id === 'string' && BOT_RE.test(id);
// Nom affiché d'un bot : toujours précédé du robot, pour qu'on ne le prenne jamais pour un joueur.
export const botLabel = (name) => '🤖 ' + String(name || 'Bot').slice(0, 16);

// La liste des bots d'une partie : n bots (0 à MAX_BOTS), au niveau voulu. Les noms sont tirés sans doublon. random : () => [0, 1[.
export function makeBots(n, level = 'or', random = Math.random) {
  const k = Math.max(0, Math.min(MAX_BOTS, n | 0));
  const names = BOT_NAMES.slice();
  const out = [];
  for (let i = 0; i < k; i++) {
    const name = names.splice(Math.floor(random() * names.length), 1)[0] || 'Bot';
    // Mélangés : du plus fort au plus faible, en boucle (cristal, or, argent, bronze, cristal…).
    const lv = level === 'mix' ? BOT_LEVELS[BOT_LEVELS.length - 1 - (i % BOT_LEVELS.length)] : BOT_LEVELS.includes(level) ? level : 'or';
    out.push({ id: 'bot:' + (i + 1), name, level: lv });
  }
  return out;
}

// Une liste de bots reçue (championnat de l'hôte) : validée et bornée ; [] si elle est absente ou invalide.
export function cleanBots(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const b of list.slice(0, MAX_BOTS)) {
    if (!b || typeof b !== 'object' || !isBotId(b.id) || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push({ id: b.id, name: String(b.name || 'Bot').replace(/[\u0000-\u001f<>]/g, '').slice(0, 16) || 'Bot', level: BOT_LEVELS.includes(b.level) ? b.level : 'or' });
  }
  return out;
}

// Rythme du pilote automatique d'un bot (js/pace.js) sur ce circuit : celui qui fait tourner le fantôme au seuil de sa médaille quand le circuit est dans la table
// calibrée, sinon un rythme moyen. rank : le rang du bot parmi ceux du même niveau (0, 1, 2…) : chacun roule un peu moins vite que le précédent (1,5 % de moins),
// pour que deux bots du même niveau ne roulent pas l'un dans l'autre jusqu'à l'arrivée.
export function botPace(trackId, level, rank = 0, table = GHOST_PACES) {
  const lv = BOT_LEVELS.includes(level) ? level : 'or';
  const m = /^b-([a-z0-9]+)-([a-z0-9]+)$/.exec(String(trackId || ''));
  const e = m && Object.hasOwn(table, m[1]) && table[m[1]].h === m[2] ? table[m[1]] : null;
  const base = e ? e.p[GHOST_PACE_ORDER.indexOf(lv)] : DEFAULT_PACES[lv];
  const p = (Number.isFinite(base) && base > 0 ? base : DEFAULT_PACES[lv]) * (1 - 0.015 * Math.max(0, rank | 0));
  return Math.max(PACE_MIN, Math.min(PACE_MAX, Math.round(p * 1e4) / 1e4));
}

// Pilotage propre à chaque bot (0.34.0) : sans lui, tous visaient la ligne centrale : partis de leurs colonnes, ils s'y rejoignaient et roulaient les uns DANS les autres.
// Chacun a maintenant un COULOIR (décalage latéral qui part de sa colonne sur la grille puis ondule autour de sa propre ligne) et un STYLE (regard plus ou moins loin,
// volant plus ou moins vif, freinage plus ou moins tardif). Tout dépend du numéro du bot et de sa place : les mêmes chez tous les joueurs (simulation déterministe).
const LANES = [-2.4, 2.4, -4.4, 4.4, 0, -1.2, 1.2];                      // m : la ligne de chaque bot (bot:1 à bot:7), sur une route de 24 m ; l'évitement (autopilot.js) fait le reste
export const GRID_GAP = 5.5;                                             // (net/progress.js : gridSpawn, écart entre colonnes)
export function botDriver(id, slot = null, count = 0) {
  const n = Math.max(1, Math.min(MAX_BOTS, +String(id).slice(4) || 1));
  const cols = Math.max(1, Math.min(4, count | 0));
  const base = slot == null || !count ? 0 : ((slot % cols) - (cols - 1) / 2) * GRID_GAP;
  const h = (k) => ((n * 7919 + k * 104729) % 1000) / 1000;              // tirage fixe par bot (0 à 1)
  return {
    // Sur la grille, la ligne suit la colonne de départ (gauche reste à gauche : personne ne coupe la route des autres en s'y rendant), à ± 0,6 m près ; sans grille
    // (course libre), la ligne du numéro du bot.
    lane: { base, to: slot == null || !count ? LANES[n - 1] : Math.max(-4.6, Math.min(4.6, base * 0.4 + (h(9) - 0.5) * 1.2)), start: 160 + 60 * h(1), amp: 0.4 + 0.6 * h(2), len: 140 + 160 * h(3), phase: 6.283 * h(4) },
    lookK: 0.35 * (0.88 + 0.26 * h(5)),                                  // regarde plus ou moins loin devant
    steerGain: 3.6 * (0.9 + 0.2 * h(6)),                                 // volant plus ou moins vif
    yawDamp: 0.25 * (0.85 + 0.3 * h(7)),
    brakeDecel: 10 * (0.9 + 0.22 * h(8)),                                // freine plus ou moins tard
    launch: Math.round((0.1 + 0.4 * h(10)) * 120),                       // réagit au « GO » en 0,1 à 0,5 s
  };
}

// Les bots d'une manche, dans l'ordre de la grille : [{ id, name, level, slot, rank, pace, color, driver }]. roster : la grille de la manche (joueurs et bots), bots : la
// liste du championnat. Seuls les bots présents sur la grille sont rendus. grid : faux en course libre (pas de grille : tous partent du départ).
export function botsOnGrid(roster, bots, trackId, grid = true) {
  const byId = new Map(cleanBots(bots).map((b) => [b.id, b]));
  const ranks = new Map();
  const out = [];
  roster.forEach((id, slot) => {
    const b = byId.get(id);
    if (!b) return;
    const rank = ranks.get(b.level) || 0;
    ranks.set(b.level, rank + 1);
    out.push({ ...b, slot, rank, pace: botPace(trackId, b.level, rank), color: BOT_COLORS[(+b.id.slice(4) - 1) % BOT_COLORS.length], driver: botDriver(b.id, grid ? slot : null, grid ? roster.length : 0) });
  });
  return out;
}

// Place latérale de la route en chaque point du tracé (0.34.0) : { left, right } (m, ≥ 0) : jusqu'où un bot peut s'écarter de la ligne centrale de chaque côté en restant
// sur une chaussée NORMALE, à ROOM_MARGIN m du bord (|d| − ROAD_HALF est la distance au bord, toutes largeurs de route comprises : pieces.js). Rien sur un ruban (mur,
// looping, tube), sur un revêtement spécial (glace, eau, aimant, accélérateur…), l'arrivée ni un croisement (le pilote y passe au centre, là où les
// circuits sont réglés : avec un couloir, un bot manquait un checkpoint près d'un croisement et faisait demi-tour), ni au-dessus du vide.
// Calculée une fois par circuit (gardée avec lui). Déterministe : la même chez tous les joueurs.
const ROOM_MARGIN = 2.6, ROOM_STEPS = [1.5, 3, 4.5, 6, 7.5, 8.5];    // (8,5 m : les colonnes extérieures de la grille, à ± 8,25 m, tiennent)
const LANE_SURF_OK = new Set(['boost']);                                // revêtement qui couvre toute la case sans rien demander de précis : un couloir y passe
const roomCache = new WeakMap();
export function laneRoom(track) {
  const path = track && track.path;
  if (!path || path.length < 3) return null;
  if (roomCache.has(track)) return roomCache.get(track);
  const n = path.length, left = new Float32Array(n), right = new Float32Array(n), L = {}, S = {};
  const onRoad = (x, y, z) => {
    for (const t of track.tilesAt(Math.floor(x / CELL), Math.floor(z / CELL))) {
      if (!PIECES[t.t]) continue;
      toLocal(t, x, z, L); sampleLocal(t, L.lx, L.lz, S);
      if (!S.inFootprint || Math.abs(S.h - y) > 3) continue;
      if ((t.s && !LANE_SURF_OK.has(t.s)) || t.mv || t.t === 'cross' || PIECES[t.t].special === 'finish' || PIECES[t.t].kind === 'ribbon') return false;      // (t.mv : pièce mobile ; ruban : tube, mur…)      // revêtement spécial, arrivée, croisement : au centre (la grille, elle, est sur la case de départ)
      return Math.abs(S.d) <= ROAD_HALF - ROOM_MARGIN;
    }
    return false;
  };
  for (let i = 0; i < n; i++) {
    const q = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    const ex = b[0] - a[0], ez = b[2] - a[2], el = hypot2(ex, ez);      // (dmath : le même nombre sur toutes les machines)
    if (q[3] === 1 || el < 0.1 || !onRoad(q[0], q[1], q[2])) continue;
    const rx = -ez / el, rz = ex / el;
    for (const [side, arr] of [[1, right], [-1, left]]) {
      let room = 0;
      for (const off of ROOM_STEPS) { if (onRoad(q[0] + rx * off * side, q[1], q[2] + rz * off * side)) room = off; else break; }
      arr[i] = room;
    }
  }
  // Les points du tracé avant la case de départ (derrière la ligne, hors de toute pièce) prennent la place de la première case : sinon l'adoucissement du pilote
  // (autopilot.js) écrasait la place de la grille, et tous les bots étaient aspirés vers le centre dès le départ.
  // Circuit à obstacles ou à pièces mobiles (l'Atelier) : le pilote y est réglé au centre, un couloir décalé les percute : 1,5 m au plus.
  const obst = track.obstacles && track.obstacles.length;
  if (obst) for (let i = 0; i < n; i++) { left[i] = Math.min(left[i], 1.5); right[i] = Math.min(right[i], 1.5); }
  const first = right.findIndex((v, i) => v > 0 || left[i] > 0);
  for (let i = 0; i < first; i++) { left[i] = left[first]; right[i] = right[first]; }
  const out = { left, right };
  roomCache.set(track, out);
  return out;
}
