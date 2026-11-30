// Multijoueur dans la course : voitures des autres joueurs et envoi de l'état local.
// Ces méthodes s'ajoutent au prototype de RaceSession (voir race.js) : `this` est l'instance.
import { RemoteCar } from '../remoteCar.js';
import { F_BOOST, F_GROUNDED, SEND_EVERY_STEPS } from '../net/snapshot.js';
import { DT } from '../constants.js';
import { checkpointProgress, legFraction } from '../net/progress.js';
import { PIECES, tileCenter } from '../pieces.js';
import { PRIO } from '../hudMessages.js';
import { DEFAULT_LOADOUT } from '../cosmetics.js';
import { softCollide, presentState, PROTECT_S, yawKick } from '../net/collide.js';
import * as THREE from '../vendor/three.module.min.js';
import { ProgressTracker, gridSpawn } from '../net/progress.js';
import { botsOnGrid, botLabel, laneRoom } from '../net/bots.js';
import { GhostRunner, newGhostPose } from '../replay.js';
import { createCar } from '../carModel.js';
import { makeNameLabel } from '../remoteCar.js';

const LATE_MS = 1000, LATE_COUNTDOWN_MS = 3000;     // TECH-089 (d) : moins de 1 s avant le départ prévu quand la course est prête : décompte complet de 3 s
const GONE_MS = 1000;        // après le retrait de sa voiture (retour au salon), les paquets d'avant d'un joueur sont ignorés pendant 1 s (ceux qui étaient en route)
export const netMethods = {
  // ---- Multijoueur : voitures des autres joueurs (RemoteCar), alimentées par les paquets WebRTC ----------------------------
  // TECH-009 (TRANS-06) : une voiture distante naît à l'arrivée d'un membre en course (évènement « members ») ou à son premier paquet, et renaît après un départ suivi
  // d'un retour (même identifiant). Avant, elles étaient créées une seule fois d'après room.list au départ : un arrivant (ou un revenu) restait invisible.
  _setupRemotes() {
    const room = this.multi.room;
    this._gone = new Map();          // id → { t, at } : joueur revenu au salon (voiture retirée) ; ses paquets encore en route sont ignorés
    this._onSnap = (id, snap, now) => {
      let rc = this.remote.get(id);
      if (!rc) {
        const g = this._gone.get(id);
        if (g && now - g.at < GONE_MS && snap.t <= g.t) return;      // paquet d'avant son retour au salon, arrivé après : pas de voiture fantôme d'une demi-seconde
        rc = this._addRemote(id);
      }
      if (rc) rc.push(snap, now);
    };
    this._onLeft = (id) => this._dropRemote(id);
    this._onMembers = () => this._syncRemotes();
    room.on('snapshot', this._onSnap);
    room.on('left', this._onLeft);
    room.on('members', this._onMembers);
    for (const m of room.list) if (!m.self) this._addRemote(m.id);
    this._setupBots();
  },

  // ---- Bots (0.32.0, net/bots.js) -------------------------------------------------------------------------------------------
  // Chaque bot de la grille est une seconde simulation déterministe (le pilote automatique, à son rythme), partie de SA place sur la grille au même « GO » que
  // tout le monde : chaque joueur voit donc le même bot au même endroit. Son horloge (botTick) avance à chaque pas de course, arrivée du joueur comprise.
  // Course libre (0.32.0) : les bots sont des FANTÔMES à battre, partis du départ à chaque essai (comme le fantôme de médaille), qui suivent le chrono du joueur ; leur
  // temps est calculé d'avance, un peu à chaque image (_aheadBots), et s'affiche au tableau de la salle.
  _setupBots() {
    this.bots = [];
    this.botTick = 0; this._packK = 0; this._botSnap = null;
    const cup = this.cup, path = this.track && this.track.path;
    const list = cup ? cup.bots : this.multi.bots;
    if (!Array.isArray(list) || !list.length || !path) return;
    if (cup && !Array.isArray(cup.roster)) return;
    for (const b of botsOnGrid(cup ? cup.roster : list.map((x) => x.id), list, this.multi.trackId, !!cup)) {
      const runner = new GhostRunner(this.track, { bot: true, latK: 0.8, pace: b.pace, driver: { ...b.driver, laneRoom: laneRoom(this.track) }, ...(cup ? { spawnAt: (lg) => gridSpawn(lg.spawnPoint(), b.slot, cup.count) } : {}) });
      const car = cup ? createCar(b.color) : createCar(null, { ghost: true, ghostColor: b.color });
      const label = makeNameLabel(botLabel(b.name));
      if (label) car.group.add(label);
      this.app.scene.add(car.group);
      this.bots.push({ ...b, runner, car, label, q: new THREE.Quaternion(), pq: new THREE.Quaternion(), pose: newGhostPose(), pose0: newGhostPose(), tracker: new ProgressTracker(path), prog: 0, reported: false, doneAt: null, lastSteps: null });
    }
  },

  // Une image : chaque bot à son pas de course (botTick), interpolé comme les fantômes ; à l'arrivée, son temps est noté dans la salle (le même chez tous).
  // Course libre : temps des bots calculés d'avance, 150 pas par image au plus pour tous, 60 par bot (l'historique du fantôme garde ce qui est déjà calculé : l'affichage
  // relit le passé, il ne recalcule rien).
  _aheadBots() {
    const alive = this.bots.filter((b) => !b.runner.done).length;
    if (alive) this._stepBots(this._packK + Math.max(1, Math.floor(150 / alive)));
    for (const b of this.bots) {
      if (b.reported) continue;
      if (b.runner.done) {
        b.reported = true;
        if (b.runner.logic.finished && this.multi && !this.multi.room.closed) this.multi.room.noteBotResult(b.id, b.name, b.runner.logic.steps);
      }
    }
  },

  // (0.34.0) Les bots avancent ENSEMBLE, pas à pas : avant chaque pas, chacun reçoit la position des autres au même instant (Autopilot.traffic) pour les doubler ou
  // les suivre sans leur rouler dedans. L'ordre est celui de la grille, le même chez tous : la simulation reste identique sur toutes les machines.
  _stepBots(k) {
    const bots = this.bots;
    if (!bots || !bots.length) return;
    const snap = this._botSnap || (this._botSnap = bots.map(() => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, done: false })));
    bots.forEach((b, i) => { if (b.runner.bot) { b.runner.bot.traffic = snap; b.runner.bot.trafficSelf = i; } });
    while (this._packK < k) {
      let alive = 0;
      for (let i = 0; i < bots.length; i++) {
        const r = bots[i].runner, ph = r.phys, o = snap[i];
        o.x = ph.pos.x; o.y = ph.pos.y; o.z = ph.pos.z; o.vx = ph.vel.x; o.vz = ph.vel.z; o.done = r.done;
        if (!r.done) alive++;
      }
      if (!alive) { this._packK = k; break; }
      for (const b of bots) if (!b.runner.done) b.runner.step();
      this._packK++;
    }
  },

  _renderBots(alpha, dt = 0) {
    if (!this.bots || !this.bots.length) return;
    const free = !this.cup;
    if (free) this._aheadBots();
    const k = free ? (this.state === 'countdown' ? 0 : this.logic.steps) : this.botTick, now = performance.now();
    this._stepBots(k);                                   // (course libre : déjà calculés d’avance, sauf si le joueur a rattrapé le calcul)
    for (const b of this.bots) {
      const p = b.runner.poseAt(k, b.pose);
      if (!free && b.runner.done && !b.reported) {
        b.reported = true; b.doneAt = now;
        if (b.runner.logic.finished && this.multi && !this.multi.room.closed) this.multi.room.botFinish(b.id, b.runner.logic.steps);
      }
      if (!free) b.prog = b.runner.done ? (b.runner.logic.finished ? 1 : b.prog) : (b.tracker.update(b.runner.phys.pos, b.tracker.lapRange(b.runner.logic.lap, b.runner.logic.laps)) || 0);
      const g = b.car.group;
      // Arrivé : la voiture reste visible un instant sur la ligne, puis s'efface (comme une voiture rentrée au stand). Course libre : le fantôme s'efface à SON arrivée.
      g.visible = free ? !p.done && this.app.settings.ghost !== false : !(b.doneAt != null && now - b.doneAt > 1500);
      if (!g.visible) continue;
      this._ghostQuat(p, b.q);
      this._ghostQuat(b.runner.poseAt(Math.max(0, k - 1), b.pose0), b.pq);
      const a = this.state === 'countdown' ? 1 : alpha;
      g.position.set(p.prev.x + (p.pos.x - p.prev.x) * a, p.prev.y + (p.pos.y - p.prev.y) * a, p.prev.z + (p.pos.z - p.prev.z) * a);
      g.quaternion.slerpQuaternions(b.pq, b.q, a);
      // (0.33.0) bot percuté : recul visuel qui s'amortit en ~0,3 s (affichage seulement)
      if (b.nudge) { const f = Math.exp(-(now - b.nudge.at) / 140); if (f < 0.02) b.nudge = null; else { g.position.x += b.nudge.x * f; g.position.z += b.nudge.z * f; } }
      this._ghostVehicle(b.car, p.vehicle, Math.abs(k - (b.lastSteps ?? k)) > 2);
      b.lastSteps = k;
      b.car.update(dt, now / 1000);
    }
  },

  _disposeBots() {
    for (const b of this.bots || []) { if (b.label) { b.label.userData.map.dispose(); b.label.removeFromParent(); } b.car.dispose(); }
    this.bots = [];
  },

  // Voiture d'un membre de la salle (null : inconnu, soi-même, autre version).
  _addRemote(id) {
    const room = this.multi.room;
    if (this.remote.has(id)) return this.remote.get(id);
    const m = room.members.get(id);
    if (!m || id === room.selfId || m.link === 'incompatible') return null;
    // (0.13.1) à son apparence ; une vraie voiture dans une course à départ commun (championnat), un fantôme de sa couleur en course libre. Couleur de repli : son
    // rang dans la liste triée des identifiants (la même chez tous tant que la salle ne change pas).
    // TECH-088 : la règle « voitures identiques » vaut pour TOUTES les voitures (race.js l'applique à la mienne) : l'apparence d'origine, pas celle annoncée.
    const ids = room.list.map((x) => x.id).sort(), same = !!(room.rules && room.rules.sameCars);
    const rc = new RemoteCar(this.app.scene, { id, name: m.name, colorIndex: Math.max(0, ids.indexOf(id)), car: same ? DEFAULT_LOADOUT : m.car, opaque: !!this.cup },
      { onTeleport: (pos) => this.app.particles.burst(pos.x, pos.y + 1.5, pos.z, 16, 6, 0.5, 0.6, '#9fe3ff', 0) });
    this.remote.set(id, rc);
    return rc;
  },

  _dropRemote(id, now = null) {
    const rc = this.remote.get(id);
    if (!rc) return;
    if (now != null && rc.buffer.latest) this._gone.set(id, { t: rc.buffer.latest.t, at: now });
    rc.dispose(); this.remote.delete(id);
  },

  _roomNow() { const r = this.multi.room; return typeof r.now === 'function' ? r.now() : performance.now(); },

  // La salle a changé : un membre arrivé (ou revenu) EN COURSE et relié a sa voiture (cachée jusqu'à son premier paquet) ; un membre parti perd la sienne, comme
  // un membre revenu au salon (présence racing: false) dont plus aucun paquet n'arrive (TECH-043).
  _syncRemotes(now = this._roomNow()) {
    const room = this.multi.room;
    for (const m of room.members.values()) if (m.racing && m.link === 'open' && !this.remote.has(m.id)) this._addRemote(m.id);
    for (const [id, rc] of [...this.remote]) {
      const m = room.members.get(id);
      if (!m) this._dropRemote(id);
      else if (m.racing === false && !rc.buffer.fresh(now)) this._dropRemote(id, now);
    }
  },

  // Voiture « vivante » (TECH-043) : un paquet depuis moins de STALE_MS, un lien ouvert, un joueur en course. Sinon elle est masquée et hors des collisions.
  _remoteLive(id, rc, now) {
    const m = this.multi.room.members.get(id);
    return !!m && m.link === 'open' && m.racing !== false && rc.ready && rc.buffer.fresh(now);
  },

  // Une image : chaque voiture distante suit son tampon d'interpolation ; seules les vivantes sont montrées.
  _updateRemotes(now, camPos) {
    for (const [id, rc] of this.remote) {
      rc.update(now, camPos);
      rc.live = this._remoteLive(id, rc, now);
      if (!rc.live) rc.group.visible = false;
    }
    this._syncRemotes(now);
  },

  // Fin de session (dispose, construction interrompue) : écouteurs retirés, voitures libérées.
  _teardownRemotes() {
    const room = this.multi && this.multi.room;
    if (room && this._onSnap) { room.off('snapshot', this._onSnap); room.off('left', this._onLeft); room.off('members', this._onMembers); }
    for (const rc of this.remote ? this.remote.values() : []) rc.dispose();
    if (this.remote) this.remote.clear();
    this._disposeBots();
  },

  // État de la voiture locale, envoyé aux autres (20 fois par seconde, et à chaque téléportation / arrivée).
  _sendNet(extraFlags = 0) {
    if (!this.multi || this.multi.room.closed) return;
    const p = this.phys, q = this.quat;
    this.multi.room.sendSnapshot({
      steps: this.netTick,
      pos: p.pos, quat: q, vel: p.vel, vehicle: p.vehicle,
      flags: extraFlags | (p.boost > 0 ? F_BOOST : 0) | (p.grounded ? F_GROUNDED : 0),
      tele: this.teleSeq, cp: this.logic.collected.size, lap: this.logic.lap, prog: this.prog,
    });
  },

  // TECH-089 (b) : pendant le décompte les pas de course ne tournent pas, donc rien n'était envoyé : les voitures de la grille restaient invisibles jusqu'au GO. L'état
  // (la voiture à sa place sur la grille) part au même rythme qu'en course, à l'horloge d'envoi (netTick avance avec le temps réel, comme pendant la course).
  _netIdle(dt) {
    this._netAcc = Math.min(0.25, (this._netAcc || 0) + (Number.isFinite(dt) ? Math.max(0, dt) : 0));
    while (this._netAcc >= DT) {
      this._netAcc -= DT;
      if (++this.netTick % SEND_EVERY_STEPS === 0) this._sendNet();
    }
  },

  // Heure locale du GO (départ commun). TECH-089 (d) : un circuit plus long à charger que le délai de départ donnait un GO immédiat, sans décompte ; si la course est
  // prête moins de LATE_MS avant le départ prévu (ou après), le décompte recommence : 3, 2, 1, GO (ce joueur part un peu après les autres ; son chrono est le sien).
  // Fixée à la première image du décompte.
  _startAt() {
    if (this._goAt == null) { const now = performance.now(), at = this.multi.startLocal; this._goAt = at - now < LATE_MS ? now + LATE_COUNTDOWN_MS : at; }
    return this._goAt;
  },

  // Avancement sur le circuit (0 à 1) : sur la ligne centrale du circuit quand il en a une, sinon d'après les checkpoints franchis.
  _updateProgress() {
    const lg = this.logic;
    if (this.state === 'finished' && !this._dnf) this.prog = 1;
    else if (this.progress.available) this.prog = Math.min(0.999, this.progress.update(this.phys.pos, this.progress.lapRange(lg.lap, lg.laps), this._jumped));
    else this.prog = Math.min(0.999, checkpointProgress(lg.collected.size, lg.cps.length, lg.lap, lg.laps, this._legFrac()));
    this._jumped = false;
  },

  // TECH-089 (c) : sans ligne centrale, la part du tronçon en cours : du dernier point de passage (point de retour : départ, checkpoint, ligne) vers le checkpoint restant
  // le plus proche, ou l'arrivée quand ils sont tous pris (les checkpoints se prennent dans n'importe quel ordre).
  _legFrac() {
    const lg = this.logic, pos = this.phys.pos;
    if (!this._legs) {
      const tiles = (lg.track && lg.track.tiles) || [];
      this._legs = { cps: new Map(lg.cps.map((t) => [t, tileCenter(t)])), fin: tiles.filter((t) => PIECES[t.t] && PIECES[t.t].special === 'finish').map((t) => tileCenter(t)) };
    }
    const near = (list) => { let best = null, bd = Infinity; for (const c of list) { const d = Math.hypot(c.x - pos.x, c.z - pos.z); if (d < bd) { bd = d; best = c; } } return best; };
    const left = [...this._legs.cps].filter(([t]) => !lg.collected.has(t)).map(([, c]) => c);
    return legFraction(pos, lg.respawn, near(left.length ? left : this._legs.fin));
  },

  // Avancement d'un autre joueur d'après son dernier paquet.
  progOf(id) {
    const b = this.bots && this.bots.find((x) => x.id === id);
    if (b) return b.prog;
    const rc = this.remote.get(id); return rc ? rc.prog : 0;
  },

  // Collisions douces (manche avec l'option « collisions ») : la voiture est repoussée par celles qu'elle chevauche. Ni en boucle (ruban), ni juste après un retour au
  // checkpoint, ni contre une voiture arrivée ou qui vient de réapparaître.
  // TECH-043 : seulement contre une voiture vivante (voir _remoteLive) : jamais contre une voiture figée faute de paquets.
  _collide(now = performance.now()) {
    const p = this.phys;
    const contacts = this._contacts || (this._contacts = new Map());      // contacts en cours (TECH-041 : une impulsion par contact, pas par pas)
    if (p.mode === 'ribbon' || this.tick < this.protectUntil || (!this.remote.size && !(this.bots && this.bots.length))) { contacts.clear(); return; }
    const others = [], room = this.multi.room;
    for (const [id, rc] of this.remote) {
      if (!this._remoteLive(id, rc, now) || !rc.trusted || rc.finished || now - rc.teleportedAtMs <= PROTECT_S * 1000) continue;
      // Collisions unifiées (E16) : l'autre voiture au même instant que la nôtre (interpolation + demi-latence rattrapées).
      const m = room.members.get(id);
      others.push({ id, ...presentState(rc, rc.buffer.delay + (m && m.rtt ? m.rtt / 2000 : 0)) });
    }
    // Bots (0.32.0) : de vraies voitures à heurter, mais FIXES (net/collide.js) : on rebondit sur eux, ils gardent leur trajectoire, la même chez tous. Leur état est
    // celui du même pas de course que le nôtre (botTick) ; ni en boucle, ni arrivés.
    for (const b of this.bots || []) {
      if (b.runner.done) continue;
      this._stepBots(this.botTick);
      const bp = b.runner.phys;
      if (b.runner.k !== this.botTick || bp.mode === 'ribbon') continue;
      others.push({ id: b.id, pos: bp.pos, vel: bp.vel, fwd: bp.fwd, fixed: true });
    }
    const out = this._colOut || (this._colOut = {});
    softCollide(p, others, { memo: contacts, out });                    // (même sans voiture proche : les contacts finis sont oubliés)
    // (0.33.0) Rotation d'un choc décentré (net/collide.js : yawKick) : le cap tourne, au sol et dans le sens normal de la gravité seulement (au plafond, le sens de
    // rotation du cap est inversé : on ne s'y risque pas).
    if (out.spin && p.grounded && (typeof p._upSign !== 'function' || p._upSign() > 0)) p.yaw += yawKick(out.spin);
    if (out.fresh.length || out.scrape > 3) this._collideFx(out);
  },

  // (0.33.0) Ce qu'on ressent d'un choc entre voitures : bruit sourd, étincelles au point de contact, secousse de la caméra, vibration de la manette ; en se frottant,
  // des étincelles et un crissement léger. Un bot percuté recule un instant à l'écran (sa trajectoire, elle, ne change pas : elle est la même chez tous).
  _collideFx(out) {
    const app = this.app;
    if (!app || !app.audio || !app.particles || !app.input) return;
    for (const f of out.fresh) {
      const hit = f.impact;
      if (hit < 1.2) continue;
      app.audio.thud(Math.min(26, 5 + hit * 1.3));
      app.input.rumble(Math.min(1, 0.15 + hit * 0.05), 0.35, 120);
      app.particles.burst(f.x, f.y + 0.7, f.z, Math.min(18, 4 + Math.round(hit * 0.8)), 6 + Math.min(6, hit * 0.2), 0.35, 0.4, '#ffd27a', 12);
      this.shake = Math.max(this.shake, Math.min(0.5, 0.06 + hit * 0.022));
      if (f.fixed && this.bots) {
        const b = this.bots.find((x) => x.id === f.id);
        if (b) { const a = Math.min(0.6, 0.12 + hit * 0.02); b.nudge = { x: -f.nx * a, z: -f.nz * a, at: performance.now() }; }
      }
    }
    if (out.scrape > 3 && (this._scrapeT = (this._scrapeT || 0) + 1) % 8 === 0) {
      app.particles.burst(out.sx, out.sy + 0.6, out.sz, 3, 5, 0.25, 0.3, '#ffe9a8', 10);
      app.audio.noise(0.07, 2400, Math.min(0.06, out.scrape * 0.003), 'bandpass');
    }
  },

  // Fin de manche décidée par l'hôte (temps écoulé pour ceux qui n'ont pas fini) : la voiture est arrêtée, sans temps.
  cupRoundOver() {
    if (this.state !== 'racing' && this.state !== 'countdown') return;
    this._dnf = true;
    this.state = 'finished';
    this.app.audio.engine(null);
    this.app.ui.hud.message('⏱ Manche terminée', 4, PRIO.final);
  },
};
