// Internationalisation fr/en : noyau (clés exactes, modèles à trous, pluriels), intégrité du dictionnaire anglais, et couverture des textes
// statiques (index.html) et des données du jeu (circuits, décors, pièces, cosmétiques, décorations…).
// node tools/test-i18n.mjs   (npm test)
// Le comportement dans une vraie page (traducteur DOM, bascule de langue, écrans) est vérifié par tools/test-browser-i18n.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { test, finish } from './harness.mjs';
import * as I from '../js/i18n.js';
import { GAME_NAME } from '../js/version.js';
import { htmlCandidates, candidate, covered } from './i18n-scan.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const reset = (lang = 'fr') => { I.resetDictionary(); I.setLang(lang); };

console.log('Noyau');
test('le français est la langue source : aucun changement, même avec un dictionnaire chargé', () => {
  reset('fr');
  I.register({ 'Jouer': 'Play' });
  assert.equal(I.translate('Jouer'), 'Jouer');
  assert.equal(I.t('Tour {n}/{m}', { n: 2, m: 3 }), 'Tour 2/3');
});

test('clé exacte : espaces de début et de fin conservés, blancs internes réduits, texte sans lettres ignoré', () => {
  reset('en');
  I.register({ 'Jouer': 'Play', 'Qui joue ?': 'Who plays?' });
  assert.equal(I.translate('Jouer'), 'Play');
  assert.equal(I.translate('  Jouer\n'), '  Play\n');
  assert.equal(I.translate('Qui   joue\n ?'), 'Who plays?');
  assert.equal(I.translate('00:32.123'), '00:32.123');
  assert.equal(I.translate('Inconnu'), 'Inconnu', 'sans traduction : le français reste (jamais de trou)');
  assert.equal(I.translate(''), '');
});

test('modèle à trous : valeurs reprises, trou vide accepté, le plus précis gagne', () => {
  reset('en');
  I.register({
    'Tour {n}/{m}': 'Lap {n}/{m}',
    '{c} pièces{d} · modifié le {e}': '{c} pieces{d} · edited on {e}',
    'Record {t}': 'Best {t}',
    'Record {t} (vérifié)': 'Verified best {t}',
  });
  assert.equal(I.translate('Tour 2/3'), 'Lap 2/3');
  assert.equal(I.translate('12 pièces · modifié le 01/02/2026'), '12 pieces · edited on 01/02/2026', 'trou vide');
  assert.equal(I.translate('12 pièces · 3 tours · modifié le 01/02/2026'), '12 pieces · 3 tours · edited on 01/02/2026');
  assert.equal(I.translate('Record 01:02.345'), 'Best 01:02.345');
  assert.equal(I.translate('Record 01:02.345 (vérifié)'), 'Verified best 01:02.345', 'plus de texte fixe = plus précis');
  assert.throws(() => I.register({ '{a}': '{a}' }), /texte fixe/, 'un modèle sans texte fixe reconnaîtrait tout');
});

test('{x:t} : la valeur captée est traduite à son tour, en entier ou par morceaux', () => {
  reset('en');
  I.register({ 'Défi du jour : {name:t}': 'Daily challenge: {name:t}', 'Garde-Fous': 'Guardrails', 'Entrée': 'Enter', 'Échap': 'Esc', '{k:t} : pause': '{k}: pause' });
  assert.equal(I.translate('Défi du jour : Garde-Fous'), 'Daily challenge: Guardrails');
  assert.equal(I.translate('Défi du jour : Nom perso'), 'Daily challenge: Nom perso', 'une valeur inconnue reste telle quelle');
  assert.equal(I.translate('T / Entrée : pause'), 'T / Enter: pause');
  assert.equal(I.translate('Échap / P : pause'), 'Esc / P: pause');
});

