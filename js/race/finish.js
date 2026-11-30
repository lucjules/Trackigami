// Évènements de course (checkpoint, tour, arrivée), records, récompenses et écran de fin.
// Ces méthodes s'ajoutent au prototype de RaceSession (voir race.js) : `this` est l'instance.
import { DT } from '../constants.js';
import { MSG, PRIO } from '../hudMessages.js';
import { F_FINISHED } from '../net/snapshot.js';
import { saveRecord, medalTime, pushRun, encodeFloats, packGhost, formatTime } from '../storage.js';
import { rewardCoins, profile } from '../profile.js';
import { awardRace, levelOf } from '../progression.js';
import { MEDALS, medalFor } from '../medals.js';
import { PHYS_VER } from '../version.js';
import { noteRace } from '../rewards.js';
import { dayOfKey } from '../mutations.js';
import { t } from '../i18n.js';
import { goalMet, goalLabel, completeGoal, goalDone } from '../career.js';
export const finishMethods = {
  _event(ev) {
    const app = this.app;
    const p = this.phys.pos;
    if (ev.type === 'checkpoint' || ev.type === 'lap') this._snapStats();
    if (ev.type === 'checkpoint') {
      let diff = null;
      if (this.record && this.record.splits && this.record.splits[ev.index - 1] != null) {
        diff = (ev.steps - this.record.splits[ev.index - 1]) * DT;
      }
      if (!this.demo) {
        app.audio.checkpoint(diff == null ? null : diff <= 0);
        app.ui.hud.split(diff, ev.steps * DT);
        app.ui.hud.checkpoints(this.logic.collected.size, this.logic.cps.length, this.logic.lap, this.logic.laps);
      }
      app.particles.burst(p.x, p.y + 2, p.z, 30, 12, 0.9, 0.8, '#ffbf3c', 4, 2);
    } else if (ev.type === 'lap') {
      let diff = null;
      if (this.record && this.record.splits && this.record.splits[ev.index - 1] != null) diff = (ev.steps - this.record.splits[ev.index - 1]) * DT;
      if (!this.demo) {
        app.audio.checkpoint(diff == null ? null : diff <= 0);
        app.ui.hud.split(diff, ev.steps * DT);
        this._say(MSG.lap(ev.lap, ev.laps));
        app.ui.hud.checkpoints(0, this.logic.cps.length, ev.lap, ev.laps);
      }
      app.particles.burst(p.x, p.y + 2, p.z, 40, 14, 1, 0.8, '#ff4f9a', 4, 2);
    } else if (ev.type === 'missing') {
      if (!this.demo) {
        this._say(MSG.missing(ev.remaining));
        app.audio.error();
      }
    } else if (ev.type === 'finish') {
      app.particles.burst(p.x, p.y + 2, p.z, 60, 16, 1.4, 1.0, '#ff4f9a', 5, 3);
      app.particles.burst(p.x, p.y + 2, p.z, 40, 14, 1.4, 0.8, '#5ff2ff', 5, 3);
      if (this.demo) { this.finishT = 0; this.state = 'finished'; return; }
      this._finish(ev.steps * DT);
    }
  },

  // Abandon (recommencer, quitter) d'une course commencée depuis au moins 3 s : une statistique anonyme avec la progression atteinte (voir telemetry.js).
  _telemetryQuit() {
    if (this._tmDone || this.demo || this.replay || this.multi || this.opts.fromEditor || this.opts.spawn) return;
    if (this.state !== 'racing' && this.state !== 'paused') return;
    const steps = this.logic.steps;
    if (steps < 360) return;
    this._tmDone = true;
    const cps = this.logic.cps.length, laps = this.logic.laps;
    const progress = Math.min(1, ((this.logic.lap - 1) * (cps + 1) + this.logic.collected.size) / (laps * (cps + 1)));
    this.app.telemetry.record({ trackKey: this.trackKey, outcome: 'quit', time: steps * DT, progress, respawns: this.stats.respawns });
  },

  // Arrivée d'une course interrompue par une erreur au milieu d'un pas (App._loopError) : l'enregistrement ne reproduit plus fidèlement la course, donc
  // RIEN n'en est tiré : pas de record (ni local, ni envoyé), pas de fantôme, pas de médaille ni de récompense, pas de replay (`lastRun` vide), pas
  // d'avancement de leçon ou de mode. Règle : on n'écrit jamais un record dont les commandes ne reproduisent pas le temps. Le choix pour le record LOCAL :
  // ne pas le garder non plus (le temps vient d'un état incertain ; un faux record bloquerait les vrais, qui doivent le battre). Le joueur voit son temps
  // et la raison, et peut recommencer.
  _finishUnverified(time) {
    const app = this.app;
    this.lastRun = null;
    this.lastRunWasRecord = false;
    this._tmDone = true;                  // pas de statistique d'abandon
    app.audio.finish(false);
    app.ui.showFinish({
      time, prevTime: null, isRecord: false, medal: null, newMedal: false, medals: null, xp: null, goal: null, reward: null, verified: false, derived: null,
      unverifiedUser: false, incident: !this.realistic, realistic: !!this.realistic, fromEditor: !!this.opts.fromEditor, hasNext: false, canReplay: false, canBoard: false, canHub: false, canShareGhost: false,
    });
    app.ui.hud.time(time, true);
  },

  _finish(time) {
    const app = this.app;
    this.state = 'finished';
    this._finishGen = (this._finishGen || 0) + 1;      // une nouvelle arrivée : les réponses en attente des précédentes sont périmées (TECH-018)
    app.audio.engine(null);          // plus de bruit de moteur une fois le niveau terminé
    this.finishT = 0;
    if (this.replay) { this._replayEnded(); return; }
    if (this.opts.chain) {         // manche d'un enchaînement « chapitre d'une traite » (app/chain.js) : ni record, ni médaille, ni pièces ; l'entracte ou le bilan de l'enchaînement
      this._tmDone = true;
      app.audio.finish(false);
      app.onChainLegFinished(this, time, { unverified: !!this.unverifiable });
      return;
    }
    if (this.unverifiable && !this.multi) { this._finishUnverified(time); return; }      // un incident pendant le pas : l'arrivée n'est pas enregistrée (TECH-015)
    if (this.opts.academy) {       // leçon de l'Académie : ni record, ni pièces de circuit, ni statistiques ; l'écran de bilan est celui de l'Académie
      app.audio.finish(false);
      app.onAcademyFinished(this, time);
      return;
    }
    if (this.opts.mode) {          // mode de jeu du joueur : ni record, ni pièces, ni classement ; le bilan est celui des modes
      app.audio.finish(false);
      app.onModeFinished(this, time);
      return;
    }
    if (this.cup) {
      // Championnat : le temps part à tous, l'hôte clôt la manche ; la place et les points s'affichent dans le panneau de manche (app/multi.js).
      this._sendNet(F_FINISHED);
      this.multi.room.reportFinish(Math.round(time / DT), this.multi.epoch);      // (le lancement de CETTE course : TECH-042)
      app.audio.finish(false);
      app.ui.hud.time(time, true);
      app.ui.hud.message(`🏁 ${formatTime(time)} · en attente des autres`, 8, PRIO.final);
      return;
    }
    if (this.multi) {
      // Multijoueur : ni record, ni pièces, ni classement en ligne (le chrono y suit des règles différentes). Le temps est
      // annoncé aux autres ; on peut recommencer tout de suite (R ou T), sans jamais repasser par le salon.
      this._sendNet(F_FINISHED);
      const best = this.multi.room.reportFinish(Math.round(time / DT), this.multi.epoch);
      app.audio.finish(best);
      app.ui.hud.time(time, true);
      app.ui.hud.message(`🏁 ${formatTime(time)}${best ? ' · meilleur temps' : ''} · R : nouvel essai`, 6, PRIO.final);
      return;
    }
    if (this._train) this._trainFinish(time);
    // Dernière course, rejouable depuis l'écran d'arrivée.
    this.lastRun = { inputs: this.recorder.encode(), time };
    const prev = this.record;
    // Un record d'une autre version de la physique n'est plus comparable (et n'a pas de commandes rejouables) : il ne bloque pas le nouveau.
    const prevValid = prev && prev.pv === PHYS_VER;
    const isRecord = (!prevValid || time < prev.time - 1e-9) && !this.opts.spawn;
    // Replay Theater (« Revoir la course ») : la course à comparer, le record d'avant (ou le record, si celle-ci n'en est pas un).
    this.prevRun = prevValid && prev.inputs ? { inputs: prev.inputs, time: prev.time } : null;
    this.lastRunWasRecord = isRecord;
    if (isRecord && this.trackKey) {
      const ghost = new Float32Array(this.ghostRec);
      const rec = {
        time,
        splits: this.logic.splits.slice(),
        ghost: packGhost(ghost) ?? encodeFloats(ghost),      // format compact « G2 » (×3,9 de place) ; l'ancien format si les données ne s'y prêtent pas
        ghostVeh: this.ghostVeh.slice(),
        inputs: this.recorder.encode(),
        pv: PHYS_VER,
        date: Date.now(),
        name: app.settings.playerName,
      };
      saveRecord(this.trackKey, rec);
    }
    // Dernières courses du circuit (Race Hub, onglet Personnel) : toutes les arrivées classables, record ou non.
    if (this.trackKey && /^(b-|daily-|u-)/.test(this.trackKey) && !this.opts.fromEditor && !this.opts.spawn) pushRun(this.trackKey, { time, date: Date.now() });
    app.audio.finish(isRecord);
    if (this.rivals.length) {
      app.ui.flash('👻 ' + this.rivals.map((r) => (time < r.time ? `tu bats ${r.name} de ${(r.time - time).toFixed(3)} s` : `${r.name} reste devant de ${(time - r.time).toFixed(3)} s`)).join(' · '), 6);
    }
    const medal = medalFor(time, this.medals);
    this._tmDone = true;
    // Défi du jour (le défi, sa mutation ou une autre catégorie) : la série de jours, ses paliers et le bonus de la mutation (E13).
    const daily = !this.opts.fromEditor && !this.opts.spawn ? noteRace({ turbos: this.stats.turbos, dailyDay: dayOfKey(this.trackKey), mutation: !!this.opts.mutation }) : null;
    if (daily && daily.streak != null) {
      const bits = [t(daily.streak > 1 ? '🔥 Série : {n} jours' : '🔥 Série : {n} jour', { n: daily.streak })];
      if (daily.mutation) bits.push(t('mutation du jour +{c} ◆', { c: daily.mutation }));
      for (const n of daily.steps) bits.push(t('palier de {n} jours atteint', { n }));
      if (daily.coins) { bits.push(`+${daily.coins} ◆`); app.ui.updateCoins(); }
      setTimeout(() => app.ui.flash(bits.join(' · '), 3.4), 900);
    }
    if (!this.opts.fromEditor && !this.opts.spawn) { app.telemetry.record({ trackKey: this.trackKey, outcome: 'finish', time, respawns: this.stats.respawns, medal: medal && medal.id }); if (app.noteFinish) app.noteFinish(); }
    const prevMedal = prev ? medalFor(medalTime(prev), this.medals) : null;
    let reward = null, tierBefore;
    if (this.opts.fromEditor && this.opts.spawn) {
      // Test partiel : pas de vérification ni de médaille.
    } else if (this.opts.fromEditor && this.opts.verify) {
      app.onEditorTestFinished(time, this.track);
    } else if (this.medals) {
      const tier = medal ? MEDALS.indexOf(medal) : -1;
      tierBefore = profile().medals[this.trackKey];
      reward = rewardCoins({ tier, difficulty: this.opts.difficulty || 1, trackKey: this.trackKey, user: !!this.opts.userMap });
      app.ui.updateCoins();
    }
    // Objectif bonus (carrière).
    let goal = null;
    if (this.opts.goal && !this.opts.spawn) {
      const met = goalMet(this.opts.goal, { ...this.stats.final(this.phys, this.logic), time });
      const already = goalDone(this.opts.goalKey);
      const coins = met ? completeGoal(this.opts.goalKey) : 0;
      if (coins) app.ui.updateCoins();
      goal = { label: goalLabel(this.opts.goal), met, coins, already };
    }
    // Progression du pilote (E14) : l'expérience de cette arrivée (premières arrivées du jour, médailles, objectifs, défi du jour, maîtrise).
    let xp = null;
    if (!this.opts.fromEditor && !this.opts.spawn) {
      const tier = medal && this.medals ? MEDALS.indexOf(medal) : -1;
      xp = awardRace({
        trackKey: this.trackKey || '', tier, prevTier: tierBefore, medalXp: !!this.medals && /^(b-|daily-)/.test(this.trackKey || ''),
        goalNew: !!(goal && goal.coins), goalMet: !!(goal && (goal.met || goal.already)), clean: this.stats.wallHits === 0 && this.stats.respawns === 0,
        builtin: this.opts.builtinIndex != null && !!this.trackKey, daily: !!(daily && daily.newDay), mutation: !!(daily && daily.mutation), steps: daily ? daily.steps.length : 0,
        firstOk: !!this.medals,
      });
      // (REC-014 : plus de toast « ⬆ Niveau N ! » : il recouvrait le texte du panneau d'arrivée, qui dit déjà « Niveau N ⬆ » dans sa ligne d'expérience, annoncée aux lecteurs d'écran)
    }
    app.checkRewards();
    if (app.noteCareerEnd && this.opts.builtinIndex != null) app.noteCareerEnd();      // COMPLETE-013 : carrière terminée / épreuve finale à finir
    app.ui.showFinish({
      xp: xp ? { ...xp, ...levelOf(profile().xp) } : null,
      goal,
      reward,
      verified: !!(this.opts.fromEditor && this.opts.verify),
      derived: this.opts.fromEditor && this.opts.verify ? this.track.derivedMedals : null,
      unverifiedUser: !!this.opts.userMap && !this.medals,
      time,
      prevTime: prev ? prev.time : null,
      isRecord,
      medal,
      newMedal: medal && (!prevMedal || MEDALS.indexOf(medal) < MEDALS.indexOf(prevMedal)),
      medals: this.medals,
      fromEditor: !!this.opts.fromEditor,
      hasNext: !!this.opts.hasNext,
      canReplay: true,
      canBoard: !!(this.trackKey && /^(b-|daily-|u-)/.test(this.trackKey) && !this.opts.spawn && !this.opts.fromEditor),
      canHub: !!(this.trackKey && /^(b-|daily-|u-)/.test(this.trackKey) && !this.opts.spawn && !this.opts.fromEditor && app._lastDesc && app._lastDesc.key === this.opts.trackKey),      // (TECH-064 : la clé de la fiche est celle du circuit, pas la clé « assistée » d'une course avec aides ; comme quitRace et openSessionHub)
      canShareGhost: !!(this.trackKey && (isRecord || (this.record && this.record.inputs)) && !this.opts.spawn),
    });
    app._finishCoach(this, time);
    if (isRecord) this.loadRecord();
    // Classement en ligne : le record est envoyé (et vérifié par rejeu côté serveur).
    app.onRaceFinished(this, time, isRecord);
    app.ui.hud.time(time, true);
    if (this.record) app.ui.hud.el.best.innerHTML = `Record ${formatTime(this.record.time)}`;
  },
};
