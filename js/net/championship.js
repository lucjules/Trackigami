// Championnat multijoueur (« manche ») : plusieurs circuits à la suite, des points par place, un classement général. Logique pure, sans réseau ni rendu :
// le salon (room.js) y range les résultats ; chaque joueur reçoit les mêmes temps, donc calcule le même classement.
//
// Barème (comme en Formule 1, 8 places) : 10, 8, 6, 5, 4, 3, 2, 1 ; pas de point pour qui n'a pas fini la manche (abandon, déconnexion, temps écoulé).
// Classement général (TECH-085) : seulement les joueurs qui ont été sur la grille d'au moins une manche (un membre qui n'a jamais couru n'y figure pas).
// Égalités : plus de victoires, puis meilleure MOYENNE des places (une manche sans arrivée compte comme la place après le dernier de cette manche), puis
// ordre alphabétique de l'identifiant (stable chez tous). La moyenne, et non la somme : la somme avantageait celui qui avait joué moins de manches.

import { cleanBots } from './bots.js';

export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
// Délai laissé aux autres après la première arrivée d'une manche (réglage de l'hôte, 0.32.0) : de 10 s à 2 min, 30 s par défaut.
export const GRACE_MIN_MS = 10000, GRACE_MAX_MS = 120000, GRACE_DEFAULT_MS = 30000;
export const cleanGrace = (ms) => (Number.isFinite(+ms) && +ms > 0 ? Math.max(GRACE_MIN_MS, Math.min(GRACE_MAX_MS, Math.round(+ms))) : GRACE_DEFAULT_MS);
export const MAX_ROUNDS = 10;
export const pointsFor = (position) => POINTS[position] || 0;      // position : 0 pour le premier

// Sélections de circuits proposées à l'hôte. builtins : [{ key, def: { name, difficulty, decor } }] (circuits intégrés).
export const POOLS = { all: 'Tous les circuits', easy: 'Faciles (★ à ★★)', medium: 'Moyens (★★★)', hard: 'Difficiles (★★★★ et plus)', theme: 'Un thème au hasard' };
export function poolFor(builtins, kind, { rounds = 3, random = Math.random } = {}) {
  let list = builtins.map((b) => ({ key: b.key, name: b.def.name, difficulty: b.def.difficulty, decor: b.def.decor }));
  if (kind === 'easy') list = list.filter((x) => x.difficulty <= 2);
  else if (kind === 'medium') list = list.filter((x) => x.difficulty === 3);
  else if (kind === 'hard') list = list.filter((x) => x.difficulty >= 4);
  else if (kind === 'theme') {
    const by = new Map();
    for (const x of list) (by.get(x.decor) || by.set(x.decor, []).get(x.decor)).push(x);
    const ok = [...by.values()].filter((v) => v.length >= rounds);
    if (ok.length) list = ok[Math.floor(random() * ok.length)];
  }
  return list;
}

// Choix des circuits d'un championnat : `rounds` circuits DIFFÉRENTS tirés dans `pool` ([{ key, name, difficulty }]), rangés du plus facile au plus dur
// (une montée en puissance). chapter : ne tirer que dans un chapitre de la carrière (pool déjà filtré par l'appelant). random : () => [0, 1[.
export function buildPlaylist(pool, { rounds = 3, random = Math.random } = {}) {
  const n = Math.max(1, Math.min(MAX_ROUNDS, rounds | 0, pool.length));
  const bag = pool.map((p, i) => ({ ...p, i }));
  const picked = [];
  while (picked.length < n && bag.length) picked.push(...bag.splice(Math.floor(random() * bag.length), 1));
  picked.sort((a, b) => (a.difficulty || 0) - (b.difficulty || 0) || a.i - b.i);
  return picked.map(({ key, name, sig }) => ({ id: key, name: name || '', sig: sig || '' }));
}

export class Championship {
  // rounds : [{ id, name, sig }] ; collisions : les voitures se poussent-elles ? bots : [{ id: 'bot:N', name, level }] (net/bots.js) ; grace : délai (ms) laissé
  // aux autres après la première arrivée.
  constructor({ id = '', rounds = [], collisions = false, bots = [], grace = GRACE_DEFAULT_MS } = {}) {
    this.bots = cleanBots(bots);
    this.grace = cleanGrace(grace);
    this.id = String(id).slice(0, 40);
    this.rounds = rounds.slice(0, MAX_ROUNDS).map((r) => ({ id: String(r.id).slice(0, 60), name: String(r.name || '').slice(0, 40), sig: String(r.sig || '').slice(0, 40) }));
    this.collisions = !!collisions;
    this.results = [];                  // une entrée par manche terminée : { n, order: [ids], times: { id: pas | null }, points: { id: points } }
    this.names = new Map();
  }

  get total() { return this.rounds.length; }
  get played() { return this.results.length; }
  get finished() { return this.results.length >= this.rounds.length; }
  get nextRound() { return this.finished ? null : this.rounds[this.results.length]; }

  setName(id, name) { this.names.set(id, String(name || '?').slice(0, 20)); }

