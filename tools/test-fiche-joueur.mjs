// Fiche publique d'un joueur (COMPLETE-023) : node tools/test-fiche-joueur.mjs   (npm test)
// Le client de player_card (js/playerCard.js) : réponse assainie et bornée, médailles calculées avec les barèmes du jeu, étape SQL absente, aucune session créée pour lire.
// Le SQL (étape 24) est éprouvé sur un vrai PostgreSQL par tools/test-etape24-sql.sh (npm run test:sql).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, finish } from './harness.mjs';
const { normalizeCard, cardMedals, loadPlayerCard, PlayerCardMissing, CARD_LIMITS } = await import('../js/playerCard.js');
const { online, OnlineError, PUBLIC_RPC } = await import('../js/online.js');

const ID = '00000000-0000-4000-8000-0000000000a1';
const T = (i) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const raw = (o = {}) => ({ id: ID, name: 'Alice', title: 'pilote', since: '2026-01-02T10:00:00+00:00', followers: 3, tracks: [], official: [], records: [], ...o });

console.log('Réponse du serveur');
test('une fiche complète est remise en forme ; un joueur inconnu (null), une réponse inutilisable ou sans identifiant donnent null', () => {
  const c = normalizeCard(raw({ tracks: [{ id: T(1), name: 'Mon circuit', decor: 'desert', likes: 4, plays: 9, created_at: '2026-06-01' }], official: [{ key: 'b-x-abc', time: 41.5 }], records: [{ key: 'b-x-abc', name: 'X', time: 41.5, place: 2, at: '2026-03-01' }] }));
  assert.equal(c.name, 'Alice'); assert.equal(c.followers, 3); assert.equal(c.since, '2026-01-02T10:00:00.000Z');
  assert.equal(c.tracks[0].likes, 4); assert.equal(c.official[0].time, 41.5); assert.equal(c.records[0].place, 2);
  for (const bad of [null, undefined, 'x', 7, [], {}, { id: 'pas-un-uuid' }]) assert.equal(normalizeCard(bad), null);
});
test('seuls les champs publics sont gardés : un champ en trop (inputs, ghost, e-mail, amis…) ne traverse pas', () => {
  const c = normalizeCard(raw({ inputs: 'SECRET', ghost: 'SECRET', email: 'a@b.c', friends: ['x'], followers_list: ['y'], tracks: [{ id: T(1), name: 'n', decor: 'd', likes: 0, plays: 0, created_at: '', code: 'SECRET', inputs: 'SECRET' }],
    records: [{ key: 'b-k', name: 'n', time: 5, place: 1, at: '', ghost: 'SECRET' }], official: [{ key: 'b-k', time: 5, inputs: 'SECRET' }] }));
  assert.ok(!JSON.stringify(c).includes('SECRET') && !JSON.stringify(c).includes('a@b.c'));
  assert.deepEqual(Object.keys(c).sort(), ['followers', 'id', 'name', 'official', 'records', 'since', 'title', 'tracks']);
});
test('bornes : trop de lignes tronquées, valeurs absurdes écartées, textes coupés, titre inconnu effacé', () => {
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const c = normalizeCard(raw({ name: 'N'.repeat(500), title: 'inconnu-xyz', followers: -5,
    tracks: many(80, (i) => ({ id: T(i + 1), name: 'c', decor: 'd', likes: 1, plays: 1, created_at: '' })),
    official: many(400, (i) => ({ key: 'b-k' + i, time: 10 + i })),
    records: [...many(50, (i) => ({ key: 'b-k' + i, name: 'n', time: 10, place: 1, at: '' })), { key: 'b-bad', time: -1, place: 1 }, { key: 'b-bad', time: 5, place: 0 }, { key: '<script>', time: 5, place: 1 }] }));
  assert.equal(c.name.length, CARD_LIMITS.name); assert.equal(c.title, ''); assert.equal(c.followers, 0);
  assert.equal(c.tracks.length, CARD_LIMITS.tracks); assert.equal(c.official.length, CARD_LIMITS.official); assert.equal(c.records.length, CARD_LIMITS.records);
  const d = normalizeCard(raw({ official: [{ key: 'b-a', time: 0 }, { key: 'b-a', time: NaN }, { key: 'b a', time: 5 }, { key: 'b-ok', time: 5 }], tracks: [{ id: 'x', name: 'n' }], since: 'pas une date' }));
  assert.deepEqual(d.official, [{ key: 'b-ok', time: 5 }]); assert.equal(d.tracks.length, 0); assert.equal(d.since, null);
});

