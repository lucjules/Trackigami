// Espagnol (COMPLETE-022) : node tools/test-i18n-es.mjs   (npm test)
// Le dictionnaire espagnol (js/i18n/es/*.js) a les MÊMES domaines et les MÊMES clés que l'anglais ; chaque traduction garde les trous et les balises de sa clé ; la couverture des textes statiques
// (index.html) et des données du jeu est la même qu'en anglais ; rien ne reste en français. Le comportement dans une vraie page est vérifié par tools/test-browser-i18n-es.mjs.
// ATTENTION : ces tests prouvent la COMPLÉTUDE et la CONFORMITÉ TECHNIQUE, pas la justesse de la langue : la traduction est à faire relire par un locuteur natif.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { test, finish } from './harness.mjs';
import * as I from '../js/i18n.js';
import { GAME_NAME } from '../js/version.js';
import { htmlCandidates, candidate, covered } from './i18n-scan.mjs';
import { VEH_LABEL, describeEvent } from '../js/logicText.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const reset = (lang = 'fr') => { I.resetDictionary(); I.setLang(lang); };
const { default: en, PARTS: EN } = await import('../js/i18n/en.js');
const { default: es, PARTS: ES } = await import('../js/i18n/es.js');

console.log('Langue');
test('l’espagnol est une langue du jeu : nom, format de dates, détection sur un appareil neuf (navigateur en espagnol)', () => {
  assert.ok(I.LANGS.includes('es')); assert.equal(I.LANG_NAMES.es, 'Español');
  reset('es'); assert.equal(I.locale(), 'es-ES'); reset('en'); assert.equal(I.locale(), 'en-GB'); reset('fr'); assert.equal(I.locale(), 'fr-FR');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['es-MX', 'en'], fresh: true }), 'es');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['es-ES'], fresh: false }), 'fr', 'appareil qui a déjà des données : le français, on ne change pas la langue sans demande');
  assert.equal(I.detectLang({ saved: 'es', navigatorLanguages: ['fr-FR'], fresh: false }), 'es', 'le choix du joueur prime');
  assert.equal(I.detectLang({ saved: null, navigatorLanguages: ['de-DE'], fresh: true }), 'en', 'ni français ni espagnol : l’anglais');
});

console.log('Dictionnaire espagnol : intégrité');
const holes = (s) => [...String(s).matchAll(/\{(\w+)(?::[tw]+)?\}/g)].map((m) => m[1]);
const tags = (s) => [...String(s).matchAll(/<\/?([a-z0-9]+)/gi)].map((m) => m[0].toLowerCase()).sort().join(',');

test('mêmes domaines, mêmes clés (dans le même ordre) que le dictionnaire anglais : aucune entrée manquante, aucune de trop', () => {
  assert.deepEqual(Object.keys(ES), Object.keys(EN));
  for (const part of Object.keys(EN)) assert.deepEqual(Object.keys(ES[part]), Object.keys(EN[part]), 'domaine « ' + part + ' »');
  assert.equal(Object.keys(es).length, Object.keys(en).length);
});
test('chaque traduction est une chaîne (ou une fonction) non vide ; la valeur ne perd aucun trou {x} ni balise HTML de la clé', () => {
  const bad = [];
  for (const [k, v] of Object.entries(es)) {
    if (typeof v !== 'string' && typeof v !== 'function') { bad.push(`${k} : valeur ${typeof v}`); continue; }
    if (typeof v === 'function') continue;
    if (!v.trim()) bad.push(`${k} : vide`);
    const kh = new Set(holes(k)), vh = new Set(holes(v));
    for (const h of vh) if (!kh.has(h)) bad.push(`${k} : trou {${h}} absent de la clé`);
    for (const h of kh) if (!vh.has(h)) bad.push(`${k} : trou {${h}} perdu`);
    if (tags(k) !== tags(v)) bad.push(`${k} : balises HTML différentes (${tags(k)} / ${tags(v)})`);
  }
  assert.deepEqual(bad, [], bad.slice(0, 12).join('\n       '));
});
test('les entrées dont l’anglais est une fonction (pluriels, rangs) sont des fonctions en espagnol, et rendent un texte sans trou resté en place', () => {
  const fnsEn = Object.entries(en).filter(([, v]) => typeof v === 'function').map(([k]) => k);
  assert.ok(fnsEn.length >= 3);
  for (const k of fnsEn) {
    const f = es[k]; assert.equal(typeof f, 'function', k);
    const vars = Object.fromEntries(holes(k).map((h) => [h, h === 'n' || h === 'r' ? '2' : h === 't' ? '01:02.345' : 'x']));
    const out = f(vars);
    assert.ok(typeof out === 'string' && out.length > 3 && !/\{\w+\}|undefined|NaN|\[object/.test(out), k + ' → ' + out);
  }
});
test('pluriels et rangs : « 1 vuelta / 3 vueltas », « 1.º de 10 »', () => {
  assert.equal(es['{n:w} tours']({ n: '1' }), '1 vuelta'); assert.equal(es['{n:w} tours']({ n: '3' }), '3 vueltas');
  assert.match(es['{n:w} pilote classé · ta place : <b>{r:w}</b> ({t}). Chaque temps est vérifié : le serveur rejoue la course avant de l’accepter.']({ n: '1', r: '1', t: '00:50.000' }), /1 piloto clasificado · tu puesto: <b>1\.º<\/b>/);
  assert.match(es['🌍 Classement mondial : {a}{b} sur {c}{d}']({ a: '1', b: 'er', c: '12', d: '' }), /1\.º de 12/);
});
test('une même clé n’est pas traduite de deux façons différentes par deux fichiers', () => {
  const seen = new Map(), bad = [];
  for (const [part, dict] of Object.entries(ES)) for (const [k, v] of Object.entries(dict)) {
    const key = I.norm(k);
    if (seen.has(key) && typeof v === 'string' && seen.get(key).v !== v) bad.push(`${key} : ${seen.get(key).part} « ${seen.get(key).v} » / ${part} « ${v} »`);
    seen.set(key, { part, v });
  }
  assert.deepEqual(bad, []);
});
test('pas de phrase laissée en français : une traduction identique à sa clé n’est tolérée que pour un mot ou deux (noms propres, termes de jeu)', () => {
  const same = Object.entries(es).filter(([k, v]) => typeof v === 'string' && I.norm(k) === I.norm(v) && I.norm(k).split(' ').length > 2);
  assert.deepEqual(same.map(([k]) => k), []);
});
// Marques du français que l'espagnol n'a pas (lettres, mots-outils) : une valeur qui en contient est une traduction oubliée ou à moitié faite.
const FR_ONLY = /[èêàçùœâîôû]|(^|[^A-Za-zÀ-ÿ])(une|des|du|est|pas|pour|avec|sans|dans|qui|cette|ton|ta|tes|vous|nous|mon|mes|ou|et)([^A-Za-zÀ-ÿ]|$)/i;
test('aucune traduction ne contient de français reconnaissable (lettres et mots-outils propres au français), hors noms propres déclarés', () => {
  const OK = new Set(['Chakra Petch', 'three.js']);
  const bad = Object.entries(es).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, v.replace(/<[^>]*>/g, ' ').replace(/\{\w+(?::[tw]+)?\}/g, ' ')]).filter(([, v]) => FR_ONLY.test(v) && ![...OK].some((o) => v.includes(o)));
  assert.deepEqual(bad.map(([k, v]) => `${k} → ${v}`), [], `${bad.length} traduction(s) à vérifier :\n       ` + bad.slice(0, 10).map(([k, v]) => `${k} → ${v}`).join('\n       '));
});
test('les clés sont normalisées (pas de blancs doubles ni en bordure)', () => {
  assert.deepEqual(Object.keys(es).filter((k) => k !== I.norm(k)), []);
});

