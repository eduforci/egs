import { NextResponse } from 'next/server';
import { contexteDirection, messageErreur } from '@/lib/univ-serveur';
import { PARAMETRES_UNIV_PAR_DEFAUT, normaliserParametres, type EcDef, type NoteDef, type UeDef } from '@/lib/univ-calcul';
import { anneeValide } from '@/lib/univ-import';
import { calculerResultatsParcours, type EtudiantRes } from '@/lib/univ-resultats';

export const dynamic = 'force-dynamic';

type Reponse = { data: unknown[] | null; error: { message: string } | null };

// Lit toutes les lignes d'une requête, par pages de 1000 (limite de Supabase).
async function toutLire<T>(requete: (de: number, a: number) => PromiseLike<Reponse>): Promise<{ data: T[]; erreur: string | null }> {
  const sortie: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await requete(de, de + 999);
    if (error) return { data: sortie, erreur: error.message };
    sortie.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return { data: sortie, erreur: null };
}

// GET ?annee=2026-2027&semestre=1 : résultats de tous les parcours de l'école pour ce semestre
export async function GET(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const u = new URL(req.url);
  const annee = String(u.searchParams.get('annee') ?? '').trim();
  const semestre = Math.trunc(Number(u.searchParams.get('semestre')));
  if (!anneeValide(annee)) return NextResponse.json({ error: 'Année attendue au format 2026-2027.' }, { status: 400 });
  if (!(semestre >= 1 && semestre <= 12)) return NextResponse.json({ error: 'Semestre attendu : 1 à 12.' }, { status: 400 });
  const e = ctx.etablissementId;

  const [par, ues, ecs, ins, etu, notes, reglages, etab] = await Promise.all([
    toutLire<{ id: string; nom: string }>((de, a) => ctx.admin.from('univ_parcours').select('id, nom').eq('etablissement_id', e).order('nom').order('id').range(de, a)),
    toutLire<UeDef>((de, a) => ctx.admin.from('univ_ue').select('id, parcours_id, semestre, code, intitule, credits').eq('etablissement_id', e).eq('semestre', semestre).order('id').range(de, a)),
    toutLire<EcDef>((de, a) => ctx.admin.from('univ_ec').select('id, ue_id, intitule, coefficient').eq('etablissement_id', e).order('id').range(de, a)),
    toutLire<{ etudiant_id: string; parcours_id: string }>((de, a) => ctx.admin.from('univ_inscriptions').select('etudiant_id, parcours_id').eq('etablissement_id', e).eq('annee_scolaire', annee).order('id').range(de, a)),
    toutLire<EtudiantRes>((de, a) => ctx.admin.from('univ_etudiants').select('id, nom, prenoms, matricule, sexe').eq('etablissement_id', e).order('id').range(de, a)),
    toutLire<NoteDef & { etudiant_id: string }>((de, a) => ctx.admin.from('univ_notes').select('etudiant_id, ec_id, annee_scolaire, session, valeur').eq('etablissement_id', e).eq('annee_scolaire', annee).order('id').range(de, a)),
    ctx.admin.from('univ_parametres').select('options').eq('etablissement_id', e).maybeSingle(),
    ctx.admin.from('etablissements').select('nom, ville, adresse, telephone').eq('id', e).maybeSingle(),
  ]);
  const erreur = par.erreur || ues.erreur || ecs.erreur || ins.erreur || etu.erreur || notes.erreur;
  if (erreur) return NextResponse.json({ error: messageErreur(erreur) }, { status: 500 });

  const parametres = reglages.data ? normaliserParametres(reglages.data.options) : PARAMETRES_UNIV_PAR_DEFAUT;

  const etudiantParId = new Map(etu.data.map((x) => [x.id, x]));
  const notesParEtudiant = new Map<string, NoteDef[]>();
  for (const n of notes.data) {
    const l = notesParEtudiant.get(n.etudiant_id) ?? [];
    l.push(n);
    notesParEtudiant.set(n.etudiant_id, l);
  }

  const resultats = par.data
    .map((p) => {
      const uesP = ues.data.filter((x) => x.parcours_id === p.id);
      const ueIds = new Set(uesP.map((x) => x.id));
      const ecsP = ecs.data.filter((x) => ueIds.has(x.ue_id));
      const etudiants = ins.data
        .filter((i) => i.parcours_id === p.id)
        .map((i) => etudiantParId.get(i.etudiant_id))
        .filter((x): x is EtudiantRes => !!x);
      return { uesP, etudiants, r: calculerResultatsParcours({ p: parametres, parcours: p, semestre, annee, ues: uesP, ecs: ecsP, etudiants, notesParEtudiant }) };
    })
    // un parcours est utile s'il a des UE à ce semestre ou des inscrits cette année
    .filter((x) => x.uesP.length > 0 || x.etudiants.length > 0)
    .map((x) => x.r);

  return NextResponse.json({
    annee, semestre, parametres,
    etablissement: etab.data ?? { nom: '', ville: null, adresse: null, telephone: null },
    parcours: resultats,
  });
}
