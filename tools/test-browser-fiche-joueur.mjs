// Fiche publique d'un joueur (COMPLETE-023) dans un vrai navigateur : node tools/test-browser-fiche-joueur.mjs   (npm run test:browser)
// Serveur simulé (aucun accès réseau) : la fiche s'ouvre depuis la ligne d'un classement, montre titre, médailles (calculées avec les barèmes du jeu), records notables, circuits publiés et
// abonnés ; le pseudo et les noms de circuits des joueurs sont ÉCHAPPÉS et jamais traduits ; aucune session n'est créée pour la lire ; joueur inconnu et étape SQL absente : messages
// clairs ; en espagnol, les textes du jeu sont traduits mais pas ceux du joueur. Playwright absent : ignoré (ÉCHEC en CI / REQUIRE_BROWSER=1).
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


const ID = '00000000-0000-4000-8000-0000000000a1';
const TID = '10000000-0000-4000-8000-000000000001';
const json = (r, body, status = 200, headers = {}) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...headers }, body: JSON.stringify(body) });
// Le serveur simulé : player_card, classement du premier circuit, comptage ; tout le reste est refusé. Les requêtes d'authentification sont comptées (il ne doit y en avoir AUCUNE).
async function fake(page, mode, seen) {
  await page.route(/supabase\.co/, async (r) => {
    const u = r.request().url();
    seen.push(u);
    if (/\/auth\/v1\//.test(u)) return json(r, { error: 'non' }, 400);
    if (/rpc\/player_card/.test(u)) {
      if (mode.card === 'missing') return json(r, { code: 'PGRST202', message: 'Could not find the function public.player_card' }, 404);
      if (mode.card === 'unknown') return json(r, null);
      return json(r, await page.evaluate(({ id, tid, key }) => ({
        id, name: '<u>Ana</u>', title: 'pilote', since: '2026-01-02T10:00:00+00:00', followers: 3,
        tracks: [{ id: tid, name: '<img src=x onerror=window.__xss=1>', decor: 'desert', likes: 4, plays: 9, created_at: '2026-06-01' }],
        official: [{ key, time: 1.5 }],
        records: [{ key, name: 'x', time: 41.25, place: 1, at: '2026-03-01' }, { key: 'b-inconnu-zzz', name: '<i>Circuit à moi</i>', time: 50.5, place: 3, at: '2026-03-02' }],
      }), { id: ID, tid: TID, key: await page.evaluate(() => window.copytrack.builtins[0].key) }));
    }
    if (/rest\/v1\/scores\?.*select=player/.test(u)) return json(r, [], 200, { 'content-range': '0-0/1' });
    if (/rest\/v1\/scores\?/.test(u)) return json(r, [{ player: ID, time: 41.25, updated_at: '2026-03-01T10:00:00Z', has_ghost: false, ghost_veh: null, title: 'pilote', players: { name: 'Ana', title: 'pilote' } }]);
    if (/rest\/v1\/tracks\?/.test(u)) return json(r, []);
    return json(r, []);
  });
}

try {
  await test('la fiche : titre, abonnés, médailles (barèmes du jeu), records notables, circuits publiés ; textes de joueurs échappés et non traduits ; aucune session créée', async () => {
    const { ctx, page } = await device();
    const seen = []; await fake(page, {}, seen);
    await page.evaluate((id) => window.copytrack.openPlayerCard(id), ID);
    await page.waitForSelector('.pcard .pcard-name', { timeout: 10000 });
    const t = await page.evaluate(() => ({ html: document.querySelector('.pcard').innerHTML, text: document.querySelector('.pcard').innerText, xss: window.__xss || 0,
      name: document.querySelector('.pcard-name > span').textContent, off: [...document.querySelectorAll('.pcard [data-i18n="off"]')].length }));
    assert.equal(t.xss, 0, 'aucun script exécuté'); assert.equal(t.name, '<u>Ana</u>'); assert.ok(!t.html.includes('<img') && !t.html.includes('<u>Ana'), 'balises échappées');
    assert.match(t.text, /Fiche du joueur|Médailles/); assert.match(t.text, /3 abonnés/); assert.match(t.text, /Inscrit le .*2026/);
    assert.match(t.text, /Circuits de la carrière courus : 1 sur \d+/);
    assert.match(t.text, /1er[\s\S]*0:41|1er[\s\S]*41/); assert.match(t.text, /3e[\s\S]*<i>Circuit à moi<\/i>/); assert.ok(t.text.includes('<img src=x onerror=window.__xss=1>'), 'nom de circuit affiché tel quel');
    assert.ok(t.off >= 3, 'pseudo et noms de circuits marqués data-i18n=off');
    const medals = await page.evaluate(() => [...document.querySelectorAll('.pcard-medals li b')].map((b) => +b.textContent));
    assert.deepEqual(medals, [1, 0, 0, 0], 'un temps de 1,5 s : médaille de cristal sur le circuit 1');
    assert.equal(seen.filter((u) => /\/auth\/v1\//.test(u)).length, 0, 'aucune session créée pour lire');
    assert.ok(seen.some((u) => /rpc\/player_card/.test(u)));
    await ctx.close();
  });
  await test('depuis un classement : le pseudo d’une ligne ouvre la fiche de ce joueur (bouton au clavier)', async () => {
    const { ctx, page } = await device();
    const seen = []; await fake(page, {}, seen);
    await page.evaluate(() => { const A = window.copytrack; A.openBuiltinHub(0, 'tracks'); });
    await page.waitForSelector('#hub-board .lb-card', { timeout: 15000 }).catch(async () => {
      await page.evaluate(() => { for (const b of document.querySelectorAll('#hub-board [data-tab], #hub-board button')) if (/monde|world/i.test(b.dataset.tab || b.textContent)) b.click(); });
    });
    await page.waitForSelector('#hub-board .lb-card', { timeout: 15000 });
    assert.equal(await page.locator('#hub-board .lb-card').first().textContent(), 'Ana');
    await page.locator('#hub-board .lb-card').first().focus(); await page.keyboard.press('Enter');
    await page.waitForSelector('.pcard .pcard-name', { timeout: 10000 });
    assert.ok(seen.some((u) => /rpc\/player_card/.test(u)) && seen.filter((u) => /\/auth\/v1\//.test(u)).length === 0);
    await ctx.close();
  });
  await test('joueur inconnu et étape SQL absente : messages clairs, rien ne casse', async () => {
    for (const [card, re] of [['unknown', /introuvable/], ['missing', /pas encore à jour/]]) {
      const { ctx, page } = await device();
      await fake(page, { card }, []);
      await page.evaluate((id) => window.copytrack.openPlayerCard(id), ID);
      await page.waitForFunction(() => /introuvable|pas encore à jour/.test(document.querySelector('.pcard').innerText) && !document.querySelector('.pcard .pcard-name'), null, { timeout: 10000 });
      assert.match(await page.locator('.pcard').innerText(), re);
      await ctx.close();
    }
  });
  await test('en espagnol : les textes du jeu sont traduits, ceux du joueur restent tels quels', async () => {
    const { ctx, page } = await device('es-ES');
    await page.evaluate(() => window.copytrack.setLanguage ? window.copytrack.setLanguage('es') : null);
    const seen = []; await fake(page, {}, seen);
    await page.evaluate(async () => { const m = await import('/js/i18n.js'); m.setLang('es'); });
    await page.evaluate((id) => window.copytrack.openPlayerCard(id), ID);
    await page.waitForSelector('.pcard .pcard-name', { timeout: 10000 });
    await page.waitForFunction(() => /seguidores/.test(document.querySelector('.pcard').innerText), null, { timeout: 5000 });
    const t = await page.locator('.pcard').innerText();
    assert.match(t, /Récords destacados/); assert.match(t, /Circuitos publicados/); assert.match(t, /Registrado el/); assert.ok(t.includes('<img src=x onerror=window.__xss=1>') && t.includes('<u>Ana</u>'));
    await ctx.close();
  });
} finally {
  await browser.close(); server.kill();
}
if (failures) { console.log(`\n${failures} test(s) navigateur en échec`); process.exit(1); }
console.log('\nTous les tests navigateur de la fiche publique d’un joueur passent.');
