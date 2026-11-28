// Fiche publique d'un joueur (COMPLETE-023) : la fenêtre « 👤 Fiche du joueur » (titre, médailles, records notables, circuits publiés, abonnés). Les données et leurs bornes :
// js/playerCard.js (client de supabase/etape24-fiche-joueur.sql). Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance.
//   - PUBLIC seulement : jamais de commandes, de fantôme, d'ami ni de compte (le serveur ne les renvoie pas) ; la lecture ne crée aucune session (TECH-031).
//   - Les contenus de joueurs (pseudo, noms de circuits) sont marqués « data-i18n=off » : jamais traduits (RISK-002).
//   - Entrées : le bouton 👤 d'une ligne du classement d'un circuit, et « 👤 Fiche » à côté de « Suivre » sur un circuit de la communauté.
import { esc, OFF } from '../dom.js';
import { online } from '../online.js';
import { locale } from '../i18n.js';
import { formatTime } from '../storage.js';
import { medalIcon } from '../ui.js';
import { MEDALS } from '../medals.js';
import { DECORS } from '../themes.js';
import { splitKey } from '../variants.js';
import { titleLabel } from '../rewards.js';
import { loadPlayerCard, cardMedals, PlayerCardMissing } from '../playerCard.js';

const day = (d) => { const t = new Date(d); return Number.isFinite(t.getTime()) ? t.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
const placeText = (n) => (n === 1 ? '1er' : `${n}e`);

export const playerCardMethods = {
  // Le nom à afficher pour une clé de record : le circuit du jeu (traduit avec le jeu), sinon le nom que la base a rangé (contenu de joueur : jamais traduit).
  _cardTrack(r) {
    const { base } = splitKey(r.key);
    const b = base && this.builtins.find((x) => x.key === base);
    return b ? { name: b.def.name, own: false } : { name: r.name || '?', own: true };
  },

  async openPlayerCard(id) {
    const body = document.createElement('div');
    body.className = 'pcard';
    this.ui.modal({ title: '👤 Fiche du joueur', body, actions: [{ label: 'Fermer', primary: true }] });
    body.innerHTML = '<p class="meta">Chargement…</p>';
    let c;
    try { c = await loadPlayerCard(id); }
    catch (e) {
      if (!document.body.contains(body)) return;
      body.innerHTML = e instanceof PlayerCardMissing
        ? '<p class="lb-off">Le serveur n’est pas encore à jour : la fiche des joueurs sera là dès que son étape sera appliquée.</p>'
        : `<p class="lb-off">Fiche indisponible : ${esc(String(e.message || 'hors ligne').replace(/[.\s]+$/, ''))}.</p>`;
      return;
    }
    if (!document.body.contains(body)) return;
    if (!c) { body.innerHTML = '<p>Ce joueur est introuvable.</p>'; return; }
    const m = cardMedals(c.official, this.builtins);
    const ttl = titleLabel(c.title);
    const medalRow = MEDALS.map((x) => `<li title="${esc(x.label)}">${medalIcon(x)}<b>${m[x.id]}</b></li>`).join('');
    const recs = c.records.map((r) => {
      const t = this._cardTrack(r);
      return `<li><b class="pcard-place">${placeText(r.place)}</b><span class="pcard-track"${t.own ? OFF : ''}>${esc(t.name)}</span><em>${formatTime(r.time)}</em></li>`;
    }).join('');
    const trks = c.tracks.map((t, k) => `<li><span class="pcard-track"${OFF}>${esc(t.name)}</span><small class="meta">${esc((DECORS[t.decor] || {}).label || '')}</small>
      <small class="meta">♥ ${t.likes} · ▶ ${t.plays}</small><button class="btn small" data-ptrack="${k}">Voir le circuit</button></li>`).join('');
    body.innerHTML = `<h3 class="pcard-name"><span${OFF}>${esc(c.name)}</span>${ttl ? ` <small class="ttl">${esc(ttl)}</small>` : ''}</h3>
      <p class="meta">${c.since ? `<span>Inscrit le ${esc(day(c.since))}</span> · ` : ''}<span>${c.followers} abonné${c.followers > 1 ? 's' : ''}</span></p>
      <h4>Médailles</h4><ul class="pcard-medals">${medalRow}</ul>
      <p class="meta"><span>Circuits de la carrière courus : ${m.played} sur ${m.total}.</span></p>
      <h4>Records notables</h4>${recs ? `<ol class="pcard-list">${recs}</ol>` : '<p class="meta">Aucun record en ligne pour l’instant.</p>'}
      <h4>Circuits publiés</h4>${trks ? `<ul class="pcard-list">${trks}</ul>` : '<p class="meta">Aucun circuit publié.</p>'}
      <p class="meta">Seules des données publiques figurent ici : jamais de commandes, de fantômes, d’amis ni de compte.</p>`;
    for (const b of body.querySelectorAll('[data-ptrack]')) b.onclick = async () => {
      const t = c.tracks[+b.dataset.ptrack];
      this.audio.click(); b.disabled = true;
      let row;
      try { row = await online.trackById(t.id); } catch (e) { b.disabled = false; this.ui.flash(`Communauté indisponible : ${e.message}`); return; }
      if (!row) { b.disabled = false; this.ui.flash('Ce circuit a été retiré de la communauté.'); return; }
      this.ui.closeModal(); this.openCommunityHub(row, 'menu');
    };
  },
};
