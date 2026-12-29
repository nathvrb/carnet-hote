-- =====================================================================
--  Carnet d'Hôte : activation automatique de l'option ménage après paiement Stripe
--  À exécuter une fois dans Supabase (SQL Editor). Sans danger si relancé.
--
--  La fonction serveur « cdh-stripe » reçoit l'événement Stripe (signature vérifiée)
--  et appelle cdh_menage_stripe avec la clé secrète : jamais depuis un navigateur.
-- =====================================================================

alter table cdh.menage add column if not exists stripe_abonnement text;
create index if not exists menage_stripe_idx on cdh.menage (stripe_abonnement) where stripe_abonnement is not null;

-- Active (p_actif = true) ou coupe l'option d'un logement.
--  - paiement : p_id = identifiant du logement, p_abonnement = abonnement Stripe (mémorisé)
--  - résiliation : p_id = null, p_abonnement = abonnement Stripe → coupe le logement concerné
-- Renvoie l'identifiant du logement modifié, ou null s'il n'existe pas.
create or replace function public.cdh_menage_stripe(p_id text, p_actif boolean, p_abonnement text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v text;
begin
  if p_id is null or p_id = '' then
    if p_abonnement is null or p_abonnement = '' then return null; end if;
    update cdh.menage set actif = p_actif, maj_le = now() where stripe_abonnement = p_abonnement returning livret_id into v;
    return v;
  end if;
  if not exists (select 1 from cdh.livrets where id = p_id) then return null; end if;
  insert into cdh.menage (livret_id, actif, stripe_abonnement) values (p_id, p_actif, nullif(p_abonnement, ''))
  on conflict (livret_id) do update
    set actif = excluded.actif, stripe_abonnement = coalesce(excluded.stripe_abonnement, cdh.menage.stripe_abonnement), maj_le = now();
  if p_actif and not exists (select 1 from cdh.menage_jetons where livret_id = p_id and actif) then
    insert into cdh.menage_jetons (jeton, livret_id) values (cdh.nouveau_jeton(), p_id);
  end if;
  return p_id;
end $$;

revoke all on function public.cdh_menage_stripe(text, boolean, text) from public, anon, authenticated;
grant execute on function public.cdh_menage_stripe(text, boolean, text) to service_role;
