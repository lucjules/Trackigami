// Direction par inclinaison du téléphone (COMPLETE-024) dans un vrai navigateur : node tools/test-browser-inclinaison.mjs   (npm run test:browser)
// Capteur SIMULÉ (événements deviceorientation) : désactivée par défaut et rien n'est écouté ; l'autorisation (iOS) n'est demandée que sur le clic de la case, refusée = case décochée et message ;
// activée : le volant suit l'inclinaison, calibrage, zone morte, sens inversé ; une touche garde la priorité ; la réglage est conservé ; textes traduits ; sans capteur : message clair.
// Playwright absent : ignoré (ÉCHEC en CI / REQUIRE_BROWSER=1). Le ressenti sur un vrai téléphone reste un essai manuel.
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



const fire = (page, beta, gamma, n = 30) => page.evaluate(({ beta, gamma, n }) => { for (let i = 0; i < n; i++) window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma, alpha: 0 })); }, { beta, gamma, n });
const steer = (page) => page.evaluate(() => window.copytrack.input.drive().steer);
// Un capteur de téléphone simulé : portrait (angle d'écran 0), avec ou sans demande d'autorisation (iOS).
async function addSensor(ctx, permission) {
  await ctx.addInitScript((permission) => {
    window.__perm = 0;
    class DOE extends Event {}
    if (permission) DOE.requestPermission = async () => { window.__perm++; return permission; };
    window.DeviceOrientationEvent = DOE;
    window.__listeners = 0;
    const add = window.addEventListener.bind(window);
    window.addEventListener = (t, f, o) => { if (t === 'deviceorientation') window.__listeners++; return add(t, f, o); };
  }, permission);
}

