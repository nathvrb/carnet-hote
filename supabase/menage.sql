-- =====================================================================
--  Carnet d'Hôte · livret ménage et linge (option payante)
--  À exécuter UNE FOIS dans Supabase → SQL Editor → New query → Run.
--  Peut être relancé sans risque.
--
--  - Un livret ménage par logement, réglé par l'hôte dans son espace.
--  - L'équipe de ménage l'ouvre avec un lien secret (menage.html#<jeton>),
--    sans compte : consignes, checklist, « Ménage terminé », signalements.
--  - Photos dans un dossier PRIVÉ « menage » : seule l'équipe peut en
--    déposer (avec le lien), seuls l'hôte et l'administrateur les voient.
--    Supprimées après 30 jours par la fonction « cdh-menage », sauf les
--    signalements que l'hôte choisit de garder.
--  - L'option s'active par l'administrateur (après paiement).
-- =====================================================================

create table if not exists cdh.menage (
  livret_id  text primary key references cdh.livrets (id) on delete cascade,
  actif      boolean not null default false,          -- option payée et activée
  contenu    jsonb not null default '{}'::jsonb
             constraint menage_contenu_objet check (jsonb_typeof(contenu) = 'object'),
  maj_le     timestamptz not null default now(),
  constraint menage_taille check (octet_length(contenu::text) <= 200000)
);

-- Liens secrets (l'ancien lien reste connu pour retrouver les anciennes photos)
create table if not exists cdh.menage_jetons (
  jeton      text primary key constraint jeton_format check (jeton ~ '^[A-Za-z0-9]{24,48}$'),
  livret_id  text not null references cdh.livrets (id) on delete cascade,
  actif      boolean not null default true,
  cree_le    timestamptz not null default now()
);
create index if not exists menage_jetons_livret_idx on cdh.menage_jetons (livret_id);

create table if not exists cdh.passages (
  id           bigint generated always as identity primary key,
  livret_id    text not null references cdh.livrets (id) on delete cascade,
  prenom       text not null constraint passage_prenom check (char_length(prenom) between 1 and 60),
  commentaire  text constraint passage_commentaire check (char_length(commentaire) <= 2000),
  coches       jsonb not null default '[]'::jsonb,     -- tâches cochées
  preuves      text[] not null default '{}',           -- chemins des photos de preuve
  notifie      boolean not null default false,        -- e-mail déjà traité
  termine_le   timestamptz not null default now()
);
alter table cdh.passages add column if not exists notifie boolean not null default false;
create index if not exists passages_livret_idx on cdh.passages (livret_id, termine_le desc);

create table if not exists cdh.signalements (
  id          bigint generated always as identity primary key,
  livret_id   text not null references cdh.livrets (id) on delete cascade,
  passage_id  bigint references cdh.passages (id) on delete cascade,
  type        text not null constraint signalement_type check (type in ('casse', 'panne', 'oubli', 'stock', 'linge', 'autre')),
  texte       text constraint signalement_texte check (char_length(texte) <= 1000),
  photo       text,
  garder      boolean not null default false,          -- l'hôte garde la photo au-delà de 30 jours
  traite      boolean not null default false,
  cree_le     timestamptz not null default now()
);
create index if not exists signalements_livret_idx on cdh.signalements (livret_id, cree_le desc);

alter table cdh.menage        enable row level security;
alter table cdh.menage_jetons enable row level security;
alter table cdh.passages      enable row level security;
alter table cdh.signalements  enable row level security;
revoke all on cdh.menage, cdh.menage_jetons, cdh.passages, cdh.signalements from public, anon, authenticated;

-- ---------------------------------------------------------------------
--  Outils
-- ---------------------------------------------------------------------
create or replace function cdh.jeton_livret(p_jeton text, p_actif_seulement boolean default true) returns text
language sql stable security definer set search_path = '' as $$
  select j.livret_id from cdh.menage_jetons j
   where j.jeton = p_jeton and (not p_actif_seulement or j.actif);
$$;

create or replace function cdh.nouveau_jeton() returns text
language sql volatile security definer set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', (floor(random() * 57) + 1)::int, 1), '')
    from generate_series(1, 28);
$$;

-- ---------------------------------------------------------------------
--  Équipe de ménage (sans compte, avec le lien)
-- ---------------------------------------------------------------------
create or replace function public.cdh_menage_lire(p_jeton text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (m.contenu - 'emails') || jsonb_build_object('nom', coalesce(l.contenu->>'nom', l.id))
    from cdh.menage_jetons j
    join cdh.menage m on m.livret_id = j.livret_id and m.actif
    join cdh.livrets l on l.id = j.livret_id
   where j.jeton = p_jeton and j.actif;
$$;

create or replace function public.cdh_menage_terminer(p_jeton text, p_prenom text, p_commentaire text,
  p_coches jsonb, p_preuves text[], p_signalements jsonb) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare v_livret text; v_id bigint; v_s jsonb; v_photo text;
begin
  select j.livret_id into v_livret from cdh.menage_jetons j join cdh.menage m on m.livret_id = j.livret_id and m.actif
   where j.jeton = p_jeton and j.actif;
  if v_livret is null then raise exception 'introuvable'; end if;
  if (select count(*) from cdh.passages where livret_id = v_livret and termine_le > now() - interval '1 day') >= 30 then
    raise exception 'trop_de_demandes';
  end if;
  if exists (select 1 from unnest(coalesce(p_preuves, '{}')) x where x !~ ('^' || p_jeton || '/[a-z0-9-]{4,80}\.jpg$')) then
    raise exception 'contenu_invalide';
  end if;
  insert into cdh.passages (livret_id, prenom, commentaire, coches, preuves)
  values (v_livret, left(trim(p_prenom), 60), nullif(left(trim(coalesce(p_commentaire, '')), 2000), ''),
          coalesce(p_coches, '[]'::jsonb), coalesce(p_preuves[1:12], '{}'))
  returning id into v_id;
  for v_s in select * from jsonb_array_elements(coalesce(p_signalements, '[]'::jsonb)) limit 10 loop
    v_photo := nullif(v_s->>'photo', '');
    if v_photo is not null and v_photo !~ ('^' || p_jeton || '/[a-z0-9-]{4,80}\.jpg$') then v_photo := null; end if;
    insert into cdh.signalements (livret_id, passage_id, type, texte, photo)
    values (v_livret, v_id,
            case when v_s->>'type' in ('casse', 'panne', 'oubli', 'stock', 'linge') then v_s->>'type' else 'autre' end,
            nullif(left(trim(coalesce(v_s->>'texte', '')), 1000), ''), v_photo);
  end loop;
  return v_id;
end $$;

grant execute on function public.cdh_menage_lire(text) to anon, authenticated;
grant execute on function public.cdh_menage_terminer(text, text, text, jsonb, text[], jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
--  Hôte (connecté, propriétaire du livret)
-- ---------------------------------------------------------------------
create or replace function public.cdh_menage(p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not cdh.peut_modifier(p_id) then raise exception 'acces_refuse'; end if;
  return (select jsonb_build_object(
      'actif', coalesce(m.actif, false),
      'contenu', coalesce(m.contenu, '{}'::jsonb),
      'jeton', (select j.jeton from cdh.menage_jetons j where j.livret_id = p_id and j.actif order by j.cree_le desc limit 1))
    from (select 1) x left join cdh.menage m on m.livret_id = p_id);
end $$;

create or replace function public.cdh_menage_enregistrer(p_id text, p_contenu jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cdh.peut_modifier(p_id) then raise exception 'acces_refuse'; end if;
  if jsonb_typeof(p_contenu) <> 'object' then raise exception 'contenu_invalide'; end if;
  insert into cdh.menage (livret_id, contenu, maj_le) values (p_id, p_contenu, now())
  on conflict (livret_id) do update set contenu = excluded.contenu, maj_le = now();
  if not exists (select 1 from cdh.menage_jetons where livret_id = p_id and actif) then
    insert into cdh.menage_jetons (jeton, livret_id) values (cdh.nouveau_jeton(), p_id);
  end if;
end $$;

create or replace function public.cdh_menage_nouveau_lien(p_id text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v text;
begin
  if not cdh.peut_modifier(p_id) then raise exception 'acces_refuse'; end if;
  update cdh.menage_jetons set actif = false where livret_id = p_id;
  v := cdh.nouveau_jeton();
  insert into cdh.menage_jetons (jeton, livret_id) values (v, p_id);
  return v;
end $$;

create or replace function public.cdh_menage_historique(p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not cdh.peut_modifier(p_id) then raise exception 'acces_refuse'; end if;
  return jsonb_build_object(
    'passages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'prenom', p.prenom, 'commentaire', p.commentaire,
        'coches', p.coches, 'preuves', p.preuves, 'le', p.termine_le) order by p.termine_le desc)
      from (select * from cdh.passages where livret_id = p_id and termine_le > now() - interval '60 days' order by termine_le desc limit 60) p), '[]'::jsonb),
    'signalements', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'passage', s.passage_id, 'type', s.type, 'texte', s.texte,
        'photo', s.photo, 'garder', s.garder, 'traite', s.traite, 'le', s.cree_le) order by s.cree_le desc)
      from (select * from cdh.signalements where livret_id = p_id and (not traite or cree_le > now() - interval '60 days' or garder) order by cree_le desc limit 100) s), '[]'::jsonb));
