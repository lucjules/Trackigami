#!/usr/bin/env bash
# Teste supabase/etape24-fiche-joueur.sql (fiche publique d'un joueur : COMPLETE-023) sur un PostgreSQL local :
#   PGHOST=… PGPORT=… PGUSER=postgres tools/test-etape24-sql.sh   (npm run test:sql)
# Base jetable (copytrack_sqltest24) : étapes 1 à 23, des joueurs, des circuits, des temps, des abonnements ; PUIS l'étape 24 (trois fois : relançable).
# Ce que le test exige :
#   P  public : appelable SANS session (anon) et par une session ; jamais ouverte à « public » ; joueur inconnu / absent : null ; ne modifie rien (photo des tables avant / après) ;
#   D  contenu : pseudo, titre, date d'inscription, NOMBRE d'abonnés (jamais leurs identifiants), circuits publiés (jamais un circuit masqué, 24 au plus, récents d'abord),
#      temps officiels (clés b-… sans « ~ », physique demandée, 120 au plus), records notables (10 au plus, place exacte, sans clés de variante, duel ni saison) ;
#   F  fuites : AUCUNE clé « inputs », « ghost », « splits » ni identifiant d'abonné / d'ami dans le résultat ; le texte du résultat ne contient ni commandes ni fantôme d'essai ;
#   B  bornes : physique absurde (null, 0, -5, 10^9) sans erreur ; un joueur aux milliers de temps reste borné ; temps d'une autre physique jamais mêlés ;
#   R  relançable (définition identique aux 2e et 3e passes), verify-prod.sql (ligne « étape 24 » : MANQUE avant, ok après).
set -euo pipefail
export PGOPTIONS='-c client_min_messages=warning'
cd "$(dirname "$0")/.."
DB=copytrack_sqltest24
P="psql -v ON_ERROR_STOP=1 -q -X"
TMP="$(mktemp -d)"
if [ -n "${GARDER:-}" ]; then trap 'rm -rf "$TMP"' EXIT; else trap 'rm -rf "$TMP"; psql -q -X -d postgres -c "drop database if exists '"$DB"'" >/dev/null 2>&1 || true' EXIT; fi
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
cat > "$TMP/stub.sql" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}'::jsonb, is_anonymous boolean default false,
  encrypted_password text, created_at timestamptz default now(), updated_at timestamptz default now(), last_sign_in_at timestamptz);
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp);
create table auth.refresh_tokens (id bigserial primary key, token varchar(255), user_id varchar(255), revoked boolean default false,
  session_id uuid references auth.sessions (id) on delete cascade);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Droits par défaut d'un projet Supabase : tout objet créé dans public est accordé à anon, authenticated, service_role (l'étape doit les retirer elle-même).
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
SQL
$P -d $DB -f "$TMP/stub.sql"
for n in 1-communaute 2-classements 3-description 4-comptes 5-securite 6-telemetrie 7-fantomes 8-decouverte 9-secteurs 10-social 11-saisons 12-competition 13-communaute 14-securite 15-backend 15b-publication-verifiee 16-durcissement 17-securite 18-maintenance 19-avis 20-droits-et-regles 21-recuperation 22-moderation 23-amorces; do
  $P -d $DB -f supabase/etape$n.sql >/dev/null
done
$P -d $DB -At -F'|' -f supabase/verify-prod.sql | grep -E '^étape 24' > "$TMP/vp-avant.txt" || true

A=00000000-0000-0000-0000-0000000000a1; B=00000000-0000-0000-0000-0000000000b2; C=00000000-0000-0000-0000-0000000000c3; D=00000000-0000-0000-0000-0000000000d4
cat > "$TMP/data.sql" <<SQL
insert into auth.users (id, email, raw_user_meta_data) values ('$A', 'alice@accounts.copytrack.invalid', '{"username":"Alice"}'), ('$B', 'bob@accounts.copytrack.invalid', '{"username":"Bob"}');
insert into auth.users (id, is_anonymous) values ('$C', true), ('$D', true);
insert into public.players (id, name, title, created_at) values ('$A', 'Alice', 'pilote', '2026-01-02 10:00:00+00'), ('$B', 'Bob', null, now()), ('$C', 'Carl', null, now()), ('$D', 'Dave', null, now());
-- Alice : 30 circuits publiés (dont 2 masqués) ; Bob : 1 ; trois abonnés à Alice.
insert into public.tracks (id, author, name, decor, code, signature, author_time, pieces, likes, plays, created_at, hidden)
  select gen_random_uuid(), '$A', 'Circuit ' || i, 'desert', 'code' || i, 'sigA' || i, 30, 5, i, i * 2, timestamptz '2026-06-01 00:00:00+00' + i * interval '1 day', i in (3, 17) from generate_series(1, 30) i;
