// Signature visuelle « pliage » (COMPLETE-021) : node tools/test-pliage.mjs   (npm test)
// Le circuit qui se déplie au départ, les transitions d'écran en facettes, la pose animée de l'éditeur. VISUEL SEULEMENT : on le démontre ici par le calendrier (js/fold.js), par le
// maillage (aucune géométrie touchée, tout remis à l'identique à la fin, rien d'oublié de caché), par le graphe d'imports (la physique ne l'atteint pas) et par le CSS ;
// le rendu réel, les animations réduites et le coût mesuré sont dans tools/test-browser-pliage.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, finish } from './harness.mjs';
import * as F from '../js/fold.js';

globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const { TrackView, createTrackMaterials } = await import('../js/trackMesh.js');
const { BUILTIN_TRACKS, buildBuiltin } = await import('../js/tracks.js');
const { scriptTrack } = await import('../js/track.js');

console.log('Calendrier');
test('un tronçon est entier à la fin (angle 0, taille 1) et couché au début ; l’adoucissement est monotone et borné', () => {
  assert.equal(F.foldAngle(1), 0); assert.equal(F.foldScale(1), 1);
  assert.equal(F.foldAngle(0), F.FOLD_ANGLE); assert.equal(F.foldScale(0), F.FOLD_SCALE0);
  let prev = -1;
  for (let x = -0.5; x <= 1.5; x += 0.05) { const e = F.easeOutCubic(x); assert.ok(e >= prev - 1e-12 && e >= 0 && e <= 1); prev = e; }
  assert.equal(F.easeOutCubic(1), 1); assert.equal(F.easeOutCubic(0), 0);
  assert.equal(F.settleScale(0), F.SETTLE_SQUASH); assert.ok(Math.abs(F.settleScale(1) - 1) < 1e-12);
  let over = 0; for (let x = 0; x <= 1; x += 0.01) over = Math.max(over, F.settleScale(x)); assert.ok(over > 1 && over < 1.1, 'léger dépassement : ' + over);
});
test('retards : 0 pour le tronçon le plus proche du départ, FOLD_STAGGER pour le plus lointain, croissants avec la distance ; tout tient dans le décompte (1,65 s)', () => {
  const centers = [{ x: 0, z: 0 }, { x: 300, z: 0 }, { x: 100, z: 0 }, { x: 0, z: 600 }];
  const d = F.foldDelays(centers, { x: 0, z: 0 });
  assert.equal(d[0], 0); assert.equal(Math.max(...d), F.FOLD_STAGGER); assert.ok(d[2] < d[1] && d[1] < d[3]);
  assert.deepEqual(F.foldDelays([{ x: 5, z: 5 }], { x: 0, z: 0 }), [0]);
  assert.ok(F.FOLD_TOTAL <= 1.5 && F.FOLD_TOTAL < 1.65, 'fini avant le « GO » (décompte 1,65 s : race.js)');
  assert.ok(F.SETTLE_TOTAL <= 0.25);
  const p = F.foldPhase(F.FOLD_TOTAL, F.FOLD_STAGGER); assert.equal(p.done, true);
  assert.equal(F.foldPhase(0.1, 0.5).started, false);
});
test('animations réduites : jamais d’animation', () => { assert.equal(F.foldAllowed(true), false); assert.equal(F.foldAllowed(false), true); });

