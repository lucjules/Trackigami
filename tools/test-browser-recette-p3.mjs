// Constats P3 de la recette de stabilisation (docs/audit/RECETTE-STABILISATION.md §5), dans un vrai navigateur :
//   node tools/test-browser-recette-p3.mjs   (npm run test:browser)
// Téléphone simulé en paysage (844 × 390) et en portrait (390 × 844), français et anglais ; clavier + souris (1280 × 720) pour les constats clavier.
// Chaque bloc porte l'identifiant du constat (REC-0xx). Playwright absent : test ignoré (ÉCHEC en CI / REQUIRE_BROWSER=1).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;      // (ONLY=REC-011 : ne lancer que les tests dont le nom correspond)
  const before = errors.length;
  try { await fn(); if (errors.length > before) throw new Error('erreurs de la page : ' + errors.slice(before).join(' | ')); console.log('  ok   ' + name); }
  catch (e) { failures++; console.log('  FAIL ' + name + '\n       ' + String(e.stack || e.message).split('\n').slice(0, 8).join('\n       ')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEW = { land: { width: 844, height: 390 }, port: { width: 390, height: 844 }, kb: { width: 1280, height: 720 } };

/** Page neuve (accueil affiché) : `kind` = land | port | kb, `lang` = fr | en. */
async function open(kind, lang, { enter = false, name = 'Recette', extra = {} } = {}) {
  const touch = kind !== 'kb';
  const ctx = await browser.newContext({ locale: { en: 'en-US', es: 'es-ES' }[lang] || 'fr-FR', viewport: VIEW[kind], deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
  if (enter) await enterMenu(page, name);
  return { ctx, page };
}
async function enterMenu(page, name = 'Recette') {
  await page.locator('#wl-name').fill(name);
  await page.locator('#wl-submit').evaluate((el) => el.click());
  await page.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => { const A = window.copytrack; A.settings.tutorialDone = true; A.settings.telemetry = false; A.saveSettings(); });
  await page.waitForFunction(() => window.copytrack.ui.modalOpen, null, { timeout: 3000, polling: 50 }).catch(() => {});
  await page.evaluate(() => window.copytrack.ui.closeModal());
}
/** Glisser tactile réel (événements CDP) de (x0, y0) à (x1, y1). */
async function drag(ctx, page, x0, y0, x1, y1) {
  const c = await ctx.newCDPSession(page);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 8; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }] }); await sleep(25); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
}

