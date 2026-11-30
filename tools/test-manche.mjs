// Multijoueur « manche » (championnat) : barème et classement général, avancement sur le circuit, grille de départ, collisions douces, protocole du salon
// (départ commun, arrivées, clôture, manche suivante, abandon, hôte parti, arrivant en cours de route), annuaire des salons publics.
// node tools/test-manche.mjs   (npm test)
import assert from 'node:assert/strict';
import { test, finish, precondition } from './harness.mjs';
import { POINTS, Championship, buildPlaylist, poolFor, liveOrder, pointsFor, MAX_ROUNDS } from '../js/net/championship.js';
import { ProgressTracker, checkpointProgress, gridSpawn, GRID_COLS } from '../js/net/progress.js';
import { softCollide, presentState, CAR_R, MAX_DV_STEP, MAX_LEAD_S, RESTITUTION, CAR_HALF_W, CAR_HALF_LEN, MAX_DV_TOTAL, MAX_SPIN_STEP, MAX_YAW_STEP, segClosest, yawKick } from '../js/net/collide.js';
import { Room, FINISH_GRACE_MS, RESULTS_MS, MAX_ROUND_MS } from '../js/net/room.js';
import { RESUME_MS, RETRY_MS, saveResume, loadResume, clearResume } from '../js/net/resume.js';
import { Emitter } from '../js/net/signaling.js';
import { PublicDirectory, cleanListing, describeRoom } from '../js/net/directory.js';
import { BUILTIN_TRACKS, buildBuiltin } from '../js/tracks.js';
import { Simulation } from '../js/simulation.js';
import { scriptTrack } from '../js/track.js';
import { Autopilot } from '../js/autopilot.js';
import { PHYS_VER, NET_VER } from '../js/version.js';
import { makeBots, cleanBots, botPace, botsOnGrid, isBotId, MAX_BOTS, DEFAULT_PACES } from '../js/net/bots.js';
import { GapTracker, leaderGaps, fmtGap } from '../js/net/gaps.js';
import { EMOTES } from '../js/net/room.js';
import { GhostRunner } from '../js/replay.js';
import { GHOST_PACES } from '../js/ghostPaces.js';

const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