try {
  await test('désactivée par défaut : aucune écoute, aucune demande d’autorisation, le volant reste à 0', async () => {
    const { ctx, page } = await device();
    const r = await page.evaluate(() => ({ on: window.copytrack.settings.tilt, tilt: window.copytrack.input.tilt && window.copytrack.input.tilt.on, listening: !!window.copytrack._tiltListening }));
    assert.deepEqual(r, { on: false, tilt: false, listening: false });
    await fire(page, 0, 40); assert.equal(await steer(page), 0);
    await ctx.close();
  });
  await test('autorisation accordée sur le clic de la case : le volant suit l’inclinaison, calibrage, zone morte, sens, priorité d’une touche, réglage conservé', async () => {
    const browserCtx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 640 }, serviceWorkers: 'block' });
    await addSensor(browserCtx, 'granted');
    const page = await browserCtx.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
    await page.locator('#wl-name').fill('Inclin'); await page.locator('#wl-submit').evaluate((el) => el.click());
    await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
    await page.evaluate(() => { const A = window.copytrack; A.settings.tutorialDone = true; A.settings.telemetry = false; A.saveSettings(); A.ui.closeModal(); A._renderOptions(); });
    assert.equal(await page.evaluate(() => window.__listeners), 0, 'rien n’est écouté tant que la case n’est pas cochée');
    assert.equal(await page.evaluate(() => window.__perm), 0, 'aucune demande d’autorisation avant le geste');
    await page.evaluate(() => document.getElementById('opt-tilt').click());      // le geste
    await page.waitForFunction(() => window.copytrack.settings.tilt === true, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__perm), 1, 'autorisation demandée une fois, sur le clic');
    assert.equal(await page.evaluate(() => window.__listeners), 1);
    await fire(page, 0, 0, 5);
    assert.equal(await steer(page), 0, 'le premier angle est le tout droit');
    await fire(page, 0, 20, 40);
    assert.ok(await steer(page) > 0.4, 'incliné à droite : volant à droite');
    await fire(page, 0, -20, 40);
    assert.ok(await steer(page) < -0.4, 'incliné à gauche : volant à gauche');
    await fire(page, 0, 2, 40); assert.equal(await steer(page), 0, 'dans la zone morte : tout droit');
    await fire(page, 0, 25, 40); await page.evaluate(() => document.getElementById('opt-tilt-cal').click());
    assert.equal(await steer(page), 0, 'calibré : la position tenue est le tout droit');
    await page.evaluate(() => { const i = document.getElementById('opt-tilt-inv'); i.checked = true; i.dispatchEvent(new Event('change')); });
    await fire(page, 0, 45, 40); assert.ok(await steer(page) < -0.4, 'sens inversé');
    await page.evaluate(() => { window.copytrack.input.touch.left = true; });
    assert.equal(await steer(page), -1, 'le bouton ◀ garde la priorité'); // (-1 aussi pour l'inclinaison inversée : on vérifie la droite)
    await page.evaluate(() => { window.copytrack.input.touch.left = false; window.copytrack.input.touch.right = true; });
    assert.equal(await steer(page), 1, 'le bouton ▶ l’emporte sur l’inclinaison');
    await page.evaluate(() => { window.copytrack.input.touch.right = false; });
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /settings/.test(k)))));
    assert.equal(saved.tilt, true); assert.equal(saved.tiltInvert, true);
    await page.evaluate(() => document.getElementById('opt-tilt').click());      // désactivée
    await page.waitForFunction(() => window.copytrack.settings.tilt === false, null, { timeout: 5000 });
    await fire(page, 0, 40); assert.equal(await steer(page), 0, 'désactivée : volant à 0');
    await browserCtx.close();
  });
  await test('autorisation refusée : la case se décoche, le message le dit, rien n’est écouté', async () => {
    const browserCtx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 640 }, serviceWorkers: 'block' });
    await addSensor(browserCtx, 'denied');
    const page = await browserCtx.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
    await page.locator('#wl-name').fill('Inclin'); await page.locator('#wl-submit').evaluate((el) => el.click());
    await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
    await page.evaluate(() => { const A = window.copytrack; A.settings.tutorialDone = true; A.ui.closeModal(); A._renderOptions(); document.getElementById('opt-tilt').click(); });
    await page.waitForFunction(() => /refusée/.test(document.getElementById('opt-tilt-msg').textContent), null, { timeout: 5000 });
    const r = await page.evaluate(() => ({ checked: document.getElementById('opt-tilt').checked, on: window.copytrack.settings.tilt, listeners: window.__listeners }));
    assert.deepEqual(r, { checked: false, on: false, listeners: 0 });
    await browserCtx.close();
  });
  await test('sans capteur (ordinateur) : message clair, case décochée', async () => {
    const browserCtx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1000, height: 640 }, serviceWorkers: 'block' });
    await browserCtx.addInitScript(() => { delete window.DeviceOrientationEvent; });
    const page = await browserCtx.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
    await page.locator('#wl-name').fill('Inclin'); await page.locator('#wl-submit').evaluate((el) => el.click());
    await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
    await page.evaluate(() => { const A = window.copytrack; A.ui.closeModal(); A._renderOptions(); document.getElementById('opt-tilt').click(); });
    await page.waitForFunction(() => /ne donne pas/.test(document.getElementById('opt-tilt-msg').textContent), null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => document.getElementById('opt-tilt').checked), false);
    await browserCtx.close();
  });
  await test('textes traduits : anglais et espagnol', async () => {
    const { ctx, page } = await device();
    for (const [lang, re] of [['en', /Steer by tilting/], ['es', /Dirección por inclinación/]]) {
      await page.evaluate((l) => { document.querySelector(`[data-lang="${l}"]`).click(); }, lang);
      await page.waitForFunction((r) => new RegExp(r).test(document.body.innerText) || new RegExp(r).test(document.body.textContent), re.source, { timeout: 5000 });
    }
    await ctx.close();
  });
} finally {
  await browser.close(); server.kill();
}
if (failures) { console.log(`\n${failures} test(s) navigateur en échec`); process.exit(1); }
console.log('\nTous les tests navigateur de la direction par inclinaison passent.');
