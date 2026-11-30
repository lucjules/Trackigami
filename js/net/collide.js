// Collisions douces entre voitures (manche multijoueur, option « collisions ») : chaque voiture est une capsule à sa forme (0.33.0 ; un disque de rayon CAR_R
// quand son orientation est inconnue) ; deux voitures qui se chevauchent se repoussent, se freinent en se frottant, et un choc décentré les fait tourner. Aucun serveur, aucun arbitre : CHAQUE joueur applique SA moitié du choc à SA voiture, à partir de la position (interpolée) que
// l'autre affiche. Le résultat est symétrique à quelques centimètres près ; la variation de vitesse par pas est plafonnée (voir softCollide), une voiture qui vient
// d'apparaître (retour au checkpoint), qui a fini ou dont les paquets n'arrivent plus ne bouscule personne et n'est pas bousculée.
// Ce n'est PAS de la physique rejouable : ni records, ni classements en ligne en manche (le chrono multijoueur n'est jamais vérifié par le serveur).
//
// Collisions UNIFIÉES (E16) : la voiture de l'autre est affichée telle qu'elle était il y a ~100 ms (interpolation) plus une demi-latence. Comparer
// SA voiture d'aujourd'hui à cette position d'hier faisait voir le contact à des instants différents des deux côtés (l'un se cognait à une voiture
// fantôme, l'autre passait au travers). presentState ramène l'autre AU MÊME INSTANT (position + vitesse × retard) : les deux joueurs voient le même
// contact, au même moment, et chacun applique sa moitié.

export const CAR_R = 1.15;               // m : rayon du disque de REPLI (une voiture dont on ne connaît pas l'orientation)
// (0.33.0) Forme réelle : une CAPSULE orientée comme la voiture (un segment le long du nez, épaissi de la demi-largeur) : 2 × (1,3 + 1,0) = 4,6 m de long, 2 m de large.
// Avant, un disque de 2,3 m de diamètre : par l'arrière, deux voitures s'enfonçaient de ~2 m l'une dans l'autre avant de se toucher ; côte à côte, elles se
// repoussaient à 30 cm l'une de l'autre.
export const CAR_HALF_W = 1.0;           // m : demi-largeur (roues comprises)
export const CAR_HALF_LEN = 1.3;         // m : demi-longueur du segment de la capsule
export const REACH_Y = 1.8;              // m : au-delà de cet écart de hauteur, on passe au-dessus / en dessous (pont, looping)
export const RESTITUTION = 0.35;
export const FRICTION = 0.35;            // (0.33.0) frottement carrosserie contre carrosserie : part de l'impulsion normale (on se freine en se frottant)
export const MAX_DV_STEP = 0.32;         // m/s : poussée de séparation (chevauchement) au plus par pas de 1/120 s (≈ 38 m/s², environ 4 g)
export const MAX_DV_TOTAL = 5;           // m/s : variation de vitesse TOTALE due aux collisions par pas, toutes voitures confondues (600 m/s², ≈ 61 g : un vrai choc ; 2,5 avant 0.33.0, TECH-041)
export const MAX_IMPULSE = 60;           // m/s : impulsion de choc au plus par contact (30 avant 0.33.0 : un frontal à 2 × 45 m/s ne pouvait pas rebondir, les voitures se traversaient) (un contact dure tant que les deux disques se chevauchent)
export const MAX_NET_SPEED = 150;        // m/s : vitesse horizontale d'une autre voiture au-delà de laquelle son paquet est aberrant (le jeu plafonne vers 95 m/s)
export const SEP_SPEED = 1;              // m/s : on ne pousse plus deux voitures qui s'écartent déjà au moins à cette vitesse
export const MAX_SHIFT_STEP = 0.05;      // m de déplacement de correction au plus par pas
export const CONTACT_SLACK = 0.6;        // m : un contact commencé dure tant que les disques sont à moins de cette distance (l'échange se termine même si le chevauchement cesse)
export const PROTECT_S = 2.0;            // s de protection après un retour au checkpoint
export const MAX_LEAD_S = 0.25;          // s : au-delà, on n'extrapole plus (paquets perdus : la voiture affichée s'arrête de toute façon)
// (0.33.0) Rotation : un choc décentré (un coin arrière) fait pivoter la voiture. Inertie d'un rectangle de 4,6 × 2 m (par unité de masse : les impulsions sont des
// variations de vitesse), rotation au plus MAX_SPIN_STEP rad/s par pas ; le choc de séparation (chevauchement) n'en donne pas, seuls le choc et le frottement.
export const YAW_INERTIA = ((2 * (CAR_HALF_LEN + CAR_HALF_W)) ** 2 + (2 * CAR_HALF_W) ** 2) / 12;
export const MAX_SPIN_STEP = 0.5;
// Les pneus absorbent presque toute vitesse de rotation ajoutée (une voiture lancée garde son cap) : le choc tourne donc directement le CAP, d'autant (rad) que la
// rotation ainsi lancée pendant SPIN_TO_YAW s, au plus MAX_YAW_STEP par pas. Une dizaine de degrés pour un gros choc sur un coin, rien pour un choc centré : un coup
// de volant, jamais un tête-à-queue imposé (les murs du jeu, eux, ne font plus tourner la voiture depuis PHYS_VER 36 : elle s'aligne).
export const SPIN_TO_YAW = 0.12;
export const MAX_YAW_STEP = 0.05;
export const yawKick = (spin) => Math.max(-MAX_YAW_STEP, Math.min(MAX_YAW_STEP, (+spin || 0) * SPIN_TO_YAW));
const PARALLEL = 0.02;                   // sin² de l'angle sous lequel deux voitures sont tenues pour parallèles (≈ 8°) : contact au milieu de la partie commune