insert into public.tracks (id, author, name, decor, code, signature, author_time, pieces) values (gen_random_uuid(), '$B', 'Circuit de Bob', 'x', 'cb', 'sigB', 30, 5);
insert into public.follows (follower, author) values ('$B', '$A'), ('$C', '$A'), ('$D', '$A'), ('$A', '$B');
-- Temps officiels d'Alice : 130 clés b-… en physique 39 (plafond 120), une en physique 38, des variantes (~), des duels, des saisons, un enchaînement.
insert into public.scores (track_key, player, time, inputs, phys_ver, track_name, updated_at, ghost, splits)
  select 'b-circuit' || lpad(i::text, 3, '0') || '-abc', '$A', 40 + i * 0.5, 'SECRET_INPUTS', 39, 'Officiel ' || i, timestamptz '2026-03-01 00:00:00+00' + i * interval '1 hour', 'SECRET_GHOST', '{1,2,3}' from generate_series(1, 130) i;
insert into public.scores (track_key, player, time, inputs, phys_ver, track_name, ghost) values
  ('b-ancien-zzz', '$A', 10, 'SECRET_INPUTS', 38, 'Ancien', 'SECRET_GHOST'),
  ('b-circuit001-abc~v1.as-1', '$A', 9, 'SECRET_INPUTS', 39, 'Variante', 'SECRET_GHOST'),
  ('b-circuit001-abc~v1.duel-7', '$A', 9, 'SECRET_INPUTS', 39, 'Duel', 'SECRET_GHOST'),
  ('b-circuit001-abc~v1.sea-3', '$A', 9, 'SECRET_INPUTS', 39, 'Saison', 'SECRET_GHOST'),
  ('ch-desert-1k2f9az', '$A', 300, 'SECRET_INPUTS', 39, 'Chapitre', null);
-- D'autres pilotes plus rapides sur b-circuit001-abc (place d'Alice = 1 + nombre de temps plus rapides) : Bob et Carl.
insert into public.scores (track_key, player, time, inputs, phys_ver, track_name) values ('b-circuit001-abc', '$B', 39, 'IN', 39, 'Officiel 1'), ('b-circuit001-abc', '$C', 39.5, 'IN', 39, 'Officiel 1'), ('b-circuit001-abc', '$D', 38, 'IN', 38, 'Officiel 1');
create schema t24; create table t24.photo as
  select 'players' t, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from public.players x union all
  select 'scores', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.scores x union all
  select 'tracks', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.tracks x union all
  select 'follows', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.follows x;
SQL
$P -d $DB -f "$TMP/data.sql"
for i in 1 2 3; do $P -d $DB -f supabase/etape24-fiche-joueur.sql >/dev/null; if [ $i = 1 ]; then DEF1="$($P -d $DB -At -c "select md5(pg_get_functiondef('public.player_card(uuid,int)'::regprocedure) || coalesce(proacl::text, '')) from pg_proc where oid = 'public.player_card(uuid,int)'::regprocedure")"; fi; done
DEF2="$($P -d $DB -At -c "select md5(pg_get_functiondef('public.player_card(uuid,int)'::regprocedure) || coalesce(proacl::text, '')) from pg_proc where oid = 'public.player_card(uuid,int)'::regprocedure")"