console.log('Médailles');
test('les médailles se calculent avec les barèmes du jeu : la meilleure médaille atteinte, un circuit compté une fois, un circuit inconnu ignoré', () => {
  const builtins = [{ key: 'b-a', def: { medals: { cristal: 30, or: 40, argent: 50, bronze: 60 } } }, { key: 'b-b', def: { medals: { cristal: 30, or: 40, argent: 50, bronze: 60 } } },
    { key: 'b-c', def: { medals: { cristal: 30, or: 40, argent: 50, bronze: 60 } } }, { key: 'b-d', def: { medals: { cristal: 30, or: 40, argent: 50, bronze: 60 } } }];
  const m = cardMedals([{ key: 'b-a', time: 29 }, { key: 'b-b', time: 40 }, { key: 'b-c', time: 61 }, { key: 'b-a', time: 99 }, { key: 'b-ancien', time: 1 }], builtins);
  assert.deepEqual(m, { total: 4, played: 3, cristal: 1, or: 1, argent: 0, bronze: 0 });
  assert.deepEqual(cardMedals([], builtins), { total: 4, played: 0, cristal: 0, or: 0, argent: 0, bronze: 0 });
  assert.deepEqual(cardMedals(null, null), { total: 0, played: 0, cristal: 0, or: 0, argent: 0, bronze: 0 });
});

console.log('Chargement');
test('player_card est dans la liste des lectures publiques : aucune session n’est créée pour lire', () => {
  assert.ok(PUBLIC_RPC.includes('player_card'));
});
test('loadPlayerCard : identifiant invalide sans requête ; requête avec l’identifiant et la physique ; réponse assainie ; étape SQL 24 absente = PlayerCardMissing, erreur réseau inchangée', async () => {
  const calls = [];
  const orig = online.readRpc;
  online.readRpc = async (name, body) => { calls.push([name, body]); return raw({ inputs: 'SECRET' }); };
  try {
    assert.equal(await loadPlayerCard('pas-un-uuid'), null); assert.equal(await loadPlayerCard(null), null); assert.equal(calls.length, 0);
    const c = await loadPlayerCard(ID.toUpperCase(), 39);
    assert.deepEqual(calls, [['player_card', { pid: ID, pv: 39 }]]);
    assert.equal(c.name, 'Alice'); assert.ok(!JSON.stringify(c).includes('SECRET'));
    online.readRpc = async () => null;
    assert.equal(await loadPlayerCard(ID), null, 'joueur inconnu : null');
    // étape SQL 24 absente (404, fonction inconnue) : PlayerCardMissing ; une autre erreur (réseau) remonte telle quelle
    for (const e of [new OnlineError('x', 'no-sql-step'), new OnlineError('Could not find the function public.player_card', 'http', 404), new OnlineError('function player_card does not exist', 'http', 400)]) {
      online.readRpc = async () => { throw e; };
      await assert.rejects(loadPlayerCard(ID), (x) => x instanceof PlayerCardMissing);
    }
    const net = new OnlineError('Serveur injoignable', 'network');
    online.readRpc = async () => { throw net; };
    await assert.rejects(loadPlayerCard(ID), (x) => x === net);
  } finally { online.readRpc = orig; }
});

console.log('Contrat');
test('l’étape SQL 24 ne lit ni commandes ni fantômes ni amis ni comptes dans ce qu’elle renvoie', () => {
  const sql = readFileSync(new URL('../supabase/etape24-fiche-joueur.sql', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*--/.test(l)).join('\n');
  for (const w of ['inputs', 'ghost', 'splits', 'friends', 'accounts', 'official_runs', 'email', 'moderat']) assert.ok(!new RegExp('\\b' + w, 'i').test(sql), w);
  assert.match(sql, /security definer set search_path = public, pg_temp/);
  assert.match(sql, /revoke all on function public\.player_card\(uuid, int\) from public/);
  assert.match(sql, /grant execute on function public\.player_card\(uuid, int\) to anon, authenticated/);
  for (const n of ['limit 24', 'limit 120', 'limit 10', 'limit 200']) assert.ok(sql.includes(n), n);
});

await finish('Tous les tests de la fiche publique d’un joueur passent.');
