// Test d'intégration dans un vrai navigateur (Chromium sans écran, WebGL logiciel) : node tools/test-browser.mjs   (npm run test:browser)
//
// Le reste de la suite ne teste que le noyau (Node, sans DOM). Ce script ouvre le jeu et parcourt les écrans et les flux principaux :
// accueil invité, menu, carrière, course (décompte, conduite, pause, recommencer), éditeur (pose, annuler, test), garage, profil
// (compte, sauvegardes, options, commandes), communauté hors ligne, mes circuits, et un championnat multijoueur à DEUX onglets (vraie liaison WebRTC sur la machine, signalisation locale ?net=local). Il échoue à la moindre erreur JavaScript de la page.
// Playwright n'est pas une dépendance du projet : sans lui (ou sans Chromium), le test est ignoré (CI : voir .github/workflows).
//   PW_SHOTS=/dossier  enregistre une capture de chaque étape
//   PW_FAIL_SHOTS=/dossier  enregistre une capture de chaque test EN ÉCHEC seulement (utilisé par la CI)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { DMATH_DIGEST_EXPECTED } from './dmath-digest.mjs';

const require = createRequire(import.meta.url);
let chromium;
// Playwright / Chromium absents : en local le test est ignoré (message clair) ; en CI, ou si REQUIRE_BROWSER=1, c'est un ÉCHEC — un job « navigateur » ne doit jamais
// passer au vert sans avoir lancé un seul test.
const REQUIRED = !!(process.env.CI || process.env.REQUIRE_BROWSER);
const skip = (why) => { console.log((REQUIRED ? '  FAIL ' : '  skip ') + why + (REQUIRED ? ' : le test navigateur est OBLIGATOIRE ici (CI / REQUIRE_BROWSER)' : ' : test navigateur ignoré')); process.exit(REQUIRED ? 1 : 0); };
try { ({ chromium } = require('playwright')); } catch { skip('playwright introuvable'); }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8300 + Math.floor(Math.random() * 400);
const server = spawn(process.execPath, [join(root, 'tools/serve.mjs'), String(PORT)], { stdio: 'ignore' });
const shots = process.env.PW_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

let browser;
try { browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--disable-features=WebRtcHideLocalIpsWithMdns'] }); }
catch (e) { server.kill(); skip('Chromium introuvable (' + String(e.message).split('\n')[0] + ')'); }

let failures = 0, executed = 0;
const errors = [];
// PW_ONLY=<texte>[|<texte>…] : ne lance que les tests dont le nom contient l'un des textes (mise au point ; certains tests supposent l'état
// laissé par les précédents).
async function test(name, fn) {
  if (process.env.PW_ONLY && !process.env.PW_ONLY.split('|').some((x) => name.includes(x))) return;
  const before = errors.length;
  executed++;
  try { await fn(); if (errors.length > before) throw new Error('erreurs de la page : ' + errors.slice(before).join(' | ')); console.log('  ok   ' + name); }
  catch (e) {
    failures++;
    // Le journal d'appel de Playwright (ce qu'il attendait, ce qui recouvrait l'élément) dit POURQUOI un clic a expiré : on le garde en entier (14 lignes).
    console.log('  FAIL ' + name + '\n       ' + String(e.stack || e.message).split('\n').slice(0, 14).join('\n       '));
    // Les erreurs de la page survenues PENDANT ce test (exception dans un gestionnaire de clic, par exemple : l'écran reste alors tel quel, sans fenêtre ni blocage) ; l'attente expirée seule ne les montre pas.
    if (errors.length > before) console.log('       erreurs de la page pendant ce test : ' + errors.slice(before).join(' | ').slice(0, 1500));
    if (process.env.PW_FAIL_SHOTS) { try { mkdirSync(process.env.PW_FAIL_SHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PW_FAIL_SHOTS, 'echec-' + executed + '.png') }); } catch { /* page déjà fermée : pas de capture */ } }
  }
}

const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
// Les polices Google et Supabase ne sont pas joignables ici : ces échecs réseau ne sont pas des erreurs du jeu.
const OFFLINE = /fonts\.(googleapis|gstatic)|supabase\.co|net::ERR|Failed to load resource|ERR_INTERNET_DISCONNECTED/;
async function hook(p) {
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
  return p;
}
const page = await hook(await ctx.newPage());

