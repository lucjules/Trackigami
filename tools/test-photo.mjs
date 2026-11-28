// Mode photo (COMPLETE-020) : nom de fichier, lecture du canvas, téléchargement : node tools/test-photo.mjs   (npm test)
// La mise en scène (caméra libre, interface masquée, aucune écriture dans la course) est démontrée dans un vrai navigateur : tools/test-browser-photo.mjs.
import assert from 'node:assert/strict';
import { test, finish } from './harness.mjs';
import { photoFileName, photoSupported, canvasToPng, savePhoto } from '../js/photo.js';
import { FILE_PREFIX } from '../js/version.js';

test('nom de fichier : préfixe du jeu, « photo », circuit nettoyé (accents, symboles), minutes et secondes du replay, extension .png', () => {
  assert.equal(FILE_PREFIX, 'trackigami');
  assert.equal(photoFileName('Éclats d’Été !', 75.9), 'trackigami-photo-eclats-d-ete-1m15s.png');
  assert.equal(photoFileName('', 0), 'trackigami-photo-replay-0m00s.png');
  assert.equal(photoFileName(null, NaN), 'trackigami-photo-replay-0m00s.png');
  assert.equal(photoFileName('../../etc/passwd', 5), 'trackigami-photo-etc-passwd-0m05s.png');
  assert.ok(photoFileName('x'.repeat(200), 1).length < 80);
  assert.match(photoFileName('<script>', -3), /^trackigami-photo-script-0m00s\.png$/);
});
test('lecture du canvas : refus sans toBlob, refus d’une image vide, PNG sinon', async () => {
  assert.equal(photoSupported(null), false); assert.equal(photoSupported({}), false);
  await assert.rejects(canvasToPng({}), /pas disponible/);
  await assert.rejects(canvasToPng({ toBlob: (cb) => cb(null) }), /pas pu être créée/);
  await assert.rejects(canvasToPng({ toBlob: (cb) => cb(new Blob([])) }), /pas pu être créée/);
  const b = await canvasToPng({ toBlob: (cb, type) => { assert.equal(type, 'image/png'); cb(new Blob(['x'], { type })); } });
  assert.equal(b.size, 1);
});
test('savePhoto : propose le fichier au téléchargement sous le bon nom', async () => {
  const links = [];
  globalThis.URL.createObjectURL ??= () => 'blob:test'; globalThis.URL.revokeObjectURL ??= () => {};
  globalThis.document = { body: { appendChild() {} }, createElement: () => { const a = { click() { links.push(a.download); }, remove() {} }; return a; } };
  const f = await savePhoto({ toBlob: (cb) => cb(new Blob(['png'])) }, 'Canyon', 61);
  assert.equal(f, 'trackigami-photo-canyon-1m01s.png'); assert.deepEqual(links, [f]);
  delete globalThis.document;
});
await finish('Tous les tests du mode photo passent.');
