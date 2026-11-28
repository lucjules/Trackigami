// Signature visuelle « pliage » (COMPLETE-021) dans un vrai navigateur : node tools/test-browser-pliage.mjs   (npm run test:browser)
//   - au départ d'une course, le circuit se déplie pendant le décompte, et il est ENTIER (tout visible, matrices à l'identité) avant le « GO » ;
//   - avec « animations réduites » : aucun dépliage, aucune transition de facettes ; sans : l'animation de facettes est celle des écrans et des fenêtres ;
//   - la pose d'une pièce dans l'éditeur anime le tronçon reconstruit ;
//   - COÛT MESURÉ : temps de calcul d'une image de dépliage sur les 84 circuits (affiché ; borné à 1 ms en moyenne, 3 ms au pire).
// Playwright absent : test ignoré (ÉCHEC en CI / REQUIRE_BROWSER=1).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let chromium;
const REQUIRED = !!(process.env.CI || process.env.REQUIRE_BROWSER);
const skip = (why) => { console.log((REQUIRED ? '  FAIL ' : '  skip ') + why + (REQUIRED ? ' : le test navigateur est OBLIGATOIRE ici (CI / REQUIRE_BROWSER)' : ' : test navigateur ignoré')); process.exit(REQUIRED ? 1 : 0); };
try { ({ chromium } = require('playwright')); } catch { skip('playwright introuvable'); }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9200 + Math.floor(Math.random() * 90);
const server = spawn(process.execPath, [join(root, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' });
let browser;
try { browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] }); }
catch (e) { server.kill(); skip('Chromium introuvable (' + String(e.message).split('\n')[0] + ')'); }

let failures = 0;
const errors = [];
const OFFLINE = /fonts\.(googleapis|gstatic)|supabase\.co|net::ERR|Failed to load resource|ERR_INTERNET_DISCONNECTED/;
async function test(name, fn) {
  const before = errors.length;
  try { await fn(); if (errors.length > before) throw new Error('erreurs de la page : ' + errors.slice(before).join(' | ')); console.log('  ok   ' + name); }
  catch (e) { failures++; console.log('  FAIL ' + name + '\n       ' + String(e.stack || e.message).split('\n').slice(0, 8).join('\n       ')); }
}
async function device({ reduce = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 640 }, serviceWorkers: 'block', reducedMotion: reduce });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
  await page.locator('#wl-name').fill('Plieur');
  await page.locator('#wl-submit').evaluate((el) => el.click());
  await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => { const A = window.copytrack; A.settings.tutorialDone = true; A.settings.telemetry = false; A.saveSettings(); });
  await page.waitForFunction(() => window.copytrack.ui.modalOpen, null, { timeout: 3000, polling: 50 }).catch(() => {});
  await page.evaluate(() => window.copytrack.ui.closeModal());
  return { ctx, page };
}
const viewState = (page) => page.evaluate(() => {
  const S = window.copytrack.session, v = S.view;
  const ms = [...v.chunkMeshes], idm = ms.every((m) => m.matrix.elements.every((x, i) => x === (i % 5 === 0 ? 1 : 0)));
  return { folding: v.folding, n: ms.length, hidden: ms.filter((m) => !m.visible).length, identity: idm, state: S.state, dynHidden: [...v.obstacles, ...v.plaques].filter((o) => !o.visible).length, dyn: v.obstacles.length + v.plaques.length };
});