test('{x:w} : un seul mot court, pour qu\'un modèle comme « Montée {n} » n\'avale pas une phrase entière', () => {
  reset('en');
  I.register({ 'Montée {n:w}': 'Climb {n}', 'Record {t:w}': 'Best {t}' });
  assert.equal(I.translate('Montée ½'), 'Climb ½');
  assert.equal(I.translate('Montée vers le sommet du mont Blanc'), 'Montée vers le sommet du mont Blanc', 'une phrase qui commence pareil n\'est pas touchée');
  assert.equal(I.translate('Record battu !'), 'Record battu !');
  assert.equal(I.translate('Record 01:02.345'), 'Best 01:02.345');
});

test('valeur fonction (pluriels anglais) et t() avec variables', () => {
  reset('en');
  I.register({ '{n} tours': (v) => `${v.n} ${I.plural(v.n, 'lap', 'laps')}`, 'Tour {n}/{m}': 'Lap {n}/{m}' });
  assert.equal(I.translate('1 tours'), '1 lap');
  assert.equal(I.translate('3 tours'), '3 laps');
  assert.equal(I.t('Tour {n}/{m}', { n: 2, m: 3 }), 'Lap 2/3');
  assert.equal(I.t('Rien {x}', { x: 1 }), 'Rien 1', 't() sans traduction : le gabarit français rempli');
  I.setLang('fr');
  assert.equal(I.t('Tour {n}/{m}', { n: 2, m: 3 }), 'Tour 2/3');
});

test('changer de langue ou de dictionnaire vide le cache ; les écouteurs sont prévenus', () => {
  reset('en');
  I.register({ 'Jouer': 'Play' });
  assert.equal(I.translate('Jouer'), 'Play');
  const seen = [];
  const off = I.onLangChange((l) => seen.push(l));
  assert.equal(I.setLang('fr'), true); assert.equal(I.translate('Jouer'), 'Jouer');
  assert.equal(I.setLang('fr'), false, 'pas de changement : pas d\'événement');
  I.setLang('en'); assert.equal(I.translate('Jouer'), 'Play');
  I.register({ 'Jouer': 'Race' }); assert.equal(I.translate('Jouer'), 'Race', 'un nouveau dictionnaire s\'applique tout de suite');
  assert.deepEqual(seen, ['fr', 'en']);
  off(); I.setLang('fr'); assert.deepEqual(seen, ['fr', 'en']);
  assert.equal(I.setLang('zz'), false, 'langue inconnue : retour au français, déjà actif');
});

test('langue au premier lancement : un joueur existant garde le français, un nouvel appareil suit le navigateur', () => {
  assert.equal(I.detectLang({ saved: 'en', navigatorLanguages: ['fr-FR'], fresh: false }), 'en', 'le choix du joueur prime');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['en-US', 'fr'], fresh: false }), 'fr', 'données existantes : on ne change pas la langue sans demande');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['en-US'], fresh: true }), 'en');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['de-DE'], fresh: true }), 'en', 'ni français ni anglais : l\'anglais, plus répandu');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['fr-CA'], fresh: true }), 'fr');
  assert.equal(I.detectLang({ saved: 'xx', navigatorLanguages: [], fresh: true }), 'fr', 'valeur sauvegardée invalide ignorée, pas de langue de navigateur : français');
  assert.equal(I.locale(), 'fr-FR');
});

// ------------------------------------------------------------------------------------------------ dictionnaire
const { default: en, PARTS } = await import('../js/i18n/en.js');
const { default: es } = await import('../js/i18n/es.js');

console.log('Dictionnaire anglais');
const holes = (s) => [...String(s).matchAll(/\{(\w+)(?::[tw]+)?\}/g)].map((m) => m[1]);
const tags = (s) => [...String(s).matchAll(/<\/?([a-z0-9]+)/gi)].map((m) => m[0].toLowerCase()).sort().join(',');

