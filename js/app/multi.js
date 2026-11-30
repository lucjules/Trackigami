// Multijoueur : accueil « Jouer en ligne » (partie rapide, créer, rejoindre, salons publics), salon en pleine page (joueurs, bots, réglages de partie, outils de
// l'hôte, messages rapides, journal), départ en course à plusieurs, classement de la salle avec écarts en secondes, championnat (manches).
// Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance.
//
// 0.32.0 : l'accueil et le salon sont des pages (fenêtres plein écran) au lieu de petites fenêtres ; le salon ne se reconstruit plus à chaque événement (la saisie de
// l'hôte n'est plus effacée quand un joueur arrive ou se dit prêt) ; bots (net/bots.js), réglages de la salle (places, salle fermée, délai de fin de manche),
// exclusion, passage de la main, messages rapides et journal de la salle ; bandeau « Revenir à la salle » sur le menu.
import { esc, OFF, h } from '../dom.js';
import { GAME_NAME } from '../version.js';
import { buildBuiltin } from '../tracks.js';
import { Track } from '../track.js';
import { applyRules, describeRules } from '../rules.js';
import { online } from '../online.js';
import { t, locale } from '../i18n.js';
import { Room, defaultSignaling, normalizeCode, ROOM_RE, MAX_PLAYERS, EMOTES } from '../net/room.js';
import { buildPlaylist, poolFor, POOLS, liveOrder, GRACE_DEFAULT_MS } from '../net/championship.js';
import { PublicDirectory, describeRoom, LOBBY_CODE } from '../net/directory.js';
import { createIceLoader } from '../net/ice.js';
import { saveResume, loadResume, clearResume } from '../net/resume.js';
import { makeBots, MAX_BOTS, BOT_LEVEL_CHOICES, BOT_LEVEL_LABELS } from '../net/bots.js';
import { GapTracker, leaderGaps, fmtGap } from '../net/gaps.js';
import { listMyTracks, formatTime } from '../storage.js';
import { profile } from '../profile.js';
import { mapGeometry, fitView, drawTrackMap } from '../ui/trackMap.js';
const STEPS_PER_S = 120;
const fmtSteps = (steps) => (steps == null ? '—' : formatTime(steps / STEPS_PER_S));
const MODES = { race: 'Course', cup: 'Championnat', free: 'Course libre' };
const MODE_HELP = {
  race: 'Départ commun sur une grille, classement à l\'arrivée. Circuits intégrés ou de la communauté.',
  cup: 'Plusieurs circuits à la suite, tirés au sort du plus facile au plus dur. Barème : 10, 8, 6, 5, 4, 3, 2, 1 points par place.',
  free: 'Chacun court à son rythme, en voitures fantômes, et recommence quand il veut (R).',
};
const LINK = { self: '', open: '● connecté', connecting: '… connexion', proving: '… connexion', failed: '✕ liaison impossible', closed: '✕ déconnecté', incompatible: '✕ autre version', away: '⏳ reconnexion' };
const GRACES = [15, 30, 60, 90, 120];
const BOT_MEDAL = { bronze: '🥉 Niveau bronze', argent: '🥈 Niveau argent', or: '🥇 Niveau or', cristal: '💎 Niveau cristal' };
const LOG_MAX = 40;
const decimalSep = () => { try { return (0.5).toLocaleString(locale()).charAt(1) || ','; } catch { return ','; } };
const carColors = (c = {}) => ({ col: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : '#8890a6', col2: /^#[0-9a-f]{6}$/i.test(c.color2 || '') ? c.color2 : '#23242f' });

export const multiMethods = {
  // code : pour rejoindre une salle ; si cet onglet y était il y a moins de 20 s (rechargement), il reprend sa place (même identifiant, resume.js).
  // arrivedAt : heure du retour de l'onglet (lien d'invitation ouvert au chargement de la page, 0.31.4) ; à défaut, maintenant.
  _roomOpts(code = null, arrivedAt = Date.now()) {
    this._iceLoader = this._iceLoader || createIceLoader({ getToken: this._tokenFn() });
    const back = code ? loadResume(normalizeCode(code), undefined, arrivedAt) : null;
    const L = profile().loadout || {}, car = {};
    for (const k of ['body', 'color', 'color2', 'decalColor', 'spoiler', 'led', 'decal', 'ornament', 'wheels', 'finish', 'bike']) if (typeof L[k] === 'string') car[k] = L[k];      // (0.13.1) mon apparence, vue par les autres
    return { name: this.settings.playerName, car, makeSignaling: (o) => defaultSignaling(o, this._tokenFn()), getIce: this._iceLoader, ...(back ? { selfId: back.selfId, identity: back.key } : {}) };      // (TECH-040 : la place ne revient qu'avec le secret de reprise)
  },

  // Choix de l'hôte, gardés d'une ouverture du salon à l'autre (et d'une salle à l'autre) : mode, circuits ajoutés, manches, sélection, collisions, bots, délai, places.
  _lobbyExtra() {
    this._mpExtra = Object.assign({ mine: [], community: [], mode: 'race', rounds: 3, pool: 'all', collisions: true, bots: 0, botLevel: 'mix', grace: GRACE_DEFAULT_MS / 1000, max: MAX_PLAYERS }, this._mpExtra);
    return this._mpExtra;
  },

  _bindRoom(room) {
    // Les bots ne courent que sur un circuit qui a une ligne centrale (tous les circuits intégrés en ont une).
    room.botTrackOk = (id) => { const b = this.builtins.find((x) => x.key === id); return !!(b && b.track && b.track.path); };
    room._log = []; room._names = new Map();
    room.on('start', ({ trackId, track, startLocal, cup, e, bots }) => this._startMultiRace(room, track || { id: trackId }, startLocal, cup, e, bots));
    room.on('error', (e) => { this.ui.flash(e.message); });
    room.on('members', () => { this._updateBoard(); this._syncDirectory(room); this._noteArrivals(room); this._roomBanner(); });
    room.on('results', () => this._updateBoard());
    room.on('live', () => this._updateBoard());
    room.on('track', () => this._syncDirectory(room));
    room.on('cup', () => this._syncDirectory(room));
    room.on('cfg', () => this._syncDirectory(room));
    // (0.32.0) la fiche publique suit la salle EN DIRECT : départ et fin d'une course, manche, arrêt, retour au salon ; et toutes les 15 s, au cas où.
    for (const ev of ['start', 'lobby', 'live', 'cupround', 'cupstop']) room.on(ev, () => this._syncDirectory(room));
    const dirTimer = setInterval(() => { if (room.pub) this._syncDirectory(room); }, 15000);
    room.on('closed', () => clearInterval(dirTimer));
    room.on('cupround', (info) => this._onCupRound(room, info));
    // Victoires et podiums dans la salle (0.32.0) : chaque manche rangée compte une fois (les résultats sont les mêmes chez tous).
    room._tally = new Map(); const counted = new Set();
    room.on('cupround', (info) => {
      const r = info && info.result, key = room.cup && `${room.cup.id}:${info.n}`;
      if (!r || !key || counted.has(key)) return;
      counted.add(key);
      r.order.filter((id) => r.times[id] != null).slice(0, 3).forEach((id, i) => {
        const t = room._tally.get(id) || { wins: 0, podiums: 0 };
        if (i === 0) t.wins++;
        t.podiums++;
        room._tally.set(id, t);
      });
    });
    room.on('proposal', () => this._renderVotes(room));
    room.on('members', () => this._renderVotes(room));
    room.on('cupwait', (info) => { if (!this.ui.modalOpen) this._showCupPanel(room, { wait: info }); });
    room.on('cupstop', () => {
      this._removeCupPanel();
      if (this.session && this.session.cup && this.session.multi.room === room) this._leaveRaceToLobby(room);
      else this.ui.flash('L\'hôte a arrêté le championnat.', 3);
    });
    // Reconnexion (E16) : la place est gardée 20 s ; la course continue pendant ce temps.
    const keep = () => { const r = !room.closed && room.resumeInfo(); if (r) saveResume(r); };
    keep();
    room.on('members', keep);
    // (TECH-010) la mémoire de la place n'est valable que 20 s après sa dernière mise à jour : un salon calme n'émet aucun événement, on la renouvelle tant que la salle est ouverte.
    const keepTimer = setInterval(keep, 5000);
    room.on('closed', () => clearInterval(keepTimer));
    room.on('reconnecting', () => this.ui.flash('📶 Connexion perdue : reconnexion à la salle… (ta course continue)', 4));
    room.on('reconnected', () => this.ui.flash('📶 Reconnecté à la salle.', 2.4));
    room.on('away', (id) => { const m = room.members.get(id); this.ui.flash(`⏳ ${m ? m.name : 'Un joueur'} a perdu la connexion : sa place est gardée 20 s.`, 3); });
    room.on('hostover', () => { this.ui.flash('★ Tu es maintenant l’hôte de la salle.', 3); this._logRoom(room, '<span>★ Tu es maintenant l’hôte de la salle.</span>'); });
    room.on('left', (id) => { const n = room._names.get(id); if (n == null) return; room._names.delete(id); this._logRoom(room, `<b${OFF}>${esc(n)}</b> <span>a quitté la salle.</span>`); });
    room.on('emote', (id, i) => this._onEmote(room, id, i));
    room.on('kicked', () => { setTimeout(() => this.ui.flash('L’hôte t’a exclu de la salle.', 4), 50); });
    room.on('closed', () => {
      clearResume();
      this._removeBoard(); this._removeCupPanel();
      if (this._dir) this._dir.retract();
      if (this.room === room) this.room = null;
      this._roomBanner();
      if (this.session && this.session.opts && this.session.opts.multi) this.showMenu('menu');
    });
  },

  // ---- Journal de la salle (0.32.0) : arrivées, départs, messages rapides, changement d'hôte --------------------------------------
  _logRoom(room, html) {
    if (!room._log) return;
    room._log.push(html);
    if (room._log.length > LOG_MAX) room._log.shift();
    this._refreshLog(room);
  },
  _refreshLog(room) {
    for (const ul of document.querySelectorAll('.mp-log')) {
      if (ul.dataset.code !== room.code) continue;
      ul.innerHTML = room._log.map((x) => `<li>${x}</li>`).join('') || '<li class="meta">Rien pour l’instant.</li>';
      ul.scrollTop = ul.scrollHeight;
    }
  },
  _noteArrivals(room) {
    if (!room._names) return;
    for (const m of room.list) {
      if (m.self || m.link !== 'open') continue;
      const known = room._names.has(m.id);
      room._names.set(m.id, m.name);
      if (!known) this._logRoom(room, `<b${OFF}>${esc(m.name)}</b> <span>a rejoint la salle.</span>`);
    }
  },
  _nameIn(room, id) { return id === room.selfId ? room.meta.name : (room.members.get(id) || {}).name || (room._names && room._names.get(id)) || '?'; },

  // Message rapide reçu (ou envoyé) : journal, et en course une bulle dans le tableau de la salle.
  _onEmote(room, id, i) {
    const name = this._nameIn(room, id);
    this._logRoom(room, `<b${OFF}>${esc(name)}</b> <span>${esc(EMOTES[i])}</span>`);
    if (this._board && this._board.room === room) {
      this._boardEmote = { html: `<b${OFF}>${esc(name)}</b> <span>${esc(EMOTES[i])}</span>`, until: performance.now() + 4000 };
      this._updateBoard();
      clearTimeout(this._boardEmoteT);
      this._boardEmoteT = setTimeout(() => this._updateBoard(), 4100);
    } else if (!this.ui.modalOpen && !document.querySelector('#mp-cup .mp-log') && id !== room.selfId) this.ui.flash(`${name} : ${t(EMOTES[i])}`, 2.6);
  },

  // Rangée de boutons de messages rapides.
  _emoteBar(room) {
    const bar = h('div', { class: 'mp-emotes', role: 'group', 'aria-label': 'Messages rapides' });
    EMOTES.forEach((e, i) => bar.append(h('button', { type: 'button', class: 'btn small', 'data-emote': String(i), onclick: () => { if (!room.emote(i)) this.ui.flash('Doucement : un message à la fois.', 1.4); } }, e)));
    return bar;
  },

  // ---- Bandeau « Revenir à la salle » (0.32.0) : on peut fermer le salon et rester dans la salle ; le bandeau y ramène -----------------
  _roomBanner() {
    const room = this.room, inRace = !!(this.session && this.session.opts && this.session.opts.multi);
    const show = !!room && !room.closed && !inRace && this.mode === 'menu' && !this.ui.modalOpen && !this._cupPanel;
    let el = document.getElementById('mp-banner');
    if (!show) { if (el) el.remove(); return; }
    if (!el) {
      el = h('button', { id: 'mp-banner', type: 'button', class: 'btn primary mp-banner', onclick: () => { el.remove(); if (this.room && !this.room.closed) this.multiLobby(this.room); } });
      document.body.append(el);
    }
    const n = room.list.length;
    el.innerHTML = `<span>🏁 Revenir à la salle ${esc(room.code)}</span> <small>${n} / ${room.capacity}</small>`;
  },

  // ---- Salons publics ----------------------------------------------------------------------------------------------
  _directory() {
    this._dir = this._dir || new PublicDirectory({ makeSignaling: ({ selfId, observe }) => defaultSignaling({ code: LOBBY_CODE, selfId, observe }, this._tokenFn()) });
    return this._dir;
  },

  // L'hôte d'un salon public y annonce sa fiche (circuit, joueurs, mode) ; elle disparaît quand il part ou décoche « public ». (0.32.0 : le choix est propre à la
  // salle : une nouvelle salle n'est jamais publique sans qu'on l'ait demandé ; il est connu de tous les membres (cfg) : si l'hôte part ou passe la main, le nouvel
  // hôte continue de l'annoncer, et l'ancien la retire. La fiche est recalculée au moment de l'envoi : elle dit l'état de la salle à cet instant.)
  _syncDirectory(room) {
    const want = () => room.pub && room.isHost && !room.closed && this.room === room;
    if (!want() && !this._dir) return;
    clearTimeout(this._dirT);
    this._dirT = setTimeout(() => {
      if (!want()) { if (this._dir) this._dir.retract(); return; }
      this._directory().announce(describeRoom(room)).catch(() => { this.ui.flash('Annuaire des salons publics injoignable.', 3); if (room.isHost) room.pub = false; });
    }, 400);
  },

  // Liste des salons publics dans un élément (accueil) ; renvoie { stop, rows() }.
  _publicList(list, note, onJoin) {
    let rows = [], stop = null, closed = false;
    const render = (r) => {
      rows = r;
      note.innerHTML = r.length ? `<span>${r.length} salon${r.length > 1 ? 's' : ''} public${r.length > 1 ? 's' : ''}</span> · <span class="mp-livedot">mis à jour en direct</span>` : '<span>Aucun salon public pour le moment : lance une partie rapide, elle en crée un !</span>';
      list.innerHTML = r.map((x) => {
        const full = x.players >= x.max || x.lock;
        const mode = x.mode === 'cup' ? `🏆 <span>Championnat</span>${x.rounds ? ` ${x.round || 1}/${x.rounds}` : ''}` : x.mode === 'race' ? '🏁 <span>Course</span>' : '👻 <span>Course libre</span>';
        return `<div class="mp-pub${full ? ' full' : ''}"><span class="mp-pub-who"><b${OFF}>${esc(x.host)}</b><small>${mode}${x.track ? ` · <span${OFF}>${esc(x.track)}</span>` : ''}${x.bots ? ` · 🤖 ${x.bots}` : ''}${x.live ? ' · <span>en course</span>' : ''}${x.lock ? ' · 🔒' : ''}</small></span>`
          + `<i>${x.players}/${x.max}</i><button class="btn" data-code="${esc(x.code)}"${full ? ' disabled' : ''}>Rejoindre</button></div>`;
      }).join('');
      for (const b of list.querySelectorAll('button[data-code]')) b.onclick = () => onJoin(b.dataset.code);
    };
    this._directory().watch(render).then((s) => { if (closed) s(); else stop = s; }).catch((e) => { note.textContent = e.message || 'Annuaire injoignable.'; });
    return { stop: () => { closed = true; if (stop) stop(); }, rows: () => rows };
  },

  // (ancienne fenêtre, gardée pour les liens et les essais) : la liste seule.
  multiPublic() { this.multiMenu(); },

  // ---- Circuits du multijoueur : intégrés, communauté (ID) ou code envoyé par l'hôte ----------------------------------
  // spec : { id, name, sig } avec id = 'b-…' (intégré), 'c:<uuid>' (communauté) ou 'u:<signature>' (code transmis par l'hôte).
  async _loadCommunityTrack(uuid) {
    this._mpCache = this._mpCache || new Map();
    if (this._mpCache.has(uuid)) return this._mpCache.get(uuid);
    const rows = await online.rest('/rest/v1/tracks?select=id,name,code&id=eq.' + encodeURIComponent(uuid), { auth: false });
    if (!rows || !rows[0] || !rows[0].code) throw new Error('Circuit introuvable (ID inconnu, ou retiré de la communauté).');
    const track = Track.decode(rows[0].code);
    const out = { track, name: rows[0].name || track.name };
    this._mpCache.set(uuid, out);
    return out;
  },

  // Transforme ce que l'hôte propose (ID, code collé, circuit local) en spec partageable, après l'avoir vraiment chargé.
  async _specFromInput(text) {
    const s = String(text || '').trim();
    if (!s) throw new Error('Colle un ID de circuit de la communauté ou un code de circuit.');
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(s);
    if (uuid) {
      const { track, name } = await this._loadCommunityTrack(uuid[0].toLowerCase());
      return { id: 'c:' + uuid[0].toLowerCase(), name, sig: track.signature() };
    }
    let track;
    try { track = Track.decode(s); } catch { throw new Error('Ni un ID de circuit, ni un code de circuit valide.'); }
    const errs = track.validate();
    if (errs.length) throw new Error('Circuit injouable : ' + errs.join(' '));
    const code = track.encode();
    if (code.length > 400000) throw new Error('Circuit trop gros pour être envoyé aux autres joueurs.');
    return { id: 'u:' + track.signature(), name: track.name, sig: track.signature(), code };
  },

  async _resolveMultiTrack(room, spec) {
    let track;
    if (spec.id.startsWith('b-')) {
      const b = this.builtins.find((x) => x.key === spec.id);
      if (!b) throw new Error('Circuit intégré inconnu : mets le jeu à jour.');
      return buildBuiltin(b.def);
    }
    if (spec.id.startsWith('c:')) track = (await this._loadCommunityTrack(spec.id.slice(2))).track;
    else if (spec.id.startsWith('u:')) track = Track.decode(await room.waitForCode(spec.id));
    else throw new Error('Circuit inconnu.');
    // Tous les joueurs doivent courir sur exactement le même circuit.
    if (spec.sig && track.signature() !== spec.sig) throw new Error('Ce circuit n\'est pas identique à celui de l\'hôte (modifié depuis sa publication ?).');
    return track;
  },

  // ---- Accueil « Jouer en ligne » (0.32.0 : une page) -------------------------------------------------------------------
  multiMenu() {
    if (this.room && !this.room.closed) { this.multiLobby(this.room); return; }
    const wrap = h('div', { class: 'mp-hub' });
    wrap.innerHTML = `<section class="mp-hub-main">
        <button type="button" class="mp-quick" data-mp="quick"><b>⚡ Partie rapide</b><small>Un salon public avec de la place, sinon le tien, avec des bots : tu cours tout de suite.</small></button>
        <label class="mp-join"><span>Rejoindre une salle</span><input id="mp-code" maxlength="8" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
        <p class="mp-err" id="mp-err" role="alert"></p>
        <div class="mp-modes">
          <div><b>🏁 Course</b><small>Départ commun sur une grille, classement à l’arrivée.</small></div>
          <div><b>🏆 Championnat</b><small>2 à 6 circuits à la suite, des points par place.</small></div>
          <div><b>👻 Course libre</b><small>Même circuit, chacun à son rythme, on recommence quand on veut.</small></div>
          <div><b>🤖 Bots</b><small>Jusqu’à ${MAX_BOTS} pilotes automatiques, du bronze au cristal, pour avoir de la concurrence même à deux.</small></div>
        </div>
        <p class="meta">Jusqu’à ${MAX_PLAYERS} joueurs. Une salle se rejoint avec un code de 6 caractères, un lien d’invitation, ou depuis la liste des salons publics.</p>
        <div class="mp-hub-links"><button type="button" class="btn" data-mp="competition">⚔ Compétition <small>duels, tournois</small></button><button type="button" class="btn" data-mp="friends">👥 Amis</button></div>
      </section>
      <section class="mp-hub-public"><h3>Salons publics</h3><p class="meta" data-pubnote>Recherche des salons publics…</p><div class="mp-public"></div></section>`;
    const errEl = wrap.querySelector('#mp-err');
    const err = (m) => { errEl.textContent = m || ''; };
    const busy = (b) => { for (const x of document.querySelectorAll('#modal-actions button, .mp-hub button')) x.disabled = b; };
    const go = async (fn) => {
      err(''); busy(true);
      try { await this._enterRoom(await fn()); }
      catch (e) { err(e.message || 'Impossible de se connecter.'); busy(false); }
    };
    const pub = this._publicList(wrap.querySelector('.mp-public'), wrap.querySelector('[data-pubnote]'), (code) => go(() => Room.join(code, this._roomOpts(code))));
    const joinCode = () => {
      const code = normalizeCode(wrap.querySelector('#mp-code').value);
      if (!ROOM_RE.test(code)) { err('Code invalide : 6 caractères (lettres et chiffres, sans 0, O, 1, I).'); return; }
      go(() => Room.join(code, this._roomOpts(code)));
    };
    wrap.querySelector('#mp-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); joinCode(); } });
    wrap.querySelector('[data-mp="quick"]').onclick = async () => {
      err(''); busy(true);
      try { await this._quickPlay(pub.rows(), (m) => { errEl.textContent = m; }); }
      catch (e) { err(e.message || 'Impossible de se connecter.'); busy(false); }
    };
    wrap.querySelector('[data-mp="competition"]').onclick = () => { this.ui.closeModal(); this.competitionMenu(); };
    wrap.querySelector('[data-mp="friends"]').onclick = () => { this.ui.closeModal(); this.showScreen('friends'); };
    this.ui.modal({
      title: 'Jouer en ligne', body: wrap, panelClass: 'mp-page-panel', onClose: () => pub.stop(),
      actions: [
        { label: 'Créer une salle', primary: true, onClick: () => { go(() => Room.create(this._roomOpts())); return false; } },
        { label: 'Rejoindre', onClick: () => { joinCode(); return false; } },
        { label: 'Fermer' },
      ],
    });
    setTimeout(() => { const i = wrap.querySelector('#mp-code'); if (i && document.body.contains(i) && !matchMedia('(pointer: coarse)').matches) i.focus(); }, 50);
  },

  // Partie rapide (0.32.0) : le salon public le plus fourni qui a de la place (au salon de préférence) ; sinon une salle publique à soi, en « Course », sur un circuit
  // tiré au sort, avec trois bots de niveaux mélangés : il suffit de « Lancer ».
  async _quickPlay(rows, status = () => {}) {
    const ok = (rows || []).filter((r) => !r.lock && r.players < r.max).sort((a, b) => (a.live - b.live) || (b.players - a.players));
    for (const r of ok.slice(0, 3)) {
      try { status(t('Connexion à la salle {c:w}…', { c: r.code })); await this._enterRoom(await Room.join(r.code, this._roomOpts(r.code))); return; }
      catch { /* salle pleine ou partie entre-temps : la suivante */ }
    }
    status('Aucun salon libre : création de ta salle, avec des bots…');
    const extra = this._lobbyExtra();
    extra.mode = 'race'; extra.bots = Math.max(3, extra.bots | 0); extra.botLevel = 'mix';
    const room = await Room.create(this._roomOpts());
    room.pub = true;
    const pool = this.builtins.filter((b) => b.track && b.track.path && b.def.decor !== 'atelier' && (b.def.difficulty || 1) <= 3);
    const b = pool[Math.floor(Math.random() * pool.length)];
    await this._enterRoom(room);
    if (b) room.selectTrack({ id: b.key, name: b.def.name });
    this._syncDirectory(room);
  },

  async _enterRoom(room) {
    this.room = room; this._bindRoom(room); this.ui.closeModal(); this.multiLobby(room);
    return room;
  },

  // 0.13.1 : lien d'invitation. L'adresse du jeu suivie de #salle=CODE ouvre le jeu et rejoint la salle (après le pseudo).
  inviteLink(room) { return `${location.origin}${location.pathname}#salle=${room.code}`; },
  async joinFromLink(code, { arrivedAt } = {}) {
    const c = normalizeCode(code);
    if (!ROOM_RE.test(c)) { this.ui.flash('Lien d’invitation invalide.', 3); return false; }
    if (this.room && !this.room.closed) { if (this.room.code === c) { this.multiLobby(this.room); return true; } this.room.leave(); }
    this.ui.flash('Connexion à la salle ' + c + '…', 2);
    try { await this._enterRoom(await Room.join(c, this._roomOpts(c, Number.isFinite(arrivedAt) ? Math.min(arrivedAt, Date.now()) : Date.now()))); return true; }
    catch (e) { this.ui.flash(e.message || 'Impossible de rejoindre cette salle.', 4); return false; }
  },

  // ---- Salon (0.32.0 : une page en trois colonnes) ------------------------------------------------------------------------------------
  // À gauche : le code, l'invitation, les joueurs (voiture, prêt, liaison ; pour l'hôte : passer la main, exclure) et les bots. Au milieu : le mode, le circuit et les
  // réglages de partie (hôte), ou ce qu'a choisi l'hôte (invité). À droite : messages rapides et journal de la salle.
  // Les contrôles de l'hôte sont construits UNE fois (ils ne sont plus recréés sous ses doigts quand un joueur arrive ou se dit prêt) ; seuls les textes et ce qui
  // se montre ou se cache suivent la salle. Ils sont reconstruits quand le rôle change (l'hôte passe la main, ou je le deviens).
  multiLobby(room) {
    const extra = this._lobbyExtra();
    const body = h('div', { class: 'mp-lobby' });
    const left = h('div', { class: 'mp-col mp-left' }), mid = h('div', { class: 'mp-col mp-mid' }), right = h('div', { class: 'mp-col mp-right' });
    body.append(left, mid, right);
    // -- Colonne de gauche
    const code = h('div', { class: 'mp-code' });
    code.innerHTML = `<small>Code de la salle</small><b>${esc(room.code)}</b>`;
    const invite = h('div', { class: 'mp-invite' });
    const copyBtn = h('button', { type: 'button', class: 'btn small', 'data-mp': 'copy', onclick: async () => {
      try { await navigator.clipboard.writeText(this.inviteLink(room)); this.ui.flash('Lien copié : envoie-le à tes amis.', 2.4); }
      catch { this.ui.flash(this.inviteLink(room), 6); }
    } }, '🔗 Copier le lien d’invitation');
    invite.append(copyBtn);
    if (navigator.share) invite.append(h('button', { type: 'button', class: 'btn small', onclick: () => navigator.share({ title: GAME_NAME, text: t('Rejoins ma salle (code {c:w})', { c: room.code }), url: this.inviteLink(room) }).catch(() => {}) }, '📤 Partager'));
    const status = h('p', { class: 'mp-status' });
    const list = h('ul', { class: 'mp-list mp-cards' });
    const botList = h('ul', { class: 'mp-list mp-botlist' });
    const readyLine = h('p', { class: 'mp-readyline' });
    const netNote = h('p', { class: 'mp-netnote meta' });
    left.append(code, invite, status, h('h3', {}, 'Joueurs'), list, botList, readyLine, netNote);
    // -- Colonne de droite : messages rapides et journal
    const log = h('ul', { class: 'mp-log', 'aria-live': 'polite', 'data-code': room.code });
    right.append(h('h3', {}, 'Messages rapides'), this._emoteBar(room), h('h3', {}, 'Journal de la salle'), log);
    // -- Colonne du milieu
    const msg = h('p', { class: 'mp-err', role: 'alert' });
    const note = h('p', { class: 'meta mp-note' });
    const preview = h('canvas', { class: 'mp-preview', width: '320', height: '170' });
    let midRole = null, hostUi = null;
    const drawPreview = () => {
      const id = room.trackId, b = id && this.builtins.find((x) => x.key === id);
      preview.hidden = !b || (room.isHost && extra.mode === 'cup');
      if (preview.hidden) return;
      try {
        const g = preview.getContext('2d'), geom = mapGeometry(b.track);
        g.clearRect(0, 0, preview.width, preview.height);
        drawTrackMap(g, geom, fitView(geom.bounds, preview.width, preview.height, 10), { bg: '#16122b' });
      } catch { preview.hidden = true; }
    };
    // Deux clics pour un geste qui ne se rattrape pas (exclure, passer la main) : le premier demande confirmation 4 s.
    const confirmed = (btn, label, fn) => {
      if (btn.dataset.armed) { fn(); return; }
      btn.dataset.armed = '1'; const was = btn.textContent; btn.textContent = label;
      setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = was; } }, 4000);
    };
    const renderPlayers = () => {
      const host = room.isHost;
      list.innerHTML = room.list.map((m) => {
        const { col, col2 } = carColors(m.car);
        const tools = host && !m.self && m.link === 'open'
          ? `<span class="mp-tools"><button type="button" class="btn small" data-pass="${esc(m.id)}" title="Passer la main (il devient l’hôte)">👑</button><button type="button" class="btn small danger" data-kick="${esc(m.id)}" title="Exclure de la salle">✕</button></span>` : '';
        return `<li class="mp-card${m.self ? ' me' : ''}${m.ready ? ' ready' : ''}" data-id="${esc(m.id)}"><span class="mp-car" style="background:${col};border-color:${col2}" aria-hidden="true"></span>`
          + `<span class="mp-who"><b>${m.id === room.hostId ? '★ ' : ''}<span${OFF}>${esc(m.name)}</span>${m.self ? ' (toi)' : ''}</b><small>${m.ready ? '✔ Prêt' : m.racing ? '🏁 En course' : 'Pas prêt'}</small></span>`
          + `<i>${LINK[m.link] || ''}${m.link === 'open' && m.rtt ? ` · ${Math.round(m.rtt)} ms` : ''}</i>${tools}</li>`;
      }).join('');
      for (const b of list.querySelectorAll('[data-kick]')) b.onclick = () => confirmed(b, 'Exclure ?', () => {
        const id = b.dataset.kick, n = this._nameIn(room, id);
        room._names.delete(id);                                           // (le journal dit « exclu », pas « a quitté la salle »)
        if (room.kick(id)) this._logRoom(room, `<b${OFF}>${esc(n)}</b> <span>a été exclu par l’hôte.</span>`);
        render();
      });
      for (const b of list.querySelectorAll('[data-pass]')) b.onclick = () => confirmed(b, 'Lui passer la main ?', () => { const n = this._nameIn(room, b.dataset.pass); if (room.passHost(b.dataset.pass)) this._logRoom(room, `<span>L’hôte passe la main à</span> <b${OFF}>${esc(n)}</b>`); render(); });
      // Bots prévus (hôte : ses réglages ; invité : ce que l'hôte annonce). Course, Championnat : sur la grille (8 voitures au plus) ; Course libre : des fantômes.
      const mode = host ? extra.mode : room.hostMode || 'race';
      const hb = host ? { n: extra.bots, level: extra.botLevel } : room.hostBots;
      const nb = mode === 'free' ? hb.n : Math.min(hb.n, Math.max(0, MAX_PLAYERS - room.list.length));
      const lv = makeBots(nb, hb.level, () => 0);                       // (les niveaux ne dépendent pas du tirage : seulement les noms)
      botList.innerHTML = lv.map((x, i) => `<li class="mp-botcard"><span class="mp-car bot" aria-hidden="true">🤖</span><span class="mp-who"><b>Bot ${i + 1}</b><small>${esc(BOT_MEDAL[x.level])}</small></span><i>${mode === 'free' ? 'fantôme à battre' : 'pilote automatique'}</i></li>`).join('');
      // Victoires dans la salle (0.32.0) : comptées par chacun d'après les résultats des courses (les mêmes chez tous)
      for (const li of list.querySelectorAll('li.mp-card')) {
        const tl = room._tally && room._tally.get(li.dataset.id);
        if (tl && tl.podiums) li.querySelector('.mp-who small').insertAdjacentHTML('beforeend', ` · <span class="mp-tally" title="Victoires et podiums dans cette salle">${tl.wins ? `🏆 ${tl.wins} · ` : ''}<span>${tl.podiums} podium${tl.podiums > 1 ? 's' : ''}</span></span>`);
      }
      const rc = room.readyCount();
      // (chaque morceau dans sa balise : le traducteur les lit un par un)
      readyLine.innerHTML = `<span>${rc.ready} / ${rc.total} prêt${rc.total > 1 ? 's' : ''}</span>` + (nb ? ` · <span>+ ${nb} bot${nb > 1 ? 's' : ''}</span>` : '');
      status.innerHTML = `<span>${room.list.length} / ${room.capacity} joueurs</span>` + (room.locked ? ' · <span>🔒 salle fermée</span>' : '') + (room.pub ? ' · <span>🌐 salon public</span>' : '');
      // Liaison impossible : dire pourquoi et quoi faire.
      const failed = room.list.filter((m) => m.link === 'failed');
      netNote.textContent = failed.length ? `Connexion impossible avec ${failed.map((m) => m.name).join(', ')} : vos réseaux bloquent la connexion directe entre joueurs (4G, réseau d'école ou d'entreprise). Essayez depuis un autre réseau (Wi-Fi à la maison, partage de connexion).` : '';
    };
    // -- Contrôles de l'hôte (construits une fois)
    const buildHost = () => {
      const opt = (v, label, selected) => `<option value="${esc(v)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
      const ui = {};
      ui.modeRow = h('div', { class: 'mp-mode mp-seg', role: 'radiogroup', 'aria-label': 'Mode' });
      ui.modeRow.innerHTML = Object.entries(MODES).map(([k, l]) => `<label><input type="radio" name="mp-mode" value="${k}"${extra.mode === k ? ' checked' : ''}> ${l}</label>`).join('');
      for (const r of ui.modeRow.querySelectorAll('input')) r.onchange = () => { extra.mode = r.value; room.setMode(r.value); room.setBots(extra.bots, extra.botLevel); render(); };
      // Circuit (Course, Course libre)
      ui.trackBox = h('div', { class: 'mp-box' });
      ui.trackSel = h('select', { 'aria-label': 'Circuit' });
      const fillTracks = () => {
        const mine = extra.mode === 'race' ? [] : listMyTracks();       // (course à départ commun : circuits intégrés ou de la communauté, que chacun charge lui-même)
        ui.mine = mine;
        ui.trackSel.innerHTML = '<option value="">Choisis un circuit…</option>'
          + '<optgroup label="Circuits intégrés">' + this.builtins.map((b) => opt('b:' + b.key, b.def.name, room.trackId === b.key)).join('') + '</optgroup>'
          + (mine.length ? '<optgroup label="Mes circuits">' + mine.map((e) => opt('m:' + e.id, e.name)).join('') + '</optgroup>' : '')
          + (extra.community.length ? '<optgroup label="Communauté">' + extra.community.map((r) => opt('c:' + r.id, r.name, room.trackId === 'c:' + r.id)).join('') + '</optgroup>' : '');
        ui.trackMode = extra.mode;
      };
      fillTracks(); ui.fillTracks = fillTracks;
      ui.trackSel.onchange = async () => {
        msg.textContent = '';
        const v = ui.trackSel.value; if (!v) return;
        try {
          let spec;
          if (v.startsWith('b:')) spec = { id: v.slice(2), name: (this.builtins.find((b) => b.key === v.slice(2)) || { def: {} }).def.name };
          else if (v.startsWith('m:')) spec = await this._specFromInput(ui.mine.find((e) => e.id === v.slice(2)).code);
          else spec = await this._specFromInput(v.slice(2));
          room.selectTrack(spec);
        } catch (e) { msg.textContent = e.message; }
        render();
      };
      const randomBtn = h('button', { type: 'button', class: 'btn small', title: 'Un circuit intégré au hasard', onclick: () => {
        const pool = this.builtins.filter((b) => b.def.decor !== 'atelier');
        const b = pool[Math.floor(Math.random() * pool.length)];
        if (b) { room.selectTrack({ id: b.key, name: b.def.name }); this.audio.click(); render(); }
      } }, '🎲 Au hasard');
      const load = h('div', { class: 'mp-load' });
      load.innerHTML = '<input id="mp-id" placeholder="ID d\'un circuit de la communauté, ou code de circuit" spellcheck="false" autocomplete="off"><button class="btn" data-mp="load">Charger</button><button class="btn" data-mp="browse">Parcourir la communauté</button>';
      load.querySelector('[data-mp="load"]').onclick = async () => {
        msg.textContent = '';
        try { room.selectTrack(await this._specFromInput(load.querySelector('#mp-id').value)); this.audio.click(); } catch (e) { msg.textContent = e.message; }
        render();
      };
      load.querySelector('[data-mp="browse"]').onclick = async () => {
        msg.textContent = 'Chargement…';
        try { extra.community = (await online.listTracks({ sort: 'popular', limit: 30 })).map((r) => ({ id: r.id, name: `${r.name} · ${(r.players && r.players.name) || '?'}` })); fillTracks(); msg.textContent = extra.community.length ? 'Liste de la communauté ajoutée au menu « Circuit ».' : 'Aucun circuit publié.'; }
        catch (e) { msg.textContent = e.message; }
      };
      ui.trackBox.append(h('div', { class: 'mp-track' }, h('span', {}, 'Circuit'), ui.trackSel, randomBtn), load);
      // Championnat
      ui.cupBox = h('div', { class: 'mp-box mp-cupcfg' });
      ui.cupBox.innerHTML = `<label><span>Manches</span><select data-k="rounds">${[2, 3, 4, 5, 6].map((n) => opt(String(n), n + ' circuits', n === extra.rounds)).join('')}</select></label>`
        + `<label><span>Circuits</span><select data-k="pool">${Object.entries(POOLS).map(([k, v]) => opt(k, v, k === extra.pool)).join('')}</select></label>`;
      for (const el of ui.cupBox.querySelectorAll('[data-k]')) el.onchange = () => { extra[el.dataset.k] = el.dataset.k === 'rounds' ? +el.value : el.value; };
      // Course (Course, Championnat) : collisions, délai de fin
      ui.raceBox = h('div', { class: 'mp-box mp-racecfg' });
      ui.raceBox.innerHTML = `<label class="chk"><input type="checkbox" data-k="collisions"${extra.collisions ? ' checked' : ''}> Collisions douces (les voitures se poussent, et rebondissent sur les bots)</label>`
        + `<label><span>Après la première arrivée</span><select data-k="grace">${GRACES.map((s) => opt(String(s), s < 60 ? `${s} s` : `${s / 60} min`, s === extra.grace)).join('')}</select></label>`;
      // Bots (tous les modes)
      ui.botBox = h('div', { class: 'mp-box mp-botbox' });
      ui.botBox.innerHTML = `<div class="mp-botcfg"><label><span>🤖 Bots</span><select data-k="bots">${Array.from({ length: MAX_BOTS + 1 }, (_, n) => opt(String(n), n ? String(n) : 'Aucun', n === extra.bots)).join('')}</select></label>`
        + `<label><span>Niveau</span><select data-k="botLevel">${BOT_LEVEL_CHOICES.map((k) => opt(k, BOT_LEVEL_LABELS[k], k === extra.botLevel)).join('')}</select></label></div>`
        + '<p class="meta mp-botnote" data-botnote></p>';
      for (const el of [...ui.raceBox.querySelectorAll('[data-k]'), ...ui.botBox.querySelectorAll('[data-k]')]) el.onchange = () => {
        const k = el.dataset.k;
        extra[k] = el.type === 'checkbox' ? el.checked : k === 'bots' || k === 'grace' ? +el.value : el.value;
        if (k === 'bots' || k === 'botLevel') room.setBots(extra.bots, extra.botLevel);
        render();
      };
      // Salle : places, fermée, publique
      ui.roomBox = h('details', { class: 'mp-box mp-roomcfg', open: true }, h('summary', {}, 'Salle'));
      const roomCfg = h('div', { class: 'mp-roomrow' });
      roomCfg.innerHTML = `<label><span>Places</span><select data-k="max">${Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 2).map((n) => opt(String(n), n + ' joueurs', n === room.capacity)).join('')}</select></label>`
        + `<label class="chk"><input type="checkbox" data-k="locked"${room.locked ? ' checked' : ''}> Salle fermée (plus personne n’entre)</label>`
        + `<label class="chk mp-pubchk"><input type="checkbox" data-k="pub"${room.pub ? ' checked' : ''}> Salon public (visible dans la liste, sans code)</label>`
        + `<label class="chk"><input type="checkbox" data-k="auto"${extra.autoStart ? ' checked' : ''}> Départ automatique quand tout le monde est prêt</label>`;
      roomCfg.querySelector('[data-k="auto"]').onchange = (e) => { extra.autoStart = e.target.checked; render(); };
      roomCfg.querySelector('[data-k="max"]').onchange = (e) => { extra.max = +e.target.value; room.setConfig({ max: extra.max }); render(); };
      roomCfg.querySelector('[data-k="locked"]').onchange = (e) => { room.setConfig({ locked: e.target.checked }); render(); };
      const pubChk = roomCfg.querySelector('[data-k="pub"]');
      if (pubChk) pubChk.onchange = (e) => { room.pub = e.target.checked; this._syncDirectory(room); this._logRoom(room, e.target.checked ? '<span>🌐 La salle est maintenant dans les salons publics.</span>' : '<span>La salle n’est plus dans les salons publics.</span>'); render(); };
      ui.roomBox.append(roomCfg);
      ui.rules = this._roomRulesBlock(room);
      ui.stop = h('button', { type: 'button', class: 'btn danger', onclick: () => { room.stopCup(); render(); } }, 'Arrêter le championnat');
      mid.replaceChildren(h('h3', {}, 'Mode'), ui.modeRow, ui.trackBox, ui.cupBox, preview, ui.botBox, ui.raceBox, ui.roomBox, ui.rules, ui.stop, msg, note);
      return ui;
    };
    // -- Ce que voit un invité (reconstruit à chaque fois : aucun champ de saisie)
    const guestInfo = h('div', { class: 'mp-guest' });
    const buildGuest = () => { mid.replaceChildren(guestInfo, preview, msg, note); };
    const renderGuest = () => {
      const mode = room.hostMode || 'race', running = room.cupActive, ls = room.lobbyStatus();
      const hb = room.hostBots;
      const track = running && !(ls && ls.running === 'race') ? `Championnat en cours : manche ${Math.min(room.cup.total, (room.cupState ? room.cupState.n : room.cup.played) + 1)} sur ${room.cup.total}.`
        : room.track ? `Circuit : ${room.track.name || room.track.id}` : 'L\'hôte choisit le circuit…';
      guestInfo.innerHTML = `<div class="mp-mode"><span>Mode</span><b>${esc(MODES[mode] || MODES.race)}</b></div>`
        + `<p class="mp-track mp-track-name">${esc(track)}</p>`
        + `<p class="meta">${esc(MODE_HELP[mode] || '')}</p>`
        + (hb.n ? `<p>🤖 <span>${hb.n} bot${hb.n > 1 ? 's' : ''}</span> · <span>${esc(BOT_LEVEL_LABELS[hb.level] || '')}</span></p>` : '')
        + `<p class="meta"><span>${room.capacity} places</span>${room.locked ? ' · <span>🔒 salle fermée</span>' : ''}</p>`;
      // « Course en cours » : la course libre que l'hôte court réellement (message live, TECH-008), jamais un souvenir ; on la rejoint d'un clic.
      const live = !running && room.hostLive && room.state === 'lobby';
      note.innerHTML = `<span>${ls ? 'Manche en cours : tu joueras la suivante.' : running ? 'Tu rejoins à la prochaine manche.' : live ? 'Course en cours : rejoins-la.' : 'Clique « Je suis prêt » ; l\'hôte lance la course.'}</span>`
        + (room.rules ? ` <span>Règles :</span> ${describeRules(room.rules).map((r) => `<span>${esc(r)}</span>`).join(' · ')}.` : '');
      if (live) {
        const join = h('button', { type: 'button', class: 'btn primary', 'data-mp': 'join', onclick: () => { off(); if (!room.joinLive()) render(); } }, 'Rejoindre la course');
        guestInfo.append(join);
      }
    };
    const syncHost = () => {
      const ui = hostUi, mode = extra.mode, cup = mode === 'cup', race = mode === 'race', running = room.cupActive;
      for (const r of ui.modeRow.querySelectorAll('input')) r.checked = r.value === mode;
      ui.trackBox.hidden = cup; ui.cupBox.hidden = !cup; ui.raceBox.hidden = mode === 'free';
      if (ui.trackMode !== mode) ui.fillTracks();
      const want = room.trackId ? (room.trackId.startsWith('b-') ? 'b:' + room.trackId : room.trackId.startsWith('c:') ? room.trackId : '') : '';
      if (want && ui.trackSel.value !== want && [...ui.trackSel.options].some((o) => o.value === want)) ui.trackSel.value = want;
      ui.stop.hidden = !running;
      const maxSel = ui.roomBox.querySelector('[data-k="max"]'), lockChk = ui.roomBox.querySelector('[data-k="locked"]'), pubChk = ui.roomBox.querySelector('[data-k="pub"]');
      if (pubChk) pubChk.checked = room.pub;
      if (document.activeElement !== maxSel) maxSel.value = String(room.capacity);
      lockChk.checked = room.locked;
      const bots = extra.bots;
      const botNote = bots && !cup && room.track && !/^b-/.test(room.track.id);
      ui.botBox.querySelector('[data-botnote]').textContent = mode === 'free'
        ? 'Course libre : les bots sont des fantômes à battre, au niveau des médailles ; leur temps s’affiche au tableau de la salle.'
        : 'Les bots sont des pilotes automatiques au niveau des médailles, sur la grille derrière les joueurs. Avec les collisions douces, on rebondit sur eux ; eux gardent leur trajectoire (la même chez tous). Circuits intégrés seulement.';
      note.innerHTML = (cup && running ? '<span>Un championnat est en cours : « Relancer » le remplace.</span> ' : '') + `<span>${esc(MODE_HELP[mode])}</span>`
        + (botNote ? ' <span>Les bots ne courent pas sur ce circuit (seulement sur les circuits intégrés).</span>' : '');
      if (race && room.track && !/^(b-|c:)/.test(room.track.id)) msg.textContent = 'Pour une course à départ commun, choisis un circuit intégré ou de la communauté.';
      else if (msg.textContent.startsWith('Pour une course à départ commun')) msg.textContent = '';
    };
    const render = () => {
      if (!body.isConnected) return;
      const host = room.isHost, role = host ? 'host' : 'guest';
      if (role !== midRole) { midRole = role; hostUi = null; if (host) hostUi = buildHost(); else buildGuest(); }
      renderPlayers();
      if (host) syncHost(); else renderGuest();
      const readyBtn = document.querySelector('#modal-actions [data-mp="ready"]');
      if (readyBtn) readyBtn.textContent = room.meta.ready ? 'Plus prêt' : 'Je suis prêt';
      const start = document.querySelector('#modal-actions [data-mp="start"]');
      if (start) {
        const mode = extra.mode, cup = mode === 'cup', race = mode === 'race';
        start.hidden = !host;
        start.disabled = cup ? false : !room.track;
        start.textContent = cup ? (room.cupActive ? 'Relancer un championnat' : 'Lancer le championnat') : race ? 'Lancer la course' : room.launch && room.launch.kind === 'free' ? 'Relancer pour tous' : 'Lancer la course libre';
      }
      drawPreview();
      this._refreshLog(room);
      autoCheck();
    };
    if (room.isHost) { room.setMode(extra.mode); room.setBots(extra.bots, extra.botLevel); if (extra.max !== room.capacity && room.meta.host && !room.cup) room.setConfig({ max: Math.max(extra.max, room.list.length) }); }
    const EVENTS = ['members', 'track', 'cup', 'cupstop', 'cupround', 'rules', 'cfg'];
    const sub = (ev) => () => {
      if (!body.isConnected) return;
      if (ev === 'rules' && room.isHost) return;            // l'hôte ne redessine pas ses propres règles sous ses doigts
      if (ev === 'rules') { render(); return; }
      render();
    };
    const subs = EVENTS.map((e) => [e, sub(e)]);
    for (const [e, f] of subs) room.on(e, f);
    const off = () => { for (const [e, f] of subs) room.off(e, f); clearTimeout(this._autoT); this._autoT = null; setTimeout(() => this._roomBanner(), 0); };
    // « Lancer » (bouton de l'hôte, ou départ automatique) : vrai si la course part (la fenêtre se ferme).
    const doStart = (auto = false) => {
      const mode = extra.mode;
      const rc = room.readyCount();
      if (!auto && rc.total > 1 && rc.ready < rc.total && !this._mpForce) {
        msg.textContent = `${rc.total - rc.ready} joueur${rc.total - rc.ready > 1 ? 's ne sont' : ' n’est'} pas prêt${rc.total - rc.ready > 1 ? 's' : ''} : clique encore sur « Lancer » pour partir quand même.`;
        this._mpForce = true; setTimeout(() => { this._mpForce = false; }, 6000);
        return false;
      }
      this._mpForce = false;
      const bots = makeBots(extra.bots, extra.botLevel);
      const common = { collisions: extra.collisions, bots, grace: extra.grace * 1000 };
      if (mode === 'cup') {
        const rounds = buildPlaylist(poolFor(this.builtins, extra.pool, { rounds: extra.rounds }), { rounds: extra.rounds });
        if (!rounds.length) { msg.textContent = 'Aucun circuit dans cette sélection.'; return false; }
        off(); room.startCup({ rounds, ...common }); return true;
      }
      if (mode === 'race') {
        if (!room.track || !/^(b-|c:)/.test(room.track.id)) { msg.textContent = 'Choisis un circuit intégré ou de la communauté.'; return false; }
        off(); room.startCup({ rounds: [{ id: room.track.id, name: room.track.name || '', sig: room.track.sig || '' }], ...common }); return true;
      }
      if (!room.track) return false;
      off(); room.start(bots); return true;
    };
    // Départ automatique (0.32.0, réglage de l'hôte) : tout le monde prêt (au moins deux joueurs, l'hôte compris) : départ dans 3 s, annulé si quelqu'un ne l'est plus.
    const autoCheck = () => {
      const rc = room.readyCount(), on = extra.autoStart && room.isHost && rc.total > 1 && rc.ready === rc.total && !room.cupActive && body.isConnected;
      if (!on) { if (this._autoT) { clearTimeout(this._autoT); this._autoT = null; if (msg.dataset.auto) { msg.textContent = ''; delete msg.dataset.auto; } } return; }
      if (this._autoT) return;
      msg.textContent = 'Tout le monde est prêt : départ dans 3 s…'; msg.dataset.auto = '1';
      this._autoT = setTimeout(() => {
        this._autoT = null; delete msg.dataset.auto;
        const r = room.readyCount();
        if (body.isConnected && room.isHost && r.ready === r.total && doStart(true)) this.ui.closeModal();
      }, 3000);
    };
    // TECH-083 (TRANS-09) : retirés à la fermeture de la fenêtre, quelle qu'elle soit (Échap, départ d'une course, fenêtre remplacée), pas seulement par ses boutons.
    this.ui.modal({
      title: 'Salle multijoueur', body, wide: true, panelClass: 'mp-lobby-panel', onClose: off,
      actions: [
        { label: 'Lancer la course', primary: true, attrs: { 'data-mp': 'start' }, onClick: () => doStart() },
        { label: 'Je suis prêt', attrs: { 'data-mp': 'ready' }, onClick: () => { room.setReady(!room.meta.ready); this.audio.click(); return false; } },
        { label: 'Quitter la salle', danger: true, onClick: () => { off(); room.leave(); return true; } },
      ],
    });
    render();
    this._roomBanner();
  },

  // e : l'époque du lancement (room.js) ; la course la garde (opts.multi.epoch) : son arrivée ne compte que pour ce lancement (TECH-042).
  // TECH-049 (TRANS-08) : deux départs rapprochés (un circuit lent à télécharger, puis un intégré) : seul le DERNIER demandé est lancé ; un chargement
  // qui finit après une demande plus récente, ou après un autre lancement de la salle, est abandonné (son échec aussi : il ne ramène personne au salon).
  async _startMultiRace(room, spec, startLocal, cup = null, e = room.epoch, bots = null) {
    const req = this._mpReq = (this._mpReq || 0) + 1;
    const stale = () => req !== this._mpReq || room.closed || room.epoch !== e;
    let track;
    try { track = await this._resolveMultiTrack(room, spec); }
    catch (err) { if (stale()) return; this.ui.flash(err.message || 'Circuit impossible à charger.', 4); room.backToLobby(); if (!this.ui.modalOpen) this.multiLobby(room); return; }
    if (stale()) return;
    track = applyRules(track, room.rules);          // règles de la partie choisies par l'hôte (rules.js)
    this.ui.closeModal();
    this._removeCupPanel();
    // Course libre : chacun court à son rythme, le départ commun n'a de sens que pour le tout premier essai. Championnat : départ commun à chaque manche (grille).
    this.playTrack(track, { multi: { room, startLocal: Math.min(startLocal, performance.now() + 4000), cup, epoch: e, trackId: spec.id, bots: cup ? null : bots }, trackKey: null, seed: spec.id, difficulty: 1 });
    this._mountBoard(room);
    if (this._roomBanner) this._roomBanner();       // (le bandeau « Revenir à la salle » se retire pendant la course)
  },

  _leaveRaceToLobby(room) {
    this._removeBoard(); this._removeCupPanel();
    this._dispose();
    this.mode = 'menu';
    this.showMenu('menu');
    if (!room.closed) { room.backToLobby(); this.multiLobby(room); }
  },

  confirmLeaveMulti() {
    const room = this.session && this.session.opts.multi && this.session.opts.multi.room;
    if (!room || this.ui.modalOpen) return;
    if (this.session.cup) {
      // Championnat : on ne repasse pas par le salon (les autres sont en course) ; quitter = quitter la salle, la manche continue sans toi.
      this.ui.modal({
        title: 'Quitter le championnat ?', body: '<p>Tu quittes la salle : la manche continue sans toi et tu perds les points de ce championnat.</p>',
        actions: [{ label: 'Continuer', primary: true }, { label: 'Quitter', danger: true, onClick: () => { this._removeBoard(); this._removeCupPanel(); room.leave(); return true; } }],
      });
      return;
    }
    this.ui.modal({
      title: 'Quitter la course ?', body: '<p>Les autres continuent. Tu retournes au salon.</p>',
      actions: [{ label: 'Continuer', primary: true }, { label: 'Quitter la course', danger: true, onClick: () => { this._leaveRaceToLobby(room); return true; } }],
    });
  },

  // ---- Tableau de la salle (pendant la course) -------------------------------------------------------------------------
  // Course libre : meilleur temps de chacun. Championnat : classement EN DIRECT de la manche (place, écart en secondes, temps d'arrivée).
  _mountBoard(room) {
    this._removeBoard();
    const el = document.createElement('div');
    el.id = 'mp-board'; el.className = 'mp-board';
    el.setAttribute('aria-label', 'Temps de la salle');
    document.body.appendChild(el);
    this._board = { el, room };
    this._updateBoard();
  },

  _updateBoard() {
    const b = this._board;
    if (!b) return;
    const s = this.session;
    const em = this._boardEmote && this._boardEmote.until > performance.now() ? `<div class="mp-board-emote">💬 ${this._boardEmote.html}</div>` : '';
    if (s && s.cup && s.multi && s.multi.room === b.room && b.room.cup) { b.el.innerHTML = this._cupBoardHtml(b.room, s) + em; return; }
    const rows = b.room.ranking();
    const lt = (b.room.launch && b.room.launch.track) || b.room.track;          // le circuit du lancement couru (pas le choix du salon)
    b.el.innerHTML = `<div class="mp-board-h">Salle ${esc(b.room.code)} · <span${OFF}>${esc((lt && lt.name) || '')}</span></div>`
      + rows.map((r, i) => `<div class="mp-board-r${r.self ? ' me' : ''}"><b>${r.best != null ? i + 1 : '–'}</b><span${OFF}>${esc(r.name)}</span><i>${r.best != null ? formatTime(r.best / 120) : '--:--.---'}</i><em>${r.n ? '×' + r.n : ''}</em></div>`).join('')
      + em + '<div class="mp-board-f">R : nouvel essai · Échap : quitter</div>';
  },

  // (0.32.0) écarts en secondes : au premier pour chacun, et pour moi, à la voiture devant et à celle derrière (net/gaps.js).
  _cupBoardHtml(room, s) {
    const cup = room.cup, n = s.cup.n;
    const order = liveOrder(room.liveEntries((id) => (id === room.selfId ? s.prog : s.progOf(id))));
    const now = performance.now(), sep = decimalSep();
    const gt = s._gaps || (s._gaps = new GapTracker());
    for (const e of order) gt.note(e.id, e.finished != null ? 1 : e.prog, now);
    const gaps = leaderGaps(order, gt, now);
    const me = order.findIndex((e) => e.self);
    const total = (cup.rounds[n] && cup.rounds[n].name) || '';
    let near = '';
    if (me >= 0 && order[me].finished == null) {
      const ahead = order[me - 1], behind = order[me + 1];
      const ga = ahead ? gt.gap(ahead.id, order[me].prog, now) : null;
      const gb = behind && behind.finished == null ? gt.gap(order[me].id, behind.prog, now) : null;
      near = (ga != null ? `<span class="mp-near-a">▲ <span${OFF}>${esc(ahead.name)}</span> ${fmtGap(ga, sep).replace('+', '−')}</span>` : '')
        + (gb != null && behind.prog > 0 ? `<span class="mp-near-b">▼ <span${OFF}>${esc(behind.name)}</span> ${fmtGap(gb, sep)}</span>` : '');
    }
    return `<div class="mp-board-h">Manche ${n + 1}/${cup.total} · <span${OFF}>${esc(total)}</span></div>`
      + `<div class="mp-board-pos"><b>${me + 1 || '–'}</b><small>/${order.length}</small></div>`
      + (near ? `<div class="mp-near">${near}</div>` : '')
      + order.map((e, i) => {
        const cell = e.finished != null ? '🏁 ' + fmtSteps(e.finished) : e.gone ? '✕' : i === 0 ? 'En tête' : gaps[i] != null ? fmtGap(gaps[i], sep) : Math.round(Math.min(1, e.prog) * 100) + ' %';
        return `<div class="mp-board-r${e.self ? ' me' : ''}${e.gone ? ' gone' : ''}${e.bot ? ' bot' : ''}"><b>${i + 1}</b><span${OFF}>${esc(e.name)}</span><i>${cell}</i></div>`;
      }).join('')
      + '<div class="mp-board-f">R : retour au checkpoint (le chrono court) · Échap : quitter</div>';
  },

  // ---- Panneau de manche : résultats, classement général, manche suivante, podium ---------------------------------------
  _removeCupPanel() {
    if (this._cupPanel) { clearInterval(this._cupPanel.timer); clearInterval(this._cupPanel.voteTimer); this._cupPanel.el.remove(); this._cupPanel = null; }
  },

  // ---- Course suivante (0.32.0) : vote des circuits proposés par l'hôte, dans le panneau d'arrivée d'une Course ------------------------------
  _renderVotes(room) {
    const p = this._cupPanel, box = p && p.room === room && p.el.querySelector('[data-votes]');
    if (!box || !room.proposal || room.proposal.e !== room.epoch) return;
    box.hidden = false;
    const counts = room.voteCounts(), mine = room.meta.vote;
    const wrap = box.querySelector('.mp-votes');
    wrap.innerHTML = room.proposal.tracks.map((t, i) => {
      const b = this.builtins.find((x) => x.key === t.id), stars = b && b.def.difficulty ? '★'.repeat(Math.min(5, b.def.difficulty)) : '';
      return `<button type="button" class="mp-vote${mine === t.id ? ' on' : ''}" data-vote="${esc(t.id)}" aria-pressed="${mine === t.id}"><small>${i === 0 ? '🔁 Revanche' : '🎲 Nouveau circuit'}</small><b${OFF}>${esc(t.name || t.id)}</b><small>${stars}</small><i>${counts.get(t.id) || 0} vote${(counts.get(t.id) || 0) > 1 ? 's' : ''}</i></button>`;
    }).join('') + (room.isHost ? '<button type="button" class="btn primary mp-vote-go" data-vote-go>▶ Lancer maintenant</button>' : '');
    for (const b of wrap.querySelectorAll('[data-vote]')) b.onclick = () => { room.setVote(room.meta.vote === b.dataset.vote ? null : b.dataset.vote); this.audio.click(); };
    const go = wrap.querySelector('[data-vote-go]');
    if (go) go.onclick = () => this._launchVoted(room, true);
    this._voteTick(room);
  },
  _voteTick(room) {
    const p = this._cupPanel, left = p && p.room === room && p.el.querySelector('[data-voteleft]');
    if (!left || !room.proposal) return;
    const s = Math.max(0, Math.ceil((room.proposal.until - room.now()) / 1000));
    const any = [...room.voteCounts().values()].some((n) => n > 0);
    left.textContent = s > 0 ? `Départ du circuit le plus demandé dans ${s} s` : any ? 'Départ…' : 'Personne n’a voté : l’hôte choisit.';
    if (s === 0 && any && room.isHost) this._launchVoted(room, false);
  },
  // L'hôte lance la course suivante : le circuit le plus demandé (à défaut : la revanche, quand il le demande lui-même), mêmes bots, mêmes réglages.
  _launchVoted(room, now) {
    if (!room.isHost || !room.cup || !room.proposal || this._votedE === room.proposal.e) return;
    const t = room.voteWinner() || (now ? room.proposal.tracks[0] : null);
    if (!t) return;
    this._votedE = room.proposal.e;
    const cup = room.cup;
    room.startCup({ rounds: [{ id: t.id, name: t.name, sig: t.sig }], collisions: cup.collisions, bots: cup.bots.map((b) => ({ ...b })), grace: cup.grace });
  },

  _onCupRound(room, info) {
    this._removeBoard();
    const s = this.session;
    if (s && s.cup && s.multi.room === room) s.cupRoundOver();       // ceux qui roulent encore s'arrêtent : manche close par l'hôte
    this._showCupPanel(room, { round: info });
  },

  _showCupPanel(room, ctx) {
    this._removeCupPanel();
    const el = document.createElement('div');
    el.id = 'mp-cup'; el.className = 'mp-cup' + (room.cup && room.cup.total === 1 ? ' single' : '');      // (une course seule : pas de points)
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Championnat');
    const cup = room.cup;
    const nameOf = (id) => esc(cup.names.get(id) || '?');
    const medal = (i) => ['🥇', '🥈', '🥉'][i] || String(i + 1);
    let html;
    if (ctx.round) {
      const { n, result, standings, final } = ctx.round;
      const rt = cup.rounds[n];
      const single = cup.total === 1;      // (0.13.1) course à départ commun : une seule manche, pas de classement par points
      const lead = result.order.find((id) => result.times[id] != null), t0 = lead != null ? result.times[lead] : null;
      // (0.32.0) podium : les trois premiers de la manche (course) ou du classement final (championnat), en marches.
      const pod = (final && !single ? standings.map((r) => ({ id: r.id, name: r.name, sub: `${r.points} pt${r.points > 1 ? 's' : ''}` }))
        : result.order.filter((id) => result.times[id] != null).map((id) => ({ id, name: cup.names.get(id) || '?', sub: fmtSteps(result.times[id]) }))).slice(0, 3);
      const podium = (single || final) && pod.length ? `<div class="mp-podium">${[0, 1, 2].filter((i) => pod[i]).map((i) => `<div class="mp-step s${i + 1}${pod[i].id === room.selfId ? ' me' : ''}"><span>${medal(i)}</span><b${OFF}>${esc(pod[i].name)}</b><small>${esc(pod[i].sub)}</small><i></i></div>`).join('')}</div>` : '';
      html = `<h2>${single ? '🏁 Course terminée' : final ? '🏆 Championnat terminé' : `Manche ${n + 1}/${cup.total}`}</h2><p class="meta"${OFF}>${esc((rt && rt.name) || '')}</p>` + podium
        + `<h3>${single ? 'Arrivée' : 'Résultats de la manche'}</h3><div class="mp-tab">`
        + result.order.map((id, i) => `<div class="mp-row${id === room.selfId ? ' me' : ''}"><b>${result.times[id] != null ? medal(i) : '✕'}</b><span${OFF}>${nameOf(id)}</span><i>${result.times[id] != null ? fmtSteps(result.times[id]) + (i > 0 && t0 != null ? ` <small>${fmtGap((result.times[id] - t0) / STEPS_PER_S, decimalSep())}</small>` : '') : 'sans temps'}</i><em>${result.points[id] ? '+' + result.points[id] : ''}</em></div>`).join('')
        + (single ? '</div><div hidden>' : `</div><h3>${final ? 'Classement final' : 'Classement général'}</h3><div class="mp-tab">`)
        + standings.map((r, i) => `<div class="mp-row${r.id === room.selfId ? ' me' : ''}"><b>${final ? medal(i) : i + 1}</b><span${OFF}>${esc(r.name)}</span><i>${r.points} pt${r.points > 1 ? 's' : ''}</i><em>${r.wins ? r.wins + ' 🏁' : ''}</em></div>`).join('')
        + '</div>'
        + (final && single ? '<div class="mp-nextvote" data-votes hidden><h3>Course suivante</h3><div class="mp-votes"></div><p class="meta" data-voteleft></p></div>' : '')
        + (final ? `<p class="mp-want meta" data-want></p><div class="mp-cup-act">${room.isHost ? '<button class="btn primary" data-act="rematch">🔁 Revanche</button>' : '<button class="btn primary" data-act="want">🔁 Je veux une revanche</button>'}<button class="btn" data-act="lobby">Retour au salon</button></div>`
          : '<p class="mp-next" data-next></p><div class="mp-cup-act"><button class="btn danger" data-act="leave">Quitter le championnat</button></div>');
    } else {
      const k = ctx.wait ? ctx.wait.n + 1 : 1;
      html = `<h2>🏆 Championnat en cours</h2><p>Manche ${k}/${cup ? cup.total : '?'} : tu rejoins à la prochaine manche.</p><div class="mp-cup-act"><button class="btn danger" data-act="leave">Quitter</button></div>`;
    }
    el.innerHTML = html;
    // (0.32.0) messages rapides entre les manches, et le journal de la salle
    const log = h('ul', { class: 'mp-log mp-cup-log', 'aria-live': 'polite', 'data-code': room.code });
    el.append(this._emoteBar(room), log);
    document.body.appendChild(el);
    this._refreshLog(room);
    const act = (name, fn) => { const b = el.querySelector(`[data-act="${name}"]`); if (b) b.onclick = fn; };
    act('lobby', () => this._leaveRaceToLobby(room));
    // Revanche (0.13.1) : les invités la demandent, l'hôte voit les demandes et relance les mêmes circuits pour tous (mêmes bots, même délai).
    act('want', () => { room.setWant(room.meta.want === 'rematch' ? null : 'rematch'); });
    act('rematch', () => { room.startCup({ rounds: cup.rounds.map((r) => ({ ...r })), collisions: cup.collisions, bots: cup.bots.map((b) => ({ ...b })), grace: cup.grace }); });
    const wantEl = el.querySelector('[data-want]');
    if (wantEl) {
      const show = () => {
        if (!document.body.contains(el)) { room.off('members', show); return; }
        const w = room.wantCount();
        wantEl.textContent = w.n ? `Revanche demandée : ${w.n} / ${w.total}` : '';
        const b = el.querySelector('[data-act="want"]');
        if (b) b.textContent = room.meta.want === 'rematch' ? '✔ Revanche demandée' : '🔁 Je veux une revanche';
      };
      show(); room.on('members', show);
    }
    act('leave', () => { this._removeBoard(); this._removeCupPanel(); room.leave(); });
    this._cupPanel = { el, timer: null, room };
    this._roomBanner();
    // (0.32.0) course suivante : l'hôte propose la revanche et deux autres circuits ; chacun vote ; le plus demandé part au bout du délai (s'il y a au moins un vote).
    if (el.querySelector('[data-votes]')) {
      if (room.isHost && !(room.proposal && room.proposal.e === room.epoch)) {
        const cur = cup.rounds[0], pool = this.builtins.filter((b) => b.def.decor !== 'atelier' && b.key !== cur.id);
        const pick = [];
        while (pick.length < 2 && pool.length) { const b = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; pick.push({ id: b.key, name: b.def.name }); }
        room.proposeNext([{ id: cur.id, name: cur.name, sig: cur.sig }, ...pick]);
      }
      this._renderVotes(room);
      this._cupPanel.voteTimer = setInterval(() => this._voteTick(room), 250);
    }
    const next = el.querySelector('[data-next]');
    if (next) {
      const tick = () => {
        const st = room.cupState;
        if (!document.body.contains(el) || !st) { clearInterval(this._cupPanel && this._cupPanel.timer); return; }
        // (TECH-047) revenu après la clôture alors que la manche suivante est déjà partie sans lui : il la suit et jouera celle d'après
        if (st.phase === 'racing') { const cur = cup.rounds[st.n]; next.textContent = `Manche ${st.n + 1}/${cup.total}${cur && cur.name ? ' · ' + cur.name : ''} en cours : tu joueras la suivante.`; return; }
        const left = Math.max(0, Math.ceil((st.until - room.now()) / 1000));
        const nx = cup.rounds[cup.played];
        next.textContent = `Manche suivante${nx && nx.name ? ' : ' + nx.name : ''} dans ${left} s`;
      };
      tick();
      this._cupPanel.timer = setInterval(tick, 250);
    }
  },
};