end $$;

create or replace function public.cdh_signalement_maj(p_signalement bigint, p_garder boolean, p_traite boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v text;
begin
  select livret_id into v from cdh.signalements where id = p_signalement;
  if v is null or not cdh.peut_modifier(v) then raise exception 'acces_refuse'; end if;
  update cdh.signalements set garder = coalesce(p_garder, garder), traite = coalesce(p_traite, traite) where id = p_signalement;
end $$;

-- Administrateur : activer ou couper l'option payante
create or replace function public.cdh_menage_activer(p_id text, p_actif boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not cdh.est_admin() then raise exception 'acces_refuse'; end if;
  insert into cdh.menage (livret_id, actif) values (p_id, p_actif)
  on conflict (livret_id) do update set actif = excluded.actif, maj_le = now();
  if not exists (select 1 from cdh.menage_jetons where livret_id = p_id and actif) then
    insert into cdh.menage_jetons (jeton, livret_id) values (cdh.nouveau_jeton(), p_id);
  end if;
end $$;

revoke all on function public.cdh_menage(text), public.cdh_menage_enregistrer(text, jsonb), public.cdh_menage_nouveau_lien(text),
  public.cdh_menage_historique(text), public.cdh_signalement_maj(bigint, boolean, boolean), public.cdh_menage_activer(text, boolean) from public, anon;
grant execute on function public.cdh_menage(text), public.cdh_menage_enregistrer(text, jsonb), public.cdh_menage_nouveau_lien(text),
  public.cdh_menage_historique(text), public.cdh_signalement_maj(bigint, boolean, boolean), public.cdh_menage_activer(text, boolean) to authenticated;

-- ---------------------------------------------------------------------
--  Fonction serveur « cdh-menage » (clé secrète) : e-mail et nettoyage
-- ---------------------------------------------------------------------
create or replace function public.cdh_menage_pour_mail(p_passage bigint, p_jeton text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_livret text;
begin
  update cdh.passages p set notifie = true
   where p.id = p_passage and not p.notifie and p.termine_le > now() - interval '1 hour'
     and exists (select 1 from cdh.menage_jetons j where j.jeton = p_jeton and j.livret_id = p.livret_id)
  returning p.livret_id into v_livret;
  if v_livret is null then return null; end if;
  return (select jsonb_build_object(
    'livret', p.livret_id,
    'nom', coalesce(l.contenu->>'nom', l.id),
    'mode', coalesce(m.contenu->>'emails', 'chaque'),
    'prenom', p.prenom, 'commentaire', p.commentaire, 'le', p.termine_le,
    'nbTaches', jsonb_array_length(p.coches), 'nbPreuves', coalesce(array_length(p.preuves, 1), 0),
    'signalements', coalesce((select jsonb_agg(jsonb_build_object('type', s.type, 'texte', s.texte, 'photo', s.photo is not null))
                                from cdh.signalements s where s.passage_id = p.id), '[]'::jsonb),
    -- l'hôte (comptes reliés au livret) ; à défaut, l'administrateur
    'emails', coalesce((select jsonb_agg(u.email) from cdh.acces a join auth.users u on u.id = a.user_id where a.livret_id = p.livret_id),
                       (select jsonb_agg(u.email) from cdh.admins ad join auth.users u on u.id = ad.user_id), '[]'::jsonb))
  from cdh.passages p join cdh.livrets l on l.id = p.livret_id left join cdh.menage m on m.livret_id = p.livret_id
  where p.id = p_passage);
end $$;

-- Photos à supprimer : plus de 30 jours, sauf signalements gardés
create or replace function public.cdh_menage_a_supprimer() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(o.name), '{}') from (
    select name from storage.objects
     where bucket_id = 'menage' and created_at < now() - interval '30 days'
       and name not in (select photo from cdh.signalements where garder and photo is not null)
     order by created_at limit 500) o;
$$;

revoke all on function public.cdh_menage_pour_mail(bigint, text), public.cdh_menage_a_supprimer() from public, anon, authenticated;
grant execute on function public.cdh_menage_pour_mail(bigint, text), public.cdh_menage_a_supprimer() to service_role;

-- ---------------------------------------------------------------------
--  Dossier privé des photos : menage/<jeton>/<nom>.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menage', 'menage', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function cdh.nb_photos_menage(p_jeton text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from storage.objects
   where bucket_id = 'menage' and (storage.foldername(name))[1] = p_jeton and created_at > now() - interval '1 day';
$$;
grant execute on function cdh.jeton_livret(text, boolean), cdh.nb_photos_menage(text) to anon, authenticated;

drop policy if exists "cdh menage envoi" on storage.objects;
create policy "cdh menage envoi" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'menage'
    and name ~ '^[A-Za-z0-9]{24,48}/[a-z0-9-]{4,80}\.jpg$'
    and cdh.jeton_livret((storage.foldername(name))[1]) is not null
    and cdh.nb_photos_menage((storage.foldername(name))[1]) < 80);

drop policy if exists "cdh menage lecture" on storage.objects;
create policy "cdh menage lecture" on storage.objects for select to authenticated
  using (bucket_id = 'menage' and cdh.peut_modifier(cdh.jeton_livret((storage.foldername(name))[1], false)));

drop policy if exists "cdh menage suppression" on storage.objects;
create policy "cdh menage suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'menage' and cdh.peut_modifier(cdh.jeton_livret((storage.foldername(name))[1], false)));
