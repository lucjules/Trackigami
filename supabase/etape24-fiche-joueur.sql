-- Étape 24 : fiche publique d'un joueur (COMPLETE-023). Relançable (create or replace, revoke/grant). N'altère aucune table ni aucune donnée.
--
-- player_card(pid, pv) : UNE requête qui renvoie, pour un joueur, ses DONNÉES PUBLIQUES seulement (jsonb) :
--   name, title (décoratif), since (date d'inscription),
--   followers  le NOMBRE d'abonnés (jamais leur liste : `follows` reste lisible par chacun pour ses seuls abonnements),
--   tracks     ses circuits publiés (non masqués), 24 au plus, les plus récents d'abord : id, name, decor, likes, plays, created_at,
--   official   ses meilleurs temps sur les circuits officiels (clés `b-…`, SANS « ~ » : aucune variante, aucun duel, aucune saison), version de physique `pv`,
--              120 au plus : le jeu en tire les médailles avec les barèmes qu'il connaît (aucun barème n'est stocké en base),
--   records    ses 10 meilleurs temps NOTABLES : ses 200 temps les plus récents (clés sans « ~ », version `pv`) classés par place (1 = premier) puis par ancienneté ;
--              place = 1 + le nombre de temps strictement plus rapides sur la même clé et la même physique (même règle que le classement).
-- JAMAIS renvoyés : commandes (inputs), fantômes, temps intermédiaires, amorces officielles, amis, adresse, compte, modération, rien d'un duel ni d'une saison en cours.
-- Joueur inconnu (ou pid absent) : null. pv hors 1..100000 : ramené à 1 (les temps sont filtrés sur la physique courante, comme le classement).
-- security definer + search_path fixé : lit `scores`, `tracks`, `follows`, `players` pour le compte de l'appelant, mais ne renvoie que ce qui précède ; appelable SANS session
-- (lecture publique, comme les classements ; afficher ne crée pas de joueur anonyme, TECH-031).
create or replace function public.player_card(pid uuid, pv int default 1)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p players%rowtype;
  v int := case when pv is null or pv < 1 or pv > 100000 then 1 else pv end;
  res jsonb;
begin
  if pid is null then return null; end if;
  select * into p from players where id = pid;
  if not found then return null; end if;
  res := jsonb_build_object(
    'id', p.id, 'name', p.name, 'title', p.title, 'since', p.created_at,
    'followers', (select count(*) from follows f where f.author = p.id),
    'tracks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'decor', t.decor, 'likes', t.likes, 'plays', t.plays, 'created_at', t.created_at) order by t.created_at desc)
                        from (select * from tracks where author = p.id and not hidden order by created_at desc limit 24) t), '[]'::jsonb),
    'official', coalesce((select jsonb_agg(jsonb_build_object('key', s.track_key, 'time', s.time) order by s.track_key)
                          from (select track_key, time from scores where player = p.id and phys_ver = v and track_key like 'b-%' and position('~' in track_key) = 0
                                order by track_key limit 120) s), '[]'::jsonb),
    'records', coalesce((select jsonb_agg(jsonb_build_object('key', r.track_key, 'name', r.track_name, 'time', r.time, 'place', r.place, 'at', r.updated_at) order by r.place, r.updated_at desc)
                         from (select * from (select s.track_key, s.track_name, s.time, s.updated_at,
                                 1 + (select count(*) from scores x where x.track_key = s.track_key and x.phys_ver = v and x.time < s.time) as place
                               from (select * from scores where player = p.id and phys_ver = v and position('~' in track_key) = 0 order by updated_at desc limit 200) s) q
                               order by place, updated_at desc limit 10) r), '[]'::jsonb)
  );
  return res;
end $$;
revoke all on function public.player_card(uuid, int) from public;
grant execute on function public.player_card(uuid, int) to anon, authenticated;
