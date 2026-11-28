// Branchement de l'interface : clics, actions du menu, de l'éditeur, tactile, manette, clins d'œil cachés.
// Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance.
import { defaultKeys, defaultPad } from '../input.js';
import { GarageSession } from '../garage.js';
import { profile, saveProfile, addCoins, grantGift } from '../profile.js';
import { $ } from '../dom.js';
import { checkPseudo, account } from '../account.js';
import { clearRecords } from '../storage.js';
import { fovText } from './shared.js';
import { GAME_NAME } from '../version.js';
import { AID_IDS, cleanAids } from '../aids.js';
import { steerCurveText } from './settings.js';
import { TAB_HUB } from './profile.js';
export const wiringMethods = {
  // ------------------------------------------------------------ Câblage
  _wire() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn) {
        const panel = btn.closest('.menu-panel');
        if (panel) this._lastPanel = panel.id.replace('menu-sub-', '');      // « ← Retour » d'un écran ouvert depuis un panneau y ramène (et non aux six tuiles)
        this.audio.click(); this._action(btn.dataset.action); return;
      }
      const ed = e.target.closest('[data-ed]');
      if (ed && this.session && this.session.kind === 'editor') { this.audio.click(); this._editorAction(ed.dataset.ed); return; }
      const sel = e.target.closest('[data-sel]');
      if (sel && this.session && this.session.kind === 'editor') { this.audio.click(); this.session.selAction(sel.dataset.sel); }
    });

    $('opt-volume').addEventListener('input', (e) => {
      this.settings.volume = parseFloat(e.target.value);
      this.audio.setVolume(this.settings.volume);
      this.saveSettings();
    });
    $('opt-quality').addEventListener('change', (e) => {
      this.settings.quality = e.target.value;
      if (this.bench) { this.bench.finished = true; this.bench = null; }
      this._applyQuality();
      this.saveSettings();
      this.showMenu('gfx');
      this._startBench();
    });
    $('opt-quality-redo').addEventListener('click', () => {
      this.settings.quality = 'auto';
      this.settings.gfxProfile = '';
      $('opt-quality').value = 'auto';
      this.saveSettings();
      this.showMenu('gfx');
      this._startBench(true);
    });
    $('opt-ghost').addEventListener('change', (e) => { this.settings.ghost = e.target.checked; this.saveSettings(); });
    $('opt-ghostgold').addEventListener('change', (e) => { this.settings.ghostGold = e.target.checked; this.saveSettings(); });
    $('opt-ghostmedal').addEventListener('change', (e) => { this.settings.ghostMedal = e.target.value === 'or' ? 'or' : 'next'; this.saveSettings(); });
    $('opt-ghostimp').addEventListener('change', (e) => { this.settings.ghostImported = e.target.checked; this.saveSettings(); });
    $('opt-onlinescores').addEventListener('change', (e) => { this.settings.onlineScores = e.target.checked; this.saveSettings(); });
    $('opt-telemetry').addEventListener('change', (e) => this.setTelemetry(e.target.checked));
    $('opt-editor-guided').addEventListener('change', (e) => { this.settings.editorGuided = e.target.checked; this.saveSettings(); if (this.session && this.session.kind === 'editor') this.session.setGuided(e.target.checked); });
    $('opt-music').addEventListener('input', (e) => {
      this.settings.musicVolume = parseFloat(e.target.value);
      this.audio.setMusicVolume(this.settings.musicVolume);
      this.saveSettings();
    });
    $('opt-fps').addEventListener('change', (e) => { this.settings.showFps = e.target.checked; this._applyAccess(); this.saveSettings(); });
    $('opt-speedfx').addEventListener('change', (e) => { this.settings.speedFx = e.target.checked; this.saveSettings(); });
    $('opt-cb').addEventListener('change', (e) => { this.settings.colorblind = e.target.checked; this._applyAccess(); this.saveSettings(); });
    const slider = (id, key, fmt) => {
      const inp = $(id), out = $(id + '-v');
      inp.addEventListener('input', () => {
        this.settings[key] = parseFloat(inp.value);
        if (out) out.textContent = fmt(this.settings[key]);
        this._applyAccess();
        this.saveSettings();
      });
    };
    // (0.15.0) réglages rapides de la pause : mêmes réglages que dans Paramètres, appliqués tout de suite
    $('pq-volume').addEventListener('input', (e) => { this.settings.volume = parseFloat(e.target.value); this.audio.setVolume(this.settings.volume); this.saveSettings(); });
    $('pq-music').addEventListener('input', (e) => { this.settings.musicVolume = parseFloat(e.target.value); this.audio.setMusicVolume(this.settings.musicVolume); this.saveSettings(); });
    for (const [id, key] of [['pq-shake', 'shakeAmt'], ['pq-fov', 'fovAdd']]) $(id).addEventListener('input', (e) => { this.settings[key] = parseFloat(e.target.value); this._applyAccess(); this.saveSettings(); });
    slider('opt-fov', 'fovAdd', fovText);
    slider('opt-shake', 'shakeAmt', (v) => Math.round(v * 100) + ' %');
    slider('opt-feel', 'feel', (v) => Math.round(v * 100) + ' %');
    slider('opt-ui', 'uiScale', (v) => Math.round(v * 100) + ' %');
    $('opt-motion').addEventListener('change', (e) => { this.settings.reduceMotion = e.target.value; this._applyAccess(); this.saveSettings(); });
    slider('opt-steercurve', 'steerCurve', steerCurveText);
    for (const k of AID_IDS) $('opt-aid-' + k).addEventListener('change', (e) => {
      this.settings.aids = { ...cleanAids(this.settings.aids), [k]: e.target.checked };
      this.saveSettings();
      if (e.target.checked) this.ui.flash('Aides à la conduite : tes courses vont dans la catégorie « assisté », sans médailles.', 3);
    });
    $('opt-touch').addEventListener('change', (e) => {
      this.settings.touchMode = e.target.value;
      document.body.classList.toggle('drag-steer', e.target.value === 'drag');
      this.saveSettings();
    });
    $('opt-haptics').addEventListener('change', (e) => {
      this.settings.haptics = e.target.checked; this.saveSettings();
      this.input.setPadConfig({ rumble: e.target.checked });
    });
    // Pseudo d'invité modifiable (jamais « Player » / « Pilote », jamais vide) ; celui d'un compte est figé.
    $('opt-name').addEventListener('input', (e) => {
      if (this.identity.kind === 'account') { e.target.value = this.identity.username; return; }
      const c = checkPseudo(e.target.value);
      e.target.setCustomValidity(c.ok ? '' : c.error);
      e.target.classList.toggle('bad', !c.ok);
      if (c.ok) { this.settings.playerName = c.name; this.identity.username = c.name; this.saveSettings(); }
    });
    $('opt-name').addEventListener('blur', (e) => {
      if (this.identity.kind !== 'account' && !checkPseudo(e.target.value).ok) { e.target.value = this.settings.playerName; e.target.classList.remove('bad'); this.ui.flash('Pseudo inchangé : ' + checkPseudo(e.target.value).error); }
    });
    $('prof-tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-ptab]'); if (t) { this.audio.click(); this.setProfileTab(t.dataset.ptab); } });      // (les onglets sont reconstruits selon l'entrée : Profil, Progression, Paramètres)
    // (Échap dans un panneau de l'accueil, dans un écran ou dans le garage : main.js l'envoie à goBack() ci-dessous, le même chemin que le clic sur « ← Retour ».)
    // (0.12.6) Flèches du clavier dans les menus, le garage et les fenêtres : la même navigation spatiale que la manette (_padNav). Les champs (texte, liste,
    // curseur) gardent leurs flèches ; en course et dans l'éditeur, les flèches restent au pilotage et à la caméra (sauf dans une fenêtre ouverte hors course).
    document.addEventListener('keydown', (e) => {
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir || e.altKey || e.ctrlKey || e.metaKey || this.input.capture) return;
      if (!(this.mode === 'menu' || this.mode === 'garage' || (this.ui.modalOpen && this.mode !== 'race'))) return;
      const t = e.target, tag = t && t.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && t.type !== 'checkbox') || (t && t.isContentEditable)) return;
      if (t && t.closest && t.closest('[role="tablist"], [role="radiogroup"]')) return;      // (ces groupes ont leurs propres flèches)
      e.preventDefault();
      this._padNav({ dx: dir[0], dy: dir[1] });
    });
    document.querySelectorAll('#bind-tabs .tab').forEach((t) => t.addEventListener('click', () => { this.audio.click(); this._renderControls(t.dataset.tab); }));
  },

  // Panneaux de l'accueil : name = 'play' | 'create' | 'multi' | 'progress' | 'profile' | 'settings'. Ouvrir un panneau remplace les six tuiles (un seul niveau de profondeur) ;
  // « ← Retour » ou Échap les ramène, le focus revenant sur la tuile d'où l'on vient. name = null : tout fermer (retour à l'accueil, clic ailleurs impossible ici).
  _menuSub(name, focus = false) {
    const names = ['play', 'create', 'multi', 'progress', 'profile', 'settings'];
    const from = this._menuSubOpen;
    this._menuSubOpen = names.includes(name) ? name : null;
    $('menu-tiles').classList.toggle('hidden', !!this._menuSubOpen);
    if ($('menu-inbox')) $('menu-inbox').classList.toggle('hidden', !!this._menuSubOpen);          // (la boîte de réception suit les six tuiles)
    for (const n of names) {
      $('menu-sub-' + n).classList.toggle('hidden', n !== this._menuSubOpen);
      const t = document.querySelector(`#menu [data-action="sub-${n}"]`);
      if (t) { t.setAttribute('aria-expanded', String(n === this._menuSubOpen)); }
    }
    if (this._menuSubOpen) {
      const first = document.querySelector(`#menu-sub-${this._menuSubOpen} .menu-entry`);
      if (first && matchMedia('(pointer: fine)').matches) first.focus({ preventScroll: true });
    } else if (from && focus) {
      const t = document.querySelector(`#menu [data-action="sub-${from}"]`);
      if (t) t.focus({ preventScroll: true });
    }
  },

  _action(a) {
    const s = this.session;
    // Entrées des panneaux Progression, Profil, Paramètres : « tab-<onglet> » ouvre l'écran à onglets sur cet onglet (app/profile.js, HUBS).
    if (a.startsWith('tab-') && TAB_HUB[a.slice(4)]) { this.showScreen(a.slice(4)); return; }
    if (a.startsWith('legal-')) { this.showLegal(a.slice(6)); return; }      // (0.12.4) pages légales : js/app/legal.js
    switch (a) {
      case 'sub-play': case 'sub-create': case 'sub-multi': case 'sub-progress': case 'sub-profile': case 'sub-settings': this._menuSub(a.slice(4)); break;
      case 'sub-back': this._lastPanel = null; this._menuSub(null, true); break;
      case 'play': this.showScreen('tracks'); break;
      case 'feedback': this.showFeedback(); break;      // (0.13.0 : avis des testeurs)
      case 'quick': this.quickRace(); break;
      case 'daily': this.openDailyHub('menu'); break;
      case 'hub-back': this.closeRaceHub(); break;
      case 'hub-fav': this.toggleHubFavorite(); break;
      case 'hub-zoom-in': if (this._hub && this._hub.map) this._hub.map.zoomBy(1.4); break;
      case 'hub-zoom-out': if (this._hub && this._hub.map) this._hub.map.zoomBy(1 / 1.4); break;
      case 'hub-zoom-fit': if (this._hub && this._hub.map) this._hub.map.fit(); break;
      case 'race-hub': this.openSessionHub(); break;
      case 'community': this.showScreen('community'); break;
      case 'multi': this.multiMenu(); break;
      case 'tutorial': this.tutorial(); break;
      case 'academy': this.academyMenu(); break;
      case 'competition': this.competitionMenu(); break;
      case 'inbox': this.openInbox(); break;
      case 'editor': this.openEditor(); break;
      case 'mytracks': this.showScreen('mytracks'); break;
      case 'import': this.importModal(false); break;
      case 'garage': this.openGarage(); break;
      case 'garage-back': this.showMenu('menu'); break;
      case 'garage-buy': if (s instanceof GarageSession) s.buyDraft(); break;
      case 'garage-revert': if (s instanceof GarageSession) s.revertDraft(); break;
      case 'garage-moto': if (s instanceof GarageSession) s.toggleMoto(); break;
      case 'fullscreen': this.toggleFullscreen(); break;
      case 'reset-keys':
        this.input.setBindings(defaultKeys(), defaultPad());
        this.settings.keys = defaultKeys();
        this.settings.pad = defaultPad();
        this.saveSettings();
        this._renderControls();
        this.refreshKeyHints();
        this.ui.flash('Commandes par défaut rétablies.');
        break;
      case 'help': this.helpModal(); break;
      case 'hud-editor': this.openHudEditor(); break;
      case 'hud-done': this.closeHudEditor(); break;
      case 'hud-reset': this.resetHudPlaces(); break;
      case 'cameras': this.openCameraEditor(); break;
      case 'modes': this.modesMenu(); break;
      case 'ui-reset': this.resetUi(); break;
      case 'back': { const p = this._lastPanel; this.showScreen('menu'); if (p) this._menuSub(p); break; }
      case 'new-track': this.openEditor({ name: 'Mon circuit', code: null, fresh: true }); break;
      case 'resume': if (s && s.resume) s.resume(); break;
      case 'cloud-retry': account.sync().catch(() => { /* l'état affiché suit la synchronisation (onStatus) */ }); break;
      case 'pause-respawn': if (s && s.resume && s.respawn) { s.resume(); s.respawn(true); } break;      // (0.15.0) pause : retour au checkpoint
      case 'pause-camera': if (s && s.cycleCamera) { s.cycleCamera(); this.syncPauseQuick(); } break;
      case 'restart': if (s && s.opts && s.opts.chain) { this.ui.hideOverlay('pause'); this.restartChain(); } else if (s && s.restart) { this.ui.hideOverlay('pause'); s.restart(); } break;      // (enchaînement : tout, à la manche 1)
      case 'quit': this.quitRace(); break;
      case 'rotate-quit': if (this.mode === 'editor') this.leaveEditor(); else this.quitRace(); break;      // REC-012 : l'invite « Tourne ton téléphone » recouvre tout ; ce bouton permet de sortir sans pivoter (l'éditeur enregistre à la sortie)
      case 'watch-replay': this.watchReplay(); break;
      case 'share-ghost': this.shareGhost(); break;
      case 'export-video': if (s && s.exportVideo) s.exportVideo(); break;
      case 'leaderboard': {
        const s = this.session;
        if (s && s.trackKey) this.leaderboardModal(s.trackKey, s.track.name, s.opts.officialTrack || s.track);      // variante : le circuit d'origine (code envoyé au serveur)
        break;
      }
      case 'next': this.nextTrack(); break;
      case 'reset-records':
        this.ui.modal({
          title: 'Effacer les records ?',
          body: '<p>Tous les temps et fantômes enregistrés dans ce navigateur seront supprimés.</p>',
          actions: [
            { label: 'Annuler' },
            { label: 'Effacer', danger: true, onClick: () => {
              clearRecords();
              this.ui.flash('Records effacés.');
            } },
          ],
        });
        break;
      default: break;
    }
  },

  _editorAction(a) {
    const ed = this.session;
    if (a === 'menu-toggle') { ed.toggleMenu(document.getElementById('ed-menu').classList.contains('hidden'), 'ed-menu'); return; }
    if (a === 'test-menu') { ed.toggleMenu(document.getElementById('ed-test-menu').classList.contains('hidden'), 'ed-test-menu'); return; }
    if (a === 'view-toggle') { const v = document.getElementById('ed-view'), on = v.classList.toggle('folded'); v.querySelector('.ed-vh').setAttribute('aria-expanded', String(!on)); return; }
    ed.toggleMenu(false);          // toute autre action (y compris un élément d'un menu) referme les menus
    switch (a) {
      case 'menu': this.leaveEditor(); break;
      case 'open': this.leaveEditor(() => this.showScreen('mytracks')); break;
      case 'saveas': ed.saveCopy(); break;
      case 'rename': ed.renameDialog(); break;
      case 'topview': ed.toggleTopView(); ed._refreshUI(); break;
      case 'recenter': ed.recenter(); break;
      case 'grid': ed.toggleGrid(); break;
      case 'undo': ed.undo(); break;
      case 'redo': ed.redo(); break;
      case 'save': ed.save(); break;
      case 'test': ed.test(); break;
      case 'rotate': ed.rotate(1); break;
      case 'extend': ed.extend(); break;
      case 'lvl-up': ed.setLevel(ed.level + 1); break;
      case 'lvl-down': ed.setLevel(ed.level - 1); break;
      case 'help': this.editorHelp(); break;
      case 'verify': ed.verify(); break;
      case 'params': ed.openParams(); break;
      case 'testhere': ed.testHere(); break;
      case 'levelview': ed.toggleLevelView(); break;
      case 'groups': ed.openGroups(); break;
      case 'freecam': ed.toggleFreeCam(); ed._refreshUI(); break;
      case 'logic': ed.openLogic(); break;
      case 'export': this.shareModal(ed.track.encode(), ed.track.name, ed.track); break;
      case 'import': this.importModal(true); break;
      case 'new':
        this.ui.modal({
          title: 'Nouveau circuit ?',
          body: '<p>Le circuit actuel est enregistré dans « Mes circuits », puis remplacé par un circuit vide.</p>',
          actions: [{ label: 'Annuler' }, { label: 'Nouveau', primary: true, onClick: () => ed.newTrack() }],
        });
        break;
      default: break;
    }
  },

  // Libellé de la touche (ou des touches) liée à une action : « R », « T / Entrée »… ; sur un appareil tactile, le bouton à l'écran. '' si aucune touche.
  hintKey(action) {
    if (document.body.classList.contains('touch')) return { respawn: '⟲', restart: '↺', pause: '❚❚' }[action] || '';
    const k = this._keysOf(action);
    return k === '—' ? '' : k;
  },

  // Textes d'aide qui citent des touches (bouton « Retour au checkpoint » de la pause, « Rejouer » de l'arrivée, barre du replay) : ils suivent les
  // liaisons du joueur au lieu des touches par défaut (TECH-020). Appelé au démarrage et à chaque changement de liaison.
  refreshKeyHints() {
    for (const [sel, action] of [['#pause [data-action="pause-respawn"] kbd', 'respawn'], ['#finish [data-action="restart"] kbd', 'restart']]) {
      const el = document.querySelector(sel);
      if (el) el.textContent = this._keysOf(action);
    }
    const rh = document.querySelector('#replay-bar .rh');
    if (rh) {
      const K = (a) => this._keysOf(a);
      rh.textContent = `Espace : pause · ← → : vitesse · ${K('camera')} : caméra · ${K('restart')} : recommencer · ${K('pause')} : quitter`;
    }
  },

  _wireTouch() {
    const t = this.input.touch;
    const zone = $('t-zone');
    let zx = null;
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); zx = e.clientX; t.analog = 0; try { zone.setPointerCapture(e.pointerId); } catch { /* pointeur synthétique */ } this.audio.unlock(); });
    zone.addEventListener('pointermove', (e) => { if (zx != null) t.analog = Math.max(-1, Math.min(1, (e.clientX - zx) / 55)); });
    const end = () => { zx = null; t.analog = null; };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    document.querySelectorAll('#touch [data-t]').forEach((b) => {
      const k = b.dataset.t;
      const on = (e) => {
        e.preventDefault();
        b.classList.add('on');
        if (k in t) t[k] = true;
        else this.input.post(k);      // respawn, pause, restart : l'ACTION est déclenchée, quelle que soit la touche qui lui est liée (TECH-020)
        this.audio.unlock();
      };
      const off = (e) => {
        e.preventDefault();
        b.classList.remove('on');
        if (k in t) t[k] = false;
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
    });
  },

  // ------------------------------------------------------------ Easter eggs
  _wireEggs() {
    const konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
    let ki = 0, typed = '';
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'menu' || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      ki = e.code === konami[ki] ? ki + 1 : e.code === konami[0] ? 1 : 0;
      if (ki === konami.length) {
        ki = 0;
        const p = profile();
        if (!p.eggs.konami) {
          p.eggs.konami = 1; grantGift('led', 'rainbow'); addCoins(100);      // (offerte : jamais déduite des pièces à la fusion)
          saveProfile(); this.ui.updateCoins();
          this.ui.flash('↑↑↓↓←→←→BA : LED arc-en-ciel débloquée et +100 ◆ !', 4);
        } else this.ui.flash('Tu connais déjà ce code 😉');
        this.audio.finish(true);
      }
      if (e.key.length === 1) {
        typed = (typed + e.key.toLowerCase()).slice(-8);
        if (typed.endsWith('moto') && this.session && this.session.car) { this.session.car.setMoto(!this.session.car.isMoto); this.audio.transform(); }
        if (typed.endsWith('disco')) this._disco = !this._disco;
      }
    });
    let clicks = 0, ct = 0;
    document.querySelector('#menu .logo').addEventListener('click', () => {
      const now = performance.now();
      clicks = now - ct < 700 ? clicks + 1 : 1; ct = now;
      if (clicks >= 7) {
        clicks = 0;
        const p = profile();
        $('menu').querySelector('.logo').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg) scale(1.15)' }, { transform: 'rotate(720deg)' }], { duration: 900 });
        this.audio.finish(true);
        if (!p.eggs.logo) { p.eggs.logo = 1; addCoins(25); saveProfile(); this.ui.updateCoins(); this.ui.flash('Tu as cliqué sur le logo 7 fois : +25 ◆ !', 3); }
        else this.ui.flash(`${GAME_NAME} vous salue ✦`, 2);
      }
    });
  },

  // ------------------------------------------------------------ Navigation manette
  // Le bouton « ← Retour » VISIBLE de l'écran (ou du panneau de l'accueil, ou du garage) ouvert. root : un conteneur déjà trouvé, sinon on le cherche.
  _backButton(root) {
    if (!root) root = this.mode === 'garage' ? $('garage') : [...document.querySelectorAll('.screen:not(.hidden)')][0];
    return root ? root.querySelector('.menu-panel:not(.hidden) [data-action="sub-back"], [data-action="back"], [data-action="hub-back"], [data-action="garage-back"]') : null;
  },

  // Retour : un clic sur ce bouton, donc exactement le chemin du joueur à la souris (panneau d'origine restauré par _lastPanel, fiche du circuit, garage…).
  // Échap (main.js) et « B » à la manette (_padNav) passent par là (TECH-065). Faux s'il n'y a pas de bouton retour à l'écran.
  goBack(root) {
    const b = this._backButton(root);
    if (!b) return false;
    b.click();
    return true;
  },

  _padNav(m) {
    const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
    let root = null;
    if (this.ui.modalOpen) root = $('modal');
    else {
      for (const id of ['finish', 'pause']) if (!$(id).classList.contains('hidden')) { root = $(id); break; }
    }
    if (!root) root = [...document.querySelectorAll('.screen:not(.hidden), #garage:not(.hidden)')][0] || null;
    if (!root) return;
    if (m.back) {
      if (this.ui.modalOpen) { this.ui.closeModal(); return; }
      this.goBack(root);
      return;
    }
    const items = [...root.querySelectorAll('button:not([disabled]), .card, .gcard, select, input[type=checkbox], input[type=range]')].filter(visible);
    if (!items.length) return;
    const cur = document.activeElement;
    if (!items.includes(cur)) { items[0].focus(); return; }
    if (m.confirm) { cur.click(); return; }
    if (cur.type === 'range' && m.dx) {
      const step = parseFloat(cur.step) || 1;
      cur.value = parseFloat(cur.value) + m.dx * step * 2;
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (!m.dx && !m.dy) return;
    const r0 = cur.getBoundingClientRect();
    const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bs = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const along = m.dx ? dx * m.dx : dy * m.dy;
      const cross = m.dx ? Math.abs(dy) : Math.abs(dx);
      if (along <= 4) continue;
      const score = along + cross * 2.2;
      if (score < bs) { bs = score; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.audio.click(); }
  },
};
