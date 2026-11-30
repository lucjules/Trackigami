// Écarts en secondes du classement en direct d'une manche (0.32.0) : « +1,8 s » plutôt qu'un pourcentage d'avancement.
//
// Méthode des retransmissions : l'écart de B derrière A, c'est le temps écoulé depuis que A est passé à l'endroit où B se trouve maintenant. On garde donc, pour chaque
// voiture, l'instant où elle a atteint chaque avancement (0 à 1, net/progress.js). Un retour au checkpoint fait reculer l'avancement : l'historique n'est pas réécrit
// (on attend que la voiture repasse son meilleur avancement). Les arrivés se comparent par leur temps exact. Module pur (testé sous Node).
const MAX_SAMPLES = 4000;

export class GapTracker {
  constructor() { this.h = new Map(); }        // id → [[avancement, instant ms]…], avancements croissants

  // Avancement d'une voiture à l'instant t (ms).
  note(id, prog, t) {
    if (!Number.isFinite(prog) || !Number.isFinite(t)) return;
    let a = this.h.get(id);
    if (!a) { a = []; this.h.set(id, a); }
    const last = a[a.length - 1];
    if (last && prog <= last[0] + 1e-5) return;
    a.push([prog, t]);
    if (a.length > MAX_SAMPLES) a.splice(0, a.length - MAX_SAMPLES);
  }

  // Instant (ms) où la voiture `id` a atteint l'avancement prog (interpolé entre deux relevés) ; null si elle ne l'a pas encore atteint.
  timeAt(id, prog) {
    const a = this.h.get(id);
    if (!a || !a.length || a[a.length - 1][0] < prog) return null;
    if (a[0][0] >= prog) return a[0][1];
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m][0] < prog) lo = m; else hi = m; }
    const [p0, t0] = a[lo], [p1, t1] = a[hi];
    return t0 + (t1 - t0) * ((prog - p0) / ((p1 - p0) || 1));
  }

  // Écart (s) d'une voiture qui est à l'avancement prog, à l'instant now, derrière la voiture `ahead`. null : inconnu (ahead n'y est pas encore passé).
  gap(ahead, prog, now) {
    const t = this.timeAt(ahead, prog);
    return t == null ? null : Math.max(0, (now - t) / 1000);
  }

  reset() { this.h.clear(); }
}

// Écart de chaque entrée d'un classement en direct (championship.js : liveOrder) au premier, en secondes : 0 pour le premier, null si inconnu.
// order : [{ id, prog, finished (pas de course ou null) }] ; deux arrivés : la différence de leurs temps.
export function leaderGaps(order, tracker, now, stepsPerS = 120) {
  const lead = order[0];
  if (!lead) return [];
  return order.map((e, i) => {
    if (i === 0) return 0;
    if (e.finished != null) return lead.finished != null ? Math.max(0, (e.finished - lead.finished) / stepsPerS) : null;
    return tracker.gap(lead.id, e.prog, now);
  });
}

// « +1,8 s », « +1:02,4 » ; '' si inconnu.
export function fmtGap(s, decimalSep = ',') {
  if (s == null || !Number.isFinite(s)) return '';
  if (s < 60) return '+' + s.toFixed(1).replace('.', decimalSep) + ' s';
  const m = Math.floor(s / 60), r = s - m * 60;
  return '+' + m + ':' + (r < 10 ? '0' : '') + r.toFixed(1).replace('.', decimalSep);
}