test('chaque entrée a une traduction non vide ; la valeur ne perd aucun trou {x} ni balise HTML de la clé', () => {
  const bad = [];
  for (const [k, v] of Object.entries(en)) {
    if (typeof v !== 'string' && typeof v !== 'function') { bad.push(`${k} : valeur ${typeof v}`); continue; }
    if (typeof v === 'string') {
      if (!v.trim()) bad.push(`${k} : vide`);
      const kh = new Set(holes(k));
      for (const h of holes(v)) if (!kh.has(h)) bad.push(`${k} : trou {${h}} absent de la clé`);
      for (const h of kh) if (!holes(v).includes(h)) bad.push(`${k} : trou {${h}} perdu`);
      if (tags(k) !== tags(v)) bad.push(`${k} : balises HTML différentes (${tags(k)} / ${tags(v)})`);
    }
  }
  assert.deepEqual(bad, [], bad.slice(0, 12).join('\n       '));
});

test('une même clé n\'est pas traduite de deux façons différentes par deux fichiers', () => {
  const seen = new Map(), bad = [];
  for (const [part, dict] of Object.entries(PARTS)) {
    for (const [k, v] of Object.entries(dict)) {
      const key = I.norm(k);
      if (seen.has(key) && typeof v === 'string' && seen.get(key).v !== v) bad.push(`${key} : ${seen.get(key).part} « ${seen.get(key).v} » / ${part} « ${v} »`);
      seen.set(key, { part, v });
    }
  }
  assert.deepEqual(bad, []);
});

test('pas de traduction laissée telle quelle sur une phrase (sauf noms propres déclarés)', () => {
  const SAME_OK = new Set(['Sprint', 'Speedway', 'Rollercoaster', 'Blizzard', 'Temple', 'Spores', 'Rotors', 'Obstacles', 'Menu', 'Garage', 'Options', 'Pause', 'Position', 'Distance', 'Angle', 'Cube', 'Cactus', 'Piano', 'Cookie', 'Silo', 'Stop', 'Bus', 'Igloo', 'Danger', 'Palette', 'Gizmo', 'Prefab', 'Prefabs', 'Normal', 'Buggy', 'Sport', 'Muscle', 'Royal', 'Cyan', 'Chrome', 'Arcade', 'Chopper', 'Cupcake', 'Halloween', 'Jungle', 'Tipi', 'Tunnel', 'Terrain', 'Slalom', 'Chicane', 'Rose', 'Turbo', 'Nature', 'Dragon', 'Saloon', 'Kayak', 'Satellite', 'Potato', 'Ultra', 'Ultra Potato', 'Type', 'Bronze', 'Description', 'Compte', 'Cristal']);
  const same = Object.entries(en).filter(([k, v]) => typeof v === 'string' && I.norm(k) === I.norm(v) && I.norm(k).split(' ').length > 2 && !SAME_OK.has(I.norm(k)));
  assert.deepEqual(same.map(([k]) => k), []);
});

test('les clés sont normalisées (pas de blancs doubles ni en bordure) : sinon elles ne seraient jamais retrouvées', () => {
  const bad = Object.keys(en).filter((k) => k !== I.norm(k));
  assert.deepEqual(bad, [], 'à écrire en une seule ligne, blancs simples, sans espace de début ni de fin : ' + bad.slice(0, 5).join(' | '));
});

// ------------------------------------------------------------------------------------------------ couverture
console.log('Couverture');
reset('en'); I.register(en);

test('index.html : tout texte et toute infobulle statiques sont traduits', () => {
  const src = readFileSync(join(root, 'index.html'), 'utf8');
  const body = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));
  const NOT_TEXT = new Set([GAME_NAME, 'Français', 'English', 'Español']);
  const missing = htmlCandidates(body, 'html', (h) => covered(I.norm(h)))
    .filter((c) => candidate(c.text, c.kind) && !NOT_TEXT.has(I.norm(c.text)) && !covered(I.norm(c.text)))
    .map((c) => `ligne ${body.slice(0, c.at).split('\n').length} : ${I.norm(c.text)}`);
  assert.deepEqual(missing, [], `${missing.length} texte(s) sans traduction :\n       ` + missing.slice(0, 10).join('\n       '));
});