console.log('Championnat : barème et classement général');
test('barème : 10, 8, 6, 5, 4, 3, 2, 1 points, rien au-delà de la 8e place', () => {
  assert.deepEqual(POINTS, [10, 8, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual([0, 1, 7, 8, 20].map(pointsFor), [10, 8, 1, 0, 0]);
});
test('une manche : places au temps, abandons derrière sans point, égalité de temps départagée par l\'identifiant', () => {
  const c = new Championship({ rounds: [{ id: 'b-1-a' }, { id: 'b-2-b' }] });
  const r = c.scoreRound(0, { d: null, b: 4100, a: 4000, c: 4100 }, ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.order, ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.points, { a: 10, b: 8, c: 6, d: 0 });
  assert.equal(r.times.d, null);
});
test('un temps invalide (négatif, NaN, zéro) vaut un abandon ; une manche déjà rangée ou hors d\'ordre est ignorée', () => {
  const c = new Championship({ rounds: [{ id: 'b-1-a' }, { id: 'b-2-b' }, { id: 'b-3-c' }] });
  assert.equal(c.scoreRound(1, { a: 1 }), null, 'pas la suivante');
  const r = c.scoreRound(0, { a: -5, b: NaN, c: 0, d: 4000 }, ['a', 'b', 'c', 'd']);
  assert.deepEqual(r.order, ['d', 'a', 'b', 'c']);
  assert.equal(c.scoreRound(0, { a: 1 }), null, 'déjà rangée');
  assert.equal(c.played, 1); assert.equal(c.finished, false); assert.equal(c.nextRound.id, 'b-2-b');
  c.scoreRound(1, { a: 1 }); c.scoreRound(2, { a: 1 });
  assert.equal(c.finished, true); assert.equal(c.nextRound, null);
  assert.equal(c.scoreRound(3, { a: 1 }), null, 'plus de manche');
});
test('classement général : points, puis victoires, puis meilleure somme des places, puis identifiant', () => {
  const c = new Championship({ rounds: [{ id: 'b-1-a' }, { id: 'b-2-b' }, { id: 'b-3-c' }] });
  for (const id of 'abcd') c.setName(id, id.toUpperCase());
  c.scoreRound(0, { a: 1, b: 2, c: 3, d: 4 }, ['a', 'b', 'c', 'd']);       // a 10, b 8, c 6, d 5
  c.scoreRound(1, { b: 1, a: 2, d: 3, c: 4 }, ['a', 'b', 'c', 'd']);       // b 10, a 8, d 6, c 5
  const st = c.standings();
  assert.deepEqual(st.map((r) => [r.id, r.points, r.wins]), [['a', 18, 1], ['b', 18, 1], ['c', 11, 0], ['d', 11, 0]], 'à égalité de points, de victoires et de somme des places : l\'identifiant tranche');
  assert.equal(st[0].name, 'A');
  // Une victoire départage deux joueurs à égalité de points.
  const d = new Championship({ rounds: [{ id: 'b-1-a' }, { id: 'b-2-b' }] });
  d.scoreRound(0, { x: 1, y: 2, z: 3 }, ['x', 'y', 'z']);       // x 10, y 8, z 6
  d.scoreRound(1, { z: 1, y: 2, x: null }, ['x', 'y', 'z']);    // z 10, y 8, x 0
  assert.deepEqual(d.standings().map((r) => [r.id, r.points, r.wins]), [['z', 16, 1], ['y', 16, 0], ['x', 10, 1]], 'à égalité de points (z et y), la victoire de manche départage ; x a gagné la 1re manche mais a fini loin');
});
test('un joueur absent d\'une manche (arrivé après) n\'est pas pénalisé : il garde ses points, il n\'en marque pas', () => {
  const c = new Championship({ rounds: [{ id: 'b-1-a' }, { id: 'b-2-b' }] });
  c.scoreRound(0, { a: 1, b: 2 }, ['a', 'b']);
  c.scoreRound(1, { a: 1, b: 2, n: 3 }, ['a', 'b', 'n']);
  assert.equal(c.standings().find((r) => r.id === 'n').points, 6);
  assert.equal(c.standings().find((r) => r.id === 'n').rounds, 1);
});
test('sérialisation : un arrivant en cours de championnat retrouve exactement le même classement ; rien n\'est cru sur parole', () => {
  const c = new Championship({ id: 'zz', rounds: [{ id: 'b-1-a', name: 'Un' }, { id: 'b-2-b', name: 'Deux' }], collisions: true });
  c.setName('a', 'Ana'); c.setName('b', 'Ben');
  c.scoreRound(0, { a: 4000, b: null }, ['a', 'b']);
  const d = Championship.from(JSON.parse(JSON.stringify(c.toJSON())));
  assert.deepEqual(d.standings(), c.standings()); assert.equal(d.collisions, true); assert.equal(d.total, 2); assert.equal(d.played, 1);
  const bad = Championship.from({ rounds: Array.from({ length: 40 }, (_, i) => ({ id: 'b-' + i })), results: [{ n: 5, times: { a: 1 } }, 7], names: { x: 'y'.repeat(99) } });
  assert.equal(bad.total, MAX_ROUNDS); assert.equal(bad.played, 0, 'une manche hors d\'ordre est ignorée');
  assert.ok([...bad.names.values()][0].length <= 20);
});
test('liveOrder : les arrivés d\'abord (par temps), puis les autres par avancement décroissant', () => {
  const o = liveOrder([{ id: 'a', finished: null, prog: 0.5 }, { id: 'b', finished: 4200, prog: 1 }, { id: 'c', finished: null, prog: 0.9 }, { id: 'd', finished: 4100, prog: 1 }, { id: 'e', finished: null, prog: 0.5 }]);
  assert.deepEqual(o.map((e) => e.id), ['d', 'b', 'c', 'a', 'e']);
});
test('playlist : circuits tous différents, du plus facile au plus dur, tirage reproductible ; sélections', () => {
  const builtins = BUILTIN_TRACKS.map((def) => ({ key: 'b-' + def.id + '-x', def }));
  for (const kind of ['all', 'easy', 'medium', 'hard', 'theme']) {
    const pool = poolFor(builtins, kind, { rounds: 4, random: seeded(3) });
    assert.ok(pool.length >= 4, kind);
    const pl = buildPlaylist(pool, { rounds: 4, random: seeded(9) });
    assert.equal(pl.length, 4); assert.equal(new Set(pl.map((p) => p.id)).size, 4, 'tous différents : ' + kind);
    const diff = pl.map((p) => pool.find((x) => x.key === p.id).difficulty);
    assert.deepEqual(diff, [...diff].sort((a, b) => a - b), 'du plus facile au plus dur : ' + kind);
    assert.deepEqual(buildPlaylist(pool, { rounds: 4, random: seeded(9) }), pl, 'reproductible');
  }
  assert.ok(poolFor(builtins, 'easy').every((x) => x.difficulty <= 2));
  assert.ok(poolFor(builtins, 'hard').every((x) => x.difficulty >= 4));
  const theme = poolFor(builtins, 'theme', { rounds: 3, random: seeded(1) });
  assert.equal(new Set(theme.map((x) => x.decor)).size, 1, 'un seul thème');
  assert.equal(buildPlaylist([{ key: 'a', name: 'A', difficulty: 1 }], { rounds: 5 }).length, 1, 'jamais plus de circuits que disponibles');
  assert.ok(buildPlaylist(builtins.map((b) => ({ key: b.key, difficulty: 1 })), { rounds: 99 }).length <= MAX_ROUNDS);
});

console.log('Avancement sur le circuit et grille de départ');
test('avancement : croissant du départ (0) à l\'arrivée (~1) le long du pilote automatique, y compris sur un circuit à plusieurs tours', () => {
  for (const def of [BUILTIN_TRACKS[0], BUILTIN_TRACKS.find((d) => d.laps > 1)]) {
    const track = buildBuiltin(def), sim = new Simulation(track);
    sim.start();
    const bot = new Autopilot(track.path, { latLimit: 56 * 0.8 });
    bot.reset(sim.phys);
    const pt = new ProgressTracker(track.path);
    assert.ok(pt.available);
    let last = -1, worst = 0, fin = false, i = 0;
    for (; i < 120 * 200 && !fin; i++) {
      const ev = sim.step(bot.control(sim.phys));
      if (sim.lost) { sim.rewind(); }
      if (i % 6 === 0) {
        const p = pt.update(sim.phys.pos, pt.lapRange(sim.logic.lap, sim.logic.laps), !!sim.lost);
        worst = Math.max(worst, last - p);
        last = p;
      }
      if (ev && ev.type === 'finish') fin = true;
    }
    assert.ok(fin, def.id + ' : arrivée');
    assert.ok(last > 0.93 && last <= 1, def.id + ' : avancement final ' + last);
    assert.ok(worst < 0.02, def.id + ' : recul maximal ' + worst);
  }
});
test('avancement : sans ligne centrale on retombe sur les checkpoints, et la progression reste entre 0 et 1', () => {
  assert.equal(new ProgressTracker(null).available, false);
  assert.equal(new ProgressTracker(null).update({ x: 0, y: 0, z: 0 }), null);
  assert.equal(checkpointProgress(0, 3, 1, 1), 0);
  assert.equal(checkpointProgress(3, 3, 1, 1), 0.75);
  assert.equal(checkpointProgress(0, 3, 2, 2), 0.5);
  assert.ok(checkpointProgress(99, 3, 9, 1) <= 1);
});
test('grille : les voitures ne se superposent pas, le premier est devant, huit tiennent sur la case de départ', () => {
  const sp = { x: 100, y: 0.4, z: 50, yaw: Math.PI / 2, gs: 1 };
  const g = Array.from({ length: 8 }, (_, k) => gridSpawn(sp, k, 8));
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) assert.ok(Math.hypot(g[i].x - g[j].x, g[i].z - g[j].z) >= 5.4, `${i}/${j} trop proches`);
  const fwd = [-Math.sin(sp.yaw), -Math.cos(sp.yaw)];
  const ahead = (p) => (p.x - sp.x) * fwd[0] + (p.z - sp.z) * fwd[1];
  assert.ok(ahead(g[0]) > ahead(g[GRID_COLS]), 'la deuxième rangée est derrière la première');
  assert.ok(g.slice(0, GRID_COLS).every((p) => Math.abs(ahead(p)) < 1e-6), 'première rangée : sur la ligne de départ');
  assert.ok(g.every((p) => p.yaw === sp.yaw && p.y === sp.y && p.gs === 1), 'même cap, même hauteur');
  assert.ok(Math.abs(gridSpawn(sp, 0, 1).x - sp.x) < 1e-9 && Math.abs(gridSpawn(sp, 0, 1).z - sp.z) < 1e-9, 'seul : exactement au départ');
  const lat = (p) => { const r = [-fwd[1], fwd[0]]; return (p.x - sp.x) * r[0] + (p.z - sp.z) * r[1]; };
  assert.ok(Math.max(...g.slice(0, 4).map(lat)) < 12 && Math.min(...g.slice(0, 4).map(lat)) > -12, 'reste dans les 24 m de la route');
});

// TECH-014 : en multijoueur le retour au checkpoint garde le chrono (RaceSession.respawn : rewind({ keepClock: true })). Une règle de logique « à 6 s : montrer le pont »
// déjà passée était perdue (l'état de la logique revient au checkpoint, le chrono non) : le pont restait caché pour toute la manche.
test('manche (grille de départ, chrono conservé au retour) : une règle « à 6 s : montrer » passée est rejouée, le pont revient ; la grille rend aussi la vitesse de départ', () => {
  const IDLE = { steer: 0, throttle: false, brake: false, drift: false };
  for (const [slot, v0] of [[0, 0], [5, 100]]) {
    const tr = scriptTrack('pont', 'start S3 S3 S3 S3 finish');
    tr.tiles[3].g = 2; tr.tiles[4].g = 2;
    tr.setGroupName(2, 'Pont');
    tr.setLogic({ off: [2], rules: [{ on: ['time', 720], do: [['show', 2]] }] });
    tr.v0 = v0;
    const sim = new Simulation(tr);
    sim.logic.reset();
    const sp = gridSpawn(sim.logic.spawnPoint(), slot, 6);             // comme RaceSession.restart en championnat
    sim.start(sp);
    sim.logic.respawn.snap = sim.logic._snap();
    for (let i = 0; i < 960; i++) sim.step(IDLE);
    assert.ok(!sim.lgc.state.hidden.has(2), 'montré à 8 s');
    sim.rewind({ keepClock: true });
    assert.equal(sim.logic.steps, 960, 'chrono conservé');
    assert.equal(Math.hypot(sim.phys.vel.x, sim.phys.vel.z), v0 / 3.6, `place ${slot} : vitesse de départ rendue (${v0} km/h)`);
    sim.step(IDLE);
    assert.ok(!sim.lgc.state.hidden.has(2), `place ${slot} : la règle passée est rejouée, le pont est montré`);
    for (let i = 0; i < 600; i++) sim.step(IDLE);
    assert.ok(!sim.lgc.state.hidden.has(2), `place ${slot} : toujours montré à 13 s`);
  }
});

console.log('Collisions douces');
const car = (x, z, vx = 0, vz = 0, y = 0) => ({ pos: { x, y, z }, vel: { x: vx, y: 0, z: vz } });
test('deux voitures qui se chevauchent se repoussent ; trop loin ou à une autre hauteur : rien', () => {
  const a = car(0, 0), b = car(1, 0);
  assert.equal(softCollide(a, [b]), 1);
  assert.ok(a.vel.x < 0 && a.pos.x < 0, 'repoussée vers l\'arrière de l\'autre');
  const far = car(0, 0); assert.equal(softCollide(far, [car(2 * CAR_R + 0.01, 0)]), 0); assert.equal(far.vel.x, 0);
  const above = car(0, 0); assert.equal(softCollide(above, [car(0.5, 0, 0, 0, 3)]), 0, 'pont : on passe dessous');
});
test('rattraper une voiture plus lente : la voiture arrière perd de la vitesse relative, sans rebond brutal', () => {
  const rear = car(0, 0, 0, -40), front = car(0, -2, 0, -30);           // 10 m/s de rapprochement (le -z est l'avant)
  let n = 0;
  while (softCollide(rear, [front]) && n++ < 50) { rear.pos.z += rear.vel.z / 120; front.pos.z += front.vel.z / 120; }
  assert.ok(rear.vel.z > -40 && rear.vel.z < -25, 'vitesse arrière réduite mais pas inversée : ' + rear.vel.z);
  assert.ok(n < 40, 'le contact finit vite : ' + n + ' pas');
});
test('la poussée par pas est plafonnée (douce), même enfoncée de moitié', () => {
  const a = car(0, 0), b = car(0.3, 0);
  const v0 = a.vel.x; softCollide(a, [b]);
  assert.ok(Math.abs(a.vel.x - v0) <= MAX_DV_STEP + 1e-9, 'Δv ' + (a.vel.x - v0));
});
test('deux voitures exactement superposées (même grille) se séparent, sans NaN', () => {
  const a = car(10, 10), b = car(10, 10);
  softCollide(a, [b]); softCollide(b, [a]);
  assert.ok([a.pos.x, a.pos.z, a.vel.x, a.vel.z].every(Number.isFinite));
  assert.ok(Math.hypot(a.vel.x, a.vel.z) > 0);
  const c = car(10, 10, 0, -20); softCollide(c, [car(10, 10)]); assert.ok([c.vel.x, c.vel.z].every(Number.isFinite));
});
test('échange symétrique : chacun applique sa moitié, la quantité de mouvement totale ne dérive pas', () => {
  const a = car(0, 0, 10, 0), b = car(1.6, 0, -10, 0);
  const sum0 = a.vel.x + b.vel.x;
  softCollide(a, [{ pos: b.pos, vel: b.vel }]); softCollide(b, [{ pos: a.pos, vel: a.vel }]);
  assert.ok(Math.abs(a.vel.x + b.vel.x - sum0) < 1.0, 'somme ' + (a.vel.x + b.vel.x));
  assert.ok(a.vel.x < 10 && b.vel.x > -10, 'ils se freinent mutuellement');
});

test('collisions unifiées (E16) : avec 160 ms de retard d\'affichage, les deux joueurs voient le contact au même instant (et au bon), au lieu de 0,3 s et 1,4 s', () => {
  // A (40 m/s) rattrape B (30 m/s), 10 m devant, sur la même ligne : le vrai contact est à t ≈ 0,77 s. Chaque joueur voit l'autre avec D de retard.
  const D = 0.16, dt = 1 / 120, stateAt = (x0, v, t) => ({ pos: { x: x0 + v * t, y: 0, z: 0 }, vel: { x: v, y: 0, z: 0 } });
  const A = (t) => stateAt(-10, 40, t), B = (t) => stateAt(0, 30, t);
  const touch = (me, other) => softCollide({ pos: { ...me.pos }, vel: { ...me.vel } }, [other]) > 0;
  const firstContact = (lead) => {
    let ta = null, tb = null;
    for (let t = 0; t < 3 && (ta == null || tb == null); t += dt) {
      if (ta == null && touch(A(t), lead ? presentState(B(t - D), D) : B(t - D))) ta = t;
      if (tb == null && touch(B(t), lead ? presentState(A(t - D), D) : A(t - D))) tb = t;
    }
    return { ta, tb };
  };
  const truth = (10 - 2 * CAR_R) / 10;
  const old = firstContact(false), now = firstContact(true);
  assert.ok(old.ta < truth - 0.4 && old.tb > truth + 0.5, `sans rattrapage : contact vu à ${old.ta.toFixed(2)} s et ${old.tb.toFixed(2)} s`);
  assert.ok(Math.abs(now.ta - now.tb) <= 2 * dt, `les deux le voient ensemble : ${now.ta.toFixed(3)} / ${now.tb.toFixed(3)}`);
  assert.ok(Math.abs(now.ta - truth) <= 2 * dt, 'au bon moment');
  assert.deepEqual(presentState({ pos: { x: 0, y: 0, z: 0 }, vel: { x: 10, y: 0, z: 0 } }, 9).pos.x, 10 * MAX_LEAD_S, 'retard plafonné');
});

// ---- Salon : réseau simulé en mémoire --------------------------------------------------------------------------------
function lan(ids, { code = 'ABC234' } = {}) {
  const clock = { t: 1000 };
  const reg = new Map(), rooms = [], cut = new Set(), sigCut = new Set(), timers = [];
  const sigFor = (id) => {
    const sig = new Emitter(); sig.peers = new Map(); sig.id = id;
    sig.join = async (meta) => {
      if (cut.has(id) || sigCut.has(id)) throw new Error('réseau coupé');
      sig.meta = meta; for (const [oid, o] of reg) sig.peers.set(oid, o.meta); reg.set(id, sig); for (const [oid, o] of reg) if (oid !== id) { o.peers.set(id, meta); o.emit('join', id, meta); }
    };
    sig.track = (meta) => { sig.meta = meta; if (reg.get(id) !== sig) return; for (const [oid, o] of reg) if (oid !== id) { o.peers.set(id, meta); o.emit('meta', id, meta); } };      // (signalisation fermée : rien ne part)
    sig.send = () => true;
    sig.leave = () => { reg.delete(id); for (const o of reg.values()) { o.peers.delete(id); o.emit('leave', id); } };
    return sig;
  };
  const makeMesh = ({ selfId, handlers }) => ({
    selfId, handlers, sent: [],
    addPeer() {}, removePeer() {}, closeAll() {}, broadcastState() {},
    sendCtl(msg, to) {
      if (cut.has(selfId)) return;                                       // réseau coupé : rien ne part
      const m = JSON.parse(JSON.stringify(msg)); this.sent.push([m, to]);
      for (const r of [...rooms]) if (r.selfId !== selfId && !r.closed && !cut.has(r.selfId) && (!to || r.selfId === to)) r._onMessage(selfId, 'ctl', m);
    },
    setSignaling() {},
  });
  const opts = (name, selfId, identity = null) => ({ name, selfId, code, ...(identity ? { identity } : {}), makeSignaling: ({ selfId: s }) => sigFor(s), makeMesh, now: () => clock.t, schedule: (fn, ms) => timers.push({ fn, at: clock.t + ms }) });
  // Les preuves d'identité (TECH-040, Web Crypto) sont asynchrones : on attend qu'aucune salle n'en ait plus en cours.
  // (en temps réel, pas en tours de boucle : sous la charge de « npm test », une signature peut prendre bien plus de tours)
  const settle = async () => {
    const until = process.hrtime.bigint() + 20000000000n;
    for (let calm = 0; process.hrtime.bigint() < until;) {
      await new Promise((r) => globalThis.setImmediate(r));
      if (rooms.some((r) => r._crypto)) calm = 0; else if (++calm >= 3) return;
    }
    throw new Error('preuves d\'identité toujours en attente');
  };
  const open = async () => { for (const r of rooms) for (const o of rooms) if (r !== o && !r.closed && !o.closed && !cut.has(r.selfId) && !cut.has(o.selfId) && r.members.has(o.selfId) && r.members.get(o.selfId).link !== 'away') r._onLink(o.selfId, 'open'); await settle(); };
  const env = { clock, rooms, open, settle, events: {}, timers };
  // Coupure réseau d'un joueur (sans « bye ») : il disparaît de l'annuaire des autres, sa signalisation se ferme chez lui, et ses liaisons de jeu tombent
  // aussi (plus rien ne passe : sendCtl ci-dessus). Depuis TECH-046, c'est la chute de la LIAISON (et non celle de l'annuaire) qui met une place en attente ;
  // le vrai transport la signale par la fermeture des canaux ou par le silence (Room._checkLinks) ; ce faux le dit tout de suite.
  env.cut = (id) => {
    cut.add(id);
    const sig = reg.get(id);
    reg.delete(id);
    for (const o of reg.values()) { o.peers.delete(id); o.emit('leave', id); }
    if (sig) sig.emit('closed', 'réseau coupé');
    const me = rooms.find((r) => r.selfId === id);
    for (const r of rooms) {
      if (r.closed || r === me) continue;
      if (r.members.has(id) && r.members.get(id).link === 'open') r._onLink(id, 'closed');
      if (me && !me.closed && me.members.has(r.selfId) && me.members.get(r.selfId).link === 'open') me._onLink(r.selfId, 'closed');
    }
  };
  env.heal = (id) => { cut.delete(id); };
  // Coupure de la SIGNALISATION seule (TECH-046) : il sort de l'annuaire et sa signalisation se ferme, mais ses liaisons de jeu continuent (sendCtl passe).
  env.cutSignaling = (id) => {
    sigCut.add(id);
    const sig = reg.get(id);
    reg.delete(id);
    for (const o of reg.values()) { o.peers.delete(id); o.emit('leave', id); }
    if (sig) sig.emit('closed', 'signalisation coupée');
  };
  env.healSignaling = (id) => { sigCut.delete(id); };
  // Fait avancer l'horloge en exécutant les tentatives de reconnexion dues.
  env.advance = async (ms, step = 100) => {
    const end = clock.t + ms;
    while (clock.t < end) {
      clock.t = Math.min(end, clock.t + step);
      for (const t of timers.filter((x) => x.at <= clock.t)) { timers.splice(timers.indexOf(t), 1); await t.fn(); }
      for (const r of rooms) if (!r.closed) r._cupTick();
    }
  };
  const spy = (r) => {
    const ev = env.events[r.selfId] = { start: [], round: [], stop: 0, wait: [], cup: 0 };
    r.on('start', (e) => ev.start.push(e)); r.on('cupround', (e) => ev.round.push(e)); r.on('cupstop', () => ev.stop++); r.on('cupwait', (e) => ev.wait.push(e)); r.on('cup', () => ev.cup++);
    // (une course commencée se termine par une arrivée, et le joueur revient au salon : comme l'interface le fait)
  };
  env.add = async (name, id, identity = null) => { const r = rooms.length ? await Room.join(code, opts(name, id, identity)) : await Room.create(opts(name, id, identity)); rooms.push(r); spy(r); return r; };
  env.end = () => { for (const r of rooms) r.leave(); };
  return env;
}
const ROUNDS = [{ id: 'b-un-a1', name: 'Un' }, { id: 'b-deux-b2', name: 'Deux' }];

console.log('Chocs entre voitures : forme, frottement, rotation, effets (0.33.0)');
{
  const N = { x: 0, y: 0, z: -1 }, S = { x: 0, y: 0, z: 1 }, E = { x: 1, y: 0, z: 0 };
  const cap = (x, z, vx = 0, vz = 0, fwd = N) => ({ pos: { x, y: 0, z }, vel: { x: vx, y: 0, z: vz }, fwd });
  const touches = (a, b) => softCollide({ ...a, pos: { ...a.pos }, vel: { ...a.vel } }, [b]) > 0;
  // Deux joueurs, chacun applique sa part (sans retard), comme RaceSession._collide ; renvoie les vitesses finales et la rotation cumulée.
  const duel = (A, B, steps = 360) => {
    const mA = new Map(), mB = new Map(); let spinA = 0, spinB = 0;
    for (let i = 0; i < steps; i++) {
      const sA = { pos: { ...A.pos }, vel: { ...A.vel }, fwd: A.fwd }, sB = { pos: { ...B.pos }, vel: { ...B.vel }, fwd: B.fwd }, oA = {}, oB = {};
      softCollide(A, [{ id: 'b', ...sB }], { memo: mA, out: oA }); softCollide(B, [{ id: 'a', ...sA }], { memo: mB, out: oB });
      spinA += oA.spin || 0; spinB += oB.spin || 0;
      for (const c of [A, B]) { c.pos.x += c.vel.x / 120; c.pos.z += c.vel.z / 120; }
    }
    return { A, B, spinA, spinB };
  };
  test('forme réelle : une capsule de 4,6 × 2 m orientée comme la voiture (par l\'arrière : contact à 4,6 m ; côte à côte : à 2 m) ; sans orientation, le disque d\'avant', () => {
    const L = 2 * (CAR_HALF_LEN + CAR_HALF_W), W = 2 * CAR_HALF_W;
    assert.equal(L, 4.6); assert.equal(W, 2);
    assert.ok(touches(cap(0, L - 0.05), cap(0, 0)) && !touches(cap(0, L + 0.05), cap(0, 0)), 'l\'une derrière l\'autre');
    assert.ok(touches(cap(W - 0.05, 0), cap(0, 0)) && !touches(cap(W + 0.05, 0), cap(0, 0)), 'côte à côte');
    assert.ok(!touches(cap(2.2, 0), cap(0, 0)), 'à 2,2 m côte à côte, plus de « pare-chocs invisible » (le disque se touchait à 2,3 m)');
    assert.ok(touches(cap(0, 4), cap(0, 0)) && !touches(car(0, 4), car(0, 0)), 'à 4 m l\'une derrière l\'autre : la capsule touche, le disque ne voyait rien (2 m d\'enfoncement)');
    assert.ok(touches(cap(2.8, 0, 0, 0, E), cap(0, 0)) && !touches(cap(3.5, 0, 0, 0, E), cap(0, 0)), 'en travers : le nez de l\'une contre le flanc de l\'autre');
  });
  test('points les plus proches de deux segments ; parallèles : le milieu de la partie commune (pas un bout)', () => {
    assert.deepEqual(segClosest(0, -1, 0, 1, 3, -1, 3, 1).map((v) => +v.toFixed(6)), [0, 0, 3, 0]);
    assert.deepEqual(segClosest(0, -1, 0, 1, 2, 0.5, 2, 3).map((v) => +v.toFixed(6)), [0, 0.75, 2, 0.75], 'chevauchement de [0,5 ; 1] : milieu 0,75');
    assert.deepEqual(segClosest(-1, 0, 1, 0, 0, 2, 0, 5).map((v) => +v.toFixed(6)), [0, 0, 0, 2], 'en T');
  });
  test('rattrapage par l\'arrière : même échange qu\'avant (pas doublé), aucune rotation ; frontal 2 × 45 m/s : les voitures REBONDISSENT (avant : elles se traversaient)', () => {
    const r = duel(cap(0, 8, 0, -40), cap(0, 0, 0, -30));
    assert.ok(Math.abs(r.A.vel.z + 33.25) < 0.6 && Math.abs(r.B.vel.z + 36.75) < 0.6, `${r.A.vel.z.toFixed(2)} / ${r.B.vel.z.toFixed(2)}`);
    assert.ok(Math.abs(r.spinA) < 0.01 && Math.abs(r.spinB) < 0.01, 'choc centré : pas de rotation');
    for (const v of [30, 45]) {
      const h = duel(cap(0, 10, 0, -v), cap(0, -10, 0, v, S));
      assert.ok(h.A.vel.z > 0 && h.B.vel.z < 0, `frontal 2 × ${v} : renvoyées (${h.A.vel.z.toFixed(1)} / ${h.B.vel.z.toFixed(1)})`);
      assert.ok(Math.abs(h.A.vel.z - RESTITUTION * v) < 1.5 && Math.abs(h.A.vel.z + h.B.vel.z) < 0.5, 'rebond ≈ restitution, symétrique');
    }
  });
  test('choc décentré : la voiture touchée tourne (sens physique), jamais plus de MAX_SPIN_STEP par pas ; le coup de cap est borné', () => {
    // A roule doucement vers −z ; B l'emboutit par la gauche, sur l'arrière : l'arrière de A part vers +x, son nez vers −x : son cap augmente (fwd = (−sin cap, −cos cap)).
    const h = duel(cap(0, 0, 0, -1), cap(-6, 1.6, 20, 0, E), 120);
    assert.ok(h.spinA > 0.3, 'A tourne : ' + h.spinA.toFixed(2));
    const me = cap(0, 0, 0, -1), out = {}, memo = new Map();
    let worst = 0;
    for (let i = 0; i < 60; i++) { softCollide(me, [{ id: 'x', pos: { x: -2.6, y: 0, z: 1.6 }, vel: { x: 60, y: 0, z: 0 }, fwd: E }], { memo, out }); worst = Math.max(worst, Math.abs(out.spin || 0)); }
    assert.ok(worst <= MAX_SPIN_STEP + 1e-9, 'rotation par pas bornée : ' + worst);
    assert.equal(yawKick(100), MAX_YAW_STEP); assert.equal(yawKick(-100), -MAX_YAW_STEP); assert.equal(yawKick(NaN), 0);
  });
  test('frottement : deux voitures pressées l\'une contre l\'autre se freinent (la plus rapide ralentit, la plus lente est entraînée), sans jamais inverser la glissade', () => {
    const A = cap(1.9, 0, 0, -40), B = cap(0, 0, 0, -30), mA = new Map(), mB = new Map();
    for (let i = 0; i < 60; i++) {
      A.vel.x = -1; B.vel.x = 1;                                         // chacun braque vers l'autre (les deux restent au contact)
      const sA = { pos: { ...A.pos }, vel: { ...A.vel }, fwd: N }, sB = { pos: { ...B.pos }, vel: { ...B.vel }, fwd: N };
      softCollide(A, [{ id: 'b', ...sB }], { memo: mA }); softCollide(B, [{ id: 'a', ...sA }], { memo: mB });
      for (const c of [A, B]) { c.pos.x += c.vel.x / 120; c.pos.z += c.vel.z / 120; }
    }
    assert.ok(A.vel.z > -40 && B.vel.z < -30, `frottés : ${A.vel.z.toFixed(2)} / ${B.vel.z.toFixed(2)}`);
    assert.ok(A.vel.z < B.vel.z + 1e-9, 'la plus rapide reste devant ou à égalité : la glissade n\'est jamais inversée');
  });
  test('bot (voiture fixe) : on prend tout le choc et on rebondit ; Δv par pas toujours bornée', () => {
    const A = cap(0, 6, 0, -30), memo = new Map(); let worst = 0;
    for (let i = 0; i < 120; i++) { const v = { ...A.vel }; softCollide(A, [{ id: 'bot:1', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, fwd: N, fixed: true }], { memo }); worst = Math.max(worst, Math.hypot(A.vel.x - v.x, A.vel.z - v.z)); A.pos.z += A.vel.z / 120; }
    assert.ok(Math.abs(A.vel.z - 30 * RESTITUTION) < 1, 'renvoyé à ≈ restitution × 30 m/s : ' + A.vel.z.toFixed(2));
    assert.ok(worst <= MAX_DV_TOTAL + 1e-9);
  });
  test('effets : un contact NEUF est signalé une fois (force d\'approche, point de contact, normale), pas à chaque pas ; le frottement est mesuré', () => {
    const A = cap(0, 4.7, 0, -20), memo = new Map(), seen = [];
    for (let i = 0; i < 30; i++) { const out = {}; softCollide(A, [{ id: 'b', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: -5 }, fwd: N }], { memo, out }); seen.push(...out.fresh); A.pos.z += A.vel.z / 120; }
    assert.equal(seen.length, 1);
    assert.ok(Math.abs(seen[0].impact - 15) < 0.5 && Math.abs(seen[0].nz - 1) < 1e-6 && seen[0].z > 1 && seen[0].z < 3.5, JSON.stringify(seen[0]));
  });
}

