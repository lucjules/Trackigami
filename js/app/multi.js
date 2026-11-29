// Multijoueur : salons (privés par code, ou publics), circuit commun, lobby, départ en course à plusieurs, classement du salon, championnat (manches).
// Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance.
import { esc, OFF } from '../dom.js';
import { GAME_NAME } from '../version.js';
import { buildBuiltin } from '../tracks.js';
import { Track } from '../track.js';
import { applyRules, describeRules } from '../rules.js';
import { online } from '../online.js';
import { Room, defaultSignaling, normalizeCode, ROOM_RE, MAX_PLAYERS } from '../net/room.js';
import { buildPlaylist, poolFor, POOLS, liveOrder } from '../net/championship.js';
import { PublicDirectory, describeRoom, LOBBY_CODE } from '../net/directory.js';
import { createIceLoader } from '../net/ice.js';
import { saveResume, loadResume, clearResume } from '../net/resume.js';
import { listMyTracks, formatTime } from '../storage.js';
import { profile } from '../profile.js';
import { mapGeometry, fitView, drawTrackMap } from '../ui/trackMap.js';
const STEPS_PER_S = 120;
const fmtSteps = (steps) => (steps == null ? '—' : formatTime(steps / STEPS_PER_S));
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

  _bindRoom(room) {
    room.on('start', ({ trackId, track, startLocal, cup, e }) => this._startMultiRace(room, track || { id: trackId }, startLocal, cup, e));
    room.on('error', (e) => { this.ui.flash(e.message); });
    room.on('members', () => { this._updateBoard(); this._syncDirectory(room); });
    room.on('results', () => this._updateBoard());
    room.on('live', () => this._updateBoard());
    room.on('track', () => this._syncDirectory(room));
    room.on('cup', () => this._syncDirectory(room));
    room.on('cupround', (info) => this._onCupRound(room, info));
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
    room.on('hostover', () => this.ui.flash('★ Tu es maintenant l’hôte de la salle.', 3));
    room.on('closed', () => {
      clearResume();
      this._removeBoard(); this._removeCupPanel();
      if (this._dir) this._dir.retract();
      if (this.room === room) this.room = null;
      if (this.session && this.session.opts && this.session.opts.multi) this.showMenu('menu');
    });
  },

  // ---- Salons publics ----------------------------------------------------------------------------------------------
  _directory() {
    this._dir = this._dir || new PublicDirectory({ makeSignaling: ({ selfId, observe }) => defaultSignaling({ code: LOBBY_CODE, selfId, observe }, this._tokenFn()) });
    return this._dir;
  },

  // Le créateur d'un salon public y annonce sa fiche (circuit, joueurs, mode) ; elle disparaît quand il part ou décoche « public ».
  _syncDirectory(room) {
    const pub = this._mpExtra && this._mpExtra.pub && room.meta.host && !room.closed;
    if (!pub && !this._dir) return;
    clearTimeout(this._dirT);
    this._dirT = setTimeout(() => {
      if (!pub) { this._dir.retract(); return; }
      this._directory().announce(describeRoom(room)).catch(() => { this.ui.flash('Annuaire des salons publics injoignable.', 3); this._mpExtra.pub = false; });
    }, 700);
  },

  multiPublic() {
    const body = document.createElement('div');
    const note = document.createElement('p');
    note.className = 'meta'; note.textContent = 'Recherche des salons publics…';
    const list = document.createElement('div');
    list.className = 'mp-public';
    const err = document.createElement('p');
    err.className = 'mp-err'; err.setAttribute('role', 'alert');
    body.append(note, list, err);
    let stop = null, closed = false;
    const join = async (code) => {
      err.textContent = '';
      try { const room = await Room.join(code, this._roomOpts(code)); this.room = room; this._bindRoom(room); this.ui.closeModal(); this.multiLobby(room); }
      catch (e) { err.textContent = e.message || 'Impossible de rejoindre.'; }
    };
    const render = (rows) => {
      note.textContent = rows.length ? `${rows.length} salon${rows.length > 1 ? 's' : ''} public${rows.length > 1 ? 's' : ''}` : 'Aucun salon public pour le moment. Crée le tien (« Salon public » dans le salon) !';
      list.innerHTML = rows.map((r) => `<div class="mp-pub"><span><b>${esc(r.host)}</b> · ${r.mode === 'cup' ? `🏆 championnat${r.rounds ? ` ${r.round || 1}/${r.rounds}` : ''}` : 'course libre'}${r.track ? ' · ' + esc(r.track) : ''}</span><i>${r.players}/${r.max}</i><button class="btn" data-code="${esc(r.code)}"${r.players >= r.max ? ' disabled' : ''}>Rejoindre</button></div>`).join('');
      for (const b of list.querySelectorAll('button[data-code]')) b.onclick = () => join(b.dataset.code);
    };
    this.ui.modal({
      title: 'Salons publics', body, actions: [{ label: 'Retour', onClick: () => { this.multiMenu(); return false; } }],
      onClose: () => { closed = true; if (stop) stop(); },
    });
    this._directory().watch(render).then((s) => { if (closed) s(); else stop = s; }).catch((e) => { note.textContent = ''; err.textContent = e.message || 'Annuaire injoignable.'; });
  },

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
    const t = String(text || '').trim();
    if (!t) throw new Error('Colle un ID de circuit de la communauté ou un code de circuit.');
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(t);
    if (uuid) {
      const { track, name } = await this._loadCommunityTrack(uuid[0].toLowerCase());
      return { id: 'c:' + uuid[0].toLowerCase(), name, sig: track.signature() };
    }
    let track;
    try { track = Track.decode(t); } catch { throw new Error('Ni un ID de circuit, ni un code de circuit valide.'); }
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

  multiMenu() {
    if (this.room && !this.room.closed) { this.multiLobby(this.room); return; }
    const wrap = document.createElement('div');
    wrap.innerHTML = `<p><b>Course</b> : un circuit, départ commun sur une grille, classement à l'arrivée. <b>Championnat</b> : plusieurs circuits à la suite, des points par place.
      <b>Course libre</b> : même circuit, chacun à son rythme, en voitures fantômes (aucune collision), on recommence quand on veut (R).
      Jusqu'à ${MAX_PLAYERS} joueurs. Une salle se rejoint avec un code de 6 caractères, un lien d'invitation, ou depuis la liste des salons publics.</p>
      <label class="mp-join"><span>Rejoindre une salle</span><input id="mp-code" maxlength="8" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <p class="mp-err" id="mp-err" role="alert"></p>`;
    const err = (m) => { wrap.querySelector('#mp-err').textContent = m || ''; };
    const busy = (b) => document.querySelectorAll('#modal-actions button').forEach((x) => { x.disabled = b; });
    const go = async (fn) => {
      err(''); busy(true);
      try { await this._enterRoom(await fn()); }
      catch (e) { err(e.message || 'Impossible de se connecter.'); busy(false); }
    };
    this.ui.modal({
      title: 'Multijoueur', body: wrap,
      actions: [
        { label: 'Créer une salle', primary: true, onClick: () => { go(() => Room.create(this._roomOpts())); return false; } },
        { label: 'Rejoindre', onClick: () => {
          const code = normalizeCode(wrap.querySelector('#mp-code').value);
          if (!ROOM_RE.test(code)) { err('Code invalide : 6 caractères (lettres et chiffres, sans 0, O, 1, I).'); return false; }
          go(() => Room.join(code, this._roomOpts(code))); return false;
        } },
        { label: 'Salons publics', onClick: () => { this.multiPublic(); return false; } },
        { label: 'Fermer' },
      ],
    });
    setTimeout(() => { const i = wrap.querySelector('#mp-code'); if (i) i.focus(); }, 50);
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

  // Salon (0.13.1, refait) : en grand ; à gauche le code, l'invitation et les joueurs (voiture, prêt, liaison) ; à droite le mode, le circuit (avec son
  // aperçu) et les réglages (hôte) ou ce qu'a choisi l'hôte (invité). Trois modes : Course (départ commun, une manche), Championnat, Course libre.
  multiLobby(room) {
    const body = document.createElement('div');
    body.className = 'mp-lobby';
    const left = document.createElement('div'), right = document.createElement('div');
    left.className = 'mp-col mp-left'; right.className = 'mp-col mp-right';
    body.append(left, right);
    const code = document.createElement('div');
    code.className = 'mp-code';
    code.innerHTML = `<small>Code de la salle</small><b>${esc(room.code)}</b>`;
    const invite = document.createElement('div');
    invite.className = 'mp-invite';
    const copyBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: '🔗 Copier le lien d’invitation' });
    copyBtn.dataset.mp = 'copy';
    copyBtn.onclick = async () => {
      try { await navigator.clipboard.writeText(this.inviteLink(room)); this.ui.flash('Lien copié : envoie-le à tes amis.', 2.4); }
      catch { this.ui.flash(this.inviteLink(room), 6); }
    };
    invite.append(copyBtn);
    if (navigator.share) {
      const shareBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: '📤 Partager' });
      shareBtn.onclick = () => navigator.share({ title: GAME_NAME, text: `Rejoins ma salle (code ${room.code})`, url: this.inviteLink(room) }).catch(() => {});
      invite.append(shareBtn);
    }
    const list = document.createElement('ul');
    list.className = 'mp-list mp-cards';
    const netNote = document.createElement('p');
    netNote.className = 'mp-netnote meta';
    const readyLine = document.createElement('p');
    readyLine.className = 'mp-readyline';
    left.append(code, invite, list, readyLine, netNote);
    const modeRow = document.createElement('div');
    modeRow.className = 'mp-mode';
    const trackRow = document.createElement('div');
    trackRow.className = 'mp-track';
    const preview = document.createElement('canvas');
    preview.className = 'mp-preview'; preview.width = 320; preview.height = 170;
    const pick = document.createElement('div');
    pick.className = 'mp-pick';
    const note = document.createElement('p');
    note.className = 'meta';
    const msg = document.createElement('p');
    msg.className = 'mp-err'; msg.setAttribute('role', 'alert');
    right.append(modeRow, trackRow, preview, pick, msg, note);
    const LINK = { self: '', open: '● connecté', connecting: '… connexion', proving: '… connexion', failed: '✕ liaison impossible', closed: '✕ déconnecté', incompatible: '✕ autre version', away: '⏳ reconnexion' };
    const MODES = { race: 'Course', cup: 'Championnat', free: 'Course libre' };
    // Choix de l'hôte, gardés d'une ouverture du salon à l'autre : circuits ajoutés à la liste, mode, nombre de manches, sélection, collisions, salon public.
    const extra = this._mpExtra = Object.assign({ mine: [], community: [], mode: 'race', rounds: 3, pool: 'all', collisions: true, pub: false }, this._mpExtra);
    const drawPreview = () => {
      const id = room.trackId, b = id && this.builtins.find((x) => x.key === id);
      preview.hidden = !b || extra.mode === 'cup' && room.meta.host;
      if (!b) return;
      try {
        const g = preview.getContext('2d'), geom = mapGeometry(b.track);
        g.clearRect(0, 0, preview.width, preview.height);
        drawTrackMap(g, geom, fitView(geom.bounds, preview.width, preview.height, 10), { bg: '#16122b' });
      } catch { preview.hidden = true; }
    };
    const render = () => {
      const host = room.isHost, mode = host ? extra.mode : room.hostMode || 'race';
      // Joueurs : voiture (couleurs du garage), nom, hôte, prêt, liaison.
      list.innerHTML = room.list.map((m) => {
        const c = m.car || {}, col = /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : '#8890a6', col2 = /^#[0-9a-f]{6}$/i.test(c.color2 || '') ? c.color2 : '#23242f';
        return `<li class="mp-card${m.self ? ' me' : ''}${m.ready ? ' ready' : ''}" data-id="${esc(m.id)}"><span class="mp-car" style="background:${col};border-color:${col2}" aria-hidden="true"></span>`
          + `<span class="mp-who"><b>${m.id === room.hostId ? '★ ' : ''}<span${OFF}>${esc(m.name)}</span>${m.self ? ' (toi)' : ''}</b><small>${m.ready ? '✔ Prêt' : m.racing ? '🏁 En course' : 'Pas prêt'}</small></span>`
          + `<i>${LINK[m.link] || ''}${m.link === 'open' && m.rtt ? ` · ${Math.round(m.rtt)} ms` : ''}</i></li>`;
      }).join('');
      const rc = room.readyCount();
      readyLine.textContent = `${rc.ready} / ${rc.total} prêt${rc.total > 1 ? 's' : ''}`;
      // Liaison impossible : dire pourquoi et quoi faire (pas de relais réseau pour l'instant).
      const failed = room.list.filter((m) => m.link === 'failed');
      netNote.textContent = failed.length ? `Connexion impossible avec ${failed.map((m) => m.name).join(', ')} : vos réseaux bloquent la connexion directe entre joueurs (4G, réseau d'école ou d'entreprise). Essayez depuis un autre réseau (Wi-Fi à la maison, partage de connexion).` : '';
      const readyBtn = document.querySelector('#modal-actions [data-mp="ready"]');
      if (readyBtn) readyBtn.textContent = room.meta.ready ? 'Plus prêt' : 'Je suis prêt';
      modeRow.innerHTML = ''; trackRow.innerHTML = ''; pick.innerHTML = '';
      const cup = mode === 'cup', race = mode === 'race';
      const start = document.querySelector('#modal-actions [data-mp="start"]');
      if (start) {
        start.hidden = !host;
        start.disabled = cup ? false : !room.track;
        start.textContent = cup ? (room.cupActive ? 'Relancer un championnat' : 'Lancer le championnat') : race ? 'Lancer la course' : room.launch && room.launch.kind === 'free' ? 'Relancer pour tous' : 'Lancer la course libre';
      }
      const running = room.cupActive;
      if (!host) {
        modeRow.innerHTML = `<span>Mode</span><b>${esc(MODES[mode] || MODES.race)}</b>`;
        // GAME-008 : une manche tourne sans moi (arrivé pendant la course) : le circuit est visible et je sais que je jouerai la suivante.
        const ls = room.lobbyStatus();
        trackRow.textContent = running && !(ls && ls.running === 'race') ? `Championnat en cours : manche ${Math.min(room.cup.total, (room.cupState ? room.cupState.n : room.cup.played) + 1)} sur ${room.cup.total}.`
          : room.track ? `Circuit : ${room.track.name || room.track.id}` : 'L\'hôte choisit le circuit…';
        // « Course en cours » : la course libre que l'hôte court réellement (message live, TECH-008), jamais un souvenir ; on la rejoint d'un clic.
        const live = !running && room.hostLive && room.state === 'lobby';
        note.textContent = (ls ? 'Manche en cours : tu joueras la suivante.' : running ? 'Tu rejoins à la prochaine manche.' : live ? 'Course en cours : rejoins-la.' : 'Clique « Je suis prêt » ; l\'hôte lance la course.') + (room.rules ? ' Règles : ' + describeRules(room.rules).join(' · ') + '.' : '');
        if (live) {
          const join = Object.assign(document.createElement('button'), { type: 'button', className: 'btn primary', textContent: 'Rejoindre la course' });
          join.dataset.mp = 'join';
          join.onclick = () => { off(); if (!room.joinLive()) render(); };
          pick.append(join);
        }
        drawPreview();
        return;
      }
      // Mode : course (départ commun), championnat (manches, points) ou course libre (chacun à son rythme).
      modeRow.innerHTML = `<span>Mode</span>${Object.entries(MODES).map(([k, l]) => `<label><input type="radio" name="mp-mode" value="${k}"${mode === k ? ' checked' : ''}> ${l}</label>`).join('')}`;
      for (const r of modeRow.querySelectorAll('input')) r.onchange = () => { extra.mode = r.value; room.setMode(r.value); render(); };
      const opt = (v, label, selected) => `<option value="${esc(v)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
      if (cup) {
        const cfg = document.createElement('div');
        cfg.className = 'mp-cupcfg';
        cfg.innerHTML = `<label><span>Manches</span><select data-k="rounds">${[2, 3, 4, 5, 6].map((n) => opt(String(n), n + ' circuits', n === extra.rounds)).join('')}</select></label>`
          + `<label><span>Circuits</span><select data-k="pool">${Object.entries(POOLS).map(([k, v]) => opt(k, v, k === extra.pool)).join('')}</select></label>`
          + `<label class="chk"><input type="checkbox" data-k="collisions"${extra.collisions ? ' checked' : ''}> Collisions douces (les voitures se poussent)</label>`;
        for (const el of cfg.querySelectorAll('[data-k]')) el.onchange = () => { extra[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.dataset.k === 'rounds' ? +el.value : el.value; };
        pick.append(cfg);
        note.textContent = running ? 'Un championnat est en cours : « Relancer » le remplace.' : 'Barème : 10, 8, 6, 5, 4, 3, 2, 1 points par place. Les circuits sont tirés au sort, du plus facile au plus dur.';
      } else {
        note.textContent = race ? 'Départ commun sur une grille, classement à l\'arrivée. Circuits intégrés ou de la communauté.' : 'Chacun court à son rythme, en voitures fantômes.';
        const sel = document.createElement('select');
        const mine = race ? [] : listMyTracks();      // (course à départ commun : circuits intégrés ou de la communauté, que chacun charge lui-même)
        sel.innerHTML = '<option value="">Choisis un circuit…</option>'
          + '<optgroup label="Circuits intégrés">' + this.builtins.map((b) => opt('b:' + b.key, b.def.name, room.trackId === b.key)).join('') + '</optgroup>'
          + (mine.length ? '<optgroup label="Mes circuits">' + mine.map((e) => opt('m:' + e.id, e.name)).join('') + '</optgroup>' : '')
          + (extra.community.length ? '<optgroup label="Communauté">' + extra.community.map((r) => opt('c:' + r.id, r.name, room.trackId === 'c:' + r.id)).join('') + '</optgroup>' : '');
        sel.onchange = async () => {
          msg.textContent = '';
          const v = sel.value; if (!v) return;
          try {
            let spec;
            if (v.startsWith('b:')) spec = { id: v.slice(2), name: (this.builtins.find((b) => b.key === v.slice(2)) || { def: {} }).def.name };
            else if (v.startsWith('m:')) spec = await this._specFromInput(mine.find((e) => e.id === v.slice(2)).code);
            else spec = await this._specFromInput(v.slice(2));
            room.selectTrack(spec);
          } catch (e) { msg.textContent = e.message; }
          render();
        };
        trackRow.append(Object.assign(document.createElement('span'), { textContent: 'Circuit' }), sel);
        const row = document.createElement('div');
        row.className = 'mp-load';
        row.innerHTML = '<input id="mp-id" placeholder="ID d\'un circuit de la communauté, ou code de circuit" spellcheck="false" autocomplete="off"><button class="btn" data-mp="load">Charger</button><button class="btn" data-mp="browse">Parcourir la communauté</button>';
        row.querySelector('[data-mp="load"]').onclick = async () => {
          msg.textContent = '';
          try { room.selectTrack(await this._specFromInput(row.querySelector('#mp-id').value)); this.audio.click(); } catch (e) { msg.textContent = e.message; }
          render();
        };
        row.querySelector('[data-mp="browse"]').onclick = async () => {
          msg.textContent = 'Chargement…';
          try { extra.community = (await online.listTracks({ sort: 'popular', limit: 30 })).map((r) => ({ id: r.id, name: `${r.name} · ${(r.players && r.players.name) || '?'}` })); msg.textContent = extra.community.length ? 'Liste de la communauté ajoutée au menu « Circuit ».' : 'Aucun circuit publié.'; }
          catch (e) { msg.textContent = e.message; return; }
          const keep = msg.textContent; render(); msg.textContent = keep;
        };
        pick.append(row);
        if (race) {
          const col = document.createElement('label');
          col.className = 'chk';
          col.innerHTML = `<input type="checkbox" data-k="collisions"${extra.collisions ? ' checked' : ''}> Collisions douces (les voitures se poussent)`;
          col.querySelector('input').onchange = (e) => { extra.collisions = e.target.checked; };
          pick.append(col);
          if (room.track && !/^(b-|c:)/.test(room.track.id)) msg.textContent = 'Pour une course à départ commun, choisis un circuit intégré ou de la communauté.';
        }
      }
      // Salon public : visible dans la liste « Salons publics » (réservé au créateur du salon).
      if (room.meta.host) {
        const pub = document.createElement('label');
        pub.className = 'chk mp-pubchk';
        pub.innerHTML = `<input type="checkbox"${extra.pub ? ' checked' : ''}> Salon public (visible dans la liste, sans code)`;
        pub.querySelector('input').onchange = (e) => { extra.pub = e.target.checked; this._syncDirectory(room); };
        pick.append(pub);
      }
      pick.append(this._roomRulesBlock(room));
      if (running) {
        const stop = document.createElement('button');
        stop.className = 'btn danger'; stop.textContent = 'Arrêter le championnat';
        stop.onclick = () => { room.stopCup(); render(); };
        pick.append(stop);
      }
      drawPreview();
    };
    if (room.isHost) room.setMode(extra.mode);
    const EVENTS = ['members', 'track', 'cup', 'cupstop', 'cupround', ...(room.meta.host ? [] : ['rules'])];       // l'hôte ne redessine pas ses propres réglages sous ses doigts
    const sub = () => { if (document.body.contains(body)) render(); };
    for (const e of EVENTS) room.on(e, sub);
    const off = () => { for (const e of EVENTS) room.off(e, sub); };
    // TECH-083 (TRANS-09) : retirés à la fermeture de la fenêtre, quelle qu'elle soit (Échap, départ d'une course, fenêtre remplacée), pas seulement par ses boutons.
    this.ui.modal({
      title: 'Salle multijoueur', body, wide: true, panelClass: 'mp-lobby-panel', onClose: off,
      actions: [
        { label: 'Lancer la course', primary: true, attrs: { 'data-mp': 'start' }, onClick: () => {
          const mode = extra.mode;
          const rc = room.readyCount();
          if (rc.ready < rc.total && !this._mpForce) {
            msg.textContent = `${rc.total - rc.ready} joueur${rc.total - rc.ready > 1 ? 's ne sont' : ' n’est'} pas prêt${rc.total - rc.ready > 1 ? 's' : ''} : clique encore sur « Lancer » pour partir quand même.`;
            this._mpForce = true; setTimeout(() => { this._mpForce = false; }, 6000);
            return false;
          }
          this._mpForce = false;
          if (mode === 'cup') {
            const rounds = buildPlaylist(poolFor(this.builtins, extra.pool, { rounds: extra.rounds }), { rounds: extra.rounds });
            if (!rounds.length) { msg.textContent = 'Aucun circuit dans cette sélection.'; return false; }
            off(); room.startCup({ rounds, collisions: extra.collisions }); return true;
          }
          if (mode === 'race') {
            if (!room.track || !/^(b-|c:)/.test(room.track.id)) { msg.textContent = 'Choisis un circuit intégré ou de la communauté.'; return false; }
            off(); room.startCup({ rounds: [{ id: room.track.id, name: room.track.name || '', sig: room.track.sig || '' }], collisions: extra.collisions }); return true;
          }
          off(); room.start(); return true;
        } },
        { label: 'Je suis prêt', attrs: { 'data-mp': 'ready' }, onClick: () => { room.setReady(!room.meta.ready); this.audio.click(); return false; } },
        { label: 'Quitter la salle', danger: true, onClick: () => { off(); room.leave(); return true; } },
      ],
    });
    render();
  },

  // e : l'époque du lancement (room.js) ; la course la garde (opts.multi.epoch) : son arrivée ne compte que pour ce lancement (TECH-042).
  // TECH-049 (TRANS-08) : deux départs rapprochés (un circuit lent à télécharger, puis un intégré) : seul le DERNIER demandé est lancé ; un chargement
  // qui finit après une demande plus récente, ou après un autre lancement de la salle, est abandonné (son échec aussi : il ne ramène personne au salon).
  async _startMultiRace(room, spec, startLocal, cup = null, e = room.epoch) {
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
    this.playTrack(track, { multi: { room, startLocal: Math.min(startLocal, performance.now() + 4000), cup, epoch: e }, trackKey: null, seed: spec.id, difficulty: 1 });
    this._mountBoard(room);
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
  // Course libre : meilleur temps de chacun. Championnat : classement EN DIRECT de la manche (place, avancement ou temps d'arrivée).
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
    if (s && s.cup && s.multi && s.multi.room === b.room && b.room.cup) { b.el.innerHTML = this._cupBoardHtml(b.room, s); return; }
    const rows = b.room.ranking();
    const lt = (b.room.launch && b.room.launch.track) || b.room.track;          // le circuit du lancement couru (pas le choix du salon)
    b.el.innerHTML = `<div class="mp-board-h">Salle ${esc(b.room.code)} · ${esc((lt && lt.name) || '')}</div>`
      + rows.map((r, i) => `<div class="mp-board-r${r.self ? ' me' : ''}"><b>${r.best != null ? i + 1 : '–'}</b><span${OFF}>${esc(r.name)}</span><i>${r.best != null ? formatTime(r.best / 120) : '--:--.---'}</i><em>${r.n ? '×' + r.n : ''}</em></div>`).join('')
      + '<div class="mp-board-f">R : nouvel essai · Échap : quitter</div>';
  },

  _cupBoardHtml(room, s) {
    const cup = room.cup, n = s.cup.n;
    const order = liveOrder(room.liveEntries((id) => (id === room.selfId ? s.prog : s.progOf(id))));
    const me = order.findIndex((e) => e.self) + 1;
    const total = (cup.rounds[n] && cup.rounds[n].name) || '';
    return `<div class="mp-board-h">Manche ${n + 1}/${cup.total} · ${esc(total)}</div>`
      + `<div class="mp-board-pos"><b>${me || '–'}</b><small>/${order.length}</small></div>`
      + order.map((e, i) => `<div class="mp-board-r${e.self ? ' me' : ''}${e.gone ? ' gone' : ''}"><b>${i + 1}</b><span${OFF}>${esc(e.name)}</span><i>${e.finished != null ? '🏁 ' + fmtSteps(e.finished) : e.gone ? '✕' : Math.round(Math.min(1, e.prog) * 100) + ' %'}</i></div>`).join('')
      + '<div class="mp-board-f">R : retour au checkpoint (le chrono court) · Échap : quitter</div>';
  },

  // ---- Panneau de manche : résultats, classement général, manche suivante, podium ---------------------------------------
  _removeCupPanel() {
    if (this._cupPanel) { clearInterval(this._cupPanel.timer); this._cupPanel.el.remove(); this._cupPanel = null; }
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
      html = `<h2>${single ? '🏁 Course terminée' : final ? '🏆 Championnat terminé' : `Manche ${n + 1}/${cup.total}`}</h2><p class="meta">${esc((rt && rt.name) || '')}</p>`
        + `<h3>${single ? 'Arrivée' : 'Résultats de la manche'}</h3><div class="mp-tab">`
        + result.order.map((id, i) => `<div class="mp-row${id === room.selfId ? ' me' : ''}"><b>${result.times[id] != null ? medal(i) : '✕'}</b><span>${nameOf(id)}</span><i>${result.times[id] != null ? fmtSteps(result.times[id]) : 'sans temps'}</i><em>${result.points[id] ? '+' + result.points[id] : ''}</em></div>`).join('')
        + (single ? '</div><div hidden>' : `</div><h3>${final ? 'Classement final' : 'Classement général'}</h3><div class="mp-tab">`)
        + standings.map((r, i) => `<div class="mp-row${r.id === room.selfId ? ' me' : ''}"><b>${final ? medal(i) : i + 1}</b><span${OFF}>${esc(r.name)}</span><i>${r.points} pt${r.points > 1 ? 's' : ''}</i><em>${r.wins ? r.wins + ' 🏁' : ''}</em></div>`).join('')
        + '</div>'
        + (final ? `<p class="mp-want meta" data-want></p><div class="mp-cup-act">${room.isHost ? '<button class="btn primary" data-act="rematch">🔁 Revanche</button>' : '<button class="btn primary" data-act="want">🔁 Je veux une revanche</button>'}<button class="btn" data-act="lobby">Retour au salon</button></div>`
          : '<p class="mp-next" data-next></p><div class="mp-cup-act"><button class="btn danger" data-act="leave">Quitter le championnat</button></div>');
    } else {
      const k = ctx.wait ? ctx.wait.n + 1 : 1;
      html = `<h2>🏆 Championnat en cours</h2><p>Manche ${k}/${cup ? cup.total : '?'} : tu rejoins à la prochaine manche.</p><div class="mp-cup-act"><button class="btn danger" data-act="leave">Quitter</button></div>`;
    }
    el.innerHTML = html;
    document.body.appendChild(el);
    const act = (name, fn) => { const b = el.querySelector(`[data-act="${name}"]`); if (b) b.onclick = fn; };
    act('lobby', () => this._leaveRaceToLobby(room));
    // Revanche (0.13.1) : les invités la demandent, l'hôte voit les demandes et relance les mêmes circuits pour tous.
    act('want', () => { room.setWant(room.meta.want === 'rematch' ? null : 'rematch'); });
    act('rematch', () => { room.startCup({ rounds: cup.rounds.map((r) => ({ ...r })), collisions: cup.collisions }); });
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
    this._cupPanel = { el, timer: null };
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