// Libellés des données : chaque texte affiché au joueur doit avoir une entrée (la traduction identique, ex. « Blizzard », compte).
test('données : circuits, décors, obstacles, profils, chapitres, médailles, cosmétiques, pièces, familles, décorations, leçons, titres', async () => {
  const mods = await Promise.all(['tracks', 'themes', 'obstacles', 'career', 'medals', 'cosmetics', 'pieces', 'decoData', 'families', 'decoPackData', 'ambiance', 'difficulty', 'rewards', 'academy', 'academyMech', 'mechanics', 'skills', 'prefabs', 'quality', 'hudMessages'].map((m) => import(`../js/${m}.js`)));
  const KEYS = new Set(['label', 'hint', 'tip', 'desc', 'name', 'param', 'title', 'text', 'appris']);
  const miss = new Set(), seen = new Set();
  const check = (s) => { if (/[A-Za-zÀ-ÿ]{2}/.test(s) && !I.hasTranslation(s)) miss.add(s); };
  const walk = (o, key = '') => {
    if (typeof o === 'string') { if (KEYS.has(key) || key === '*') check(o); return; }
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    if (Array.isArray(o)) { const pair = o.length === 2 && typeof o[0] === 'string' && typeof o[1] === 'string'; o.forEach((v) => walk(v, pair ? '*' : key)); return; }
    for (const [k, v] of Object.entries(o)) walk(v, k);
  };
  for (const m of mods) for (const [k, v] of Object.entries(m)) if (typeof v !== 'function') walk(v, k);
  // « * » : paires [valeur, libellé] (choix d'ambiance, traits des familles) : la première est une valeur technique, seule la seconde compte.
  const technical = [...miss].filter((s) => /^[-\d.]+$|^[a-z]+$/.test(s));
  for (const t of technical) miss.delete(t);
  assert.deepEqual([...miss], [], `${miss.size} texte(s) de données sans traduction : ` + [...miss].slice(0, 10).join(' | '));
});

test('messages de course, objectifs, médailles : les textes produits par le code sont traduits', async () => {
  const { MSG } = await import('../js/hudMessages.js');
  const { GOALS } = await import('../js/career.js');
  const samples = [
    MSG.offTrack[0], MSG.spikes[0], MSG.glass[0], MSG.sink[0], MSG.missing(1)[0], MSG.missing(3)[0], MSG.fall.loop[0], MSG.fall.twist[0],
    MSG.gravity(50)[0], MSG.flip(true)[0], MSG.flip(false)[0], MSG.lap(2, 3)[0], MSG.lap(3, 3)[0], MSG.reverse[0], MSG.cut[0], MSG.badLanding[0], MSG.keepClock[0],
    GOALS.nowall.label, GOALS.norespawn.label, GOALS.perfect.label(1), GOALS.perfect.label(2), GOALS.turbo.label(1), GOALS.turbo.label(2),
    GOALS.rings.label(1), GOALS.rings.label(3), GOALS.vehicle.label('moto'), GOALS.vehicle.label('boat'), GOALS.vehicle.label('glider'), GOALS.under.label(22.5),
  ];
  const left = samples.filter((s) => !I.hasTranslation(s) && I.translate(s) === s);
  assert.deepEqual(left, [], 'sans traduction : ' + left.join(' | '));
  assert.equal(I.translate(MSG.lap(2, 3)[0]), 'Lap 2/3');
  assert.equal(I.translate(MSG.missing(3)[0]), '3 checkpoints missed');
  assert.equal(I.translate(GOALS.perfect.label(2)), '2 perfect landings');
  assert.equal(I.translate(GOALS.vehicle.label('glider')), 'Cross the finish by glider');
});