console.log('Championnat : protocole du salon');
await test('un championnat de bout en bout : départ commun sur la grille, arrivées, clôture, manche suivante, classement final', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  assert.equal(b.startCup({ rounds: ROUNDS }), false, 'un invité ne lance pas de championnat');
  assert.equal(a.startCup({ rounds: [] }), false); assert.equal(a.startCup({ rounds: [{ id: 'u:abc' }] }), false, 'pas de circuit à code ici');
  assert.equal(a.startCup({ rounds: ROUNDS, collisions: true }), true);
  for (const [i, r] of [a, b, c].entries()) {
    const st = env.events[r.selfId].start; assert.equal(st.length, 1, r.selfId);
    assert.deepEqual([st[0].trackId, st[0].cup.n, st[0].cup.total, st[0].cup.slot, st[0].cup.count, st[0].cup.collisions], ['b-un-a1', 0, 2, i, 3, true]);
    assert.equal(st[0].startLocal, 1000 + 4000);
    assert.equal(r.cup.names.get('b'), 'Ben', 'les noms voyagent avec la manche');
  }
  // Arrivées : b puis c ; la manche reste ouverte tant qu'Ana roule.
  assert.equal(b.reportFinish(4100), true); assert.equal(b.reportFinish(4000), false, 'un seul temps par manche');
  c.reportFinish(4300);
  assert.equal(a.cupState.phase, 'racing');
  assert.deepEqual(a.liveEntries(() => 0.5).map((e) => [e.id, e.finished]), [['a', null], ['b', 4100], ['c', 4300]]);
  a.reportFinish(3900);
  for (const r of [a, b, c]) {
    const ev = env.events[r.selfId].round; assert.equal(ev.length, 1, r.selfId);
    assert.deepEqual(ev[0].result.order, ['a', 'b', 'c']); assert.deepEqual(ev[0].result.points, { a: 10, b: 8, c: 6 });
    assert.equal(ev[0].final, false); assert.equal(ev[0].nextIn, RESULTS_MS); assert.equal(r.cupState.phase, 'results');
  }
  // Manche suivante : pas avant la fin du délai, puis départ pour tous (la grille suit le classement).
  env.clock.t += RESULTS_MS - 1; a._cupTick(); assert.equal(env.events.a.start.length, 1);
  env.clock.t += 1; a._cupTick();
  for (const r of [a, b, c]) { const st = env.events[r.selfId].start; assert.equal(st.length, 2, r.selfId); assert.deepEqual([st[1].trackId, st[1].cup.n], ['b-deux-b2', 1]); }
  assert.deepEqual(env.events.a.start[1].cup.roster, ['a', 'b', 'c'], 'le meilleur devant');
  // Deuxième manche : Cléo gagne, Ana abandonne (pas de temps) : clôturée par le délai de grâce.
  c.reportFinish(5000); b.reportFinish(5200);
  env.clock.t += FINISH_GRACE_MS; a._cupTick(); assert.equal(env.events.a.round.length, 1, 'pas encore : la grâce est « plus de 30 s »');
  env.clock.t += 1; a._cupTick();
  const fin = env.events.b.round[1];
  assert.equal(fin.final, true); assert.equal(fin.nextIn, 0);
  assert.deepEqual(fin.result.order, ['c', 'b', 'a']); assert.equal(fin.result.times.a, null);
  assert.deepEqual(fin.standings.map((r) => [r.id, r.points, r.wins]), [['c', 16, 1], ['b', 16, 0], ['a', 10, 1]], 'c et b à égalité : la victoire de manche de c les départage');
  for (const r of [a, b, c]) { assert.equal(r.cup.finished, true); assert.equal(r.cupState.phase, 'done'); }
  env.clock.t += 60000; a._cupTick(); assert.equal(env.events.a.start.length, 2, 'championnat fini : plus de manche');
  env.end();
});
await test('un joueur qui quitte ne bloque pas la manche ; si c\'est l\'hôte, l\'identifiant le plus petit prend la suite et clôt', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  c.leave();                                                               // Cléo part : plus rien à attendre d'elle
  b.reportFinish(4000);
  assert.equal(env.events.a.round.length, 0, 'Ana roule encore');
  a.leave();                                                               // l'hôte part
  assert.equal(b.isHost, true);
  b._cupTick();
  const ev = env.events.b.round; assert.equal(ev.length, 1, 'la manche est close par le nouvel hôte');
  assert.deepEqual(ev[0].result.order, ['b', 'a', 'c']); assert.deepEqual(ev[0].result.points, { b: 10, a: 0, c: 0 });
  env.clock.t += RESULTS_MS; b._cupTick();
  assert.equal(env.events.b.start.length, 2, 'le nouvel hôte lance la manche suivante');
  assert.deepEqual(env.events.b.start[1].cup.roster, ['b'], 'seul sur la grille');
  b.leave();
});
console.log('Reconnexion (E16)');
await test('coupure de 10 s en pleine manche : la place est gardée, la manche attend, l\'arrivée annoncée pendant la coupure compte, à sa place', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  env.cut('b');
  assert.equal(b.reconnecting, true, 'Ben se sait coupé'); assert.equal(b.closed, false, 'il reste dans la salle, sa course continue');
  assert.equal(a.members.get('b').link, 'away', 'chez l\'hôte : « reconnexion », pas « parti »');
  assert.equal(b.reportFinish(4050), true, 'Ben finit pendant la coupure (personne ne le sait encore)');
  a.reportFinish(4100); c.reportFinish(4300);
  await env.advance(3000);
  assert.equal(a.cupState.phase, 'racing', 'la manche attend Ben (place gardée)');
  await env.advance(7000);
  env.heal('b');
  await env.advance(RETRY_MS[RETRY_MS.length - 1] + 200);
  assert.equal(b.reconnecting, false, 'Ben est revenu'); assert.equal(a.members.get('b').link, 'connecting');
  await env.open();                                                                  // les liaisons se refont : hello, état complet, arrivée renvoyée
  const ev = env.events.a.round; assert.equal(ev.length, 1, 'la manche se clôt dès que l\'hôte a l\'arrivée de Ben');
  assert.deepEqual(ev[0].result.order, ['b', 'a', 'c'], 'Ben, plus rapide, gagne la manche malgré la coupure');
  assert.equal(env.events.b.round.length, 1, 'Ben reçoit la clôture comme les autres');
  assert.deepEqual(b.cup.standings().map((r) => [r.id, r.points]), [['b', 10], ['a', 8], ['c', 6]]);
  assert.equal(env.events.b.start.length, 1, 'aucun nouveau départ ne lui a été imposé : sa course a simplement continué');
  env.end();
});
await test('l\'état renvoyé au retour complète les arrivées manquées, sans remettre la manche à zéro', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  env.cut('c');
  b.reportFinish(4000);                                                        // Cléo ne le voit pas : elle est coupée
  assert.equal(c.cupState.finishes.has('b'), false);
  env.heal('c'); await env.advance(RETRY_MS[0] + 50); await env.open();
  assert.equal(c.cupState.finishes.get('b'), 4000, 'l\'arrivée de Ben est rattrapée');
  assert.equal(c.cupState.n, 0); assert.equal(env.events.c.start.length, 1);
  env.end();
});
await test('coupure trop longue : au-delà de 20 s la place est rendue, la manche se clôt sans lui ; lui sort de la salle', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  env.cut('b');
  a.reportFinish(4100);
  await env.advance(RESUME_MS - 500);
  assert.equal(env.events.a.round.length, 0, 'encore dans les 20 s');
  await env.advance(1000);
  assert.equal(a.members.has('b'), false, 'place rendue');
  assert.deepEqual(env.events.a.round[0].result.order, ['a', 'b']);
  await env.advance(5000);
  assert.equal(b.closed, true, 'Ben, toujours coupé, a fini par sortir');
  env.end();
});
await test('l\'hôte coupé trop longtemps : le suivant fait l\'intérim dès la coupure et se marque (hostover) ; l\'ancien, revenu après 20 s, ne reprend pas la main ; le championnat se termine', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  const retry = a.schedule; a.schedule = () => {};          // Ana reste coupée sans abandonner (ses tentatives sont mises de côté)
  env.cut('a');
  b.reportFinish(4000); c.reportFinish(4200);
  // TECH-010 : pendant l'absence d'Ana (place gardée), Ben, le suivant dans l'ordre d'arrivée, fait l'intérim : la manche n'attend pas la fin de ses 20 s.
  assert.equal(b.isHost, true, 'pendant la coupure, Ben (le suivant dans l\'ordre d\'arrivée) fait l\'intérim'); assert.equal(c.hostId, 'b');
  assert.equal(b.meta.host, true, 'il se marque hôte (drapeau republié)');
  await env.advance(RESUME_MS + 400);
  assert.equal(b.isHost, true); assert.equal(b.meta.host, true, 'Ana partie pour de bon : Ben reste l\'hôte');
  assert.equal(env.events.b.round.length, 1, 'il clôt la manche');
  env.heal('a'); a.schedule = retry; a._retry(0);           // Ana revient après coup
  await env.advance(RETRY_MS[0] + 100);
  assert.equal(a.reconnecting, false);
  await env.open();
  assert.equal(a.meta.host, false, 'revenue, Ana ne se dit plus hôte'); assert.equal(a.isHost, false); assert.equal(c.hostId, 'b'); assert.equal(a.hostId, 'b');
  assert.equal(a.cup.played, 1, 'elle reçoit le championnat du nouvel hôte (la manche close en son absence)');
  await env.advance(RESULTS_MS + 500);
  assert.equal(env.events.b.start.length, 2, 'Ben lance la manche suivante');
  assert.equal(env.events.a.start.length, 2, 'Ana y part aussi');
  b.reportFinish(5000); c.reportFinish(5100); a.reportFinish(5200);
  await env.advance(FINISH_GRACE_MS + 1000);
  for (const r of [a, b, c]) assert.equal(r.cup.finished, true, 'fin de championnat correcte chez tous : ' + r.selfId);
  assert.deepEqual(c.cup.standings().map((r) => r.id), ['b', 'c', 'a']);
  assert.deepEqual(a.cup.standings(), c.cup.standings(), 'le même classement chez l\'ancien hôte');
  env.end();
});
await test('hôte qui recharge sa page en pleine manche (TECH-010) : le suivant fait l\'intérim et clôt à temps ; revenu avec son secret, l\'hôte reprend le rôle et l\'état du championnat ; une seule manche suivante', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  a.reportFinish(3900);
  const key = a.resumeInfo().key;                                  // (ce que son onglet garde)
  env.cut('a'); a._dispose();                                      // l\'onglet d\'Ana se ferme sans « au revoir » ; elle recharge
  b.reportFinish(4000); c.reportFinish(4100);
  await env.advance(1500);
  assert.equal(b.isHost, true, 'Ben fait l\'intérim'); assert.equal(c.hostId, 'b');
  assert.equal(env.events.b.round.length, 1, 'la manche est close à temps (Ana a fini avant de partir, sa place n\'est pas attendue)');
  assert.equal(b.cup.results[0].times.a, 3900, 'son temps, annoncé avant sa coupure, compte');
  env.heal('a');
  const a2 = await env.add('Ana', 'a', key);                       // elle revient : même identifiant, même secret
  await env.open(); await env.advance(1500);
  assert.equal(a2.isHost, true, 'revenue avec son secret, elle reprend le rôle'); assert.equal(b.isHost, false); assert.equal(b.hostId, 'a'); assert.equal(c.hostId, 'a');
  assert.equal(b.meta.host, false, 'Ben retire son drapeau'); assert.equal(a2.meta.host, true);
  assert.equal(a2.cup.played, 1, 'elle a l\'état du championnat (manche close pendant l\'intérim)');
  await env.advance(RESULTS_MS + 500);
  assert.deepEqual([env.events.a.start.length, env.events.b.start.length, env.events.c.start.length], [1, 2, 2], 'la manche 1 part une seule fois pour chacun (Ana revenue : la sienne ; Ben et Cléo : la deuxième)');
  assert.equal(env.events.b.start[1].cup.n, 1, 'la manche 1 part (une fois)');
  } finally { env.end(); }
});
await test('signalisation de l\'hôte coupée en pleine manche (TECH-046) : ses liaisons marchent, personne n\'est « absent », il clôt la manche', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  env.cutSignaling('a');
  assert.equal(a.reconnecting, true, 'Ana se sait sans signalisation');
  assert.equal(b.members.get('a').link, 'open', 'chez Ben, Ana reste reliée'); assert.equal(a.members.get('b').link, 'open', 'chez Ana, Ben aussi');
  assert.deepEqual(a.cupRoster().sort(), ['a', 'b', 'c'], 'tout le monde reste sur la grille');
  b.reportFinish(4000); c.reportFinish(4100); a.reportFinish(4200);
  assert.equal(env.events.b.round.length, 1, 'l\'hôte clôt la manche par ses liaisons, malgré sa signalisation coupée');
  assert.deepEqual(env.events.c.round[0].result.order, ['b', 'c', 'a']);
  env.healSignaling('a'); await env.advance(RETRY_MS[0] + 100);
  assert.equal(a.reconnecting, false, 'signalisation retrouvée'); assert.equal(b.members.get('a').link, 'open', 'liaison jamais refaite : elle n\'était pas tombée');
  env.end();
});
test('mémoire de la place (onglet rechargé) : identifiant et secret de reprise gardés 20 s pour ce salon seulement (TECH-040)', () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const key = { pub: 'P'.repeat(120), jwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y', d: 'd' } };
  saveResume({ code: 'ABC234', selfId: 'id-1', key }, store, 1000);
  assert.deepEqual(loadResume('ABC234', store, 1000 + RESUME_MS - 1), { code: 'ABC234', selfId: 'id-1', key, at: 1000 });
  saveResume({ code: 'ABC234', selfId: 'id-1', token: '0123456789abcdef' }, store, 1000);
  assert.equal(loadResume('ABC234', store, 1100), null, 'l\'ancien format (jeton seul) ne rend plus de place');
  saveResume({ code: 'ABC234', selfId: 'id-1', key }, store, 1000);
  assert.equal(loadResume('XYZ789', store, 1500), null, 'un autre salon');
  assert.equal(loadResume('ABC234', store, 1000 + RESUME_MS), null, 'trop tard');
  clearResume(store); assert.equal(loadResume('ABC234', store, 1100), null);
  assert.equal(loadResume('ABC234', { getItem: () => { throw new Error('refusé'); } }, 0), null, 'stockage refusé : pas d\'erreur');
});

