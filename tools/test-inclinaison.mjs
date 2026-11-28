// Direction par inclinaison du téléphone (COMPLETE-024) : node tools/test-inclinaison.mjs   (npm test)
// Le calcul (js/tilt.js : neutre, zone morte, plage, lissage, axe selon l'écran), son branchement dans Input.drive (priorités), les réglages par défaut, et surtout la validation de la fiche :
// une course PILOTÉE À L'INCLINAISON est quantifiée et enregistrée comme les autres (quantSteer, InputRecorder inchangés) et se REJOUE À L'IDENTIQUE (même temps) par la vérification du serveur.
// Le capteur réel, l'autorisation du navigateur et l'affichage : tools/test-browser-inclinaison.mjs ; le ressenti sur un vrai téléphone : essai manuel (docs/CHANGELOG).
import assert from 'node:assert/strict';
import { test, finish } from './harness.mjs';
globalThis.window ??= { addEventListener() {} };
const { TiltSteer, tiltSteer, wheelAngle, cleanTilt, TILT_DEFAULTS, TILT_LIMITS } = await import('../js/tilt.js');
const { Input, defaultKeys, defaultPad } = await import('../js/input.js');
const { quantSteer, InputRecorder, GhostRunner } = await import('../js/replay.js');
const { verifyRun, replayTime } = await import('../js/verify.js');
const { keyOf } = await import('./seed-officiels.mjs');
const { BUILTIN_TRACKS, buildBuiltin } = await import('../js/tracks.js');
const { DEFAULT_SETTINGS } = await import('../js/storage.js').then((m) => ({ DEFAULT_SETTINGS: m.loadSettings() }));
const { PHYS_VER } = await import('../js/version.js');

console.log('Calcul');
test('désactivée par défaut ; réglages par défaut sains', () => {
  assert.equal(DEFAULT_SETTINGS.tilt, false);
  assert.deepEqual(cleanTilt(DEFAULT_SETTINGS), TILT_DEFAULTS);
  const t = new TiltSteer(); t.feed({ beta: 0, gamma: 40 }, 0);
  assert.equal(t.value(), 0, 'désactivée : toujours 0');
});
test('zone morte, plage, sens, continuité (aucun saut à la sortie de la zone morte)', () => {
  const c = { deadzone: 4, range: 30, invert: false };
  assert.equal(tiltSteer(0, c), 0); assert.equal(tiltSteer(4, c), 0); assert.equal(tiltSteer(-4, c), 0);
  assert.ok(tiltSteer(4.01, c) > 0 && tiltSteer(4.01, c) < 0.001, 'continu à la sortie de la zone morte');
  assert.equal(tiltSteer(30, c), 1); assert.equal(tiltSteer(90, c), 1); assert.equal(tiltSteer(-90, c), -1);
  assert.ok(Math.abs(tiltSteer(17, c) - 0.5) < 1e-9, 'linéaire entre les deux');
  assert.equal(tiltSteer(20, { ...c, invert: true }), -tiltSteer(20, c));
  let prev = -2; for (let d = -40; d <= 40; d += 0.5) { const v = tiltSteer(d, c); assert.ok(v >= prev - 1e-12 && v >= -1 && v <= 1); prev = v; }
});
test('valeurs absurdes : jamais NaN ni hors de -1..1, zone morte plus grande que la plage tolérée', () => {
  for (const d of [NaN, Infinity, -Infinity, undefined, null, 'x']) assert.equal(tiltSteer(d), 0);
  const v = tiltSteer(50, { deadzone: 100, range: 10, invert: false });
  assert.ok(Number.isFinite(v) && Math.abs(v) <= 1);
  assert.deepEqual(cleanTilt({ tiltDeadzone: 999, tiltRange: -4, tiltInvert: 'oui' }), { deadzone: TILT_LIMITS.deadzone[1], range: TILT_LIMITS.range[0], invert: false });
  assert.deepEqual(cleanTilt({ tiltDeadzone: 'abc', tiltRange: null }), { deadzone: TILT_DEFAULTS.deadzone, range: TILT_DEFAULTS.range, invert: false });
  assert.deepEqual(cleanTilt(null), TILT_DEFAULTS);
});
test('l’axe suit l’écran : portrait = gamma, paysage = ±beta, portrait inversé = -gamma ; mesure absente = null', () => {
  const ev = { beta: 70, gamma: 12 };
  assert.equal(wheelAngle(ev, 0), 12); assert.equal(wheelAngle(ev, 90), 70); assert.equal(wheelAngle(ev, 270), -70); assert.equal(wheelAngle(ev, 180), -12);
  assert.equal(wheelAngle(ev, 360), 12); assert.equal(wheelAngle(ev, -90), -70);
  for (const bad of [null, undefined, {}, { beta: null, gamma: null }, { beta: NaN, gamma: 1 }, { beta: 1, gamma: 'x' }]) assert.equal(wheelAngle(bad, 0), null);
});
test('neutre : le premier angle (ou le calibrage) est le « tout droit » ; changer d’orientation d’écran le réinitialise ; lissage progressif ; silence = centre', () => {
  const t = new TiltSteer(); t.enable(true);
  t.feed({ beta: 80, gamma: 0 }, 90);
  assert.equal(t.value(), 0, 'le premier angle est le neutre');
  for (let i = 0; i < 40; i++) t.feed({ beta: 110, gamma: 0 }, 90);
  assert.ok(t.value() > 0.95, 'incliné de 30° : à fond');
  t.calibrate();
  assert.equal(t.value(), 0, 'calibré : la position actuelle est le tout droit');
  t.feed({ beta: 70, gamma: 0 }, 90);
  assert.ok(t.value() < 0 && t.value() > -0.5, 'lissé : le volant n’est pas passé d’un coup à l’autre bord');
  t.silence(); assert.equal(t.value(), 0);
  t.feed({ beta: 0, gamma: 20 }, 0);
  assert.equal(t.value(), 0, 'écran retourné en portrait : nouveau neutre');
  t.enable(false); assert.equal(t.value(), 0); assert.equal(t.has(), false);
  assert.equal(new TiltSteer().calibrate(), false, 'rien à calibrer sans mesure');
});

