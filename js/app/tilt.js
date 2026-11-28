// Direction par inclinaison du téléphone (COMPLETE-024) : l'écoute du capteur et les réglages (Options › Commandes). Les calculs : js/tilt.js (pur). Désactivée par défaut.
//   - L'AUTORISATION du capteur (Safari iOS : DeviceOrientationEvent.requestPermission) n'est demandée que sur un GESTE du joueur : la case à cocher, ou le premier appui de la
//     session quand l'inclinaison était déjà activée (iOS la redemande à chaque lancement). Refusée ou absente : la case se décoche et le message le dit.
//   - Rien n'est écouté tant que l'inclinaison est désactivée. L'alternative reste toujours là : clavier, boutons ◀ ▶, glisser du pouce, manette.
//   - La valeur n'est qu'un volant de plus (Input.drive) : quantifiée et enregistrée comme les autres, rejeu identique (voir js/tilt.js).
// Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance.
import { $ } from '../dom.js';
import { TiltSteer, cleanTilt } from '../tilt.js';

const SILENCE_MS = 1500;      // sans mesure pendant ce délai : le volant revient au centre
const screenAngle = () => (screen.orientation && Number.isFinite(screen.orientation.angle) ? screen.orientation.angle : Number.isFinite(window.orientation) ? window.orientation : 0);

export const tiltMethods = {
  _tiltInit() {
    this.tilt = new TiltSteer();
    this.input.tilt = this.tilt;
    this._tiltApply();
    this._tiltListening = false;
    if (this.settings.tilt === true) {
      const needsGesture = typeof window.DeviceOrientationEvent !== 'undefined' && typeof window.DeviceOrientationEvent.requestPermission === 'function';
      if (needsGesture) {
        const once = () => { window.removeEventListener('pointerdown', once); this._tiltStart(true); };
        window.addEventListener('pointerdown', once);
      } else this._tiltStart(false);
    }
  },

  // Les réglages du joueur → le calcul.
  _tiltApply() {
    this.tilt.configure(cleanTilt(this.settings));
    this.tilt.enable(this.settings.tilt === true && this._tiltListening);
  },

  _tiltSupported() { return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window; },

  _tiltMsg(text) { const m = $('opt-tilt-msg'); if (m) m.textContent = text; },

  // Démarre l'écoute (gesture : l'appel vient d'un geste du joueur, requis pour l'autorisation iOS). Renvoie vrai si l'écoute est active.
  async _tiltStart(gesture) {
    if (!this._tiltSupported()) { this._tiltMsg('Ce navigateur ne donne pas l’inclinaison de l’appareil.'); return false; }
    const D = window.DeviceOrientationEvent;
    if (typeof D.requestPermission === 'function') {
      if (!gesture) return false;
      let r = 'denied';
      try { r = await D.requestPermission(); } catch { r = 'denied'; }
      if (r !== 'granted') { this._tiltMsg('Autorisation refusée : l’inclinaison reste désactivée (réglages du navigateur).'); return false; }
    }
    if (!this._tiltListening) {
      this._tiltHandler = (e) => {
        this._tiltLast = performance.now();
        this.tilt.feed(e, screenAngle());
        const bar = $('opt-tilt-live') && $('opt-tilt-live').firstElementChild, v = this.tilt.value();      // la barre du volant actuel (réglages)
        if (bar) { bar.style.left = (v < 0 ? 50 + v * 50 : 50) + '%'; bar.style.width = Math.abs(v) * 50 + '%'; }
      };
      window.addEventListener('deviceorientation', this._tiltHandler);
      this._tiltTimer = setInterval(() => { if (this._tiltLast && performance.now() - this._tiltLast > SILENCE_MS) { this.tilt.silence(); this._tiltLast = 0; } }, 500);
      this._tiltListening = true;
    }
    this._tiltApply();
    // Un ordinateur annonce le capteur sans rien envoyer : on le dit au lieu de laisser croire que ça marche.
    setTimeout(() => { if (this._tiltListening && this.settings.tilt === true && !this.tilt.has()) this._tiltMsg('Aucune mesure reçue : cet appareil n’a peut-être pas de capteur d’inclinaison.'); }, 1500);
    return true;
  },

  _tiltStop() {
    if (this._tiltHandler) window.removeEventListener('deviceorientation', this._tiltHandler);
    clearInterval(this._tiltTimer);
    this._tiltHandler = null; this._tiltListening = false;
    this.tilt.enable(false);
  },

  _wireTilt() {
    $('opt-tilt').addEventListener('change', async (e) => {
      this._tiltMsg('');
      if (e.target.checked) {
        const ok = await this._tiltStart(true);      // le geste : ce clic
        if (!ok) { e.target.checked = false; this.settings.tilt = false; this.saveSettings(); return; }
        this.settings.tilt = true;
        this.ui.flash('Inclinaison activée : tiens le téléphone comme pour jouer, puis appuie sur « Calibrer ».', 3.5);
      } else { this.settings.tilt = false; this._tiltStop(); }
      this._tiltApply(); this.saveSettings();
    });
    $('opt-tilt-cal').addEventListener('click', () => {
      this.audio.click();
      if (this.settings.tilt !== true || !this.tilt.calibrate()) { this._tiltMsg('Active d’abord l’inclinaison et attends une mesure du capteur.'); return; }
      this._tiltMsg('Calibré : la position actuelle du téléphone est le « tout droit ».');
    });
    const slider = (id, key, fmt) => {
      const inp = $(id), out = $(id + '-v');
      inp.addEventListener('input', () => { this.settings[key] = parseFloat(inp.value); out.textContent = fmt(this.settings[key]); this._tiltApply(); this.saveSettings(); });
    };
    slider('opt-tilt-dz', 'tiltDeadzone', (v) => v + '°');
    slider('opt-tilt-range', 'tiltRange', (v) => v + '°');
    $('opt-tilt-inv').addEventListener('change', (e) => { this.settings.tiltInvert = e.target.checked; this._tiltApply(); this.saveSettings(); });
  },

  _renderTilt() {
    const s = cleanTilt(this.settings);
    $('opt-tilt').checked = this.settings.tilt === true;
    $('opt-tilt-dz').value = s.deadzone; $('opt-tilt-dz-v').textContent = s.deadzone + '°';
    $('opt-tilt-range').value = s.range; $('opt-tilt-range-v').textContent = s.range + '°';
    $('opt-tilt-inv').checked = s.invert;
    this._tiltMsg(this._tiltSupported() ? '' : 'Ce navigateur ne donne pas l’inclinaison de l’appareil.');
  },
};
