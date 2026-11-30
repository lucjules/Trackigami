// Annuaire des salons PUBLICS : une liste de salons ouverts à tous, sans devoir échanger un code.
//
// Un canal Realtime commun (« copytrack-room-LOBBY » : 5 lettres, un vrai salon en a 6, il ne peut jamais y avoir collision) sert de tableau d'affichage : l'hôte d'un
// salon public s'y inscrit avec une fiche (code, son nom, circuit, nombre de joueurs, mode), qui disparaît dès qu'il part. Qui veut la liste s'y abonne SANS s'y inscrire.
// Les paquets de jeu, eux, ne passent jamais ici. Ce que la fiche contient est public : aucun identifiant de compte, aucune adresse.
//
// Les fiches viennent d'inconnus : chacune est validée (forme, longueurs, version compatible) avant d'être affichée, la liste est bornée. Une fausse fiche ne mène
// qu'à « Salle introuvable » : on ne peut pas faire entrer quelqu'un dans un salon qu'il n'a pas choisi de rejoindre.
import { Emitter } from './signaling.js';
import { ROOM_RE, MAX_PLAYERS } from './room.js';
import { PHYS_VER, NET_VER } from '../version.js';

export const LOBBY_CODE = 'LOBBY';
export const MAX_LISTED = 40;

const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').slice(0, n);

// Fiche d'un salon (ce que l'hôte annonce).
export function describeRoom(room) {
  const t = room.cup && !room.cup.finished && room.cupState ? room.cup.rounds[room.cupState.n] : room.track;
  const live = !!(room.cup && !room.cup.finished);
  // (0.32.0) le mode réel : une « Course » (championnat d'une manche) n'est plus annoncée « championnat 1/1 » ; au salon, le mode choisi par l'hôte.
  const mode = live ? (room.cup.total === 1 ? 'race' : 'cup') : ['race', 'cup', 'free'].includes(room.meta.mode) ? room.meta.mode : 'free';
  return {
    code: room.code, host: room.meta.name, track: str(t && t.name, 40), players: room.list.length, max: room.capacity || MAX_PLAYERS,
    mode, live: live || room.state === 'racing', round: live && room.cupState ? room.cupState.n + 1 : 0, rounds: live ? room.cup.total : 0,
    bots: room.cup && !room.cup.finished ? room.cup.bots.length : (room.botCount | 0), lock: !!room.locked,
    v: PHYS_VER, net: NET_VER,
  };
}

// Valide une fiche reçue ; null si elle est invalide ou d'une autre version du jeu.
export function cleanListing(meta) {
  const r = meta && typeof meta === 'object' ? meta.room : null;
  if (!r || typeof r.code !== 'string' || !ROOM_RE.test(r.code) || r.v !== PHYS_VER || r.net !== NET_VER) return null;
  const n = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.floor(+v))) : lo);
  return { code: r.code, host: str(r.host, 20) || '?', track: str(r.track, 40), players: n(r.players, 1, MAX_PLAYERS), max: n(r.max || MAX_PLAYERS, 2, MAX_PLAYERS),
    mode: ['race', 'cup', 'free'].includes(r.mode) ? r.mode : 'free', live: r.live === true, round: n(r.round, 0, 10), rounds: n(r.rounds, 0, 10), bots: n(r.bots, 0, 7), lock: r.lock === true };
}

export class PublicDirectory extends Emitter {
  // makeSignaling({ selfId, observe }) : voir defaultSignaling (room.js)
  constructor({ makeSignaling, selfId = Math.random().toString(36).slice(2) + Date.now().toString(36) }) {
    super();
    this.makeSignaling = makeSignaling; this.selfId = selfId;
    this.ann = null; this.watcher = null;
  }

  // Inscrit (ou met à jour) la fiche d'un salon.
  // Retrait pendant l'annonce (TECH-082 : jeton ou connexion encore en cours) : la jonction est abandonnée et sa connexion fermée ; si elle a quand
  // même abouti, elle est fermée dès son retour. Un retrait voulu n'est pas une erreur.
  // (0.32.0) une mise à jour pendant la jonction n'est pas envoyée sur un canal pas encore rejoint : elle remplace la fiche que la jonction publiera.
  async announce(info) {
    if (this.ann) { if (this._annReady) this.ann.track({ room: info }); else this.ann.meta = { room: info }; return; }
    const sig = this.ann = this.makeSignaling({ selfId: this.selfId + 'a', observe: false });
    this._annReady = false;
    try { await sig.join({ room: info }); this._annReady = this.ann === sig; if (this._annReady && sig.meta && sig.meta.room !== info) sig.track(sig.meta); } catch (e) {
      try { sig.leave(); } catch { /* déjà fermée */ }
      if (this.ann !== sig) return;                     // retirée entre-temps : rien à signaler
      this.ann = null;
      throw e;
    }
    if (this.ann !== sig) { try { sig.leave(); } catch { /* déjà fermée */ } }
  }

  retract() { if (this.ann) { const sig = this.ann; this.ann = null; this._annReady = false; try { sig.leave(); } catch { /* déjà fermé */ } } }

  // Écoute la liste ; onChange(liste) à chaque évolution. Renvoie une fonction qui arrête l'écoute.
  async watch(onChange) {
    const sig = this.watcher = this.makeSignaling({ selfId: this.selfId + 'w', observe: true });
    const push = () => onChange([...sig.peers.values()].map(cleanListing).filter(Boolean).sort((a, b) => b.players - a.players || (a.code < b.code ? -1 : 1)).slice(0, MAX_LISTED));
    sig.on('join', push); sig.on('meta', push); sig.on('leave', push);
    try { await sig.join({}); } catch (e) {
      try { sig.leave(); } catch { /* déjà fermée */ }            // écoute ratée ou abandonnée : sa connexion est fermée (TECH-044)
      if (this.watcher === sig) this.watcher = null;
      throw e;
    }
    push();
    return () => { try { sig.leave(); } catch { /* déjà fermé */ } if (this.watcher === sig) this.watcher = null; };
  }

  close() { this.retract(); if (this.watcher) { try { this.watcher.leave(); } catch { /* déjà fermé */ } this.watcher = null; } }
}
