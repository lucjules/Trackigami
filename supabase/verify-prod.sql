-- =====================================================================================
-- Trackigami : VÉRIFICATION de la base réelle (LECTURE SEULE : que des SELECT, rien n'est modifié, rien n'est supprimé).
-- À coller dans Supabase > SQL Editor, avant et après chaque étape de MIGRATIONS.md, et à LIRE : une ligne « MANQUE » ou « ÉCART » n'est pas un détail.
--
-- Colonnes : verification | attendu | constate | statut
--   statut « ok »      : conforme à ce que le dépôt attend après l'étape indiquée ;
--   statut « MANQUE »  : objet absent (étape non appliquée ?) ;
--   statut « ÉCART »   : présent mais pas dans l'état attendu (droit trop large, fonction ancienne…) ;
--   statut « info »    : renseignement, pas un verdict (ex. nombre de circuits publiés avant l'étape 15 : temps auteur non vérifié).
-- Les lignes « après 15b » ne sont attendues QU'APRÈS l'étape 15b (voir MIGRATIONS.md) : avant, un « ÉCART » sur ces lignes est NORMAL.
-- Les lignes « lisibilité (TECH-021) » vérifient que le jeu PEUT LIRE les colonnes qu'il demande (scores : ghost_veh, has_ghost, splits, track_name… ; players : name, title) et ne
-- peut PAS lire scores.inputs ni scores.ghost. Elles contrôlent les DROITS (has_column_privilege), pas l'existence : une colonne présente mais illisible est ce qui dégrade le
-- classement mondial (boutons de fantôme et titres absents). Un « ÉCART » ILLISIBLES : ghost_veh signifie que l'étape 20 (supabase/etape20-droits-et-regles.sql) n'est pas appliquée :
-- le jeu fonctionne quand même (repli sans cette colonne) mais le classement est dégradé. Voir supabase/MIGRATIONS.md, « Contrôle des droits de lecture ».
-- =====================================================================================
with
t(n, ord) as (values ('rate_hits', 1), ('track_binds', 2), ('submit_rate', 3), ('scores', 4), ('tracks', 5)),
f(sig, ord) as (values
  ('public.rate_check(text,uuid,integer,integer,integer,boolean,integer)', 10),
  ('public.submit_best(uuid,text,double precision,text,integer,text,jsonb,text,jsonb,text)', 11),
  ('public.publish_track(uuid,text,text,text,text,double precision,integer,integer,text,text)', 12),
  ('public.submit_rate_check(uuid,integer,integer,integer)', 13),
  ('public.scores_limit()', 14)),
-- Colonnes que le jeu lit (js/online.js : classement, ma place, nombre de temps, titres) et colonnes qu'il ne doit JAMAIS lire. `readable` : droit de lecture effectif du rôle
-- (droit de colonne OU de table). La colonne est cherchée dans pg_attribute (par son numéro) : absente, elle est signalée « absente » au lieu de faire échouer toute la requête.
col_state as (
  select c.ord, c.role, c.tbl, c.want, c.col, a.attnum is not null as present,
         coalesce(a.attnum is not null and has_column_privilege(c.role, to_regclass('public.' || c.tbl), a.attnum, 'select'), false) as readable
  from (
    select o.ord + r.ord as ord, r.role, o.tbl, o.want, unnest(o.cols) as col
    from (values
      (0, 'scores',  true,  array['track_key', 'player', 'time', 'phys_ver', 'track_name', 'updated_at', 'has_ghost', 'ghost_veh', 'splits']),
      (2, 'players', true,  array['name', 'title']),
      (4, 'scores',  false, array['inputs', 'ghost'])
    ) o(ord, tbl, want, cols),
    (values (0, 'authenticated'), (1, 'anon')) r(ord, role)
  ) c
  left join pg_attribute a on a.attrelid = to_regclass('public.' || c.tbl) and a.attname = c.col and not a.attisdropped
),
checks as (
  -- ---- 1. objets de l'étape 15 -------------------------------------------------------------------------------------------------------------
  select ord, 'table ' || n as verification, 'présente' as attendu,
         case when to_regclass('public.' || n) is not null then 'présente' else 'absente' end as constate,
         case when to_regclass('public.' || n) is not null then 'ok' else 'MANQUE' end as statut from t
  union all
  select ord, 'fonction ' || sig, 'présente', case when to_regprocedure(sig) is not null then 'présente' else 'absente' end,
         case when to_regprocedure(sig) is not null then 'ok' else 'MANQUE' end from f
  union all
  select 20, 'colonne tracks.author_verified', 'présente',
         case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tracks' and column_name = 'author_verified') then 'présente' else 'absente' end,
         case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tracks' and column_name = 'author_verified') then 'ok' else 'MANQUE' end
  union all
  select 21, 'scores_limit verrouille par pilote (version de l''étape 15)', 'verrou présent',
         case when to_regprocedure('public.scores_limit()') is null then 'fonction absente'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.scores_limit()')) like '%pg_advisory_xact_lock%' then 'verrou présent' else 'SANS verrou (ancienne version : COUNT simple)' end,
         case when to_regprocedure('public.scores_limit()') is not null and (select prosrc from pg_proc where oid = to_regprocedure('public.scores_limit()')) like '%pg_advisory_xact_lock%' then 'ok' else 'ÉCART' end
  union all
  select 22, 'submit_rate_check est une enveloppe de rate_check (limite globale atomique)', 'enveloppe',
         case when to_regprocedure('public.submit_rate_check(uuid,integer,integer,integer)') is null then 'absente'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.submit_rate_check(uuid,integer,integer,integer)')) like '%rate_check(%' and (select prosrc from pg_proc where oid = to_regprocedure('public.submit_rate_check(uuid,integer,integer,integer)')) like '%''submit''%' then 'enveloppe'
              else 'ANCIENNE version (verrou par joueur seulement)' end,
         case when to_regprocedure('public.submit_rate_check(uuid,integer,integer,integer)') is not null and (select prosrc from pg_proc where oid = to_regprocedure('public.submit_rate_check(uuid,integer,integer,integer)')) like '%rate_check(%' and (select prosrc from pg_proc where oid = to_regprocedure('public.submit_rate_check(uuid,integer,integer,integer)')) like '%''submit''%' then 'ok' else 'ÉCART' end
  union all
  -- ---- 1b. étapes ANTÉRIEURES dont l'étape 15 dépend (submit_best écrit scores.ghost) : « le fichier existe » ne prouve pas « la base l'a reçu » ------------
  select 15 + ord, 'étapes 7 / 8 / 13 : ' || label, 'présent', case when ok then 'présent' else 'absent ou ancien' end, case when ok then 'ok' else 'MANQUE' end
  from (values
    (0, 'colonnes scores.ghost, ghost_veh, has_ghost (étape 7, fantômes)',
        (select count(*) = 3 from pg_attribute where attrelid = 'public.scores'::regclass and attname in ('ghost', 'ghost_veh', 'has_ghost') and not attisdropped)),
    (1, 'colonne players.title (étape 8, titres)',
        exists (select 1 from pg_attribute where attrelid = 'public.players'::regclass and attname = 'title' and not attisdropped)),
    (2, 'fonctions get_ghost, set_title, trending_tracks (étapes 7 et 8)',
        (select count(*) = 3 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('get_ghost', 'set_title', 'trending_tracks'))),
    (3, 'track_comments_list renvoie le titre de l''auteur (édition à jour de l''étape 13)',
        coalesce((select pg_get_function_result(oid) like '%title text%' from pg_proc where pronamespace = 'public'::regnamespace and proname = 'track_comments_list'), false))
  ) v(ord, label, ok)
  union all
  -- ---- 2. droits sur les fonctions : jamais exécutables par le jeu --------------------------------------------------------------------------
  select 30 + ord, 'exécutable par le jeu (anon, authenticated, public) : ' || sig, 'non',
         case when to_regprocedure(sig) is null then 'fonction absente'
              when has_function_privilege('anon', to_regprocedure(sig), 'execute') or has_function_privilege('authenticated', to_regprocedure(sig), 'execute') or has_function_privilege('public', to_regprocedure(sig), 'execute') then 'OUI' else 'non' end,
         case when to_regprocedure(sig) is null then 'MANQUE'
              when has_function_privilege('anon', to_regprocedure(sig), 'execute') or has_function_privilege('authenticated', to_regprocedure(sig), 'execute') or has_function_privilege('public', to_regprocedure(sig), 'execute') then 'ÉCART' else 'ok' end
  from f where sig not like '%scores_limit%'
  union all
  -- ---- 3. droits sur les tables ---------------------------------------------------------------------------------------------------------------
  select 50, 'RLS activée : ' || c.relname, 'oui', case when c.relrowsecurity then 'oui' else 'NON' end, case when c.relrowsecurity then 'ok' else 'ÉCART' end
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('tracks', 'scores', 'rate_hits', 'track_binds', 'players') and c.relkind = 'r'
  union all
  select 55, 'le jeu peut créer / renommer son profil par « upsert » (update sur players.id ET players.name ; sans cela, un nouveau joueur reçoit 403)', 'oui',
         case when has_column_privilege('authenticated', 'public.players', 'id', 'update') and has_column_privilege('authenticated', 'public.players', 'name', 'update') then 'oui' else 'NON' end,
         case when has_column_privilege('authenticated', 'public.players', 'id', 'update') and has_column_privilege('authenticated', 'public.players', 'name', 'update') then 'ok' else 'ÉCART' end
  union all
  select 51, 'le jeu peut LIRE les tables internes (rate_hits, track_binds)', 'non',
         case when to_regclass('public.rate_hits') is null or to_regclass('public.track_binds') is null then 'tables absentes'
              when has_table_privilege('authenticated', 'public.rate_hits', 'select') or has_table_privilege('anon', 'public.rate_hits', 'select') or has_table_privilege('authenticated', 'public.track_binds', 'select') or has_table_privilege('anon', 'public.track_binds', 'select') then 'OUI' else 'non' end,
         case when to_regclass('public.rate_hits') is null or to_regclass('public.track_binds') is null then 'MANQUE'
              when has_table_privilege('authenticated', 'public.rate_hits', 'select') or has_table_privilege('anon', 'public.rate_hits', 'select') or has_table_privilege('authenticated', 'public.track_binds', 'select') or has_table_privilege('anon', 'public.track_binds', 'select') then 'ÉCART' else 'ok' end
  union all
  select 52, 'le jeu peut MODIFIER directement un circuit publié (update sur tracks)', 'non',
         case when has_table_privilege('authenticated', 'public.tracks', 'update') or has_table_privilege('anon', 'public.tracks', 'update') then 'OUI' else 'non' end,
         case when has_table_privilege('authenticated', 'public.tracks', 'update') or has_table_privilege('anon', 'public.tracks', 'update') then 'ÉCART' else 'ok' end
  union all
  select 53, 'le jeu peut ÉCRIRE directement des temps (insert / update / delete sur scores)', 'non',
         case when has_table_privilege('authenticated', 'public.scores', 'insert') or has_table_privilege('authenticated', 'public.scores', 'update') or has_table_privilege('authenticated', 'public.scores', 'delete')
                or has_table_privilege('anon', 'public.scores', 'insert') or has_table_privilege('anon', 'public.scores', 'update') or has_table_privilege('anon', 'public.scores', 'delete') then 'OUI' else 'non' end,
         case when has_table_privilege('authenticated', 'public.scores', 'insert') or has_table_privilege('authenticated', 'public.scores', 'update') or has_table_privilege('authenticated', 'public.scores', 'delete')
                or has_table_privilege('anon', 'public.scores', 'insert') or has_table_privilege('anon', 'public.scores', 'update') or has_table_privilege('anon', 'public.scores', 'delete') then 'ÉCART' else 'ok' end
  union all
  select 54, 'le jeu peut écrire created_at / picked_at / author_verified / author_time à l''insertion d''un circuit', 'non pour created_at, picked_at, author_verified',
         concat_ws(', ', 'created_at=' || has_column_privilege('authenticated', 'public.tracks', 'created_at', 'insert'),
                         'picked_at=' || coalesce(case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tracks' and column_name = 'picked_at') then has_column_privilege('authenticated', 'public.tracks', 'picked_at', 'insert')::text end, 'colonne absente'),
                         'author_verified=' || coalesce(case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tracks' and column_name = 'author_verified') then has_column_privilege('authenticated', 'public.tracks', 'author_verified', 'insert')::text end, 'colonne absente')),
         case when not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tracks' and column_name = 'author_verified') then 'MANQUE'
              else case when has_column_privilege('authenticated', 'public.tracks', 'created_at', 'insert') or has_column_privilege('authenticated', 'public.tracks', 'author_verified', 'insert') then 'ÉCART' else 'ok' end end
  union all
  -- ---- 4. étape 15b (attendue SEULEMENT après 15b) -------------------------------------------------------------------------------------------
  select 60, 'APRÈS 15b : insertion directe d''un circuit par le jeu', 'non (après 15b) ; oui avant',
         -- (has_ANY_column_privilege : depuis l'étape 15 le jeu n'a plus le droit d'insertion sur la table entière mais sur 8 colonnes ; tester le droit de table
         --  donnerait « 15b appliquée » alors que la publication directe reste ouverte. Constaté sur la production le jour où l'étape 15 y a été jouée.)
         case when has_any_column_privilege('authenticated', 'public.tracks', 'insert') then 'oui (étape 15b NON appliquée)' else 'non (étape 15b appliquée)' end,
         case when has_any_column_privilege('authenticated', 'public.tracks', 'insert') then 'info' else 'ok' end
  union all
  -- ---- 4 bis. étape 17 (sécurité, phase 5) : « présente » = la version corrigée de chaque fonction -------------------------------------------------------------
  select 80, 'étape 17 : table mode_plays (une partie par pilote, par mode et par heure)', 'présente', case when to_regclass('public.mode_plays') is not null then 'présente' else 'absente' end,
         case when to_regclass('public.mode_plays') is not null then 'ok' else 'MANQUE' end
  union all
  select 81 + ord, 'étape 17 : ' || label, 'version corrigée',
         case when to_regprocedure(sig) is null then 'fonction absente' when (select prosrc from pg_proc where oid = to_regprocedure(sig)) like '%' || marker || '%' then 'version corrigée' else 'ANCIENNE version' end,
         case when to_regprocedure(sig) is null then 'MANQUE' when (select prosrc from pg_proc where oid = to_regprocedure(sig)) like '%' || marker || '%' then 'ok' else 'MANQUE' end
  from (values
    (0, 'report_track ne rétablit jamais un circuit masqué', 'public.report_track(uuid)', 'hidden or n >= 3'),
    (1, 'mode_played : une partie par pilote et par heure', 'public.mode_played(bigint)', 'mode_plays'),
    (2, 'toggle_like : compteur exact sous concurrence (verrou par circuit)', 'public.toggle_like(uuid)', 'pg_advisory_xact_lock'),
    (3, 'log_runs : plafonds horaire et quotidien', 'public.log_runs(jsonb)', 'interval ''1 day'''),
    (4, 'tracks_rate_limit : 100 circuits par auteur', 'public.tracks_rate_limit()', '100 au plus'),
    (5, 'submit_best : budget de fantômes par pilote', 'public.submit_best(uuid,text,double precision,text,integer,text,jsonb,text,jsonb,text)', '40000000')
  ) v(ord, label, sig, marker)
  union all
  select 90, 'étape 17 : is_moderator / is_account non appelables par le jeu (anon, authenticated, public)', 'non',
         case when has_function_privilege('anon', 'public.is_moderator(uuid)', 'execute') or has_function_privilege('authenticated', 'public.is_moderator(uuid)', 'execute') or has_function_privilege('anon', 'public.is_account(uuid)', 'execute') or has_function_privilege('authenticated', 'public.is_account(uuid)', 'execute') or has_function_privilege('public', 'public.is_moderator(uuid)', 'execute') then 'OUI' else 'non' end,
         case when has_function_privilege('anon', 'public.is_moderator(uuid)', 'execute') or has_function_privilege('authenticated', 'public.is_moderator(uuid)', 'execute') or has_function_privilege('anon', 'public.is_account(uuid)', 'execute') or has_function_privilege('authenticated', 'public.is_account(uuid)', 'execute') or has_function_privilege('public', 'public.is_moderator(uuid)', 'execute') then 'ÉCART' else 'ok' end
  union all
  select 91, 'étape 17 : fonctions appelables SANS session (anon) hors de la liste attendue (lectures publiques, inscription, statistiques)', 'aucune',
         coalesce((select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
                   and p.proname not in ('current_season', 'elo', 'follower_count', 'get_ghost', 'health_report', 'log_errors', 'log_runs', 'modes_list', 'my_season', 'playlists_list', 'random_track', 'player_card', 'recommended_tracks', 'rival_ahead', 'season_bounds', 'season_clock', 'season_points', 'season_standings', 'sector_board', 'submit_feedback', 'track_comments_list', 'track_stats', 'trending_tracks', 'username_available')), 'aucune'),
         case when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
                   and p.proname not in ('current_season', 'elo', 'follower_count', 'get_ghost', 'health_report', 'log_errors', 'log_runs', 'modes_list', 'my_season', 'playlists_list', 'random_track', 'player_card', 'recommended_tracks', 'rival_ahead', 'season_bounds', 'season_clock', 'season_points', 'season_standings', 'sector_board', 'submit_feedback', 'track_comments_list', 'track_stats', 'trending_tracks', 'username_available')) then 'ÉCART' else 'ok' end
  union all
  -- ---- 4 ter. étape 18 (maintenance avant la 1.0) ------------------------------------------------------------------------------------------------------
  select 100, 'étape 18 : search_path fixé sur cloud_saves_touch, season_clock, season_bounds, current_season, elo', '5 sur 5',
         (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cloud_saves_touch', 'season_clock', 'season_bounds', 'current_season', 'elo')
            and array_to_string(proconfig, ',') like 'search_path=%') || ' sur 5',
         case when (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cloud_saves_touch', 'season_clock', 'season_bounds', 'current_season', 'elo')
            and array_to_string(proconfig, ',') like 'search_path=%') = 5 then 'ok' else 'ÉCART' end
  union all
  select 101, 'étape 18 : fonctions de déclencheur appelables par l''API (anon, authenticated)', 'aucune',
         coalesce((select string_agg(distinct p.proname, ', ') from pg_proc p, unnest(array['anon', 'authenticated']) r where p.pronamespace = 'public'::regnamespace
                   and p.prorettype = 'trigger'::regtype and has_function_privilege(r, p.oid, 'execute')), 'aucune'),
         case when exists (select 1 from pg_proc p, unnest(array['anon', 'authenticated']) r where p.pronamespace = 'public'::regnamespace
                   and p.prorettype = 'trigger'::regtype and has_function_privilege(r, p.oid, 'execute')) then 'ÉCART' else 'ok' end
  union all
  select 102, 'étape 18 : clés étrangères de public sans index qui les couvre', 'aucune',
         coalesce((select string_agg(c.conname, ', ' order by c.conname) from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace
                   and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey::int2[])), 'aucune'),
         case when exists (select 1 from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace
                   and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey::int2[])) then 'ÉCART' else 'ok' end
  union all
  select 103, 'étape 18 : règles RLS qui évaluent auth.uid() à chaque ligne (au lieu de (select auth.uid()))', 'aucune',
         coalesce((select string_agg(tablename || ' « ' || policyname || ' »', ', ' order by tablename, policyname) from pg_policies where schemaname = 'public'
                   and regexp_replace(coalesce(qual, '') || ' ' || coalesce(with_check, ''), 'SELECT auth\.uid\(\) AS uid', '', 'g') ~ 'auth\.uid\(\)'), 'aucune'),
         case when exists (select 1 from pg_policies where schemaname = 'public'
                   and regexp_replace(coalesce(qual, '') || ' ' || coalesce(with_check, ''), 'SELECT auth\.uid\(\) AS uid', '', 'g') ~ 'auth\.uid\(\)') then 'ÉCART' else 'ok' end
  union all
  select 104, 'étape 18 : tables de public sans clé primaire', 'aucune',
         coalesce((select string_agg(c.relname, ', ' order by c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                   and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p')), 'aucune'),
         case when exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                   and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p')) then 'ÉCART' else 'ok' end
  union all
  select 105, 'étape 18 : tables client_errors, maintenance_log, scores_archive', 'présentes',
         case when to_regclass('public.client_errors') is not null and to_regclass('public.maintenance_log') is not null and to_regclass('public.scores_archive') is not null then 'présentes' else 'absentes' end,
         case when to_regclass('public.client_errors') is not null and to_regclass('public.maintenance_log') is not null and to_regclass('public.scores_archive') is not null then 'ok' else 'MANQUE' end
  union all
  select 106, 'étape 18 : purge_expired, archive_old_scores (réservées au serveur), log_errors, health_report (ouvertes)', 'présentes, droits conformes',
         case when to_regprocedure('public.purge_expired()') is null or to_regprocedure('public.archive_old_scores(integer)') is null or to_regprocedure('public.log_errors(jsonb)') is null
                   or to_regprocedure('public.health_report()') is null then 'absentes'
              when has_function_privilege('anon', 'public.purge_expired()', 'execute') or has_function_privilege('authenticated', 'public.purge_expired()', 'execute')
                   or has_function_privilege('anon', 'public.archive_old_scores(integer)', 'execute') or has_function_privilege('authenticated', 'public.archive_old_scores(integer)', 'execute')
                   or not has_function_privilege('anon', 'public.log_errors(jsonb)', 'execute') or not has_function_privilege('anon', 'public.health_report()', 'execute') then 'droits non conformes'
              else 'présentes, droits conformes' end,
         case when to_regprocedure('public.purge_expired()') is null or to_regprocedure('public.archive_old_scores(integer)') is null or to_regprocedure('public.log_errors(jsonb)') is null
                   or to_regprocedure('public.health_report()') is null then 'MANQUE'
              when has_function_privilege('anon', 'public.purge_expired()', 'execute') or has_function_privilege('authenticated', 'public.purge_expired()', 'execute')
                   or has_function_privilege('anon', 'public.archive_old_scores(integer)', 'execute') or has_function_privilege('authenticated', 'public.archive_old_scores(integer)', 'execute')
                   or not has_function_privilege('anon', 'public.log_errors(jsonb)', 'execute') or not has_function_privilege('anon', 'public.health_report()', 'execute') then 'ÉCART'
              else 'ok' end
  union all
  select 107, 'étape 18 : purge nocturne (pg_cron, tâche virelo-purge) et dernière purge', 'info',
         case when to_regclass('cron.job') is null then 'pg_cron absent : purge à lancer à la main (select public.purge_expired();)'
              else coalesce((xpath('/row/c/text()', query_to_xml('select string_agg(jobname || '' '' || schedule, '', '') as c from cron.job where jobname = ''virelo-purge''', false, true, '')))[1]::text, 'tâche absente') end
         || ' · dernière purge : ' || case when to_regclass('public.maintenance_log') is null then 'jamais'
              else coalesce((xpath('/row/c/text()', query_to_xml('select max(at)::text as c from public.maintenance_log where what = ''purge_expired''', false, true, '')))[1]::text, 'jamais') end,
         'info'
  union all
  -- ---- 4 quater. étape 19 (avis des testeurs) -----------------------------------------------------------------------------------------------------------
  select 110, 'étape 19 : table feedback fermée à la lecture, submit_feedback ouverte, purge à 12 mois', 'en place',
         case when to_regclass('public.feedback') is null or to_regprocedure('public.submit_feedback(jsonb)') is null then 'absente'
              when has_table_privilege('anon', 'public.feedback', 'select') or has_table_privilege('authenticated', 'public.feedback', 'select')
                   or not has_function_privilege('anon', 'public.submit_feedback(jsonb)', 'execute')
                   or coalesce(position('feedback' in pg_get_functiondef(to_regprocedure('public.purge_expired()'))), 0) = 0 then 'droits ou purge non conformes'
              else 'en place' end,
         case when to_regclass('public.feedback') is null or to_regprocedure('public.submit_feedback(jsonb)') is null then 'MANQUE'
              when has_table_privilege('anon', 'public.feedback', 'select') or has_table_privilege('authenticated', 'public.feedback', 'select')
                   or not has_function_privilege('anon', 'public.submit_feedback(jsonb)', 'execute')
                   or coalesce(position('feedback' in pg_get_functiondef(to_regprocedure('public.purge_expired()'))), 0) = 0 then 'ÉCART'
              else 'ok' end
  union all
  select 92, 'étape 16 : anon sans aucune écriture directe sur aucune table (INSERT / UPDATE / DELETE)', 'aucune',
         coalesce((select string_agg(c.relname, ', ' order by c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                   and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))), 'aucune'),
         case when exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                   and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))) then 'ÉCART' else 'ok' end
  union all
  select 93, 'RLS activée sur TOUTES les tables de public', 'aucune table sans RLS',
         coalesce((select string_agg(c.relname, ', ' order by c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity), 'aucune'),
         case when exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity) then 'ÉCART' else 'ok' end
  union all
  -- ---- 4 quinquies. lisibilité des colonnes que le jeu lit (TECH-021, COMPLETE-005) : des DROITS, pas de l'existence ------------------------------------------------
  -- (ord 120 à 129 ; une ligne par table, par rôle et par sens : « le jeu doit lire » / « le jeu ne doit pas lire »)
  select 120 + ord, 'lisibilité (TECH-021) : ' || tbl || ' (' || case when want then 'lues' else 'JAMAIS lues' end || ' par le jeu) pour le rôle ' || role,
         case when want then 'toutes lisibles' else 'aucune lisible' end,
         coalesce(nullif(concat_ws(' · ',
                  case when want then 'ILLISIBLES : ' || (select string_agg(col, ', ' order by col) from col_state x where x.ord = g.ord and x.present and not x.readable)
                       else 'LISIBLES À TORT : ' || (select string_agg(col, ', ' order by col) from col_state x where x.ord = g.ord and x.present and x.readable) end,
                  'absentes : ' || (select string_agg(col, ', ' order by col) from col_state x where x.ord = g.ord and not x.present)), ''),
                  case when want then 'toutes lisibles' else 'aucune lisible' end),
         case when want and exists (select 1 from col_state x where x.ord = g.ord and not x.present) then 'MANQUE'
              when want and exists (select 1 from col_state x where x.ord = g.ord and not x.readable) then 'ÉCART'
              when not want and exists (select 1 from col_state x where x.ord = g.ord and x.present and x.readable) then 'ÉCART'
              else 'ok' end
  from (select distinct ord, tbl, want, role from col_state) g
  union all
  -- ---- 4 sexies. étape 20 (droits suivis, règles du jeu et de la base alignées : TECH-076, TECH-081 ; TECH-021 : lignes « lisibilité » ci-dessus) ------------------------------
  select 130, 'étape 20 : close_season clôt après la fin de la saison + la grâce (600 s = SEASON_GRACE_MS de js/seasons.js, TECH-076)', 'grâce de 600 s',
         case when to_regprocedure('public.close_season(integer)') is null then 'fonction absente'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.close_season(integer)')) like '%make_interval(secs => 600)%' then 'grâce de 600 s'
              else 'SANS grâce (ancienne version de l''étape 11 : clôt à l''heure)' end,
         case when to_regprocedure('public.close_season(integer)') is null then 'MANQUE'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.close_season(integer)')) like '%make_interval(secs => 600)%' then 'ok' else 'ÉCART' end
  union all
  select 131, 'étape 20 : submit_best lie l''empreinte d''un circuit de joueur à la clé de BASE, variantes comprises (TECH-081)', 'clé de base',
         case when to_regprocedure('public.submit_best(uuid,text,double precision,text,integer,text,jsonb,text,jsonb,text)') is null then 'fonction absente'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.submit_best(uuid,text,double precision,text,integer,text,jsonb,text,jsonb,text)')) like '%split_part(tk, ''~'', 1)%' then 'clé de base'
              else 'chaque variante séparément (ancienne version de l''étape 17)' end,
         case when to_regprocedure('public.submit_best(uuid,text,double precision,text,integer,text,jsonb,text,jsonb,text)') is null then 'MANQUE'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.submit_best(uuid,text,double precision,text,integer,text,jsonb,text,jsonb,text)')) like '%split_part(tk, ''~'', 1)%' then 'ok' else 'ÉCART' end
  union all
  select 132, 'étape 20 : lignes de track_binds d''une VARIANTE dont l''empreinte diffère de celle de sa base (squat d''avant l''étape 20 : à examiner, rien n''est supprimé)', '0',
         case when to_regclass('public.track_binds') is null then 'table absente'
              else (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.track_binds v join public.track_binds b on b.track_key = split_part(v.track_key, ''~'', 1) where v.track_key like ''%~%'' and v.strong <> b.strong', false, true, '')))[1]::text end,
         'info'
  union all
  -- ---- 4 septies. étape 21 (code de secours, COMPLETE-003) : tables fermées, droits des fonctions, pgcrypto ------------------------------------------------
  select 140, 'étape 21 : recovery_codes, recovery_throttle, recovery_log présentes, RLS activée, aucun droit pour anon ni authenticated', 'fermées',
         case when to_regclass('public.recovery_codes') is null or to_regclass('public.recovery_throttle') is null or to_regclass('public.recovery_log') is null then 'absentes'
              when exists (select 1 from pg_class c where c.oid in (to_regclass('public.recovery_codes'), to_regclass('public.recovery_throttle'), to_regclass('public.recovery_log'))
                           and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'select,insert,update,delete') or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete'))) then 'OUVERTES'
              else 'fermées' end,
         case when to_regclass('public.recovery_codes') is null or to_regclass('public.recovery_throttle') is null or to_regclass('public.recovery_log') is null then 'MANQUE'
              when exists (select 1 from pg_class c where c.oid in (to_regclass('public.recovery_codes'), to_regclass('public.recovery_throttle'), to_regclass('public.recovery_log'))
                           and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'select,insert,update,delete') or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete'))) then 'ÉCART'
              else 'ok' end
  union all
  select 141, 'étape 21 : recovery_begin / finish / abort / purge réservées au serveur ; recovery_code_new / status aux sessions (jamais anon)', 'conformes',
         case when to_regprocedure('public.recovery_begin(text,text,text)') is null or to_regprocedure('public.recovery_finish(uuid,uuid)') is null or to_regprocedure('public.recovery_abort(uuid,uuid)') is null
                   or to_regprocedure('public.recovery_purge()') is null or to_regprocedure('public.recovery_code_new()') is null or to_regprocedure('public.recovery_status()') is null then 'fonctions absentes'
              when has_function_privilege('anon', 'public.recovery_begin(text,text,text)', 'execute') or has_function_privilege('authenticated', 'public.recovery_begin(text,text,text)', 'execute')
                   or has_function_privilege('anon', 'public.recovery_finish(uuid,uuid)', 'execute') or has_function_privilege('authenticated', 'public.recovery_finish(uuid,uuid)', 'execute')
                   or has_function_privilege('anon', 'public.recovery_abort(uuid,uuid)', 'execute') or has_function_privilege('authenticated', 'public.recovery_abort(uuid,uuid)', 'execute')
                   or has_function_privilege('anon', 'public.recovery_purge()', 'execute') or has_function_privilege('authenticated', 'public.recovery_purge()', 'execute')
                   or has_function_privilege('anon', 'public.recovery_code_new()', 'execute') or has_function_privilege('anon', 'public.recovery_status()', 'execute')
                   or not has_function_privilege('authenticated', 'public.recovery_code_new()', 'execute') or not has_function_privilege('authenticated', 'public.recovery_status()', 'execute')
                   or not has_function_privilege('service_role', 'public.recovery_begin(text,text,text)', 'execute') then 'droits non conformes'
              else 'conformes' end,
         case when to_regprocedure('public.recovery_begin(text,text,text)') is null or to_regprocedure('public.recovery_finish(uuid,uuid)') is null or to_regprocedure('public.recovery_abort(uuid,uuid)') is null
                   or to_regprocedure('public.recovery_purge()') is null or to_regprocedure('public.recovery_code_new()') is null or to_regprocedure('public.recovery_status()') is null then 'MANQUE'
              when has_function_privilege('anon', 'public.recovery_begin(text,text,text)', 'execute') or has_function_privilege('authenticated', 'public.recovery_begin(text,text,text)', 'execute')
                   or has_function_privilege('anon', 'public.recovery_finish(uuid,uuid)', 'execute') or has_function_privilege('authenticated', 'public.recovery_finish(uuid,uuid)', 'execute')
                   or has_function_privilege('anon', 'public.recovery_abort(uuid,uuid)', 'execute') or has_function_privilege('authenticated', 'public.recovery_abort(uuid,uuid)', 'execute')
                   or has_function_privilege('anon', 'public.recovery_purge()', 'execute') or has_function_privilege('authenticated', 'public.recovery_purge()', 'execute')
                   or has_function_privilege('anon', 'public.recovery_code_new()', 'execute') or has_function_privilege('anon', 'public.recovery_status()', 'execute')
                   or not has_function_privilege('authenticated', 'public.recovery_code_new()', 'execute') or not has_function_privilege('authenticated', 'public.recovery_status()', 'execute')
                   or not has_function_privilege('service_role', 'public.recovery_begin(text,text,text)', 'execute') then 'ÉCART'
              else 'ok' end
  union all
  select 142, 'étape 21 : pgcrypto dans le schéma extensions (crypt, gen_salt, gen_random_bytes, digest)', 'présent',
         case when to_regprocedure('extensions.crypt(text,text)') is null or to_regprocedure('extensions.gen_salt(text,integer)') is null
                   or to_regprocedure('extensions.gen_random_bytes(integer)') is null or to_regprocedure('extensions.digest(text,text)') is null then 'absent' else 'présent' end,
         case when to_regprocedure('extensions.crypt(text,text)') is null or to_regprocedure('extensions.gen_salt(text,integer)') is null
                   or to_regprocedure('extensions.gen_random_bytes(integer)') is null or to_regprocedure('extensions.digest(text,text)') is null then 'MANQUE' else 'ok' end
  union all
  select 143, 'étape 21 : comptes sans code de secours valable (anciens comptes, ou code déjà servi : le jeu propose d''en créer un)', 'info',
         case when to_regclass('public.recovery_codes') is null then 'table absente'
              else (xpath('/row/c/text()', query_to_xml('select (select count(*) from public.accounts a where not exists (select 1 from public.recovery_codes c where c.user_id = a.user_id and c.code_hash is not null)) || '' sur '' || (select count(*) from public.accounts) as c', false, true, '')))[1]::text end,
         'info'
  union all
  -- ---- 4 octies. étape 22 (outils de modération, COMPLETE-004) : tables fermées, fonctions réservées aux sessions (jamais anon) et qui refusent un non-modérateur, déclencheurs de suspension, journal ------
  select 150, 'étape 22 : moderation_log et account_suspensions présentes, RLS activée, aucun droit pour anon ni authenticated', 'fermées',
         case when to_regclass('public.moderation_log') is null or to_regclass('public.account_suspensions') is null then 'absentes'
              when exists (select 1 from pg_class c where c.oid in (to_regclass('public.moderation_log'), to_regclass('public.account_suspensions'))
                           and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'select,insert,update,delete') or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete'))) then 'OUVERTES'
              else 'fermées' end,
         case when to_regclass('public.moderation_log') is null or to_regclass('public.account_suspensions') is null then 'MANQUE'
              when exists (select 1 from pg_class c where c.oid in (to_regclass('public.moderation_log'), to_regclass('public.account_suspensions'))
                           and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'select,insert,update,delete') or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete'))) then 'ÉCART'
              else 'ok' end
  union all
  select 151, 'étape 22 : les 11 fonctions mod_* présentes, exécutables par authenticated et JAMAIS par anon ; les 3 fonctions internes moderation_* fermées à l''API', 'conformes',
         case when exists (select 1 from unnest(array['public.mod_status()', 'public.mod_queue(text,text,integer,integer)', 'public.mod_detail(text,text)', 'public.mod_reports(text,text)',
                'public.mod_set_track_hidden(uuid,boolean,text)', 'public.mod_set_comment_hidden(bigint,boolean,text)', 'public.mod_hide(text,text,boolean)', 'public.mod_suspend(uuid,text,timestamp with time zone)',
                'public.mod_unsuspend(uuid,text)', 'public.mod_suspensions(boolean,integer,integer)', 'public.mod_log(text,text,integer,integer)', 'public.moderation_active_suspension(uuid)',
                'public.moderation_apply_hide(text,text,boolean,text,boolean)', 'public.moderation_suspension_guard()']) g(sig) where to_regprocedure(g.sig) is null) then 'fonctions absentes'
              when exists (select 1 from unnest(array['public.mod_status()', 'public.mod_queue(text,text,integer,integer)', 'public.mod_detail(text,text)', 'public.mod_reports(text,text)',
                'public.mod_set_track_hidden(uuid,boolean,text)', 'public.mod_set_comment_hidden(bigint,boolean,text)', 'public.mod_hide(text,text,boolean)', 'public.mod_suspend(uuid,text,timestamp with time zone)',
                'public.mod_unsuspend(uuid,text)', 'public.mod_suspensions(boolean,integer,integer)', 'public.mod_log(text,text,integer,integer)']) g(sig)
                where has_function_privilege('anon', g.sig, 'execute') or not has_function_privilege('authenticated', g.sig, 'execute'))
                or exists (select 1 from unnest(array['public.moderation_active_suspension(uuid)', 'public.moderation_apply_hide(text,text,boolean,text,boolean)', 'public.moderation_suspension_guard()']) g(sig)
                where has_function_privilege('anon', g.sig, 'execute') or has_function_privilege('authenticated', g.sig, 'execute')) then 'droits non conformes'
              else 'conformes' end,
         case when exists (select 1 from unnest(array['public.mod_status()', 'public.mod_queue(text,text,integer,integer)', 'public.mod_detail(text,text)', 'public.mod_reports(text,text)',
                'public.mod_set_track_hidden(uuid,boolean,text)', 'public.mod_set_comment_hidden(bigint,boolean,text)', 'public.mod_hide(text,text,boolean)', 'public.mod_suspend(uuid,text,timestamp with time zone)',
                'public.mod_unsuspend(uuid,text)', 'public.mod_suspensions(boolean,integer,integer)', 'public.mod_log(text,text,integer,integer)', 'public.moderation_active_suspension(uuid)',
                'public.moderation_apply_hide(text,text,boolean,text,boolean)', 'public.moderation_suspension_guard()']) g(sig) where to_regprocedure(g.sig) is null) then 'MANQUE'
              when exists (select 1 from unnest(array['public.mod_status()', 'public.mod_queue(text,text,integer,integer)', 'public.mod_detail(text,text)', 'public.mod_reports(text,text)',
                'public.mod_set_track_hidden(uuid,boolean,text)', 'public.mod_set_comment_hidden(bigint,boolean,text)', 'public.mod_hide(text,text,boolean)', 'public.mod_suspend(uuid,text,timestamp with time zone)',
                'public.mod_unsuspend(uuid,text)', 'public.mod_suspensions(boolean,integer,integer)', 'public.mod_log(text,text,integer,integer)']) g(sig)
                where has_function_privilege('anon', g.sig, 'execute') or not has_function_privilege('authenticated', g.sig, 'execute'))
                or exists (select 1 from unnest(array['public.moderation_active_suspension(uuid)', 'public.moderation_apply_hide(text,text,boolean,text,boolean)', 'public.moderation_suspension_guard()']) g(sig)
                where has_function_privilege('anon', g.sig, 'execute') or has_function_privilege('authenticated', g.sig, 'execute')) then 'ÉCART'
              else 'ok' end
  union all
  select 152, 'étape 22 : chaque fonction mod_* (hors mod_status) et moderation_apply_hide commence par le contrôle « if not is_moderator(… », en SECURITY DEFINER avec un search_path fixé', 'contrôle en tête',
         case when not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mod\_%') then 'fonctions absentes'
              when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'mod\_%' or p.proname = 'moderation_apply_hide') and p.proname <> 'mod_status'
                           and (p.prosrc !~ '^\s*(#variable_conflict use_column\s+)?(declare[^\n]*\n\s*)?begin\s+if not is_moderator\(' or not p.prosecdef or array_to_string(p.proconfig, ',') not like 'search_path=%')) then 'contrôle absent ou search_path libre'
              else 'contrôle en tête' end,
         case when not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mod\_%') then 'MANQUE'
              when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'mod\_%' or p.proname = 'moderation_apply_hide') and p.proname <> 'mod_status'
                           and (p.prosrc !~ '^\s*(#variable_conflict use_column\s+)?(declare[^\n]*\n\s*)?begin\s+if not is_moderator\(' or not p.prosecdef or array_to_string(p.proconfig, ',') not like 'search_path=%')) then 'ÉCART'
              else 'ok' end
  union all
  select 153, 'étape 22 : la garde de suspension (publier, commenter) est branchée sur circuits, commentaires, modes et playlists ; mod_hide passe par le journal', 'branchée',
         case when to_regprocedure('public.mod_hide(text,text,boolean)') is null then 'mod_hide absente'
              when (select count(distinct tgrelid) from pg_trigger where tgname in ('moderation_suspension_guard', 'moderation_suspension_guard_upd') and not tgisinternal and tgrelid in (to_regclass('public.tracks'), to_regclass('public.track_comments'), to_regclass('public.community_modes'), to_regclass('public.playlists'))) < 4 then 'garde absente d''une table'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.mod_hide(text,text,boolean)')) not like '%moderation_apply_hide%' then 'mod_hide d''avant l''étape 22 (sans journal)'
              else 'branchée' end,
         case when to_regprocedure('public.mod_hide(text,text,boolean)') is null then 'MANQUE'
              when (select count(distinct tgrelid) from pg_trigger where tgname in ('moderation_suspension_guard', 'moderation_suspension_guard_upd') and not tgisinternal and tgrelid in (to_regclass('public.tracks'), to_regclass('public.track_comments'), to_regclass('public.community_modes'), to_regclass('public.playlists'))) < 4 then 'MANQUE'
              when (select prosrc from pg_proc where oid = to_regprocedure('public.mod_hide(text,text,boolean)')) not like '%moderation_apply_hide%' then 'ÉCART'
              else 'ok' end
  union all
  select 154, 'étape 22 : modérateurs enregistrés (table moderators, à remplir à la main : supabase/COMPTES.md) · suspensions en cours · décisions au journal', 'info',
         case when to_regclass('public.moderation_log') is null or to_regclass('public.account_suspensions') is null then 'tables absentes'
              else (xpath('/row/c/text()', query_to_xml('select (select count(*) from public.moderators) || '' modérateur(s) · '' || (select count(*) from public.account_suspensions where lifted_at is null and (until is null or until > now())) || '' suspension(s) en cours · '' || (select count(*) from public.moderation_log) || '' décision(s) au journal'' as c', false, true, '')))[1]::text end,
         'info'
  union all
  -- ---- 4 nonies. étape 23 (amorces officielles, rival juste devant, boîte de réception : COMPLETE-010, COMPLETE-015) -------------------------------------------------
  select 160, 'étape 23 : official_runs présente, RLS activée ; lecture publique SANS les commandes (inputs) ; aucune écriture pour anon ni authenticated (clé de service seulement)', 'conforme',
         case when to_regclass('public.official_runs') is null then 'table absente'
              when not (select relrowsecurity from pg_class where oid = to_regclass('public.official_runs')) then 'RLS désactivée'
              when has_any_column_privilege('anon', 'public.official_runs', 'insert') or has_any_column_privilege('authenticated', 'public.official_runs', 'insert')
                or has_any_column_privilege('anon', 'public.official_runs', 'update') or has_any_column_privilege('authenticated', 'public.official_runs', 'update')
                or has_table_privilege('anon', 'public.official_runs', 'delete') or has_table_privilege('authenticated', 'public.official_runs', 'delete') then 'ÉCRITURE ouverte au jeu'
              when has_column_privilege('anon', 'public.official_runs', 'inputs', 'select') or has_column_privilege('authenticated', 'public.official_runs', 'inputs', 'select') then 'commandes lisibles'
              when not (has_column_privilege('anon', 'public.official_runs', 'time', 'select') and has_column_privilege('anon', 'public.official_runs', 'ghost', 'select') and has_column_privilege('anon', 'public.official_runs', 'level', 'select')) then 'amorces illisibles sans session'
              else 'conforme' end,
         case when to_regclass('public.official_runs') is null then 'MANQUE'
              when not (select relrowsecurity from pg_class where oid = to_regclass('public.official_runs'))
                or has_any_column_privilege('anon', 'public.official_runs', 'insert') or has_any_column_privilege('authenticated', 'public.official_runs', 'insert')
                or has_any_column_privilege('anon', 'public.official_runs', 'update') or has_any_column_privilege('authenticated', 'public.official_runs', 'update')
                or has_table_privilege('anon', 'public.official_runs', 'delete') or has_table_privilege('authenticated', 'public.official_runs', 'delete')
                or has_column_privilege('anon', 'public.official_runs', 'inputs', 'select') or has_column_privilege('authenticated', 'public.official_runs', 'inputs', 'select')
                or not (has_column_privilege('anon', 'public.official_runs', 'time', 'select') and has_column_privilege('anon', 'public.official_runs', 'ghost', 'select') and has_column_privilege('anon', 'public.official_runs', 'level', 'select')) then 'ÉCART'
              else 'ok' end
  union all
  select 161, 'étape 23 : rival_ahead appelable sans session (lecture publique) ; inbox_summary réservée aux sessions (jamais anon) ; security definer, search_path fixé', 'conformes',
         case when to_regprocedure('public.rival_ahead(text,integer,double precision)') is null or to_regprocedure('public.inbox_summary(timestamp with time zone)') is null then 'fonctions absentes'
              when not has_function_privilege('anon', 'public.rival_ahead(text,integer,double precision)', 'execute') or has_function_privilege('anon', 'public.inbox_summary(timestamp with time zone)', 'execute')
                or not has_function_privilege('authenticated', 'public.inbox_summary(timestamp with time zone)', 'execute')
                or exists (select 1 from pg_proc p where p.oid in (to_regprocedure('public.rival_ahead(text,integer,double precision)'), to_regprocedure('public.inbox_summary(timestamp with time zone)')) and (not p.prosecdef or array_to_string(p.proconfig, ',') not like 'search_path=%')) then 'droits non conformes'
              else 'conformes' end,
         case when to_regprocedure('public.rival_ahead(text,integer,double precision)') is null or to_regprocedure('public.inbox_summary(timestamp with time zone)') is null then 'MANQUE'
              when not has_function_privilege('anon', 'public.rival_ahead(text,integer,double precision)', 'execute') or has_function_privilege('anon', 'public.inbox_summary(timestamp with time zone)', 'execute')
                or not has_function_privilege('authenticated', 'public.inbox_summary(timestamp with time zone)', 'execute')
                or exists (select 1 from pg_proc p where p.oid in (to_regprocedure('public.rival_ahead(text,integer,double precision)'), to_regprocedure('public.inbox_summary(timestamp with time zone)')) and (not p.prosecdef or array_to_string(p.proconfig, ',') not like 'search_path=%')) then 'ÉCART'
              else 'ok' end
  union all
  select 162, 'étape 23 : aucune fonction de la base ne lit official_runs (classements, saisons, divisions, duels, tournois, rangs : les amorces ne comptent pour personne)', 'aucune',
         coalesce((select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ilike '%official_runs%'), 'aucune'),
         case when to_regclass('public.official_runs') is null then 'MANQUE'
              when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ilike '%official_runs%') then 'ÉCART' else 'ok' end
  union all
  select 163, 'étape 23 : amorces officielles enregistrées (par version de physique : circuits, temps ; à produire par tools/seed-officiels.mjs avec la clé de service)', 'info',
         case when to_regclass('public.official_runs') is null then 'table absente'
              else coalesce((xpath('/row/c/text()', query_to_xml('select string_agg(phys_ver || '' : '' || n || '' temps sur '' || k || '' circuits'', '' · '' order by phys_ver) as c from (select phys_ver, count(*) n, count(distinct track_key) k from public.official_runs group by phys_ver) x', false, true, '')))[1]::text, 'aucune amorce') end,
         'info'
  union all
  -- ---- 4 decies. étape 24 (fiche publique d'un joueur : COMPLETE-023) -------------------------------------------------------------------------------------------
  select 164, 'étape 24 : player_card appelable sans session (lecture publique, aucun joueur anonyme créé) ; security definer, search_path fixé ; jamais exécutable par public', 'conforme',
         case when to_regprocedure('public.player_card(uuid,integer)') is null then 'fonction absente'
              when not has_function_privilege('anon', 'public.player_card(uuid,integer)', 'execute') or not has_function_privilege('authenticated', 'public.player_card(uuid,integer)', 'execute') then 'non appelable'
              when exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.player_card(uuid,integer)') and (not p.prosecdef or array_to_string(p.proconfig, ',') not like '%search_path%')) then 'security definer / search_path'
              when exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = to_regprocedure('public.player_card(uuid,integer)') and a.grantee = 0) then 'ouverte à public'
              else 'conforme' end,
         case when to_regprocedure('public.player_card(uuid,integer)') is null then 'MANQUE'
              when not has_function_privilege('anon', 'public.player_card(uuid,integer)', 'execute') or not has_function_privilege('authenticated', 'public.player_card(uuid,integer)', 'execute')
                or exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.player_card(uuid,integer)') and (not p.prosecdef or array_to_string(p.proconfig, ',') not like '%search_path%'))
                or exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = to_regprocedure('public.player_card(uuid,integer)') and a.grantee = 0) then 'ÉCART'
              else 'ok' end
  union all
  -- ---- 5. renseignements ---------------------------------------------------------------------------------------------------------------------
  select 70, 'circuits publiés dont le temps auteur n''est PAS vérifié (publiés avant l''étape 15)', 'info',
         case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tracks' and column_name = 'author_verified')
              then (xpath('/row/c/text()', query_to_xml('select count(*) filter (where not author_verified) || '' sur '' || count(*) as c from public.tracks', false, true, '')))[1]::text
              else 'colonne author_verified absente' end, 'info'
  union all
  select 71, 'temps enregistrés par version de physique (phys_ver) : la version du jeu actuel est dans js/version.js (PHYS_VER)', 'info',
         coalesce((select string_agg(phys_ver || ' : ' || n, ' · ' order by phys_ver) from (select phys_ver, count(*) n from public.scores group by phys_ver) x), 'aucun temps'), 'info'
  union all
  select 72, 'migrations enregistrées par la CLI Supabase (les scripts lancés dans le SQL Editor n''y figurent PAS : ce n''est pas une preuve d''absence)', 'info',
         case when to_regclass('supabase_migrations.schema_migrations') is null then 'table absente'
              else (xpath('/row/c/text()', query_to_xml('select count(*) || '' enregistrée(s)'' as c from supabase_migrations.schema_migrations', false, true, '')))[1]::text end, 'info'
)
select verification, attendu, constate, statut from checks order by ord, verification;