  // Range une manche. times : { id: pas de course | null } pour chaque participant (roster : ses identifiants). Ne fait rien si cette manche est déjà rangée
  // ou n'est pas la suivante (un message qui arrive deux fois, ou dans le désordre, ne fausse rien).
  scoreRound(n, times, roster = Object.keys(times)) {
    if (n !== this.results.length || n >= this.rounds.length) return null;
    const r = this._score(n, times, roster);
    this.results.push(r);
    return r;
  }

  _score(n, times, roster) {
    const ids = [...new Set(roster)].filter((id) => typeof id === 'string').slice(0, 16);
    const t = (id) => { const v = times[id]; return Number.isFinite(v) && v > 0 ? v : null; };
    const finishers = ids.filter((id) => t(id) != null).sort((a, b) => t(a) - t(b) || (a < b ? -1 : 1));
    const dnf = ids.filter((id) => t(id) == null).sort();
    const order = [...finishers, ...dnf];
    const points = {}, cleanTimes = {};
    order.forEach((id, i) => { points[id] = i < finishers.length ? pointsFor(i) : 0; cleanTimes[id] = t(id); });
    return { n, order, times: cleanTimes, points };
  }

  // Résultats versionnés (TECH-048) : une manche déjà rangée ne fait que s'ENRICHIR. On réunit les joueurs et les arrivées connues ; un temps déjà connu
  // n'est jamais remplacé (chaque joueur annonce le sien une seule fois) : un second résultat plus pauvre n'écrase rien, un plus riche complète, et deux
  // joueurs qui s'échangent leurs résultats finissent avec le même. La manche suivante (n = played) est rangée normalement. Renvoie vrai si elle a changé.
  mergeRound(n, times, roster = Object.keys(times)) {
    if (n === this.results.length) return !!this.scoreRound(n, times, roster);
    const r = this.results[n];
    if (!r || !times || typeof times !== 'object') return false;
    const ids = [...new Set([...r.order, ...roster.filter((id) => typeof id === 'string')])].slice(0, 16);
    const merged = {};
    let changed = ids.length !== r.order.length;
    for (const id of ids) {
      const mine = r.times[id] != null ? r.times[id] : null, v = times[id], theirs = Number.isFinite(v) && v > 0 ? v : null;
      merged[id] = mine != null ? mine : theirs;
      if (mine == null && theirs != null) changed = true;
    }
    if (changed) this.results[n] = this._score(n, merged, ids);
    return changed;
  }

  // Ai-je, pour une manche rangée, une arrivée (ou un joueur) que `other` (un résultat de la même manche) n'a pas ?
  static richer(mine, other) {
    if (!mine) return false;
    if (!other) return true;
    return mine.order.some((id) => !other.order.includes(id) || (mine.times[id] != null && other.times[id] == null));
  }

  // Classement général : [{ id, name, points, wins, places, rounds, avg }] du premier au dernier (places : somme ; avg : moyenne des places).
  standings() {
    const rows = new Map();
    const row = (id) => rows.get(id) || rows.set(id, { id, name: this.names.get(id) || '?', points: 0, wins: 0, places: 0, rounds: 0, avg: 0 }).get(id);
    for (const r of this.results) {
      r.order.forEach((id, i) => {
        const x = row(id);
        x.points += r.points[id] || 0; x.rounds++;
        x.places += r.times[id] != null ? i + 1 : r.order.length + 1;        // pas fini : pire que le dernier
        if (i === 0 && r.times[id] != null) x.wins++;
      });
    }
    for (const x of rows.values()) x.avg = x.rounds ? x.places / x.rounds : 0;
    return [...rows.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.avg - b.avg || (a.id < b.id ? -1 : 1));
  }

  // Version compacte pour un arrivant en cours de championnat.
  isBot(id) { return this.bots.some((b) => b.id === id); }

  toJSON() { return { id: this.id, rounds: this.rounds, collisions: this.collisions, bots: this.bots, grace: this.grace, results: this.results, names: Object.fromEntries(this.names) }; }
  static from(d) {
    const c = new Championship({ id: d && d.id, rounds: (d && d.rounds) || [], collisions: d && d.collisions, bots: d && d.bots, grace: d && d.grace });
    if (d && d.names && typeof d.names === 'object') for (const [id, n] of Object.entries(d.names).slice(0, 16)) c.setName(String(id).slice(0, 60), n);
    for (const r of (d && Array.isArray(d.results) ? d.results : []).slice(0, c.rounds.length)) c.scoreRound(r.n, r.times || {}, r.order || Object.keys(r.times || {}));
    return c;
  }
}

// Classement EN DIRECT d'une manche. entries : [{ id, name, finished (pas de course ou null), prog (0 à 1) }] ; les arrivés d'abord (par temps), puis par progression décroissante.
export function liveOrder(entries) {
  const key = (e) => (e.finished != null && e.finished > 0 ? [0, e.finished] : [1, -(Number.isFinite(e.prog) ? e.prog : 0)]);
  return [...entries].sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || (a.id < b.id ? -1 : 1); });
}
