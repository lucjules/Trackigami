// Bots du multijoueur (0.34.0) : pilotage propre à chaque bot (couloir, style, réaction au départ), place de la route, évitement, simulation pas à pas identique.
// À part de test-manche.mjs : ces tests simulent des milliers de pas (des bots qui finissent un circuit) ; dans le même processus que les tests de salle, dont les
// preuves d'identité (Web Crypto) s'attendent en temps réel, ils en changeaient le rythme.
// node tools/test-bots.mjs   (npm test)
import assert from 'node:assert/strict';
import { test, finish } from './harness.mjs';
import { makeBots, botsOnGrid, botDriver, laneRoom } from '../js/net/bots.js';
import { gridSpawn } from '../js/net/progress.js';
import { GhostRunner } from '../js/replay.js';
import { BUILTIN_TRACKS, buildBuiltin } from '../js/tracks.js';

const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
console.log('Bots plus réalistes : couloirs, style, réaction au départ, évitement (0.34.0)');
{
  const roster = ['me', 'p2', ...makeBots(6, 'or', seeded(5)).map((b) => b.id)];
  const pack = (track, withDriver, steps) => {
    const bots = botsOnGrid(roster, makeBots(6, 'or', seeded(5)), null);
    const rs = bots.map((b) => new GhostRunner(track, { bot: true, latK: 0.8, pace: b.pace, ...(withDriver ? { driver: { ...b.driver, laneRoom: laneRoom(track) } } : {}), spawnAt: (lg) => gridSpawn(lg.spawnPoint(), b.slot, roster.length) }));
    const snap = rs.map(() => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, done: false }));
    if (withDriver) rs.forEach((r, i) => { r.bot.traffic = snap; r.bot.trafficSelf = i; });
    let close = 0;
    for (let k = 0; k < steps; k++) {
      rs.forEach((r, i) => { const o = snap[i], ph = r.phys; o.x = ph.pos.x; o.y = ph.pos.y; o.z = ph.pos.z; o.vx = ph.vel.x; o.vz = ph.vel.z; o.done = r.done; });
      for (const r of rs) if (!r.done) r.step();
      if (k % 30 === 0 && k > 120) for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i].phys.pos, b = rs[j].phys.pos; if (!rs[i].done && !rs[j].done && (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 2.2 * 2.2 && Math.abs(a.y - b.y) < 2) close++; }
    }
    return { rs, close };
  };
  test('pilotage propre à chaque bot : couloir qui part de sa colonne (gauche reste à gauche), style et réaction au départ différents, tirage fixe', () => {
    const a = botDriver('bot:3', 4, 8), b = botDriver('bot:3', 4, 8), c = botDriver('bot:4', 5, 8);
    assert.deepEqual(a, b, 'le même chez tous');
    assert.ok(a.lane.base < 0 && a.lane.to < 0 && c.lane.base < 0, 'colonnes de gauche : lignes à gauche');
    assert.ok(botDriver('bot:5', 7, 8).lane.to > 0, 'colonne de droite : ligne à droite');
    assert.notDeepEqual([a.lookK, a.steerGain, a.brakeDecel, a.launch], [c.lookK, c.steerGain, c.brakeDecel, c.launch], 'deux styles différents');
    assert.ok(a.launch >= 12 && a.launch <= 60, 'réaction de 0,1 à 0,5 s');
    assert.equal(botDriver('bot:2').lane.base, 0, 'sans grille (course libre) : départ au centre');
  });
  test('place de la route : rien sur un ruban, un revêtement spécial (hors accélérateur), un croisement, l\'arrivée ; la grille garde la sienne', () => {
    const def = BUILTIN_TRACKS[0], t = buildBuiltin(def), r = laneRoom(t), p = t.path;
    assert.ok(r.left.some((v) => v >= 4.5) && r.right.some((v) => v >= 4.5), 'des lignes droites larges');
    assert.ok(p.every((q, i) => q[3] !== 1 || (r.left[i] === 0 && r.right[i] === 0)), 'aucune place sur un ruban');
    assert.ok(r.left[0] >= 6 && r.right[0] >= 6, 'les points derrière la ligne de départ ont la place de la case de départ (la grille n\'est pas aspirée vers le centre)');
    assert.equal(laneRoom(t), r, 'calculée une fois par circuit');
  });
  test('réaction au départ : le bot ne bouge pas avant son temps de réaction, puis part', () => {
    const t = buildBuiltin(BUILTIN_TRACKS[0]);
    const r = new GhostRunner(t, { bot: true, latK: 0.8, driver: { launch: 48 } }), p0 = { ...r.phys.pos };
    for (let k = 0; k < 40; k++) r.step();
    assert.ok(Math.hypot(r.phys.pos.x - p0.x, r.phys.pos.z - p0.z) < 0.05, 'immobile pendant sa réaction');
    for (let k = 0; k < 120; k++) r.step();
    assert.ok(r.phys.speed > 5, 'puis il accélère');
  });
  test('grille de bots : tous arrivent, la simulation reste identique d\'une exécution à l\'autre (pas à pas, ensemble), et ils roulent beaucoup moins les uns dans les autres', () => {
    const t = buildBuiltin(BUILTIN_TRACKS[0]);
    const a = pack(t, true, 120 * 75), b = pack(t, true, 120 * 75), old = pack(t, false, 120 * 75);
    assert.ok(a.rs.every((r) => r.done && r.logic.finished), 'tous arrivent');
    assert.deepEqual(a.rs.map((r) => r.logic.steps), b.rs.map((r) => r.logic.steps), 'mêmes temps au pas près');
    assert.deepEqual(a.rs.map((r) => [r.phys.pos.x, r.phys.pos.z]), b.rs.map((r) => [r.phys.pos.x, r.phys.pos.z]), 'mêmes positions');
    assert.ok(a.close < old.close * 0.75, `moins de voitures superposées : ${a.close} au lieu de ${old.close}`);
  });
}

await finish('Tous les tests des bots passent.');