await test('plafond : une manche qui ne se termine jamais est close au bout de 10 minutes', async () => {
  const env = lan(); const a = await env.add('Ana', 'a'); await env.add('Ben', 'b');
  await env.open(); a.startCup({ rounds: ROUNDS });
  env.clock.t += MAX_ROUND_MS + 4000; a._cupTick(); assert.equal(env.events.a.round.length, 0, 'dix minutes depuis le « GO », pas avant');
  env.clock.t += 1; a._cupTick();
  assert.deepEqual(env.events.a.round[0].result.points, { a: 0, b: 0 });
  env.end();
});
await test('seul l\'hôte conduit le championnat : messages d\'un invité, mauvaise manche, joueur hors grille, temps absurdes ignorés', async () => {
  const env = lan(); const a = await env.add('Ana', 'a'); await env.add('Ben', 'b'); const c = await env.add('Cléo', 'c');
  await env.open(); a.startCup({ rounds: ROUNDS });
  const e = a.epoch;                                                            // (NET_VER 5 : les messages de course portent leur époque)
  const before = env.events.c.start.length;
  c._onMessage('b', 'ctl', { k: 'round', e, n: 1, roster: ['a', 'b', 'c'], names: {}, startIn: 4000 });
  c._onMessage('b', 'ctl', { k: 'rend', e, n: 0, times: { a: 1, b: 2, c: 3 }, nextIn: 5 });
  c._onMessage('b', 'ctl', { k: 'cupstop', e });
  c._onMessage('b', 'ctl', { k: 'cup', e, cup: { rounds: [{ id: 'b-x-1' }] } });
  assert.equal(env.events.c.start.length, before); assert.equal(c.cupState.phase, 'racing'); assert.equal(env.events.c.stop, 0); assert.equal(c.cup.total, 2);
  // Messages de l'hôte d'une AUTRE époque (lancement précédent, ou à venir) : ignorés (TRANS-05).
  c._onMessage('a', 'ctl', { k: 'cupstop', e: e - 1 }); c._onMessage('a', 'ctl', { k: 'rend', e: e - 1, n: 0, times: { a: 1 }, nextIn: 5 });
  c._onMessage('a', 'ctl', { k: 'round', e: e + 1, n: 1, roster: ['a', 'b', 'c'], names: {}, startIn: 4000 });
  assert.equal(env.events.c.stop, 0); assert.equal(c.cupState.phase, 'racing'); assert.equal(c.cupState.n, 0); assert.equal(env.events.c.start.length, before);
  a._onMessage('b', 'ctl', { k: 'finish', e: e - 1, steps: 4000, rn: 0 }); assert.equal(a.cupState.finishes.size, 0, 'arrivée d\'un autre lancement');
  a._onMessage('b', 'ctl', { k: 'finish', e, steps: 4000, rn: 1 }); assert.equal(a.cupState.finishes.size, 0, 'mauvais numéro de manche');
  a._onMessage('zzz', 'ctl', { k: 'finish', e, steps: 4000, rn: 0 }); assert.equal(a.cupState.finishes.size, 0, 'hors grille');
  a._onMessage('b', 'ctl', { k: 'finish', e, steps: -3, rn: 0 }); a._onMessage('b', 'ctl', { k: 'finish', e, steps: 1e12, rn: 0 }); a._onMessage('b', 'ctl', { k: 'finish', e, steps: 'x', rn: 0 });
  assert.equal(a.cupState.finishes.size, 0, 'temps absurdes');
  a._onMessage('b', 'ctl', { k: 'finish', e, steps: 4000 });                       // temps du mode libre : sans effet en championnat
  assert.equal(a.cupState.finishes.size, 0); assert.equal(a.results.size, 0);
  a._onMessage('b', 'ctl', { k: 'finish', e, steps: 4000, rn: 0 }); a._onMessage('b', 'ctl', { k: 'finish', e, steps: 3000, rn: 0 });
  assert.equal(a.cupState.finishes.get('b'), 4000, 'le premier temps compte');
  // L'hôte envoie des temps pour des joueurs hors grille ou absurdes dans « rend » : nettoyés.
  c._onMessage('a', 'ctl', { k: 'rend', e, n: 0, times: { a: 3000, b: -1, c: 1e12, intrus: 10 }, nextIn: 5000 });
  assert.deepEqual(env.events.c.round[0].result.times, { a: 3000, b: null, c: null });
  c._onMessage('a', 'ctl', { k: 'rend', e, n: 0, times: { a: 1 }, nextIn: 5000 }); assert.equal(env.events.c.round.length, 1, 'une manche close ne se clôt pas deux fois');
  env.end();
});
await test('un résultat manqué est rattrapé au départ suivant ; arrêter le championnat remet tout le monde au salon', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  // Ben « manque » la clôture de la manche 0 (liaison coupée un instant) : le message « rend » ne lui parvient pas.
  const hear = b._onMessage.bind(b);
  b._onMessage = (from, kind, data) => (data && data.k === 'rend' ? undefined : hear(from, kind, data));
  a.reportFinish(4000); b.reportFinish(4100);
  assert.equal(a.cup.played, 1); assert.equal(b.cup.played, 0, 'Ben n\'a pas reçu les résultats');
  b._onMessage = hear;
  env.clock.t += RESULTS_MS; a._cupTick();
  assert.equal(b.cup.played, 1, 'le résultat de la manche 0 voyage avec le départ de la manche 1');
  assert.equal(env.events.b.start.length, 2);
  assert.deepEqual(b.cup.standings().map((r) => [r.id, r.points]), [['a', 10], ['b', 8]]);
  assert.equal(a.stopCup(), true); assert.equal(b.cup, null); assert.equal(env.events.b.stop, 1); assert.equal(a.cup, null);
  assert.equal(b.stopCup(), false, 'un invité n\'arrête rien');
  env.end();
});
await test('un arrivant en cours de championnat reçoit le championnat, suit la manche sans la courir, puis part à la suivante', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  const d = await env.add('Dan', 'd');
  await env.open();                                                                // les liaisons s'ouvrent : l'hôte envoie le championnat à Dan
  assert.equal(d.cup.total, 2); assert.equal(d.cupState.phase, 'racing'); assert.deepEqual(d.cupState.roster, ['a', 'b']);
  assert.equal(env.events.d.start.length, 0, 'il ne démarre pas une manche déjà commencée');
  assert.equal(d.cupActive, true);
  a.reportFinish(4000); b.reportFinish(4100);
  assert.equal(env.events.d.round.length, 1, 'il voit les résultats');
  env.clock.t += RESULTS_MS; a._cupTick();
  assert.equal(env.events.d.start.length, 1); assert.equal(env.events.d.start[0].cup.slot, 2); assert.equal(env.events.d.start[0].cup.count, 3);
  // (TECH-085) tant qu'aucune manche qu'il a courue n'est classée, il n'est pas au classement général ; ensuite il y figure, sans point d'avant.
  assert.deepEqual(d.cup.standings().map((r) => [r.id, r.points]), [['a', 10], ['b', 8]], 'même classement que les autres ; lui n\'a pas encore couru');
  assert.deepEqual(d.cup.standings(), a.cup.standings());
  d.reportFinish(3900); a.reportFinish(4000); b.reportFinish(4100);
  assert.deepEqual(d.cup.standings().map((r) => [r.id, r.points]), [['a', 18], ['b', 14], ['d', 10]], 'après sa manche, il y figure : ses seuls points sont les siens');
  assert.deepEqual(d.cup.standings(), a.cup.standings());
  env.end();
});
await test('un départ libre de l\'hôte met fin au championnat ; en championnat, l\'arrivée en mode libre n\'est pas prise pour un temps de manche', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open(); a.selectTrack({ id: 'b-un-a1', name: 'Un' }); a.startCup({ rounds: ROUNDS });
  a.start();
  assert.equal(a.cup, null); assert.equal(b.cup, null, 'tout le monde est revenu en mode libre');
  env.end();
});
console.log('Règles de la partie (0.9.25)');
await test('l\'hôte choisit des règles : elles arrivent validées à tous, y compris à un arrivant tardif ; un invité ne peut pas en imposer', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  b.setRules({ g0: 40 }); assert.equal(a.rules, null, 'un invité ne choisit pas les règles');
  a.setRules({ g0: 40, veh0: 'moto', obstacles: 'off', sameCars: 1, laps: 99, bogus: 1 });
  assert.deepEqual(b.rules, { laps: 5, g0: 40, veh0: 'moto', v0: -1, offroad: -1, obstacles: 'off', sameCars: 1 }, 'bornées et nettoyées à l\'arrivée');
  const c = await env.add('Cléo', 'c'); await env.open();
  assert.equal(c.rules && c.rules.g0, 40, 'un arrivant reçoit les règles');
  // un message hostile d'un invité est ignoré ; des règles par défaut les effacent
  b._onMessage('b', 'ctl', { k: 'rules', r: { g0: 250 } }); assert.equal(c.rules.g0, 40);
  a.setRules({}); assert.equal(a.rules, null); assert.equal(b.rules, null); assert.equal(c.rules, null);
  env.end();
});

