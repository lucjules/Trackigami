// Pilote automatique simple qui suit la ligne centrale d'un circuit scripté.
// Utilisé pour la démo du menu et pour valider les circuits (tools/sim.mjs).
import { CAR, steerLimitSpeed } from './physics/specs.js';
import { rolledRibbon, isSideTile } from './pieces.js';
import { dasin, datan, datan2, dcos, dexp, dpow, dsin, hypot2, hypot3 } from './dmath.js';

const AIR_NONE = 0, AIR_BRAKE = 1, AIR_GAS = 2, AIR_DAMP = 3;      // (AIR_DAMP, 0.12.3 : frein + gaz = aérofrein sans bascule)

export class Autopilot {
  constructor(path, opts = {}) {
    this.path = path;
    this.idx = 0;
    this.latLimit = opts.latLimit ?? CAR.latGrip * 0.62;     // 0.9.11 : la voiture est à l'avant limité (frontShare 0,42) : l'adhérence réellement utilisable est ~0,79 × latGrip
    this.brakeDecel = opts.brakeDecel ?? 10;   // 0.9.12 : 20 -> 10 : le moteur est 2× plus vif et la gravité plus faible (descentes qui décollent) : le pilote anticipe ses freinages
    this.vCap = opts.vCap ?? (path.pilot && path.pilot.vCap) ?? 52;     // 0.9.4 : le moteur monte bien plus haut, mais le pilote reste prudent (glace, murs punitifs, sauts calés pour ~190 km/h)
    // PHYS_VER 36 : le braquage permis diminue avec la vitesse (loi mesurée) : un virage serré se prend aussi sous la vitesse où l'angle suffit
    // encore (avec une marge pour les corrections de trajectoire).
    this.steerMargin = opts.steerMargin ?? 0.85;
    this.envGrip = 1;
    this.K = CAR;
    this.yawDamp = opts.yawDamp ?? 0.25;
    this.lookK = opts.lookK ?? 0.35;
    this.steerGain = opts.steerGain ?? 3.6;
    // (0.34.0) Couloir latéral (bots du multijoueur, net/bots.js) : { base, to, start, amp, len, phase } en m. Le pilote vise un point décalé de la ligne centrale :
    // il part de sa colonne sur la grille (base), rejoint son couloir (to) en `start` m, qui ondule (amp, sur `len` m). Revenu au centre avant et après un ruban
    // (mur, looping, tube : il faut y entrer aligné) et resserré dans les virages serrés. Absent : la ligne centrale, comme avant (fantômes de médaille, vérification).
    this.lane = opts.lane || null;
    this.laneRoomRaw = opts.laneRoom || null;
    // (0.34.0) Circulation : les autres bots, au même pas (posé par l'appelant avant chaque pas : race/net.js, _stepBots) : [{ x, y, z, vx, vz, done }] et l'indice de
    // ce bot dans la liste (trafficSelf). Le pilote double du côté où la route a de la place, sinon il suit sans rouler dans l'autre.
    this.traffic = null; this.trafficSelf = -1; this._shift = 0; this._capV = Infinity;
    // (0.34.0) Temps de réaction au départ, en pas (bots) : le pilote attend avant d'accélérer ; chaque bot le sien, comme une vraie grille qui s'étire en file.
    this.launch = Math.max(0, opts.launch | 0); this._t = 0;       // { left, right } : place de la route de chaque côté (net/bots.js : laneRoom), sinon seulement la règle ci-dessous
    const n = path.length;
    // Distances cumulées (3D) et rayon de courbure horizontal en chaque point.
    this.dist = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const a = path[i - 1], b = path[i];
      this.dist[i] = this.dist[i - 1] + hypot3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    this.radius = new Float32Array(n).fill(1e4);
    this.radiusGeo = new Float32Array(n).fill(1e4);      // rayon géométrique (sans l'aide du relèvement) : c'est lui qui fixe l'angle de braquage nécessaire
    for (let i = 1; i < n - 1; i++) {
      const a = path[Math.max(0, i - 2)], b = path[i], c = path[Math.min(n - 1, i + 2)];
      if (a[3] === 1 || b[3] === 1 || c[3] === 1) continue; // looping, tube... : pas de limite de courbe
      const h1 = datan2(b[2] - a[2], b[0] - a[0]);
      const h2 = datan2(c[2] - b[2], c[0] - b[0]);
      let dh = h2 - h1;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const len = hypot2(b[0] - a[0], b[2] - a[2]) * 0.5 + hypot2(c[0] - b[0], c[2] - b[2]) * 0.5;
      if (Math.abs(dh) > 1e-3 && len > 0.5) {
        this.radiusGeo[i] = Math.max(2, len / Math.abs(dh));
        this.radius[i] = this.radiusGeo[i] * (b[3] === 2 ? 1.7 : 1);      // virage relevé : le relèvement aide l'adhérence, pas le braquage
      }
    }
    if (this.lane) this._prepLane();
  }