try {
  // ───────────── REC-002 : accueil, téléphone en paysage : le sélecteur de langue est atteignable sur « Connexion » et « Créer un compte » ─────────────
  for (const lang of ['fr', 'en']) for (const kind of ['land', 'port']) {
    await test(`REC-002 accueil ${kind} ${lang} : haut de la carte et sélecteur de langue visibles sur chaque onglet`, async () => {
      const { ctx, page } = await open(kind, lang);
      for (const tab of ['guest', 'login', 'signup']) {
        await page.locator(`#welcome [data-wl="${tab}"]`).evaluate((el) => el.click());
        await sleep(300);
        const m = await page.evaluate(() => {
          const w = document.getElementById('welcome'); w.scrollTop = 0; const card = w.firstElementChild.getBoundingClientRect();
          const lb = [...w.querySelectorAll('button')].find((b) => /^(Français|English)$/.test(b.textContent.trim())).getBoundingClientRect();
          w.scrollTop = w.scrollHeight;
          const bottom = w.firstElementChild.getBoundingClientRect().bottom;
          return { cardTop: card.top, langTop: lb.top, langBottom: lb.bottom, vh: window.innerHeight, bottomAfterScroll: bottom };
        });
        assert.ok(m.cardTop >= 0, `${tab} : le haut de la carte est au-dessus de l'écran (${m.cardTop})`);
        assert.ok(m.langTop >= 0 && m.langBottom <= m.vh, `${tab} : le sélecteur de langue est hors écran (${m.langTop})`);
        assert.ok(m.bottomAfterScroll <= m.vh + 1, `${tab} : le bas de la carte n'est pas atteignable (${m.bottomAfterScroll} > ${m.vh})`);
      }
      await ctx.close();
    });
  }

  // ───────────── REC-003 : fiche de circuit : la carte ne prend pas tout l'écran en paysage ; un glisser sur la colonne du classement fait défiler ─────────────
  const openHub = async (page) => {
    await page.evaluate(() => document.querySelector('#menu [data-action="sub-play"]').click());
    await page.locator('#menu-sub-play [data-action="play"]').evaluate((el) => el.click());
    await page.waitForFunction(() => document.querySelectorAll('#track-list .card .num').length > 5, null, { timeout: 20000 });
    await page.locator('#track-list .card:has(.num) .thumb').first().evaluate((el) => el.click());
    await page.waitForFunction(() => !document.getElementById('race-hub').classList.contains('hidden'), null, { timeout: 15000 });
    await sleep(900);
  };
  for (const lang of ['fr', 'en']) for (const kind of ['land', 'port']) {
    await test(`REC-003 fiche de circuit ${kind} ${lang} : le classement est atteignable en glissant ailleurs que sur la carte`, async () => {
      const { ctx, page } = await open(kind, lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await openHub(page);
      const g = await page.evaluate(() => {
        const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
        return { vw: window.innerWidth, vh: window.innerHeight, map: r('hub-map'), board: r('hub-board'), facts: r('hub-facts'), legend: r('hub-legend') };
      });
      if (kind === 'land') {
        assert.ok(g.map.h <= g.vh * 0.8, `la carte (${Math.round(g.map.h)} px) prend presque tout l'écran (${g.vh} px)`);
        assert.ok(g.board.x > g.map.x + g.map.w - 2, `le classement (x=${Math.round(g.board.x)}) devrait être à droite de la carte (fin à ${Math.round(g.map.x + g.map.w)})`);
      }
      const before = await page.evaluate(() => document.getElementById('race-hub').scrollTop);
      // Point de départ du glisser : dans la colonne du classement (paysage) ou sous la carte (portrait), jamais sur la carte ni sur la barre « Jouer ».
      const sx = kind === 'land' ? Math.round(g.board.x + g.board.w / 2) : Math.round(g.vw / 2);
      const sy = kind === 'land' ? 250 : Math.min(g.vh - 120, Math.round(g.legend.y + 4));
      assert.ok(sy > 0 && sy < g.vh, 'point de départ du glisser dans l’écran');
      await drag(ctx, page, sx, sy, sx, Math.max(8, sy - 200));
      const after = await page.evaluate(() => document.getElementById('race-hub').scrollTop);
      assert.ok(after - before > 100, `un glisser vertical hors de la carte devrait faire défiler la fiche (scrollTop ${before} → ${after})`);
      await ctx.close();
    });
  }

  // ───────────── REC-005 : arrivée chargée, téléphone en paysage : les deux rangées de boutons restent à l'écran ─────────────
  for (const lang of ['fr', 'en']) {
    await test(`REC-005 arrivée chargée land ${lang} : « Rejouer » et le second rang de boutons sont dans l'écran, sans défiler`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true });
      await page.evaluate(() => {
        const A = window.copytrack, $ = (id) => document.getElementById(id);
        $('fin-medal').innerHTML = '<span class="medal"></span>';
        $('fin-time').textContent = '00:48.167';
        $('fin-reward').innerHTML = '+120 ◆<small>Bonus ×2</small>';
        const xp = $('fin-xp'); xp.classList.remove('hidden');
        xp.innerHTML = '<span class="xp-gain">+290 XP</span> <span class="xp-lv">Level 2 ⬆</span><span class="xp-bar"><i style="width:90%"></i></span><small class="xp-why">First finish of the day on this track +20 · New medal +120 · Bonus goal +30 · Daily challenges +40 · Streak +10</small>';
        $('fin-detail').innerHTML = 'Medal earned : <b>Gold</b><br>Next goal : <b>00:45.800</b>';
        const gl = $('fin-goal'); gl.classList.remove('hidden'); gl.textContent = '★ Bonus goal : finish in under 50.5 s — done! +50 ◆';
        const on = $('fin-online'); on.classList.remove('hidden'); on.textContent = '🌍 Leaderboard : server unreachable (internet connection ?).';
        const co = $('fin-coach'); co.classList.remove('hidden');
        co.innerHTML = '<b>💡 Tips</b> compared to the gold ghost (00:48.108)<ol><li>Sector 1 : 0.06 s lost with no clear cause. Watch this passage in the Replay Theater.</li></ol><button class="btn">🎬 See these passages in the Replay Theater</button>';
        $('fin-next').classList.remove('hidden');
        A.ui.showOverlay('finish');
      });
      await sleep(400);
      const m = await page.evaluate(() => {
        const vh = window.innerHeight, ids = ['restart', 'next', 'quit', 'watch-replay', 'share-ghost', 'leaderboard', 'race-hub'];
        const out = ids.map((a) => { const b = document.querySelector(`#finish [data-action="${a}"]`).getBoundingClientRect(); return { a, top: Math.round(b.top), bottom: Math.round(b.bottom) }; });
        const panel = document.querySelector('#finish .finish-panel'), pr = panel.getBoundingClientRect();
        return { vh, out, panelBottom: Math.round(pr.bottom), canScroll: panel.scrollHeight > panel.clientHeight };
      });
      for (const b of m.out) assert.ok(b.top >= 0 && b.bottom <= m.vh, `bouton « ${b.a} » hors écran (y ${b.top}–${b.bottom} pour ${m.vh} px) : ${JSON.stringify(m)}`);
      await ctx.close();
    });
  }

  // ───────────── REC-004 : replay et Theater au tactile : plus de boutons de conduite ─────────────
  const RUN = JSON.parse(readFileSync(join(root, 'tools/compat/corpus.json'), 'utf8')).runs.find((r) => r.source === 'builtin:eclats');
  for (const lang of ['fr', 'en']) {
    await test(`REC-004 Theater tactile land ${lang} : les boutons de conduite sont masqués, et reviennent en course`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      const shown = () => page.evaluate(() => { const t = document.getElementById('touch'), b = [...t.querySelectorAll('button')]; return { touch: t.checkVisibility(), buttons: b.filter((x) => x.checkVisibility()).length, bar: !document.getElementById('replay-bar').classList.contains('hidden') }; });
      await page.evaluate((run) => { const A = window.copytrack, i = A.builtins.findIndex((b) => b.def.id === 'eclats'); A.openTheater({ track: A.builtins[i].track, main: { inputs: run.inputs, time: run.time, label: 'Essai' }, back: null }); }, RUN);
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session._th, null, { timeout: 30000, polling: 100 });
      await sleep(500);
      const th = await shown();
      assert.ok(th.bar, 'la barre de replay est affichée');
      assert.equal(th.buttons, 0, `les boutons de conduite restent affichés au Theater : ${JSON.stringify(th)}`);
      await page.evaluate(() => window.copytrack.endReplay());
      await page.evaluate(() => window.copytrack.playBuiltin(0));
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 30000, polling: 100 });
      const race = await shown();
      assert.ok(!race.bar && race.buttons >= 6, `en course, les boutons de conduite doivent être là : ${JSON.stringify(race)}`);
      await ctx.close();
    });
  }

  // ───────────── REC-017 (et le volet « bannière / mini-carte » de REC-014) : la bannière d'objectif d'une leçon tient dans l'écran et ne passe pas sous la mini-carte ─────────────
  for (const lang of ['fr', 'en']) for (const kind of ['land', 'kb']) {
    await test(`REC-017 bannière d'objectif de la leçon 1, ${kind} ${lang} : dans l'écran, hors mini-carte`, async () => {
      const { ctx, page } = await open(kind, lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await page.evaluate(() => window.copytrack.playLesson(0));
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 30000, polling: 100 });
      // La bannière est celle de la course ; on la force à rester affichée (l'état mesuré est celui du texte le plus long de la leçon).
      const m = await page.evaluate(() => {
        const A = window.copytrack, e = document.getElementById('hud-msg');
        const tip = A.session.opts.academy.tip;
        A.ui.hud.message(tip, 600, 5);
        const r = e.getBoundingClientRect(), mm = document.querySelector('.minimap').getBoundingClientRect();
        return { text: e.textContent.slice(0, 40), cls: e.className, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, mm: { l: mm.left, r: mm.right, t: mm.top, b: mm.bottom }, hidden: getComputedStyle(document.querySelector('.minimap')).display === 'none' };
      });
      assert.ok(m.left >= 0 && m.right <= m.vw, `la bannière (${Math.round(m.left)} → ${Math.round(m.right)}) sort de l'écran (${m.vw}) : ${JSON.stringify(m)}`);
      const overlap = !m.hidden && m.left < m.mm.r && m.right > m.mm.l && m.top < m.mm.b && m.bottom > m.mm.t;
      assert.ok(!overlap, `la bannière passe sous la mini-carte : ${JSON.stringify(m)}`);
      await ctx.close();
    });
  }

  // ───────────── REC-012 : portrait : l'invite « Tourne ton téléphone » laisse une sortie (course et éditeur) ─────────────
  const HINT = { fr: ['Tourne ton téléphone', 'Retour au menu'], en: ['Turn your phone', 'Back to menu'], es: ['Gira el teléfono', 'Volver al menú'] };
  for (const lang of ['fr', 'en', 'es']) for (const what of ['race', 'editor']) {
    await test(`REC-012 portrait ${lang} : depuis ${what === 'race' ? 'une course' : 'l’éditeur'}, « ${HINT[lang][1]} » sort sans pivoter`, async () => {
      const { ctx, page } = await open('port', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await page.evaluate((what) => { const A = window.copytrack; if (what === 'race') A.playBuiltin(0); else A.openEditor({ name: 'Essai', code: null, fresh: true }); }, what);
      await page.waitForFunction((what) => window.copytrack.mode === what, what, { timeout: 30000, polling: 100 });
      await sleep(500);
      const h = await page.evaluate(() => {
        const el = document.getElementById('rotate-hint'), b = el.querySelector('button'), r = b.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { shown: !el.classList.contains('hidden'), text: el.textContent, btn: b.textContent.trim(), reachable: b === top, inScreen: r.top >= 0 && r.bottom <= window.innerHeight, h: r.height };
      });
      assert.ok(h.shown, 'l’invite de rotation est affichée en portrait');
      assert.ok(h.text.includes(HINT[lang][0]) && h.btn === HINT[lang][1], `textes de l’invite (${lang}) : ${JSON.stringify(h)}`);
      assert.ok(h.reachable && h.inScreen && h.h >= 40, `le bouton doit être visible et touchable : ${JSON.stringify(h)}`);
      await page.touchscreen.tap(195, await page.evaluate(() => { const r = document.querySelector('#rotate-hint button').getBoundingClientRect(); return r.y + r.height / 2; }));
      await page.waitForFunction(() => window.copytrack.mode === 'menu', null, { timeout: 10000, polling: 100 });
      assert.ok(await page.evaluate(() => document.getElementById('rotate-hint').classList.contains('hidden')), 'l’invite disparaît au menu');
      await ctx.close();
    });
  }

  // ───────────── REC-018 : éditeur sur téléphone en paysage : poser plusieurs pièces à la suite sans rouvrir le tiroir ─────────────
  // Décision : le tiroir CONTINUE de se refermer après le choix d'une pièce (test « rangement 0.12 sur téléphone » de test-browser-editeur.mjs, inchangé : la vue reste dégagée) ;
  // ce qui manquait, c'était les gestes de pose (Prolonger, Pivoter, Miroir), enfermés dans le tiroir : ils sont maintenant aussi dans une barre « ed-quick », tiroir fermé.
  for (const lang of ['fr', 'en']) {
    await test(`REC-018 éditeur tactile land ${lang} : « Prolonger » sous la main, tiroir fermé, trois poses de suite`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true });
      await page.evaluate(async () => {
        const { scriptTrack } = await import('/js/track.js');
        window.copytrack.settings.edGuided = false; window.copytrack.saveSettings();
        await window.copytrack.openEditor({ code: scriptTrack('Essai', 'start', { l: 8 }).encode(), name: 'Essai' });
      });
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.kind === 'editor', null, { timeout: 30000, polling: 100 });
      await page.evaluate(() => { window.copytrack.ui.closeModal(); });
      await sleep(500);
      const drawerOpen = () => page.evaluate(() => document.getElementById('editor').classList.contains('drawer-open'));
      const tiles = () => page.evaluate(() => window.copytrack.session.track.tiles.length);
      const tap = async (sel) => { await page.locator(sel).first().tap({ timeout: 8000 }); };
      await tap('#ed-tools [data-tool="pieces"]'); await sleep(300);
      assert.equal(await drawerOpen(), true, 'le tiroir s’ouvre depuis le rail');
      await tap('#ed-palette .lib-tile[data-fam="straight"]'); await sleep(400);
      assert.equal(await drawerOpen(), false, 'le tiroir se referme après le choix d’une pièce (comportement conservé)');
      const q = await page.evaluate(() => { const b = document.querySelector('#ed-quick [data-qact="extend"]'), r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { visible: b.checkVisibility(), reachable: b === top, inScreen: r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth, text: b.textContent }; });
      assert.ok(q.visible && q.reachable && q.inScreen, 'le bouton Prolonger est affiché, atteignable et dans l’écran, tiroir fermé : ' + JSON.stringify(q));
      assert.equal(q.text, lang === 'en' ? '➜ Extend' : '➜ Prolonger', 'libellé traduit');
      const n0 = await tiles();
      for (let k = 1; k <= 3; k++) {
        await tap('#ed-quick [data-qact="extend"]');
        await page.waitForFunction(([b, k]) => window.copytrack.session.track.tiles.length >= b + k, [n0, k], { timeout: 8000, polling: 50 });
      }
      assert.equal(await drawerOpen(), false, 'le tiroir est resté fermé pendant les trois poses');
      assert.equal(await tiles(), n0 + 3, 'trois pièces posées');
      // La barre disparaît quand le tiroir est ouvert (les mêmes gestes y sont), et hors de l'outil « Pistes ».
      await tap('#ed-tools [data-tool="pieces"]'); await sleep(300);
      assert.equal(await page.evaluate(() => document.querySelector('#ed-quick').checkVisibility()), false, 'barre masquée tiroir ouvert');
      await ctx.close();
    });
  }

  // ───────────── REC-006 : Échap ferme une fenêtre dont un champ de texte a le focus (clavier) ─────────────
  for (const lang of ['fr', 'en']) {
    await test(`REC-006 clavier ${lang} : Échap ferme « Importer un circuit » et la fenêtre Multijoueur (champ actif) ; il ne quitte pas l’éditeur depuis un champ`, async () => {
      const { ctx, page } = await open('kb', lang, { enter: true });
      const modalOpen = () => page.evaluate(() => window.copytrack.ui.modalOpen);
      const focusKind = () => page.evaluate(() => document.activeElement && document.activeElement.tagName);
      for (const [what, open_, sel] of [['import', () => window.copytrack.importModal(false), '#modal textarea, #modal input'], ['multijoueur', () => window.copytrack.multiMenu(), '#mp-code']]) {
        await page.evaluate(open_); await sleep(400);
        assert.equal(await modalOpen(), true, what + ' : fenêtre ouverte');
        await page.locator(sel).first().focus();
        assert.ok(['INPUT', 'TEXTAREA'].includes(await focusKind()), what + ' : un champ de texte a le focus');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !window.copytrack.ui.modalOpen, null, { timeout: 4000, polling: 50 }).catch(() => {});
        assert.equal(await modalOpen(), false, what + ' : Échap doit fermer la fenêtre depuis le champ');
      }
      // Non-régression : dans l'éditeur, Échap tapé dans le champ de recherche ne quitte pas l'éditeur.
      await page.evaluate(async () => {
        const { scriptTrack } = await import('/js/track.js');
        await window.copytrack.openEditor({ code: scriptTrack('Essai', 'start', { l: 8 }).encode(), name: 'Essai' });
      });
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.kind === 'editor', null, { timeout: 30000, polling: 100 });
      await page.evaluate(() => window.copytrack.ui.closeModal()); await sleep(400);
      await page.locator('#ed-palette input[type="search"], #ed-palette input').first().focus();
      await page.keyboard.press('Escape'); await sleep(600);
      assert.equal(await page.evaluate(() => window.copytrack.mode), 'editor', 'Échap dans un champ de l’éditeur ne doit pas quitter l’éditeur');
      await ctx.close();
    });
  }

  // ───────────── REC-011 : deux onglets du même navigateur : les réglages de l'un n'écrasent plus ceux de l'autre ─────────────
  await test('REC-011 deux onglets : champ de vision de A et volume de B gardés tous les deux, et A reçoit le volume sans recharger', async () => {
    const { ctx, page: A } = await open('kb', 'fr', { enter: true, name: 'Onglets' });
    const B = await ctx.newPage();
    B.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await B.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await B.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await B.waitForSelector('#wl-name', { state: 'visible', timeout: 20000 });
    await enterMenu(B, 'Onglets');
    // (0.31.4) Chaque onglet a son processus : une écriture du stockage local y arrive après un court délai. On attend qu'elle soit arrivée avant l'étape suivante, comme
    // un joueur qui change un réglage dans un onglet puis un autre dans le second (sur la CI, lire tout de suite après donnait encore l'ancienne valeur, échec aléatoire).
    const seen = (p, k, v) => p.waitForFunction(([k, v]) => { try { return JSON.parse(localStorage.getItem('shardway.settings'))[k] === v; } catch { return false; } }, [k, v], { timeout: 5000, polling: 20 });
    await A.evaluate(() => { const a = window.copytrack; a.settings.fovAdd = 7; a.saveSettings(); });
    await seen(B, 'fovAdd', 7);
    await B.evaluate(() => { const a = window.copytrack; a.settings.volume = 0.31; a.saveSettings(); });      // (B n'a pas rechargé : il ignore le champ de vision de A)
    await seen(A, 'volume', 0.31);
    const stored = await A.evaluate(() => JSON.parse(localStorage.getItem('shardway.settings')));
    assert.equal(stored.fovAdd, 7, 'le champ de vision de A est perdu : ' + stored.fovAdd);
    assert.equal(stored.volume, 0.31);
    assert.equal(await B.evaluate(() => window.copytrack.settings.fovAdd), 7, 'B reprend le réglage de A en enregistrant');
    await A.waitForFunction(() => window.copytrack.settings.volume === 0.31, null, { timeout: 5000, polling: 50 });
    // Rechargé, A retrouve les deux réglages.
    await A.reload({ waitUntil: 'load' });
    await A.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 60000, polling: 100 });
    const st = await A.evaluate(() => ({ fov: window.copytrack.settings.fovAdd, volume: window.copytrack.settings.volume }));
    assert.deepEqual(st, { fov: 7, volume: 0.31 });
    await ctx.close();
  });

  // ───────────── REC-016 : l'interface suit l'état réel de la synchronisation : progression du compte non chargée = bandeau et « ◆ — » ─────────────
  // (La cause — la synchronisation qui ne peut pas écrire la progression sous un stockage plein — est prouvée en Node avec un faux Supabase : tools/test-quota-sauvegardes.mjs ;
  //  ici on pose l'état de l'objet `account` du vrai jeu et on regarde ce que l'écran en fait.)
  const WARN = { fr: ['Ta progression en ligne', 'Réessayer'], en: ['Your online progress', 'Try again'], es: ['No se pudo cargar tu progreso', 'Reintentar'] };
  for (const lang of ['fr', 'en', 'es']) for (const kind of ['kb', 'land']) {
    await test(`REC-016 compte non chargé, ${kind} ${lang} : bandeau visible et traduit, pièces « — », rien de tout cela une fois réglé`, async () => {
      const { ctx, page } = await open(kind, lang, { enter: true });
      const set = (v) => page.evaluate(async (v) => { const { account } = await import('/js/account.js'); account.state = v ? { uid: 'u', username: 'x', session: null } : null; account._unloaded = v; account._emitStatus(); }, v);
      const look = () => page.evaluate(() => { const w = document.getElementById('cloud-warn'), r = w.getBoundingClientRect(); return { shown: w.checkVisibility(), text: w.textContent, inScreen: r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight, coins: document.getElementById('coins').textContent }; });
      await set(true);
      const on = await look();
      assert.ok(on.shown && on.inScreen, 'bandeau visible dans l’écran : ' + JSON.stringify(on));
      assert.ok(on.text.includes(WARN[lang][0]) && on.text.includes(WARN[lang][1]), 'texte (' + lang + ') : ' + on.text);
      assert.equal(on.coins, '◆ —', 'les pièces ne sont pas présentées comme « 0 »');
      await set(false);
      const off = await look();
      assert.ok(!off.shown && /^◆ \d+$/.test(off.coins), 'bandeau retiré, pièces revenues : ' + JSON.stringify(off));
      await ctx.close();
    });
  }

  // ───────────── REC-007 à REC-010 : anglais et espagnol, réseau coupé (la page refuse les requêtes vers le serveur) : plus de français dans les textes relevés, formats de la langue ─────────────
  const { looksFrench } = await import('../js/i18n.js');
  const frenchIn = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.innerText || '').join('\n'), sel);
  const FR_ERR = /course a été interrompue|dernier checkpoint|Serveur injoignable|Pas de connexion internet|Incident :|Une erreur est survenue|Classement indisponible|Communauté indisponible|Défi du|Très facile|Très difficile/;
  for (const lang of ['en', 'es']) {
    await test(`REC-007/008/010 fiche d'un circuit et du défi du jour, ${lang}, hors ligne : erreurs réseau, libellés, décimale et date dans la langue`, async () => {
      const { ctx, page } = await open('kb', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await openHub(page);
      await page.waitForFunction(() => /\S/.test(document.getElementById('hub-board').textContent), null, { timeout: 15000 });
      await sleep(1500);
      const board = await frenchIn(page, '#hub-board');
      assert.ok(!FR_ERR.test(board), `message d’erreur réseau resté en français : ${board.slice(0, 200)}`);
      const facts = await frenchIn(page, '#hub-facts');
      if (lang === 'en') assert.ok(!/\d,\d+ km/.test(facts) && /\d\.\d+ km/.test(facts), `la distance doit s’écrire 2.9 km en anglais : ${facts.slice(0, 200)}`);
      else assert.ok(/\d,\d+ km/.test(facts), `la distance garde la virgule en espagnol : ${facts.slice(0, 200)}`);
      // Défi du jour
      await page.evaluate(() => window.copytrack.openDailyHub('menu'));
      await page.waitForFunction(() => !document.getElementById('race-hub').classList.contains('hidden') && /\d{4}/.test(document.getElementById('hub-sub').textContent), null, { timeout: 15000 });
      const sub = await page.evaluate(() => document.getElementById('hub-sub').textContent + ' | ' + document.getElementById('hub-name').textContent);
      if (lang === 'en') assert.ok(/\d{1,2} [A-Z][a-z]{2,4} \d{4}/.test(sub) && !/\d\/\d/.test(sub), `date en lettres attendue en anglais : ${sub}`);
      assert.ok(!/Défi du/.test(sub), `« Défi du … » resté en français : ${sub}`);
      await ctx.close();
    });
    await test(`REC-007 toasts d'erreur de course, ${lang} : « Incident… » puis « Une erreur est survenue… » traduits`, async () => {
      const { ctx, page } = await open('kb', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await page.evaluate(() => window.copytrack.playBuiltin(0));
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 30000, polling: 100 });
      const toastText = () => page.evaluate(() => document.getElementById('toast').textContent);
      await page.evaluate(() => { const S = window.copytrack.session; const real = S.update.bind(S); window.__real = real; S.update = () => { throw new Error('panne simulée'); }; });
      await page.waitForFunction(() => /\S/.test(document.getElementById('toast').textContent), null, { timeout: 8000, polling: 50 });
      const t1 = await toastText();
      assert.ok(!FR_ERR.test(t1) && (lang !== 'en' || !looksFrench(t1)), `toast resté en français : ${t1}`);
      await page.waitForFunction(() => window.copytrack.mode !== 'race' || /interrompue|stopped|interrumpido|interrumpid/i.test(document.getElementById('toast').textContent), null, { timeout: 8000, polling: 50 });
      const t2 = await toastText();
      assert.ok(!FR_ERR.test(t2) && (lang !== 'en' || !looksFrench(t2)), `toast d’arrêt resté en français : ${t2}`);
      for (let i = errors.length - 1; i >= 0; i--) if (/panne simulée/.test(errors[i])) errors.splice(i, 1);      // (l'exception est provoquée exprès : la boucle de jeu la signale dans la console)
      await ctx.close();
    });
    await test(`REC-009 éditeur, ${lang} : messages de pose, « Nouveau circuit ? », aide, publication : aucun mot français`, async () => {
      const { ctx, page } = await open('kb', lang, { enter: true });
      await page.evaluate(async () => {
        const { scriptTrack } = await import('/js/track.js');
        await window.copytrack.openEditor({ code: scriptTrack('Mon circuit', 'start', { l: 8 }).encode(), name: 'Mon circuit' });
      });
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.kind === 'editor', null, { timeout: 30000, polling: 100 });
      await page.evaluate(() => window.copytrack.ui.closeModal()); await sleep(400);
      const seen = [];
      const grab = async () => { const t = await page.evaluate(() => document.getElementById('toast').textContent); if (t) seen.push(t); };
      await page.evaluate(() => { const ed = window.copytrack.session; ed.setTool('straight'); ed.extend(); }); await sleep(300); await grab();
      await page.evaluate(() => { const ed = window.copytrack.session; ed.setTool('finish'); ed.extend(); }); await sleep(300); await grab();
      await page.evaluate(() => { window.copytrack.session.extend(); }); await sleep(300); await grab();      // (« n'a pas d'extrémité libre »)
      assert.ok(seen.length >= 2, 'des messages de l’éditeur ont été vus : ' + JSON.stringify(seen));
      for (const t of seen) assert.ok((lang !== 'en' || !looksFrench(t)) && !/posée|extrémité|Aucune pièce/.test(t), `message de l’éditeur en français : ${t}`);
      const help = await page.evaluate(async () => { window.copytrack.helpModal(); return document.getElementById('modal').innerText; });
      assert.ok(!/Touches modifiables/.test(help), `aide : ${help.slice(0, 200)}`);
      await ctx.close();
    });
  }

  // REC-008 : libellés d'écran relevés par la recette (menu, Modes, tutoriel tactile, garage) : aucun reste de français en anglais ni en espagnol.
  const REC008 = /nouveau\b|Finir sans|Franchir l|réception parfaite|code joueur|Boutons [▲◀]|Terminer 10|\(toi\)|Manche \d|non vérifié|Échap \/ P|Sphère|Cône|Noël|Père Noël|Défi du/;
  for (const lang of ['en', 'es']) {
    await test(`REC-008 libellés d'écran, ${lang} : menu, Modes, tutoriel sur téléphone, garage (effets, collections, atelier)`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      const texts = [];
      const text = (sel) => page.evaluate((sel) => document.querySelector(sel).innerText, sel);
      await page.evaluate(() => document.querySelector('#menu [data-action="sub-play"]').click()); await sleep(300);
      texts.push(['menu Jouer', await text('#menu-sub-play')]);
      await page.evaluate(() => document.querySelector('#menu-sub-play [data-action="back"], #menu [data-action="back"]').click()).catch(() => {});
      await page.evaluate(() => window.copytrack.modesMenu()); await sleep(500);
      texts.push(['Modes', await text('#modal')]); await page.evaluate(() => window.copytrack.ui.closeModal());
      await page.evaluate(() => window.copytrack.tutorial(0)); await sleep(400);
      texts.push(['tutoriel', await text('#modal')]); await page.evaluate(() => window.copytrack.ui.closeModal());
      await page.evaluate(() => window.copytrack.openGarage()); await page.waitForFunction(() => window.copytrack.mode === 'garage', null, { timeout: 15000 });
      for (const cat of ['collections', 'studio']) { await page.evaluate((c) => window.copytrack.session.setCat(c), cat); await sleep(400); texts.push(['garage ' + cat, await text('#garage')]); }
      for (const [where, t] of texts) assert.ok(!REC008.test(t), `${where} : reste de français : ${(REC008.exec(t) || [''])[0]} dans « ${t.replace(/\s+/g, ' ').slice(0, 160)} »`);
      await ctx.close();
    });
  }

  // ───────────── REC-013 : cibles tactiles d'au moins 32 px (cases et curseurs compris) sur les écrans relevés ─────────────
  // Cible = le contrôle, ou pour une case à cocher / un bouton radio son <label> (toucher le libellé la coche : WCAG 2.5.8 exige 24 px pour la case seule). Un lien au milieu d'une phrase est exempté (WCAG 2.5.8, « inline »).
  const smallTargets = (page) => page.evaluate(() => {
    const out = [];
    const vis = (el) => el.checkVisibility && el.checkVisibility({ checkVisibilityCSS: true });
    for (const el of document.querySelectorAll('button, a[href], input, select, summary, [role="button"], [role="tab"]')) {
      if (!vis(el) || el.closest('#rotate-hint, #touch, .touch-hidden, #hud, .photo-bar')) continue;
      let box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const kind = el.type;
      if ((kind === 'checkbox' || kind === 'radio') && el.closest('label')) {
        if (box.width < 24 || box.height < 24) out.push(`${el.id || el.name} case ${Math.round(box.width)}×${Math.round(box.height)} (< 24)`);
        box = el.closest('label').getBoundingClientRect();
      }
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && /\S{3}/.test(n.nodeValue))) continue;      // lien dans une phrase
      if (box.width < 32 || box.height < 32) out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : ''} « ${(el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 22)} » ${Math.round(box.width)}×${Math.round(box.height)}`);
    }
    return [...new Set(out)];
  });
  for (const lang of ['fr', 'en']) for (const kind of ['land', 'port']) {
    await test(`REC-013 cibles tactiles ${kind} ${lang} : accueil, menu, réglages, carrière, fiche de circuit`, async () => {
      const { ctx, page } = await open(kind, lang);
      const bad = {};
      const check = async (where) => { const b = await smallTargets(page); if (b.length) bad[where] = b.slice(0, 6); };
      for (const tab of ['guest', 'login', 'signup']) { await page.locator(`#welcome [data-wl="${tab}"]`).evaluate((el) => el.click()); await sleep(250); await check('accueil ' + tab); }
      await page.locator('#welcome [data-wl="guest"]').evaluate((el) => el.click());
      await enterMenu(page, 'Cibles');
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await check('menu');
      for (const scr of ['game', 'controls', 'access', 'saves']) { await page.evaluate((x) => window.copytrack.showScreen(x), scr); await sleep(350); await check('réglages ' + scr); }
      await page.evaluate(() => window.copytrack.showScreen('menu'));
      await openHub(page).catch(() => {});
      await check('fiche de circuit');
      await page.evaluate(() => window.copytrack.showScreen('tracks')); await sleep(900);
      await check('carrière');
      await ctx.close();
      assert.deepEqual(bad, {}, 'cibles de moins de 32 px : ' + JSON.stringify(bad));
    });
  }

  // ───────────── REC-014 : finitions (pastille et mini-carte, pastille de record au Theater, bouton plein écran sur « REPLAY », toast « Niveau N » sur l'arrivée) ─────────────
  const finishWithBot = (page) => page.evaluate(async () => {
    const A = window.copytrack, S = A.session;
    const { Autopilot } = await import('/js/autopilot.js');
    const bot = new Autopilot(S.track.path, { latLimit: 56 * 0.8 });
    bot.reset(S.phys);
    const real = A.input.drive;
    A.input.drive = () => { if (S.state !== 'racing') return { steer: 0, throttle: false, brake: false, drift: false }; const c = bot.control(S.phys); return { steer: c.steer, throttle: !!c.throttle, brake: !!c.brake, drift: false }; };
    let calls = 0;
    while (S.state !== 'finished' && S.state !== 'idle' && calls < 4000 && A.session === S) { S.update(0.1, 1); calls++; if (calls % 40 === 0) await new Promise((r) => setTimeout(r, 0)); }
    A.input.drive = real;
    return S.state;
  });
  for (const lang of ['fr', 'en']) {
    await test(`REC-014 HUD land ${lang} : la pastille des checkpoints ne passe pas sous la mini-carte`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await page.evaluate(() => window.copytrack.playBuiltin(0));
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 30000, polling: 100 });
      const r = await page.evaluate(() => {
        const mm = document.querySelector('.minimap').getBoundingClientRect(), out = [];
        for (const el of document.querySelectorAll('.hud-tl > *')) { if (!el.checkVisibility()) continue; const b = el.getBoundingClientRect(); if (b.left < mm.right && b.right > mm.left && b.top < mm.bottom && b.bottom > mm.top) out.push(`${el.id || el.className} ${Math.round(b.top)}–${Math.round(b.bottom)} sous la mini-carte (${Math.round(mm.top)}–${Math.round(mm.bottom)})`); }
        return out;
      });
      assert.deepEqual(r, []);
      await ctx.close();
    });
    await test(`REC-014 Theater land ${lang} : pas de « Pas encore de record » ni de bouton plein écran sur « REPLAY »`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await page.evaluate((run) => { const A = window.copytrack, i = A.builtins.findIndex((b) => b.def.id === 'eclats'); A.openTheater({ track: A.builtins[i].track, main: { inputs: run.inputs, time: run.time, label: 'Essai' }, back: null }); }, RUN);
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session._th, null, { timeout: 30000, polling: 100 });
      await sleep(500);
      const r = await page.evaluate(() => ({ best: document.getElementById('hud-best').checkVisibility(), fs: document.getElementById('fs-btn').checkVisibility(), bar: document.getElementById('replay-bar').checkVisibility() }));
      assert.deepEqual(r, { best: false, fs: false, bar: true });
      await page.evaluate(() => window.copytrack.endReplay()); await page.evaluate(() => window.copytrack.playBuiltin(0));
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 30000, polling: 100 });
      assert.equal(await page.evaluate(() => document.getElementById('hud-best').checkVisibility()), true, 'la pastille de record revient en course');
      await ctx.close();
    });
    await test(`REC-014 arrivée ${lang} : le niveau gagné est dans le panneau (annoncé), sans toast qui le recouvre`, async () => {
      const { ctx, page } = await open('land', lang, { enter: true, name: 'Niveau' });
      await page.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await page.evaluate(() => window.copytrack.playBuiltin(0));
      await page.waitForFunction(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, { timeout: 30000, polling: 100 });
      assert.equal(await finishWithBot(page), 'finished');
      await page.waitForFunction(() => !document.getElementById('finish').classList.contains('hidden'), null, { timeout: 10000, polling: 100 });
      await sleep(1200);
      const r = await page.evaluate(() => ({ xp: document.getElementById('fin-xp').textContent, live: document.getElementById('fin-xp').getAttribute('aria-live'), toast: document.getElementById('toast').classList.contains('on') ? document.getElementById('toast').textContent : '' }));
      assert.match(r.xp, /(Niveau|Level) 2/, 'le niveau 2 est dit dans le panneau : ' + r.xp);
      assert.equal(r.live, 'polite');
      assert.ok(!/(Niveau|Level) \d/.test(r.toast), 'aucun toast de niveau sur l’arrivée : ' + r.toast);
      await ctx.close();
    });
  }
} finally {
  await browser.close(); server.kill();
  console.log(failures ? `\n${failures} échec(s)` : '\nrecette P3 : tout est vert');
  process.exit(failures ? 1 : 0);
}