await test('NET_VER : le salon refuse un hôte qui parle un autre protocole', async () => {
  const env = lan(); const a = await env.add('Ana', 'a');
  assert.equal(a.meta.net, NET_VER); assert.equal(a.meta.v, PHYS_VER);
  a.meta.net = NET_VER - 1; a.signaling.track(a.meta);
  await assert.rejects(() => env.add('Zoé', 'z'), (e) => e.code === 'version', 'même physique, autre protocole : refusé');
  env.end();
});

console.log('État de la salle : lancements, résultats, migration (phase 16 ; défauts reproduits avant correction)');
const T1 = { id: 'b-un-a1', name: 'Un' }, T2 = { id: 'b-deux-b2', name: 'Deux' };
const lobbyAll = (rs) => { for (const r of rs) if (!r.closed) r.backToLobby(); };
const starts = (env, ...ids) => ids.reduce((n, id) => n + env.events[id].start.length, 0);
await test('course libre (TECH-008) : retour au salon, l\'hôte change de circuit : les invités restent au salon', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  a.selectTrack(T1); a.start();
  precondition(b.state === 'racing' && c.state === 'racing', 'tout le monde court');
  lobbyAll([a, b, c]);
  const n0 = starts(env, 'b', 'c');
  a.selectTrack(T2); a.selectTrack(T1); await env.open();               // l'hôte parcourt la liste ; une liaison se rouvre
  assert.equal(b.state, 'lobby'); assert.equal(c.state, 'lobby');
  assert.equal(starts(env, 'b', 'c'), n0, 'aucun départ sur un simple choix de circuit');
  } finally { env.end(); }
});
await test('après « Arrêter le championnat » (TECH-008), l\'hôte change de circuit : l\'invité reste au salon', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  a.startCup({ rounds: ROUNDS });
  precondition(b.state === 'racing', 'Ben court la manche');
  a.stopCup(); lobbyAll([a, b]);
  const n0 = starts(env, 'b');
  a.selectTrack(T2); await env.open();
  assert.equal(b.state, 'lobby'); assert.equal(starts(env, 'b'), n0, 'aucun départ après « Arrêter le championnat »');
  } finally { env.end(); }
});
await test('après une course unique terminée (TECH-008) : un arrivant n\'est pas lancé alors que tout le monde est au salon', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  a.selectTrack(T1); a.start(); lobbyAll([a, b]);                  // une course libre a eu lieu
  a.startCup({ rounds: [T1] });                                    // puis une « Course » (championnat d'une manche), terminée
  a.reportFinish(4000); b.reportFinish(4100);
  precondition(a.cup.finished && b.cup.finished, 'course unique terminée');
  lobbyAll([a, b]);
  a.selectTrack(T2);
  const d = await env.add('Dan', 'd'); await env.open();                 // un arrivant, alors que tout le monde est au salon
  assert.equal(b.state, 'lobby', 'Ben reste au salon');
  assert.equal(d.state, 'lobby', 'l\'arrivant n\'est pas lancé : personne ne court');
  assert.equal(env.events.d.start.length, 0);
  } finally { env.end(); }
});