  // Part du couloir permise en chaque point (0 à 1) : 0 sur un ruban et à moins de LANE_RIB m de lui, réduite dans un virage serré (rayon < 40 m) et au-dessus du
  // vide (un saut : deux points éloignés en hauteur de plus de 1,5 m par mètre parcouru, ou un trou de plus de 30 m entre deux points).
  _prepLane() {
    const path = this.path, n = path.length, d = this.dist, LANE_RIB = 45;
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const q = path[i];
      // Virage : la ligne intérieure est plus serrée que la ligne centrale (qui règle la vitesse du pilote) ; on n'y va qu'à moitié sous 90 m de rayon, pas du tout sous 30 m.
      let k = q[3] === 1 ? 0 : Math.min(1, Math.max(0, (this.radiusGeo[i] - 30) / 60));
      if (i > 0) { const a = path[i - 1], h = hypot2(q[0] - a[0], q[2] - a[2]); if (h > 30 || Math.abs(q[1] - a[1]) > 1.5 * Math.max(1, h)) k = 0; }
      raw[i] = k;
    }
    // Bosses : à pleine vitesse, la voiture décolle d'un sommet (la pente diminue de plus de 0,06 rad en ~15 m) et vole parfois 2 s : un bot qui y changeait de ligne
    // décollait de travers et retombait loin de la route (Aurore Naissante). Au centre, aligné, de 40 m avant le sommet à 120 m après (la longueur d'un vol).
    const slope = new Float32Array(n);
    for (let i = 1; i < n; i++) { const a = path[i - 1], q = path[i], h = hypot2(q[0] - a[0], q[2] - a[2]); slope[i] = h > 0.3 ? datan2(q[1] - a[1], h) : slope[i - 1]; }
    for (let i = 1, j = 1; i < n; i++) {
      while (j < n - 1 && d[j] - d[i] < 15) j++;
      if (slope[i] - slope[j] > 0.06) { for (let k = i; k >= 0 && d[i] - d[k] <= 40; k--) raw[k] = 0; for (let k = i; k < n && d[k] - d[i] <= 120; k++) raw[k] = 0; }
    }
    // Rampe : la part d'un point est la plus petite à moins de LANE_RIB m (devant et derrière), adoucie linéairement.
    const out = new Float32Array(n);
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      while (d[i] - d[lo] > LANE_RIB) lo++;
      while (hi < n - 1 && d[hi + 1] - d[i] <= LANE_RIB) hi++;
      let m = 1;
      for (let j = lo; j <= hi; j++) if (raw[j] < m) { const w = Math.abs(d[j] - d[i]) / LANE_RIB; m = Math.min(m, raw[j] + (1 - raw[j]) * w); }
      out[i] = m;
    }
    this.laneK = out;
    // Place de la route, adoucie : le décalage permis ne change que de LANE_SLOPE m par mètre parcouru (une voiture ne saute pas de ligne : elle s'y prépare avant
    // un rétrécissement et s'en écarte progressivement après).
    if (this.laneRoomRaw) {
      const LANE_SLOPE = 0.12, R = this.laneRoomRaw, rl = new Float32Array(n), rr = new Float32Array(n);
      for (const [src, dst] of [[R.left, rl], [R.right, rr]]) {
        for (let i = 0; i < n; i++) dst[i] = src[i] || 0;
        for (let i = 1; i < n; i++) dst[i] = Math.min(dst[i], dst[i - 1] + (d[i] - d[i - 1]) * LANE_SLOPE);
        for (let i = n - 2; i >= 0; i--) dst[i] = Math.min(dst[i], dst[i + 1] + (d[i + 1] - d[i]) * LANE_SLOPE);
      }
      this.roomL = rl; this.roomR = rr;
    }
    // Route normale sur les 80 m qui viennent : géométrie (laneK) ET revêtement (la place de la route est nulle sur un revêtement spécial : courant d'air, glace,
    // accélérateur…). Là seulement un bot ralentit pour en suivre un autre.
    const R = this.laneRoomRaw, calm = new Float32Array(n);
    for (let i = n - 1, j = n - 1; i >= 0; i--) {
      while (j > i && d[j] - d[i] > 80) j--;
      let m = 1;
      for (let k = i; k <= j; k++) { const v = R && !(R.left[k] > 0 || R.right[k] > 0) ? 0 : out[k]; if (v < m) m = v; }
      calm[i] = m;
    }
    this.calmAhead = calm;
  }

  // Décalage latéral visé (m, + = à droite) au point k du tracé.
  _laneAt(k) {
    const L = this.lane, d = this.dist[k];
    const blend = Math.min(1, d / Math.max(1, L.start || 150));
    const own = (L.to || 0) + (L.amp || 0) * dsin((d / Math.max(20, L.len || 200)) * 2 * Math.PI + (L.phase || 0));
    // Garde-fou : un bot qui se traîne (bloqué contre une bordure, sur une ligne qui ne passe pas) reprend la ligne centrale pour les LANE_REST m suivants.
    if (this._laneOffUntil != null && d < this._laneOffUntil) return 0;
    const off = ((L.base || 0) * (1 - blend) + own * blend) * this.laneK[k];
    return this.roomR ? Math.max(-this.roomL[k], Math.min(this.roomR[k], off)) : off;
  }

  // Évitement (0.34.0) : off = décalage voulu (couloir) au point visé j ; renvoie le décalage à viser compte tenu des autres bots. Une voiture devant, sur ma ligne et
  // que je rattrape : je la double du côté où je suis déjà (sinon l'autre), si la route y a la place (roomL / roomR) ; sinon je la suis (vitesse plafonnée, _capV).
  // Le changement de ligne est progressif (SHIFT_STEP m par pas). Seulement + − × ÷ et sqrt (dmath) : le même résultat sur toutes les machines.
  _avoid(phys, off, j) {
    const T = this.traffic, SHIFT_STEP = 0.05, GAP = 3;
    let want = off;
    if (T && T.length > 1) {
      const path = this.path, i = this.idx, n = path.length, a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], q = path[i];
      const tx = b[0] - a[0], tz = b[2] - a[2], tl = hypot2(tx, tz);
      if (tl > 0.1) {
        const ux = tx / tl, uz = tz / tl, rx = -uz, rz = ux, p = phys.pos, v = phys.vel;
        // (place pour doubler : celle de la route, réduite comme le couloir dans les virages et près des rubans : laneK)
        const mySp = v.x * ux + v.z * uz, kj = this.laneK[j], roomL = this.roomL ? this.roomL[j] * kj : 0, roomR = this.roomR ? this.roomR[j] * kj : 0;
        for (let k = 0; k < T.length; k++) {
          const o = T[k];
          if (k === this.trafficSelf || o.done || Math.abs(o.y - p.y) > 2.5) continue;
          const along = (o.x - p.x) * ux + (o.z - p.z) * uz, oSp = o.vx * ux + o.vz * uz;
          if (along < -4 || along > 10 + Math.max(0, mySp - oSp) * 1.2) continue;      // (plus loin quand je le rattrape vite)
          const lat = (o.x - q[0]) * rx + (o.z - q[2]) * rz;
          if (Math.abs(lat - want) >= GAP - 0.1) continue;                           // pas sur ma ligne
          const left = lat - GAP, right = lat + GAP, okL = left >= -roomL, okR = right <= roomR;
          const goL = want <= lat;
          if (goL ? okL : okR) want = goL ? left : right;
          else if (goL ? okR : okL) want = goL ? right : left;
          // Pas la place de doubler : on garde sa vitesse (au pire, on traverse l'autre : un bot n'en pousse pas un autre). Ralentir pour suivre a été essayé : à quelques
          // dixièmes de moins, un bot ratait un saut ou un courant d'air réglé au plus juste (Courant Chaud, Rotors), et personne ne repartait.
        }
      }
    }
    const d = want - off - this._shift;
    this._shift += d > SHIFT_STEP ? SHIFT_STEP : d < -SHIFT_STEP ? -SHIFT_STEP : d;
    return off + this._shift * this.laneK[j];      // (réduit comme le couloir : dans un virage, la vitesse du pilote est celle de la ligne centrale)
  }

  // Hauteur du chemin le plus proche plus loin devant (approximation du sol d'arrivée).
  _groundBelow(y) {
    let best = -Infinity;
    for (let k = this.idx; k < Math.min(this.path.length, this.idx + 60); k++) {
      const q = this.path[k];
      if (q[1] <= y + 0.5 && q[1] > best) best = q[1];
    }
    return best === -Infinity ? y : best;
  }

  // Pente (rad) du chemin à une distance donnée.
  _pathSlopeAt(d) {
    const path = this.path, n = path.length;
    let k = this.idx;
    while (k < n - 2 && this.dist[k] < d) k++;
    const a = path[Math.max(0, k - 2)], b = path[Math.min(n - 1, k + 2)];
    const h = hypot2(b[0] - a[0], b[2] - a[2]);
    return h > 0.5 ? datan2(b[1] - a[1], h) : 0;
  }

  // En l'air (PHYS_VER 37) : le pilote cherche où il retombe (sa trajectoire balistique contre le chemin devant) et son assiette à ce moment-là si la rotation
  // continue ; si elle l'amènerait au-delà de la pente de la réception (plus piqué en tournant vers le bas, plus cabré en tournant vers le haut), il freine.
  // Il relâche dès que la rotation restante l'y amène : le frein n'agit que sur la rotation, pas sur la vitesse. En gravité inversée : rien (pas de plafond prévu).
  _airControl(phys) {
    if (phys.gSign < 0 || phys.vehicle === 'glider') return AIR_NONE;
    const p = phys.pos, v = phys.vel, path = this.path, n = path.length, hv = hypot2(v.x, v.z);
    if (hv < 2) return AIR_NONE;
    const ux = v.x / hv, uz = v.z / hv, g = phys.g;
    for (let k = this.idx; k < n && k < this.idx + 240; k++) {
      const q = path[k], d = (q[0] - p.x) * ux + (q[2] - p.z) * uz;
      if (d <= 1) continue;
      const t = d / hv;
      if (p.y + v.y * t - 0.5 * g * t * t > q[1] + 0.3) continue;
      const a = path[Math.max(0, k - 2)], b = path[Math.min(n - 1, k + 2)], h = hypot2(b[0] - a[0], b[2] - a[2]);
      const slope = h > 0.5 ? datan2(b[1] - a[1], h) : 0;
      if (phys.airTime + t < 0.35) return AIR_NONE;      // vol trop court : la réception ne coûte rien
      // 0.12.3 : les pédales penchent maintenant la voiture en l'air (vers ±airLean ; voir physics.js, _flyAir). Le pilote garde sa conduite d'avant : il
      // n'amortit qu'avec les DEUX pédales (aérofrein sans bascule, AIR_DAMP), exactement l'ancien frein, et ne touche plus aux gaz en vol (leur effet d'avant,
      // 0,5 °/s², était négligeable). Ses temps et ses trajectoires restent ceux qui ont servi à régler les circuits et leurs médailles.
      const pr = phys.pitchRate, kS = CAR.airSpin;
      const err = phys.pitch + (pr * (1 - dexp(-kS * t))) / kS - slope;
      // L'aérofrein amortit AUSSI le lacet : une voiture qui tourne (saut dans un virage) arriverait de travers. Dans ce cas il ne freine que si la réception coûterait
      // de la vitesse (au-delà de landOk) ; sinon il vise la réception parfaite.
      const tol = Math.abs(phys.omega) > 0.1 ? CAR.landOk * 0.8 : 0.03;
      if (Math.abs(err) > tol && err * pr > 0) return AIR_DAMP;
      return AIR_NONE;
    }
    return AIR_NONE;
  }

  // Point de reprise (départ, réapparition) : le point du tracé le plus proche, cherché sur TOUT le tracé (0.9.67 : avant, les 400 premiers points seulement ;
  // sur un circuit long, un checkpoint au-delà se raccrochait au premier passage voisin et le pilote faisait demi-tour), parmi ceux orientés dans le sens
  // de la voiture (un tronçon voisin parcouru dans l'autre sens n'est pas un point de reprise).
  reset(phys) {
    this.idx = 0;
    if (!phys) return;
    const p = phys.pos, path = this.path, fx = -dsin(phys.yaw), fz = -dcos(phys.yaw);
    let best = 0, bd = Infinity;
    for (let i = 0; i < path.length; i++) {
      const q = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const dx = q[0] - p.x, dz = q[2] - p.z, dy = (q[1] - p.y) * 3;
      const d = dx * dx + dz * dz + dy * dy;
      if (d >= bd) continue;
      const tx = b[0] - a[0], tz = b[2] - a[2];
      if (tx * fx + tz * fz < 0 && d > 25) continue;      // tronçon parcouru dans l'autre sens (sauf s'il est sous la voiture : à 5 m près)
      bd = d; best = i;
    }
    this.idx = best;
  }

  _progress(phys, range = 40) {
    const p = phys.pos, path = this.path;
    let best = this.idx, bd = Infinity;
    const end = Math.min(path.length - 1, this.idx + range);
    for (let i = this.idx; i <= end; i++) {
      const q = path[i];
      const dx = q[0] - p.x, dz = q[2] - p.z, dy = (q[1] - p.y) * 3;
      const d = dx * dx + dz * dz + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    this.idx = best;
  }

  // En gravité inversée (au plafond), la droite du pilote est la gauche du monde et
  // « nez en haut » vise le bas : on traduit les commandes calculées en repère monde.
  control(phys) {
    if (this._t < this.launch) { this._t++; return { throttle: false, brake: false, steer: 0, drift: false }; }
    const c = this._control(phys);
    // Sur un ruban, le volant est calculé dans le repère de la route (cap relatif psi, écart dl) : il n'y a rien à retourner, même sur une pièce posée
    // à l'envers (son repère est déjà orienté par sa normale : droite = tangente × normale, voir ribbons.js frameLocal). Avant 0.9.59 le volant y était
    // inversé : sur un virage relevé, un tire-bouchon ou un looping posé au plafond, le pilote braquait du mauvais côté et finissait plaqué contre la paroi.
    if (phys.rib) { /* repère de la route : rien à traduire */ }
    else if (phys.gSign < 0) c.steer = -c.steer;
    // 0.9.11 : sur une dalle « volant inversé », la physique renverse le braquage (physics.js, reverseActive). Le pilote le sait : sans cela
    // toute correction aggravait l'écart (rétroaction positive) et le moindre bruit de volant sortait la voiture de la route.
    const reverseActive = phys.rib ? phys.rib.tile.s === 'reverse' : phys.grounded && phys.surfMod === 'reverse';
    if (reverseActive) c.steer = -c.steer;
    return c;
  }

  // Vitesse cible selon les courbes à venir (adhérence, et angle de braquage permis à cette vitesse : PHYS_VER 36).
  _vTarget(v) {
    const path = this.path;
    let vTarget = this.vCap;
    const horizon = 15 + (v * v) / (2 * this.brakeDecel);
    for (let k = this.idx; k < path.length && this.dist[k] - this.dist[this.idx] < horizon; k++) {
      const vMax = Math.min(Math.sqrt(this.latLimit * this.radius[k]), steerLimitSpeed(this.K, this.radiusGeo[k], this.envGrip) * this.steerMargin);
      const dd = this.dist[k] - this.dist[this.idx];
      const allowed = Math.sqrt(vMax * vMax + 2 * this.brakeDecel * dd);
      if (allowed < vTarget) vTarget = allowed;
    }
    return vTarget;
  }

  _control(phys) {
    this._progress(phys);
    this.envGrip = phys.envGrip ?? 1;      // pluie, givre, adhérence du circuit : le braquage permis rétrécit, le pilote ralentit d'autant
    this.K = phys.k || CAR;                // réglages du véhicule et du profil en cours (moto, Arcade, Simulation… : leur angle de braquage permis)
    if (phys.rib) {
      const R = phys.rib;
      // Revenir au centre : cap visé proportionnel à l'écart, puis braquage vers ce cap.
      const d2 = R.dir * R.dl;
      const vs = Math.max(8, Math.abs(R.vs));
      // Ligne visée sur un mur (0.11.3 : bloc posé sur le bas ou le haut du mur, tracks.js wallSolid) : hauteur en m (+ = vers le haut du mur), ramenée à l'axe latéral du ruban.
      const wl = this.path.wallLine && R.sag ? this.path.wallLine[this.idx] || 0 : 0;
      const tgt = wl ? wl * Math.sign(R.sag) * phys.gSign : 0;
      const psiDes = dasin(Math.max(-0.5, Math.min(0.5, (-(wl ? 1.8 : 1.2) * (d2 - tgt)) / vs)));      // (plus vif pour changer de ligne devant un bloc)
      // Sur un mur, on vise la DIRECTION DE MARCHE (cap + glisse), pas le cap seul : la gravité fait glisser la voiture vers le bas et il faut garder le nez
      // un peu vers le haut (en crabe) pour tenir sa ligne (PHYS_VER 37) ; viser le cap laissait la voiture descendre de plusieurs mètres.
      const travel = isSideTile(R.tile) && Math.abs(R.vs) > 5 ? datan2(R.vd, Math.abs(R.vs)) : R.psi;
      // Braquage d'anticipation : celui qui fait tourner la voiture aussi vite que la pièce tourne sous elle (courbure géodésique kg, PHYS_VER 37 : plus de guidage),
      // rapporté à l'angle de braquage permis à cette vitesse. Sans lui, le pilote ne corrigeait qu'après coup et sortait des loopings décalés et des tire-bouchons de travers.
      const K = this.K, L = K.a + K.b, vAbs = Math.abs(R.vs);
      const dMax = Math.min(K.steerMax, K.steerC * this.envGrip * dpow(Math.max(1, vAbs), -K.steerN));
      // (et, sur un mur, de quoi tenir le nez qui pique vers le bas : R.sag. Pas dans un tube : la paroi y fait tourner la voiture d'elle-même.)
      const ff = rolledRibbon(R.tile) ? datan(L * (R.dir * (R.kg || 0) + (R.sag || 0) / Math.max(8, vAbs))) / Math.max(1e-3, dMax) : 0;
      const st = ff + (psiDes - travel) * 6 - phys.omega * 0.35;
      // 0.9.12 : sur un mur le pilote respecte aussi sa vitesse maximale (avant, gaz à fond : avec le moteur mesuré la vitesse montait sans limite).
      // PHYS_VER 36 : et la vitesse des virages à venir (un virage relevé se tient au braquage, qui est borné selon la vitesse).
      // (seulement sur un ruban « au sol » : virage relevé, tube… Sur une route roulée (mur, 45°) la projection horizontale du tracé ne dit rien de son
      // virage, et lever le pied ferait passer sous la vitesse minimale de mur.)
      const vT = rolledRibbon(R.tile) ? this.vCap : this._vTarget(Math.abs(R.vs));
      return { throttle: Math.abs(R.vs) < Math.min(this.vCap, vT - 0.5), brake: Math.abs(R.vs) > vT + 6, steer: Math.max(-1, Math.min(1, st)), drift: false };
    }
    const path = this.path, p = phys.pos;
    if (!phys.grounded && phys.vehicle === 'glider') {
      // Deltaplane : on vise la route devant (cap) et on garde un peu d'altitude au-dessus.
      let j = this.idx;
      while (j < path.length - 1 && this.dist[j] - this.dist[this.idx] < 30) j++;
      const tq = path[j];
      const fx = -dsin(phys.yaw), fz = -dcos(phys.yaw);
      const tx = tq[0] - p.x, tz = tq[2] - p.z;
      const ang = datan2(fx * tz - fz * tx, fx * tx + fz * tz);
      // Plané : on vise la route 30 m devant, 3 m au-dessus, par la vitesse verticale voulue (cabrer = brake, piquer = gaz).
      // Une dalle est solide : passer SOUS la route visée, c'est la percuter.
      const hv = Math.max(8, hypot2(phys.vel.x, phys.vel.z));
      const wantVy = (tq[1] + 3 - p.y) / (Math.max(10, hypot2(tx, tz)) / hv);
      // Prochaine reprise de route après un vide (saut de plus de 30 m entre deux points) : altitude voulue = sa hauteur + 3 m
      // + 1 m par 9 m restant (finesse d'environ 9). Trop haut : on pique pour garder de la vitesse ; trop bas : on cabre.
      let landK = -1;
      for (let k = this.idx + 1; k < path.length && k < this.idx + 80; k++) {
        if (hypot2(path[k][0] - path[k - 1][0], path[k][2] - path[k - 1][2]) > 30) { landK = k; break; }
      }
      let low, high;
      if (landK > 0 && landK > j) {
        const rest = hypot2(path[landK][0] - p.x, path[landK][2] - p.z);
        const want = path[landK][1] + 3 + rest / 9;
        low = p.y < want; high = p.y > want + 4;
      } else { low = phys.vel.y < wantVy + 2; high = phys.vel.y > wantVy + 6; }
      const dive = phys.speed < 24 || (high && phys.speed < 42);
      const pull = !dive && (low || phys.speed > 56);
      return { throttle: dive, brake: pull, steer: Math.max(-1, Math.min(1, ang * 2.2)), drift: false };
    }
    if (!phys.grounded) {
      // En l'air : volant au neutre (0.12.3 : il ferait tourner la voiture) ; gaz et frein penchent la voiture, le frein amortit aussi la rotation (les deux : amortit seulement).
      const a = this._airControl(phys);
      return { throttle: a === AIR_GAS || a === AIR_DAMP, brake: a === AIR_BRAKE || a === AIR_DAMP, steer: 0, drift: false };
    }
    const v = Math.max(0, phys.fwdSpeed);
    const look = 8 + v * this.lookK;
    let j = this.idx;
    while (j < path.length - 1 && this.dist[j] - this.dist[this.idx] < look && path[j + 1][3] !== 1) j++;
    if (path[j + 1] && path[j + 1][3] === 1 && j === this.idx) j++;
    let tq = path[j];
    // Visée arrêtée par l'entrée d'un ruban (mur, looping, tube : sa projection au sol ne dit rien de sa direction) : on prolonge la visée dans l'axe
    // d'entrée du ruban, pour y arriver ALIGNÉ (sans guidage du cap sur les rubans, une entrée de travers part dans la bordure ou tombe du mur).
    const short = look - (this.dist[j] - this.dist[this.idx]);
    if (short > 2 && j > 0 && path[j + 1] && path[j + 1][3] === 1) {
      const a = path[j - 1], ex = tq[0] - a[0], ez = tq[2] - a[2], el = hypot2(ex, ez);
      if (el > 0.1) tq = [tq[0] + (ex / el) * short, tq[1], tq[2] + (ez / el) * short];
    }
    // Couloir latéral (bots) : le point visé est décalé perpendiculairement au tracé (droite = (−tz, tx) pour une tangente (tx, tz), comme la grille de départ).
    this._capV = Infinity;
    if (this.lane && short <= 2) {
      const off = this._avoid(phys, this._laneAt(j), j), a = path[Math.max(0, j - 1)], b = path[Math.min(path.length - 1, j + 1)], ex = b[0] - a[0], ez = b[2] - a[2], el = hypot2(ex, ez);
      if (off && el > 0.1) tq = [tq[0] - (ez / el) * off, tq[1], tq[2] + (ex / el) * off];
    }
    const fx = -dsin(phys.yaw), fz = -dcos(phys.yaw);
    const tx = tq[0] - p.x, tz = tq[2] - p.z;
    const cross = fx * tz - fz * tx;
    const dot = fx * tx + fz * tz;
    const ang = datan2(cross, dot);
    const steer = Math.max(-1, Math.min(1, ang * this.steerGain - (phys.omega || 0) * this.yawDamp));

    const vTarget = Math.min(this._vTarget(v), this._capV);
    if (this.lane) {
      this._slowT = v < 6 && vTarget > 15 ? (this._slowT || 0) + 1 : 0;
      if (this._slowT > 60) { this._laneOffUntil = this.dist[this.idx] + 150; this._slowT = 0; }      // (60 pas : une demi-seconde)
    }
    const throttle = v < vTarget - 0.5;
    const brake = v > vTarget + 2.5;
    let st = steer;
    // Freiner en braquant fort fait déraper : le pilote freine avec un braquage modéré.
    if (brake && Math.abs(st) > 0.45) st = Math.sign(st) * 0.45;
    return { throttle, brake, steer: st, drift: false };
  }
}
