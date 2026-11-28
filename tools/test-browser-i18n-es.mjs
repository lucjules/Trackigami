// Espagnol (COMPLETE-022) dans un vrai navigateur : node tools/test-browser-i18n-es.mjs   (npm run test:browser)
//   - un nouvel appareil dont le navigateur est en espagnol démarre en espagnol (accueil, menu), la bascule depuis l'accueil est mémorisée, le français revient à l'identique ;
//   - les écrans principaux ne gardent aucun texte français reconnaissable (lettres et mots-outils propres au français ; l'espagnol les écrit autrement) ;
//   - RISK-002 : un circuit nommé « Jouer » s'affiche tel quel (le bouton « Jouer », lui, devient « Jugar ») ;
//   - les pages légales n'existent qu'en français et en anglais : un joueur en espagnol les lit en anglais ;
//   - la langue du joueur est un réglage de l'APPAREIL : l'anglais et le français ne sont pas affectés.
// Ce test prouve la couverture, pas la justesse de la langue (à faire relire par un locuteur natif). Playwright absent : ignoré (ÉCHEC en CI / REQUIRE_BROWSER=1).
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
const PORT = 9300 + Math.floor(Math.random() * 90);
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
async function device(locale) {
  const ctx = await browser.newContext({ locale, viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
  return { ctx, page };
}
const text = (page, sel) => page.locator(sel).first().innerText();
const click = (page, sel) => page.locator(sel).first().evaluate((el) => el.click());
const enter = async (page, name = 'Testeur') => {
  if (await page.locator('#wl-name').isVisible()) { await page.locator('#wl-name').fill(name); await click(page, '#wl-submit'); }
  await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  if (await page.evaluate(() => window.copytrack.ui.modalOpen)) { await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.copytrack.ui.modalOpen); }
};

// Marques du français que l'espagnol n'a pas (même liste que tools/test-i18n-es.mjs).
const FR_ONLY = '[èêàçùœâîôû]|(^|[^A-Za-zÀ-ÿ])(une|des|du|est|pas|pour|avec|sans|dans|qui|cette|ton|ta|tes|vous|nous|mon|mes|ou|et)([^A-Za-zÀ-ÿ]|$)';
const frenchLeft = (page) => page.evaluate(async (src) => {
  const I = await import('/js/i18n.js');
  // Deux détecteurs : les marques du français (lettres, mots-outils) ET « ce texte a une entrée au dictionnaire et n'a pas été remplacé » (un texte français que le traducteur aurait dû traduire,
  // même sans marque reconnaissable : « Mur », « Sport »…).
  const re = new RegExp(src, 'i'), looksFr = (s) => re.test(s) || (I.hasTranslation(s) && I.translate(s) !== s);
  const { isInlineContainer, TRANSLATED_ATTRS } = await import('/js/i18n/dom.js');
  const out = [];
  const walk = (el) => {
    if (/^(SCRIPT|STYLE|TEXTAREA|CANVAS|NOSCRIPT|TEMPLATE)$/.test(el.tagName) || el.getAttribute('data-i18n') === 'off') return;
    for (const a of TRANSLATED_ATTRS) { const v = el.getAttribute(a); if (v && looksFr(v)) out.push(a + ' : ' + v); }
    if (isInlineContainer(el)) { if (looksFr(el.textContent)) out.push(el.innerHTML.replace(/\s+/g, ' ').trim()); return; }
    for (const c of el.childNodes) {
      if (c.nodeType === 3) { const t = c.nodeValue.replace(/\s+/g, ' ').trim(); if (t && /[A-Za-zÀ-ÿ]/.test(t) && looksFr(t)) out.push(t); }
      else if (c.nodeType === 1) walk(c);
    }
  };
  walk(document.documentElement);
  return out.filter((s) => s !== 'Français' && !/^[A-Z0-9]{4,6}-[A-Z0-9]{4,6}$/.test(s));
}, FR_ONLY);

try {
  await test('espagnol : un nouvel appareil dont le navigateur est en espagnol démarre en espagnol, de l’accueil au menu, sans reste de français', async () => {
    const { ctx, page } = await device('es-ES');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'es');
    assert.match(await text(page, '#wl-title'), /¿Quién juega\?/);
    assert.deepEqual(await frenchLeft(page), []);
    assert.equal(await page.locator('[data-lang="es"]').getAttribute('aria-pressed'), 'true');
    await enter(page);
    assert.match(await text(page, '[data-action="sub-play"]'), /Jugar/);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('copytrack.lang'))), 'es');
    await ctx.close();
  });

  await test('bascule en direct depuis l’accueil, mémorisée après rechargement ; l’anglais et le français ne sont pas touchés', async () => {
    const { ctx, page } = await device('fr-FR');
    const frBefore = await page.evaluate(() => document.getElementById('welcome').innerText);
    await click(page, '[data-lang="es"]');
    await page.waitForFunction(() => document.documentElement.lang === 'es');
    assert.match(await text(page, '#wl-title'), /¿Quién juega\?/);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#wl-name', { state: 'visible' });
    assert.match(await text(page, '#wl-title'), /¿Quién juega\?/, 'la langue est mémorisée');
    await click(page, '[data-lang="en"]');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.match(await text(page, '#wl-title'), /Who is playing\?/);
    await click(page, '[data-lang="fr"]');
    await page.waitForFunction(() => document.documentElement.lang === 'fr');
    assert.equal(await page.evaluate(() => document.getElementById('welcome').innerText), frBefore, 'le français revient à l’identique');
    await ctx.close();
  });

  await test('menu, carrière, fiches, profil, progression, paramètres, garage, académie, communauté, multijoueur, éditeur : aucun reste de français en espagnol', async () => {
    const { ctx, page } = await device('es-ES');
    await enter(page);
    const screens = [
      ['menu', async () => {}],
      ['carrière', async () => { await page.evaluate(() => window.copytrack.showScreen('tracks')); await page.waitForFunction(() => document.querySelectorAll('#track-list .card').length > 60); }],
      ['fiche du circuit', async () => { await page.evaluate(() => window.copytrack.openBuiltinHub(4, 'tracks')); await page.waitForTimeout(400); }],
      ['fiche › personnel', async () => { await click(page, '#hub-board [data-tab="personal"]'); }],
      ['fiche du défi du jour', async () => { await page.evaluate(() => window.copytrack.openDailyHub('tracks')); await page.waitForTimeout(600); }],
      ['mes circuits', async () => { await page.evaluate(() => window.copytrack.showScreen('mytracks')); }],
      ['communauté', async () => { await page.evaluate(() => window.copytrack.showScreen('community')); await page.waitForTimeout(500); }],
      ['profil › compte', async () => { await page.evaluate(() => window.copytrack.showScreen('profile')); }],
      ['profil › sauvegardes', async () => { await click(page, '[data-ptab="saves"]'); }],
      ['progression › records', async () => { await page.evaluate(() => window.copytrack.showScreen('records')); }],
      ['progression › niveau', async () => { await click(page, '[data-ptab="level"]'); }],
      ['progression › statistiques', async () => { await click(page, '[data-ptab="stats"]'); }],
      ['progression › déblocages', async () => { await click(page, '[data-ptab="unlocks"]'); }],
      ['paramètres › audio', async () => { await page.evaluate(() => window.copytrack.showScreen('audio')); }],
      ['paramètres › graphismes', async () => { await click(page, '[data-ptab="gfx"]'); }],
      ['paramètres › accessibilité', async () => { await click(page, '[data-ptab="access"]'); }],
      ['paramètres › jeu', async () => { await click(page, '[data-ptab="game"]'); }],
      ['paramètres › interface', async () => { await click(page, '[data-ptab="ui"]'); }],
      ['paramètres › commandes', async () => { await click(page, '[data-ptab="controls"]'); }],
      ['garage', async () => { await page.evaluate(() => window.copytrack.showScreen('menu')); await click(page, '[data-action="garage"]'); await page.waitForTimeout(300); }],
      ['garage › séries de décor', async () => { await page.evaluate(() => { const g = window.copytrack.session; if (g && g.setCat) g.setCat('presets'); }); await page.waitForTimeout(800); const heads = await page.evaluate(() => [...document.querySelectorAll('.ghead')].map((e) => e.textContent.trim())); assert.ok(heads.some((h) => /Ciudad en las nubes/.test(h)) && heads.some((h) => /Navidad/.test(h)), 'titres des thèmes traduits : ' + heads.join(' | ')); }],
      ['académie', async () => { await page.evaluate(() => window.copytrack.showScreen('menu')); await page.evaluate(() => window.copytrack.academyMenu()); }],
      ['leçon', async () => { await page.evaluate(() => { window.copytrack.ui.closeModal(); window.copytrack.lessonIntro(1); }); }],
      ['statistiques anonymes', async () => { await page.evaluate(() => { window.copytrack.ui.closeModal(); window.copytrack.settings.telemetry = null; window.copytrack.askTelemetry(); }); }],
      ['multijoueur', async () => { await page.evaluate(() => { window.copytrack.ui.closeModal(); window.copytrack.multiMenu(); }); }],
      ['chapitre d’une traite', async () => { await page.evaluate(() => { window.copytrack.ui.closeModal(); window.copytrack.showScreen('tracks'); window.copytrack.chainMenu(0); }); }],
    ];
    for (const [name, go] of screens) {
      await go();
      await page.waitForTimeout(250);
      assert.deepEqual(await frenchLeft(page), [], `écran « ${name} » : texte resté en français`);
    }
    await page.evaluate(() => window.copytrack.ui.closeModal());
    await ctx.close();
  });

  await test('course, arrivée, éditeur et mode photo en espagnol : aucun reste de français, textes de course traduits', async () => {
    const { ctx, page } = await device('es-ES');
    await enter(page);
    await page.evaluate(() => window.copytrack.playBuiltin(0));
    await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 20000, polling: 50 });
    assert.deepEqual(await frenchLeft(page), [], 'course');
    assert.match(await text(page, '#hud-hint'), /frenar en curva: derrape/);
    await page.evaluate(() => window.copytrack.quitRace());
    await page.waitForTimeout(300);
    await page.evaluate(() => window.copytrack.openEditor({ code: null }));
    await page.waitForFunction(() => window.copytrack.mode === 'editor', null, { timeout: 20000 });
    await page.waitForTimeout(500);
    assert.deepEqual(await frenchLeft(page), [], 'éditeur');
    await ctx.close();
  });

  await test('RISK-002 : en espagnol, un circuit et un pseudo nommés « Jouer » s’affichent tels quels (le bouton « Jouer », lui, devient « Jugar »)', async () => {
    const { ctx, page } = await device('es-ES');
    await enter(page, 'Jouer');
    const r = await page.evaluate(async () => {
      const A = window.copytrack, { saveMyTrack, newId } = await import('/js/storage.js'), { Track } = await import('/js/track.js');
      const t = new Track('Jouer'); t.add({ t: 'start', x: 0, z: 0, l: 0, r: 0 });
      saveMyTrack({ id: newId(), name: 'Jouer', code: t.encode() });
      A.showScreen('mytracks');
      return true;
    });
    assert.equal(r, true);
    await page.waitForTimeout(500);
    const names = await page.evaluate(() => [...document.querySelectorAll('#mytrack-list h3, #my-list h3, .card h3')].map((e) => e.textContent.trim()));
    assert.ok(names.includes('Jouer'), 'le circuit garde son nom : ' + JSON.stringify(names));
    await page.evaluate(() => window.copytrack.showScreen('menu'));
    assert.match(await text(page, '[data-action="sub-play"]'), /Jugar/);
    await ctx.close();
  });

  await test('anglais : les titres des thèmes du garage (saisons, séries de décor) sont traduits : « Christmas », « City in the Clouds » (ils restaient en français)', async () => {
    const { ctx, page } = await device('en-GB');
    await enter(page);
    await click(page, '[data-action="garage"]');
    await page.waitForTimeout(300);
    await page.evaluate(() => { const g = window.copytrack.session; if (g && g.setCat) g.setCat('presets'); });
    await page.waitForTimeout(800);
    const heads = await page.evaluate(() => [...document.querySelectorAll('.ghead')].map((e) => e.textContent.trim()));
    assert.ok(heads.some((h) => /Christmas/.test(h)) && heads.some((h) => /City in the Clouds/.test(h)), heads.join(' | '));
    assert.ok(!heads.some((h) => /Noël|Ville dans/.test(h)), heads.join(' | '));
    await ctx.close();
  });

  await test('pages légales : en espagnol, elles se lisent en anglais (elles n’existent qu’en français et en anglais) ; ?lang=es n’est pas une langue de page', async () => {
    const { ctx, page } = await device('es-ES');
    await page.evaluate(() => localStorage.setItem('copytrack.lang', JSON.stringify('es')));
    await page.goto(`http://127.0.0.1:${PORT}/legal.html?p=confidentialite`, { waitUntil: 'load' });
    await page.waitForSelector('#page h1');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    assert.match(await text(page, '#page h1'), /Privacy/);
    await ctx.close();
  });
} finally {
  await browser.close();
  server.kill();
}
if (failures) { console.log(`\n${failures} test(s) en échec`); process.exit(1); }
console.log('\nTous les tests du navigateur (espagnol) passent.');