// État de l'autre voiture ramené à l'instant présent : leadS = retard de l'affichage (interpolation + demi-latence), en secondes.
export function presentState(o, leadS) {
  const l = Math.max(0, Math.min(MAX_LEAD_S, +leadS || 0));
  return { pos: { x: o.pos.x + o.vel.x * l, y: o.pos.y + o.vel.y * l, z: o.pos.z + o.vel.z * l }, vel: o.vel, ...(o.fwd ? { fwd: o.fwd } : {}) };
}

// Axe horizontal (unitaire) d'une voiture : son nez (fwd), sinon null (orientation inconnue, ou voiture presque verticale : mur, looping) : disque de repli.
function axisOf(c) {
  const f = c && c.fwd;
  if (!f) return null;
  const l = Math.hypot(+f.x || 0, +f.z || 0);
  return l > 0.3 ? { x: f.x / l, z: f.z / l } : null;
}

// Points les plus proches de deux segments [a1, b1] et [a2, b2] dans le plan (x, z) (Ericson, Real-Time Collision Detection, 5.1.9). Deux segments presque parallèles :
// le milieu de leur partie commune (sinon le contact sautait d'un bout à l'autre, et un frottement côte à côte faisait tourner la voiture).
export function segClosest(a1x, a1z, b1x, b1z, a2x, a2z, b2x, b2z) {
  const d1x = b1x - a1x, d1z = b1z - a1z, d2x = b2x - a2x, d2z = b2z - a2z, rx = a1x - a2x, rz = a1z - a2z;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, f = d2x * rx + d2z * rz, EPS = 1e-9;
  const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  let s, t;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = cl(f / e); }
  else {
    const c = d1x * rx + d1z * rz;
    if (e <= EPS) { t = 0; s = cl(-c / a); }
    else {
      const b = d1x * d2x + d1z * d2z, den = a * e - b * b;
      if (den <= PARALLEL * a * e) {
        const sOf = (qx, qz) => cl(((qx - a1x) * d1x + (qz - a1z) * d1z) / a);
        s = (sOf(a2x, a2z) + sOf(b2x, b2z)) / 2;
        t = cl(((a1x + d1x * s - a2x) * d2x + (a1z + d1z * s - a2z) * d2z) / e);
      } else {
        s = cl((b * f - c * e) / den);
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); }
      }
    }
  }
  return [a1x + d1x * s, a1z + d1z * s, a2x + d2x * t, a2z + d2z * t];
}

// Le choc (TECH-041). Avant : par voiture en contact et PAR PAS, notre moitié de l'impulsion (jusqu'à 8 m/s) recalculée contre la vitesse AFFICHÉE de l'autre, qui ne
// montre sa propre réaction que 100 ms plus tard (interpolation) : chacun appliquait sa moitié plusieurs fois (échange doublé : 40 → 30 m/s donnait 30 / 40 au lieu de
// 33 / 37 ; face-à-face 2 × 20 m/s : rebond de ± 22 au lieu de ± 7), et les contacts s'additionnaient (sept voitures : 43 m/s en un pas).
// Maintenant, par CONTACT (memo : un état par voiture tant que les disques se chevauchent) :
//   - la vitesse d'approche du début du contact fixe la vitesse de séparation visée (restitution) ;
//   - chacun suppose que l'autre reçoit la même impulsion que lui, en sens contraire (règle symétrique), tant qu'il ne la voit pas : la vitesse de l'autre utilisée est
//     sa vitesse affichée diminuée de la part de sa réaction pas encore visible. L'impulsion s'arrête quand la séparation visée est atteinte : rien n'est appliqué deux fois ;
//   - un contact commencé dure tant que les disques restent à moins de CONTACT_SLACK l'un de l'autre (sans poussée hors du chevauchement) : sous le plafond par
//     pas, l'échange se termine même quand le chevauchement est bref ;
//   - impulsion par contact plafonnée (MAX_IMPULSE), poussée de séparation seulement si les deux voitures ne s'écartent pas déjà (SEP_SPEED) ;
//   - plafond GLOBAL par pas (MAX_DV_TOTAL, toutes voitures confondues) ; vitesse de l'autre au-delà de MAX_NET_SPEED : contact ignoré (paquet aberrant).
// Sans memo (ou sans id), chaque pas est un contact neuf : l'impulsion est recalculée à chaque pas, toujours sous le plafond global.
// À plus de 2 × 30 m/s d'approche (face-à-face à pleine vitesse), le plafond par pas ne suffit plus à arrêter les voitures dans le chevauchement : elles se traversent
// en perdant la même vitesse (au plus quelques m/s), au lieu d'être renvoyées.

