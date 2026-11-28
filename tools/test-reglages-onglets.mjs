// REC-011 : deux onglets sur le même navigateur n'écrasent plus leurs réglages : node tools/test-reglages-onglets.mjs   (npm test)
//   - mergeSettings (pure) : ce qui est changé ici gagne, le reste prend la valeur stockée par l'autre onglet, une suppression locale est écrite ;
//   - deux « onglets » (deux instances du module storage.js sur un même stockage simulé) : chacun change un réglage différent, rien n'est perdu ;
//     le même réglage changé des deux côtés : le dernier qui enregistre gagne, sans mélange ; absorbSettings (évènement « storage ») reprend ce que l'autre a écrit ;
//   - un stockage plein : la base de comparaison ne bouge pas, le réglage est réécrit à l'enregistrement suivant.
import assert from 'node:assert/strict';
import { test, finish } from './harness.mjs';

const data = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => (data.has(k) ? data.get(k) : null),
  setItem: (k, v) => { if (full) throw new Error('QuotaExceededError'); data.set(k, String(v)); },
  removeItem: (k) => { data.delete(k); },
  key: (i) => [...data.keys()][i] ?? null,
  get length() { return data.size; },
};
const tab = async (n) => import('../js/storage.js?tab=' + n);
const stored = () => JSON.parse(data.get('shardway.settings'));

console.log('mergeSettings (pure)');
const A = await tab('pure');
test('changé ici : gagne ; inchangé ici : valeur de l\'autre onglet ; clé supprimée ici : retirée', () => {
  const base = { volume: 1, fovAdd: 0, x: 1 }, local = { volume: 1, fovAdd: 7 }, stored_ = { volume: 0.31, fovAdd: 0, x: 1 };
  const r = A.mergeSettings(local, base, stored_);
  assert.deepEqual(r.merged, { volume: 0.31, fovAdd: 7 });
  assert.deepEqual(r.changedHere.sort(), ['fovAdd', 'x']);
  assert.deepEqual(r.takenFromOutside, ['volume']);
});
test('valeur par défaut pas encore stockée : gardée ; objets imbriqués comparés par valeur', () => {
  const r = A.mergeSettings({ keys: { a: ['KeyA'] }, nouveau: 5 }, { keys: { a: ['KeyA'] }, nouveau: 5 }, { keys: { a: ['KeyA'] } });
  assert.deepEqual(r.merged, { keys: { a: ['KeyA'] }, nouveau: 5 });
  assert.deepEqual(r.takenFromOutside, []);
});

console.log('Deux onglets');
await test('chacun change un réglage différent : les deux sont gardés, et chaque onglet reprend l\'autre', async () => {
  data.clear();
  const T1 = await tab(1), T2 = await tab(2);
  const s1 = T1.loadSettings(), s2 = T2.loadSettings();
  s1.fovAdd = 7; T1.saveSettings(s1);
  s2.volume = 0.31; T2.saveSettings(s2);                        // (avant : écrasait fovAdd par l'ancienne valeur lue à l'ouverture)
  assert.equal(stored().fovAdd, 7, 'le champ de vision du premier onglet est resté');
  assert.equal(stored().volume, 0.31);
  assert.equal(s2.fovAdd, 7, 'le second onglet a repris le champ de vision (en place)');
  const taken = T1.absorbSettings(s1);                           // évènement « storage » reçu par le premier onglet
  assert.deepEqual(taken, ['volume']);
  assert.equal(s1.volume, 0.31);
  assert.deepEqual(T1.absorbSettings(s1), [], 'rien de nouveau : rien à reprendre');
});
await test('le même réglage changé des deux côtés : le dernier qui enregistre gagne, rien d\'autre ne bouge', async () => {
  data.clear();
  const T1 = await tab(3), T2 = await tab(4);
  const s1 = T1.loadSettings(), s2 = T2.loadSettings();
  s1.volume = 0.2; s1.fovAdd = 5; T1.saveSettings(s1);
  s2.volume = 0.9; T2.saveSettings(s2);
  assert.equal(stored().volume, 0.9);
  assert.equal(stored().fovAdd, 5);
});
await test('plusieurs enregistrements de suite dans le même onglet restent justes (la base suit)', async () => {
  data.clear();
  const T1 = await tab(5), T2 = await tab(6);
  const s1 = T1.loadSettings(), s2 = T2.loadSettings();
  s1.volume = 0.4; T1.saveSettings(s1);
  s1.volume = 0.5; T1.saveSettings(s1);
  s2.fovAdd = 3; T2.saveSettings(s2);
  assert.equal(stored().volume, 0.5, 'la seconde valeur du premier onglet n\'est pas écrasée par une base périmée');
  assert.equal(s2.volume, 0.5);
});
await test('stockage plein : l\'écriture échoue sans exception, la modification est écrite dès qu\'il y a de la place', async () => {
  data.clear();
  const T1 = await tab(7);
  const s1 = T1.loadSettings();
  full = true; s1.volume = 0.12; T1.saveSettings(s1); full = false;
  assert.ok(!data.has('shardway.settings') || stored().volume !== 0.12);
  T1.saveSettings(s1);
  assert.equal(stored().volume, 0.12, 'réécrit à l\'enregistrement suivant : la base n\'a pas avancé pendant l\'échec');
});
await test('portée : la clé écoutée est celle des réglages de la portée courante', async () => {
  const T1 = await tab(8);
  assert.equal(T1.settingsStorageKey(), 'shardway.settings');
});

finish('Tous les tests des réglages à deux onglets passent.');