console.log('Couverture (espagnol)');
reset('es'); I.register(es);
test('index.html : tout texte et toute infobulle statiques sont traduits', () => {
  const src = readFileSync(join(root, 'index.html'), 'utf8');
  const body = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));
  const NOT_TEXT = new Set([GAME_NAME, 'Français', 'English', 'Español']);
  const missing = htmlCandidates(body, 'html', (h) => covered(I.norm(h)))
    .filter((c) => candidate(c.text, c.kind) && !NOT_TEXT.has(I.norm(c.text)) && !covered(I.norm(c.text)))
    .map((c) => `ligne ${body.slice(0, c.at).split('\n').length} : ${I.norm(c.text)}`);
  assert.deepEqual(missing, [], `${missing.length} texte(s) sans traduction :\n       ` + missing.slice(0, 10).join('\n       '));
});
test('données : circuits, décors, obstacles, profils, chapitres, médailles, cosmétiques (séries de décor comprises), pièces, familles, décorations, leçons, titres', async () => {
  const mods = await Promise.all(['tracks', 'themes', 'obstacles', 'career', 'medals', 'cosmetics', 'pieces', 'decoData', 'families', 'decoPackData', 'ambiance', 'difficulty', 'rewards', 'academy', 'academyMech', 'mechanics', 'skills'].map((m) => import(`../js/${m}.js`).catch(() => ({}))));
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
  const technical = [...miss].filter((s) => /^[-\d.]+$|^[a-z]+$/.test(s));
  for (const t of technical) miss.delete(t);
  assert.deepEqual([...miss], [], `${miss.size} texte(s) de données sans traduction : ` + [...miss].slice(0, 10).join(' | '));
});
test('messages de course et objectifs : traduits, avec leurs valeurs', async () => {
  const { MSG } = await import('../js/hudMessages.js');
  const { GOALS, goalLabel } = await import('../js/career.js');
  const { BUILTIN_TRACKS } = await import('../js/tracks.js');
  assert.equal(I.translate(MSG.lap(2, 3)[0]), 'Vuelta 2/3');
  assert.equal(I.translate(MSG.missing(3)[0]), '3 puntos de control omitidos');
  assert.equal(I.translate(GOALS.perfect.label(2)), '2 aterrizajes perfectos');
  assert.equal(I.translate(GOALS.vehicle.label('glider')), 'Cruzar la meta en ala delta');
  const left = BUILTIN_TRACKS.map((d) => [d.id, goalLabel(d.goal)]).filter(([, s]) => !I.hasTranslation(s) && I.translate(s) === s);
  assert.deepEqual(left, [], 'objectifs sans traduction : ' + left.map((x) => x.join(' : ')).join(' | '));
  assert.equal(I.translate('Chapitre 3'), 'Capítulo 3');
  assert.equal(I.translate('3 pièces · 2×3'), '3 piezas · 2×3');
  assert.equal(I.translate('1 pièce · 1×1'), '1 pieza · 1×1');
  assert.equal(I.translate('Rejouer <kbd>Y / Entrée</kbd>'), 'Jugar de nuevo <kbd>Y / Intro</kbd>');
});
test('textes de la logique des circuits (logicText.js) : un jeu complet en espagnol', () => {
  const track = { groups: {} };
  assert.equal(I.getLang(), 'es');
  assert.equal(describeEvent(['start'], track), 'Al inicio');
  assert.equal(describeEvent(['lap', 2], track), 'Al inicio de la vuelta 2');
  assert.ok(VEH_LABEL);
  I.setLang('fr'); assert.equal(describeEvent(['start'], track), 'Au départ'); I.setLang('es');
});

finish('Tous les tests de l’espagnol passent.');