// Voiture FIXE (0.32.0, o.fixed : un bot du multijoueur, net/bots.js) : elle ne réagit pas (sa trajectoire est une simulation que chaque joueur calcule à l'identique :
// la pousser la rendrait différente chez chacun). C'est un obstacle très lourd : on prend TOUT le choc (pas la moitié), et sa vitesse affichée est la vraie.
// (0.33.0) Forme : les voitures dont on connaît le nez (fwd) sont des capsules (CAR_HALF_LEN, CAR_HALF_W) ; sans lui, un disque de rayon `radius` (comme avant).
// Frottement : la vitesse relative le long du contact est freinée (FRICTION × l'impulsion normale) : on ralentit en se frottant, l'autre est entraîné.
// out (facultatif) : ce qui s'est passé à ce pas, pour les effets (son, étincelles, secousse) et la rotation : { hits, fresh: [{ id, impact (m/s d'approche),
// x, y, z (point de contact), nx, nz (normale vers nous), fixed }], scrape (m/s de frottement), sx, sy, sz (point du frottement), spin (rad/s, autour du haut) }.
// L'appelant applique spin à SA voiture (au sol) : la rotation n'est pas une vitesse, softCollide ne connaît pas la physique de la voiture.
// self : { pos, vel, fwd? } (modifié) ; others : [{ id?, pos, vel, fwd?, fixed? }] déjà filtrés (vivants, ni arrivés ni téléportés à l'instant) ; memo : Map gardée par
// l'appelant d'un pas à l'autre (contacts en cours). Renvoie le nombre de contacts.
export function softCollide(self, others, { radius = CAR_R, reachY = REACH_Y, memo = null, out = null } = {}) {
  let hits = 0, dvx = 0, dvz = 0, sx = 0, sz = 0, tq = 0;
  const used = [], seen = memo ? new Set() : null;
  const sa = axisOf(self), Ls = sa ? CAR_HALF_LEN : 0, Rs = sa ? CAR_HALF_W : radius;
  if (out) { out.hits = 0; out.fresh = []; out.scrape = 0; out.spin = 0; }
  for (const o of others) {
    const oa = axisOf(o), Lo = oa ? CAR_HALF_LEN : 0, Ro = oa ? CAR_HALF_W : radius, min = Rs + Ro;
    const key = o.id != null ? o.id : null;
    const prev = memo && key != null ? memo.get(key) : null, far = prev ? min + CONTACT_SLACK : min;      // (un contact en cours se suit un peu au-delà du chevauchement)
    const cx = self.pos.x - o.pos.x, cz = self.pos.z - o.pos.z, dy = self.pos.y - o.pos.y, reach = far + Ls + Lo;
    if (Math.abs(dy) > reachY || Math.abs(cx) >= reach || Math.abs(cz) >= reach) continue;
    // Points les plus proches des deux voitures (axes des capsules ; un disque : son centre)
    let px = self.pos.x, pz = self.pos.z, qx = o.pos.x, qz = o.pos.z;
    if (Ls || Lo) {
      const ax = sa ? sa.x * Ls : 0, az = sa ? sa.z * Ls : 0, bx = oa ? oa.x * Lo : 0, bz = oa ? oa.z * Lo : 0;
      [px, pz, qx, qz] = segClosest(self.pos.x - ax, self.pos.z - az, self.pos.x + ax, self.pos.z + az, o.pos.x - bx, o.pos.z - bz, o.pos.x + bx, o.pos.z + bz);
    }
    const dx = px - qx, dz = pz - qz, d2 = dx * dx + dz * dz;
    if (d2 >= far * far) continue;
    const ovx = +o.vel.x, ovz = +o.vel.z;
    if (!(Math.hypot(ovx, ovz) <= MAX_NET_SPEED)) continue;            // vitesse aberrante (ou NaN) : on ne croit pas ce contact
    let d = Math.sqrt(d2), nx, nz;
    if (d < 1e-4) {
      // Axes qui se croisent (choc frontal profond) : d'un centre à l'autre. Exactement superposées (départ identique) : selon sa propre vitesse, à défaut l'axe x.
      const cd = Math.hypot(cx, cz), sp = Math.hypot(self.vel.x, self.vel.z);
      if (cd > 1e-3) { nx = cx / cd; nz = cz / cd; } else { nx = sp > 0.5 ? -self.vel.z / sp : 1; nz = sp > 0.5 ? self.vel.x / sp : 0; }
      d = 0;
    } else { nx = dx / d; nz = dz / d; }
    const pen = Math.max(0, min - d);
    // Vitesses le long de la normale (qui va de l'autre vers nous) : sn la nôtre, on la sienne ; sn − on < 0 : on se rapproche.
    const sn = self.vel.x * nx + self.vel.z * nz, on = ovx * nx + ovz * nz;
    let c = prev;
    if (c && c.nx * nx + c.nz * nz < 0) c = null;                      // les voitures se sont traversées : c'est un autre contact
    if (!c && pen <= 0) continue;                                     // (un contact ne commence qu'au chevauchement)
    const fresh = !c;
    if (!c) { c = { nx, nz, rv0: sn - on, on0: on, given: 0, imp: 0 }; if (memo && key != null) memo.set(key, c); }
    if (seen && key != null) seen.add(key);
    // Sa réaction pas encore visible : ce que je me suis donné, moins ce que sa vitesse affichée montre déjà de recul (on0 − on). Voiture fixe (bot) : rien à attendre.
    const share = o.fixed ? 1 : 0.5;
    const unseen = o.fixed ? 0 : Math.max(0, c.given - Math.max(0, c.on0 - on));
    const rv = sn - (on - unseen);
    const target = RESTITUTION * Math.max(0, -c.rv0);                  // vitesse de séparation visée
    const j = Math.min(Math.max(0, (target - rv) * share), Math.max(0, MAX_IMPULSE - c.imp));
    const push = rv < SEP_SPEED ? Math.min(MAX_DV_STEP, pen * 1.2) : 0;
    // Frottement le long du contact (tangente t), borné par l'appui (choc + poussée de séparation) : on freine la glissade relative, sans jamais l'inverser.
    const tx = -nz, tz = nx, vt = (self.vel.x - ovx) * tx + (self.vel.z - ovz) * tz;
    const lim = FRICTION * (j + push), jt = Math.max(-lim, Math.min(lim, -vt * share));
    dvx += nx * (j + push) + tx * jt; dvz += nz * (j + push) + tz * jt; used.push([c, j, push]);
    // Rotation : le choc et le frottement appliqués au point de contact, loin du centre (un coin), font tourner la voiture (capsules seulement : le nez est connu).
    const mx = (px + qx) / 2, mz = (pz + qz) / 2;
    if (sa) { const rx = mx - self.pos.x, rz = mz - self.pos.z, jx = nx * j + tx * jt, jz = nz * j + tz * jt; tq += rz * jx - rx * jz; }
    const sh = Math.min(MAX_SHIFT_STEP, pen * 0.5);
    sx += nx * sh; sz += nz * sh;
    hits++;
    if (out) {
      const my = (self.pos.y + o.pos.y) / 2;
      if (fresh) out.fresh.push({ id: key, impact: Math.max(0, -(sn - on)), x: mx, y: my, z: mz, nx, nz, fixed: !!o.fixed });
      if (pen > 0 && Math.abs(vt) > out.scrape) { out.scrape = Math.abs(vt); out.sx = mx; out.sy = my; out.sz = mz; }
    }
  }
  if (memo) for (const k of [...memo.keys()]) if (!seen.has(k)) memo.delete(k);       // contacts terminés
  if (!hits) return 0;
  const m = Math.hypot(dvx, dvz), k = m > MAX_DV_TOTAL ? MAX_DV_TOTAL / m : 1;
  self.vel.x += dvx * k; self.vel.z += dvz * k;
  for (const [c, j, push] of used) { c.imp += j * k; c.given += (j + push) * k; }
  const sl = Math.hypot(sx, sz), ks = sl > MAX_SHIFT_STEP ? MAX_SHIFT_STEP / sl : 1;
  self.pos.x += sx * ks; self.pos.z += sz * ks;
  if (out) { out.hits = hits; out.spin = Math.max(-MAX_SPIN_STEP, Math.min(MAX_SPIN_STEP, (tq * k) / YAW_INERTIA)); }
  return hits;
}