console.log('Maillage (visuel seulement)');
const mats = createTrackMaterials();
const positions = (v) => [...v.chunkMeshes].map((m) => Array.from(m.geometry.attributes.position.array));
const circuit = () => buildBuiltin(BUILTIN_TRACKS.find((d) => d.id === 'spirale') || BUILTIN_TRACKS[3]);
test('foldIn : les tronçons sont posés (matrices, invisibles avant leur tour), les objets dynamiques cachés ; à la fin tout est à l’identique de l’avant, rien d’oublié', () => {
  const tr = circuit(), v = new TrackView(tr, mats);
  const before = positions(v);
  const n = v.chunkMeshes.size; assert.ok(n >= 4, n + ' tronçons');
  const dyn = [...v.obstacles, ...v.plaques, ...v.movers.map((m) => m.grp)];
  const o = tr.path ? { x: tr.path[0][0], z: tr.path[0][2] } : { x: 0, z: 0 };
  v.foldIn(o);
  assert.equal(v.folding, true);
  assert.ok([...v.chunkMeshes].some((m) => !m.visible), 'les tronçons lointains attendent leur tour');
  assert.ok(dyn.every((d) => !d.visible), 'obstacles, plaques et pièces mobiles apparaissent à la fin');
  v.updateFold(0.5);
  assert.ok([...v.chunkMeshes].some((m) => m.visible && !m.matrix.equals(new (m.matrix.constructor)())), 'un tronçon en cours de dépliage a une matrice');
  let guard = 0; while (v.updateFold(1 / 60) && guard++ < 1000);
  assert.ok(guard < F.FOLD_TOTAL * 60 + 5, 'durée bornée : ' + guard + ' images');
  assert.equal(v.folding, false);
  const id = new (v.chunkMeshes.values().next().value.matrix.constructor)();
  for (const m of v.chunkMeshes) { assert.equal(m.visible, true); assert.ok(m.matrix.equals(id), 'matrice remise à l’identité'); }
  assert.ok(dyn.every((d) => d.visible));
  assert.deepEqual(positions(v), before, 'aucune géométrie touchée');
});
test('reconstruire la vue pendant l’animation l’interrompt proprement (tout visible, rien d’oublié)', () => {
  const tr = scriptTrack('g', 'start S6 C S6 R S4 finish');
  const v = new TrackView(tr, mats);
  v.foldIn({ x: 0, z: 0 });
  v.rebuild();
  assert.equal(v.folding, false);
  for (const m of v.chunkMeshes) assert.equal(m.visible, true);
});
test('pose dans l’éditeur : seul un petit nombre de tronçons reconstruits s’anime ; la première construction, un gros changement ou « settle » coupé : jamais', () => {
  const tr = scriptTrack('p', 'start S6 C S6 R S4 finish');
  let v = new TrackView(tr, mats);
  assert.equal(v.folding, false, 'la construction initiale ne s’anime pas');
  v.settle = true;
  tr.add({ t: 'straight', x: 20, z: 20, l: 0, r: 0 });
  v.rebuild();
  assert.equal(v.folding, true, 'une pose anime le tronçon reconstruit');
  let g = 0; while (v.updateFold(1 / 60) && g++ < 100);
  assert.ok(g <= Math.ceil(F.SETTLE_TOTAL * 60) + 2);
  for (const m of v.chunkMeshes) assert.equal(m.visible, true);
  v = new TrackView(scriptTrack('q', 'start S6 C S6 R S4 finish'), mats); v.settle = false;
  v.track.add({ t: 'straight', x: 20, z: 20, l: 0, r: 0 }); v.rebuild();
  assert.equal(v.folding, false, 'animations réduites : aucune pose animée');
});

console.log('Rien du côté de la course');
test('le code de la physique, de la simulation et de la vérification serveur n’atteint ni fold.js ni trackMesh.js', async () => {
  const { dirname, resolve, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const js = (p) => join(dirname(fileURLToPath(import.meta.url)), '..', 'js', p);
  const importsOf = (file) => [...readFileSync(file, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+['"](\.[^'"]+)['"]/g)].map((m) => resolve(dirname(file), m[1]));
  const seen = new Set(), todo = ['physics.js', 'simulation.js', 'raceLogic.js', 'verify.js', 'replay.js'].map(js);
  while (todo.length) { const f = todo.pop(); if (seen.has(f)) continue; seen.add(f); for (const d of importsOf(f)) if (d.endsWith('.js') && !d.includes('/vendor/')) todo.push(d); }
  assert.ok(seen.size > 15);
  assert.ok(!seen.has(js('fold.js')) && !seen.has(js('trackMesh.js')));
});

console.log('Transitions d’écran en facettes (CSS)');
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const stops = (name) => { const m = new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(css); assert.ok(m, name); return [...m[1].matchAll(/polygon\(([^)]*)\)/g)].map((x) => x[1].split(',').length); };
test('les deux animations de facettes ont le MÊME nombre de points à chaque étape (sans cela, la forme ne s’interpole pas) et finissent sur le rectangle entier', () => {
  for (const n of ['screen-fold', 'panel-fold']) { const s = stops(n); assert.ok(s.length >= 3, n); assert.equal(new Set(s).size, 1, n + ' : ' + s); }
  assert.match(css, /\.screen:not\(\.hidden\) \{ animation: screen-fold /); assert.match(css, /\.modal-panel \{ animation: panel-fold /);
  assert.ok(!/screen-in|panel-in/.test(css), 'les anciennes animations sont remplacées');
});
test('animations réduites : la règle générale coupe les durées (aucune animation de facettes ne la contourne)', () => {
  assert.match(css, /body\.reduce-motion \*, body\.reduce-motion \*::before, body\.reduce-motion \*::after \{ animation-duration: 0\.001ms !important/);
  assert.ok(css.indexOf('body.reduce-motion *') > css.indexOf('.screen:not(.hidden) { animation: screen-fold'), 'la règle « animations réduites » vient après et l’emporte (!important)');
});

await finish('Tous les tests du pliage passent.');
