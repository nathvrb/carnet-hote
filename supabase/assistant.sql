-- =====================================================================
--  Carnet d'Hôte · assistant de questions des livrets (étape 3)
--  À exécuter UNE FOIS dans Supabase → SQL Editor → New query → Run.
--  Peut être relancé sans risque.
--
--  - cdh.questions : chaque question posée dans un livret (texte, langue,
--    trouvée ou non). Aucune donnée sur le voyageur (ni IP, ni appareil).
--  - Plafond : 300 questions par mois et par livret, 12 par minute.
--  - Seule la fonction serveur « cdh-question » (clé service_role) peut
--    lire un livret pour l'assistant et enregistrer une question.
--  - L'hôte voit les questions de ses livrets (cdh_questions).
-- =====================================================================

create table if not exists cdh.questions (
  id         bigint generated always as identity primary key,
  livret_id  text not null,
  question   text not null constraint question_taille check (char_length(question) <= 300),
  langue     text,
  trouve     boolean not null default false,
  traitee    boolean not null default false,   -- l'hôte l'a marquée « réglée »
  pose_le    timestamptz not null default now()
);
create index if not exists questions_livret_idx on cdh.questions (livret_id, pose_le desc);
alter table cdh.questions enable row level security;
revoke all on cdh.questions from public, anon, authenticated;

-- Fonction serveur : vérifie le plafond et renvoie le livret (null si refusé)
create or replace function public.cdh_ia_prendre(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_mois int; v_min int; v_contenu jsonb;
begin
  select count(*) into v_mois from cdh.questions
   where livret_id = p_id and pose_le >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  if v_mois >= 300 then return jsonb_build_object('refus', 'plafond'); end if;
  select count(*) into v_min from cdh.questions where livret_id = p_id and pose_le > now() - interval '1 minute';
  if v_min >= 12 then return jsonb_build_object('refus', 'rythme'); end if;
  select l.contenu into v_contenu from cdh.livrets l where l.id = p_id and l.actif;
  return jsonb_build_object('contenu', v_contenu, 'mois', v_mois);
end $$;

-- Fonction serveur : enregistre la question et le résultat
create or replace function public.cdh_ia_noter(p_id text, p_question text, p_langue text, p_trouve boolean) returns void
language sql volatile security definer set search_path = '' as $$
  insert into cdh.questions (livret_id, question, langue, trouve)
  values (p_id, left(p_question, 300), left(p_langue, 5), p_trouve);
$$;

revoke all on function public.cdh_ia_prendre(text) from public, anon, authenticated;
revoke all on function public.cdh_ia_noter(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.cdh_ia_prendre(text) to service_role;
grant execute on function public.cdh_ia_noter(text, text, text, boolean) to service_role;

-- Espace client : questions d'un livret (celles sans réponse d'abord) + compteur du mois
create or replace function public.cdh_questions(p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not cdh.peut_modifier(p_id) then raise exception 'interdit'; end if;
  return jsonb_build_object(
    'mois', (select count(*) from cdh.questions where livret_id = p_id
              and pose_le >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'),
    'plafond', 300,
    'sansReponse', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'langue', q.langue, 'le', q.pose_le) order by q.pose_le desc)
                    from (select * from cdh.questions where livret_id = p_id and not trouve and not traitee order by pose_le desc limit 100) q), '[]'::jsonb));
end $$;

-- Espace client : marquer une question comme réglée (info ajoutée au livret)
create or replace function public.cdh_question_traitee(p_question bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_livret text;
begin
  select livret_id into v_livret from cdh.questions where id = p_question;
  if v_livret is null or not cdh.peut_modifier(v_livret) then raise exception 'interdit'; end if;
  update cdh.questions set traitee = true where id = p_question;
end $$;

revoke all on function public.cdh_questions(text) from public, anon;
revoke all on function public.cdh_question_traitee(bigint) from public, anon;
grant execute on function public.cdh_questions(text) to authenticated;
grant execute on function public.cdh_question_traitee(bigint) to authenticated;