await test('course libre (TECH-008) : un arrivant rejoint la course que l\'hôte court RÉELLEMENT ; revenu au salon, il n\'y est pas renvoyé et peut la rejoindre', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  a.selectTrack(T1); a.start();
  const d = await env.add('Dan', 'd'); await env.open();
  assert.equal(d.state, 'racing', 'l\'hôte court : l\'arrivant part, à son rythme');
  assert.equal(env.events.d.start.at(-1).startLocal, env.clock.t + 1500, 'départ dans 1,5 s');
  assert.equal(env.events.d.start.at(-1).e, a.epoch, 'sur le lancement en cours');
  d.backToLobby(); await env.open();
  assert.equal(d.state, 'lobby', 'revenu au salon : une liaison qui se rouvre ne l\'y renvoie pas');
  assert.ok(d.hostLive && d.hostLive.track.id === T1.id, 'il sait que la course continue');
  assert.equal(d.joinLive(), true); assert.equal(d.state, 'racing', 'il la rejoint d\'un clic');
  a.backToLobby();
  assert.equal(d.hostLive, null, 'l\'hôte revenu au salon : plus de course « en cours »');
  assert.equal(d.state, 'racing', 'ceux qui courent ne sont pas interrompus'); assert.equal(b.state, 'racing');
  const f = await env.add('Fay', 'f'); await env.open();
  assert.equal(f.state, 'lobby', 'un arrivant n\'est pas lancé quand l\'hôte est au salon');
  } finally { env.end(); }
});
await test('arrivée envoyée pendant un changement de circuit (TECH-042) : créditée à son lancement, pas au suivant', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  a.selectTrack(T1); a.start();
  // L'arrivée de Ben (sur Un) est en vol vers Cléo quand l'hôte relance sur Deux.
  const held = [], hear = c._onMessage.bind(c);
  c._onMessage = (from, kind, data) => { if (from === 'b' && data && data.k === 'finish') held.push([from, kind, data]); else hear(from, kind, data); };
  b.reportFinish(4321);
  a.selectTrack(T2); a.start();
  c._onMessage = hear; for (const m of held) hear(...m);
  assert.equal(c.results.has('b'), false, 'chez Cléo : le temps fait sur Un n\'est pas crédité à Deux');
  } finally { env.end(); }
});
await test('un arrivant garde les meilleurs temps synchronisés (TECH-042) quand l\'état de l\'hôte arrive après eux', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  a.selectTrack(T1); a.start();
  b.reportFinish(4000);
  const d = await env.add('Dan', 'd');
  b._onLink('d', 'open'); d._onLink('b', 'open'); await env.settle();         // la liaison Ben → Dan s'ouvre avant celle de l'hôte : le meilleur temps de Ben arrive d'abord
  a._onLink('d', 'open'); c._onLink('d', 'open'); for (const r of [c, a]) d._onLink(r.selfId, 'open');
  await env.settle();
  assert.equal(d.results.get('b') && d.results.get('b').best, 4000, 'l\'arrivant garde le temps synchronisé, quel que soit l\'ordre des messages');
  } finally { env.end(); }
});

await test('joueur revenu après la clôture d\'une manche (TECH-047) : écran de résultats, course arrêtée', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  const retry = b.schedule; b.schedule = () => {};                 // Ben reste coupé (ses tentatives sont mises de côté)
  env.cut('b');
  a.reportFinish(4000); c.reportFinish(4100);
  await env.advance(RESUME_MS + 500);                              // sa place est rendue : la manche se clôt sans lui
  precondition(env.events.a.round.length === 1, 'manche close chez l\'hôte');
  precondition(b.cupState && b.cupState.phase === 'racing' && env.events.b.round.length === 0, 'Ben, coupé, croit la manche en cours');
  env.heal('b'); b.schedule = retry; b._retry(0);
  await env.advance(RETRY_MS[0] + 100); await env.open();
  assert.equal(env.events.b.round.length, 1, 'Ben revenu voit la clôture (écran de résultats, course arrêtée)');
  assert.deepEqual(env.events.b.round[0].result.order, ['a', 'c', 'b']);
  assert.notEqual(b.cupState.phase, 'racing');
  await env.open();
  assert.equal(env.events.b.round.length, 1, 'un état renvoyé de nouveau ne refait pas l\'écran de résultats');
  } finally { env.end(); }
});
await test('joueur revenu (TECH-047) alors que la manche suivante a déjà commencé sans lui : résultats de sa manche, il suit la suivante, joue celle d\'après', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: [...ROUNDS, { id: 'b-trois-c3', name: 'Trois' }] });
  const retry = b.schedule; b.schedule = () => {};
  env.cut('b');
  a.reportFinish(4000); c.reportFinish(4100);
  await env.advance(RESUME_MS + 500);                              // manche 0 close sans Ben
  await env.advance(RESULTS_MS + 500);                             // manche 1 partie sans lui
  precondition(a.cupState.phase === 'racing' && a.cupState.n === 1 && !a.cupState.roster.includes('b'), 'manche 1 en cours, sans Ben');
  env.heal('b'); b.schedule = retry; b._retry(0);
  await env.advance(RETRY_MS[0] + 100); await env.open();
  assert.equal(env.events.b.round.length, 1); assert.equal(env.events.b.round[0].n, 0, 'résultats de SA manche (la 0)');
  assert.deepEqual([b.cupState.phase, b.cupState.n, b.cupState.roster.includes('b')], ['racing', 1, false], 'il suit la manche 1 sans la courir');
  assert.equal(env.events.b.start.length, 1, 'aucun départ imposé dans une manche déjà commencée');
  a.reportFinish(5000); c.reportFinish(5100);                       // manche 1 close
  await env.advance(RESULTS_MS + 500);
  assert.equal(env.events.b.start.length, 2, 'il part à la manche 2'); assert.equal(env.events.b.start[1].cup.n, 2);
  } finally { env.end(); }
});

await test('migration d\'hôte après une clôture manquée (TECH-048) : classements identiques chez tous, état le plus complet repris', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  // Ben manque l'arrivée d'Ana et la clôture de la manche (sa liaison avec Ana a sauté un instant).
  const hear = b._onMessage.bind(b);
  b._onMessage = (from, kind, data) => (from === 'a' && data && (data.k === 'finish' || data.k === 'rend') ? undefined : hear(from, kind, data));
  b.reportFinish(4100); c.reportFinish(4200); a.reportFinish(4000);
  precondition(env.events.c.round.length === 1 && env.events.b.round.length === 0, 'Cléo a la clôture, Ben non');
  b._onMessage = hear;
  a.leave();                                                       // l'hôte part : Ben, l'identifiant le plus petit, prend la suite
  precondition(b.isHost, 'Ben est le nouvel hôte');
  b._cupTick(); c._cupTick();
  const d = await env.add('Dan', 'd');
  for (const r of [b, c]) { r._onLink('d', 'open'); d._onLink(r.selfId, 'open'); }   // (seules les liaisons de l'arrivant s'ouvrent)
  await env.settle();
  const st = (r) => JSON.stringify(r.cup.standings().map((x) => [x.id, x.points]));
  assert.equal(st(b), st(c), 'classements identiques chez Ben et Cléo');
  assert.equal(st(d), st(c), 'un arrivant copie le même classement');
  for (const r of [b, c, d]) assert.equal(r.cup.results[0].times.a, 4000, 'l\'état le plus complet est repris (le temps d\'Ana compte) chez ' + r.selfId);
  assert.equal(env.events.b.round.length, 1, 'le nouvel hôte voit la clôture qu\'il avait manquée');
  } finally { env.end(); }
});
await test('migration d\'hôte (TECH-048), état envoyé au nouvel hôte perdu : sa clôture plus pauvre n\'écrase rien et tout converge vers la plus complète', async () => {
  const env = lan(); try { const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  const hear = b._onMessage.bind(b);
  b._onMessage = (from, kind, data) => (from === 'a' && data && (data.k === 'finish' || data.k === 'rend') ? undefined : hear(from, kind, data));
  b.reportFinish(4100); c.reportFinish(4200); a.reportFinish(4000);
  b._onMessage = hear;
  const send = c.mesh.sendCtl; let lost = 0;
  c.mesh.sendCtl = function (msg, to) { if (msg.k === 'cupsync') { lost++; return []; } return send.call(this, msg, to); };       // tout ce que Cléo dit au nouvel hôte se perd
  a.leave(); b._cupTick();
  precondition(b.isHost && lost >= 1 && b.cup.results[0] && b.cup.results[0].times.a == null, 'Ben, nouvel hôte, a clos la manche sans le temps d\'Ana');
  c.mesh.sendCtl = send;
  // La clôture plus pauvre de Ben arrive chez Cléo, qui le reconnaît comme hôte :
  c._onMessage('b', 'ctl', { k: 'rend', e: c.epoch, n: 0, times: { a: null, b: 4100, c: 4200 }, nextIn: RESULTS_MS });
  const st = (r) => JSON.stringify(r.cup.standings().map((x) => [x.id, x.points]));
  assert.equal(c.cup.results[0].times.a, 4000, 'ce « rend » plus pauvre n\'écrase pas le résultat de Cléo…');
  assert.equal(b.cup.results[0].times.a, 4000, '… et Cléo, plus complète, le dit à l\'hôte : Ben reprend son résultat');
  assert.equal(st(b), st(c), 'classements identiques');
  } finally { env.end(); }
});
await test('migration d\'hôte (TECH-048) : un nouvel hôte qui relance une manche déjà partie ne refait partir personne', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  const n0 = env.events.b.start.length;
  b._onMessage('a', 'ctl', { k: 'round', e: b.epoch, n: 0, roster: ['a', 'b'], names: {}, startIn: 4000 });
  assert.equal(env.events.b.start.length, n0, 'manche 0 déjà en cours : pas de second départ');
  } finally { env.end(); }
});
test('résultats de manche versionnés (TECH-048) : une manche rangée ne fait que s\'enrichir, dans n\'importe quel ordre', () => {
  const mk = () => new Championship({ rounds: [{ id: 'b-1' }, { id: 'b-2' }] });
  const full = { a: 4000, b: 4100, c: 4200 }, poor = { a: null, b: 4100, c: 4200 };
  const x = mk(), y = mk();
  x.scoreRound(0, full, ['a', 'b', 'c']); y.scoreRound(0, poor, ['a', 'b', 'c']);
  assert.equal(x.mergeRound(0, poor, ['a', 'b', 'c']), false, 'plus pauvre : rien ne change');
  assert.equal(y.mergeRound(0, full, ['a', 'b', 'c']), true, 'plus riche : complété');
  assert.deepEqual(x.results[0], y.results[0], 'même résultat quel que soit l\'ordre');
  assert.equal(x.mergeRound(0, { a: 1, b: 2, c: 3 }, ['a', 'b', 'c']), false, 'un temps connu n\'est jamais remplacé');
  assert.equal(x.results[0].times.a, 4000);
  assert.equal(x.mergeRound(0, { d: null }, ['d']), true, 'un joueur de la grille inconnu est ajouté (sans temps)'); assert.deepEqual(x.results[0].order, ['a', 'b', 'c', 'd']);
  assert.equal(Championship.richer(x.results[0], y.results[0]), true); assert.equal(Championship.richer(y.results[0], x.results[0]), false);
  assert.equal(x.mergeRound(1, { a: 5000 }, ['a']), true, 'la manche suivante se range normalement'); assert.equal(x.played, 2);
  assert.equal(x.mergeRound(5, { a: 1 }, ['a']), false, 'une manche hors championnat : ignorée');
});

await test('arrêt puis nouveau championnat (TECH-084) : aucune arrivée rejouée', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open(); a.startCup({ rounds: ROUNDS });
  const send = b.mesh.sendCtl; b.mesh.sendCtl = () => {};          // Ben finit la manche 0 pendant que sa liaison avec l'hôte est coupée
  b.reportFinish(3000);
  b.mesh.sendCtl = send;
  precondition(!a.cupState.finishes.has('b'), 'l\'hôte n\'a pas l\'arrivée de Ben');
  a.stopCup(); a.startCup({ rounds: ROUNDS });                     // arrêt, puis nouveau championnat
  b._onLink('a', 'open'); await env.settle();                     // la liaison se rouvre : Ben renvoie ce qu'il avait en attente
  assert.equal(a.cupState.finishes.has('b'), false, 'aucune arrivée de l\'ancien championnat rejouée dans le nouveau');
  // Témoin : dans le MÊME championnat, une arrivée faite pendant une coupure est bien renvoyée à la réouverture.
  b.mesh.sendCtl = () => {}; b.reportFinish(3500); b.mesh.sendCtl = send;
  precondition(!a.cupState.finishes.has('b'), 'l\'hôte n\'a pas encore l\'arrivée');
  b._onLink('a', 'open'); await env.settle();
  assert.equal(a.cupState.finishes.get('b'), 3500, 'renvoyée pour sa manche');
  // « Relancer un championnat » sans l'arrêter (revanche) : l'arrivée en attente ne passe pas non plus dans le nouveau.
  a.startCup({ rounds: ROUNDS });
  b.mesh.sendCtl = () => {}; precondition(b.reportFinish(3700) === true, 'Ben finit, liaison coupée'); b.mesh.sendCtl = send;
  a.startCup({ rounds: ROUNDS });
  precondition(b.cupState.phase === 'racing' && b.cupState.n === 0, 'Ben est sur la manche 0 du nouveau championnat');
  b._onLink('a', 'open'); await env.settle();
  assert.equal(a.cupState.finishes.has('b'), false, 'rien de rejoué après « Relancer »');
  } finally { env.end(); }
});