// COMPLETE-012 : l'objectif de CHAQUE circuit (84, tous types) a un texte anglais, et les nouveaux types se traduisent comme prévu.
test('objectifs bonus variés : le texte de l\'objectif de chaque circuit est traduit', async () => {
  const { goalLabel } = await import('../js/career.js');
  const { BUILTIN_TRACKS } = await import('../js/tracks.js');
  const left = BUILTIN_TRACKS.map((d) => [d.id, goalLabel(d.goal)]).filter(([, s]) => !I.hasTranslation(s) && I.translate(s) === s);
  assert.deepEqual(left, [], 'sans traduction : ' + left.map((x) => x.join(' : ')).join(' | '));
  const T = (g) => I.translate(goalLabel(g));
  assert.equal(T({ id: 'air', t: 2.5 }), 'A single 2.5 s flight without touching the ground'); assert.equal(T({ id: 'speed', v: 250 }), 'Reach 250 km/h');
  assert.equal(T({ id: 'section', a: 0, b: 1, t: 21.7 }), 'From the start to checkpoint 1 in under 21.7 s'); assert.equal(T({ id: 'section', a: 1, b: 2, t: 30 }), 'From checkpoint 1 to checkpoint 2 in under 30 s');
  assert.equal(T({ id: 'section', a: 2, t: 36.6 }), 'From checkpoint 2 to the finish in under 36.6 s');
  assert.equal(T({ id: 'turbo', n: 2, a: 1, b: 2 }), '2 mini-turbos from checkpoint 1 to checkpoint 2'); assert.equal(T({ id: 'turbo', n: 1, a: 1, b: 2 }), '1 mini-turbo from checkpoint 1 to checkpoint 2');
  assert.equal(T({ id: 'turbo', n: 2 }), '2 mini-turbos'); assert.equal(T({ id: 'turbo', n: 1, b: 1 }), '1 mini-turbo from the start to checkpoint 1');
});

// (0.16.1, TECH-020) Les aides qui citent des touches suivent les liaisons du joueur : le texte change avec elles, sa traduction aussi.
test('aides qui citent une touche liée (message « bloqué », fin de replay, barre du replay, boutons de la pause et de l\'arrivée) : traduites quelles que soient les touches', async () => {
  const { MSG } = await import('../js/hudMessages.js');
  assert.equal(MSG.stuck('Q')[0], 'Bloqué ? Q : retour au checkpoint');
  assert.equal(MSG.stuck('')[0], 'Bloqué ? Pause › Retour au checkpoint', 'sans touche liée : on renvoie à la pause');
  assert.equal(I.translate(MSG.stuck('T / Entrée')[0]), 'Stuck? T / Enter: back to the checkpoint');
  assert.equal(I.translate(MSG.stuck('')[0]), 'Stuck? Pause › Back to checkpoint');
  assert.equal(I.translate('Replay terminé · T / Entrée : revoir'), 'Replay over · T / Enter: watch again');
  assert.equal(I.translate('Espace : pause · ← → : vitesse · R : caméra · T / Entrée : recommencer · Échap / P : quitter'), 'Space: pause · ← →: speed · R: camera · T / Enter: restart · Esc / P: quit');
  assert.equal(I.translate('Rejouer <kbd>Y / Entrée</kbd>'), 'Play again <kbd>Y / Enter</kbd>');
  assert.equal(I.translate('Retour au checkpoint <kbd>Q</kbd>'), 'Back to checkpoint <kbd>Q</kbd>');
  assert.equal(I.translate('Retour au checkpoint <kbd>R</kbd>'), 'Back to checkpoint <kbd>R</kbd>', 'texte par défaut inchangé');
});

test('rendus fréquents : infobulles « Nom (touche) : description », touches, pluriels', () => {
  assert.equal(I.translate('Sélection (Q) : Zone : copier, déplacer, supprimer'), 'Selection (Q): Area: copy, move, delete');
  assert.equal(I.translate('W / ↑ S / ↓ A / ← D / → · frein en virage : dérapage · R : dernier checkpoint · T / Entrée : recommencer · C : caméra · H : klaxon · Échap / P : pause'),
    'W / ↑ S / ↓ A / ← D / → · brake in a turn: drift · R: last checkpoint · T / Enter: restart · C: camera · H: horn · Esc / P: pause');
  assert.equal(I.translate('Chapitre 3'), 'Chapter 3');
  assert.equal(I.translate('Tour 1/3'), 'Lap 1/3');
  assert.equal(I.translate('3 pièces · 2×3'), '3 pieces · 2×3');
  assert.equal(I.translate('1 pièce · 1×1'), '1 piece · 1×1');
  assert.equal(I.translate('Transition sol → mur gauche (douce 2×2)'), 'Transition ground → left wall (soft 2×2)');
  assert.equal(I.translate('bêta 0.9.21'), 'beta 0.9.21');
  assert.equal(I.translate(`${GAME_NAME} bêta 0.9.21 · un jeu de course original · propulsé par three.js`), `${GAME_NAME} beta 0.9.21 · an original racing game · powered by three.js`);
  assert.equal(I.translate(`${GAME_NAME} · un jeu de course original · propulsé par three.js`), `${GAME_NAME} · an original racing game · powered by three.js`);
  assert.equal(I.translate(`Bienvenue dans ${GAME_NAME} !`), `Welcome to ${GAME_NAME}!`);
});