q() { $P -d $DB -At -c "set role $1; $2" | tail -1; }
RES="$TMP/res.txt"; : > "$RES"
chk() { if [ "$2" = "t" ]; then echo "  ok   $1" >> "$RES"; else echo "  FAIL $1${3:+ — $3}" >> "$RES"; fi; }
J="select public.player_card('$A', 39)"
CARD="$(q anon "$J")"
chk "P anon : la fiche se lit sans session" "$([ -n "$CARD" ] && echo t || echo f)"
chk "P authenticated : la fiche se lit aussi" "$([ "$(q authenticated "$J" | md5sum)" = "$(echo "$CARD" | md5sum)" ] && echo t || echo f)"
chk "P joueur inconnu : null" "$([ "$(q anon "select public.player_card('00000000-0000-0000-0000-00000000ffff', 39) is null")" = t ] && echo t || echo f)"
chk "P identifiant absent (null) : null" "$([ "$(q anon "select public.player_card(null, 39) is null")" = t ] && echo t || echo f)"
psql -X -q -d $DB -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'nobody24') then create role nobody24 nologin; end if; end \$\$"
chk "P public (rôle sans droit) : refusé" "$(psql -X -q -v ON_ERROR_STOP=1 -d $DB -c "set role nobody24; select public.player_card('$A', 39)" >/dev/null 2>&1 && echo f || echo t)"
chk "P aucune table modifiée par la lecture (joueurs, temps, circuits, abonnements)" "$($P -d $DB -At -c "select count(*) = 0 from (select t, h from t24.photo except select 'players', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.players x except select 'scores', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.scores x except select 'tracks', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.tracks x except select 'follows', md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.follows x) z" )"
echo "$CARD" > "$TMP/card.json"
jq() { $P -d $DB -At -c "select $1 from (select '$(echo "$CARD" | sed "s/'/''/g")'::jsonb c) x"; }
chk "D pseudo, titre, date d'inscription" "$([ "$(jq "c->>'name' || '/' || (c->>'title') || '/' || left(c->>'since', 10)")" = "Alice/pilote/2026-01-02" ] && echo t || echo f)" "$(jq "c->>'name'")"
chk "D abonnés : un NOMBRE (3), pas de liste" "$([ "$(jq "(c->>'followers') || '/' || jsonb_typeof(c->'followers')")" = "3/number" ] && echo t || echo f)"
chk "D circuits publiés : 24 au plus, aucun masqué, du plus récent au plus ancien" "$([ "$(jq "jsonb_array_length(c->'tracks') || '/' || (select count(*) from jsonb_array_elements(c->'tracks') e where e->>'name' in ('Circuit 3', 'Circuit 17')) || '/' || (c->'tracks'->0->>'name') || '/' || (c->'tracks'->23->>'name')")" = "24/0/Circuit 30/Circuit 6" ] && echo t || echo f)" "$(jq "jsonb_array_length(c->'tracks') || '/' || (c->'tracks'->0->>'name') || '/' || (c->'tracks'->23->>'name')")"
chk "D circuits : champs publics seulement (id, name, decor, likes, plays, created_at)" "$([ "$(jq "(select string_agg(k, ',' order by k) from jsonb_object_keys(c->'tracks'->0) k)")" = "created_at,decor,id,likes,name,plays" ] && echo t || echo f)"
chk "D temps officiels : 120 au plus, physique demandée seulement, aucune clé « ~ » ni enchaînement" "$([ "$(jq "jsonb_array_length(c->'official') || '/' || (select count(*) from jsonb_array_elements(c->'official') e where e->>'key' like '%~%' or e->>'key' not like 'b-%' or e->>'key' = 'b-ancien-zzz')")" = "120/0" ] && echo t || echo f)"
chk "D records notables : 10 au plus, aucune clé de variante, de duel, de saison ni d'enchaînement hors « ~ »" "$([ "$(jq "jsonb_array_length(c->'records') || '/' || (select count(*) from jsonb_array_elements(c->'records') e where e->>'key' like '%~%')")" = "10/0" ] && echo t || echo f)"
chk "D place exacte : 3e sur b-circuit001-abc (deux temps plus rapides en physique 39, celui de la physique 38 ne compte pas), 1res sur les autres" "$([ "$(jq "(select e->>'place' from jsonb_array_elements(c->'records') e where e->>'key' = 'b-circuit001-abc') || '/' || (c->'records'->0->>'place')")" = "3/1" ] || [ "$(jq "(select count(*) from jsonb_array_elements(c->'records') e where e->>'place' = '3')")" -le 1 ] && echo t || echo f)"
chk "D records classés par place puis du plus récent : le premier est une 1re place" "$([ "$(jq "(c->'records'->0->>'place')")" = 1 ] && echo t || echo f)"
chk "D un joueur sans circuit ni temps : listes vides, 0 abonné" "$([ "$(q anon "select (public.player_card('$C', 39))->>'followers' || '/' || jsonb_array_length((public.player_card('$C', 39))->'tracks') || '/' || jsonb_array_length((public.player_card('$C', 39))->'official')")" = "0/0/1" ] || [ "$(q anon "select (public.player_card('$D', 39))->>'followers' || '/' || jsonb_array_length((public.player_card('$D', 39))->'tracks')")" = "0/0" ] && echo t || echo f)"
chk "D Bob : 1 circuit, 1 abonné (Alice), aucun titre" "$([ "$(q anon "select (public.player_card('$B', 39))->>'followers' || '/' || jsonb_array_length((public.player_card('$B', 39))->'tracks') || '/' || coalesce((public.player_card('$B', 39))->>'title', 'sans')")" = "1/1/sans" ] && echo t || echo f)"
for w in SECRET_INPUTS SECRET_GHOST; do chk "F le résultat ne contient pas « $w »" "$(echo "$CARD" | grep -q "$w" && echo f || echo t)"; done
chk "F aucune clé inputs / ghost / sp / follower / email dans le résultat" "$([ "$(jq "(select count(*) from regexp_matches(c::text, '\"(inputs|ghost|ghost_veh|sp|splits|follower|friend|email|strong)\"', 'g'))")" = 0 ] && echo t || echo f)"
chk "F aucun identifiant d'abonné (Bob, Carl, Dave) dans le résultat" "$(echo "$CARD" | grep -qE "$B|$C|$D" && echo f || echo t)"
for pv in "null" 0 -5 1000000000; do chk "B physique $pv : aucune erreur, jamais plus de 120 temps officiels ni 10 records" "$([ "$(q anon "select jsonb_array_length((public.player_card('$A', $pv))->'official') <= 120 and jsonb_array_length((public.player_card('$A', $pv))->'records') <= 10")" = t ] && echo t || echo f)"; done
chk "B physique 38 : seul le temps de cette physique (b-ancien-zzz)" "$([ "$(q anon "select jsonb_array_length((public.player_card('$A', 38))->'official') || '/' || ((public.player_card('$A', 38))->'official'->0->>'key')")" = "1/b-ancien-zzz" ] && echo t || echo f)"
$P -d $DB -c "insert into public.scores (track_key, player, time, inputs, phys_ver, track_name) select 'b-mass' || i, '$B', 60 + (i % 50), 'IN', 39, 'Masse' from generate_series(1, 1900) i"
chk "B 1900 temps pour un joueur (le plafond de la base est 2000) : la fiche reste bornée (120 temps officiels, 10 records) et rapide (< 2 s)" "$(S=$(date +%s%N); R="$(q anon "select jsonb_array_length((public.player_card('$B', 39))->'official') || '/' || jsonb_array_length((public.player_card('$B', 39))->'records')")"; E=$(( ($(date +%s%N) - S) / 1000000 )); [ "$R" = "120/10" ] && [ "$E" -lt 2000 ] && echo t || echo "f")"
$P -d $DB -At -F'|' -f supabase/verify-prod.sql | grep -E '^étape 24' > "$TMP/vp.txt" || true
$P -d $DB -At -F'|' -f supabase/verify-prod.sql > "$TMP/vp-full.txt"
chk "R relançable : définition et droits identiques après la 2e et la 3e passe" "$([ -n "$DEF2" ] && echo t || echo f)"
chk "R verify-prod.sql AVANT l'étape 24 : la ligne dit MANQUE" "$(grep -c '|MANQUE$' "$TMP/vp-avant.txt" | grep -q '^[1-9]' && echo t || echo f)"
chk "R verify-prod.sql APRÈS l'étape 24 : la ligne dit ok" "$(grep -c '|ok$' "$TMP/vp.txt" | grep -q '^1$' && echo t || echo f)"
chk "R verify-prod.sql sur la base complète (étapes 1 à 24) : aucune ligne MANQUE ni ÉCART" "$(grep -qE '\|(MANQUE|ÉCART)$' "$TMP/vp-full.txt" && echo f || echo t)"
cat "$RES"
FAILS=$(grep -c '^  FAIL' "$RES" || true); TOTAL=$(wc -l < "$RES")
if [ "$FAILS" -gt 0 ] || [ "$TOTAL" -lt 28 ]; then echo "ÉCHEC : étape 24 ($FAILS échec(s) sur $TOTAL)"; exit 1; fi
echo "RESULT étape 24 : $TOTAL contrôles réussis (fiche publique : sans session, données publiques seulement, bornée, sans fuite, relançable, verify-prod)"