await test('classement général (TECH-085) : un joueur qui n\'a jamais couru en est absent', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  a.members.get('c').link = 'failed';                              // Cléo n'est pas reliée à l'hôte : elle ne part pas sur la grille
  a.startCup({ rounds: ROUNDS });
  precondition(!a.cupState.roster.includes('c'), 'Cléo hors grille');
  b.reportFinish(4000);                                            // Ana ne finit pas (0 point)
  env.clock.t += FINISH_GRACE_MS + 1; a._cupTick();
  assert.deepEqual(a.cup.standings().map((r) => r.id), ['b', 'a'], 'Cléo, qui n\'a pas couru, n\'est pas au classement');
  assert.equal(a.cup.names.has('c'), false, 'ni même nommée dans le championnat');
  } finally { env.end(); }
});
test('départage (TECH-085) : moyenne des places, qui n\'avantage pas celui qui a joué moins de manches', () => {
  // x : deux manches sans arrivée dans des manches à 2 (places 3 et 3 : somme 6, moyenne 3) ; y : une seule manche sans arrivée dans une manche à 3 (place 4).
  const cup = new Championship({ rounds: [{ id: 'b-1' }, { id: 'b-2' }, { id: 'b-3' }] });
  cup.scoreRound(0, { x: null, p: 4000 }, ['x', 'p']);
  cup.scoreRound(1, { x: null, q: 4000 }, ['x', 'q']);
  cup.scoreRound(2, { y: null, r: 4000, s: 4100 }, ['y', 'r', 's']);
  const ids = cup.standings().map((r) => r.id);
  assert.ok(ids.indexOf('x') < ids.indexOf('y'), 'départage par moyenne des places (3 contre 4), pas par somme (6 contre 4) : ' + ids.join(','));
  const sx = cup.standings().find((r) => r.id === 'x'), sy = cup.standings().find((r) => r.id === 'y');
  assert.deepEqual([sx.places, sx.rounds, sx.avg, sy.places, sy.rounds, sy.avg], [6, 2, 3, 4, 1, 4]);
  assert.deepEqual(new Championship({ rounds: [{ id: 'b-1' }] }).standings(), [], 'aucune manche jouée : classement vide');
});

await test('arrivant pendant une « Course » (GAME-008) : circuit visible et « manche en cours, tu joueras la suivante »', async () => {
  const env = lan(); try { const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  a.setMode('race'); a.selectTrack(T1); a.startCup({ rounds: [T1] });     // « Course » : un championnat d'une manche
  const c = await env.add('Cléo', 'c'); await env.open();                // Cléo arrive pendant la manche
  assert.equal(c.state, 'lobby');
  assert.equal(c.track && c.track.id, T1.id, 'l\'arrivant voit le circuit');
  assert.equal(typeof c.lobbyStatus, 'function', 'état du salon pour l\'arrivant');
  assert.deepEqual(c.lobbyStatus(), { running: 'race', n: 0, total: 1, track: T1.name, next: true }, 'manche en cours, il jouera la suivante');
  a.reportFinish(4000); b.reportFinish(4100); lobbyAll([a, b]);
  assert.equal(c.track && c.track.id, T1.id, 'après la course, le circuit reste affiché');
  assert.equal(c.lobbyStatus(), null, 'plus de manche en cours');
  // Championnat de plusieurs manches : même chose, avec le numéro de la manche ; à la suivante, il est sur la grille.
  a.startCup({ rounds: ROUNDS });
  const d = await env.add('Dan', 'd'); await env.open();
  assert.deepEqual(d.lobbyStatus(), { running: 'cup', n: 0, total: 2, track: 'Un', next: true });
  assert.equal(d.track && d.track.id, ROUNDS[0].id);
  a.reportFinish(4000); b.reportFinish(4100); c.reportFinish(4200);
  env.clock.t += RESULTS_MS; a._cupTick();
  assert.equal(d.lobbyStatus(), null, 'à la manche suivante, il court'); assert.equal(env.events.d.start.length, 1);
  } finally { env.end(); }
});

console.log('Annuaire des salons publics');
test('fiche : valide, bornée, d\'une version compatible seulement ; jamais de balisage', () => {
  const ok = { room: { code: 'ABC234', host: 'Ana', track: 'Un', players: 3, max: 8, mode: 'cup', round: 2, rounds: 4, v: PHYS_VER, net: NET_VER } };
  assert.deepEqual(cleanListing(ok), { code: 'ABC234', host: 'Ana', track: 'Un', players: 3, max: 8, mode: 'cup', live: false, round: 2, rounds: 4, bots: 0, lock: false });
  // (0.32.0) une « Course » garde son mode, une salle fermée et ses bots sont annoncés, des places réduites aussi
  assert.deepEqual(cleanListing({ room: { ...ok.room, mode: 'race', live: true, bots: 3, lock: true, max: 4 } }), { code: 'ABC234', host: 'Ana', track: 'Un', players: 3, max: 4, mode: 'race', live: true, round: 2, rounds: 4, bots: 3, lock: true });
  for (const bad of [null, {}, { room: null }, { room: { ...ok.room, code: 'abc' } }, { room: { ...ok.room, code: 'ABC0O1' } }, { room: { ...ok.room, v: PHYS_VER - 1 } }, { room: { ...ok.room, net: NET_VER + 1 } }]) assert.equal(cleanListing(bad), null);
  const wild = cleanListing({ room: { ...ok.room, host: '<img src=x onerror=1>' + 'z'.repeat(99), track: 'a\u0000b', players: 1e9, mode: 'x', round: -4, rounds: 'x' } });
  assert.ok(!/[<>]/.test(wild.host) && wild.host.length <= 20); assert.equal(wild.track, 'ab'); assert.equal(wild.players, 8); assert.equal(wild.mode, 'free'); assert.equal(wild.round, 0); assert.equal(wild.rounds, 0);
});
await test('l\'hôte annonce sa fiche, qui suit le salon et disparaît quand il part ; un observateur voit la liste sans y figurer', async () => {
  const board = new Map();
  const make = ({ selfId, observe }) => {
    const sig = new Emitter(); sig.peers = new Map();
    sig.join = async (meta) => { sig.meta = meta; if (!observe) { board.set(selfId, sig); for (const o of board.values()) if (o !== sig && o.watch) { o.peers.set(selfId, meta); o.emit('join', selfId, meta); } } else { sig.watch = true; for (const [id, o] of board) sig.peers.set(id, o.meta); board.set(selfId + '#obs', sig); } };
    sig.track = (meta) => { sig.meta = meta; for (const o of board.values()) if (o !== sig && o.watch) { o.peers.set(selfId, meta); o.emit('meta', selfId, meta); } };
    sig.leave = () => { board.delete(selfId); board.delete(selfId + '#obs'); for (const o of board.values()) if (o.watch && o.peers.delete(selfId)) o.emit('leave', selfId); };
    return sig;
  };
  const env = lan(); const room = await env.add('Ana', 'a');
  room.cup = null;
  const dirHost = new PublicDirectory({ makeSignaling: make, selfId: 'h' }), dirGuest = new PublicDirectory({ makeSignaling: make, selfId: 'g' });
  const seen = [];
  const stop = await dirGuest.watch((rows) => seen.push(rows));
  assert.deepEqual(seen.at(-1), []);
  await dirHost.announce(describeRoom(room));
  assert.equal(seen.at(-1).length, 1); assert.equal(seen.at(-1)[0].code, 'ABC234'); assert.equal(seen.at(-1)[0].players, 1); assert.equal(seen.at(-1)[0].mode, 'free');
  room.selectTrack({ id: 'b-un-a1', name: 'Un' });
  await dirHost.announce(describeRoom(room));
  assert.equal(seen.at(-1)[0].track, 'Un', 'mise à jour');
  dirHost.retract();
  assert.deepEqual(seen.at(-1), [], 'la fiche disparaît');
  stop(); dirHost.close(); dirGuest.close(); env.end();
});