console.log('Recette de stabilisation (REC-007 à REC-010)');
test('REC-007 : un message d\u2019erreur réseau inséré sans son point final devant celui du modèle est traduit (« Classement indisponible : … »)', () => {
  reset('en'); I.register(en);
  assert.equal(I.translate('Classement indisponible : Serveur injoignable (connexion internet ?).'), 'Leaderboard unavailable: Server unreachable (internet connection?).');
  assert.equal(I.translate('Classement indisponible : Pas de connexion internet.'), 'Leaderboard unavailable: No internet connection.');
  assert.equal(I.translate('Communauté indisponible : Pas de connexion internet.'), 'Community unavailable: No internet connection.');
  assert.equal(I.translate(' : Pas de connexion internet.'), ' : No internet connection.', 'le texte qui suit un élément en gras');
  assert.equal(I.translate('Incident : retour au dernier checkpoint.'), 'Incident: back to the last checkpoint.');
  assert.equal(I.translate('Une erreur est survenue : la course a été interrompue.'), 'Something went wrong: the race was stopped.');
});
test('REC-008 : décorations (emoji, ✓, +) et listes à points médians autour d\u2019éléments traduits ; le français et les inconnus restent', () => {
  reset('en'); I.register(en);
  assert.equal(I.translate('🎯 Finir sans réapparition'), '🎯 Finish without respawning');
  assert.equal(I.translate('★ Finir en moins de 50.5 s ✓'), '★ Finish in under 50.5 s ✓');
  assert.equal(I.translate('+ Sphère'), '+ Sphere');
  assert.equal(I.translate('🔒 Terminer 10 mutations du jour'), '🔒 Finish 10 mutations of the day', 'le modèle « {n} jour » n\u2019avale plus la phrase');
  assert.equal(I.translate('3 jours'), '3 days');
  assert.equal(I.translate('Noël · 0/4'), 'Christmas · 0/4');
  assert.equal(I.translate('Bonnet de Père Noël · Sapins · Rouge Noël · Neige'), 'Santa hat · Fir trees · Christmas red · Snow');
  assert.equal(I.translate('● connecté · 2 ms'), '● connected · 2 ms', 'un morceau sans traduction (2 ms) reste tel quel');
  assert.equal(I.translate('nouveau'), 'new');
  assert.equal(I.translate('Zzz inconnu · Neige'), 'Zzz inconnu · Snow');
  assert.equal(I.translate('🎯 Texte sans traduction'), '🎯 Texte sans traduction');
  assert.equal(I.hasTranslation('🎯 Finir sans réapparition'), false, 'la couverture (hasTranslation) ne compte pas ces repli : les scripts de couverture restent stricts');
  reset('es'); I.register(es);
  assert.equal(I.translate('🎯 Finir sans réapparition'), '🎯 Terminar sin reaparecer');
  assert.equal(I.translate('nouveau'), 'nuevo');
  assert.equal(I.translate('(toi)'), '(tú)');
});
test('0.31.3 : un bloc HTML n’est jamais découpé comme un texte décoré (« ⛵ Départ en bateau<small>Défi extrême…</small> » donnait « Start as bateau<small>Défi extrême…</small> »)', () => {
  for (const [lang, dict] of [['en', en], ['es', es]]) {
    reset(lang); I.register(dict);
    const html = '⛵ Départ en bateau<small class="chip-extreme">Défi extrême (non finissable par le pilote automatique)</small>';
    assert.equal(I.translate(html), html, lang + ' : pas de traduction partielle du bloc (le DOM traduit alors chaque morceau)');
    assert.notEqual(I.translate('⛵ Départ en bateau'), '⛵ Départ en bateau', lang + ' : le morceau de texte, lui, est traduit');
    assert.notEqual(I.translate('Défi extrême (non finissable par le pilote automatique)'), 'Défi extrême (non finissable par le pilote automatique)', lang + ' : la petite étiquette aussi');
  }
});
test('REC-009 : messages de l\u2019éditeur et de la publication traduits (anglais et espagnol), y compris le nom par défaut « Mon circuit »', () => {
  for (const [lang, dict, expect] of [['en', en, ['Straight placed', 'Finish placed', '🌐 Publish', 'New track?', 'No piece to extend: place the start first.', 'Finish has no free end (already connected, or finish).', 'Keys can be changed in Settings › Controls.', 'Very easy']],
    ['es', es, ['Recta colocada', 'Meta colocada', '🌐 Publicar', '¿Nuevo circuito?', 'Ninguna pieza que prolongar: coloca primero la salida.', 'Meta no tiene extremo libre (ya conectada, o meta).', 'Teclas modificables: Ajustes › Controles.', 'Muy fácil']]]) {
    reset(lang); I.register(dict);
    const got = ['Ligne droite posée', 'Arrivée posée', '🌐 Publier', 'Nouveau circuit ?', 'Aucune pièce où prolonger : pose d\'abord le départ.', 'Arrivée n\'a pas d\'extrémité libre (déjà raccordée, ou arrivée).', 'Touches modifiables : Paramètres › Commandes.', '◆◇◇◇◇ Très facile'].map((x) => I.translate(x));
    assert.deepEqual(got.map((g, i) => (i === 7 ? g.replace('◆◇◇◇◇ ', '') : g)), expect, lang);
    assert.ok(!I.translate('✔ Vérifié (00:08.617) : médailles déduites de ton temps. Copie le code ou le lien de « Mon circuit ».').includes('Mon circuit'), lang + ' : nom par défaut');
    assert.ok(!I.translate('Ton temps <b>00:08.6</b> devient la médaille <b>cristal</b> de « Mon circuit ».').includes('Mon circuit'), lang + ' : nom par défaut (médaille)');
  }
  reset('en'); I.register(en);
  assert.ok(I.translate('✔ Vérifié (00:08.617) : médailles déduites de ton temps. Copie le code ou le lien de « Ma piste perso ».').includes('Ma piste perso'), 'le nom choisi par le joueur n\u2019est pas touché');
});
test('REC-010 : format selon la langue : virgule décimale et date', () => {
  reset('fr'); I.register(en);
  assert.equal(I.translate('2,9 km'), '2,9 km', 'le français ne change pas');
  reset('en'); I.register(en);
  assert.equal(I.translate('2,9 km'), '2.9 km');
  assert.equal(I.translate('≈ 3,0 km'), '≈ 3.0 km');
  assert.equal(I.translate('Distance de course'), 'Race distance');
  assert.equal(I.translate('1,25 s dans les zones de freinage'), '1.25 s in the braking zones');
  assert.equal(I.translate('Défi du jour · 25/11/2026'), 'Daily challenge · 25 Nov 2026', 'jour mois (lettres) année : ni 25/11 ambigu, ni mois/jour américain');
  assert.equal(I.translate('Défi du 05/03/2026'), 'Challenge of 5 Mar 2026');
  assert.equal(I.enDay('pas une date'), 'pas une date');
  reset('es'); I.register(es);
  assert.equal(I.translate('2,9 km'), '2,9 km', 'l\u2019espagnol garde la virgule');
  assert.equal(I.translate('Défi du jour · 25/11/2026'), 'Reto del día · 25/11/2026');
});
reset('en'); I.register(en);      // (les tests qui suivent attendent l'anglais)

finish('Tous les tests i18n passent.');
