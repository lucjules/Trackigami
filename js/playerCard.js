// Fiche publique d'un joueur (COMPLETE-023) : le client de la fonction player_card (supabase/etape24-fiche-joueur.sql) et la remise en forme de sa réponse.
//   - DONNÉES PUBLIQUES seulement : pseudo, titre, date d'inscription, nombre d'abonnés, circuits publiés, temps sur les circuits officiels (d'où les médailles), records notables.
//     Le serveur ne renvoie jamais de commandes, de fantôme, d'ami ni de compte ; ce module, par défense, ne garde de la réponse que ces champs, bornés et assainis.
//   - Lecture publique : aucune session créée pour la lire (TECH-031 : online.readRpc, voir PUBLIC_RPC) ; sans l'étape SQL 24, `PlayerCardMissing` (l'écran le dit).
//   - Les médailles se calculent ICI, avec les barèmes des circuits du jeu (aucun barème n'est en base) : même règle que la carrière (medalFor, js/medals.js).
//   - Aucun effet sur la course, le classement ni la physique : une simple lecture.
import { online } from './online.js';
import { PHYS_VER } from './version.js';
import { MEDALS, medalFor } from './medals.js';
import { titleLabel } from './rewards.js';

export const CARD_LIMITS = { tracks: 24, official: 120, records: 10, name: 20 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[A-Za-z0-9._~-]{1,80}$/;

export class PlayerCardMissing extends Error {
  constructor(message = 'Le serveur n’est pas encore à jour pour la fiche des joueurs.') { super(message); this.name = 'PlayerCardMissing'; }
}

const num = (v) => (Number.isFinite(+v) ? +v : null);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

// La réponse brute du serveur → la fiche, ou null (joueur inconnu / réponse inutilisable). Tout est borné : une réponse trop grosse est tronquée, jamais affichée en entier.
export function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !UUID.test(String(raw.id || ''))) return null;
  const since = new Date(raw.since);
  return {
    id: String(raw.id).toLowerCase(),
    name: text(raw.name, CARD_LIMITS.name) || '—',
    title: titleLabel(typeof raw.title === 'string' ? raw.title : '') ? raw.title : '',
    since: Number.isFinite(since.getTime()) ? since.toISOString() : null,
    followers: Math.max(0, Math.floor(num(raw.followers) || 0)),
    tracks: arr(raw.tracks, CARD_LIMITS.tracks).filter((t) => t && UUID.test(String(t.id || ''))).map((t) => ({
      id: String(t.id).toLowerCase(), name: text(t.name, 40), decor: text(t.decor, 20), likes: Math.max(0, Math.floor(num(t.likes) || 0)), plays: Math.max(0, Math.floor(num(t.plays) || 0)),
      at: text(t.created_at, 40),
    })),
    official: arr(raw.official, CARD_LIMITS.official).filter((o) => o && KEY.test(String(o.key || '')) && num(o.time) > 0).map((o) => ({ key: String(o.key), time: +o.time })),
    records: arr(raw.records, CARD_LIMITS.records).filter((r) => r && KEY.test(String(r.key || '')) && num(r.time) > 0 && num(r.place) >= 1).map((r) => ({
      key: String(r.key), name: text(r.name, 60), time: +r.time, place: Math.floor(+r.place), at: text(r.at, 40),
    })),
  };
}

// Les médailles de la fiche : { cristal, or, argent, bronze, played, total }. builtins : [{ key, def: { medals } }] (les circuits du jeu, dans l'ordre de la carrière).
// Un temps sur un circuit que le jeu ne connaît plus (clé d'une autre version du circuit) ne compte pas : « played » compte les circuits actuels courus.
export function cardMedals(official, builtins) {
  const out = { total: (builtins || []).length, played: 0 };
  for (const m of MEDALS) out[m.id] = 0;
  const by = new Map((builtins || []).map((b) => [b.key, b]));
  const seen = new Set();
  for (const o of official || []) {
    const b = by.get(o.key);
    if (!b || seen.has(o.key)) continue;
    seen.add(o.key); out.played++;
    const m = medalFor(o.time, b.def && b.def.medals);
    if (m) out[m.id]++;
  }
  return out;
}

const isMissing = (e) => !!e && (e.code === 'no-schema' || e.code === 'no-sql-step' || (e.code === 'http' && (e.status === 404 || /player_card/.test(e.message || ''))));

// Charge la fiche d'un joueur (identifiant). null : joueur inconnu. PlayerCardMissing : l'étape SQL 24 n'est pas appliquée. Les autres erreurs (réseau) remontent telles quelles.
export async function loadPlayerCard(id, physVer = PHYS_VER) {
  if (!UUID.test(String(id || ''))) return null;
  let raw;
  try { raw = await online.readRpc('player_card', { pid: String(id).toLowerCase(), pv: physVer | 0 }); }
  catch (e) { if (isMissing(e)) throw new PlayerCardMissing(); throw e; }
  return normalizeCard(raw);
}
