-- Carnet d'Hôte · « Mon parc » (espace client)
-- À lancer une fois dans le SQL Editor de Supabase.
-- cdh_moi renvoie en plus le sous-titre, le type, l'adresse et le décor choisi (contenu.parc)
-- pour dessiner chaque logement sur son île. Ne modifie aucune donnée.

-- Compte connecté : qui suis-je, quels livrets
create or replace function public.cdh_moi() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_jour  date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_uid is null then raise exception 'non_connecte'; end if;
  v_admin := cdh.est_admin();
  return jsonb_build_object(
    'email', (select u.email from auth.users u where u.id = v_uid),
    'admin', v_admin,
    'livrets', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id,
               'nom', l.contenu ->> 'nom',
               'ville', l.contenu ->> 'ville',
               'sousTitre', l.contenu ->> 'sousTitre',
               'type', l.contenu ->> 'type',
               'carte', l.contenu ->> 'carte',
               'adresse', l.contenu ->> 'adresse',
               'parc', coalesce(l.contenu -> 'parc', '{}'::jsonb),
               'couverture', l.contenu #>> '{theme,couverture}',
               'accent', l.contenu #>> '{theme,accent}',
               'actif', l.actif,
               'publieLe', l.publie_le,
               'vues30', coalesce((select sum(v.n) from cdh.vues v
                                    where v.livret_id = l.id and v.jour > v_jour - 30), 0)
             ) order by lower(l.contenu ->> 'nom'))
        from cdh.livrets l
       where v_admin
          or exists (select 1 from cdh.acces x where x.livret_id = l.id and x.user_id = v_uid)
    ), '[]'::jsonb)
  );
end $$;