console.log('Bots, réglages de la salle, outils de l\'hôte, messages rapides, écarts (0.32.0)');
test('bots : liste bornée et validée, noms sans doublon, niveaux « mélangés » du plus fort au plus faible, identifiants « bot:N »', () => {
  const b = makeBots(9, 'mix', seeded(4));
  assert.equal(b.length, MAX_BOTS); assert.equal(new Set(b.map((x) => x.name)).size, MAX_BOTS);
  assert.deepEqual(b.map((x) => x.level).slice(0, 5), ['cristal', 'or', 'argent', 'bronze', 'cristal']);
  assert.ok(b.every((x) => isBotId(x.id))); assert.equal(makeBots(-3).length, 0); assert.ok(makeBots(2, 'x').every((x) => x.level === 'or'));
  assert.deepEqual(cleanBots([{ id: 'bot:1', name: '<b>' + 'z'.repeat(40), level: 'or' }, { id: 'bot:1' }, { id: 'bot:9' }, { id: 'a' }, null, { id: 'bot:2', level: 'diamant' }]),
    [{ id: 'bot:1', name: 'b' + 'z'.repeat(15), level: 'or' }, { id: 'bot:2', name: 'Bot', level: 'or' }]);
  assert.deepEqual(cleanBots('x'), []); assert.ok(!isBotId('bot:8') && !isBotId('bot:0') && isBotId('bot:7'));
});
test('bots : rythme calibré du circuit quand il est dans la table (sinon un rythme moyen), un peu moins vite pour chaque bot du même niveau', () => {
  const [name, e] = Object.entries(GHOST_PACES)[0];
  const key = `b-${name}-${e.h}`;
  assert.equal(botPace(key, 'cristal'), e.p[0]); assert.equal(botPace(key, 'bronze'), e.p[3]);
  assert.equal(botPace(`b-${name}-autre`, 'or'), DEFAULT_PACES.or, 'circuit modifié : rythme moyen');
  assert.equal(botPace('c:uuid', 'argent'), DEFAULT_PACES.argent);
  assert.ok(botPace(key, 'or', 1) < botPace(key, 'or', 0));
  const g = botsOnGrid(['a', 'bot:2', 'b', 'bot:1', 'bot:3'], [{ id: 'bot:1', name: 'X', level: 'or' }, { id: 'bot:2', name: 'Y', level: 'or' }, { id: 'bot:3', name: 'Z', level: 'cristal' }], key);
  assert.deepEqual(g.map((x) => [x.id, x.slot, x.rank]), [['bot:2', 1, 0], ['bot:1', 3, 1], ['bot:3', 4, 0]]);
});
test('bot sur la grille : simulation déterministe (deux exécutions identiques au pas près), elle part de SA place et arrive', () => {
  const def = BUILTIN_TRACKS[0], track = buildBuiltin(def);
  const run = (slot) => { const r = new GhostRunner(track, { bot: true, latK: 0.8, pace: 0.9, spawnAt: (lg) => gridSpawn(lg.spawnPoint(), slot, 6) }); const p0 = { ...r.phys.pos }; let k = 0; while (!r.done && k < 120 * 200) { r.step(); k++; } return { p0, steps: r.logic.steps, done: r.done, fin: r.logic.finished }; };
  const a = run(5), b = run(5), c = run(0);
  assert.ok(a.done && a.fin, 'il arrive'); assert.equal(a.steps, b.steps, 'même temps, au pas près'); assert.deepEqual(a.p0, b.p0);
  assert.ok(Math.hypot(a.p0.x - c.p0.x, a.p0.z - c.p0.z) > 5, 'deux places différentes sur la grille');
  // Sans place imposée : rien ne change pour le fantôme de médaille (départ du circuit)
  const g = new GhostRunner(track, { bot: true, latK: 0.8 }), s = new Simulation(track); const sp = s.start();
  assert.deepEqual([g.phys.pos.x, g.phys.pos.z], [s.phys.pos.x, s.phys.pos.z]); assert.ok(sp);
});
await test('bots en course : sur la grille derrière les joueurs, noms annoncés, la manche les attend, leurs arrivées comptent (points compris) ; pas sur un circuit sans ligne', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  const bots = makeBots(3, 'mix', seeded(2));
  assert.equal(a.startCup({ rounds: ROUNDS, bots, grace: 15000 }), true);
  for (const r of [a, b]) {
    const st = env.events[r.selfId].start[0];
    assert.deepEqual(st.cup.roster, ['a', 'b', 'bot:1', 'bot:2', 'bot:3'], r.selfId + ' : les bots derrière');
    assert.equal(st.cup.count, 5); assert.deepEqual(st.cup.bots.map((x) => x.id), ['bot:1', 'bot:2', 'bot:3']);
    assert.ok(r.cup.names.get('bot:1').startsWith('🤖 '), 'un bot se voit comme tel'); assert.equal(r.cup.grace, 15000);
    assert.ok(r.isBot('bot:2') && !r.isBot('b'));
  }
  assert.equal(b.botFinish('b', 4000), false, 'un joueur n\'est pas un bot'); assert.equal(b.botFinish('bot:9', 4000), false);
  a.reportFinish(5000); b.reportFinish(5100);
  assert.equal(a.cupState.phase, 'racing', 'la manche attend les bots');
  for (const r of [a, b]) { r.botFinish('bot:1', 4800); r.botFinish('bot:2', 5200); }
  assert.equal(a.botFinish('bot:1', 4700), false, 'une seule arrivée par bot');
  assert.equal(a.liveEntries(() => 0).find((e) => e.id === 'bot:3').gone, false, 'un bot n\'est jamais « parti »');
  env.clock.t += 15001; a._cupTick();                                     // délai réglé à 15 s (le 3e bot est trop lent)
  const ev = env.events.b.round[0];
  assert.deepEqual(ev.result.order, ['bot:1', 'a', 'b', 'bot:2', 'bot:3']); assert.equal(ev.result.points['bot:1'], 10); assert.equal(ev.result.times['bot:3'], null);
  // Manche 2 : la grille suit le classement (bots compris).
  env.clock.t += RESULTS_MS; a._cupTick();
  assert.deepEqual(env.events.a.start[1].cup.roster, ['bot:1', 'a', 'b', 'bot:2', 'bot:3']);
  // Un hôte qui ne sait pas faire rouler les bots sur le circuit : pas de bot sur la grille.
  env.end();
  const env2 = lan(); const [c] = [await env2.add('Cléo', 'c')];
  c.botTrackOk = () => false;
  c.startCup({ rounds: ROUNDS, bots });
  assert.deepEqual(env2.events.c.start[0].cup.roster, ['c']);
  env2.end();
});
await test('bots : jamais plus de 8 voitures sur la grille ; la revanche (même championnat) garde les bots', async () => {
  const env = lan(); const rs = [];
  for (const [i, n] of ['Ana', 'Ben', 'Cléo', 'Dan', 'Eva', 'Fay'].entries()) rs.push(await env.add(n, 'p' + i));
  await env.open();
  rs[0].startCup({ rounds: [ROUNDS[0]], bots: makeBots(7) });
  const roster = env.events.p0.start[0].cup.roster;
  assert.equal(roster.length, 8); assert.equal(roster.filter(isBotId).length, 2);
  const j = Championship.from(JSON.parse(JSON.stringify(rs[0].cup.toJSON())));
  assert.equal(j.bots.length, 7); assert.equal(j.grace, FINISH_GRACE_MS);
  env.end();
});
await test('réglages de la salle : places et salle fermée, annoncés à tous et dans la présence ; un arrivant est refusé avec un message clair ; l\'hôte seul les règle', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  assert.equal(b.setConfig({ max: 3 }), false, 'un invité ne règle rien');
  assert.equal(a.setConfig({ max: 2 }), true);
  assert.equal(b.capacity, 2); assert.equal(a.meta.max, 2);
  await assert.rejects(env.add('Cléo', 'c'), (e) => e.code === 'full' && /2 joueurs/.test(e.message));
  a.setConfig({ max: 8, locked: true });
  assert.equal(b.locked, true);
  await assert.rejects(env.add('Dan', 'd'), (e) => e.code === 'locked');
  a.setConfig({ locked: false });
  const e = await env.add('Eva', 'e'); await env.open();
  assert.ok(a.members.has('e') && a.members.get('e').link === 'open', 'rouverte : on entre');
  assert.equal(e.capacity, 8, 'l\'arrivant reçoit les réglages');
  assert.equal(a.setConfig({ max: 99 }) && a.capacity, 8); a.setConfig({ max: 0 }); assert.equal(a.capacity, 8, 'invalide : 8');
  env.end();
});
await test('exclusion : seulement par l\'hôte ; l\'exclu quitte la salle, les autres ne le relient plus jamais', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  let kicked = 0; c.on('kicked', () => kicked++);
  assert.equal(b.kick('c'), false, 'un invité n\'exclut personne'); assert.equal(c.closed, false);
  b._onMessage('b', 'ctl', { k: 'kick', id: 'c' });
  assert.equal(a.kick('a'), false);
  assert.equal(a.kick('c'), true);
  assert.equal(kicked, 1); assert.equal(c.closed, true);
  assert.ok(!a.members.has('c') && !b.members.has('c'));
  b._onPeer('c', { name: 'Cléo', v: PHYS_VER, net: NET_VER, c: null });
  assert.ok(!b.members.has('c'), 'plus jamais relié');
  env.end();
});
await test('passer la main : le joueur choisi devient l\'hôte chez tous, l\'ancien redevient invité ; un invité ne peut pas', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  assert.equal(b.passHost('c'), false);
  assert.equal(a.passHost('c'), true);
  for (const r of [a, b, c]) assert.equal(r.hostId, 'c', r.selfId);
  assert.equal(c.isHost, true); assert.equal(c.meta.host, true); assert.equal(a.isHost, false); assert.equal(a.meta.host, false);
  assert.equal(c.startCup({ rounds: ROUNDS }), true, 'le nouvel hôte lance');
  assert.equal(env.events.a.start.length, 1, 'et tout le monde part');
  env.end();
});
await test('messages rapides : seul le numéro voyage, borné ; pas plus d\'un par joueur toutes les 0,9 s', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  const got = []; b.on('emote', (id, i) => got.push([id, i]));
  assert.equal(a.emote(1), true); assert.equal(a.emote(2), false, 'trop tôt');
  env.clock.t += 1000; assert.equal(a.emote(EMOTES.length), false, 'hors liste'); assert.equal(a.emote(3), true);
  b._onMessage('a', 'ctl', { k: 'emote', i: 2 });                         // un client modifié qui insiste : ignoré (même instant)
  b._onMessage('a', 'ctl', { k: 'emote', i: 99 });
  assert.deepEqual(got, [['a', 1], ['a', 3]]);
  env.end();
});
test('écarts en direct : temps écoulé depuis le passage du premier au même endroit ; arrivés : différence exacte ; un recul ne réécrit pas le passé', () => {
  const g = new GapTracker();
  for (let t = 0; t <= 10000; t += 250) { g.note('a', t / 20000, t); g.note('b', Math.max(0, (t - 2000) / 20000), t); }
  assert.ok(Math.abs(g.gap('a', 0.4, 10000) - 2) < 0.01, 'b est 2 s derrière a');
  g.note('a', 0.1, 10250);                                                // retour au checkpoint de a
  assert.ok(Math.abs(g.timeAt('a', 0.3) - 6000) < 1);
  assert.equal(g.gap('b', 0.6, 10000), null, 'pas encore passé là');
  const order = [{ id: 'a', prog: 0.5, finished: null }, { id: 'b', prog: 0.4, finished: null }];
  assert.deepEqual(leaderGaps(order, g, 10000).map((x) => Math.round(x * 10) / 10), [0, 2]);
  assert.deepEqual(leaderGaps([{ id: 'x', finished: 6000 }, { id: 'y', finished: 6240 }, { id: 'z', prog: 0.2, finished: null }], g, 0), [0, 2, null]);
  assert.equal(fmtGap(1.84), '+1,8 s'); assert.equal(fmtGap(1.84, '.'), '+1.8 s'); assert.equal(fmtGap(75.25), '+1:15,3'); assert.equal(fmtGap(null), '');
});

await test('collisions avec un bot (voiture FIXE) : on rebondit dessus avec tout le choc, lui ne bouge pas ; une voiture normale prend la moitié', () => {
  const run = (fixed) => {
    const me = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: -20 } };
    const bot = { id: 'bot:1', pos: { x: 0, y: 0, z: -2.2 }, vel: { x: 0, y: 0, z: 0 }, fixed };
    const memo = new Map();
    for (let i = 0; i < 40; i++) { softCollide(me, [bot], { memo }); me.pos.z += me.vel.z / 120; }
    return me.vel.z;
  };
  const vf = run(true), vh = run(false);
  assert.ok(vf > 0, 'contre un bot fixe : renvoyé en arrière (' + vf.toFixed(2) + ' m/s)');
  assert.ok(Math.abs(vf - 20 * RESTITUTION) < 1.5, 'rebond ≈ restitution × vitesse d\'approche : ' + vf.toFixed(2));
  assert.ok(vh < vf, 'contre une voiture normale, la moitié du choc seulement');
});
await test('course suivante : l\'hôte propose (3 circuits au plus, intégrés ou communauté), chacun vote par sa présence ; le plus demandé gagne ; un nouveau départ efface tout', async () => {
  const env = lan(); const [a, b, c] = [await env.add('Ana', 'a'), await env.add('Ben', 'b'), await env.add('Cléo', 'c')];
  await env.open();
  a.startCup({ rounds: [ROUNDS[0]] });
  for (const r of [a, b, c]) r.reportFinish(5000 + r.selfId.charCodeAt(0));
  assert.equal(b.proposeNext([ROUNDS[1]]), false, 'un invité ne propose rien');
  assert.equal(a.proposeNext([ROUNDS[0], ROUNDS[1], { id: 'u:x' }, { id: 'b-trois-c3', name: 'Trois' }, { id: 'b-quatre' }]), true);
  for (const r of [a, b, c]) assert.deepEqual(r.proposal.tracks.map((t) => t.id), ['b-un-a1', 'b-deux-b2', 'b-trois-c3'], r.selfId);
  b.setVote('b-deux-b2'); c.setVote('b-deux-b2'); a.setVote('b-un-a1'); b.setVote('b-zzz');
  assert.equal(b.meta.vote, null, 'un circuit hors proposition n\'est pas un vote');
  b.setVote('b-deux-b2');
  assert.deepEqual([...a.voteCounts()], [['b-un-a1', 1], ['b-deux-b2', 2], ['b-trois-c3', 0]]);
  assert.equal(a.voteWinner().id, 'b-deux-b2');
  a.startCup({ rounds: [a.voteWinner()] });
  for (const r of [a, b, c]) { assert.equal(r.proposal, null, 'la proposition est close'); assert.equal(r.meta.vote, null); }
  assert.equal(env.events.c.start.at(-1).trackId, 'b-deux-b2');
  b._onMessage('a', 'ctl', { k: 'propose', e: a.epoch - 1, tracks: [ROUNDS[0]] });
  assert.equal(b.proposal, null, 'une proposition d\'une autre course est ignorée');
  env.end();
});
await test('course libre avec bots : la liste part avec le départ (et avec la course en cours, pour un arrivant) ; leurs temps, calculés par chacun, vont au tableau', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  a.selectTrack({ id: 'b-un-a1', name: 'Un' });
  const bots = makeBots(2, 'or', seeded(1));
  assert.equal(a.start(bots), true);
  const st = env.events.b.start.at(-1);
  assert.deepEqual(st.bots.map((x) => x.id), ['bot:1', 'bot:2']);
  assert.equal(b.noteBotResult('bot:1', bots[0].name, 6000), true); assert.equal(b.noteBotResult('bot:1', bots[0].name, 6100), false, 'pas moins bon');
  assert.equal(b.noteBotResult('bot:5', 'X', 6000), false, 'pas un bot de ce départ');
  const row = b.ranking().find((r) => r.id === 'bot:1');
  assert.equal(row.best, 6000); assert.ok(row.bot && row.name.startsWith('🤖'));
  // Un arrivant pendant la course : il la rejoint avec les mêmes bots (message live)
  const c = await env.add('Cléo', 'c'); await env.open();
  assert.deepEqual((c.launch && c.launch.bots || []).map((x) => x.id), ['bot:1', 'bot:2'], 'l\'arrivant a les bots');
  // Un nouveau départ : les temps des bots repartent de zéro ; pas de bots sur un circuit où ils ne roulent pas
  a.botTrackOk = (id) => id !== 'b-un-a1';
  a.start(bots);
  assert.equal(b.ranking().some((r) => r.bot), false);
  assert.deepEqual(env.events.b.start.at(-1).bots, []);
  env.end();
});
await test('salon public : le choix est connu de tous ; si l\'hôte passe la main, le nouvel hôte reste public', async () => {
  const env = lan(); const [a, b] = [await env.add('Ana', 'a'), await env.add('Ben', 'b')];
  await env.open();
  assert.equal(a.pub, false);
  a.pub = true;
  assert.equal(b.pub, true, 'les membres le savent');
  b.pub = false; assert.equal(a.pub, true, 'un invité ne change rien');
  a.passHost('b');
  assert.equal(b.isHost, true); assert.equal(b.pub, true);
  assert.equal(describeRoom(b).code, 'ABC234');
  env.end();
});

await finish('Tous les tests du multijoueur « manche » passent.');
