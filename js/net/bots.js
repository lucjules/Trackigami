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

// Les bots d'une manche, dans l'ordre de la grille : [{ id, name, level, slot, rank, pace, color }]. roster : la grille de la manche (joueurs et bots), bots : la liste
// du championnat. Seuls les bots présents sur la grille sont rendus.
export function botsOnGrid(roster, bots, trackId) {
  const byId = new Map(cleanBots(bots).map((b) => [b.id, b]));
  const ranks = new Map();
  const out = [];
  roster.forEach((id, slot) => {
    const b = byId.get(id);
    if (!b) return;
    const rank = ranks.get(b.level) || 0;
    ranks.set(b.level, rank + 1);
    out.push({ ...b, slot, rank, pace: botPace(trackId, b.level, rank), color: BOT_COLORS[(+b.id.slice(4) - 1) % BOT_COLORS.length] });
  });
  return out;
}
