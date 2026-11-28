// Mode photo du Replay Theater (COMPLETE-020) dans un vrai navigateur : node tools/test-browser-photo.mjs   (npm run test:browser)
// Un replay est ouvert dans le Theater ; « 📷 Photo » passe à la caméra libre, masque toute l'interface (HUD, barre de temps, panneau, barre du replay), met la lecture en pause ;
// Entrée (ou le bouton) enregistre un PNG « trackigami-photo-….png » de la taille du canvas, qui n'est pas vide ; Échap revient (sans quitter le replay) ; RIEN n'a bougé dans la course :
// mêmes pas, même position, et le replay mené à son terme redonne EXACTEMENT le temps enregistré. Playwright absent : ignoré (ÉCHEC en CI / REQUIRE_BROWSER=1).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BUILTIN_TRACKS, buildBuiltin } from '../js/tracks.js';
import { botRun } from './seed-officiels.mjs';

const require = createRequire(import.meta.url);
let chromium;
const REQUIRED = !!(process.env.CI || process.env.REQUIRE_BROWSER);
const skip = (why) => { console.log((REQUIRED ? '  FAIL ' : '  skip ') + why + (REQUIRED ? ' : le test navigateur est OBLIGATOIRE ici (CI / REQUIRE_BROWSER)' : ' : test navigateur ignoré')); process.exit(REQUIRED ? 1 : 0); };
try { ({ chromium } = require('playwright')); } catch { skip('playwright introuvable'); }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9100 + Math.floor(Math.random() * 90);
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
async function device(locale = 'fr-FR') {
  const ctx = await browser.newContext({ locale, viewport: { width: 1000, height: 640 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
  await page.locator('#wl-name').fill('Photographe');
  await page.locator('#wl-submit').evaluate((el) => el.click());
  await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => { const A = window.copytrack; A.settings.tutorialDone = true; A.settings.telemetry = false; A.saveSettings(); });
  await page.waitForFunction(() => window.copytrack.ui.modalOpen, null, { timeout: 3000, polling: 50 }).catch(() => {});
  await page.evaluate(() => window.copytrack.ui.closeModal());
  return { ctx, page };
}

const run = botRun(buildBuiltin(BUILTIN_TRACKS[0]), null);
const shown = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const snap = (page) => page.evaluate(() => { const S = window.copytrack.session; return { steps: S.logic.steps, tick: S.tick, x: S.phys.pos.x, y: S.phys.pos.y, z: S.phys.pos.z, paused: S.replayPaused, cam: S.replayCam, state: S.state }; });

try {
  await test('Theater › Photo : caméra libre, interface masquée, lecture en pause ; la course ne bouge pas', async () => {
    const { ctx, page } = await device();
    await page.evaluate(({ inputs, time }) => { const A = window.copytrack; A.openTheater({ track: A.builtins[0].track, opts: {}, main: { inputs, time, label: 'Test' } }); }, run);
    await page.waitForFunction(() => window.copytrack.session && window.copytrack.session._th && window.copytrack.session.tick > 200, null, { timeout: 30000 });
    assert.equal(await shown(page, '#theater'), true); assert.equal(await shown(page, '#replay-bar'), true);
    const camBefore = await page.evaluate(() => window.copytrack.session.replayCam);
    await page.locator('#theater [data-th="photo"]').evaluate((el) => el.click());
    await page.waitForFunction(() => document.body.classList.contains('photo-on'), null, { timeout: 5000 });
    for (const sel of ['#hud', '#theater', '#theater-panel', '#replay-bar']) assert.equal(await shown(page, sel), false, sel + ' masqué');
    assert.equal(await shown(page, '#photo-bar'), true);
    const a = await snap(page);
    assert.equal(a.paused, true);
    assert.equal(await page.evaluate(() => { const S = window.copytrack.session; return S.camList.length + 2 === S.replayCam || S.replayCam >= S.camList.length; }), true);
    assert.equal(await page.evaluate(() => { const S = window.copytrack.session; return S.replayCam >= S.camList.length && ['Libre'].includes(S.theaterCameraName()); }), true, 'caméra libre');
    await page.waitForTimeout(500);
    const b = await snap(page);
    assert.deepEqual({ steps: b.steps, x: b.x, y: b.y, z: b.z }, { steps: a.steps, x: a.x, y: a.y, z: a.z }, 'en pause : rien n’avance');
    assert.notEqual(camBefore, undefined);
    await ctx.close();
  });

  await test('Entrée enregistre un PNG « trackigami-photo-… » de la taille du canvas, non vide ; Échap revient sans quitter le replay ; le replay mené au bout redonne EXACTEMENT le temps', async () => {
    const { ctx, page } = await device();
    await page.evaluate(({ inputs, time }) => { const A = window.copytrack; A.openTheater({ track: A.builtins[0].track, opts: {}, main: { inputs, time, label: 'Test' } }); }, run);
    await page.waitForFunction(() => window.copytrack.session && window.copytrack.session._th && window.copytrack.session.tick > 300, null, { timeout: 30000 });
    const before = await page.evaluate(() => ({ paused: window.copytrack.session.replayPaused, cam: window.copytrack.session.replayCam }));
    await page.locator('#theater [data-th="photo"]').evaluate((el) => el.click());
    await page.waitForFunction(() => document.body.classList.contains('photo-on'));
    const a = await snap(page);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.keyboard.press('Enter')]);
    assert.match(dl.suggestedFilename(), /^trackigami-photo-[a-z0-9-]+-\d+m\d\ds\.png$/);
    const file = await dl.path(), buf = readFileSync(file);
    assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'signature PNG');
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    const cv = await page.evaluate(() => ({ w: window.copytrack.renderer.domElement.width, h: window.copytrack.renderer.domElement.height }));
    assert.deepEqual([w, h], [cv.w, cv.h], 'taille du canvas');
    assert.ok(buf.length > 4000, 'image non vide (' + buf.length + ' octets)');
    const b = await snap(page);
    assert.deepEqual({ steps: b.steps, x: b.x, y: b.y, z: b.z }, { steps: a.steps, x: a.x, y: a.y, z: a.z }, 'la prise de vue ne touche pas à la course');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('photo-on'));
    assert.equal(await page.evaluate(() => window.copytrack.mode === 'race' && !!window.copytrack.session.replay), true, 'Échap n’a pas quitté le replay');
    assert.equal(await shown(page, '#theater'), true); assert.equal(await shown(page, '#photo-bar'), false);
    const c = await snap(page);
    assert.equal(c.paused, before.paused); assert.equal(c.cam, before.cam);
    // Le replay mené à son terme : le temps rejoué est exactement celui enregistré (la photo n'a rien changé).
    await page.evaluate(() => { const S = window.copytrack.session; S.replayPaused = false; S.replaySpeed = 4; });
    await page.waitForFunction(() => window.copytrack.session.state === 'finished', null, { timeout: 120000, polling: 200 });
    const t = await page.evaluate(() => window.copytrack.session.logic.time);
    assert.equal(t, run.time, 'même temps, au bit près');
    await ctx.close();
  });

  await test('anglais : bouton, barre du mode photo sans reste de français', async () => {
    const { ctx, page } = await device('en-GB');
    await page.evaluate(({ inputs, time }) => { const A = window.copytrack; A.openTheater({ track: A.builtins[0].track, opts: {}, main: { inputs, time, label: 'Test' } }); }, run);
    await page.waitForSelector('#theater [data-th="photo"]', { timeout: 20000 });
    await page.locator('#theater [data-th="photo"]').evaluate((el) => el.click());
    await page.waitForFunction(() => document.body.classList.contains('photo-on'));
    await page.waitForTimeout(400);
    const left = await page.evaluate(async () => {
      const { looksFrench } = await import('/js/i18n.js');
      const out = [], root = document.getElementById('photo-bar');
      for (const e of [root, ...root.querySelectorAll('*')]) { for (const n of e.childNodes) if (n.nodeType === 3 && n.nodeValue.trim() && looksFrench(n.nodeValue.trim())) out.push(n.nodeValue.trim()); if (e.title && looksFrench(e.title)) out.push('title: ' + e.title); }
      return out;
    });
    assert.deepEqual(left, []);
    assert.match(await page.locator('#photo-shoot').innerText(), /Take the photo/);
    await ctx.close();
  });
} finally {
  await browser.close();
  server.kill();
}
if (failures) { console.log(`\n${failures} test(s) en échec`); process.exit(1); }
console.log('\nTous les tests du navigateur (mode photo) passent.');