console.log('Branchement dans les commandes');
const fresh = () => { const i = new Input(); i.setBindings(defaultKeys(), defaultPad()); return i; };
test('Input.drive : sans inclinaison branchée, rien ne change ; avec, le volant suit l’inclinaison ; une touche, le pouce ou une manette gardent la priorité', () => {
  const i = fresh();
  assert.equal(i.tilt, null); assert.equal(i.drive().steer, 0);
  const t = new TiltSteer(); t.enable(true); t.feed({ beta: 0, gamma: 0 }, 0); for (let k = 0; k < 40; k++) t.feed({ beta: 0, gamma: 20 }, 0);
  i.tilt = t;
  assert.ok(i.drive().steer > 0.5);
  i.touch.left = true; assert.equal(i.drive().steer, -1, 'le bouton ◀ l’emporte'); i.touch.left = false;
  i.touch.analog = 0.2; assert.equal(i.drive().steer, 0.2, 'le pouce l’emporte'); i.touch.analog = null;
  t.enable(false); assert.equal(i.drive().steer, 0, 'désactivée : rien');
});

console.log('Enregistrement et rejeu');
test('la commande d’inclinaison est quantifiée au centième et enregistrée comme les autres', () => {
  const t = new TiltSteer(); t.enable(true); t.feed({ beta: 0, gamma: 0 }, 0);
  const rec = new InputRecorder(); const seen = [];
  for (let k = 0; k < 200; k++) {
    t.feed({ beta: 0, gamma: 25 * Math.sin(k / 15) + 0.37 * Math.sin(k * 7.3) }, 0);
    const q = quantSteer(t.value()); seen.push(q);
    assert.equal(Math.round(q * 100) / 100, q, 'au centième');
    rec.push({ steer: q, throttle: true, brake: false }, false);
  }
  assert.equal(rec.length, 200); assert.ok(seen.some((v) => v > 0.3) && seen.some((v) => v < -0.3));
});
test('une course PILOTÉE À L’INCLINAISON se rejoue à l’identique : même temps par la vérification du serveur (le volant d’un pilote automatique est converti en angle de téléphone, bruité, passé par le calcul d’inclinaison puis quantifié)', () => {
  const def = BUILTIN_TRACKS[0], track = buildBuiltin(def);
  const g = new GhostRunner(track, { bot: true, latK: 0.8, pace: null });
  const tilt = new TiltSteer(); tilt.enable(true); tilt.configure({ deadzone: 0, range: 30, invert: false });
  tilt.feed({ beta: 0, gamma: 0 }, 0);
  const rec = new InputRecorder(); const control = g.bot.control.bind(g.bot);
  let n = 0, prng = 12345;
  const rnd = () => { prng = (prng * 1664525 + 1013904223) >>> 0; return prng / 4294967296 - 0.5; };
  g.bot.control = (phys) => {
    const c = control(phys);
    tilt.smooth = null;                      // pas de lissage : on rejoue la consigne du bot, bruitée comme un capteur (±0,2°)
    tilt.feed({ beta: 0, gamma: c.steer * 30 + rnd() * 0.4 }, 0);
    const q = { steer: quantSteer(tilt.value()), throttle: !!c.throttle, brake: !!c.brake, drift: false, respawn: !!c.respawn };
    rec.push(q, q.respawn); n++;
    return q;
  };
  let respawns = 0; const rewind = g.sim.rewind.bind(g.sim); g.sim.rewind = (...a) => { respawns++; return rewind(...a); };
  while (!g.done && g.k < 40000) g.step();
  assert.ok(g.logic.finished, 'la course à l’inclinaison atteint l’arrivée');
  const inputs = rec.encode(), time = g.logic.time;
  assert.ok(n > 100);
  const v = verifyRun({ trackKey: keyOf(def), inputs, time, physVer: PHYS_VER });
  assert.ok(v.ok, 'la vérification du serveur accepte la course à l’inclinaison : ' + (v.error || ''));
  assert.equal(v.time, time, 'rejeu : exactement le même temps');
  assert.equal(replayTime(track, inputs), time, 'rejeu direct : le même temps encore');
  assert.equal(verifyRun({ trackKey: keyOf(def), inputs, time, physVer: PHYS_VER }).time, time, 'et ainsi de suite (déterministe)');
  console.log(`       (${n} pas, ${time.toFixed(3)} s, ${respawns} réapparition(s))`);
});

await finish('Tous les tests de la direction par inclinaison passent.');