const shot = async (n) => { if (shots) await page.screenshot({ path: join(shots, n + '.png') }); };
const app = (fn, arg) => page.evaluate(fn, arg);
// Sondage par INTERVALLE (100 ms) et non à chaque image : sur une machine lente, le rendu logiciel (SwiftShader) espace les images de plusieurs secondes, et un sondage lié aux images
// attendrait d'autant. Si l'attente expire, l'échec dit dans quel état était la page (écran visible, fenêtre ouverte, images dessinées ou non) : « page bloquée » (fil principal occupé,
// plus aucune image) et « condition fausse » (la page vit mais n'a pas fait ce qu'on attendait) sont deux pannes différentes.
const pageState = async () => {
  const probe = page.evaluate(async () => {
    const A = window.copytrack, f0 = A.renderer.info.render.frame, t0 = performance.now();
    await new Promise((r) => setTimeout(r, 1500));
    return { mode: A.mode, ecrans: [...document.querySelectorAll('.screen:not(.hidden)')].map((e) => e.id).join('+') || 'aucun', fenetre: A.ui.modalOpen ? (document.getElementById('modal-title') || {}).textContent : 'aucune', images: A.renderer.info.render.frame - f0, ms: Math.round(performance.now() - t0), erreurs: (window.__ctErrors || []).length };
  });
  const r = await Promise.race([probe, new Promise((res) => setTimeout(() => res(null), 6000))]);
  return r ? `état de la page : ${JSON.stringify(r)}${r.images === 0 ? ' → AUCUNE image dessinée en 1,5 s (page bloquée ou rendu à l\'arrêt)' : ''}` : 'état de la page : aucune réponse en 6 s → fil principal BLOQUÉ';
};
const waitApp = async (cond, arg, timeout = 30000) => {
  try { await page.waitForFunction(cond, arg, { timeout, polling: 100 }); }
  catch (e) { throw new Error(`${String(e.message).split('\n')[0]} — ${await pageState().catch((x) => 'état de la page illisible : ' + x.message)}`); }
};
// Les boutons du menu sont animés : Playwright attendrait indéfiniment qu'ils soient « stables ». On déclenche donc le clic dans la page.
// Clic SOURIS réel (comme un joueur) : l'élément est amené à l'écran, on VÉRIFIE que le point visé lui appartient (sinon l'échec dit ce qui le recouvre, tout de suite,
// au lieu d'un délai de 30 s), puis on clique. À préférer à `click` quand le test doit prouver que le bouton est atteignable.
const realClick = async (sel, timeout = 8000) => {
  const loc = page.locator(sel).first();
  await loc.waitFor({ state: 'visible', timeout });
  await loc.scrollIntoViewIfNeeded({ timeout });
  await page.waitForTimeout(250);          // (fin de l'animation d'entrée de l'écran)
  const r = await loc.evaluate((el) => { const b = el.getBoundingClientRect(), x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2), hit = document.elementFromPoint(x, y); return { x, y, ok: !!hit && (el === hit || el.contains(hit)), hit: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') + (hit.className && typeof hit.className === 'string' ? '.' + hit.className.split(' ').join('.') : '') : 'rien', modal: (document.getElementById('modal-title') || {}).textContent }; });
  assert.ok(r.ok, `${sel} est recouvert par ${r.hit} en (${r.x}, ${r.y})${r.hit.startsWith('DIV#modal') ? ' — fenêtre ouverte : « ' + r.modal + ' »' : ''}`);
  await page.mouse.click(r.x, r.y);
};
const click = async (sel) => { await page.locator(sel).first().evaluate((el) => el.click(), null, { timeout: 8000 }); };

try {
  // Un autre moteur JavaScript que Node (celui de Chromium) doit calculer EXACTEMENT les mêmes nombres : c'est ce qui permet de rejouer une course
  // ailleurs que là où elle a été enregistrée (voir js/dmath.js). Même contrôle sous Deno, le moteur de la fonction serveur : voir .github/workflows.
  await test('déterminisme : mathématiques et physique identiques à Node (empreintes)', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/README.md`, { waitUntil: 'load' });
    const dm = await page.evaluate(async () => (await import('/tools/dmath-digest.mjs')).dmathDigest());
    assert.equal(dm, DMATH_DIGEST_EXPECTED, 'js/dmath.js ne donne pas les mêmes bits dans Chromium');
    const ref = JSON.parse(readFileSync(join(root, 'tools/phys-fingerprint.json'), 'utf8'));
    const fp = await page.evaluate(async () => (await import('/tools/fingerprint-core.mjs')).computeFingerprint());
    assert.equal(fp.version, ref.version);
    const bad = Object.keys(ref.scenarios).filter((k) => fp.scenarios[k] !== ref.scenarios[k]);
    assert.deepEqual(bad, [], `${bad.length} scénario(s) de physique différent(s) dans Chromium`);
    // Prototype de rollback (E18) : le monde à 4 voitures qui se percutent est le même dans Chromium que sous Node (condition d'un vrai rollback).
    const { referenceRace } = await import('./bench-rollback.mjs'), { BUILTIN_TRACKS: BT, buildBuiltin: bb } = await import('../js/tracks.js');
    const node = referenceRace(bb(BT.find((d) => d.id === 'eclats')), 4, 600).hash;
    const web = await page.evaluate(async () => { const { referenceRace: rr } = await import('/tools/bench-rollback.mjs'), { BUILTIN_TRACKS: B, buildBuiltin: b } = await import('/js/tracks.js'); return rr(b(B.find((d) => d.id === 'eclats')), 4, 600).hash; });
    assert.equal(web, node, 'monde de rollback : Chromium = Node');
  });

  await test('le jeu démarre : accueil invité puis menu', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.locator('#wl-name').fill('Testeur');
    await shot('01-accueil');
    await click('#wl-submit');
    await waitApp(() => window.copytrack && window.copytrack.mode === 'menu');
    // Course de temporisation du TEST (échec constaté sur GitHub, passage 180, alors que le code testé n'avait pas changé) : la question des statistiques anonymes s'ouvre 4 s après le démarrage
    // (puis toutes les 8 s) ; sur un exécuteur lent elle surgissait pendant les 300 ms qui suivent la fermeture du tutoriel, juste avant l'assertion ci-dessous. On y répond DÈS l'arrivée au menu
    // (askTelemetry s'arrête dès qu'une réponse existe) : le tutoriel reste testé exactement comme avant, l'assertion est inchangée, et la question a son propre test (test-browser-i18n.mjs).
    await app(() => { window.copytrack.settings.telemetry = false; window.copytrack.saveSettings(); });
    // Le tutoriel du premier lancement s'ouvre 700 ms après le démarrage, par un minuteur DE LA PAGE : sur une machine lente (CI), le fil principal est occupé par la mise en
    // route de la scène 3D et le minuteur part bien après. Un contrôle unique au bout de 1,2 s le ratait : la fenêtre surgissait plus tard, et tout clic SOURIS réel d'un test
    // suivant (pixel du garage, onglet Amis du profil) tombait sur son voile (« <div id="modal" class="overlay"> intercepts pointer events »). On ATTEND donc la fenêtre.
    await page.waitForFunction(() => window.copytrack.ui.modalOpen, null, { timeout: 15000 }).catch(() => {});
    if (await app(() => window.copytrack.ui.modalOpen)) { await shot('01b-tutoriel'); await page.keyboard.press('Escape'); await waitApp(() => !window.copytrack.ui.modalOpen); }
    await page.waitForTimeout(300);
    assert.ok(await app(() => !window.copytrack.ui.modalOpen), 'aucune fenêtre ne recouvre le menu');
    await shot('02-menu');
    // La question des statistiques anonymes (posée une fois, puis toutes les 8 s tant qu'elle n'a pas de réponse) : répondue ici pour qu'elle ne s'ouvre
    // pas au milieu d'un autre test ; elle a son propre test (test-browser-i18n.mjs).
    await app(() => { window.copytrack.settings.telemetry = false; window.copytrack.saveSettings(); if (window.copytrack.ui.modalOpen) window.copytrack.ui.closeModal(); });
    assert.ok(await app(() => !document.getElementById('menu').classList.contains('hidden')), 'le menu doit être visible');
    assert.equal(await app(() => window.copytrack.builtins.length), 84);      // (0.17.0 : 72 + les 12 des chapitres bonus 13 et 14)
  });

  await test('carrière : 84 circuits listés en 14 chapitres, le premier se lance et se conduit', async () => {
    await click('[data-action="play"]');
    await waitApp(() => document.querySelectorAll('#track-list .card:not(.daily-card):not(.season-card)').length === 84 && document.querySelectorAll('#track-list .chapter-head').length === 14);      // (hors défi du jour et circuits de la saison de la semaine, qui s'ajoutent en tête)
    await shot('03-carriere');
    await click('#track-list .track-group:not(.ch-open) .card:not(.daily-card):not(.season-card):not(.locked)');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'));     // une carte ouvre la fiche du circuit (Race Hub)
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.state);
    await waitApp(() => window.copytrack.session.state === 'racing', null, 40000);
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(2500);
    const speed = await app(() => window.copytrack.session.phys.speed);
    await shot('04-course');
    await page.keyboard.up('ArrowUp');
    assert.ok(speed > 5, 'la voiture doit avoir accéléré (vitesse ' + speed.toFixed(1) + ')');
    assert.ok(await app(() => window.copytrack.session.logic.steps) > 100);
  });

  await test('course : pause, reprise, retour au checkpoint, recommencer', async () => {
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack.session.state === 'paused');
    assert.ok(await app(() => !document.getElementById('pause').classList.contains('hidden')), 'le menu pause doit s\'afficher');
    await shot('05-pause');
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack.session.state === 'racing');
    await page.keyboard.press('r');
    await page.waitForTimeout(300);
    await page.keyboard.press('t');
    await waitApp(() => window.copytrack.session.logic.steps < 30);
  });

  await test('course : fantôme d\'or, caméras, klaxon et retour au menu', async () => {
    for (let i = 0; i < 4; i++) { await page.keyboard.press('c'); await page.waitForTimeout(120); }
    await page.keyboard.press('h');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  // La boucle du jeu ne doit jamais s'arrêter (0.9.54) : avant, requestAnimationFrame(loop) était la dernière instruction du corps de la boucle, donc UNE exception
  // (physique, course, rendu, interface) la tuait pour de bon : écran figé jusqu'au rechargement, boutons de la page encore vivants, aucun message.
  await test('boucle de jeu : une exception ne l\'arrête plus (menu : l\'image suivante est dessinée ; course : retour au checkpoint, puis au 2e incident la course est abandonnée proprement) et un pas de temps NaN ne fige pas la voiture', async () => {
    const frames = () => app(() => window.copytrack.renderer.info.render.frame);
    const alive = async (label) => { const a = await frames(); await page.waitForTimeout(700); const b = await frames(); assert.ok(b > a, `${label} : la boucle de dessin est morte (${a} → ${b})`); };
    // 1. menu : une seule exception dans une étape de la boucle
    await alive('avant');
    await app(() => { const inp = window.copytrack.input, orig = inp.pollGamepad.bind(inp); let done = false; inp.pollGamepad = (...a) => { if (!done) { done = true; throw new Error('exception de test (menu)'); } return orig(...a); }; window.__ctErrors = []; });
    await page.waitForTimeout(400);
    await alive('après une exception au menu');
    assert.ok((await app(() => window.__ctErrors.length)) >= 1, 'l\'erreur est journalisée (window.__ctErrors)');
    assert.match(await app(() => document.getElementById('toast').textContent), /erreur d’affichage/, 'et le joueur en est informé (message), pas seulement la console');
    // 2. course : exception dans la mise à jour de la course
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.state === 'racing', null, 30000);
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500);
    const steps0 = await app(() => window.copytrack.session.logic.steps);
    assert.ok(steps0 > 30, 'la course tourne');
    await app(() => { const S = window.copytrack.session, orig = S.update.bind(S); let n = 0; S.update = (dt) => { if (n++ < 1) throw new Error('exception de test (course)'); return orig(dt); }; window.__ctErrors = []; });
    await page.waitForTimeout(1200);
    await alive('après une exception en course');
    assert.equal(await app(() => window.copytrack.mode), 'race', 'une seule exception : la course continue');
    assert.ok((await app(() => window.copytrack.session.logic.steps)) > 0, 'et elle avance');
    // 3. deux exceptions rapprochées : la course est abandonnée proprement, le menu fonctionne
    await app(() => { const S = window.copytrack.session; S.update = () => { throw new Error('exception de test (répétée)'); }; });
    await waitApp(() => window.copytrack.mode === 'menu', null, 15000);
    await page.keyboard.up('ArrowUp');
    await alive('après l\'abandon de la course');
    assert.ok(await app(() => window.__ctErrors.length >= 2 && window.copytrack.mode === 'menu'), 'les deux erreurs sont journalisées et le jeu est revenu au menu');
    // 4. un pas de temps NaN ne fige plus l'accumulateur de la physique
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session.state === 'racing', null, 30000);
    const before = await app(() => { const S = window.copytrack.session; S.update(NaN); return S.acc; });
    assert.ok(Number.isFinite(before), 'accumulateur fini après un dt NaN');
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(800); await page.keyboard.up('ArrowUp');
    assert.ok((await app(() => window.copytrack.session.logic.steps)) > 20, 'la voiture avance toujours');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
    // Les erreurs journalisées ci-dessus sont CELLES QU'ON A PROVOQUÉES : elles ne doivent pas compter comme des erreurs de page.
    for (let i = errors.length - 1; i >= 0; i--) if (/exception de test/.test(errors[i])) errors.splice(i, 1);
  });

  await test('défi du jour et circuit en plusieurs tours', async () => {
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.dailyDays = []; p.mutDays = []; p.dailyBest = 0; saveProfile(); });
    await click('[data-action="daily"]');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 40000);
    assert.match(await page.evaluate(() => document.getElementById('hub-sub').textContent), /Défi du jour · \d\d\/\d\d\/\d{4}/);
    // Défi du jour 2 : la série, et la mutation du jour en tête des catégories de record
    assert.match(await page.evaluate(() => document.querySelector('.hub-daily').textContent), /Série : 0 jour[\s\S]*Mutation du jour : /);
    assert.match(await page.evaluate(() => document.querySelector('.hub-cats [data-cat]:not([data-cat=""])').textContent), /Mutation du jour : /);
    await click('.hub-cats [data-cat]:not([data-cat=""])');
    await waitApp(() => /^daily-\d{4}-\d\d-\d\d~v1\./.test(window.copytrack._hub.desc.key));
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session.state === 'racing', null, 40000);
    assert.equal(await app(() => window.copytrack.session.opts.mutation), true);
    await app(() => window.copytrack.session._finish(window.copytrack.session.logic.steps / 120 + 30));
    await waitApp(() => !document.getElementById('finish').classList.contains('hidden'));
    await waitApp(() => /🔥 Série : 1 jour · mutation du jour \+30 ◆ · \+30 ◆/.test(document.getElementById('toast').textContent), null, 5000);
    assert.deepEqual(await app(async () => { const p = (await import('/js/profile.js')).profile(); return [p.dailyDays.length, p.mutDays.length]; }), [1, 1]);
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu' || !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    await app(() => { window.copytrack._hub && window.copytrack.closeRaceHub && window.copytrack.closeRaceHub(); window.copytrack.showMenu('menu'); });
    await click('[data-action="daily"]');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 40000);
    assert.match(await page.evaluate(() => document.querySelector('.hub-daily').textContent), /Série : 1 jour \(défi du jour fait\)[\s\S]*✓ terminée aujourd’hui/);
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race', null, 40000);
    await page.waitForTimeout(600);
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu' || !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    await app(() => window.copytrack.showMenu('menu'));
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.dailyDays = []; p.mutDays = []; p.dailyBest = 0; saveProfile(); });
  });

  await test('progression du pilote : expérience à l’arrivée, défi de maîtrise dans la fiche, niveau et licences dans le profil', async () => {
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.xp = 0; p.mastery = {}; p.licences = {}; p.xpDay = null; saveProfile(); });
    await app(() => { window.copytrack.showMenu('tracks'); window.copytrack.openBuiltinHub(0, 'tracks'); });
    await waitApp(() => /Maîtrise/.test(document.getElementById('hub-facts').textContent) && /0 \/ 4/.test(document.querySelector('.hub-mastery').textContent));
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session.state === 'racing', null, 40000);
    // Temps forcé entre l'or et l'argent du circuit (une médaille, aucun défi de temps : seul « sans choc » tombe). 0.9.67 : calé sur ses médailles et non plus 25 s figées
    // (le chapitre 1 refait dure deux fois plus : 25 s battaient le cristal et débloquaient quatre défis).
    await app(() => { const m = window.copytrack.builtins[0].def.medals; window.copytrack.session._finish(window.copytrack.session.logic.steps / 120 + (m.or + m.argent) / 2); });
    await waitApp(() => !document.getElementById('finish').classList.contains('hidden') && !document.getElementById('fin-xp').classList.contains('hidden'));
    assert.match(await page.evaluate(() => document.getElementById('fin-xp').textContent), /^\+\d+ XP\s+Niveau \d+[\s\S]*Première arrivée du jour sur ce circuit \+20[\s\S]*Défi de maîtrise \+40/);
    assert.ok(await app(async () => (await import('/js/profile.js')).profile().xp >= 60));
    await app(() => window.copytrack.quitRace());
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    assert.match(await page.evaluate(() => document.querySelector('.hub-mastery').textContent), /1 \/ 4/, 'arrivée sans choc : un défi de maîtrise');
    await app(() => { window.copytrack.closeRaceHub(); window.copytrack.showScreen('level'); });
    await waitApp(() => document.querySelector('#prog-level') && /Niveau \d+/.test(document.querySelector('#prog-level').textContent));
    assert.match(await page.evaluate(() => document.querySelector('#prog-level').textContent), /Licence C[\s\S]*Licence S[\s\S]*Pour la Licence C[\s\S]*Défis de maîtrise : 1 \/ 336/);      // (quatre défis par circuit : 4 × 84)
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.xp = 0; p.mastery = {}; p.xpDay = null; saveProfile(); window.copytrack.showMenu('menu'); });
  });

  await test('Race Hub : fiche immédiate (carte, légende, onglets), favori, dernières courses, replay du record, retour à la fiche', async () => {
    await app(async () => { const m = await import('/js/storage.js'); m.clearRecords(); const { profile, saveProfile } = await import('/js/profile.js'); profile().favorites = []; profile().favDel = {}; saveProfile(); });
    const ms = await app(() => { const t = performance.now(); window.copytrack.showMenu('tracks'); window.copytrack.openBuiltinHub(1, 'tracks'); return performance.now() - t; });
    assert.ok(!(await app(() => document.getElementById('race-hub').classList.contains('hidden'))), 'la fiche est affichée');
    assert.ok(ms < 1500, `fiche affichée en ${ms.toFixed(0)} ms (menu compris)`);
    const t2 = await app(() => { const t = performance.now(); window.copytrack.openBuiltinHub(1, 'tracks'); return performance.now() - t; });
    assert.ok(t2 < 100, `ouvrir la fiche ne doit pas attendre le réseau (${t2.toFixed(0)} ms)`);
    // la carte est dessinée (des pixels de route), la légende et les faits sont là
    const lit = await app(() => { const c = document.getElementById('hub-map'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4 * 7) if (d[i] + d[i + 1] + d[i + 2] > 200) n++; return n; });
    assert.ok(lit > 200, 'la carte doit montrer le circuit (' + lit + ' pixels clairs)');
    assert.match(await page.evaluate(() => document.getElementById('hub-legend').textContent), /Départ[\s\S]*Arrivée/);
    assert.match(await page.evaluate(() => document.getElementById('hub-facts').textContent), /Distance de course[\s\S]*Médailles[\s\S]*Objectif bonus/);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('#hub-board .lb-tabs .tab')].map((t) => t.textContent));
    assert.deepEqual(tabs, ['🌍 Mondial', '⏱ Secteurs', '👤 Personnel'], 'seulement les onglets dont les données existent');
    await waitApp(() => /Classement indisponible/.test(document.getElementById('hub-board').textContent), null, 15000);     // hors ligne ici : un état propre, pas un faux classement
    await click('#hub-board .lb-tabs [data-tab="personal"]');
    assert.match(await page.evaluate(() => document.getElementById('hub-board').textContent), /Pas encore de temps sur ce circuit/);
    assert.equal(await page.evaluate(() => document.getElementById('hub-watch').disabled), true, 'pas de record : rien à regarder');
    // zoom de la carte
    await click('[data-action="hub-zoom-in"]');
    assert.ok(await app(() => window.copytrack._hub.map.zoom > 1));
    await click('[data-action="hub-zoom-fit"]');
    // favori
    await click('#hub-fav');
    assert.equal(await page.evaluate(() => document.getElementById('hub-fav').getAttribute('aria-pressed')), 'true');
    await shot('07a-race-hub');
    // course depuis la fiche, arrivée simulée : elle compte dans les dernières courses et devient le record à regarder
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session.state === 'racing', null, 40000);
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(800); await page.keyboard.up('ArrowUp');
    await app(() => window.copytrack.session._finish(window.copytrack.session.logic.steps / 120));
    await waitApp(() => !document.getElementById('finish').classList.contains('hidden'));
    assert.equal(await page.evaluate(() => document.getElementById('fin-hub').classList.contains('hidden')), false, '« Fiche du circuit » à l’arrivée');
    await click('#fin-hub');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    await click('#hub-board .lb-tabs [data-tab="personal"]');
    assert.match(await page.evaluate(() => document.getElementById('hub-board').textContent), /Mon record[\s\S]*Ma dernière course/);
    assert.equal(await page.evaluate(() => document.getElementById('hub-watch').disabled), false);
    await click('#hub-watch');
    await waitApp(() => window.copytrack.session && window.copytrack.session.replay && !document.getElementById('replay-bar').classList.contains('hidden'), null, 20000);
    await app(() => window.copytrack.endReplay());
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    // Retour : vers la liste d'où l'on vient, avec le favori en tête
    await page.keyboard.press('Escape');
    await waitApp(() => !document.getElementById('tracks').classList.contains('hidden'));
    assert.match(await page.evaluate(() => (document.querySelector('#track-list .fav-group') || {}).textContent || ''), /Favoris/);
    await click('#track-list .fav-group .card');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'));
    await click('#race-hub [data-action="hub-back"]');
    await waitApp(() => !document.getElementById('tracks').classList.contains('hidden'));
    await click('#tracks [data-action="back"]');
  });

  await test('GAME-006 : « Défi extrême » sur les catégories que le pilote automatique ne finit pas (bateau sur Premiers Éclats), aucune retirée, et la catégorie reste choisissable', async () => {
    await app(() => { window.copytrack.showMenu('tracks'); window.copytrack.openBuiltinHub(0, 'tracks'); });
    await waitApp(() => document.querySelector('#hub-launch [data-cat="veh-boat"]'));
    const EXT = 'Défi extrême (non finissable par le pilote automatique)';
    assert.equal(await page.evaluate(() => (document.querySelector('#hub-launch [data-cat="veh-boat"] .chip-extreme') || {}).textContent), EXT, 'la fiche affiche le texte dans la catégorie bateau');
    assert.equal(await page.evaluate(() => !!document.querySelector('#hub-launch [data-cat="veh-moto"] .chip-extreme')), false, 'la moto, que le pilote finit, n’est pas marquée');
    const ids = await page.evaluate(() => [...document.querySelectorAll('#hub-launch [data-cat]')].map((b) => b.dataset.cat).filter(Boolean));
    assert.deepEqual(ids, ['veh-moto', 'veh-boat', 'veh-glider', 'rn-60', 'pm-arcade', 'pm-sim'], 'aucune catégorie retirée (la liste d’avant)');
    await click('#hub-launch [data-cat="veh-boat"]');
    assert.equal(await page.evaluate(() => document.querySelector('#hub-launch [data-cat="veh-boat"]').getAttribute('aria-checked')), 'true', 'encore choisissable');
    assert.equal(await page.evaluate(() => document.querySelector('#hub-launch [data-cat="veh-boat"]').disabled), false);
    assert.match(await app(() => window.copytrack._hub.desc.key), /~v1\.veh-boat$/);
    assert.match(await page.evaluate(() => (document.querySelector('#hub-launch .hub-extreme') || {}).textContent || ''), /n’a pas fini cette catégorie/, 'l’indication sous les catégories');
    assert.equal(await page.evaluate(() => document.getElementById('hub-play').disabled), false, 'et on peut la jouer');
    await click('#hub-launch [data-cat=""]');
    await click('#race-hub [data-action="hub-back"]');
    await click('#tracks [data-action="back"]');
  });

  await test('catégorie de record : départ en moto, classement à part, retour à la fiche dans la même catégorie', async () => {
    await app(() => { window.copytrack.showMenu('tracks'); window.copytrack.openBuiltinHub(0, 'tracks'); });
    await waitApp(() => document.querySelector('#hub-launch [data-cat="veh-moto"]'));
    await click('#hub-launch [data-cat="veh-moto"]');
    assert.equal(await page.evaluate(() => document.querySelector('#hub-launch [data-cat="veh-moto"]').getAttribute('aria-checked')), 'true');
    assert.match(await app(() => window.copytrack._hub.desc.key), /~v1\.veh-moto$/);
    assert.match(await page.evaluate(() => document.getElementById('hub-launch').textContent), /Classement et record à part/);
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.state, null, 40000);
    assert.equal(await app(() => window.copytrack.session.phys.vehicle), 'moto', 'la course part en moto');
    assert.match(await app(() => window.copytrack.session.trackKey), /~v1\.veh-moto$/);
    assert.equal(await app(() => window.copytrack.session.medals), null, 'pas de médailles dans une catégorie');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    assert.equal(await page.evaluate(() => document.querySelector('#hub-launch [data-cat="veh-moto"]').getAttribute('aria-checked')), 'true', 'la fiche revient dans la catégorie choisie');
    await click('#hub-launch [data-cat=""]');
    assert.doesNotMatch(await app(() => window.copytrack._hub.desc.key), /~/);
    await click('#race-hub [data-action="hub-back"]');
    await click('#tracks [data-action="back"]');
  });

  await test('HUD d’entraînement : référence (à défaut le fantôme or), écart en direct, ligne dans la scène, moins de 0,3 ms par image ; Classique inchangé', async () => {
    assert.ok(await page.evaluate(() => document.getElementById('hud-train').classList.contains('hidden')), 'profil Classique : rien de plus');
    await app(() => { window.copytrack.showMenu('tracks'); window.copytrack.openBuiltinHub(2, 'tracks'); });
    await click('#hub-launch [data-hudtrain]');
    assert.equal(await app(() => window.copytrack.settings.hudProfile), 'training');
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    await waitApp(() => window.copytrack.session._train && window.copytrack.session._train.lt, null, 20000);
    assert.match(await page.evaluate(() => document.getElementById('tr-ref').textContent), /fantôme or[\s\S]*à défaut/);
    assert.ok(await app(() => window.copytrack.session._train.obj.length > 0), 'ligne et repères de freinage posés dans la scène');
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(2500); await page.keyboard.up('ArrowUp');
    assert.match(await page.evaluate(() => document.getElementById('tr-delta').textContent), /^[+-]/, 'écart en direct affiché');
    assert.match(await page.evaluate(() => document.getElementById('tr-vmax').textContent), /Vmax \d+ km\/h/);
    const cost = await app(() => { const T = window.copytrack.session._train; return T.cost / T.costN; });
    assert.ok(cost < 0.3, `${cost.toFixed(3)} ms par image en moyenne`);
    await shot('07c-hud-entrainement');
    assert.ok(await page.evaluate(() => document.body.classList.contains('hud-no-hint')), 'profil Entraînement : aide des touches cachée');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    await click('#hub-launch [data-hudtrain]');
    assert.equal(await app(() => window.copytrack.settings.hudProfile), 'classic');
    assert.ok(await page.evaluate(() => !document.body.classList.contains('hud-no-hint')));
    await click('#race-hub [data-action="hub-back"]');
    await click('#tracks [data-action="back"]');
  });

  await test('Replay Theater : record comparé au fantôme or, se déplacer dans le temps donne exactement la lecture continue, analyse, caméras, retour', async () => {
    const corpus = JSON.parse(readFileSync(join(root, 'tools/compat/corpus.json'), 'utf8'));
    const run = corpus.runs.find((r) => /retour/.test(r.label));
    await app(async (r) => {
      const a = window.copytrack, i = a.builtins.findIndex((b) => b.def.id === 'eclats'), s = await import('/js/storage.js');
      s.saveRecord(a.builtins[i].key, { time: r.time, inputs: r.inputs, pv: (await import('/js/version.js')).PHYS_VER, date: Date.now(), splits: [] });
      a.showMenu('tracks'); a.openBuiltinHub(i, 'tracks');
    }, run);
    await page.locator('#hub-cmp').selectOption('gold');
    await click('#hub-watch');
    await waitApp(() => window.copytrack.session && window.copytrack.session._th && window.copytrack.session._th.traces, null, 30000);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#th-runs li').length), 2, 'deux courses : le record et le fantôme or');
    assert.ok(await app(() => window.copytrack.session._th.marks.some((m) => m.kind === 'respawn')), 'le retour au checkpoint est marqué sur la barre de temps');
    const exact = await app(() => {
      const s = window.copytrack.session; s.replayPaused = true;
      s.theaterSeek(1800); const a = [s.phys.pos.x, s.phys.pos.y, s.phys.pos.z, s.phys.vel.x, s.logic.steps];
      s.theaterSeek(300); s.theaterSeek(1800); const b = [s.phys.pos.x, s.phys.pos.y, s.phys.pos.z, s.phys.vel.x, s.logic.steps];
      s.theaterSeek(s._th.total);
      return { same: a.every((v, i) => v === b[i]), finished: s.state, time: s.logic.time };
    });
    assert.ok(exact.same, 'revenir en arrière puis avancer redonne exactement la même voiture');
    assert.equal(exact.finished, 'finished'); assert.equal(exact.time, run.time, 'le replay redonne le temps du record');
    // le curseur de la barre de temps suit
    await app(() => window.copytrack.session.theaterSeek(1200));
    assert.equal(await page.evaluate(() => +document.getElementById('th-seek').value), 1200);
    // panneau d'analyse : secteurs (12) et écarts
    if (await page.evaluate(() => document.getElementById('theater-panel').classList.contains('hidden'))) await click('#theater [data-th="panel"]');
    await waitApp(() => document.querySelectorAll('#th-sectors tbody tr').length === 2);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#th-sectors thead th').length), 13);
    // caméras : Libre puis Cinématique
    const cams = await app(() => { const s = window.copytrack.session, out = []; for (let i = 0; i < s.camList.length + 4; i++) { s.theaterCamera(); out.push(s.theaterCameraName()); } return out; });
    assert.ok(cams.includes('Libre') && cams.includes('Cinématique'), cams.join(', '));
    await app(() => { const s = window.copytrack.session; s.replayCam = s.camList.length + 3; s.replayPaused = false; });
    await page.waitForTimeout(1500);
    const cost = await app(() => { const T = window.copytrack.session._th; return T.cost / T.costN; });
    assert.ok(cost < 3, `interface du Theater : ${cost.toFixed(2)} ms par image en moyenne`);
    await shot('07d-replay-theater');
    await click('#theater [data-th="quit"]');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    assert.ok(await page.evaluate(() => document.getElementById('theater').classList.contains('hidden')));
    // « Revoir la course » à l'arrivée : le Theater, avec le record à côté
    await click('#hub-play');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session.state === 'racing', null, 40000);
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(600); await page.keyboard.up('ArrowUp');
    await app(() => window.copytrack.session._finish(window.copytrack.session.logic.steps / 120));
    await waitApp(() => !document.getElementById('finish').classList.contains('hidden'));
    // Coach à l'arrivée : une course prudente (pilote automatique lent) face au record : des conseils localisés, avec leurs mesures.
    await app(async (r) => {
      const a = window.copytrack, s = a.session, { traceFromBot } = await import('/js/analysis/trace.js');
      const slow = traceFromBot(s.track, { latK: 0.4 });
      s.lastRun = { inputs: slow.inputs, time: slow.time }; s.prevRun = { inputs: r.inputs, time: r.time };
      await a._finishCoach(s, slow.time);
    }, run);
    await waitApp(() => !document.getElementById('fin-coach').classList.contains('hidden'), null, 20000);
    assert.ok(await page.evaluate(() => document.querySelectorAll('#fin-coach li').length >= 1));
    assert.match(await page.evaluate(() => document.querySelector('#fin-coach li').textContent), /^Secteur \d+ : .*\d+(\.\d+)? s perdues/);
    assert.match(await page.evaluate(() => document.querySelector('#fin-coach h3').textContent), /comparé à ton record/);
    assert.match(await page.evaluate(() => (document.getElementById('fin-coach-train') || {}).textContent || ''), /^🎓 S’entraîner : /, 'conseil adapté : un exercice de l’Académie');
    await click('#fin-replay');
    await waitApp(() => window.copytrack.session && window.copytrack.session._th, null, 20000);
    assert.deepEqual(await app(() => window.copytrack.session._th.runs.map((r) => r.label)), ['Cette course', 'Ancien record'], 'nouveau record : comparé à l’ancien');
    // Coach dans le Theater : la course prudente perd du temps face au record ; repères sur la barre et conseils cliquables.
    await waitApp(() => window.copytrack.session._th.traces, null, 30000);
    if (await page.evaluate(() => document.getElementById('theater-panel').classList.contains('hidden'))) await click('#theater [data-th="panel"]');
    await waitApp(() => document.querySelectorAll('#th-coach li').length >= 1, null, 10000);
    assert.ok(await app(() => window.copytrack.session._th.marks.some((m) => m.kind === 'coach')), 'repère du coach sur la barre de temps');
    await app(() => { window.copytrack.session.replayPaused = true; });       // (en lecture, le pas avancerait entre le clic et la vérification)
    await click('#th-coach [data-tip="0"]');
    assert.ok(await app(() => { const s = window.copytrack.session; return Math.abs(s.tick - Math.max(0, s._th.tips[0].tick - 360)) <= 1; }), 'le conseil amène 3 s avant le passage');
    await app(() => window.copytrack.endReplay());
    await waitApp(() => window.copytrack.session && !window.copytrack.session.replay && window.copytrack.mode === 'race', null, 20000);
    await app(() => window.copytrack.quitRace());
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    await click('#race-hub [data-action="hub-back"]');
    await click('#tracks [data-action="back"]');
  });

  await test('course rapide : un clic lance le prochain circuit sans médaille', async () => {
    const expect = await app(async () => { const d = await import('/js/trackDescriptor.js'); const s = await import('/js/storage.js'); return d.quickRaceIndex(window.copytrack.builtins, s.getRecord); });
    await click('[data-action="quick"]');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session, null, 40000);
    assert.equal(await app(() => window.copytrack.session.opts.builtinIndex), expect);
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
    await app(() => window.copytrack.showScreen('menu'));
  });

  await test('éditeur : ouverture, pose d\'une pièce, annuler / rétablir, vérificateur, test', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await page.waitForTimeout(500);
    const n0 = await app(() => window.copytrack.session.track.tiles.length);
    await page.mouse.move(640, 360);
    await page.waitForTimeout(150);
    await page.mouse.click(700, 330);
    await page.waitForTimeout(300);
    const n1 = await app(() => window.copytrack.session.track.tiles.length);
    await shot('06-editeur');
    assert.ok(n1 >= n0, 'la pose ne doit pas enlever de pièces');
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(150);
    await page.keyboard.press('Control+y');
    await page.waitForTimeout(150);
    await page.keyboard.press('F2');
    await page.waitForTimeout(300);
    // Palette : choisir une famille, une option, un revêtement, l'outil Inspecter
    await click('#ed-palette .piece-btn');
    await page.keyboard.press('i');
    await page.waitForTimeout(200);
    await app(() => window.copytrack.session.setTab && window.copytrack.session.setTab('surf'));
    await page.waitForTimeout(200);
    await shot('07-editeur-revetements');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : sélection (Tout), pivoter, déplacer d\'une case, dupliquer, annuler : boutons actifs, aucune erreur, le circuit revient exactement', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await page.waitForTimeout(400);
    const r = await app(async () => {
      const E = window.copytrack.session, T = E.track;
      const { scriptTrack } = await import('/js/track.js');
      const src = scriptTrack('s', 'start S4 O S3 finish');
      T.clear(); for (const t of src.tiles) T.add(t); E._commit(); E._changed();
      const before = T.encode(), btn = (a) => document.querySelector(`#editor [data-sel="${a}"]`);      // (0.12.0 : barre flottante, et flèches dans le panneau)
      E.setTool('select'); E.selAction('all');
      const enabled = ['copy', 'cut', 'del', 'rot', 'dup', 'mv-l', 'mv-r', 'mv-u', 'mv-d'].map((a) => [a, !btn(a).disabled]);
      btn('rot').click();                                  // pivoter la sélection entière
      const rotated = T.encode() !== before;
      btn('mv-r').click(); btn('mv-d').click();
      const moved = T.encode();
      E.undo(); E.undo(); E.undo();                        // déplacements puis rotation annulés
      const back = T.encode() === before;
      btn('dup').click();
      return { enabled, rotated, moved: moved !== before, back, pasting: !!E.pasting, tiles: T.tiles.length };
    });
    assert.ok(r.enabled.every(([, on]) => on), 'boutons de sélection actifs : ' + JSON.stringify(r.enabled));
    assert.ok(r.rotated && r.moved, 'pivoter et déplacer modifient le circuit');
    assert.ok(r.back, 'trois annulations : le circuit d\'origine, exactement');
    assert.ok(r.pasting, 'Dupliquer met en mode collage');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : Ctrl+D duplique TOUTE la zone sélectionnée (touche réelle), un seul pas d\'annulation ; l\'inspecteur donne cap, inclinaison et roulis d\'une décoration (un obstacle : le cap seulement)', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await page.waitForTimeout(400);
    const n0 = await app(async () => {
      const E = window.copytrack.session, T = E.track;
      const { scriptTrack } = await import('/js/track.js');
      const src = scriptTrack('s', 'start S4 C S3 finish');
      T.clear(); for (const t of src.tiles) T.add(t);
      const t1 = T.tiles[1];
      T.addDeco({ k: 'tree', x: t1.x * 32 + 5, y: 0, z: t1.z * 32 + 5, ry: 0.3, s: 1, c: 0 });      // (sur une pièce : dans la zone sélectionnée)
      E._commit(); E._changed(); E.setTool('select'); E.selAction('all');
      E._h0 = E.hIndex;
      return T.tiles.length;
    });
    await page.keyboard.press('Control+d');
    await page.waitForTimeout(250);
    const r = await app(() => { const E = window.copytrack.session, T = E.track; return { tiles: T.tiles.length, starts: T.tiles.filter((t) => t.t === 'start').length, steps: E.hIndex - E._h0, decos: T.decos.length }; });
    assert.equal(r.starts, 1, 'le départ reste unique');
    assert.equal(r.tiles, 2 * n0 - 1, 'toutes les pièces sauf le départ sont copiées (' + JSON.stringify(r) + ')');
    assert.equal(r.decos, 2, 'la décoration aussi');
    assert.equal(r.steps, 1, 'un seul pas d\'annulation');
    await app(() => window.copytrack.session.undo());
    assert.equal(await app(() => window.copytrack.session.track.tiles.length), n0, 'annulé d\'un coup');
    // inspecteur : décoration non-obstacle
    await app(async () => { const E = window.copytrack.session; E.clearSel(); E.setTool('inspect'); const d = E.track.decos[0]; E.inspector.select('deco', d); });
    await page.waitForTimeout(200);
    const labels = await page.evaluate(() => [...document.querySelectorAll('.insp-row > span, .insp-group')].map((e) => e.textContent.trim()));
    for (const l of ['Cap (Y)', 'Inclinaison (X)', 'Roulis (Z)']) assert.ok(labels.includes(l), 'inspecteur : ' + l + ' (' + labels.join(' | ') + ')');
    await page.evaluate(() => { const row = [...document.querySelectorAll('.insp-row')].find((r) => r.textContent.startsWith('Inclinaison (X)')); const i = row.querySelector('input[type=range]'); i.value = '90'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    const rx = await app(() => window.copytrack.session.track.decos[0].rx);
    assert.ok(Math.abs(rx - Math.PI / 2) < 0.01, 'inclinaison de 90° appliquée à la décoration (' + rx + ')');
    await page.evaluate(() => [...document.querySelectorAll('.insp-rot .btn')].find((b) => b.textContent === 'Remettre droit').click());
    assert.ok(!(await app(() => window.copytrack.session.track.decos[0].rx)), '« Remettre droit » : inclinaison effacée');
    // obstacle : cap seulement
    await app(async () => { const E = window.copytrack.session, { OBST } = await import('/js/obstacles.js'); const o = E.track.addDeco({ k: Object.keys(OBST)[0], x: 80, y: 0, z: 80, ry: 0, s: 1, c: 0 }); E.inspector.select('deco', o); });
    await page.waitForTimeout(200);
    const labels2 = await page.evaluate(() => [...document.querySelectorAll('.insp-row > span')].map((e) => e.textContent.trim()));
    assert.ok(labels2.includes('Cap (Y)') && !labels2.includes('Inclinaison (X)') && !labels2.includes('Roulis (Z)'), 'obstacle : le cap seulement (' + labels2.join(' | ') + ')');
    // pièce : cap et roulis
    await app(async () => { const E = window.copytrack.session; E.inspector.select('tile', E.track.tiles[1]); });
    await page.waitForTimeout(200);
    const labels3 = await page.evaluate(() => [...document.querySelectorAll('.insp-row > span')].map((e) => e.textContent.trim()));
    assert.ok(labels3.includes('Cap') && labels3.includes('Roulis'), 'pièce : cap et roulis (' + labels3.join(' | ') + ')');
    const r0 = await app(() => window.copytrack.session.inspector.sel.obj.r);
    await page.evaluate(() => document.querySelector('.insp-rot [aria-label="Cap : quart de tour à droite"]').click());
    assert.equal(await app(() => window.copytrack.session.inspector.sel.obj.r), (r0 + 1) & 3, 'quart de tour à droite (la pièce inspectée est remplacée dans le circuit par sa version tournée)');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : Ctrl+D réel dans tous les cas (départ seul, une pièce, décorations seules, mélange, répétition) ; Ctrl+Z et Ctrl+Y défont et refont exactement ; jamais de succès sans création', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await page.waitForTimeout(400);
    const st = () => app(() => { const E = window.copytrack.session, T = E.track; return { tiles: T.tiles.length, decos: T.decos.length, hist: E.hIndex, code: T.encode(), toast: document.getElementById('toast').textContent, sel: E.sel && { ...E.sel }, starts: T.tiles.filter((t) => t.t === 'start').length }; });
    const ctrl = async (k) => { await page.keyboard.press('Control+' + k); await page.waitForTimeout(200); };
    await app(async () => {
      const E = window.copytrack.session, T = E.track, { scriptTrack } = await import('/js/track.js');
      T.clear(); for (const t of scriptTrack('s', 'start S3 C S3 finish').tiles) T.add(t);
      E._commit(); E._changed(); E.setTool('select');
    });
    // 1. le départ SEUL : aucun objet créé, aucun pas d'historique, aucun message de succès, la sélection ne bouge pas
    const startCell = await app(() => { const t = window.copytrack.session.track.tiles.find((p) => p.t === 'start'); return [t.x, t.z]; });
    await app((c) => { const E = window.copytrack.session; E.sel = { x0: c[0], z0: c[1], x1: c[0], z1: c[1] }; E._refreshSelBar && E._refreshSelBar(); }, startCell);
    const a0 = await st();
    await ctrl('d');
    const a1 = await st();
    assert.equal(a1.tiles, a0.tiles, 'départ seul : aucune pièce créée'); assert.equal(a1.hist, a0.hist, 'départ seul : aucun pas d\'historique');
    assert.equal(a1.code, a0.code); assert.deepEqual(a1.sel, a0.sel, 'la sélection n\'a pas bougé');
    assert.ok(/départ est unique/.test(a1.toast) && !/Dupliqué/.test(a1.toast), 'message honnête : ' + a1.toast);
    // 2. une seule pièce (la dernière : une ligne droite) : une copie, un pas
    await app(() => { const E = window.copytrack.session, t = E.track.tiles.find((p) => p.t === 'straight'); E.sel = { x0: t.x, z0: t.z, x1: t.x, z1: t.z }; });
    const b0 = await st(); await ctrl('d'); const b1 = await st();
    assert.equal(b1.tiles, b0.tiles + 1, 'une pièce copiée'); assert.equal(b1.hist, b0.hist + 1, 'un pas');
    // Ctrl+Z défait exactement, Ctrl+Y refait exactement
    await ctrl('z'); const b2 = await st();
    assert.equal(b2.code, b0.code, 'Ctrl+Z : le circuit d\'avant, exactement'); await ctrl('y'); const b3 = await st();
    assert.equal(b3.code, b1.code, 'Ctrl+Y : le circuit d\'après, exactement');
    // 3. répétition : trois Ctrl+D de suite = trois copies, trois pas ; trois Ctrl+Z reviennent au départ
    const c0 = await st(); await ctrl('d'); await ctrl('d'); await ctrl('d'); const c1 = await st();
    assert.equal(c1.tiles, c0.tiles + 3); assert.equal(c1.hist, c0.hist + 3);
    assert.equal(new Set(await app(() => window.copytrack.session.track.tiles.map((t) => t.x + ',' + t.z + ',' + t.l))).size, c1.tiles, 'aucune pièce superposée');
    await ctrl('z'); await ctrl('z'); await ctrl('z'); assert.equal((await st()).code, c0.code, 'trois Ctrl+Z');
    // 4. décorations seules (hors de toute pièce), puis mélange avec pièces
    await app(async () => { const E = window.copytrack.session; E.track.addDeco({ k: 'tree', x: 600, y: 0, z: 600, ry: 0.4, s: 1.2, c: 2, rx: 0.3, rz: 0.2 }); E.track.addDeco({ k: 'rock', x: 610, y: 0, z: 610, ry: 1, s: 1, c: 0 }); E._commit(); E.sel = { x0: 18, z0: 18, x1: 19, z1: 19 }; });
    const d0 = await st(); await ctrl('d'); const d1 = await st();
    assert.equal(d1.decos, d0.decos + 2, 'décorations seules copiées'); assert.equal(d1.tiles, d0.tiles); assert.equal(d1.hist, d0.hist + 1);
    const copy = await app(() => { const d = window.copytrack.session.track.decos; return { rx: d[d.length - 2].rx, rz: d[d.length - 2].rz, ry: d[d.length - 2].ry }; });
    assert.deepEqual(copy, { rx: 0.3, rz: 0.2, ry: 0.4 }, 'rotations personnalisées conservées');
    await ctrl('z'); assert.equal((await st()).decos, d0.decos, 'Ctrl+Z retire les deux décorations');
    await app(() => { const E = window.copytrack.session; E.selectAll(); });
    const e0 = await st(); await ctrl('d'); const e1 = await st();
    assert.equal(e1.starts, 1, 'le départ reste unique'); assert.ok(e1.tiles > e0.tiles && e1.hist === e0.hist + 1, 'sélection complète : copiée en un pas (' + e1.toast + ')');
    // (zone occupée : la répétition ci-dessus pose chaque copie sur la première place libre ; le refus total est couvert par tools/test-duplicate.mjs)
    await ctrl('z');
    assert.notEqual((await st()).code, e1.code, 'annulé');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : rotations réelles : saisie d\'angle au demi-degré, gizmo X / Y / Z des décorations (pas réglable), obstacle et pièce limités au cap ; annuler les défait', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await page.waitForTimeout(400);
    await app(async () => {
      const E = window.copytrack.session, T = E.track, { scriptTrack } = await import('/js/track.js');
      T.clear(); for (const t of scriptTrack('s', 'start S3 C S3 finish').tiles) T.add(t);
      T.addDeco({ k: 'tree', x: 70, y: 0, z: 70, ry: 0.5, s: 1, c: 0 }); E._commit(); E._changed(); E.setTool('inspect');
      E.inspector.select('deco', T.decos[0]);
    });
    await page.waitForTimeout(250);
    // 1. saisie précise d'un angle (37,5° d'inclinaison), puis du roulis
    const typeAngle = (label, v) => page.evaluate(([l, val]) => { const row = [...document.querySelectorAll('.insp-row')].find((r) => r.textContent.startsWith(l)); const i = row.querySelector('input.insp-deg'); i.value = val; i.dispatchEvent(new Event('change', { bubbles: true })); }, [label, v]);
    await typeAngle('Inclinaison (X)', '37.5'); await typeAngle('Roulis (Z)', '-20');
    const d1 = await app(() => { const d = window.copytrack.session.track.decos[0]; return [d.rx, d.rz, d.ry]; });
    // (phase 8, TECH-035 : écrits au pas du code, le millième de radian — exactement ce que l'historique, l'enregistrement et la course reliront ; le demi-degré reste lisible)
    assert.deepEqual(d1.slice(0, 2), [+(37.5 * Math.PI / 180).toFixed(3), +(-20 * Math.PI / 180).toFixed(3)], 'angles saisis : ' + JSON.stringify(d1));
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.insp-row')].find((r) => r.textContent.startsWith('Inclinaison (X)')).querySelector('input.insp-deg').value), '37.5');
    // 2. gizmo : les trois cercles sont proposés ; un geste du gizmo (orientation imposée au proxy) met à jour les TROIS angles
    const g = await app(() => {
      const I = window.copytrack.session.inspector; I.setMode('rotate');
      const out = { x: I.tc.showX, y: I.tc.showY, z: I.tc.showZ, snap: I.tc.rotationSnap };
      I.proxy.rotation.set(0.4, 1.0, -0.3); I.proxy.updateMatrixWorld(true); I._onGizmo();
      const d = I.sel.obj; out.angles = [d.rx, d.ry, d.rz]; return out;
    });
    assert.ok(g.x && g.y && g.z, 'décoration : cercles X, Y et Z'); assert.ok(Math.abs(g.snap - 5 * Math.PI / 180) < 1e-9, 'pas de 5° par défaut');
    assert.ok(Math.abs(g.angles[0] - 0.4) < 1e-3 && Math.abs(g.angles[1] - 1.0) < 1e-3 && Math.abs(g.angles[2] + 0.3) < 1e-3, 'geste du gizmo : ' + JSON.stringify(g.angles));
    // 3. pas du gizmo réglable (15°)
    await page.evaluate(() => { const row = [...document.querySelectorAll('.insp-row')].find((r) => r.textContent.startsWith('Pas du gizmo')); const sel = row.querySelector('select'); sel.value = '15'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    assert.ok(Math.abs((await app(() => window.copytrack.session.inspector.tc.rotationSnap)) - 15 * Math.PI / 180) < 1e-9, 'pas de 15°');
    // 4. annuler / rétablir : les deux angles saisis se défont puis reviennent exactement (un pas par saisie)
    const hist = await app(() => { const E = window.copytrack.session; E._commit(); return { i: E.hIndex }; });
    let undone = 0; while (undone < 4 && (await app(() => { const d = window.copytrack.session.track.decos[0]; return !!(d.rx || d.rz); }))) { await app(() => window.copytrack.session.undo()); undone++; }
    assert.ok(undone >= 1 && undone <= 4, 'Ctrl+Z défait les angles (' + undone + ' pas)');
    assert.equal(await app(() => { const d = window.copytrack.session.track.decos[0]; return d.rx || d.rz || 0; }), 0, 'plus d\'inclinaison ni de roulis');
    for (let i = 0; i < undone; i++) await app(() => window.copytrack.session.redo());
    assert.equal(await app(() => window.copytrack.session.hIndex), hist.i, 'rétabli au même point de l\'historique');
    const back = await app(() => { const d = window.copytrack.session.track.decos[0]; return [d.rx, d.rz]; });
    assert.ok(Math.abs(back[0] - 0.4) < 1e-3 && Math.abs(back[1] + 0.3) < 1e-3, 'rétabli exactement : ' + JSON.stringify(back));
    // 5. obstacle : seul le cercle Y ; pièce : seul le cercle Y, par quarts de tour
    const o = await app(async () => {
      const E = window.copytrack.session, { OBST } = await import('/js/obstacles.js'), I = E.inspector;
      const ob = E.track.addDeco({ k: Object.keys(OBST)[0], x: 90, y: 0, z: 90, ry: 0, s: 1, c: 0 }); I.select('deco', ob); I.setMode('rotate');
      const a = { x: I.tc.showX, y: I.tc.showY, z: I.tc.showZ };
      I.select('tile', E.track.tiles[1]); I.setMode('rotate');
      return { obstacle: a, tile: { x: I.tc.showX, y: I.tc.showY, z: I.tc.showZ, snap: I.tc.rotationSnap } };
    });
    assert.deepEqual(o.obstacle, { x: false, y: true, z: false }, 'obstacle : cap seulement');
    assert.deepEqual([o.tile.x, o.tile.y, o.tile.z], [false, true, false], 'pièce : cap seulement'); assert.ok(Math.abs(o.tile.snap - Math.PI / 2) < 1e-9, 'pièce : quarts de tour');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.insp-row input.insp-deg')].length), 0, 'une pièce n\'a pas de saisie d\'angle libre');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : aperçu du pot de peinture (toute la zone surlignée avant le clic, rien de modifié), puis un seul pas d\'annulation pour le remplissage', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await page.waitForTimeout(400);
    const r = await app(async () => {
      const E = window.copytrack.session, T = E.track;
      T.clear(); T.add({ t: 'start', x: 0, z: 0, l: 0, r: 0 });
      for (let i = 1; i <= 8; i++) T.add({ t: 'straight', x: i, z: 0, l: 0, r: 1, s: 'ice' });
      T.add({ t: 'straight', x: 20, z: 0, l: 0, r: 1, s: 'ice' });
      E._commit(); E._changed();
      E.setTool('fill-surf:slow');
      const start = T.tilesAt(3, 0)[0], before = T.encode();
      const pv = E._fillPreview(start);
      E._showFillCells(pv.cells, '#ffb347');
      const shown = { visible: E.fillCells.visible, count: E.fillCells.count, zone: pv.count };
      const unchanged = T.encode() === before;
      E.hover = { cx: 3, cz: 0 }; E._floodFill();
      const slow = T.tiles.filter((t) => t.s === 'slow').length, far = T.tilesAt(20, 0)[0].s;
      E.undo();
      return { shown, unchanged, slow, far, afterUndo: T.tiles.filter((t) => t.s === 'ice').length };
    });
    assert.deepEqual(r.shown, { visible: true, count: 8, zone: 8 }, 'aperçu : 8 cases');
    assert.ok(r.unchanged, 'l\'aperçu ne modifie rien');
    assert.equal(r.slow, 8); assert.equal(r.far, 'ice', 'la zone séparée n\'est pas touchée');
    assert.equal(r.afterUndo, 9, 'un seul Ctrl+Z annule tout le remplissage');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : un circuit complet se teste depuis l\'éditeur', async () => {
    await app(() => window.copytrack.openEditor({ code: window.copytrack.builtins[0].track.encode(), name: 'Essai' }));
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session.track.tiles.length > 10);
    await page.waitForTimeout(400);
    await shot('08-editeur-circuit');
    await page.keyboard.press('t');
    await waitApp(() => window.copytrack.mode === 'race', null, 40000);
    await page.waitForTimeout(700);
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'editor' || window.copytrack.mode === 'menu');
    if (await app(() => window.copytrack.mode === 'editor')) await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('garage : ouverture, changement de catégorie, retour', async () => {
    await click('[data-action="garage"]');
    await waitApp(() => window.copytrack.mode === 'garage');
    await page.waitForTimeout(500);
    await shot('09-garage');
    const cats = page.locator('#garage .tab, #garage-cats button');
    if (await cats.count() > 2) await cats.nth(2).click();
    await page.waitForTimeout(200);
    await click('#garage [data-action="garage-back"]');
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('garage : palettes de thème (un clic = trois couleurs), préréglages regroupés par saison (Noël, Nouvel An, Plage, Été…), éléments saisonniers verrouillés avec leur prix, la voiture change', async () => {
    await click('[data-action="garage"]');
    await waitApp(() => window.copytrack.mode === 'garage');
    await page.waitForTimeout(400);
    const meshes = () => app(() => { let n = 0; window.copytrack.session.car.group.traverse((o) => { if (o.isMesh) n++; }); return n; });
    // palettes
    await click('#garage-tabs [data-cat="colors"]');
    await page.waitForTimeout(200);
    const pals = await page.evaluate(() => [...document.querySelectorAll('#garage-list .gcard .gl')].map((e) => e.textContent.trim()));
    for (const l of ['Noël', 'Nouvel An', 'Plage', 'Été', 'Halloween', 'Hiver', 'Printemps', 'Automne', 'Saint-Valentin']) assert.ok(pals.includes(l), 'palette « ' + l + ' » (' + pals.join(' | ') + ')');
    await page.evaluate(() => [...document.querySelectorAll('#garage-list .gcard')].find((c) => c.querySelector('.gl').textContent.trim() === 'Noël').click());
    const col = await app(() => { const d = window.copytrack.session.draft; return [d.color, d.color2, d.decalColor]; });
    assert.deepEqual(col, ['#c1121f', '#1b6b34', '#f4f1ea'], 'la palette Noël règle peinture, secondaire et dessins');
    // préréglages par thème
    await click('#garage-tabs [data-cat="presets"]');
    await page.waitForTimeout(200);
    const heads = await page.evaluate(() => [...document.querySelectorAll('#garage-list .ghead')].map((e) => e.textContent.trim()));
    for (const t of ['🎄 Noël', '🎆 Nouvel An', '🏖️ Plage', '☀️ Été', '🎃 Halloween']) assert.ok(heads.includes(t), 'titre de thème « ' + t + ' » (' + heads.join(' | ') + ')');
    const base = await meshes();
    // Le solde de pièces dépend des tests précédents (courses gagnées) : on le fixe, puis on le rend.
    const setCoins = (n) => app(async (n) => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(), old = p.coins; p.coins = n; saveProfile(); window.copytrack.session._render(); return old; }, n);
    const savedCoins = await setCoins(0);
    await page.evaluate(() => [...document.querySelectorAll('#garage-list .gcard')].find((c) => c.querySelector('.gl').textContent.trim() === 'Père Noël').click());
    await page.waitForTimeout(400);
    const st = await app(() => { const G = window.copytrack.session; return { orn: G.draft.ornament, body: G.draft.body, buy: !document.getElementById('garage-buy').classList.contains('hidden'), btn: document.getElementById('garage-buy-btn').disabled }; });
    assert.equal(st.orn, 'santahat'); assert.equal(st.body, 'sleigh');
    assert.ok(st.buy, 'les éléments payants du thème s\'affichent dans la barre d\'achat');
    assert.ok(st.btn, 'pièces insuffisantes : l\'achat reste bloqué (aucun gain gratuit)');
    assert.notEqual(await meshes(), base, 'la voiture affichée a changé');
    await setCoins(100000);
    assert.equal(await app(() => document.getElementById('garage-buy-btn').disabled), false, 'avec assez de pièces : l\'achat est possible');
    await setCoins(savedCoins);
    // les nouvelles carrosseries sont listées avec leur prix
    await click('#garage-tabs [data-cat="body"]');
    await page.waitForTimeout(200);
    const bodies = await page.evaluate(() => [...document.querySelectorAll('#garage-list .gcard .gl')].map((e) => e.textContent.trim()));
    for (const l of ['Kart', 'Cabriolet', 'Coupé GT', 'Hot rod', 'Tout-terrain', 'Fourgonnette', 'Bulle', 'Limousine', 'Traîneau']) assert.ok(bodies.includes(l), 'carrosserie « ' + l + ' »');
    await click('#garage [data-action="garage-back"]');
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('garage : un équipement ACHETÉ est enregistré dans le profil et retrouvé intact dans une NOUVELLE page ; les quatre klaxons et toutes les traînées se jouent sans erreur', async () => {
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.coins = 100000; saveProfile(); });
    await click('[data-action="garage"]');
    await waitApp(() => window.copytrack.mode === 'garage');
    await page.waitForTimeout(300);
    await click('#garage-tabs [data-cat="presets"]');
    await page.waitForTimeout(200);
    await page.evaluate(() => [...document.querySelectorAll('#garage-list .gcard')].find((c) => c.querySelector('.gl').textContent.trim() === 'Père Noël').click());
    await page.waitForTimeout(300);
    assert.equal(await app(() => document.getElementById('garage-buy-btn').disabled), false, 'achat possible avec assez de pièces');
    await click('#garage-buy-btn');
    await page.waitForTimeout(300);
    const want = await app(() => { const L = window.copytrack.session.draft; return JSON.stringify([L.body, L.ornament, L.decal, L.led, L.wheels, L.finish, L.trail, L.color, L.color2]); });
    assert.equal(JSON.parse(want)[0], 'sleigh');
    const saved = await app(async () => { const { profile } = await import('/js/profile.js'); const L = profile().loadout; return JSON.stringify([L.body, L.ornament, L.decal, L.led, L.wheels, L.finish, L.trail, L.color, L.color2]); });
    assert.equal(saved, want, 'le profil contient exactement l\'équipement acheté');
    // klaxons : les quatre
    const horns = await app(async () => { const { CATALOG } = await import('/js/cosmetics.js'); const out = []; for (const h of CATALOG.horn) { try { window.copytrack.audio.horn(h.id); out.push(h.id); } catch (e) { out.push('ERREUR ' + h.id + ' ' + e.message); } } return out; });
    assert.deepEqual(horns, ['classic', 'duo', 'tuba', 'arcade']);
    await click('#garage [data-action="garage-back"]');
    await waitApp(() => window.copytrack.mode === 'menu');
    // NOUVELLE page du même site (même stockage) : l'équipement est retrouvé, et la voiture construite est celle du profil
    const p2 = await hook(await ctx.newPage());
    try {
      await p2.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await p2.waitForFunction(() => (window.copytrack && window.copytrack.mode === 'menu') || (document.getElementById('wl-name') && document.getElementById('wl-name').offsetParent), null, { timeout: 30000 });
      // Un invité n'est reconnu que dans son onglet (sessionStorage) : un nouvel onglet montre l'accueil, avec le pseudo déjà rempli ; sa progression (profil) est, elle, sur l'appareil.
      if (await p2.locator('#wl-name').isVisible().catch(() => false)) {
        assert.equal(await p2.locator('#wl-name').inputValue(), 'Testeur', 'le dernier pseudo invité est proposé');
        await p2.locator('#wl-submit').evaluate((el) => el.click());
      }
      await p2.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 30000 });
      await p2.evaluate(() => { window.copytrack.settings.tutorialDone = true; window.copytrack.ui.closeModal(); });
      const again = await p2.evaluate(async () => { const { profile } = await import('/js/profile.js'); const L = profile().loadout; return JSON.stringify([L.body, L.ornament, L.decal, L.led, L.wheels, L.finish, L.trail, L.color, L.color2]); });
      assert.equal(again, want, 'après rechargement : le même équipement');
      await p2.evaluate(() => document.querySelector('[data-action="garage"]').click());
      await p2.waitForFunction(() => window.copytrack.mode === 'garage', null, { timeout: 30000 });
      const shown = await p2.evaluate(() => { const L = window.copytrack.session.draft; return JSON.stringify([L.body, L.ornament, L.decal, L.led, L.wheels, L.finish, L.trail, L.color, L.color2]); });
      assert.equal(shown, want, 'le garage rouvert montre l\'équipement enregistré');
      // chaque traînée : choisie, puis une course tourne quelques images sans erreur
      const trails = await p2.evaluate(async () => {
        const { CATALOG } = await import('/js/cosmetics.js'), { profile, saveProfile } = await import('/js/profile.js'), A = window.copytrack, bad = [];
        A.showMenu('menu');
        for (const t of CATALOG.trail) {
          profile().loadout.trail = t.id; saveProfile();
          A.playBuiltin(0);
          await new Promise((r) => { const t0 = Date.now(); const w = () => (A.session && A.session.state === 'racing') || Date.now() - t0 > 20000 ? r() : setTimeout(w, 50); w(); });
          try { const S = A.session; S._trail = null; for (let i = 0; i < 20; i++) S.update(0.05); } catch (e) { bad.push(t.id + ' : ' + e.message); }
          A.quitRace(); await new Promise((r) => { const t0 = Date.now(); const w = () => A.mode === 'menu' || Date.now() - t0 > 10000 ? r() : setTimeout(w, 50); w(); });
        }
        return { n: CATALOG.trail.length, bad };
      });
      assert.deepEqual(trails.bad, [], 'traînées en échec');
      assert.ok(trails.n >= 18, trails.n + ' traînées essayées');
    } finally { await p2.close(); }
  });

  await test('garage : atelier de voiture (pièces libres, peinture, dessin, effets, code) : la voiture change, le profil garde, le code revient', async () => {
    await click('[data-action="garage"]');
    await waitApp(() => window.copytrack.mode === 'garage');
    await page.waitForTimeout(400);
    const meshes = () => app(() => { let n = 0; window.copytrack.session.car.group.traverse((o) => { if (o.isMesh) n++; }); return n; });
    const base = await meshes();
    await click('#garage-tabs [data-cat="studio"]');
    await page.waitForTimeout(200);
    assert.ok(await page.locator('.studio').count(), 'l\'atelier s\'affiche');
    await click('.studio .row button:has-text("+ Cylindre")');
    await click('.studio .row button:has-text("+ Sphère")');
    await page.waitForTimeout(400);
    assert.equal(await app(() => window.copytrack.session.draft.custom.parts.length), 2);
    assert.ok((await meshes()) >= base + 2, 'les pièces sont dans le modèle 3D');
    // symétrique : une copie de l'autre côté
    await page.locator('.studio input[type="checkbox"]').first().check();
    await page.waitForTimeout(400);
    // peinture : numéro et texte => livrée sur les flancs
    await click('.stabs button:has-text("Peinture")');
    await page.locator('.studio input[placeholder="07"]').fill('42');
    await page.waitForTimeout(400);
    assert.equal(await app(() => window.copytrack.session.draft.custom.paint.num), '42');
    // dessin : un pixel
    await click('.stabs button:has-text("Dessin")');
    const cv = page.locator('canvas.pixcv');
    // La liste du garage défile : selon les polices (donc la machine), la toile peut se trouver sous le pli. Un vrai joueur la fait défiler ; on fait de même,
    // puis on VÉRIFIE que le point visé est bien la toile (et pas la barre du bas ou un voile) avant de cliquer : sinon l'échec dit ce qui la recouvre.
    await cv.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    const box = await cv.boundingBox();
    const px = Math.round(box.x + 10), py = Math.round(box.y + 10);
    const hit = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? (el.className && el.className.baseVal === undefined ? el.tagName + '.' + el.className : el.tagName) : 'rien'; }, [px, py]);
    assert.equal(hit, 'CANVAS.pixcv', `le point visé (${px}, ${py}) est recouvert par ${hit} ; toile en ${JSON.stringify(box)}, fenêtre ${await page.evaluate(() => window.innerWidth + "×" + window.innerHeight)}`);
    await page.mouse.click(px, py);
    // (le brouillon est modifié tout de suite ; la voiture et le profil le sont 120 ms plus tard)
    assert.notEqual(await app(() => window.copytrack.session.draft.custom.draw), '0'.repeat(256), 'le pixel est posé');
    // effets
    await click('.stabs button:has-text("Effets")');
    await page.locator('.studio select').selectOption('square');
    await page.waitForTimeout(300);
    // enregistré dans le profil (gratuit)
    const saved = await app(() => { const c = JSON.parse(JSON.stringify(window.copytrack.session.draft.custom)); return { parts: c.parts.length, num: c.paint.num, eng: c.fx.engine }; });
    assert.deepEqual(saved, { parts: 2, num: '42', eng: 'square' }, 'deux pièces, numéro, timbre');
    const inProfile = await app(async () => (await import('/js/profile.js')).profile().loadout.custom.parts.length);
    assert.equal(inProfile, 2, 'la personnalisation est enregistrée sans rien acheter');
    // code : exporter puis tout retirer puis réimporter
    await click('.stabs button:has-text("Code")');
    const code = await page.locator('textarea.codebox').first().inputValue();
    assert.ok(code.startsWith('SHC1:'));
    await click('.studio button:has-text("Retirer toute la personnalisation")');
    assert.equal(await app(() => window.copytrack.session.draft.custom.parts.length), 0);
    await click('.stabs button:has-text("Code")');
    await page.locator('textarea.codebox').nth(1).fill(code);
    await click('.studio button:has-text("Importer")');
    await page.waitForTimeout(300);
    assert.equal(await app(() => window.copytrack.session.draft.custom.parts.length), 2, 'le code redonne la voiture');
    await click('#garage [data-action="garage-back"]');
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('profil, progression, paramètres : chaque entrée du menu ouvre son écran à onglets, tous les onglets s\'affichent sans erreur, « ← Retour » ramène au panneau', async () => {
    const tour = { profile: ['account', 'friends', 'saves'], progress: ['records', 'level', 'stats', 'unlocks', 'mech'], settings: ['audio', 'gfx', 'access', 'game', 'ui', 'controls'] };
    for (const [hub, tabs] of Object.entries(tour)) {
      await click(`#menu [data-action="sub-${hub}"]`);
      await waitApp((h) => !document.getElementById('menu-sub-' + h).classList.contains('hidden') && document.getElementById('menu-tiles').classList.contains('hidden'), hub);
      await click(`#menu-sub-${hub} .menu-entry:not([data-action="garage"])`);
      await waitApp(() => !document.getElementById('profile').classList.contains('hidden'));
      const heading = await page.evaluate(() => document.getElementById('prof-heading').textContent);
      assert.equal(heading, { profile: 'Profil', progress: 'Progression', settings: 'Paramètres' }[hub]);
      for (const tab of tabs) {
        await realClick(`#prof-tabs [data-ptab="${tab}"]`);
        await page.waitForTimeout(150);
        const shown = await page.evaluate((t) => { const p = document.querySelector(`.prof-panel[data-ppanel="${t}"]`); return p && !p.classList.contains('hidden') && p.getBoundingClientRect().height > 20; }, tab);
        assert.ok(shown, `${hub} › ${tab} : panneau affiché`);
      }
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#prof-tabs .tab')].map((t) => t.dataset.ptab)), tabs, hub + ' : ses onglets, et seulement eux');
      await shot('10-' + hub);
      await click('#profile [data-action="back"]');
      await waitApp((h) => window.copytrack.mode === 'menu' && !document.getElementById('menu-sub-' + h).classList.contains('hidden'), hub);
      await click(`#menu-sub-${hub} [data-action="sub-back"]`);
      await waitApp(() => !document.getElementById('menu-tiles').classList.contains('hidden'));
    }
    // Échap referme un panneau ; le focus revient sur sa tuile.
    await click('#menu [data-action="sub-play"]');
    await page.keyboard.press('Escape');
    await waitApp(() => !document.getElementById('menu-tiles').classList.contains('hidden'));
  });

  await test('records et médailles : une ligne par circuit officiel, une ligne ouvre la fiche du circuit, « ← Retour » revient aux records', async () => {
    await app(() => window.copytrack.showScreen('records'));
    const n = await page.evaluate(() => document.querySelectorAll('#prog-records .rec-row').length);
    assert.equal(n, await app(() => window.copytrack.builtins.length));
    await click('#prog-records .rec-row');
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'));
    await click('#race-hub [data-action="hub-back"]');
    await waitApp(() => !document.getElementById('profile').classList.contains('hidden') && document.querySelector('.prof-panel[data-ppanel="records"]:not(.hidden)'));
    await app(() => window.copytrack.showMenu('menu'));
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('personnalisation de l\'interface : thème, accent, compteur, HUD déplaçable, caméra du joueur utilisée en course', async () => {
    await app(() => window.copytrack.showScreen('ui'));
    await page.locator('#opt-ui-theme').selectOption('midnight');
    assert.equal(await app(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()), '#070b1c', 'le thème est posé sur la page');
    await page.locator('#opt-ui-speedo').selectOption('ring');
    assert.equal(await app(() => document.body.dataset.speedo), 'ring');
    await page.locator('#opt-ui-hide input[data-hide="hint"]').check();
    assert.ok(await app(() => document.body.classList.contains('hud-no-hint')));
    // HUD : on glisse le chrono
    await click('[data-action="hud-editor"]');
    await waitApp(() => document.body.classList.contains('hud-editing'));
    const top = page.locator('#hud .hud-top');
    const b = await top.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 200, b.y + 110, { steps: 6 }); await page.mouse.up();
    const moved = await app(() => window.copytrack.settings.ui.hud.top);
    assert.ok(moved && moved[0] > 5 && moved[1] > 5, 'le chrono a été déplacé : ' + JSON.stringify(moved));
    await click('[data-action="hud-done"]');
    assert.ok(!(await app(() => document.body.classList.contains('hud-editing'))));
    assert.ok(await app(() => document.getElementById('hud').classList.contains('hidden')), 'le HUD se recache hors course');
    // caméra du joueur
    await app(() => window.copytrack.openCameraEditor());
    await click('#modal-body button:has-text("+ Nouvelle")');
    await page.waitForTimeout(100);
    await click('#modal-body button:has-text("Utiliser en course")');
    await click('#modal-actions button.primary');
    assert.equal(await app(() => window.copytrack.settings.cameras.length), 1);
    assert.equal(await app(() => window.copytrack.settings.camera), 4);
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    assert.deepEqual(await app(() => [window.copytrack.session.camList.length, window.copytrack.session.camMode]), [5, 4], 'la caméra du joueur est en service');
    await page.keyboard.press('c'); await page.waitForTimeout(150);
    assert.equal(await app(() => window.copytrack.session.camMode), 0, 'la touche caméra fait le tour de la liste complète');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
    await app(() => window.copytrack.resetUi());
    assert.equal(await app(() => document.body.dataset.speedo), 'default');
  });

  await test('environnements (E19) : flaques et givre posés sur la route, pluie à la densité de la course, éclaboussure dans une flaque, tout retiré en quittant', async () => {
    await app(async () => {
      const A = window.copytrack;
      const { scriptTrack } = await import('/js/track.js'); const { envOf } = await import('/js/sim/env.js');
      const t = scriptTrack('Pluie', 'start S3 S3 S3 S3 finish');
      for (let s = 1; s < 999; s++) { t.setParams({ rain: 100, frost: 60, envSeed: s, envVary: true }); const E = envOf(t); if (E.patches.some((p) => p.kind === 'puddle') && E.patches.some((p) => p.kind === 'frost')) break; }
      A.playTrack(t, { trackKey: null });
    });
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    const r = await app(() => {
      const A = window.copytrack, S = A.session, F = S.envFx, E = S.phys.env;
      const pud = E.patches.find((p) => p.kind === 'puddle');
      F.frame(0.016, A.camera, S.logic.steps, { x: pud.x, y: pud.y, z: pud.z }, 30, true, A);
      return { fx: !!F, meshes: F.group.children.length, inScene: !!A.scene.getObjectByName('env'), q: A.scenery.q.particles, rain: !!F.rain, obj: !!(F.rain && F.rain.obj), range: F.rain && F.rain.obj ? F.rain.obj.geometry.drawRange.count : 0, n: F.rain && F.rain.n, inPatch: F.inPatch === pud };
    });
    assert.ok(r.fx && r.inScene, 'les effets d’environnement sont en place');
    assert.equal(r.meshes, 2, 'flaques et plaques de givre');
    assert.ok(r.rain, 'la pluie existe');
    if (r.q > 0) assert.ok(r.obj && r.range > 0 && r.range <= r.n * 2, `pluie visible (${r.range} / ${r.n * 2})`);
    else assert.equal(r.obj, false, 'qualité sans particules : pas de gouttes (les flaques restent)');
    assert.ok(r.inPatch, 'la voiture est dans la flaque');
    // (0.31.4) On suit le groupe d'effets de CETTE course : revenu au menu, la démonstration du fond lance un circuit tiré au hasard, qui peut avoir sa propre pluie
    // (nommée « env » elle aussi) ; chercher le nom dans la scène échouait au hasard sur la CI.
    await app(() => { window.__envGroup = window.copytrack.session.envFx.group; window.copytrack.quitRace(); });
    await waitApp(() => window.copytrack.mode === 'menu');
    assert.equal(await app(() => { const g = window.__envGroup; delete window.__envGroup; return g.parent != null || window.copytrack.scene.getObjectById(g.id) != null; }), false, 'retiré en quittant');
  });

  await test('laboratoire (E20) : les commandes d’un record rejouées sous deux réglages, écart par secteur et courbe, circuit intact', async () => {
    const sig = await app(async () => {
      const A = window.copytrack;
      const { BUILTIN_TRACKS, buildBuiltin } = await import('/js/tracks.js'); const { traceFromBot } = await import('/js/analysis/trace.js');
      const track = buildBuiltin(BUILTIN_TRACKS.find((d) => d.id === 'lianes')), run = traceFromBot(track);      // (0.10.1 : Serpent refait : sous le profil Simulation la voiture ne passe plus la bifurcation du départ ; Lianes, comme tools/test-vehicles2.mjs)
      window.__lab = track;
      A.openLab({ track }, { inputs: run.inputs, time: run.time });
      return track.signature();
    });
    await waitApp(() => document.querySelector('#lab-out table.lab-sec'), null, 30000);
    const r = await page.evaluate(() => ({ rows: document.querySelectorAll('#lab-out .lab-sec tr').length, chart: !!document.querySelector('#lab-out svg.lab-chart polyline'), text: document.getElementById('lab-out').textContent }));
    assert.ok(r.rows >= 3 && r.chart, `${r.rows} lignes, courbe ${r.chart}`);
    assert.match(r.text, /Profil Simulation/); assert.match(r.text, /se séparent au secteur/);
    await page.evaluate(() => { document.getElementById('lab-b').value = 'classic'; [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Comparer').click(); });
    await waitApp(() => /même circuit/.test(document.getElementById('lab-out').textContent), null, 30000);
    assert.equal(await app(() => window.__lab.signature()), sig, 'le circuit n’a pas changé');
    await app(() => window.copytrack.ui.closeModal());
  });

  await test('décors réglables, pièce perso et déclencheurs : météo et heure qui défile, pièce posée dans le circuit, message et éclat joués en course', async () => {
    const r = await app(async () => {
      const A = window.copytrack;
      const { scriptTrack } = await import('/js/track.js');
      const t = scriptTrack('Perso', 'start S3 R S2 finish', { decor: 'desert' });
      t.setParams({ ambiance: { sky: 'night', weather: 'snow', cycle: 'fast', sunAz: 90, tint: '#334466' }, scripts: [{ x: 0, z: 0, a: 'msg', v: 'Bravo !' }, { x: 0, z: 0, a: 'burst', v: '#ff00ff' }] });
      t.addDeco({ k: 'custom', x: 10, y: 0, z: 10, ry: 0, s: 1, c: 0, cp: [{ s: 'box', sx: 3, sy: 3, sz: 3, c: '#ff0000' }, { s: 'sphere', y: 4, g: 1 }] });
      A.playTrack(t, { trackKey: null });
      return t.encode();
    });
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    const info = await app(() => {
      const A = window.copytrack, S = A.session;
      const before = JSON.stringify(A.scenery.theme.sky.top);
      const out = { weather: A.scenery.theme.weather, cycle: !!A.scenery._cycle, hasCustom: S.track.decos.some((d) => d.k === 'custom') };
      S.phys.pos.x = 16; S.phys.pos.z = 16;       // case (0, 0)
      S._scriptsUpdate();
      out.msg = document.getElementById('hud-msg').textContent;
      out.done = S._scDone.size;
      S._scriptsUpdate();
      out.doneAgain = S._scDone.size;
      out.before = before;
      return out;
    });
    const wx = await app(async () => {
      const { Weather } = await import('/js/weather.js'); const THREE = await import('/js/vendor/three.module.min.js');
      const sc = new THREE.Scene(), w = new Weather(sc), cam = new THREE.PerspectiveCamera(); const out = {};
      for (const k of ['rain', 'snow', 'embers', 'dust', 'petals']) { w.set(k, 1); w.update(0.05, cam); out[k] = [w.kind, sc.children.length, Number.isFinite(w.pos[0])]; }
      w.set('', 1); out.none = sc.children.length; w.set('rain', 0); out.off = w.kind; w.dispose();
      return out;
    });
    assert.deepEqual(wx, { rain: ['rain', 1, true], snow: ['snow', 1, true], embers: ['embers', 1, true], dust: ['dust', 1, true], petals: ['petals', 1, true], none: 0, off: '' }, 'les cinq météos se construisent, bougent et se retirent');
    assert.deepEqual([info.weather, info.cycle, info.hasCustom], ['snow', true, true], 'météo, heure qui défile, pièce perso dans le circuit');
    assert.equal(info.msg.trim(), 'Bravo !', 'le message du déclencheur s\'affiche');
    assert.deepEqual([info.done, info.doneAgain], [2, 2], 'chaque déclencheur ne part qu\'une fois par essai');
    await page.waitForTimeout(1500);
    assert.notEqual(await app(() => JSON.stringify(window.copytrack.scenery.theme.sky.top)), info.before, 'l\'heure a défilé');
    await app(() => { window.copytrack.quitRace(); });
    await waitApp(() => window.copytrack.mode === 'menu');
    // le code du circuit porte tout (météo, déclencheurs, pièce perso) : on le rouvre
    const back = await app(async (code) => { const { Track } = await import('/js/track.js'); const t = Track.decode(code); return [t.ambiance.weather, t.scripts.length, t.decos.filter((d) => d.k === 'custom')[0].cp.length]; }, r);
    assert.deepEqual(back, ['snow', 2, 2]);
    // éditeur : l'atelier de pièces, les déclencheurs et les réglages d'ambiance s'ouvrent
    await app(() => window.copytrack.openEditor({ code: null }));
    await page.waitForTimeout(1000);
    await app(() => window.copytrack.session.openParams());
    assert.ok(await page.locator('#pp-weather').count() && await page.locator('#pp-cycle').count(), 'réglages météo et heure');
    await click('.pp-tabs [data-ptab="scripts"]');      // (0.12.0 : un onglet de la fenêtre « Circuit »)
    await page.waitForTimeout(300);
    await click('#modal-body button[data-sc="add"]');
    assert.ok(await page.locator('#modal-body .sc-row').count() === 1, 'un déclencheur ajouté');
    await app(() => window.copytrack.ui.closeModal());
    await app(() => window.copytrack.session._cdecoDialog(null));
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#modal-body canvas.cdv').count(), 3, 'vues de face, de dessus et en 3D (E9)');
    await click('#modal-actions button.primary');
    const lib = await app(async () => (await import('/js/storage.js')).listCustomDecos().length);
    assert.equal(lib, 1, 'la pièce est dans la bibliothèque');
    const used = await app(async () => { const E = window.copytrack.session; const { listCustomDecos } = await import('/js/storage.js'); E._buildPrefabPanel(); E._useCdeco(listCustomDecos()[0]); return [E.tool, E.deco.cp.length]; });
    assert.deepEqual(used, ['deco:custom', 1], 'la pièce est prête à être posée');
    await app(() => window.copytrack.showScreen('menu'));
  });

  await test('modes de jeu et paquets : menu, créer un mode, le jouer (règles appliquées, bilan), exporter puis réimporter un paquet', async () => {
    await app(() => window.copytrack.showScreen('menu'));
    await click('[data-action="modes"]');
    await waitApp(() => document.querySelectorAll('#modal-body .mode-row').length >= 6);
    assert.ok(await page.locator('#modal-body [data-md="packs"]').count());
    // un mode fourni : « Sauts lunaires » (gravité 40 %), sur le premier circuit
    await page.locator('#modal-body .mode-row[data-mode="lune"] button.primary').evaluate((el) => el.click());
    await waitApp(() => document.querySelector('#modal-title') && document.querySelector('#modal-title').textContent.includes('Jouer le mode'));
    await click('#modal-actions button.primary');
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    const g = await app(() => [window.copytrack.session.track.g0, !!window.copytrack.session.opts.mode, window.copytrack.session.trackKey]);
    assert.deepEqual(g, [40, true, null], 'règles appliquées, aucun record ni classement');
    await app(() => window.copytrack.session._finish(33.3));
    await waitApp(() => document.querySelector('#modal-title') && /réussi|Pas tout/.test(document.querySelector('#modal-title').textContent));
    assert.ok(await app(() => window.copytrack.ui.modalOpen), 'le bilan du mode s\'affiche');
    await click('#modal-actions button:has-text("Modes")');
    await waitApp(() => window.copytrack.mode === 'menu');
    await page.waitForTimeout(300);
    // créer un mode (via l'API de stockage) puis le retrouver dans « Mes modes »
    await app(async () => { const { saveMode } = await import('/js/storage.js'); saveMode({ id: 'm1', name: 'Mon essai', desc: '', rules: { g0: 70 }, goal: { id: 'norespawn' } }); window.copytrack.modesMenu(); });
    await waitApp(() => document.querySelector('#modal-body .mode-row[data-mode="m1"]'));
    // paquet : exporter puis réimporter (la voiture, l'interface et le mode)
    await click('#modal-body [data-md="packs"]');
    await waitApp(() => document.querySelector('#modal-body [data-pk="export"]'));
    await click('#modal-body [data-pk="export"]');
    const code = await page.locator('#modal-body textarea').first().inputValue();
    assert.ok(code.startsWith('SHX1:'), 'code de paquet');
    await app(async () => { const { deleteMode } = await import('/js/storage.js'); deleteMode('m1'); });
    await page.locator('#modal-body textarea').nth(1).fill(code);
    await waitApp(() => document.querySelector('#modal-body [data-pk="apply"]'));
    await click('#modal-body [data-pk="apply"]');
    const modes = await app(async () => (await import('/js/storage.js')).listModes().map((m) => m.name));
    assert.deepEqual(modes, ['Mon essai'], 'le mode revient avec le paquet');
    await app(() => window.copytrack.ui.closeModal());
  });

  await test('communauté hors ligne, mes circuits, importer : aucun plantage', async () => {
    await click('[data-action="community"]');
    await waitApp(() => !document.getElementById('community').classList.contains('hidden'));
    await page.waitForTimeout(800);
    await click('#community [data-action="back"]');
    await click('[data-action="mytracks"]');
    await waitApp(() => !document.getElementById('mytracks').classList.contains('hidden'));
    await click('#mytracks [data-action="back"]');
    await click('[data-action="import"]');
    await waitApp(() => window.copytrack.ui.modalOpen);
    await page.keyboard.press('Escape');
    await waitApp(() => !window.copytrack.ui.modalOpen);
  });

  await test('aucun bouton inaccessible : écrans et fenêtres principaux sur cinq tailles d\'écran (dans l\'écran, ou dans un conteneur qui défile jusqu\'à lui)', async () => {
    const old = page.viewportSize();
    const REACH = () => {
  const vw = window.innerWidth, vh = window.innerHeight, bad = [];
  const scope = document.querySelector('#modal:not(.hidden)') || document.querySelector('.screen:not(.hidden)') || document.body;
  for (const el of scope.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea')) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || el.disabled) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (el.closest('.hidden')) continue;
    // atteignable : dans l'écran, ou dans un conteneur qui défile et dont le contenu est accessible en défilant (haut >= début du contenu)
    const inside = r.left >= -2 && r.right <= vw + 2 && r.top >= -2 && r.bottom <= vh + 2;
    if (inside) continue;
    let p = el.parentElement, ok = false;
    while (p && p !== document.body) {
      const o = getComputedStyle(p); const sy = /(auto|scroll)/.test(o.overflowY), sx = /(auto|scroll)/.test(o.overflowX);
      if ((sy && p.scrollHeight > p.clientHeight + 1) || (sx && p.scrollWidth > p.clientWidth + 1)) {
        // l'élément doit pouvoir être amené à l'écran : son décalage dans le conteneur est >= 0
        const pr = p.getBoundingClientRect();
        if (r.top >= pr.top - 2 + (-p.scrollTop) - 2 && r.left >= pr.left - 2 - p.scrollLeft - 2 || true) { const offTop = r.top - pr.top + p.scrollTop, offLeft = r.left - pr.left + p.scrollLeft; if (offTop >= -2 && offLeft >= -2) { ok = true; break; } }
      }
      p = p.parentElement;
    }
    if (!ok) bad.push((el.dataset.action || el.id || el.className || el.tagName).toString().slice(0, 40) + ` @${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  return bad.slice(0, 6);
};
    const states = [['menu', () => window.copytrack.showMenu('menu')], ['tracks', () => window.copytrack.showScreen('tracks')], ['mytracks', () => window.copytrack.showScreen('mytracks')], ['community', () => window.copytrack.showScreen('community')],
      ['profil', () => { window.copytrack.profileTab = 'account'; window.copytrack.showScreen('profile'); }], ['audio', () => window.copytrack.showScreen('audio')], ['graphismes', () => window.copytrack.showScreen('gfx')], ['accessibilité', () => window.copytrack.showScreen('access')], ['jeu', () => window.copytrack.showScreen('game')], ['interface', () => window.copytrack.showScreen('ui')], ['commandes', () => window.copytrack.showScreen('controls')], ['records', () => window.copytrack.showScreen('records')], ['niveau', () => window.copytrack.showScreen('level')], ['statistiques', () => window.copytrack.showScreen('stats')], ['déblocages', () => window.copytrack.showScreen('unlocks')], ['amis', () => window.copytrack.showScreen('friends')], ['sauvegardes', () => window.copytrack.showScreen('saves')],
      ['académie', () => window.copytrack.academyMenu()], ['compétition', () => window.copytrack.competitionMenu()], ['multijoueur', () => window.copytrack.multiMenu()], ['import', () => window.copytrack.importModal(false)],
      ['aide', () => window.copytrack.helpModal()], ['tutoriel', () => window.copytrack.tutorial()]];
    const bad = [];
    try {
      for (const [w, h] of [[1280, 720], [1366, 768], [1024, 600], [390, 844], [844, 390]]) {
        await page.setViewportSize({ width: w, height: h });
        for (const [n, f] of states) {
          await app(() => { window.copytrack.ui.closeModal(); window.copytrack.showMenu('menu'); });
          await page.waitForTimeout(150);
          await app(f); await page.waitForTimeout(350);
          const r = await app(REACH);
          if (r.length) bad.push(`${w}x${h} ${n} : ${r.join(' | ')}`);
        }
      }
    } finally { await app(() => { window.copytrack.ui.closeModal(); window.copytrack.showMenu('menu'); }); await page.setViewportSize(old); }
    assert.deepEqual(bad, [], 'boutons hors d\'atteinte :\n' + bad.join('\n'));
  });

  await test('arrivée sur téléphone en paysage (844×390, 667×375) : toute la fenêtre tient sans défiler, les deux rangées de boutons sont dans l\'écran (0.13.1)', async () => {
    const old = page.viewportSize(), bad = [];
    try {
      for (const [w, h] of [[844, 390], [667, 375]]) {
        await page.setViewportSize({ width: w, height: h });
        await app(() => { window.copytrack.ui.closeModal(); window.copytrack.playBuiltin(0); });
        await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 30000);
        await app(() => window.copytrack.session._finish(52.34));
        await page.waitForTimeout(900);
        await app(() => window.copytrack.ui.closeModal());
        const r = await app(() => { const p = document.querySelector('#finish .panel'), btns = [...p.querySelectorAll('.row .btn')].filter((b) => !b.classList.contains('hidden') && getComputedStyle(b).display !== 'none'); return { scroll: p.scrollHeight - p.clientHeight, low: Math.max(...btns.map((b) => b.getBoundingClientRect().bottom)), h: window.innerHeight }; });
        if (r.scroll > 2 || r.low > r.h) bad.push(`${w}×${h} : ${JSON.stringify(r)}`);
        await app(() => { window.copytrack.quitRace(); window.copytrack.showMenu('menu'); });
      }
    } finally { await page.setViewportSize(old); }
    assert.deepEqual(bad, []);
  });

  await test('fenêtres hautes (académie) sur un écran de 700 px de haut : le titre et le dernier bouton restent atteignables (la fenêtre défile au lieu de déborder)', async () => {
    const old = page.viewportSize();
    await page.setViewportSize({ width: 1280, height: 700 });
    try {
      await app(() => { window.copytrack.ui.closeModal(); window.copytrack.academyMenu(); });
      await page.waitForTimeout(400);
      const r = await app(() => { const el = document.querySelector('#modal:not(.hidden) .modal-panel'); const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: window.innerHeight, scroll: el.scrollHeight > el.clientHeight, ov: getComputedStyle(el).overflowY }; });
      assert.ok(r.top >= -1 && r.bottom <= r.h + 1, `la fenêtre tient dans l'écran (haut ${r.top}, bas ${r.bottom} / ${r.h})`);
      assert.ok(r.scroll && /auto|scroll/.test(r.ov), 'son contenu défile');
    } finally { await app(() => window.copytrack.ui.closeModal()); await page.setViewportSize(old); }
  });

  await test('académie : menu des six leçons, leçon 1 jouée et réussie, bilan, retour au menu des leçons', async () => {
    const btn = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('#modal-actions button')].find((x) => x.textContent.trim() === l); if (!b) throw new Error('bouton introuvable : ' + l); b.click(); }, label);
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.academy = {}; saveProfile(); window.copytrack.academyMenu(); });
    await waitApp(() => document.querySelectorAll('.academy-list:not(.ac-drills):not(.ac-mech) li').length === 6 && document.querySelectorAll('.ac-mech li').length === 8 && document.querySelectorAll('.ac-drills li').length === 6);      // (0.20.0 : huit leçons par mécanique et deux exercices de plus, en plus des six leçons et quatre exercices d'origine)
    await shot('16-academie');
    await app(() => document.querySelector('[data-lesson="0"]').click());
    await waitApp(() => window.copytrack.ui.modalOpen && /Leçon 1/.test(document.getElementById('modal-title').textContent));
    await btn('Commencer');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.opts.academy, null, 30000);
    await waitApp(() => window.copytrack.session.state === 'racing', null, 30000);
    await app(() => window.copytrack.session._finish(12.5));
    await waitApp(() => /Leçon réussie/.test(document.getElementById('modal-title').textContent), null, 10000);
    assert.equal(await app(async () => (await import('/js/profile.js')).profile().academy.prise), 1);
    await shot('17-lecon-reussie');
    await btn('Académie');
    await waitApp(() => window.copytrack.mode === 'menu' && document.querySelectorAll('.academy-list:not(.ac-drills):not(.ac-mech) li.done').length === 1, null, 10000);
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.academy = {}; p.coins = 0; saveProfile(); window.copytrack.ui.closeModal(); });
  });

  await test('académie, exercices évalués : point faible, consignes et objectifs, course mesurée (rejouée) et notée or, retour au menu', async () => {
    const btn = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('#modal-actions button')].find((x) => x.textContent.trim() === l); if (!b) throw new Error('bouton introuvable : ' + l); b.click(); }, label);
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.drills = {}; p.coins = 0; saveProfile(); window.copytrack.academyMenu(); });
    await waitApp(() => document.querySelectorAll('.ac-drills li').length === 6);
    assert.match(await page.evaluate(() => document.querySelector('.ac-weak').textContent), /Point faible : Trajectoire — exercice conseillé : Chicanes/);
    await app(() => document.querySelector('[data-drill="0"]').click());
    await waitApp(() => window.copytrack.ui.modalOpen && /Exercice · Chicanes/.test(document.getElementById('modal-title').textContent));
    assert.equal(await page.evaluate(() => document.querySelectorAll('.ac-goals li').length), 3);
    await btn('Commencer');
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.opts.academy, null, 30000);
    await waitApp(() => window.copytrack.session.state === 'racing', null, 30000);
    // La course : les commandes du pilote automatique à 100 % de son adhérence (le niveau de l'or), mesurées comme celles d'un joueur.
    await app(async () => {
      const s = window.copytrack.session, { traceFromBot } = await import('/js/analysis/trace.js');
      const run = traceFromBot(s.track, { latK: 1 });
      s.recorder = { encode: () => run.inputs };
      s._finish(run.time);
    });
    await waitApp(() => /Note : or/.test(document.getElementById('modal-title').textContent), null, 20000);
    assert.match(await page.evaluate(() => document.querySelector('.ac-measure').textContent), /^\d+ km\/h de moyenne dans les chicanes/);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.ac-goals li.done').length), 3);
    assert.deepEqual(await app(async () => { const p = (await import('/js/profile.js')).profile(); return [p.drills.chicanes.lvl, p.coins]; }), [3, 50]);
    await shot('17b-exercice-or');
    await btn('Académie');
    await waitApp(() => window.copytrack.mode === 'menu' && document.querySelectorAll('.ac-drills li.done').length === 1, null, 10000);
    assert.match(await page.evaluate(() => document.querySelector('.ac-weak').textContent), /Point faible : Freinage/);
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.drills = {}; p.coins = 0; saveProfile(); window.copytrack.ui.closeModal(); });
  });

  await test('éditeur guidé : l\'essentiel seulement, les autres pièces refusées, « Tout afficher » rend tout', async () => {
    await app(() => { window.copytrack.settings.editorGuided = true; window.copytrack.openEditor(); });
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.guidedOn, null, 20000);
    const vis = () => app(() => {
      const pal = document.getElementById('ed-palette'), v = (q) => [...pal.querySelectorAll(q)].filter((e) => !e.hidden).length;
      const lib = (q) => [...pal.querySelectorAll('.lib-sec[data-sec]:not([data-sec="recent"]):not([hidden]) ' + q)].filter((e) => !e.hidden).length;
      return { guided: pal.classList.contains('guided'), banner: !pal.querySelector('.pal-guided').hidden, fams: lib('.lib-tile[data-fam]'), singles: lib('.lib-tile[data-piece]'), tabs: [...document.querySelectorAll('#ed-tools .tool-btn')].filter((e) => !e.hidden).length, groups: v('.opt-group') };
    });
    const g = await vis();
    assert.ok(g.guided && g.banner, 'bandeau'); assert.equal(g.fams, 2); assert.equal(g.singles, 2); assert.equal(g.tabs, 4, 'outils : pistes, sélection, inspecter, gomme'); assert.equal(g.groups, 1, 'seul le groupe checkpoint');
    await shot('18-editeur-guide');
    const refused = await app(() => { const s = window.copytrack.session; s.setTool('loop'); return s.tool; });
    assert.notEqual(refused, 'loop', 'une pièce du mode complet est refusée');
    await app(() => document.querySelector('#ed-palette .pal-guided button').click());
    const f = await vis();
    assert.ok(!f.guided && !f.banner); assert.ok(f.fams >= 13 && f.singles >= 4 && f.tabs === 6 && f.groups > 3, JSON.stringify(f));
    assert.equal(await app(() => window.copytrack.settings.editorGuided), false);
    assert.equal(await app(() => { const s = window.copytrack.session; s.setTool('loop'); return s.tool; }), 'loop');
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
    await app(() => { window.copytrack.settings.editorGuided = null; window.copytrack.saveSettings(); });
  });

  // Une vraie course du pilote automatique (commandes enregistrées) : sert au lien de défi et à l'export vidéo.
  const makeRun = () => app(async () => {
    const { Simulation } = await import('/js/simulation.js');
    const { Autopilot } = await import('/js/autopilot.js');
    const { InputRecorder, quantSteer } = await import('/js/replay.js');
    const b = window.copytrack.builtins[0], sim = new Simulation(b.track), rec = new InputRecorder();
    sim.start();
    const bot = new Autopilot(b.track.path, { latLimit: 56 * 0.8 });
    bot.reset(sim.phys);
    for (let i = 0; i < 120 * 90; i++) {
      const inp = bot.control(sim.phys); inp.steer = quantSteer(inp.steer); rec.push(inp, false);
      const ev = sim.step(inp);
      if (sim.lost) sim.rewind();
      if (ev && ev.type === 'finish') return { key: b.key, inputs: rec.encode(), time: sim.logic.time };
    }
    throw new Error('pas d\'arrivée');
  });

  await test('lien de défi : un fantôme partagé (#g=…) ouvre « Défi partagé », importe le fantôme et lance la course contre lui', async () => {
    const run = await makeRun();
    const code = await app(async (r) => (await import('/js/replay.js')).encodeGhost({ trackKey: r.key, time: r.time, name: 'Amie', inputs: r.inputs }), run);
    // 1. Une autre page, ouverte directement sur le lien (comme un ami qui clique).
    const C = await hook(await ctx.newPage());
    try {
      await C.goto(`http://127.0.0.1:${PORT}/#g=${encodeURIComponent(code)}`, { waitUntil: 'load' });
      if (await C.locator('#wl-name').isVisible().catch(() => false)) { await C.locator('#wl-name').fill('Ami'); await C.locator('#wl-submit').evaluate((el) => el.click()); }
      await C.waitForFunction(() => window.copytrack && window.copytrack.ui.modalOpen && /Défi partagé/.test(document.getElementById('modal-title').textContent), null, { timeout: 30000 });
      assert.ok((await C.evaluate(() => document.getElementById('modal-body').textContent)).includes('Amie'));
      assert.equal(await C.evaluate(() => location.hash), '', 'le fragment est retiré de l\'adresse');
    } finally { await C.close(); }
    // 2. Dans la page de jeu : « Courir contre lui » lance le circuit avec le fantôme violet.
    await app(async (c) => { const m = await import('/js/replay.js'); window.copytrack.openGhostLink(m.ghostFromHash('#g=' + encodeURIComponent(c))); }, code);
    await waitApp(() => /Défi partagé/.test(document.getElementById('modal-title').textContent));
    await page.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((x) => x.textContent.trim() === 'Courir contre lui').click());
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.ghosts, null, 30000);
    assert.ok(await app(() => window.copytrack.session.ghosts.some((g) => g.label === 'Amie')), 'le fantôme de l\'amie est sur la piste');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
    await app(() => { localStorage.removeItem('copytrack.ghostImp'); });
  });

  await test('export vidéo : le replay est rejoué et enregistré en WebM (ou refusé proprement si le navigateur ne sait pas)', async () => {
    const run = await makeRun();
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    await app((r) => { window.copytrack.session.lastRun = { inputs: r.inputs, time: r.time }; }, run);
    await app(() => window.copytrack.watchReplay());
    await waitApp(() => window.copytrack.session && window.copytrack.session.replay, null, 20000);
    const supported = await app(async () => (await import('/js/videoExport.js')).videoSupported(window.copytrack.renderer.domElement));
    const dl = page.waitForEvent('download', { timeout: 120000 }).catch(() => null);
    const started = await app(() => window.copytrack.session.exportVideo({ speed: 4 }));
    assert.equal(started, supported, 'démarre si et seulement si le navigateur sait enregistrer');
    if (supported) {
      assert.match(await app(() => document.querySelector('#replay-bar .rs').textContent), /REC/);
      await waitApp(() => window.copytrack.session.lastVideo, null, 120000);
      const v = await app(() => window.copytrack.session.lastVideo);
      assert.ok(v.size > 5000 && /webm/.test(v.type) && /^trackigami-.*\.webm$/.test(v.name), JSON.stringify(v));
      const d = await dl;
      assert.ok(d, 'le navigateur a reçu un téléchargement');
      assert.match(d.suggestedFilename(), /\.webm$/);
      assert.doesNotMatch(await app(() => document.querySelector('#replay-bar .rs').textContent), /REC/, 'enregistrement terminé');
    }
    await app(() => window.copytrack.endReplay());
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  // ---------------------------------------------------------------------------------------------------------------------------------------------------------------
  // Arbitre d'entrées (TRANS-03 : TECH-004, 005, 006, 017, 020, 033, 065). Un seul contexte actif décide qui consomme quoi (voir l'en-tête de js/input.js).
  // ---------------------------------------------------------------------------------------------------------------------------------------------------------------
  // Laisse tourner N images de la boucle du jeu (les rAF de la page passent APRÈS celui du jeu) : en rendu logiciel les images sont très espacées, et une
  // pause fixe pourrait lire l'état AVANT que la boucle n'ait traité la touche (faux « réussi »).
  const frames = (n = 5) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => { if (++i >= k) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const settle = async () => { await page.waitForTimeout(100); await frames(6); };
  const startRaceNow = async () => {
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    await waitApp(() => window.copytrack.session.logic.steps > 40, null, 20000);
  };
  const leaveToMenu = async () => { await app(() => window.copytrack.showMenu('menu')); await waitApp(() => window.copytrack.mode === 'menu'); };
  // Manette simulée : les boutons sont lus comme ceux d'une vraie manette (navigator.getGamepads).
  const installPad = () => app(() => {
    const p = { connected: true, id: 'manette-test', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = p; navigator.getGamepads = () => [p];
  });
  const padSet = (i, on) => app(([k, v]) => { const b = window.__pad.buttons[k]; b.pressed = v; b.value = v ? 1 : 0; }, [i, on]);
  const removePad = () => app(() => { delete navigator.getGamepads; window.__pad = null; });

  await test('entrées (TECH-004) : Entrée sur « Reprendre », sur « Retour au checkpoint » et sur « 🎬 Vidéo » du Theater active le bouton UNE fois, sans relancer la course', async () => {
    await startRaceNow();
    // 1. Pause, puis Entrée sur « Reprendre » (le bouton principal a le focus) : la course reprend, le chrono n'est pas remis à zéro.
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack.session.state === 'paused');
    assert.equal(await app(() => document.activeElement && document.activeElement.dataset.action), 'resume', 'le focus est sur « Reprendre »');
    const s0 = await app(() => window.copytrack.session.logic.steps);
    await page.keyboard.press('Enter');
    await waitApp(() => window.copytrack.session.state === 'racing');
    await settle();
    const r1 = await app(() => ({ state: window.copytrack.session.state, steps: window.copytrack.session.logic.steps }));
    assert.equal(r1.state, 'racing', 'la course continue (pas de décompte)');
    assert.ok(r1.steps >= s0, `le chrono n'est pas remis à zéro (${s0} pas avant, ${r1.steps} après)`);
    // 2. Pause, focus sur « Retour au checkpoint », Entrée : retour au checkpoint (une fois), jamais « recommencer ».
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack.session.state === 'paused');
    await app(() => document.querySelector('#pause [data-action="pause-respawn"]').focus());
    await page.keyboard.press('Enter');
    await waitApp(() => window.copytrack.session.state !== 'paused');
    await settle();
    const r2 = await app(() => ({ state: window.copytrack.session.state, respawns: window.copytrack.session.stats.respawns }));
    assert.equal(r2.state, 'racing', 'après « Retour au checkpoint » + Entrée : la course continue, pas de décompte');
    assert.equal(r2.respawns, 1, 'un seul retour au checkpoint');
    // 3. Theater : Entrée sur « 🎬 Vidéo » n'annule pas l'export et ne relance pas le replay.
    const run = await makeRun();
    await app((r) => { window.copytrack.session.lastRun = { inputs: r.inputs, time: r.time }; }, run);
    await app(() => window.copytrack.watchReplay());
    await waitApp(() => window.copytrack.session && window.copytrack.session.replay, null, 20000);
    await app(() => { window.copytrack.session.replaySpeed = 4; });
    await waitApp(() => window.copytrack.session.logic.steps > 240, null, 30000);
    await app(() => document.getElementById('replay-export').focus());
    const st0 = await app(() => window.copytrack.session.logic.steps);
    await page.keyboard.press('Enter');
    await settle();
    const th = await app(() => ({ steps: window.copytrack.session.logic.steps, finished: window.copytrack.session.state === 'finished', rec: !!window.copytrack.session._rec }));
    assert.ok(th.steps >= st0 || th.finished || th.rec, `Entrée sur « 🎬 Vidéo » ne relance pas le replay (${st0} → ${th.steps} pas)`);
    if (th.rec) assert.ok(th.steps > 5, 'l\'export démarre une fois ; il n\'est pas annulé par une relance');
    await app(() => window.copytrack.endReplay());
    await leaveToMenu();
  });

  await test('entrées (TECH-005) : manette avec A tenu : la pause reste ouverte, l\'arrivée s\'affiche sans relance ; la navigation à la manette marche toujours', async () => {
    await installPad();
    try {
      await startRaceNow();
      await padSet(0, true);                              // A : accélérer ET valider
      await settle();
      await page.keyboard.press('Escape');
      await settle();
      assert.equal(await app(() => window.copytrack.session.state), 'paused', 'A tenu à l\'ouverture de la pause : elle s\'ouvre et reste ouverte (pas de « valider » sur « Reprendre »)');
      // Navigation intacte : A relâché puis pressé = « valider » sur le bouton ayant le focus (« Reprendre »).
      await padSet(0, false); await settle();
      await padSet(0, true);
      await waitApp(() => window.copytrack.session.state === 'racing');
      // Arrivée avec A tenu : l'écran de fin s'affiche et reste (pas de relance).
      await app(() => window.copytrack.session._finish(window.copytrack.session.logic.steps / 120));
      await waitApp(() => !document.getElementById('finish').classList.contains('hidden'));
      await settle();
      const fin = await app(() => ({ state: window.copytrack.session.state, shown: !document.getElementById('finish').classList.contains('hidden'), steps: window.copytrack.session.logic.steps }));
      assert.equal(fin.state, 'finished', 'l\'arrivée n\'est pas relancée par A tenu');
      assert.ok(fin.shown, 'l\'écran d\'arrivée reste affiché');
      await padSet(0, false);
    } finally { await padSet(0, false).catch(() => {}); await removePad(); }
    await leaveToMenu();
  });

  await test('entrées (TECH-006) : une capture de touche ou de bouton en attente est annulée en quittant l\'écran : aucune liaison modifiée', async () => {
    await installPad();
    try {
      const snap = () => app(() => JSON.stringify({ k: window.copytrack.input.bindings, p: window.copytrack.input.pad, sk: window.copytrack.settings.keys, sp: window.copytrack.settings.pad }));
      await app(() => window.copytrack.showScreen('controls'));
      await waitApp(() => document.querySelectorAll('#bind-list .bind-key').length > 4);
      const before = await snap();
      // Capture de touche : on clique « Retour au checkpoint » (clavier), on quitte, on lance une course et on tient W.
      await app(() => { const rows = [...document.querySelectorAll('#bind-list .lbl')]; const i = rows.findIndex((l) => /checkpoint/i.test(l.textContent)); const keys = document.querySelectorAll('#bind-list .bind-key'); keys[i * 2].click(); });
      assert.ok(await app(() => !!window.copytrack.input.capture), 'la capture est armée');
      await app(() => window.copytrack.showMenu('menu'));
      await startRaceNow();
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(1200); await frames(6);
      const sp = await app(() => window.copytrack.session.phys.speed);
      await page.keyboard.up('KeyW');
      assert.equal(await snap(), before, 'aucune liaison de touche modifiée');
      assert.ok(sp > 3, `W accélère (${sp.toFixed(1)} m/s)`);
      await leaveToMenu();
      // Capture de manette (scrutation de 8 s) : on clique une case, on quitte l'écran, on presse un bouton.
      await app(() => window.copytrack.showScreen('controls'));
      await app(() => window.copytrack._renderControls('pad'));
      await app(() => document.querySelectorAll('#bind-list .bind-key')[0].click());
      await app(() => window.copytrack.showMenu('menu'));
      await padSet(5, true); await settle(); await padSet(5, false);
      assert.equal(await snap(), before, 'aucune liaison de manette modifiée');
      assert.equal(await app(() => window.copytrack.input.capture), null, 'plus de capture en attente');
      // Rien n'est perdu : sans changement d'écran, la capture lie bien la touche pressée (clavier) et le bouton pressé (manette).
      await app(() => window.copytrack.showScreen('controls'));
      await waitApp(() => document.querySelectorAll('#bind-list .bind-key').length > 4);
      await app(() => window.copytrack._renderControls('race'));
      await app(() => { const keys = document.querySelectorAll('#bind-list .bind-key'); keys[0].click(); });
      await page.keyboard.press('KeyJ');
      assert.equal(await app(() => window.copytrack.input.bindings.accelerate[0]), 'KeyJ', 'la capture de touche marche toujours');
      await app(() => window.copytrack._renderControls('pad'));
      await app(() => document.querySelectorAll('#bind-list .bind-key')[0].click());
      await frames(3);
      await padSet(12, true); await frames(4); await padSet(12, false);
      assert.equal(await app(() => window.copytrack.input.pad.accelerate[0]), 12, 'la capture de bouton de manette marche toujours');
      await app(async () => { const A = window.copytrack, I = await import('/js/input.js'); A.input.setBindings(I.defaultKeys(), I.defaultPad()); A.settings.keys = I.defaultKeys(); A.settings.pad = I.defaultPad(); A.saveSettings(); });
    } finally { await removePad(); }
    await app(() => window.copytrack.showMenu('menu'));
  });

  await test('entrées (TECH-017) : fenêtre ouverte : P, T, C, H, R sans effet sous elle ; en course elle met en pause (jamais en multijoueur)', async () => {
    await startRaceNow();
    // Fenêtre ouverte pendant la course : pause automatique.
    await app(() => window.copytrack.ui.modal({ title: 'Test', body: '<p>x</p>', actions: [{ label: 'Fermer' }] }));
    await settle();
    assert.equal(await app(() => window.copytrack.session.state), 'paused', 'ouvrir une fenêtre en course met la course en pause');
    // Sous la fenêtre : aucune touche de course n'agit (P relancerait la course ; T la recommencerait).
    const probe = () => app(() => { const s = window.copytrack.session; return { state: s.state, steps: s.logic.steps, cam: s.camMode, resp: s.stats.respawns }; });
    const p0 = await probe();
    await app(() => { window.__horn = 0; const a = window.copytrack.audio, h = a.horn; a.horn = (...x) => { window.__horn++; return h.apply(a, x); }; });
    for (const k of ['p', 't', 'c', 'h', 'r']) { await page.keyboard.press(k); await settle(); }
    await settle();
    const p1 = await probe();
    assert.deepEqual(p1, p0, 'rien ne se passe sous la fenêtre');
    assert.equal(await app(() => window.__horn), 0, 'pas de klaxon sous la fenêtre');
    // À la fermeture : retour sur le menu pause (la course n'a pas repris toute seule).
    await app(() => window.copytrack.ui.closeModal());
    await settle();
    assert.equal((await probe()).state, 'paused', 'la pause est restée ouverte derrière la fenêtre');
    // Arrivée › Classement puis T : la course ne se relance pas derrière.
    await app(() => window.copytrack.session.resume());
    await waitApp(() => window.copytrack.session.state === 'racing');
    await app(() => window.copytrack.session._finish(window.copytrack.session.logic.steps / 120));
    await waitApp(() => window.copytrack.session.state === 'finished');
    await app(() => window.copytrack.ui.modal({ title: 'Classement', body: '<p>x</p>', actions: [{ label: 'Fermer' }] }));
    await page.keyboard.press('t'); await page.keyboard.press('Enter');
    await settle();
    assert.equal((await probe()).state, 'finished', 'T / Entrée sous « Classement » ne relancent pas la course');
    await app(() => window.copytrack.ui.closeModal());
    await leaveToMenu();
  });

  await test('entrées (TECH-033) : éditeur : Ctrl+Z / Y / A / X / D / V sans effet sous la fenêtre « Circuit »', async () => {
    await click('[data-action="editor"]');
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.track);
    await settle();
    // Trois pièces posées, pour que l'annulation ait de quoi défaire.
    await app(() => { const s = window.copytrack.session; s.setTool('straight'); });
    await page.mouse.move(640, 360); await page.waitForTimeout(150);
    for (const [x, y] of [[700, 330], [760, 300], [820, 270]]) { await page.mouse.click(x, y); await page.waitForTimeout(200); }
    const snap = () => app(() => { const s = window.copytrack.session; return JSON.stringify({ n: s.track.tiles.length, sel: s.sel ? JSON.stringify(s.sel) : null, pasting: !!s.pasting, h: s.hIndex, hn: s.history.length }); });
    const n0 = await app(() => window.copytrack.session.track.tiles.length);
    await app(() => window.copytrack.session.openParams());
    await waitApp(() => window.copytrack.ui.modalOpen);
    const before = await snap();
    for (const k of ['z', 'z', 'y', 'a', 'x', 'd', 'v']) { await page.keyboard.press('Control+' + k); await page.waitForTimeout(80); }
    await settle();
    assert.equal(await snap(), before, `rien ne change derrière la fenêtre (circuit de ${n0} pièces)`);
    await app(() => window.copytrack.ui.closeModal());
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('entrées (TECH-020) : les boutons tactiles déclenchent l\'action même réassignée ; les textes d\'aide suivent les liaisons', async () => {
    const ctxT = await browser.newContext({ locale: 'fr-FR', viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const pt = await ctxT.newPage();
    pt.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    pt.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
    await pt.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    const wait = (fn, arg, timeout = 30000) => pt.waitForFunction(fn, arg, { timeout });
    const q0 = await app(() => window.copytrack.scenery.quality);
    await app(() => window.copytrack.quality.apply('ultrapotato'));
    try {
      await pt.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await pt.locator('#wl-name').fill('Pouce2');
      await pt.locator('#wl-submit').tap();
      await wait(() => window.copytrack && window.copytrack.mode === 'menu');
      await pt.evaluate(() => { const A = window.copytrack; A.settings.telemetry = false; A.settings.tutorialDone = true; A.saveSettings(); A.quality.apply('ultrapotato'); });
      for (let k = 0; k < 6; k++) { await pt.waitForTimeout(400); await pt.evaluate(() => window.copytrack.ui.closeModal()); }
      // Retour au checkpoint réassigné à Q, caméra à R, pause à P seule, recommencer à Y.
      await pt.evaluate(() => { const A = window.copytrack; A.input.setBindings({ ...A.input.bindings, respawn: ['KeyQ', ''], camera: ['KeyR', ''], pause: ['KeyP', ''], restart: ['KeyY', ''] }, A.input.pad); A.playBuiltin(0); });
      await wait(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
      await wait(() => window.copytrack.session.logic.steps > 40, null, 20000);
      await pt.evaluate(() => { const s = window.copytrack.session; window.__n = { respawn: 0, camera: 0 }; const r = s.respawn.bind(s), c = s.cycleCamera.bind(s); s.respawn = (...a) => { window.__n.respawn++; return r(...a); }; s.cycleCamera = (...a) => { window.__n.camera++; return c(...a); }; });
      const tapT = async (k) => { await pt.locator(`#touch [data-t="${k}"]`).dispatchEvent('pointerdown'); await pt.locator(`#touch [data-t="${k}"]`).dispatchEvent('pointerup'); await pt.evaluate(() => new Promise((res) => { let i = 0; const f = () => { if (++i >= 6) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); })); };
      await tapT('respawn');
      assert.deepEqual(await pt.evaluate(() => window.__n), { respawn: 1, camera: 0 }, '« ⟲ » fait un retour au checkpoint (et ne change pas de caméra)');
      await tapT('pause');
      assert.equal(await pt.evaluate(() => window.copytrack.session.state), 'paused', 'le bouton de pause met en pause même si « Échap » n\'est plus lié');
      await pt.evaluate(() => window.copytrack.session.resume());
      await wait(() => window.copytrack.session.state === 'racing');
      await tapT('restart');
      assert.equal(await pt.evaluate(() => window.copytrack.session.state), 'countdown', 'le bouton ↺ recommence même si « Entrée » n\'est plus liée à rien');
      // Textes d'aide : ils suivent les liaisons.
      const hints = await pt.evaluate(() => ({
        resp: document.querySelector('#pause [data-action="pause-respawn"] kbd').textContent,
        fin: document.querySelector('#finish [data-action="restart"] kbd').textContent,
        replay: document.querySelector('#replay-bar .rh').textContent,
      }));
      assert.equal(hints.resp, 'Q', 'pause : « Retour au checkpoint » affiche la touche liée');
      assert.equal(hints.fin, 'Y', 'arrivée : « Rejouer » affiche la touche liée');
      assert.match(hints.replay, /Y : recommencer/, 'barre du replay : touche de « recommencer »');
    } finally { await ctxT.close(); await app((q) => window.copytrack.quality.apply(q), q0); }
  });

  await test('entrées (TECH-065) : Échap passe par « ← Retour » (panneau de l\'accueil restauré) ; dans le garage, Échap revient au menu', async () => {
    await leaveToMenu();
    await click('[data-action="sub-play"]');
    await waitApp(() => window.copytrack._menuSubOpen === 'play');
    await click('[data-action="play"]');
    await waitApp(() => window.copytrack._screen === 'tracks');
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack._screen === 'menu');
    assert.equal(await app(() => window.copytrack._menuSubOpen), 'play', 'Échap rouvre le panneau d\'où l\'on venait, comme « ← Retour »');
    // Échap dans le panneau lui-même : retour aux six catégories (comme « ← Retour »), sans fenêtre ni autre écran.
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack._menuSubOpen === null);
    assert.equal(await app(() => window.copytrack._screen), 'menu');
    // Fiche d'un circuit : Échap revient à la liste d'où l'on venait.
    await app(() => { window.copytrack.showScreen('tracks'); window.copytrack.openBuiltinHub(0, 'tracks'); });
    await waitApp(() => window.copytrack._screen === 'race-hub');
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack._screen === 'tracks');
    await app(() => window.copytrack.showScreen('menu'));
    await app(() => window.copytrack.openGarage());
    await waitApp(() => window.copytrack.mode === 'garage');
    await settle();
    await page.keyboard.press('Escape');
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  // Garde-fou « aucune commande enregistrée ne change » (arbitre d'entrées) : une course pilotée au vrai clavier, AVEC pause, « Reprendre » à Entrée et retour au checkpoint (R),
  // doit se rejouer exactement depuis ses commandes enregistrées (même moteur que la vérification serveur : GhostRunner) : même position au pas près.
  await test('entrées : live ↔ rejeu : une course au clavier (pause, Entrée sur « Reprendre », retour au checkpoint) se rejoue exactement depuis ses commandes enregistrées', async () => {
    await startRaceNow();
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); await page.keyboard.up('ArrowLeft');
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Escape'); await settle();
    assert.equal(await app(() => window.copytrack.session.state), 'paused');
    await page.keyboard.press('Enter');
    await waitApp(() => window.copytrack.session.state === 'racing');
    await settle();
    await page.keyboard.press('r'); await settle();
    await page.waitForTimeout(800); await frames(6);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.press('Escape'); await settle();              // fige la course (aucun pas de plus)
    assert.equal(await app(() => window.copytrack.session.state), 'paused');
    const r = await app(async () => {
      const { GhostRunner, decodeInputs } = await import('/js/replay.js'), s = window.copytrack.session;
      const enc = s.recorder.encode(), n = s.recorder.length, rep = decodeInputs(enc), g = new GhostRunner(s.track, { inputs: enc });
      for (let i = 0; i < n; i++) g.step();
      const at = (p) => [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z];
      return { n, respawns: rep.flags.filter((f) => f & 4).length, live: at(s.phys), replay: at(g.phys), steps: [s.logic.steps, g.logic.steps] };
    });
    assert.ok(r.n > 300, `une vraie course enregistrée (${r.n} pas)`);
    assert.equal(r.respawns, 1, 'le retour au checkpoint est dans l\'enregistrement, une seule fois');
    assert.deepEqual(r.replay, r.live, 'le rejeu des commandes enregistrées redonne exactement la voiture du direct');
    assert.deepEqual(r.steps[1], r.steps[0], 'et le même chrono');
    await leaveToMenu();
  });

  // ---------------------------------------------------------------------------------------------------------------------------------------------------------------
  // Cycle de vie d'une session de course (TRANS-08, TRANS-04 côté client : TECH-015, 016, 018, 066).
  // ---------------------------------------------------------------------------------------------------------------------------------------------------------------
  const lcStart = async () => {
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
  };
  const lcMenu = async () => { await app(() => window.copytrack.showMenu('menu')); await waitApp(() => window.copytrack.mode === 'menu'); };
  // Faux serveur de classement : `delay` ms de latence, puis un résultat « 1er ». Les envois sont comptés et gardés (window.__sent).
  const fakeSubmit = (delay) => app(async (ms) => {
    const { online } = await import('/js/online.js');
    window.__sent = [];
    online.submitScore = (p) => new Promise((res) => { window.__sent.push(p); setTimeout(() => res({ improved: true, rank: 1, total: 3, best: p.time }), ms); });
  }, delay);
  const lcClean = () => app(async () => { (await import('/js/storage.js')).clearRecords(); });
  const dropProvoked = () => { for (let i = errors.length - 1; i >= 0; i--) if (/exception de test|la course n’a pas pu être construite/.test(errors[i])) errors.splice(i, 1); };

  await test('cycle de vie (TECH-015) : erreur dans la boucle en pleine course : retour au checkpoint ENREGISTRÉ (le record se rejoue au même temps) ; erreur au milieu d\'un pas : course non vérifiable, ni record, ni envoi, ni replay', async () => {
    await lcClean();
    await fakeSubmit(10);
    // Une course complète, pilotée par l'autopilote à travers input.drive, AVEC une erreur injectée à ~700 pas. `kind` : 'rendu' (erreur hors d'un pas) ou 'pas' (au milieu d'un pas).
    const play = async (kind) => {
      await lcStart();
      const out = await app(async (kind) => {
        const A = window.copytrack, S = A.session, { Autopilot } = await import('/js/autopilot.js'), { GhostRunner } = await import('/js/replay.js'), st = await import('/js/storage.js');
        const bot = new Autopilot(S.track.path, { latLimit: 56 * 0.8 }); bot.reset(S.phys);
        A.input.drive = () => bot.control(S.phys);
        let injected = false;
        if (kind === 'rendu') { const o = S.render.bind(S); S.render = (...a) => { if (!injected && S.logic.steps > 700) { injected = true; throw new Error('exception de test (rendu)'); } return o(...a); }; }
        else { const o = S.sim.drive.bind(S.sim); S.sim.drive = (...a) => { if (!injected && S.logic.steps > 700) { injected = true; throw new Error('exception de test (pas)'); } return o(...a); }; }
        window.__ctErrors = [];
        for (let n = 0; S.state !== 'finished' && n < 90000; n++) { try { S.update(0.02); } catch (e) { A._loopError(e); } }
        delete A.input.drive;
        await new Promise((r) => setTimeout(r, 300));
        const replay = (inputs) => { const g = new GhostRunner(S.track, { inputs }); let k = 0; while (!g.done && k++ < 90000) g.step(); return g.done ? g.logic.time : null; };
        const rec = st.getRecord(S.trackKey);
        return {
          injected, state: S.state, errs: window.__ctErrors.length, unverifiable: !!S.unverifiable, respawns: S.stats.respawns,
          lastRun: S.lastRun ? { time: S.lastRun.time, replay: replay(S.lastRun.inputs) } : null,
          record: rec ? { time: rec.time, replay: rec.inputs ? replay(rec.inputs) : null } : null,
          sent: window.__sent.map((p) => ({ time: p.time, replay: replay(p.inputs) })),
          replayButton: !document.getElementById('fin-replay').classList.contains('hidden'),
        };
      }, kind);
      dropProvoked();
      return out;
    };
    // 1. Erreur hors d'un pas : le retour est dans l'enregistrement, tout se rejoue au même temps.
    const a = await play('rendu');
    assert.ok(a.injected && a.errs === 1 && a.state === 'finished', 'une erreur, la course est finie : ' + JSON.stringify(a));
    assert.ok(a.respawns >= 1, 'retour au checkpoint fait');
    assert.ok(a.lastRun && a.lastRun.replay != null && Math.abs(a.lastRun.replay - a.lastRun.time) < 1e-6, `le rejeu des commandes redonne le temps de la course (${a.lastRun && a.lastRun.time} vs ${a.lastRun && a.lastRun.replay})`);
    assert.ok(a.record && Math.abs(a.record.replay - a.record.time) < 1e-6, 'le record enregistré se rejoue au même temps');
    assert.equal(a.sent.length, 1, 'le record est envoyé au classement');
    assert.ok(Math.abs(a.sent[0].replay - a.sent[0].time) < 1e-6, 'et le serveur, en rejouant, retrouverait ce temps');
    assert.equal(a.unverifiable, false);
    await lcMenu(); await lcClean(); await fakeSubmit(10);
    // 2. Erreur au milieu d'un pas : l'état de la voiture est incertain ; rien n'est présenté comme rejouable.
    const b = await play('pas');
    assert.ok(b.injected && b.state === 'finished', 'la course se termine malgré l\'incident : ' + JSON.stringify(b));
    assert.equal(b.unverifiable, true, 'course marquée non vérifiable');
    assert.equal(b.lastRun, null, 'aucun replay trompeur');
    assert.equal(b.record, null, 'aucun record enregistré');
    assert.equal(b.sent.length, 0, 'aucun envoi au classement');
    assert.equal(b.replayButton, false, '« Revoir la course » n\'est pas proposé');
    await lcMenu(); await lcClean();
  });

  await test('cycle de vie (TECH-016) : record aux commandes illisibles : « Regarder » refusé proprement ; une exception à la construction ramène au menu ou à la fiche, sans session fantôme ni objet de scène laissé', async () => {
    const snap = () => app(() => { const A = window.copytrack; return { scene: A.scene.children.length, track: A.scenery.trackGroup.children.length }; });
    // (0.17.0) La démonstration du menu tire son circuit au hasard ; depuis que des circuits officiels ont de la pluie (effets ajoutés à la scène, libérés à la sortie), deux démonstrations
    // n'ont plus forcément le même nombre d'objets : on la fixe sur le premier circuit pendant ce test, pour comparer la scène à elle-même.
    await app(() => { window.__rnd = Math.random; Math.random = () => 0; });
    await lcClean();
    await app(async () => { const A = window.copytrack, s = await import('/js/storage.js'), v = await import('/js/version.js'); s.saveRecord(A.builtins[0].key, { time: 33.3, inputs: '%%%not-base64%%%', pv: v.PHYS_VER, date: Date.now(), splits: [] }); A.showMenu('tracks'); A.openBuiltinHub(0, 'tracks'); });
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden') && document.getElementById('hub-watch'));
    await page.waitForTimeout(400);
    assert.equal(await app(() => document.getElementById('hub-watch').disabled), true, '« Regarder mon record » n\'est pas proposé quand les commandes sont illisibles');
    const before = await snap();
    // Appel direct (import de sauvegarde, donnée du cloud) : message clair, retour à la fiche, aucune session fantôme.
    const r = await app(async () => {
      const A = window.copytrack, s = await import('/js/storage.js'), d = A._hub.desc;
      try { await A.watchRecord(d, s.getRecord(d.key)); return { thrown: null }; } catch (e) { return { thrown: String(e.message) }; }
    });
    await page.waitForTimeout(300);
    const st = await app(() => { const A = window.copytrack; return { mode: A.mode, demo: !!(A.session && A.session.demo), hub: !document.getElementById('race-hub').classList.contains('hidden'), toast: document.getElementById('toast').textContent }; });
    assert.deepEqual(r, { thrown: null }, 'aucune exception ne s\'échappe');
    assert.equal(st.mode, 'menu', 'pas de mode « course » sans session');
    assert.ok(st.demo, 'la scène du menu (session de démonstration) est de retour, pas de session fantôme');
    assert.ok(st.hub, 'retour à la fiche du circuit');
    assert.match(st.toast, /n’a pas pu démarrer/, 'message clair');
    assert.deepEqual(await snap(), before, 'la scène n\'a gardé aucun objet de la course avortée');
    // Construction qui échoue ailleurs (replay sans commandes valides, ouvert directement) : retour au menu.
    await lcMenu();
    const before2 = await snap();
    await app(() => { const A = window.copytrack; A.playTrack(A.builtins[0].track, { replay: { inputs: '%%%not-base64%%%', time: 1 }, trackKey: null }); });
    await page.waitForTimeout(300);
    const st2 = await app(() => { const A = window.copytrack; return { mode: A.mode, demo: !!(A.session && A.session.demo) }; });
    assert.deepEqual(st2, { mode: 'menu', demo: true });
    assert.deepEqual(await snap(), before2, 'scène propre');
    dropProvoked();            // (les erreurs journalisées ci-dessus sont CELLES QU'ON A PROVOQUÉES : console.error de la construction avortée)
    await app(() => { Math.random = window.__rnd; });
    await lcClean();
    await app(() => window.copytrack.showMenu('menu'));
  });

  await test('cycle de vie (TECH-018) : un résultat d\'envoi arrivé après un redémarrage n\'est jamais affiché sur l\'arrivée suivante', async () => {
    await lcClean();
    await fakeSubmit(1500);
    await lcStart();
    await app(() => window.copytrack.session._finish(30));             // 1re arrivée : record, envoi lancé (réponse dans 1,5 s)
    await waitApp(() => !document.getElementById('finish').classList.contains('hidden'));
    assert.match(await app(() => document.getElementById('fin-online').textContent), /Envoi au classement/);
    await app(() => window.copytrack._action('restart'));               // on recommence ; la réponse du 1er envoi arrivera pendant la 2e arrivée
    await app(() => window.copytrack.session._finish(60));              // 2e arrivée : plus lente, pas un record
    await page.waitForTimeout(2300);
    const fin = await app(() => { const el = document.getElementById('fin-online'); return { hidden: el.classList.contains('hidden'), text: el.textContent }; });
    assert.ok(fin.hidden && !/Classement mondial|meilleur temps/i.test(fin.text), `l'écran d'arrivée n'affiche pas le résultat du 1er envoi : ${JSON.stringify(fin)}`);
    // Contrôle : sans redémarrage, le résultat s'affiche bien.
    await app(() => window.copytrack._action('restart'));
    await app(() => window.copytrack.session._finish(25));             // un record : envoyé
    await waitApp(() => /Classement mondial/.test(document.getElementById('fin-online').textContent), null, 6000);
    assert.ok(await app(() => !document.getElementById('fin-online').classList.contains('hidden')), 'le résultat attendu reste visible');
    await lcMenu(); await lcClean();
  });

  await test('refus du serveur pour cause de version (COMPLETE-005) : l\'écran d\'arrivée dit « en cours de mise à jour, réessaie dans quelques minutes » (serveur en retard) ou « recharge la page » (page périmée), sans lire le texte du serveur ; le record reste local', async () => {
    await lcClean();
    const refuse = (serverPhysVer) => app(async (sv) => {
      const { online, OnlineError } = await import('/js/online.js');
      online.submitScore = async () => { const e = new OnlineError('(texte du serveur sans importance)', 'version-mismatch', 422); e.serverPhysVer = sv; throw e; };
    }, serverPhysVer);
    const finishAndRead = async (t) => {
      await lcStart();
      await app((t) => window.copytrack.session._finish(t), t);
      await waitApp(() => /Classement indisponible/.test(document.getElementById('fin-online').textContent), null, 6000);
      return app(() => document.getElementById('fin-online').textContent);
    };
    await refuse(await app(async () => (await import('/js/version.js')).PHYS_VER - 1));
    const behind = await finishAndRead(30);
    assert.match(behind, /en cours de mise à jour, réessaie dans quelques minutes/); assert.doesNotMatch(behind, /Recharge/);
    assert.ok(await app(async () => (await import('/js/storage.js')).getRecord(window.copytrack.session.trackKey)), 'le record reste enregistré sur l\'appareil');
    await lcMenu(); await lcClean();
    await refuse(await app(async () => (await import('/js/version.js')).PHYS_VER + 1));
    const ahead = await finishAndRead(30);
    assert.match(ahead, /Recharge la page/); assert.doesNotMatch(ahead, /quelques minutes/);
    await lcMenu(); await lcClean();
  });

  await test('cycle de vie (TECH-066) : réponse tardive du serveur après avoir quitté la course : le panneau ouvert reste ouvert, la liste n\'est pas reconstruite', async () => {
    await lcClean();
    await fakeSubmit(1500);
    // 1. un panneau de l'accueil ouvert pendant l'attente
    await lcStart();
    await app(() => window.copytrack.session._finish(30));
    await app(() => { const A = window.copytrack; A.showMenu('menu'); A._menuSub('play'); });
    await page.waitForTimeout(2300);
    assert.equal(await app(() => window.copytrack._menuSubOpen), 'play', 'le panneau ouvert n\'est pas refermé par la réponse tardive');
    // 2. une liste affichée : mêmes éléments (défilement et focus conservés)
    await lcClean(); await fakeSubmit(1500);
    await lcStart();
    await app(() => window.copytrack.session._finish(30));
    await app(() => { const A = window.copytrack; A.showMenu('tracks'); });
    await waitApp(() => document.querySelectorAll('#track-list .card').length > 5);
    await app(() => { window.__card = document.querySelector('#track-list .card:not(.daily-card):not(.season-card)'); window.__card.focus(); });
    await page.waitForTimeout(2300);
    assert.ok(await app(() => document.querySelector('#track-list .card:not(.daily-card):not(.season-card)') === window.__card), 'la liste n\'est pas reconstruite si rien n\'a changé');
    // 3. Quand l'écriture de secours a VRAIMENT changé les données (record local absent) : la liste est reconstruite, défilement et focus rendus ; sur l'accueil, le panneau reste ouvert.
    await lcClean();
    const kept = await app(async () => {
      const A = window.copytrack, key = A.builtins[0].key;
      A.showMenu('tracks');
      await new Promise((r) => setTimeout(r, 400));
      const sc = ['tracks', 'track-list'].map((id) => document.getElementById(id)).find((e) => e && e.scrollHeight > e.clientHeight + 100);
      if (!sc) return { noScroll: true };
      sc.scrollTop = 300;
      const cards = [...document.querySelectorAll('#track-list .card')]; cards[6].focus();
      const old = cards[6], top0 = sc.scrollTop;      // (focus() a pu faire défiler jusqu'à la carte : c'est cette position qui doit survivre)
      if (A._ensureLocalRecord(key, 41.5, { inputs: null, splits: [] })) A.refreshProgress();      // record absent : écrit, la liste est reconstruite
      const now = [...document.querySelectorAll('#track-list .card')];
      return { rebuilt: now[6] !== old, top0, top: sc.scrollTop, focusIdx: now.indexOf(document.activeElement) };
    });
    assert.ok(!kept.noScroll, 'la liste des circuits défile (le test ne serait pas probant sinon)');
    assert.equal(kept.rebuilt, true, 'liste reconstruite quand le record écrit change ce qu\'elle affiche');
    assert.ok(kept.top0 > 50 && Math.abs(kept.top - kept.top0) < 3, `défilement conservé (${kept.top0} → ${kept.top})`);
    assert.equal(kept.focusIdx, 6, 'focus conservé');
    await lcMenu(); await lcClean();
  });

  await test('fantôme rival (haut d\'un classement) : affiché sur la piste, suit son enregistrement, étiquette au nom du rival', async () => {
    await app(() => window.copytrack.playBuiltin(0));
    await waitApp(() => window.copytrack.session && window.copytrack.session.state, null, 40000);
    await app(async () => {
      const { GhostRunner } = await import('/js/replay.js');
      const { encodeFloats } = await import('/js/ghostFormat.js');
      const s = window.copytrack.session;
      const g = new GhostRunner(s.track, { bot: true, latK: 0.8, ghost: true });
      while (!g.done && g.k < 120 * 120) g.step();
      const r = g.ghostResult();
      s.setRivals([{ name: 'Rival', time: g.logic.time, ghost: encodeFloats(r.data), veh: r.veh }]);
      s.restart();
    });
    await waitApp(() => window.copytrack.session.state === 'racing', null, 40000);
    await page.waitForTimeout(3500);
    const st = await app(() => { const s = window.copytrack.session, r = s.rivals[0]; return { n: s.rivals.length, visible: r.car.group.visible, dist: r.car.group.position.distanceTo(s.renderPos), label: !!r.label }; });
    assert.equal(st.n, 1); assert.ok(st.label, 'étiquette'); assert.ok(st.visible && st.dist > 2, 'le rival roule devant (distance ' + st.dist.toFixed(1) + ' m)');
    await shot('04b-fantome-rival');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('ressenti de course : coup de FOV au turbo, aspiration derrière une voiture, vibrations graduées ; le réglage « Sensations » à 0 coupe tout', async () => {
    await app(() => { window.copytrack.settings.feel = 1; window.copytrack.playBuiltin(0); });
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    const rumbles = await app(() => { window.__rumble = 0; const i = window.copytrack.input, o = i.rumble.bind(i); i.rumble = (...a) => { window.__rumble++; return o(...a); }; return 0; });
    assert.equal(rumbles, 0);
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500);
    const fov0 = await app(() => window.copytrack.camera.fov);
    await app(() => { window.copytrack.session._feel.punchT = 0; });
    await page.waitForTimeout(120);
    const fov1 = await app(() => window.copytrack.camera.fov);
    assert.ok(fov1 > fov0 + 0.4, `coup de FOV : ${fov0.toFixed(2)} -> ${fov1.toFixed(2)}`);
    // Une voiture 12 m devant, dans l'axe : l'aspiration monte et renforce les lignes de vitesse.
    await app(() => { const s = window.copytrack.session, y = s.phys.yaw, p = s.renderPos; s.remote.set('fantome', { group: { visible: true, position: { x: p.x - Math.sin(y) * 12, z: p.z - Math.cos(y) * 12 } }, update() {}, dispose() {} }); });
    await page.waitForTimeout(600);
    const slip = await app(() => window.copytrack.session._feel.slip);
    assert.ok(slip > 0.15, 'aspiration : ' + slip);
    assert.ok(await app(() => window.__rumble) > 0, 'la manette a reçu des vibrations graduées');
    // Réglage à zéro : l'aspiration retombe, plus de coup de FOV de la part de ce réglage.
    await app(() => { window.copytrack.settings.feel = 0; });
    await page.waitForTimeout(900);
    assert.ok(await app(() => window.copytrack.session._feel.slip) < 0.05, 'plus d\'aspiration à 0 %');
    const before = await app(() => window.__rumble); await page.waitForTimeout(500);
    assert.equal(await app(() => window.__rumble), before, 'plus de vibrations à 0 %');
    await page.keyboard.up('ArrowUp');
    await app(() => { const s = window.copytrack.session; s.remote.delete('fantome'); window.copytrack.settings.feel = 1; });
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : ambiance du circuit (nuit, brume épaisse) appliquée à la scène et gardée dans le code ; prefabs : coller un morceau fourni, enregistrer sa sélection, exporter, supprimer, importer', async () => {
    await app(() => { window.copytrack.settings.editorGuided = null; window.copytrack.openEditor({ name: 'Essai prefabs', code: null, fresh: true }); });
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.openParams, null, 20000);
    // --- ambiance
    const before = await app(() => ({ far: window.copytrack.scenery.theme.fogFar, sun: window.copytrack.scenery.sun.intensity }));   // (l'éditeur éloigne le brouillard de la scène : on lit celui du décor)
    await app(() => window.copytrack.session.openParams());
    await waitApp(() => document.getElementById('pp-sky'));
    await page.evaluate(() => { for (const [id, v] of [['pp-sky', 'night'], ['pp-fog', 'thick'], ['pp-music', 'none']]) { const e = document.getElementById(id); e.value = v; } [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Appliquer').click(); });
    await waitApp(() => window.copytrack.session.track.ambiance.sky === 'night');
    const after = await app(() => ({ far: window.copytrack.scenery.theme.fogFar, sun: window.copytrack.scenery.sun.intensity, am: window.copytrack.session.track.ambiance, code: window.copytrack.session.track.encode() }));
    assert.ok(after.far < before.far * 0.5, `brume : ${before.far} -> ${after.far}`); assert.ok(after.sun < before.sun, `lumière : ${before.sun} -> ${after.sun}`);
    assert.deepEqual(after.am, { sky: 'night', fog: 'thick', music: 'none', weather: '', sunAz: -1, tint: '', gtint: '', fogC: '', cycle: '' });
    assert.ok(await app((c) => { const t = window.copytrack.session.track.constructor.decode(c); return t.ambiance.fog === 'thick'; }, after.code), 'le code relu garde l\'ambiance');
    await shot('22-ambiance-nuit');
    // --- adhérence et vent (paramètres de simulation, E8) : ils changent la course, donc la signature
    const sig0 = await app(() => window.copytrack.session.track.signature());
    await app(() => window.copytrack.session.openParams());
    await waitApp(() => document.getElementById('pp-grip'));
    await page.evaluate(() => { const g = document.getElementById('pp-grip'); g.value = '70'; g.dispatchEvent(new Event('input')); const w = document.getElementById('pp-wind'); w.value = '40'; w.dispatchEvent(new Event('input')); document.getElementById('pp-winddir').value = '90'; [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Appliquer').click(); });
    await waitApp(() => window.copytrack.session.track.grip === 70);
    assert.deepEqual(await app(() => { const t = window.copytrack.session.track; return [t.grip, t.wind, t.windDir]; }), [70, 40, 90]);
    assert.notEqual(await app(() => window.copytrack.session.track.signature()), sig0, 'la signature change');
    await app(() => window.copytrack.session.track.setParams({ grip: 100, wind: 0, windDir: 0 }));
    assert.equal(await app(() => window.copytrack.session.track.signature()), sig0, 'revenue aux valeurs par défaut, la signature aussi');
    // --- conditions (environnements déterministes, E19) : pluie, givre, rafales, graine
    await app(() => window.copytrack.session.openParams());
    await waitApp(() => document.getElementById('pp-rain'));
    const dis = await page.evaluate(() => [document.getElementById('pp-ev').disabled, document.getElementById('pp-es').disabled]);
    assert.deepEqual(dis, [true, true], 'sans pluie : ni variation ni graine');
    await page.evaluate(() => {
      const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input')); };
      set('pp-rain', '60'); set('pp-gust', '30'); document.getElementById('pp-ev').checked = true; document.getElementById('pp-es').value = '33';
      document.getElementById('pp-pm').value = 'arcade'; document.getElementById('pp-vm').checked = true;
      [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Appliquer').click();
    });
    await waitApp(() => window.copytrack.session.track.rain === 60);
    assert.deepEqual(await app(() => { const t = window.copytrack.session.track; return [t.rain, t.frost, t.gust, t.envVary, t.envSeed]; }), [60, 0, 30, true, 33]);
    assert.deepEqual(await app(() => { const t = window.copytrack.session.track; return [t.pm, t.vm]; }), ['arcade', 2], 'profil et véhicules v2 (E20)');
    assert.notEqual(await app(() => window.copytrack.session.track.signature()), sig0, 'les conditions changent la signature');
    await app(() => window.copytrack.session.track.setParams({ rain: 0, gust: 0, envVary: false, envSeed: 0, pm: '', vm: 1 }));
    assert.equal(await app(() => window.copytrack.session.track.signature()), sig0);
    // --- prefabs
    await page.evaluate(() => document.querySelector('#ed-palette [data-sec="prefabs"] .lib-head').click());      // (0.12.0 : section « Morceaux tout faits » de l'outil Pistes)
    await waitApp(() => document.querySelectorAll('#ed-palette [data-pf-starter]').length >= 6);
    const n0 = await app(() => window.copytrack.session.track.tiles.length);
    await page.evaluate(() => document.querySelector('#ed-palette [data-pf-starter="chicane"]').click());
    assert.ok(await app(() => window.copytrack.session.pasting && window.copytrack.session.clip.tiles.length === 4), 'collage armé');
    await app(() => { const s = window.copytrack.session; s.hover = { cx: 5, cz: 5 }; s.doPaste(); s.clearSel(); });
    assert.equal(await app(() => window.copytrack.session.track.tiles.length), n0 + 4, 'quatre pièces posées');
    await app(() => { const s = window.copytrack.session; s.setTool('select'); s.sel = { x0: 5, z0: 2, x1: 8, z1: 9 }; });
    await page.evaluate(() => document.querySelector('#ed-palette [data-pf="save"]').click());
    await waitApp(() => document.getElementById('pf-name'));
    await page.evaluate(() => { document.getElementById('pf-name').value = 'Ma chicane'; [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Enregistrer').click(); });
    await waitApp(() => document.querySelectorAll('#ed-palette .pf-mine').length === 1);
    assert.match(await page.evaluate(() => document.querySelector('#ed-palette .pf-mine').textContent), /Ma chicane/);
    const code = await app(async () => (await import('/js/storage.js')).listPrefabs()[0].code);
    assert.ok(code.startsWith('SHP1:'));
    await shot('23-prefabs');
    await page.evaluate(() => document.querySelector('#ed-palette [data-pf-del]').click());
    await waitApp(() => document.querySelectorAll('#ed-palette .pf-mine').length === 0);
    await page.evaluate(() => document.querySelector('#ed-palette [data-pf="import"]').click());
    await waitApp(() => document.getElementById('pf-code'));
    await page.evaluate(() => { document.getElementById('pf-code').value = 'SHP1:cassé'; [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Importer').click(); });
    assert.match(await page.evaluate(() => document.getElementById('pf-err').textContent), /invalide ou coupé/);
    await page.evaluate((c) => { document.getElementById('pf-code').value = c; [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent.trim() === 'Importer').click(); }, code);
    await waitApp(() => document.querySelectorAll('#ed-palette .pf-mine').length === 1);
    // guidé : la section des morceaux tout faits disparaît
    await app(() => window.copytrack.session.setGuided(true));
    assert.equal(await page.evaluate(() => document.querySelector('#ed-palette [data-sec="prefabs"]').hidden), true, 'mode guidé : pas de prefabs');
    await app(async () => { window.copytrack.session.setGuided(false); const m = await import('/js/storage.js'); for (const p of m.listPrefabs()) m.deletePrefab(p.id); window.copytrack.settings.editorGuided = null; });
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur : groupes et calques (ranger la sélection, nommer, masquer = ni dessiné ni visable, verrouiller), aperçu 3D des pièces perso', async () => {
    await app(() => window.copytrack.openEditor({ code: window.copytrack.builtins[1].track.encode(), name: 'Groupes' }));
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.openGroups, null, 20000);
    await app(() => { const s = window.copytrack.session; s.setTool('select'); s.sel = { x0: -500, z0: -500, x1: 500, z1: 500 }; });
    await click('[data-ed="groups"]');
    await waitApp(() => document.querySelector('.ed-groups [data-a="new"]'));
    await click('.ed-groups [data-a="new"]');
    await waitApp(() => document.querySelectorAll('.ed-gtable tr[data-g]').length === 1);
    const n = await app(() => window.copytrack.session.track.tiles.filter((t) => t.g === 1).length);
    assert.equal(n, await app(() => window.copytrack.session.track.tiles.length), 'toutes les pièces sélectionnées sont dans le groupe 1');
    await page.locator('.ed-gtable tr[data-g="1"] input').fill('Tout');
    await page.locator('.ed-gtable tr[data-g="1"] input').dispatchEvent('change');
    assert.deepEqual(await app(() => window.copytrack.session.track.groupNames()), [[1, 'Tout']]);
    // masquer : le maillage du groupe disparaît et rien n'est plus visable
    await click('.ed-gtable tr[data-g="1"] [data-a="hide"]');
    // (le maillage se reconstruit à l'image suivante : on l'attend, sans quoi le test dépend de la charge de la machine)
    await waitApp(() => { const v = window.copytrack.session.view; const gs = v.group.children.filter((c) => c.userData.g === 1); return gs.length > 0 && gs.every((c) => !c.visible); }, null, 10000);      // calque masqué
    assert.equal(await app(() => window.copytrack.session._selTiles().length), 0, 'un calque masqué ne se sélectionne pas');
    await click('.ed-gtable tr[data-g="1"] [data-a="hide"]');
    await waitApp(() => window.copytrack.session.view.group.children.filter((c) => c.userData.g === 1).every((c) => c.visible), null, 10000);
    await click('.ed-gtable tr[data-g="1"] [data-a="lock"]');
    assert.equal(await app(() => window.copytrack.session._selTiles().length), 0, 'un calque verrouillé ne se sélectionne pas');
    await click('.ed-gtable tr[data-g="1"] [data-a="lock"]');
    await shot('23-groupes');
    // le code garde les groupes ; annuler les retire
    assert.deepEqual(await app(() => { const T = window.copytrack.session.track.constructor; const u = T.decode(window.copytrack.session.track.encode()); return [u.usedGroups(), u.groupNames()]; }), [[1], [[1, 'Tout']]]);
    await app(() => window.copytrack.ui.closeModal());
    await app(() => window.copytrack.session.undo());
    await app(() => window.copytrack.session.undo());
    assert.equal(await app(() => window.copytrack.session.track.usedGroups().length), 0, 'annuler retire le groupe');
    // atelier des pièces perso : aperçu 3D
    await app(() => window.copytrack.session._cdecoDialog(null));
    await waitApp(() => document.querySelector('#modal canvas.cdv3d'));
    await page.waitForTimeout(300);
    await app(() => window.copytrack.ui.closeModal());
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('éditeur de logique : une porte qui s’ouvre au checkpoint (règle créée au clic, groupe caché au départ), essai : la règle s’annonce et la porte s’ouvre', async () => {
    await app(async () => {
      const { scriptTrack } = await import('/js/track.js');
      const t = scriptTrack('Porte', 'start S3 S3 C S3 S3 S3 S3 finish');
      const cp = t.tiles.findIndex((x) => x.t === 'checkpoint');
      t.tiles[cp + 2].g = 2; t.tiles[cp + 3].g = 2; t.setGroupName(2, 'Porte');
      window.copytrack.openEditor({ code: t.encode(), name: 'Porte' });
    });
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.openLogic, null, 20000);
    // (0.12.0 : la logique est un onglet de la fenêtre « Circuit »)
    await click('[data-ed="params"]');
    await waitApp(() => document.querySelector('.pp-tabs [data-ptab="logic"]'));
    await click('.pp-tabs [data-ptab="logic"]');
    await waitApp(() => document.getElementById('lg-new'));
    await click('#lg-new');
    await waitApp(() => document.getElementById('lg-ok'));
    assert.match(await page.evaluate(() => document.querySelector('.ed-lsentence').textContent), /Quand le checkpoint n° 1 est passé : montrer « Porte »/);
    await click('#lg-ok');
    await waitApp(() => document.querySelector('[data-off="2"]'));
    await page.locator('[data-off="2"]').check();
    assert.equal(await page.evaluate(() => document.querySelectorAll('.ed-lissues li').length), 0, 'aucun problème signalé');
    await click('#modal-actions button.primary');
    await waitApp(() => window.copytrack.session.track.lg);
    assert.deepEqual(await app(() => window.copytrack.session.track.lg.off), [2]);
    // essai depuis l'éditeur : la porte est cachée au départ, la règle s'annonce au checkpoint
    await app(() => window.copytrack.session.test());
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session.state === 'racing', null, 40000);
    assert.ok(await app(() => window.copytrack.session.sim.lgc.state.hidden.has(2)), 'porte cachée au départ');
    assert.ok(await app(() => window.copytrack.session.view.group.children.filter((c) => c.userData.g === 2).every((c) => !c.visible)), 'porte invisible');
    await page.keyboard.down('ArrowUp');
    await waitApp(() => !window.copytrack.session.sim.lgc.state.hidden.has(2), null, 20000);
    await page.keyboard.up('ArrowUp');
    await waitApp(() => /⚙ Règle 1 : Quand le checkpoint n° 1 est passé/.test(document.getElementById('flash') ? document.getElementById('flash').textContent : document.body.textContent), null, 5000);
    await page.waitForTimeout(100);
    assert.ok(await app(() => window.copytrack.session.view.group.children.filter((c) => c.userData.g === 2).every((c) => c.visible)), 'la porte apparaît');
    await shot('24-logique-porte');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'editor', null, 20000);
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('communauté : onglet « Cette semaine », circuit de la semaine, difficulté estimée sur chaque carte (serveur simulé)', async () => {
    await app(async () => {
      const { online } = await import('/js/online.js');
      const mk = (i, n, extra = {}) => { const b = window.copytrack.builtins[i]; return { id: `00000000-0000-0000-0000-0000000000${String(i).padStart(2, '0')}`, name: n, decor: b.def.decor, code: b.track.encode(), author_time: 20, pieces: b.track.tiles.length, laps: 1, plays: 10, likes: 3, created_at: '2026-01-01', author: 'x', players: { name: 'Ana' }, description: '', ...extra }; };
      online.listTracks = async () => [mk(0, 'Récent A'), mk(40, 'Récent B')];
      online.trending = async ({ limit } = {}) => (limit === 1 ? [mk(40, 'Star', { week_players: 5 })] : [mk(40, 'Star', { week_players: 5 }), mk(0, 'Autre', { week_players: 3 })]);
      online.myLikes = async () => new Set();
      window.copytrack._comm = null; window.copytrack._featured = null;
    });
    await click('[data-action="community"]');
    await waitApp(() => document.querySelectorAll('#comm-list .card').length === 2);
    await waitApp(() => !document.getElementById('comm-featured').classList.contains('hidden'), null, 10000);
    assert.match(await page.evaluate(() => document.getElementById('comm-featured').textContent), /Circuit de la semaine[\s\S]*Star/);
    await page.evaluate(() => document.querySelector('#comm-tabs [data-sort="trending"]').click());
    await waitApp(() => [...document.querySelectorAll('#comm-list .card h3')].map((h) => h.textContent).join() === 'Star,Autre', null, 10000);
    const txt = await page.evaluate(() => document.getElementById('comm-list').textContent);
    assert.ok(txt.includes('🔥 5 pilotes cette semaine') && txt.includes('🔥 3 pilotes cette semaine'), txt.slice(0, 200));
    const stars = await page.evaluate(() => [...document.querySelectorAll('#comm-list .card .meta.diff')].map((e) => e.textContent.trim()));
    assert.equal(stars.length, 2); assert.ok(stars.every((x) => /^[◆◇]{5} \S/.test(x)), stars.join(' | '));
    await shot('19-communaute-semaine');
    await page.evaluate(() => document.querySelector('#comm-list .card h3').click());           // la carte (hors boutons) ouvre la fiche
    await waitApp(() => !document.getElementById('race-hub').classList.contains('hidden'));
    assert.match(await page.evaluate(() => document.getElementById('hub-sub').textContent), /Communauté/);
    assert.match(await page.evaluate(() => document.getElementById('hub-facts').textContent), /Joué/);
    await click('#race-hub [data-action="hub-back"]');
    await waitApp(() => !document.getElementById('community').classList.contains('hidden'));
    await click('#community [data-action="back"]');
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('profil : les titres (aucun mérité au départ, conditions lisibles) ; garage : collections et exclusifs verrouillés avec leur condition', async () => {
    await app(async () => { const { profile, saveProfile } = await import('/js/profile.js'); const p = profile(); p.owned = {}; p.title = ''; p.collections = {}; p.academy = {}; p.dailyDays = []; saveProfile(); });
    await click('[data-action="tab-unlocks"]');
    await waitApp(() => document.querySelector('#unl-titles select'));
    assert.equal(await page.evaluate(() => document.querySelectorAll('#prof-title option').length), 1, 'seulement « Aucun »');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.title-list li').length), 9);
    assert.ok((await page.evaluate(() => document.querySelector('.title-list').textContent)).includes('Réussir les 6 leçons de l’Académie'));
    await shot('20-profil-titres');
    await click('#profile [data-action="back"]');
    await waitApp(() => window.copytrack.mode === 'menu');
    await app(() => window.copytrack.openGarage());
    await waitApp(() => window.copytrack.mode === 'garage');
    await page.evaluate(() => document.querySelector('#garage-tabs [data-cat="collections"]').click());
    await waitApp(() => document.querySelectorAll('#garage-list .gcard, #garage-list [class*="card"]').length >= 4);
    assert.ok((await page.evaluate(() => document.getElementById('garage-list').textContent)).includes('Néon · 0/4'));
    await page.evaluate(() => document.querySelector('#garage-tabs [data-cat="trail"]').click());
    await waitApp(() => /Terminer 7 défis du jour différents/.test(document.getElementById('garage-list').textContent));
    await page.evaluate(() => { const c = [...document.querySelectorAll('#garage-list > *')].find((e) => e.textContent.includes('Traînée dorée')); c.click(); });
    await waitApp(() => /exclusif/.test(document.getElementById('garage-buy-text').textContent) && document.getElementById('garage-buy-btn').disabled);
    await shot('21-garage-exclusif');
    await app(() => window.copytrack.showMenu('menu'));
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('multijoueur : le menu des salons s\'ouvre sans serveur', async () => {
    await click('#menu-sub-multi [data-action="multi"]');
    await waitApp(() => window.copytrack.ui.modalOpen);
    await shot('11-multijoueur');
    await page.keyboard.press('Escape');
    await app(() => window.copytrack.showMenu('menu'));
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  // 0.16.18 : la politique de sécurité de la page (index.html) laisse passer le WebSocket de la signalisation des salons. Les essais à plusieurs onglets utilisent ?net=local
  // (sans Supabase) et ne l'ouvraient jamais : la politique n'autorisait que https://<projet> et Chrome refusait wss://<projet> ; « Créer une salle » et « Rejoindre » échouaient
  // TOUJOURS (« Connexion au serveur de salons impossible. »). Ici, la vraie SupabaseSignaling sous la vraie politique : aucun refus ; un autre serveur, lui, reste refusé.
  // (Le réseau de l'essai ne joint pas Supabase : on juge la politique, pas la connexion.)
  await test('salons (0.16.18) : la politique de sécurité de la page autorise le WebSocket de la signalisation (wss://<projet Supabase>), et seulement lui', async () => {
    const r = await page.evaluate(async () => {
      const seen = [], urls = [];
      const on = (e) => { if (e.violatedDirective.startsWith('connect-src')) seen.push(e.blockedURI); };
      document.addEventListener('securitypolicyviolation', on);
      const [{ SupabaseSignaling }, { ONLINE }] = await Promise.all([import('/js/net/signaling.js'), import('/js/online.js')]);
      class Spy extends WebSocket { constructor(u) { super(u); urls.push(u); } }
      const sig = new SupabaseSignaling({ code: 'ABC234', selfId: 'essai-csp', WebSocketImpl: Spy });
      const err = await Promise.race([sig.join({ name: 'Essai' }).then(() => null, (e) => e.message), new Promise((res) => setTimeout(() => res('(en attente)'), 2500))]);
      try { sig.leave(); } catch { /* déjà fermée */ }
      const before = seen.length;
      try { const w = new WebSocket('wss://exemple-interdit.invalid/x'); w.onerror = () => {}; } catch { /* refus immédiat */ }
      await new Promise((res) => setTimeout(res, 500));
      document.removeEventListener('securitypolicyviolation', on);
      return { url: urls[0] || '', origin: ONLINE.url, blocked: seen.slice(0, before), control: seen.slice(before), err };
    });
    assert.ok(r.url.startsWith(r.origin.replace(/^https:/, 'wss:') + '/realtime/v1/websocket'), 'la signalisation ouvre bien wss://<projet>/realtime : ' + r.url.slice(0, 80));
    assert.deepEqual(r.blocked, [], 'la politique ne refuse pas la signalisation des salons (erreur de jonction : ' + r.err + ')');
    assert.ok(r.control.some((u) => u.startsWith('wss://exemple-interdit.invalid')), 'un autre serveur reste refusé (la politique est bien active) : ' + JSON.stringify(r.control));
  });

  // TECH-083 (TRANS-09) : les écouteurs du salon sont retirés à la fermeture de sa fenêtre, quelle qu'elle soit (Échap, départ d'une course : closeModal, autre fenêtre).
  await test('multijoueur (TECH-083) : ouvrir puis fermer le salon 10 fois (Échap, fermeture par un départ, fenêtre remplacée) : nombre d\'écouteurs de la salle stable', async () => {
    try {
      await app(() => history.replaceState(null, '', '?net=local'));
      await app(() => window.copytrack.multiMenu());
      await page.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((b) => /Créer une salle/.test(b.textContent)).click());
      await waitApp(() => window.copytrack.room && document.querySelector('.mp-code b'));
      const count = () => app(() => { let n = 0; for (const a of window.copytrack.room._h.values()) n += a.length; return n; });
      const n0 = await count();
      const ways = [
        async () => { await page.keyboard.press('Escape'); await waitApp(() => !window.copytrack.ui.modalOpen); },
        async () => { await app(() => window.copytrack.ui.closeModal()); },                                  // (ce que fait un départ de course)
        async () => { await app(() => window.copytrack.ui.modal({ title: 'Autre', body: 'x' })); await app(() => window.copytrack.ui.closeModal()); },
      ];
      for (let i = 0; i < 10; i++) {
        await ways[i % ways.length]();
        await app(() => window.copytrack.multiLobby(window.copytrack.room));
        await waitApp(() => window.copytrack.ui.modalOpen && document.querySelector('.mp-code b'));
      }
      const n1 = await count();
      assert.equal(n1, n0, `écouteurs de la salle : ${n0} au départ, ${n1} après 10 ouvertures et fermetures`);
      await app(() => window.copytrack.room.emit('members'));                                             // et le salon ouvert se redessine toujours
      assert.ok(await app(() => document.querySelectorAll('.mp-cards .mp-card').length === 1), 'le salon ouvert suit encore la salle');
    } finally {
      await app(() => { if (window.copytrack.room) window.copytrack.room.leave(); window.copytrack.ui.closeModal(); window.copytrack.showMenu('menu'); }).catch(() => {});
    }
  });

  // Deux onglets du même navigateur : vraie liaison WebRTC, signalisation par BroadcastChannel (?net=local). Les temps d'arrivée sont donnés par le test (_finish) : on
  // vérifie le branchement complet (salon, grille, classement en direct, collisions, clôture par l'hôte, points, manche suivante, podium), pas la conduite.
  await test('multijoueur : championnat à deux onglets (grille, avancement, collisions, résultats, manche suivante, podium)', async () => {
    const B = await hook(await ctx.newPage());
    try {
      await app(() => history.replaceState(null, '', '?net=local'));
      await B.goto(`http://127.0.0.1:${PORT}/?net=local`, { waitUntil: 'load' });
      if (await B.locator('#wl-name').isVisible()) { await B.locator('#wl-name').fill('Bea'); await B.locator('#wl-submit').evaluate((el) => el.click()); }
      await B.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 30000 });
      await B.evaluate(() => { window.copytrack.settings.playerName = 'Bea'; });
      await app(() => { window.copytrack.settings.playerName = 'Ana'; });
      const text = (p, sel) => p.evaluate((q) => (document.querySelector(q) || {}).textContent || '', sel);
      const clickBtn = (p, label) => p.evaluate((l) => { const b = [...document.querySelectorAll('#modal-actions button, #mp-cup button')].find((x) => x.textContent.trim() === l); if (!b) throw new Error('bouton introuvable : ' + l); b.click(); }, label);
      // Salle : Ana crée (par l'interface), Bea rejoint avec le code.
      await app(() => window.copytrack.multiMenu());
      await clickBtn(page, 'Créer une salle');
      await waitApp(() => document.querySelector('.mp-code b'));
      const code = (await text(page, '.mp-code b')).trim();
      assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
      await B.evaluate(() => window.copytrack.multiMenu());
      await B.locator('#mp-code').fill(code);
      await clickBtn(B, 'Rejoindre');
      await B.waitForFunction(() => window.copytrack.room && window.copytrack.room.list.some((m) => m.link === 'open'), null, { timeout: 20000 });
      await waitApp(() => window.copytrack.room.list.some((m) => m.link === 'open'), null, 20000);
      await shot('12-salon-championnat');
      // L'hôte choisit le championnat (2 manches, circuits faciles, collisions douces) et lance.
      await page.evaluate(() => { document.querySelector('input[name="mp-mode"][value="cup"]').click(); });
      await page.evaluate(() => { const r = document.querySelector('select[data-k="rounds"]'); r.value = '2'; r.dispatchEvent(new Event('change')); const p = document.querySelector('select[data-k="pool"]'); p.value = 'easy'; p.dispatchEvent(new Event('change')); });
      assert.match(await text(page, '#modal-actions [data-mp="start"]'), /Lancer le championnat/);
      // Règles de la partie : l'hôte les choisit, l'invité les reçoit ; elles s'appliquent au circuit de chacun.
      assert.ok(await page.locator('.mp-rules').count(), 'le bloc des règles est dans le salon de l\'hôte');
      await page.evaluate(() => window.copytrack.room.setRules({ offroad: 1, sameCars: 1 }));
      await B.waitForFunction(() => window.copytrack.room && window.copytrack.room.rules && window.copytrack.room.rules.offroad === 1, null, { timeout: 10000 });
      // (0.13.1) tout le monde « prêt » : sinon le premier clic sur « Lancer » avertit seulement
      await B.evaluate(() => window.copytrack.room.setReady(true)); await app(() => window.copytrack.room.setReady(true));
      await waitApp(() => { const r = window.copytrack.room.readyCount(); return r.ready === r.total; }, null, 10000);
      await clickBtn(page, 'Lancer le championnat');
      await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup, null, 30000);
      await B.waitForFunction(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup, null, { timeout: 30000 });
      const info = (p) => p.evaluate(() => { const s = window.copytrack.session; return { n: s.cup.n, total: s.cup.total, slot: s.cup.slot, count: s.cup.count, collisions: s.cup.collisions, x: s.phys.pos.x, z: s.phys.pos.z, track: s.track.name }; });
      const ia = await info(page), ib = await info(B);
      assert.deepEqual(await Promise.all([page, B].map((p) => p.evaluate(() => window.copytrack.session.track.offroad))), [1, 1], 'la règle de la partie (hors piste) s\'applique chez les deux joueurs');
      assert.deepEqual([ia.n, ia.total, ia.count, ia.collisions], [0, 2, 2, true]); assert.equal(ib.track, ia.track, 'même circuit');
      assert.deepEqual([ia.slot, ib.slot].sort(), [0, 1]);
      assert.ok(Math.hypot(ia.x - ib.x, ia.z - ib.z) >= 5, 'sur la grille, pas superposés');
      assert.ok((await text(page, '#mp-board')).includes('Manche 1/2'), 'tableau de manche');
      // Après le « GO » : chacun voit l'autre, et son avancement circule.
      await waitApp(() => window.copytrack.session.state === 'racing', null, 30000);
      await B.waitForFunction(() => window.copytrack.session.state === 'racing', null, { timeout: 30000 });
      await waitApp(() => [...window.copytrack.session.remote.values()].some((rc) => rc.ready), null, 20000);
      await B.waitForFunction(() => [...window.copytrack.session.remote.values()].some((rc) => rc.ready), null, { timeout: 20000 });
      // Collision douce : on pose la voiture d'Ana sur celle de Bea (immobile) ; elle doit en être repoussée.
      const gap = await page.evaluate(async () => {
        const s = window.copytrack.session, rc = [...s.remote.values()][0];
        s.protectUntil = 0;
        s.phys.pos.x = rc.pos.x + 0.4; s.phys.pos.z = rc.pos.z; s.phys.pos.y = rc.pos.y; s.phys.vel.x = s.phys.vel.y = s.phys.vel.z = 0;
        await new Promise((r) => setTimeout(r, 600));
        return Math.hypot(s.phys.pos.x - rc.pos.x, s.phys.pos.z - rc.pos.z);
      });
      assert.ok(gap > 1.5, 'repoussée de la voiture de Bea : écart ' + gap.toFixed(2) + ' m');
      // Conduite : Bea accélère quelques secondes ; Ana voit son avancement grimper.
      await B.keyboard.down('ArrowUp');
      await page.waitForTimeout(3500);
      await B.keyboard.up('ArrowUp');
      const prog = await page.evaluate(() => { const s = window.copytrack.session, id = [...s.remote.keys()][0]; return s.progOf(id); });
      assert.ok(prog > 0.002 && prog < 0.5, 'avancement de Bea vu par Ana : ' + prog);
      assert.ok((await text(page, '#mp-board')).includes('Bea'), 'classement en direct');
      await shot('13-manche-en-direct');
      // TECH-046 : coupure de la SIGNALISATION seule (3 s) chez Bea : la vraie liaison WebRTC reste ouverte des deux côtés (même connexion), sa voiture
      // n'est pas figée chez Ana (ses paquets continuent d'arriver), personne n'est « absent » ; Bea retrouve sa signalisation seule.
      const beaId = await B.evaluate(() => window.copytrack.room.selfId);
      await app((id) => { const r = window.copytrack.room; window.__beaPc = r.mesh.links.get(id).pc; window.__snaps = 0; r.on('snapshot', (from) => { if (from === id) window.__snaps++; }); }, beaId);
      await B.evaluate(() => window.copytrack.room.signaling.simulateCut(3000));
      assert.equal(await B.evaluate(() => window.copytrack.room.reconnecting && !window.copytrack.room.closed), true, 'Bea se sait sans signalisation');
      const s0 = await app(() => window.__snaps);
      await page.waitForTimeout(1500);
      const during = await app((id) => ({ snaps: window.__snaps, link: (window.copytrack.room.members.get(id) || {}).link, samePc: window.copytrack.room.mesh.links.get(id) && window.copytrack.room.mesh.links.get(id).pc === window.__beaPc }), beaId);
      assert.ok(during.snaps > s0 + 5, `la voiture de Bea n'est pas figée pendant la coupure de signalisation (${during.snaps - s0} paquets en 1,5 s)`);
      assert.equal(during.link, 'open', 'chez Ana, la liaison avec Bea reste ouverte'); assert.equal(during.samePc, true, 'même connexion WebRTC');
      assert.equal(await B.evaluate(() => window.copytrack.room.reconnecting && window.copytrack.room.list.every((m) => m.self || m.link === 'open')), true, 'chez Bea aussi, pendant la coupure');
      await B.waitForFunction(() => !window.copytrack.room.reconnecting, null, { timeout: 30000 });
      assert.equal(await app((id) => window.copytrack.room.mesh.links.get(id).pc === window.__beaPc && window.copytrack.room.members.get(id).link === 'open', beaId), true, 'signalisation retrouvée, liaison jamais refaite');
      // Reconnexion (E16) : VRAIE coupure de 3 s chez Bea (signalisation ET connexions WebRTC fermées) ; sa place est gardée, elle revient seule, les liaisons
      // se refont, la manche continue.
      await B.evaluate(() => { const r = window.copytrack.room; r.signaling.simulateCut(3000); for (const l of r.mesh.links.values()) { try { l.pc.close(); } catch { /* déjà fermée */ } } });
      await waitApp((id) => (window.copytrack.room.members.get(id) || {}).link === 'away', beaId, 10000);
      assert.equal(await B.evaluate(() => window.copytrack.room.reconnecting && !window.copytrack.room.closed), true, 'Bea se sait coupée, la salle reste ouverte chez elle');
      assert.equal(await B.evaluate(() => window.copytrack.session && window.copytrack.session.state), 'racing', 'sa course continue');
      await waitApp((id) => (window.copytrack.room.members.get(id) || {}).link === 'open', beaId, 30000);
      await B.waitForFunction(() => !window.copytrack.room.reconnecting && window.copytrack.room.list.some((m) => !m.self && m.link === 'open'), null, { timeout: 30000 });
      assert.equal(await page.evaluate(() => window.copytrack.room.cupState.roster.length), 2, 'Bea est toujours sur la grille');
      // Arrivées : Bea 30,0 s puis Ana 30,5 s ; l'hôte clôt la manche, les points s'affichent chez les deux.
      await B.evaluate(() => window.copytrack.session._finish(30.0));
      await page.evaluate(() => window.copytrack.session._finish(30.5));
      await waitApp(() => document.getElementById('mp-cup'), null, 15000);
      await B.waitForFunction(() => document.getElementById('mp-cup'), null, { timeout: 15000 });
      const panel = await text(page, '#mp-cup');
      assert.ok(panel.includes('Manche 1/2') && panel.includes('+10') && panel.includes('+8'), 'points de la manche : ' + panel.replace(/\s+/g, ' '));
      assert.ok(panel.indexOf('Bea') < panel.indexOf('Ana'), 'Bea (30,0 s) devant Ana (30,5 s)');
      assert.ok(/Manche suivante.* dans \d+ s/.test(panel));
      await shot('14-resultats-manche');
      // Manche suivante : départ automatique, la grille suit le classement (Bea devant).
      await waitApp(() => window.copytrack.session && window.copytrack.session.cup && window.copytrack.session.cup.n === 1, null, 30000);
      await B.waitForFunction(() => window.copytrack.session && window.copytrack.session.cup && window.copytrack.session.cup.n === 1, null, { timeout: 30000 });
      assert.equal((await info(B)).slot, 0, 'la meilleure de la manche 1 part devant');
      assert.ok(!(await page.evaluate(() => !!document.getElementById('mp-cup'))), 'le panneau disparaît au départ');
      await waitApp(() => window.copytrack.session.state === 'racing', null, 30000);
      await B.waitForFunction(() => window.copytrack.session.state === 'racing', null, { timeout: 30000 });
      await B.evaluate(() => window.copytrack.session._finish(31.0));
      await page.evaluate(() => window.copytrack.session._finish(32.0));
      await waitApp(() => (document.getElementById('mp-cup') || {}).textContent && document.getElementById('mp-cup').textContent.includes('Championnat terminé'), null, 15000);
      const fin = await text(page, '#mp-cup');
      assert.ok(fin.includes('20 pts') && fin.includes('16 pts'), 'classement final : ' + fin.replace(/\s+/g, ' '));
      assert.ok(fin.indexOf('Bea') < fin.indexOf('Ana') && fin.includes('🥇'));
      await shot('15-podium');
      await clickBtn(page, 'Retour au salon');
      await waitApp(() => window.copytrack.mode === 'menu' && window.copytrack.ui.modalOpen);
    } finally {
      await app(() => { if (window.copytrack.room) window.copytrack.room.leave(); window.copytrack.ui.closeModal(); window.copytrack.showMenu('menu'); }).catch(() => {});
      await B.close();
    }
  });

  await test('multijoueur (0.13.1) : lien d\'invitation, voiture annoncée, prêt, course à départ commun (vraies voitures), arrivée, revanche demandée puis lancée', async () => {
    const B = await hook(await ctx.newPage());
    try {
      await app(() => history.replaceState(null, '', '?net=local'));
      await app(() => window.copytrack.multiMenu());
      await page.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((b) => /Créer une salle/.test(b.textContent)).click());
      await waitApp(() => document.querySelector('.mp-code b'));
      const code = (await page.evaluate(() => document.querySelector('.mp-code b').textContent)).trim();
      assert.match(await app(() => window.copytrack.inviteLink(window.copytrack.room)), new RegExp('#salle=' + code + '$'));
      await B.goto(`http://127.0.0.1:${PORT}/?net=local#salle=${code}`, { waitUntil: 'load' });
      if (await B.locator('#wl-name').isVisible()) { await B.locator('#wl-name').fill('Bea'); await B.locator('#wl-submit').evaluate((el) => el.click()); }
      await B.waitForFunction(() => window.copytrack && window.copytrack.room && window.copytrack.room.list.some((m) => !m.self && m.link === 'open'), null, { timeout: 30000 });
      await waitApp(() => window.copytrack.room.list.some((m) => !m.self && m.link === 'open' && m.car && /^#[0-9a-f]{6}$/i.test(m.car.color)), null, 20000);
      assert.equal(await page.locator('.mp-cards .mp-card').count(), 2, 'deux cartes de joueur');
      // mode Course (par défaut), circuit intégré ; l'invité voit le mode et le circuit
      await page.evaluate(() => { const r = document.querySelector('input[name="mp-mode"][value="race"]'); r.click(); const s = document.querySelector('.mp-track select'); s.value = s.options[1].value; s.dispatchEvent(new Event('change')); });
      await B.waitForFunction(() => /Course/.test(document.querySelector('.mp-mode').textContent) && /Circuit/.test(document.querySelector('.mp-track').textContent), null, { timeout: 10000 });
      // prêt : l'invité se déclare, l'hôte non ; premier clic sur « Lancer » = avertissement, second = départ
      await B.evaluate(() => document.querySelector('#modal-actions [data-mp="ready"]').click());
      await waitApp(() => /1 \/ 2 prêt/.test(document.querySelector('.mp-readyline').textContent), null, 10000);
      await page.evaluate(() => document.querySelector('#modal-actions [data-mp="start"]').click());
      assert.match(await page.evaluate(() => document.querySelector('.mp-lobby .mp-err').textContent), /pas prêt/);
      await page.evaluate(() => document.querySelector('#modal-actions [data-mp="start"]').click());
      await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup && window.copytrack.session.cup.total === 1, null, 30000);
      await B.waitForFunction(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup, null, { timeout: 30000 });
      await waitApp(() => window.copytrack.session.state === 'racing' && [...window.copytrack.session.remote.values()].some((rc) => rc.ready), null, 30000);
      assert.equal(await app(() => [...window.copytrack.session.remote.values()][0].opaque), true, 'la voiture de Bea est une vraie voiture à son apparence');
      // arrivée : course terminée, sans classement par points ; Bea demande la revanche, Ana la voit puis la lance
      await B.evaluate(() => window.copytrack.session._finish(30.0));
      await app(() => window.copytrack.session._finish(31.5));
      await waitApp(() => /Course terminée/.test((document.getElementById('mp-cup') || {}).textContent || ''), null, 20000);
      await B.waitForFunction(() => /Course terminée/.test((document.getElementById('mp-cup') || {}).textContent || ''), null, { timeout: 20000 });
      await B.evaluate(() => document.querySelector('#mp-cup [data-act="want"]').click());
      await waitApp(() => /Revanche demandée : 1 \/ 2/.test(document.getElementById('mp-cup').textContent), null, 10000);
      await page.evaluate(() => document.querySelector('#mp-cup [data-act="rematch"]').click());
      await waitApp(() => window.copytrack.session && window.copytrack.session.cup && window.copytrack.session.state !== 'finished' && !document.getElementById('mp-cup'), null, 20000);
      await B.waitForFunction(() => window.copytrack.session && window.copytrack.session.cup && window.copytrack.session.state !== 'finished' && !document.getElementById('mp-cup'), null, { timeout: 20000 });
    } finally {
      await app(() => { if (window.copytrack.room) window.copytrack.room.leave(); window.copytrack.ui.closeModal(); if (window.copytrack.mode === 'race') window.copytrack.quitRace(); window.copytrack.showMenu('menu'); }).catch(() => {});
      await B.close();
    }
  });

  // Phase 18 (TECH-089 b, d ; TECH-009, TECH-043) : deux onglets, vrai WebRTC. Pendant le décompte, chacun voit l'autre sur la grille ; un circuit plus long à charger que le
  // délai de départ donne quand même un décompte ; revenu au salon, un joueur disparaît de la piste de l'autre.
  await test('multijoueur (TECH-089 b, d ; TECH-043) : grille visible pendant le décompte ; départ avec décompte après un chargement trop long ; retour au salon : la voiture disparaît', async () => {
    const B = await hook(await ctx.newPage());
    try {
      await app(() => history.replaceState(null, '', '?net=local'));
      await app(() => window.copytrack.multiMenu());
      await page.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((b) => /Créer une salle/.test(b.textContent)).click());
      await waitApp(() => document.querySelector('.mp-code b'));
      const code = (await page.evaluate(() => document.querySelector('.mp-code b').textContent)).trim();
      await B.goto(`http://127.0.0.1:${PORT}/?net=local#salle=${code}`, { waitUntil: 'load' });
      if (await B.locator('#wl-name').isVisible()) { await B.locator('#wl-name').fill('Bea'); await B.locator('#wl-submit').evaluate((el) => el.click()); }
      await B.waitForFunction(() => window.copytrack && window.copytrack.room && window.copytrack.room.list.some((m) => !m.self && m.link === 'open'), null, { timeout: 30000 });
      await waitApp(() => window.copytrack.room.list.some((m) => !m.self && m.link === 'open'), null, 20000);
      // « Course » (départ commun, 4 s de délai) sur un circuit intégré
      await page.evaluate(() => { document.querySelector('input[name="mp-mode"][value="race"]').click(); const s = document.querySelector('.mp-track select'); s.value = s.options[1].value; s.dispatchEvent(new Event('change')); });
      await B.evaluate(() => window.copytrack.room.setReady(true)); await app(() => window.copytrack.room.setReady(true));
      await waitApp(() => { const r = window.copytrack.room.readyCount(); return r.ready === r.total; }, null, 10000);
      // (b) chaque onglet note lui-même, toutes les 20 ms (heure Date.now, commune aux onglets) : son décompte (début, GO, durée, images dessinées), les voitures reçues
      // et prêtes, et le PREMIER instant où il voit l'autre (en décompte ou déjà en course) ; un échec dit pourquoi.
      const watchCountdown = (p) => p.evaluate(() => {
        const c = window.__cd = { seen: null, cdFrom: null, go: null, ms: 0, frames: 0, remotes: 0, ready: 0 }; let f0 = 0;
        const iv = setInterval(() => {
          const A = window.copytrack, s = A.session, now = Date.now();
          if (!s || !s.cup) return;
          const rs = [...s.remote.values()];
          if (s.state === 'countdown') {
            const f = A.renderer.info.render.frame;
            if (c.cdFrom == null) { c.cdFrom = now; f0 = f; }
            c.ms = now - c.cdFrom; c.frames = f - f0; c.remotes = rs.length; c.ready = Math.max(c.ready, rs.filter((rc) => rc.ready).length);
          } else if (c.cdFrom == null) return;          // (pas encore la course de ce test)
          else if (c.go == null) c.go = now;
          if (c.seen == null && rs.some((rc) => rc.group.visible)) c.seen = now;
          if ((c.seen != null && c.go != null) || now - (c.cdFrom || now) > 40000) clearInterval(iv);
        }, 20);
      });
      await watchCountdown(page); await watchCountdown(B);
      await page.evaluate(() => document.querySelector('#modal-actions [data-mp="start"]').click());
      // (b) pendant le décompte (avant le GO), la voiture de l'autre est déjà sur la grille, des deux côtés
      // (0.31.4 : condition relevée dans la page toutes les 20 ms et non à chaque image : l'onglet de Bea, en arrière-plan sur une CI chargée, dessine peu d'images et le
      // décompte ne dure que 3 s ; l'attente pouvait ne jamais regarder pendant le décompte)
      // Chacun voit l'autre AVANT le dernier GO des deux : tant que l'un est en décompte, sa voiture (envoyée pendant le décompte, TECH-089 b) est sur la grille de l'autre.
      // (Les deux décomptes ne se recouvrent pas toujours : sur une machine lente, la première image de Bea, qui compile les shaders, la bloque plusieurs secondes et
      // son décompte recommence à 3 s, TECH-089 d ; Ana est alors déjà en course quand Bea arrive sur la grille.) Sans l'envoi pendant le décompte, celui dont le GO est
      // le plus tardif resterait invisible jusqu'à ce GO : l'assertion échoue.
      const cdDone = (p) => p.waitForFunction(() => window.__cd && window.__cd.seen != null && window.__cd.go != null, null, { timeout: 40000, polling: 50 }).then(() => p.evaluate(() => window.__cd), () => p.evaluate(() => window.__cd));
      const [a, b] = await Promise.all([cdDone(page), cdDone(B)]);
      const lastGo = Math.max(a.go || Infinity, b.go || Infinity);
      assert.ok(a.cdFrom != null && b.cdFrom != null, `chacun a un décompte (Ana : ${JSON.stringify(a)}, Bea : ${JSON.stringify(b)})`);
      assert.ok(a.seen != null && b.seen != null && a.seen <= lastGo && b.seen <= lastGo, `avant le dernier GO, chacun voit l'autre sur la grille (Ana : ${JSON.stringify(a)}, Bea : ${JSON.stringify(b)})`);
      await waitApp(() => window.copytrack.session.state === 'racing', null, 20000);
      await B.waitForFunction(() => window.copytrack.session.state === 'racing', null, { timeout: 20000 });
      await B.evaluate(() => window.copytrack.session._finish(30.0));
      await app(() => window.copytrack.session._finish(31.5));
      await waitApp(() => /Course terminée/.test((document.getElementById('mp-cup') || {}).textContent || ''), null, 20000);
      await B.waitForFunction(() => /Course terminée/.test((document.getElementById('mp-cup') || {}).textContent || ''), null, { timeout: 20000 });
      // (d) revanche : chez Bea, le circuit met 6 s à « charger » (plus que les 4 s du délai de départ) : elle a quand même un décompte (3, 2, 1, GO)
      await B.evaluate(() => { const A = window.copytrack, orig = A._resolveMultiTrack; A._resolveMultiTrack = async function (...args) { await new Promise((r) => setTimeout(r, 6000)); return orig.apply(this, args); }; });
      const e0 = await B.evaluate(() => window.copytrack.room.epoch);
      await B.evaluate(() => document.querySelector('#mp-cup [data-act="want"]').click());
      await waitApp(() => /Revanche demandée : 1 \/ 2/.test(document.getElementById('mp-cup').textContent), null, 10000);
      await page.evaluate(() => document.querySelector('#mp-cup [data-act="rematch"]').click());
      await B.waitForFunction((e) => window.copytrack.room.epoch > e && window.copytrack.session && window.copytrack.session.multi && window.copytrack.session.multi.epoch > e, e0, { timeout: 20000 });
      const st = await B.evaluate(() => ({ state: window.copytrack.session.state, left: window.copytrack.session.multi.startLocal - performance.now() }));
      assert.ok(st.left < 0, 'précondition : le départ prévu est déjà passé quand la course de Bea est prête (' + Math.round(st.left) + ' ms)');
      assert.equal(st.state, 'countdown', 'chargement trop long : la course commence par un décompte, pas par un GO immédiat');
      await B.waitForTimeout(1500);
      assert.equal(await B.evaluate(() => window.copytrack.session.state), 'countdown', 'le décompte dure (3, 2, 1)');
      await B.waitForFunction(() => window.copytrack.session.state === 'racing', null, { timeout: 10000 });
      // TECH-043 : Bea revient au salon : chez Ana, sa voiture disparaît de la piste
      await waitApp(() => window.copytrack.session && [...window.copytrack.session.remote.values()].some((rc) => rc.group.visible), null, 20000);
      await B.evaluate(() => window.copytrack._leaveRaceToLobby(window.copytrack.room));
      await waitApp(() => window.copytrack.session && ![...window.copytrack.session.remote.values()].some((rc) => rc.group.visible), null, 5000);
      await waitApp(() => window.copytrack.session.remote.size === 0, null, 10000);
    } finally {
      await app(() => { if (window.copytrack.room) window.copytrack.room.leave(); window.copytrack.ui.closeModal(); if (window.copytrack.mode === 'race') window.copytrack.quitRace(); window.copytrack.showMenu('menu'); }).catch(() => {});
      await B.close();
    }
  });

  // Phase 16 (NET_VER 5) : TROIS onglets, vrai WebRTC, signalisation locale. TECH-008 : le choix d'un circuit ne lance jamais personne (après un retour au salon,
  // après « Arrêter le championnat », après une course unique) ; GAME-008 : un arrivant pendant une « Course » voit le circuit et « manche en cours ».
  await test('multijoueur (TECH-008, GAME-008) : trois onglets : choisir un circuit ne lance personne ; un arrivant pendant une « Course » voit le circuit et la manche en cours', async () => {
    const B = await hook(await ctx.newPage());
    let C = null;
    const join = async (p, name, code) => {
      await p.goto(`http://127.0.0.1:${PORT}/?net=local#salle=${code}`, { waitUntil: 'load' });
      if (await p.locator('#wl-name').isVisible()) { await p.locator('#wl-name').fill(name); await p.locator('#wl-submit').evaluate((el) => el.click()); }
      await p.waitForFunction(() => window.copytrack && window.copytrack.room && window.copytrack.room.list.some((m) => !m.self && m.link === 'open'), null, { timeout: 30000 });
    };
    const mode = (p) => p.evaluate(() => [window.copytrack.mode, window.copytrack.room.state]);
    const builtin = (i) => app((k) => ({ id: window.copytrack.builtins[k].key, name: window.copytrack.builtins[k].def.name }), i);
    const toLobby = (p) => p.evaluate(() => { const A = window.copytrack; if (A.mode === 'race') A._leaveRaceToLobby(A.room); });
    try {
      await app(() => history.replaceState(null, '', '?net=local'));
      await app(() => window.copytrack.multiMenu());
      await page.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((b) => /Créer une salle/.test(b.textContent)).click());
      await waitApp(() => document.querySelector('.mp-code b'));
      const code = (await page.evaluate(() => document.querySelector('.mp-code b').textContent)).trim();
      await join(B, 'Bea', code);
      await waitApp(() => window.copytrack.room.list.some((m) => !m.self && m.link === 'open'), null, 20000);
      const [t0, t1, t2] = [await builtin(0), await builtin(1), await builtin(2)];
      // 1. Course libre, puis tout le monde revient au salon ; l'hôte change deux fois de circuit.
      await app((t) => { const r = window.copytrack.room; r.setMode('free'); r.selectTrack(t); r.start(); }, t0);
      await B.waitForFunction(() => window.copytrack.mode === 'race', null, { timeout: 30000 });
      await waitApp(() => window.copytrack.mode === 'race', null, 30000);
      await toLobby(B); await toLobby(page);
      await B.waitForFunction(() => window.copytrack.mode === 'menu' && window.copytrack.room.state === 'lobby', null, { timeout: 15000 });
      await app((t) => window.copytrack.room.selectTrack(t), t1);
      await app((t) => window.copytrack.room.selectTrack(t), t2);
      await page.waitForTimeout(3000);
      assert.deepEqual(await mode(B), ['menu', 'lobby'], 'après un retour au salon, choisir un circuit ne lance pas l\'invitée');
      assert.equal(await B.evaluate(() => (window.copytrack.room.track || {}).name), t2.name, 'elle voit le circuit choisi');
      // 2. Championnat arrêté, puis l'hôte choisit un circuit.
      await app((ts) => window.copytrack.room.startCup({ rounds: ts }), [t0, t1]);
      await B.waitForFunction(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup, null, { timeout: 30000 });
      await app(() => window.copytrack.room.stopCup());
      await B.waitForFunction(() => window.copytrack.mode === 'menu' && !window.copytrack.room.cup, null, { timeout: 15000 });
      await toLobby(page);
      await app((t) => window.copytrack.room.selectTrack(t), t0);
      await page.waitForTimeout(3000);
      assert.deepEqual(await mode(B), ['menu', 'lobby'], 'après « Arrêter le championnat », choisir un circuit ne lance pas l\'invitée');
      // 3. « Course » (une manche) ; une troisième joueuse arrive pendant la course.
      await app((t) => { const r = window.copytrack.room; r.setMode('race'); r.startCup({ rounds: [t] }); }, t1);
      await B.waitForFunction(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup, null, { timeout: 30000 });
      await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.cup, null, 30000);
      C = await hook(await ctx.newPage());
      await join(C, 'Cyd', code);
      await C.waitForFunction(() => document.querySelector('.mp-lobby') && /Manche en cours : tu joueras la suivante\./.test(document.querySelector('.mp-lobby').textContent), null, { timeout: 20000 });
      const lobbyC = await C.evaluate(() => document.querySelector('.mp-lobby').textContent);
      assert.ok(lobbyC.includes(t1.name), 'l\'arrivante voit le circuit de la course en cours : ' + lobbyC.replace(/\s+/g, ' ').slice(0, 300));
      assert.deepEqual(await mode(C), ['menu', 'lobby'], 'elle n\'est pas lancée dans une course commencée');
      await shot('16-arrivant-course-en-cours');
      // Fin de la course (Bea puis Ana), retour au salon ; l'hôte choisit un autre circuit : personne n'est lancé.
      await B.evaluate(() => window.copytrack.session._finish(30.0));
      await app(() => window.copytrack.session._finish(31.0));
      await waitApp(() => /Course terminée/.test((document.getElementById('mp-cup') || {}).textContent || ''), null, 20000);
      // (0.31.4) chaque onglet attend SON bouton « retour au salon » avant le clic : sur la CI lente, le panneau de résultats de Bea arrivait après celui d'Ana et le clic
      // ne trouvait rien (Bea restait en course, attente expirée).
      for (const p of [B, page]) { await p.waitForFunction(() => document.querySelector('#mp-cup [data-act="lobby"]'), null, { timeout: 20000 }); await p.evaluate(() => document.querySelector('#mp-cup [data-act="lobby"]').click()); }
      await B.waitForFunction(() => window.copytrack.mode === 'menu', null, { timeout: 15000 });
      await waitApp(() => window.copytrack.mode === 'menu', null, 15000);
      assert.ok((await C.evaluate(() => document.querySelector('.mp-lobby') ? document.querySelector('.mp-lobby').textContent : '')).includes(t1.name), 'après la course, l\'arrivante voit toujours le circuit');
      await app((t) => window.copytrack.room.selectTrack(t), t2);
      await page.waitForTimeout(3000);
      assert.deepEqual(await mode(B), ['menu', 'lobby'], 'après une course unique terminée, choisir un circuit ne lance pas Bea');
      assert.deepEqual(await mode(C), ['menu', 'lobby'], 'ni l\'arrivante');
    } finally {
      await app(() => { if (window.copytrack.room) window.copytrack.room.leave(); window.copytrack.ui.closeModal(); if (window.copytrack.mode === 'race') window.copytrack.quitRace(); window.copytrack.showMenu('menu'); }).catch(() => {});
      await B.close(); if (C) await C.close();
    }
  });

  // Phase 17 (TECH-010, TECH-040) : trois onglets, vrai WebRTC et vrai Web Crypto, signalisation locale. L'hôte « recharge » sa page : pendant son absence l'invitée fait
  // l'intérim ; un imposteur qui prend l'identifiant de l'hôte sans son secret n'obtient ni liaison ni rôle ; l'hôte revient avec son secret et reprend la main.
  await test('multijoueur (TECH-010, TECH-040) : l\'hôte recharge sa page : l\'invitée fait l\'intérim ; un imposteur qui prend son identifiant est refusé ; revenu avec son secret, l\'hôte reprend la main', async () => {
    const A = await hook(await ctx.newPage()), B = await hook(await ctx.newPage());
    // (diagnostic) heure à laquelle la page d'Ana relit la mémoire de sa place (au moment de rejoindre) : un échec dit si le temps est passé au chargement ou après
    await A.addInitScript(() => { const get = window.Storage.prototype.getItem; window.Storage.prototype.getItem = function (k) { if (k === 'copytrack.mp.resume' && !window.__resumeReadAt) window.__resumeReadAt = Date.now(); return get.call(this, k); }; });
    let C = null;
    // (0.31.4) Trois instances du jeu sur une machine : en CI (peu de cœurs), le rendu logiciel de l'onglet principal et de Bea affamait le rechargement d'Ana (relecture
    // de sa place 29 s après, reproduit sur un seul cœur) : le réglage de qualité (partagé par les onglets) passe à la plus basse le temps du test, comme dans les autres
    // tests à plusieurs onglets. (Un vrai joueur recharge un seul onglet.) L'onglet principal n'est PAS gelé (Page.setWebLifecycleState) : dégelé, il dessinait ensuite
    // moins d'images et ralentissait les tests suivants.
    const q0 = await app(() => { const A = window.copytrack, q = A.settings.quality; A.settings.quality = 'ultrapotato'; A.saveSettings(); A._applyQuality(); return q; });
    const url = (code = '') => `http://127.0.0.1:${PORT}/?net=local${code ? '#salle=' + code : ''}`;
    const named = async (p, name) => { if (await p.locator('#wl-name').isVisible()) { await p.locator('#wl-name').fill(name); await p.locator('#wl-submit').evaluate((el) => el.click()); } };
    const wait = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms });
    try {
      await A.goto(url(), { waitUntil: 'load' }); await named(A, 'Ana');
      await wait(A, () => window.copytrack && window.copytrack.mode === 'menu');
      await A.evaluate(() => { window.copytrack.settings.telemetry = false; window.copytrack.saveSettings(); window.copytrack.quality.apply('ultrapotato'); window.copytrack.multiMenu(); });
      await A.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((b) => /Créer une salle/.test(b.textContent)).click());
      await wait(A, () => document.querySelector('.mp-code b'));
      const code = (await A.evaluate(() => document.querySelector('.mp-code b').textContent)).trim();
      await B.goto(url(code), { waitUntil: 'load' }); await named(B, 'Bea');
      await wait(B, () => window.copytrack && window.copytrack.quality); await B.evaluate(() => window.copytrack.quality.apply('ultrapotato'));
      await wait(B, () => window.copytrack && window.copytrack.room && window.copytrack.room.list.some((m) => !m.self && m.link === 'open'));
      await wait(A, () => window.copytrack.room.list.some((m) => !m.self && m.link === 'open'));
      const aId = await A.evaluate(() => window.copytrack.room.selfId), commit = await A.evaluate(() => window.copytrack.room.ident.commit);
      assert.match(commit, /^[A-Za-z0-9_-]{43}$/, 'l\'engagement (empreinte SHA-256 de la clé publique) est dans la présence');
      assert.equal(await B.evaluate(() => window.copytrack.room.hostId), aId, 'Ana est l\'hôte pour Bea');
      assert.equal(await B.evaluate((id) => window.copytrack.room.members.get(id).commit, aId), commit, 'Bea a vu Ana prouver son identité (même engagement)');
      // Le secret n'est ni dans la présence, ni dans le DOM, ni dans la console : seul l'engagement est publié.
      const secret = await A.evaluate(() => JSON.parse(sessionStorage.getItem('copytrack.mp.resume')).key.jwk.d);
      assert.ok(secret && secret.length > 40, 'le secret de reprise est gardé dans l\'onglet');
      assert.equal(await A.evaluate((d) => document.documentElement.outerHTML.includes(d) || JSON.stringify(window.copytrack.room.meta).includes(d) || JSON.stringify(window.copytrack.room.resumeInfo().key.pub).includes(d), secret), false, 'ni dans le DOM ni dans la présence');
      assert.equal(await B.evaluate((d) => JSON.stringify([...window.copytrack.room.members.values()].map((m) => ({ ...m, outbox: undefined, sentLog: undefined, inbox: undefined }))).includes(d), secret), false, 'Bea n\'a jamais reçu le secret');
      assert.equal(errors.some((e) => e.includes(secret)), false, 'le secret n\'est dans aucun message de la console');
      // La mémoire de la place se renouvelle tant que la salle est ouverte (un salon calme n'émet aucun événement).
      // (la page de l'imposteur est prête AVANT d'attendre le renouvellement : la charger ensuite vieillissait d'autant la mémoire d'Ana avant son départ)
      C = await hook(await ctx.newPage());
      await C.goto(`http://127.0.0.1:${PORT}/legal.html?net=local`, { waitUntil: 'load' });
      await C.evaluate(async () => { await import('/js/net/room.js'); });
      const at1 = await A.evaluate(() => JSON.parse(sessionStorage.getItem('copytrack.mp.resume')).at);
      // (on attend le renouvellement lui-même, puis Ana part aussitôt : la place n'est gardée que RESUME_MS = 20 s après la dernière mise à jour ; partir jusqu'à 5 s après
      // elle laissait trop peu de marge pour la suite sur une machine lente : en CI, Ana revenait après expiration, avec un nouvel identifiant)
      await A.waitForFunction((t) => JSON.parse(sessionStorage.getItem('copytrack.mp.resume')).at > t, at1, { timeout: 8000, polling: 50 })
        .catch(() => { throw new Error('la mémoire de la place n\'est pas renouvelée en 8 s'); });
      // (0.31.4) La page de l'imposteur est chargée AVANT le départ d'Ana (plus haut), et il tente sa chance pendant que Bea prend l'intérim : sur la CI (machine ~2 fois plus lente),
      // intérim PUIS imposteur PUIS retour d'Ana dépassaient les 20 s de la place gardée (mémoire âgée de 19,5 s au retour) et Ana revenait avec un nouvel identifiant.
      // (page LÉGÈRE : seul le module de salle sert à l'imposteur ; une 3e instance complète du jeu, rendu logiciel compris, ralentissait sur la CI le rechargement
      // d'Ana au point de dépasser les 20 s de sa place)
      // L'onglet d'Ana se ferme (page voisine du même site : sessionStorage gardé, aucune salle, aucun « au revoir »).
      // (Bea note l'heure à laquelle elle RENDRAIT la place d'Ana : absence de plus de 20 s vue par elle)
      await B.evaluate(() => { window.__left = {}; window.copytrack.room.on('left', (id) => { window.__left[id] = Date.now(); }); });
      const t0 = Date.now();
      await A.goto(`http://127.0.0.1:${PORT}/legal.html`, { waitUntil: 'load' });
      // Un imposteur prend l'identifiant d'Ana, sans son secret, dès son départ.
      await C.evaluate(async ({ c, id }) => {
        const { Room, defaultSignaling } = await import('/js/net/room.js');
        window.__imp = await Room.join(c, { name: 'Mallory', selfId: id, makeSignaling: (o) => defaultSignaling(o, null) });
      }, { c: code, id: aId });
      await wait(B, () => window.copytrack.room.meta.host === true, null, 25000);
      assert.ok(Date.now() - t0 < 20000, 'l\'intérim commence avant la fin des 20 s de la place d\'Ana : ' + (Date.now() - t0) + ' ms');
      assert.equal(await B.evaluate(() => window.copytrack.room.isHost), true, 'Bea est l\'hôte (drapeau republié)');
      // (au moins 4 s depuis sa tentative : sans le secret, la preuve est impossible et la liaison reste « connecting » quelle que soit la durée ; une liaison légitime s'ouvre ici
      // en moins d'une seconde. L'intérim de Bea a déjà pris ce temps, ou une partie : on complète.)
      await C.waitForTimeout(Math.max(0, 4000 - (Date.now() - t0)));
      assert.equal(await C.evaluate(() => window.__imp.list.some((m) => !m.self && m.link === 'open')), false, 'l\'imposteur n\'a aucune liaison ouverte');
      assert.equal(await C.evaluate(() => window.__imp.isHost), false, 'ni le rôle d\'hôte');
      assert.notEqual(await B.evaluate((id) => (window.copytrack.room.members.get(id) || {}).link, aId), 'open', 'pour Bea, la place d\'Ana n\'est pas rendue à l\'imposteur');
      assert.equal(await B.evaluate((id) => (window.copytrack.room.members.get(id) || {}).commit, aId), commit, 'l\'engagement épinglé d\'Ana n\'a pas changé');
      assert.equal(await B.evaluate(() => window.copytrack.room.isHost), true, 'Bea est toujours l\'hôte par intérim');
      // Limite connue (supabase/MULTI.md) : tant que l'imposteur reste dans le canal, il lit les offres destinées à Ana (le filtrage par destinataire se fait chez le client) et peut
      // y répondre pour perturber l'ouverture de la liaison du vrai joueur (déni de service : essayé, la liaison reste alors bloquée dans une partie des essais). Il ne peut pas
      // la lui prendre. L'essai suivant se fait donc une fois l'imposteur parti.
      await C.evaluate(() => window.__imp.leave());
      // Ana revient avec son secret (même onglet) : même identifiant, même engagement, rôle retrouvé ; Bea redevient invitée.
      const tBack = Date.now(), memAge = await A.evaluate(() => { try { return Date.now() - JSON.parse(sessionStorage.getItem('copytrack.mp.resume')).at; } catch { return null; } });
      await A.goto(url(code), { waitUntil: 'load' }); await named(A, 'Ana');
      // (le résumé de l'état de chacun s'ajoute à l'échec : une attente expirée dit où en était chaque onglet)
      const brief = (p) => p.evaluate((id) => { const A = window.copytrack, r = A && A.room; return r ? { self: r.selfId === id ? 'ana' : 'autre', host: r.isHost, settled: r._settled, order: r._order, inheriting: r._inheriting, members: [...r.members.values()].map((m) => [m.id === id ? 'ana' : m.id.slice(0, 4), m.link, !!m.commit, m.returning]), saved: !!sessionStorage.getItem('copytrack.mp.resume'), links: [...r.mesh.links.values()].map((l) => ({ with: l.id === id ? 'ana' : l.id.slice(0, 4), st: l.status, init: l.initiator, pc: l.pc && l.pc.connectionState, sig: l.pc && l.pc.signalingState, remoteSet: l.remoteSet, tries: l.attempts, pend: l.pending.length })), toast: (document.querySelector('.toast, #toast') || {}).textContent } : { room: null, mode: A && A.mode, url: location.href.slice(-20), saved: !!sessionStorage.getItem('copytrack.mp.resume') }; }, aId).catch((e) => String(e));
      try { await wait(A, () => window.copytrack && window.copytrack.room && window.copytrack.room.list.some((m) => !m.self && m.link === 'open')); }
      catch (e) { throw new Error(e.message.split('\n')[0] + ' — ' + Math.round((Date.now() - tBack) / 1000) + ' s après le retour ; Ana : ' + JSON.stringify(await brief(A)) + ' ; Bea : ' + JSON.stringify(await brief(B)) + ' ; imposteur : ' + JSON.stringify(await brief(C))); }
      const tOpen = Date.now(), readAt = await A.evaluate((t) => (window.__resumeReadAt ? window.__resumeReadAt - t : 'jamais'), tBack);
      assert.equal(await A.evaluate(() => window.copytrack.room.selfId), aId, 'même identifiant (mémoire de la place âgée de ' + memAge + ' ms au départ du rechargement, relue ' + readAt + ' ms après ce départ, liaison ouverte après ' + (tOpen - tBack) + ' ms ; valable 20 000 ms)');
      assert.equal(await A.evaluate(() => window.copytrack.room.ident.commit), commit, 'même engagement : c\'est bien son secret');
      // Deux issues prévues (js/net/room.js, _expireAway) selon ce que Bea a vu : revenue dans les 20 s, Ana reprend le rôle d'hôte ; au-delà (machine de CI très lente : jusqu'à
      // 30 s de démarrage relevées), Bea a rendu sa place et Ana revient comme une arrivante, avec son identifiant et son secret, Bea restant l'hôte. Le test vérifie celle
      // qui s'est produite, et le dit ; l'imposteur n'a de liaison ni dans l'une ni dans l'autre.
      const released = await B.evaluate((id) => window.__left[id] != null, aId);
      if (released) {
        console.log('      (TECH-010 : place rendue par Bea, Ana absente ' + Math.round((Date.now() - t0) / 1000) + ' s ; relue ' + readAt + ' ms après le rechargement : issue « arrivante » vérifiée)');
        await wait(B, (id) => (window.copytrack.room.members.get(id) || {}).link === 'open', aId, 20000);
        assert.equal(await B.evaluate((id) => window.copytrack.room.members.get(id).commit, aId), commit, 'Bea a vu Ana prouver de nouveau son identité (même engagement)');
        assert.equal(await B.evaluate(() => window.copytrack.room.isHost), true, 'Bea reste l\'hôte (place d\'Ana rendue)');
        assert.equal(await A.evaluate(() => window.copytrack.room.isHost), false, 'Ana revient comme une arrivante');
      } else {
        // (un échec dit aussi depuis quand Ana était partie : au-delà de 20 s d'absence vue par Bea, sa place est rendue et elle revient comme une arrivante, sans le rôle d'hôte)
        try { await wait(A, () => window.copytrack.room.isHost === true, null, 20000); }
        catch (e) { throw new Error(e.message.split('\n')[0] + ' — Ana partie depuis ' + Math.round((Date.now() - t0) / 1000) + ' s (relue ' + readAt + ' ms après le rechargement, liaison ouverte après ' + (tOpen - tBack) + ' ms) ; Ana : ' + JSON.stringify(await brief(A)) + ' ; Bea : ' + JSON.stringify(await brief(B))); }
        await wait(B, (id) => window.copytrack.room.hostId === id && window.copytrack.room.isHost === false, aId, 20000);
        assert.equal(await B.evaluate((id) => window.copytrack.room.members.get(id).link, aId), 'open', 'Bea est de nouveau reliée à Ana');
        assert.equal(await B.evaluate(() => window.copytrack.room.meta.host), false, 'Bea retire son drapeau');
      }
      assert.equal(await C.evaluate(() => window.__imp.list.some((m) => !m.self && m.link === 'open')), false, 'l\'imposteur n\'a toujours aucune liaison');
    } finally {
      for (const p of [A, B, C]) if (p) await p.evaluate(() => { try { if (window.copytrack && window.copytrack.room) window.copytrack.room.leave(); if (window.__imp) window.__imp.leave(); } catch { /* déjà fermée */ } }).catch(() => {});
      await A.close(); await B.close(); if (C) await C.close();
      await app((q) => { const A = window.copytrack; A.settings.quality = q; A.saveSettings(); A._applyQuality(); }, q0);
    }
  });

  // E22 : aides à la conduite (catégorie « assisté »), animations réduites, caméra libre de l'éditeur, parcours complet au tactile.
  await test('aides à la conduite : course rangée dans « assisté » sans médailles, commandes effectives enregistrées ; animations réduites ; caméra libre', async () => {
    await app(() => { const A = window.copytrack; A.settings.aids = { autoGas: true, antiSpin: true }; A.saveSettings(); A.playBuiltin(0); });
    await waitApp(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    // (0.31.4) 1,5 s de course SIMULÉE (180 pas de physique à 120 par seconde) et non 1,5 s d'horloge : sur la CI lente, la boucle ne simulait pas 1,5 s pendant ce
    // temps et la voiture n'avait pas encore sa vitesse (3,1 m/s relevés). Même vérification ensuite.
    await waitApp(() => window.copytrack.session.tick >= 180, null, 30000);
    const r = await app(() => { const S = window.copytrack.session; return { key: S.trackKey, medals: S.medals, aids: !!S.aids, thr: S.lastInput && S.lastInput.throttle, speed: S.phys.fwdSpeed }; });
    assert.match(r.key, /~v1\.as-1$/, 'catégorie « assisté »');
    assert.equal(r.medals, null, 'sans médailles');
    assert.ok(r.aids && r.thr === true && r.speed > 5, `accélération automatique sans toucher au clavier (${r.speed.toFixed(1)} m/s)`);
    const rec = await app(async () => {
      const S = window.copytrack.session, { decodeInputs, inputAt } = await import('/js/replay.js');
      const d = decodeInputs(S.recorder.encode()), last = inputAt(d, Math.max(0, S.tick - 2));
      return !!last.throttle;
    });
    assert.ok(rec, 'les gaz de l’aide sont dans les commandes enregistrées');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu');
    await app(() => { const A = window.copytrack; A.settings.aids = {}; A.saveSettings(); });
    // Animations réduites : le réglage, puis le système
    await app(() => { const A = window.copytrack; A.settings.reduceMotion = 'on'; A._applyAccess(); });
    const m = await page.evaluate(() => ({ cls: document.body.classList.contains('reduce-motion'), off: window.copytrack.motionOff, dur: getComputedStyle(document.querySelector('.screen:not(.hidden)') || document.body).animationDuration }));
    assert.ok(m.cls && m.off, 'réglage « Oui »');
    assert.ok(/^(0s|1e-06s|0\.000001s)$/.test(m.dur) || parseFloat(m.dur) < 0.001, `transition coupée (${m.dur})`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await app(() => { const A = window.copytrack; A.settings.reduceMotion = 'auto'; A._applyAccess(); });
    assert.equal(await page.evaluate(() => document.body.classList.contains('reduce-motion')), true, '« Système » suit prefers-reduced-motion');
    // (0.12.5) Laisser le navigateur rendre deux images : il n'évalue les requêtes média qu'au rendu. Sans cela, sous charge, « reduce » puis
    // « no-preference » tombent avant le même rendu : aucun changement n'est observé, aucun évènement n'arrive, et l'attente ci-dessous expirait.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await waitApp(() => !document.body.classList.contains('reduce-motion'), null, 30000);      // et suit son changement (évènement du navigateur, livré au prochain rendu : sous charge, bien plus de 10 s)
    // Caméra libre de l'éditeur : au ras du sol, puis retour aux bornes habituelles
    await app(() => window.copytrack.openEditor({ code: window.copytrack.builtins[1].track.encode(), name: 'Caméra' }));
    await waitApp(() => window.copytrack.mode === 'editor' && window.copytrack.session && window.copytrack.session.toggleFreeCam, null, 20000);
    await click('[data-ed="freecam"]');
    const fc = await app(() => { const s = window.copytrack.session; s.dist = 2; s.dist = Math.max(s.minDist(), s.dist); return { on: s.freeCam, min: s.minDist(), pitch: s.pitch, pressed: document.querySelector('[data-ed="freecam"]').getAttribute('aria-pressed') }; });
    assert.deepEqual([fc.on, fc.min, fc.pressed], [true, 3, 'true']); assert.ok(fc.pitch <= 0.12);
    await page.waitForTimeout(150);
    assert.ok(await app(() => window.copytrack.camera.position.y >= 0.8), 'jamais sous le terrain');
    await click('[data-ed="freecam"]');
    assert.deepEqual(await app(() => { const s = window.copytrack.session; return [s.freeCam, s.pitch >= 0.2, s.dist >= 25]; }), [false, true, true]);
    await app(() => window.copytrack.leaveEditor());
    await waitApp(() => window.copytrack.mode === 'menu');
  });

  await test('accueil sur téléphone (paysage, portrait) : les 12 tuiles sont entières à l’écran, aucune n’est recouverte, le bouton plein écran ne gêne rien', async () => {
    const ctxP = await browser.newContext({ locale: 'fr-FR', viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const pp = await ctxP.newPage();
    pp.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await pp.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    try {
      await pp.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await pp.locator('#wl-name').fill('Pouce');
      await pp.locator('#wl-submit').evaluate((el) => el.click());
      await pp.waitForFunction(() => window.copytrack && window.copytrack.mode === 'menu', null, { timeout: 40000 });
      await pp.evaluate(() => { const A = window.copytrack; A.settings.telemetry = false; A.settings.tutorialDone = true; A.saveSettings(); A.ui.closeModal(); A.quality.apply('ultrapotato'); });
      await pp.waitForTimeout(1200);
      await pp.evaluate(() => window.copytrack.ui.closeModal());
      for (const [w, h] of [[844, 390], [390, 844], [667, 375]]) {
        await pp.setViewportSize({ width: w, height: h });
        await pp.waitForTimeout(400);
        const r = await pp.evaluate(() => {
          const tiles = [...document.querySelectorAll('#menu .menu-buttons .btn.big')];
          const fs = document.getElementById('fs-btn').getBoundingClientRect();
          const out = { n: tiles.length, cut: [], covered: [], fsOver: [] };
          for (const t of tiles) {
            const r = t.getBoundingClientRect(), c = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (r.left < -1 || r.top < -1 || r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1) out.cut.push(t.dataset.action);
            if (!c || !t.contains(c)) out.covered.push(t.dataset.action);
            if (!document.getElementById('fs-btn').classList.contains('hidden') && r.left < fs.right && r.right > fs.left && r.top < fs.bottom && r.bottom > fs.top) out.fsOver.push(t.dataset.action);
          }
          return out;
        });
        assert.equal(r.n, 6, `${w}x${h} : 6 tuiles`);
        // Les six panneaux s'ouvrent l'un après l'autre à la place des tuiles, tiennent à l'écran (ou défilent), et leurs entrées sont touchables (44 px au moins).
        for (const sub of ['play', 'create', 'multi', 'progress', 'profile', 'settings']) {
          await pp.evaluate((n) => document.querySelector(`#menu [data-action="sub-${n}"]`).click(), sub);
          const q = await pp.evaluate((n) => {
            const el = document.getElementById('menu-sub-' + n), r = el.getBoundingClientRect();
            const small = [...el.querySelectorAll('.menu-entry')].filter((b) => b.getBoundingClientRect().height < 40).length;
            return { shown: !el.classList.contains('hidden'), tilesHidden: document.getElementById('menu-tiles').classList.contains('hidden'), wide: r.left >= -1 && r.right <= window.innerWidth + 1, n: el.querySelectorAll('.menu-entry').length, small, back: !!el.querySelector('[data-action="sub-back"]') };
          }, sub);
          assert.deepEqual([q.shown, q.tilesHidden, q.wide, q.back, q.small], [true, true, true, true, 0], `${w}x${h} : panneau ${sub} ouvert, large comme l'écran, avec Retour, entrées touchables`);
          assert.ok(q.n >= 3);
          await pp.evaluate((n) => document.querySelector(`#menu-sub-${n} [data-action="sub-back"]`).click(), sub);
        }
        assert.deepEqual([r.cut, r.covered, r.fsOver], [[], [], []], `${w}x${h} : tuiles coupées, recouvertes, sous le bouton plein écran`);
      }
    } finally { await ctxP.close(); }
  });

  await test('parcours complet au tactile : accueil, carrière, fiche, course aux boutons tactiles, pause, quitter', async () => {
    const ctxT = await browser.newContext({ locale: 'fr-FR', viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const pt = await ctxT.newPage();
    pt.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    pt.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
    await pt.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    const wait = (fn, arg, timeout = 30000) => pt.waitForFunction(fn, arg, { timeout });
    const tap = async (sel) => { const l = pt.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.tap({ timeout: 30000 }); };      // un vrai toucher : échoue si un autre élément le recouvre
    // Deux pages en WebGL logiciel sur la même machine : on allège le rendu des deux (ce n'est pas l'objet du test), puis on rend celui d'avant.
    const q0 = await app(() => window.copytrack.scenery.quality);
    await app(() => window.copytrack.quality.apply('ultrapotato'));
    try {
      await pt.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await pt.locator('#wl-name').fill('Pouce');
      await tap('#wl-submit');
      await wait(() => window.copytrack && window.copytrack.mode === 'menu');
      assert.ok(await pt.evaluate(() => document.body.classList.contains('touch')), 'appareil tactile reconnu');
      await pt.evaluate(() => { const A = window.copytrack; A.settings.telemetry = false; A.settings.tutorialDone = true; A.saveSettings(); A.ui.closeModal(); A.quality.apply('ultrapotato'); });
      // Au premier lancement, les fenêtres (consentement, tutoriel) arrivent l'une après l'autre : on les ferme jusqu'à ce que l'accueil soit libre.
      for (let k = 0; k < 6; k++) { await pt.waitForTimeout(500); await pt.evaluate(() => window.copytrack.ui.closeModal()); }
      await tap('[data-action="sub-play"]'); await tap('[data-action="play"]');
      await wait(() => !document.getElementById('tracks').classList.contains('hidden') && document.querySelector('#track-list .card .num'));
      await tap('#track-list .card:has(.num) .thumb');
      await wait(() => !document.getElementById('race-hub').classList.contains('hidden'));
      await tap('#hub-play');
      await wait(() => window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
      assert.equal(await pt.evaluate(() => document.getElementById('touch').classList.contains('hidden')), false, 'commandes tactiles affichées');
      await pt.locator('#touch [data-t="gas"]').dispatchEvent('pointerdown');
      await pt.waitForTimeout(1500);
      const sp = await pt.evaluate(() => window.copytrack.session.phys.fwdSpeed);
      await pt.locator('#touch [data-t="gas"]').dispatchEvent('pointerup');
      assert.ok(sp > 5, `le bouton ▲ fait avancer la voiture (${sp.toFixed(1)} m/s)`);
      await pt.locator('#touch [data-t="pause"]').dispatchEvent('pointerdown');
      await pt.locator('#touch [data-t="pause"]').dispatchEvent('pointerup');
      await wait(() => window.copytrack.session && window.copytrack.session.state === 'paused');
      await tap('#pause [data-action="quit"]');
      await wait(() => window.copytrack.mode !== 'race');
    } finally {
      await ctxT.close();
      await app((q) => window.copytrack.quality.apply(q), q0);
    }
  });

  // E21 : communauté 2 (commentaires, playlists, hasard, recommandations, statistiques, modes publiés), serveur Supabase SIMULÉ.
  await test('communauté 2 : pour toi, au hasard, statistiques, commentaires, playlist jouée dans l’ordre, mode publié classé (serveur simulé)', async () => {
    const ME = '00000000-0000-0000-0000-0000000000e1';
    const ctx3 = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const p3 = await ctx3.newPage();
    p3.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    p3.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
    await p3.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const calls = [];
    let rows = [], cmts = [{ id: 1, author: 'x', name: 'Ana', title: null, body: 'Joli virage !', created_at: '2026-11-17T10:00:00Z', mine: false, can_delete: false }], lists = [];
    await p3.route(/supabase\.co/, async (route) => {
      const req = route.request(), url = decodeURIComponent(req.url()), body = req.postData() ? JSON.parse(req.postData()) : null;
      calls.push({ url, body });
      const J = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (url.includes('/auth/v1/')) return J({ access_token: 'jeton', refresh_token: 'r', expires_in: 3600, user: { id: ME } });
      const rpc = /\/rpc\/(\w+)/.exec(url);
      if (rpc) {
        switch (rpc[1]) {
          case 'recommended_tracks': return J([{ id: rows[1].id, score: 2 }, { id: rows[0].id, score: 1 }]);
          case 'random_track': return J(rows[2].id);
          case 'track_stats': return J([{ players: 12, runs: 40, finishes: 30, finish_rate: 0.75, median_time: 41.5, top_time: 35.2, avg_respawns: 1, quit_progress: 0.4 }]);
          case 'track_comments_list': return J(cmts);
          case 'comment_add': cmts = [{ id: 2, author: ME, name: 'Testeur', title: null, body: body.msg, created_at: '2026-11-18T10:00:00Z', mine: true, can_delete: true }, ...cmts]; return J(2);
          case 'playlists_list': return J(body.mine ? lists : lists.filter((l) => l.public));
          case 'playlist_save': lists = [{ id: 5, owner: ME, name: body.pname, owner_name: 'Testeur', public: body.is_public, n: body.items.length, tracks: body.items, updated_at: '2026-11-18' }]; return J(5);
          case 'modes_list': return J([{ id: 3, owner: 'x', owner_name: 'Ana', name: 'Lune', description: 'Gravité basse', variant: 'v1.g-40', goal: { id: 'norespawn' }, plays: 4, created_at: '2026-11-17' }]);
          case 'mode_played': return J(null);
          case 'friends_board': case 'sector_board': return J([]);
          default: return J(null);
        }
      }
      if (url.includes('/rest/v1/tracks')) {
        const ids = /id=in\.\(([^)]*)\)/.exec(url), one = /id=eq\.([0-9a-f-]{36})/.exec(url);
        if (ids) return J(rows.filter((r) => ids[1].split(',').includes(r.id)));
        if (one) return J(rows.filter((r) => r.id === one[1]));
        return J(rows);
      }
      if (url.includes('/rest/v1/track_likes') || url.includes('/rest/v1/follows')) return J([]);
      if (url.includes('/rest/v1/scores')) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '*/0' }, body: '[]' });
      return J([]);
    });
    const ap = (fn, arg) => p3.evaluate(fn, arg), wait = (fn, arg, timeout = 30000) => p3.waitForFunction(fn, arg, { timeout });
    const clk = (sel) => p3.locator(sel).first().evaluate((el) => el.click());
    const until = async (fn, ms = 10000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('délai dépassé'); await new Promise((r) => setTimeout(r, 50)); } };
    try {
      await p3.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await p3.locator('#wl-name').fill('Testeur');
      await clk('#wl-submit');
      await wait(() => window.copytrack && window.copytrack.mode === 'menu');
      rows = await ap(() => [0, 3, 5].map((i, k) => { const b = window.copytrack.builtins[i]; return { id: `00000000-0000-0000-0000-0000000000a${k}`, name: ['Alpha', 'Bravo', 'Charlie'][k], decor: b.def.decor, code: b.track.encode(), author_time: 20, pieces: b.track.tiles.length, laps: 1, plays: 3, likes: 1, created_at: '2026-11-01', author: 'x', players: { name: 'Ana' }, description: '' }; }));
      await ap(async () => { const { online } = await import('/js/online.js'); online.kind = 'account'; window.copytrack.identity = { kind: 'account', username: 'Testeur' }; window.copytrack._comm = null; });
      // Pour toi : dans l'ordre des recommandations
      await ap(() => window.copytrack.showMenu('community'));
      await wait(() => document.querySelectorAll('#comm-list .card').length >= 1);
      await clk('#comm-tabs [data-sort="foryou"]');
      await wait(() => [...document.querySelectorAll('#comm-list .card h3')].map((h) => h.textContent).join() === 'Bravo,Alpha');
      // Au hasard : la fiche du circuit tiré, avec ses statistiques et ses commentaires
      await clk('#comm-random');
      await wait(() => window.copytrack._hub && document.getElementById('hub-name').textContent === 'Charlie');
      await wait(() => /12 pilotes/.test(document.getElementById('hub-stats').textContent));
      assert.match(await p3.evaluate(() => document.getElementById('hub-stats').textContent), /75 % des parties vont au bout.*temps médian/);
      await wait(() => /Joli virage/.test(document.getElementById('hub-clist').textContent));
      await p3.locator('#hub-cmsg').fill('  Bravo pour le saut  ');
      await clk('#hub-csend');
      await wait(() => /Bravo pour le saut/.test(document.getElementById('hub-clist').textContent));
      assert.equal(calls.find((c) => c.url.includes('/rpc/comment_add')).body.msg, 'Bravo pour le saut');
      assert.ok(await p3.evaluate(() => !!document.querySelector('#hub-clist [data-c="2"] [data-ca="del"]')), 'mon commentaire : supprimable');
      // Playlist : créée depuis la fiche, puis jouée dans l'ordre
      await clk('#hub-sub [data-hub="playlist"]');
      await wait(() => document.getElementById('pl-new'));
      await p3.locator('#pl-new').fill('Ma liste');
      await clk('#pl-create');
      await until(() => calls.some((c) => c.url.includes('/rpc/playlist_save')));
      assert.deepEqual(calls.find((c) => c.url.includes('/rpc/playlist_save')).body.items, [rows[2].id]);
      await ap((ids) => { const pl = { id: 5, name: 'Ma liste', public: true, n: 2, tracks: ids }; window.copytrack.openPlaylist(pl, true); }, [rows[2].id, rows[0].id]);
      await wait(() => document.querySelectorAll('.playlist-list li').length === 2);
      await clk('.playlist [data-pk="run"]');
      await wait(() => document.getElementById('hub-name').textContent === 'Charlie' && /Ma liste · 1 \/ 2/.test(document.getElementById('hub-sub').textContent));
      await clk('#hub-sub [data-pl-next]');
      await wait(() => document.getElementById('hub-name').textContent === 'Alpha' && /2 \/ 2/.test(document.getElementById('hub-sub').textContent));
      // Mode publié : sa fiche s'ouvre sur sa catégorie (son classement)
      await ap(() => { window.copytrack.closeRaceHub(); window.copytrack.communityModesDialog(); });
      await wait(() => document.querySelector('[data-cmode="3"]'));
      assert.match(await p3.evaluate(() => document.querySelector('[data-cmode="3"]').textContent), /Lune.*par Ana.*Gravité de départ 40 %/);
      await p3.evaluate(() => [...document.querySelectorAll('[data-cmode="3"] button')].find((b) => b.textContent === 'Jouer (classé)').click());
      await wait(() => [...document.querySelectorAll('#modal-actions button')].some((b) => b.textContent === 'Ouvrir la fiche'));
      await p3.evaluate(() => [...document.querySelectorAll('#modal-actions button')].find((b) => b.textContent === 'Ouvrir la fiche').click());
      await wait(() => window.copytrack._hub && /~v1\.g-40$/.test(window.copytrack._hub.desc.key));
      assert.match(await p3.evaluate(() => document.querySelector('#hub-launch [data-cat="__cur"]').textContent), /🌐 Lune/);
      await until(() => calls.some((c) => c.url.includes('/rpc/mode_played')));
    } finally {
      await ctx3.close();
    }
  });

  // E15 : saisons, secteurs, amis, abonnements, avec un serveur Supabase SIMULÉ (routes Playwright) et l'horloge de la saison 2 (mercredi 18 novembre 2026).
  await test('saison de la semaine, classements par secteur et entre amis, amis du profil, abonnements, compétition (serveur simulé)', async () => {
    const ME = '00000000-0000-0000-0000-0000000000e1', ANA = '00000000-0000-0000-0000-0000000000e2';
    const ctx2 = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx2.addInitScript(() => { const real = Date.now.bind(Date), off = Date.UTC(2026, 10, 18, 12) - real(); Date.now = () => real() + off; });
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    p2.on('console', (m) => { if (m.type() === 'error' && !OFFLINE.test(m.text() + (m.location().url || ''))) errors.push('console: ' + m.text()); });
    await p2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const calls = [];
    let duelKey = '';
    let friends = [{ id: ANA, name: 'Ana', status: 'pending', incoming: true, since: '2026-11-17T10:00:00Z' }];
    await p2.route(/supabase\.co/, async (route) => {
      const req = route.request(), url = req.url(), body = req.postData() ? JSON.parse(req.postData()) : null;
      calls.push({ url, method: req.method(), body });
      const J = (b, headers = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(b) });
      if (url.includes('/auth/v1/')) return J({ access_token: 'jeton', refresh_token: 'r', expires_in: 3600, user: { id: ME } });
      const rpc = /\/rpc\/(\w+)/.exec(url);
      if (rpc) {
        switch (rpc[1]) {
          case 'close_due_seasons': return J(0);
          case 'season_standings': return J([{ rank: 1, player: ANA, name: 'Ana', division: 4, points: 2950, tracks: 3 }, { rank: 2, player: ME, name: 'Testeur', division: 5, points: 1890, tracks: 2 }]);
          case 'my_season': return J([{ division: 5, points: 1890, rank: 1, in_division: 6, moved: null, closed: false }]);
          case 'sector_board': return J([{ rank: 1, player: ANA, name: 'Ana', sector_steps: 600 + body.i, time: 30.5 }]);
          case 'friends_board': return J([{ rank: 1, player: ANA, name: 'Ana', time: 25.25, updated_at: '2026-11-17T10:00:00Z' }, { rank: 2, player: ME, name: 'Testeur', time: 26, updated_at: '2026-11-18T10:00:00Z' }]);
          case 'my_friends': return J(friends);
          case 'friend_respond': friends = friends.map((f) => ({ ...f, status: 'accepted', incoming: false })); return J(null);
          case 'friend_request': friends = [...friends, { id: '00000000-0000-0000-0000-0000000000e3', name: 'Ben', status: 'pending', incoming: false }]; return J('sent');
          case 'settle_due': return J(0);
          case 'my_duels': return J([
            { id: 5, opponent: ANA, opponent_name: 'Ana', mine: true, track_key: duelKey, track_name: 'Circuit du duel', status: 'accepted', ends_at: '2026-11-19T12:00:00Z', my_time: null, their_time: null, result: null, delta: null },
            { id: 6, opponent: ANA, opponent_name: 'Ana', mine: false, track_key: duelKey, track_name: 'Circuit du duel', status: 'pending', ends_at: '2026-11-19T12:00:00Z', my_time: null, their_time: null, result: null, delta: null },
            { id: 4, opponent: ANA, opponent_name: 'Ana', mine: true, track_key: duelKey, track_name: 'Circuit du duel', status: 'settled', ends_at: '2026-11-17T12:00:00Z', my_time: 30, their_time: 31, result: 'win', delta: 16 }]);
          case 'my_tournaments': return J([{ id: 9, name: 'Coupe', code: 'ABC234', track_key: duelKey, track_name: 'Circuit du duel', ends_at: '2026-11-20T12:00:00Z', closed: false, players: 3, my_rank: null, owner: true }]);
          case 'friends_ratings': return J([{ rank: 1, player: ME, name: 'Testeur', rating: 1216, games: 1, wins: 1 }, { rank: 2, player: ANA, name: 'Ana', rating: 1184, games: 1, wins: 0 }]);
          case 'tournament_board': return J([{ rank: 1, player: ANA, name: 'Ana', time: 39 }, { rank: 2, player: ME, name: 'Testeur', time: null }]);
          case 'duel_challenge': return J(7);
          case 'tournament_join': return J(10);
          case 'tournament_create': return J([{ id: 11, code: 'XYZ789' }]);
          default: return J(null);
        }
      }
      if (url.includes('/rest/v1/scores')) return J([], { 'content-range': '*/0' });
      return J([]);
    });
    const ap = (fn, arg) => p2.evaluate(fn, arg), wait = (fn, arg, timeout = 30000) => p2.waitForFunction(fn, arg, { timeout });
    const clk = (sel) => p2.locator(sel).first().evaluate((el) => el.click());
    // Le panneau se redessine après chaque réponse du serveur : entre l'attente de l'élément et son usage il peut disparaître un instant. On réessaie.
    const retry = async (fn, n = 40) => { for (let k = 0; ; k++) { try { return await fn(); } catch (e) { if (k >= n) throw e; await new Promise((r) => setTimeout(r, 100)); } } };
    const until = async (fn, ms = 10000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('délai dépassé'); await new Promise((r) => setTimeout(r, 50)); } };
    try {
      await p2.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await p2.locator('#wl-name').fill('Testeur');
      await clk('#wl-submit');
      await wait(() => window.copytrack && window.copytrack.mode === 'menu');
      // Ce joueur a DÉJÀ une session en ligne (invité qui a joué en ligne : une action en crée une) : depuis la 0.16.12 (TECH-031), lire un classement n'en crée plus, et la clôture des saisons
      // (close_due_seasons) comme « ma saison » exigent une session ; sans elle, le classement public s'affiche tel quel (tools/test-lectures-en-ligne.mjs).
      await ap(async () => { await (await import('./js/online.js')).online.ensureSession(); });
      // Écran Circuits : la saison de la semaine, ses trois circuits
      await ap(() => window.copytrack.showMenu('tracks'));
      await wait(() => document.querySelectorAll('.season-group .season-card').length === 3);
      assert.match(await p2.evaluate(() => document.querySelector('.season-group .group-title').textContent), /Saison 2 de la semaine/);
      await clk('.season-group .season-card');
      await wait(() => window.copytrack._hub && /~v1\.sea-2$/.test(window.copytrack._hub.desc.key));
      assert.match(await p2.evaluate(() => document.querySelector('.hub-cats [aria-checked="true"]').textContent), /Saison 2/);
      const tabs = await p2.evaluate(() => [...document.querySelectorAll('#hub-board .lb-tabs .tab')].map((t) => t.textContent));
      assert.deepEqual(tabs, ['📅 Saison', '🌍 Mondial', '⏱ Secteurs', '👤 Personnel'], 'invité : pas d’onglet Amis');
      await wait(() => /Division 5 · Débutant[\s\S]*Ana[\s\S]*2950 pts/.test(document.getElementById('hub-board').textContent));
      assert.ok(calls.some((c) => c.url.includes('/rpc/close_due_seasons')), 'les saisons finies sont closes avant lecture');
      assert.deepEqual(calls.find((c) => c.url.includes('/rpc/season_standings')).body, { n: 2, lim: 20 });
      // Secteurs : un bouton par secteur ; le secteur choisi part au serveur
      await clk('#hub-board [data-tab="sectors"]');
      await wait(() => document.querySelectorAll('#hub-board [data-sector]').length >= 2 && /Ana[\s\S]*00:05\.008/.test(document.getElementById('hub-board').textContent));
      await clk('#hub-board [data-sector="2"]');
      await wait(() => /00:05\.017/.test(document.getElementById('hub-board').textContent));
      assert.equal(calls.filter((c) => c.url.includes('/rpc/sector_board')).pop().body.i, 2);
      // Compte : l'onglet Amis apparaît
      await ap(async () => { const { online } = await import('/js/online.js'); online.kind = 'account'; window.copytrack.identity = { kind: 'account', username: 'Testeur' }; });
      await ap(() => window.copytrack.openBuiltinHub(window.copytrack._hub.base.index, 'tracks'));
      await clk('#hub-board [data-tab="friends"]');
      await wait(() => /Ana[\s\S]*00:25\.250[\s\S]*Testeur/.test(document.getElementById('hub-board').textContent));
      // Profil › Amis : accepter une demande, en envoyer une
      await ap(() => { window.copytrack.closeRaceHub(); window.copytrack.showScreen('friends'); });
      await wait(() => document.querySelector('#friends-body [data-fa="yes"]'));
      await clk('#friends-body [data-fa="yes"]');
      await wait(() => /1 ami(?!s)[\s\S]*Ana/.test((document.querySelector('#friends-body') || {}).textContent || ''));   // le panneau se redessine après le clic : il peut être absent un instant
      assert.deepEqual(calls.find((c) => c.url.includes('/rpc/friend_respond')).body, { other: ANA, accept: true });
      await p2.locator('#friends-body .friend-add input').fill('Ben');
      await clk('#friends-body .friend-add button');
      await wait(() => /Demandes envoyées[\s\S]*Ben/.test((document.querySelector('#friends-body') || {}).textContent || ''));
      assert.equal(calls.find((c) => c.url.includes('/rpc/friend_request')).body.target_name, 'Ben');
      // Communauté › Abonnements : personne de suivi
      await ap(() => window.copytrack.showScreen('community'));
      await clk('#comm-tabs [data-sort="followed"]');
      await wait(() => /Tu ne suis encore personne/.test(document.getElementById('comm-status').textContent));
      // E17 : Compétition (duels classés, tournois privés)
      duelKey = await ap(() => window.copytrack.builtins[2].key);
      await ap(() => { window.copytrack.showMenu('menu'); window.copytrack.competitionMenu(); });
      await wait(() => document.querySelector('.competition .duel-list'));
      assert.match(await p2.evaluate(() => document.querySelector('.competition').textContent), /Mon classement : 1216[\s\S]*🏆 Victoire · 00:30\.000 — 00:31\.000 · Elo \+16[\s\S]*Coupe/);
      await clk('.competition [data-duel-yes="6"]');
      await until(() => calls.some((c) => c.url.includes('/rpc/duel_respond')));
      assert.deepEqual(calls.find((c) => c.url.includes('/rpc/duel_respond')).body, { duel: 6, accept: true });
      await wait(() => document.querySelector('.competition .duel-new'));
      await retry(() => ap((k) => { const f = document.querySelector('.competition .duel-new'); f.querySelector('.duel-track').value = k; f.requestSubmit(); }, duelKey));
      await until(() => calls.some((c) => c.url.includes('/rpc/duel_challenge')));
      assert.deepEqual(calls.find((c) => c.url.includes('/rpc/duel_challenge')).body.track, duelKey);
      await wait(() => document.querySelector('.competition .tour-join'));
      await retry(() => ap(() => { const f = document.querySelector('.competition .tour-join'); f.querySelector('input').value = 'abc234'; f.requestSubmit(); }));
      await until(() => calls.some((c) => c.url.includes('/rpc/tournament_join')));
      await wait(() => document.querySelector('.competition [data-tour-board="9"]'));
      await clk('.competition [data-tour-board="9"]');
      await wait(() => /Ana[\s\S]*00:39\.000/.test(document.querySelector('.competition .tour-board').textContent));
      await clk('.competition [data-duel-play="5"]');
      await wait(() => window.copytrack.mode === 'race' && window.copytrack.session && /~v1\.duel-5$/.test(window.copytrack.session.trackKey), null, 30000);
      await ap(() => window.copytrack.quitRace());
    } finally { await ctx2.close(); }
  });

  await test('chaque profil de qualité se règle sans erreur', async () => {
    for (const q of ['ultra', 'high', 'medium', 'low', 'potato', 'ultrapotato']) {
      await app((name) => { window.copytrack.quality.apply(name); }, q);
      await page.waitForTimeout(350);
    }
    await app(() => window.copytrack.quality.apply('high'));
  });

  // Fantôme du record au format compact « G2 » (js/ghostFormat.js) : en dernier, car il crée un record (circuit 12, rarement utilisé ailleurs) sans qu'aucun autre essai n'en dépende.
  await test('fantôme du record (format compact G2) : course finie → record rangé en G2 → la course suivante le charge, sans erreur ni valeur NaN ; un ancien record (Float32 en base64) se lit toujours', async () => {
    await app(() => { window.copytrack.showMenu('tracks'); window.copytrack.playBuiltin(11); });
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    await page.waitForTimeout(2500);      // quelques dizaines d'images de fantôme enregistrées (une toutes les 4 pas)
    const key = await app(() => window.copytrack.session.trackKey);
    await app(() => window.copytrack.session._finish(window.copytrack.session.logic.steps / 120 + 0.4));
    const rec = await app(async (k) => { const s = await import('/js/storage.js'); const r = s.getRecord(k); return r ? { ghost: String(r.ghost || '').slice(0, 3), frames: s.decodeFloats(r.ghost).length / 7, len: String(r.ghost || '').length } : null; }, key);
    assert.ok(rec, 'un record a été rangé');
    assert.equal(rec.ghost, 'G2:', 'le fantôme du record neuf est au format compact');
    assert.ok(rec.frames >= 10, `le fantôme a ${rec.frames} images`);
    assert.ok(rec.len < rec.frames * 37.3 / 3, `taille ${rec.len} caractères pour ${rec.frames} images : au moins 3 fois plus court que l'ancien format`);
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu' || !!document.getElementById('race-hub') && !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
    await app(() => { try { window.copytrack.closeRaceHub(); } catch { /* pas de fiche ouverte */ } window.copytrack.showMenu('tracks'); window.copytrack.playBuiltin(11); });
    await waitApp(() => window.copytrack.mode === 'race' && window.copytrack.session && window.copytrack.session.state === 'racing', null, 40000);
    await page.waitForTimeout(800);
    const g = await app(() => { const S = window.copytrack.session, p = S.ghostCar && S.ghostCar.group.position; return { n: S.ghostData ? S.ghostData.length : -1, finite: !!p && Number.isFinite(p.x + p.y + p.z) }; });
    assert.ok(g.n >= 70 && g.n % 7 === 0, `la course suivante charge le fantôme (${g.n} valeurs)`);
    assert.ok(g.finite, 'la voiture fantôme a une position finie');
    // Ancien record : le même fantôme, réécrit en Float32 base64 (comme avant ce format), est relu et dessiné
    const legacy = await app(async (k) => {
      const s = await import('/js/storage.js'), r = s.getRecord(k);
      s.saveRecord(k, { ...r, ghost: s.encodeFloats(s.decodeFloats(r.ghost)) });
      window.copytrack.session.loadRecord();
      return { head: String(s.getRecord(k).ghost).slice(0, 3), n: window.copytrack.session.ghostData ? window.copytrack.session.ghostData.length : -1 };
    }, key);
    assert.notEqual(legacy.head, 'G2:', 'le record a bien été réécrit à l\'ancien format');
    assert.equal(legacy.n, g.n, 'l\'ancien format est relu, avec le même nombre d\'images');
    await app(() => window.copytrack.quitRace());
    await waitApp(() => window.copytrack.mode === 'menu' || !!document.getElementById('race-hub') && !document.getElementById('race-hub').classList.contains('hidden'), null, 20000);
  });
} finally {
  await browser.close();
  server.kill();
}
// Un succès sans test exécuté n'est pas un succès (filtre PW_ONLY qui ne correspond à rien, corps de test jamais atteint) ; la suite complète en compte plus de 40.
const MIN_TESTS = process.env.PW_ONLY ? 1 : 40;
if (!failures && executed < MIN_TESTS) { console.log(`  FAIL seulement ${executed} test(s) exécuté(s) (minimum ${MIN_TESTS}) : la suite navigateur n'a pas réellement tourné`); failures++; }
console.log(failures ? `${failures} test(s) en échec` : `Tous les tests navigateur passent (${executed} exécutés)`);
process.exit(failures ? 1 : 0);