try {
  await test('départ : le circuit se déplie pendant le décompte et il est entier avant le « GO »', async () => {
    const { ctx, page } = await device();
    await page.evaluate(() => window.copytrack.playBuiltin(3));
    await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.view, null, { timeout: 20000 });
    const a = await viewState(page);
    assert.equal(a.state, 'countdown'); assert.equal(a.folding, true, 'en cours de dépliage');
    assert.ok(a.n >= 3);
    assert.ok(a.hidden > 0 || !a.identity, 'des tronçons sont encore à déplier');
    await page.waitForFunction(() => window.copytrack.session.state === 'racing', null, { timeout: 15000, polling: 50 });
    const b = await viewState(page);
    assert.equal(b.folding, false, 'fini quand la course démarre');
    assert.equal(b.hidden, 0); assert.equal(b.identity, true, 'matrices à l’identité'); assert.equal(b.dynHidden, 0, 'obstacles et plaques visibles');
    await ctx.close();
  });

  await test('recommencer (T) : le circuit se redéplie ; animations réduites : aucun dépliage', async () => {
    const { ctx, page } = await device();
    await page.evaluate(() => window.copytrack.playBuiltin(3));
    await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 20000, polling: 50 });
    await page.evaluate(() => window.copytrack.session.restart());
    assert.equal((await viewState(page)).folding, true, 'redépliage au recommencement');
    await page.evaluate(() => { const A = window.copytrack; A.settings.reduceMotion = 'on'; A.saveSettings(); A._applyAccess(); });
    assert.equal(await page.evaluate(() => window.copytrack.motionOff), true);
    await page.evaluate(() => window.copytrack.session.restart());
    const r = await viewState(page);
    assert.equal(r.folding, false); assert.equal(r.hidden, 0); assert.equal(r.identity, true);
    await ctx.close();
  });

  await test('le système demande moins d’animations (prefers-reduced-motion) : aucun dépliage non plus', async () => {
    const { ctx, page } = await device({ reduce: 'reduce' });
    await page.evaluate(() => window.copytrack.playBuiltin(3));
    await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.view, null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.copytrack.motionOff), true);
    const r = await viewState(page);
    assert.equal(r.folding, false); assert.equal(r.hidden, 0);
    await ctx.close();
  });

  await test('écrans et fenêtres : transition en facettes ; coupée avec « animations réduites »', async () => {
    const { ctx, page } = await device();
    await page.evaluate(() => window.copytrack.showMenu('tracks'));
    await page.waitForSelector('#tracks:not(.hidden)', { timeout: 5000 });
    const on = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('tracks')); return { n: s.animationName, d: parseFloat(s.animationDuration) }; });
    assert.equal(on.n, 'screen-fold'); assert.ok(on.d > 0.2 && on.d < 0.5);
    await page.evaluate(() => window.copytrack.ui.modal({ title: 't', body: 'x', actions: [{ label: 'ok' }] }));
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#modal .modal-panel')).animationName), 'panel-fold');
    await page.evaluate(() => { document.body.classList.add('reduce-motion'); });
    const off = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('tracks')).animationDuration));
    assert.ok(off < 0.001, 'durée quasi nulle : ' + off);
    await ctx.close();
  });

  await test('éditeur : une pose anime le tronçon reconstruit (jamais la première construction) ; sans animation si elles sont réduites', async () => {
    const { ctx, page } = await device();
    await page.evaluate(() => window.copytrack.openEditor({ name: 'Pose', code: null, fresh: true }));
    await page.waitForFunction(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.view, null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.copytrack.session.view.folding), false, 'ouverture : rien ne s’anime');
    const r = await page.evaluate(() => {
      const ed = window.copytrack.session, { PIECES } = { PIECES: null };
      void PIECES;
      ed.track.add({ t: 'straight', x: 3, z: 3, l: 0, r: 0 });
      ed._changed();
      ed._render(0.016);
      return { folding: ed.view.folding };
    });
    assert.equal(r.folding, true, 'la pose anime');
    await page.waitForFunction(() => !window.copytrack.session.view.folding, null, { timeout: 3000 });
    await page.evaluate(() => { const A = window.copytrack; A.settings.reduceMotion = 'on'; A.saveSettings(); A._applyAccess(); });
    const r2 = await page.evaluate(() => { const ed = window.copytrack.session; ed.track.add({ t: 'straight', x: 9, z: 9, l: 0, r: 0 }); ed._changed(); ed._render(0.016); return ed.view.folding; });
    assert.equal(r2, false, 'animations réduites : pas de pose animée');
    await ctx.close();
  });

  await test('COÛT MESURÉ : une image de dépliage sur les 84 circuits (moyenne ≤ 1 ms, pire ≤ 3 ms de calcul)', async () => {
    const { ctx, page } = await device();
    const res = await page.evaluate(async () => {
      const A = window.copytrack, { TrackView } = await import('/js/trackMesh.js');
      const rows = [];
      for (const b of A.builtins) {
        const v = new TrackView(b.track, A.materials);
        const o = b.track.path ? { x: b.track.path[0][0], z: b.track.path[0][2] } : { x: 0, z: 0 };
        v.foldIn(o);
        const frames = 90, t0 = performance.now();
        for (let i = 0; i < frames; i++) v.updateFold(1 / 60);
        const ms = (performance.now() - t0) / frames;
        rows.push({ id: b.def.id, chunks: v.chunkMeshes.size, ms });
        v.foldIn(o); v.updateFold(1e6);
        for (const m of v.chunkMeshes) m.geometry.dispose();
      }
      return rows;
    });
    const avg = res.reduce((a, r) => a + r.ms, 0) / res.length, worst = res.reduce((a, r) => (r.ms > a.ms ? r : a));
    const most = res.reduce((a, r) => (r.chunks > a.chunks ? r : a));
    console.log(`       ${res.length} circuits : moyenne ${(avg * 1000).toFixed(1)} µs par image, pire ${(worst.ms * 1000).toFixed(1)} µs (${worst.id}, ${worst.chunks} tronçons) ; le plus de tronçons : ${most.id} (${most.chunks})`);
    assert.equal(res.length, 84);
    assert.ok(avg <= 1, 'moyenne ' + avg + ' ms'); assert.ok(worst.ms <= 3, 'pire ' + worst.ms + ' ms');
    await ctx.close();
  });
} finally {
  await browser.close();
  server.kill();
}
if (failures) { console.log(`\n${failures} test(s) en échec`); process.exit(1); }
console.log('\nTous les tests du navigateur (pliage) passent.');
