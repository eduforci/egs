-- Bilan annuel par matière : fonction appelée par /impressions/bilan-annuel
-- et par /api/bilan-annuel/excel.
-- Accès : super_admin ; chef, administration et directeur_etudes pour les classes
-- de leur école ; enseignant pour les classes où il est affecté.
-- À exécuter dans l'éditeur SQL de Supabase pour recréer la fonction.

CREATE OR REPLACE FUNCTION public.bilan_annuel(p_classe_id uuid, p_matiere_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(eleve_id uuid, matricule text, nom text, prenom text, redoublant boolean, tr1 numeric, rg1 integer, ex1 boolean, tr2 numeric, rg2 integer, ex2 boolean, tr3 numeric, rg3 integer, ex3 boolean, moy_an numeric, rg_an integer, ex_an boolean, dfa text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_annee text;
  v_etab uuid;
begin
  select c.annee_scolaire, c.etablissement_id into v_annee, v_etab
  from classes c where c.id = p_classe_id;

  if v_etab is null then
    raise exception 'Classe introuvable';
  end if;

  -- Contrôle d'accès (les policies RLS de "notes" ne laissent voir que
  -- les notes de l'enseignant lui-même, d'où ce contrôle explicite)
  if not (
    my_role() = 'super_admin'
    or (my_role() in ('chef', 'administration', 'directeur_etudes') and v_etab = my_etablissement())
    or (my_role() = 'enseignant' and exists (
      select 1 from affectations_enseignant a
      where a.enseignant_id = auth.uid() and a.classe_id = p_classe_id))
  ) then
    raise exception 'Accès refusé';
  end if;

  return query
  with moy_mat as (
    select n.eleve_id, n.matiere_id, n.trimestre,
           sum(n.valeur * n.coefficient) / nullif(sum(n.coefficient), 0) as moy
    from notes n
    where n.classe_id = p_classe_id
      and n.annee_scolaire = v_annee
      and (p_matiere_id is null or n.matiere_id = p_matiere_id)
    group by n.eleve_id, n.matiere_id, n.trimestre
  ),
  moy_tr as (
    select mm.eleve_id, mm.trimestre,
           sum(mm.moy * m.coefficient_defaut) / nullif(sum(m.coefficient_defaut), 0) as moy
    from moy_mat mm
    join matieres m on m.id = mm.matiere_id
    group by mm.eleve_id, mm.trimestre
  ),
  base as (
    select e.id as eid, e.matricule as mat, p.nom as n, p.prenom as pr, e.redoublant as red,
           round(max(t.moy) filter (where t.trimestre = 1), 2) as t1,
           round(max(t.moy) filter (where t.trimestre = 2), 2) as t2,
           round(max(t.moy) filter (where t.trimestre = 3), 2) as t3
    from eleves e
    join profiles p on p.id = e.id
    left join moy_tr t on t.eleve_id = e.id
    where e.classe_id = p_classe_id
    group by e.id, e.matricule, p.nom, p.prenom, e.redoublant
  ),
  withan as (
    select b.*,
           round((select avg(v.x) from (values (b.t1), (b.t2), (b.t3)) v(x)), 2) as an
    from base b
  )
  select
    w.eid, w.mat, w.n, w.pr, w.red,
    w.t1, case when w.t1 is null then null else (rank() over (order by w.t1 desc nulls last))::int end,
    case when w.t1 is null then false else (count(*) over (partition by w.t1)) > 1 end,
    w.t2, case when w.t2 is null then null else (rank() over (order by w.t2 desc nulls last))::int end,
    case when w.t2 is null then false else (count(*) over (partition by w.t2)) > 1 end,
    w.t3, case when w.t3 is null then null else (rank() over (order by w.t3 desc nulls last))::int end,
    case when w.t3 is null then false else (count(*) over (partition by w.t3)) > 1 end,
    w.an, case when w.an is null then null else (rank() over (order by w.an desc nulls last))::int end,
    case when w.an is null then false else (count(*) over (partition by w.an)) > 1 end,
    case
      when p_matiere_id is not null or w.an is null then null
      when w.an >= 10 then 'Admis'
      else 'Redouble'
    end
  from withan w
  order by w.n, w.pr;
end;
$function$;
