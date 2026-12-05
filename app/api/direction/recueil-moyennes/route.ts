import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ROLES = ['administration', 'chef', 'directeur', 'directeur_etudes', 'super_admin'];

// Tableau de recueil des moyennes (« Tableau CIO ») : une ligne par élève avec son identité
// (genre, date de naissance, nationalité, redoublant, LV2) et sa moyenne dans chaque matière.
// Les moyennes viennent de generer_bulletin, le même calcul que le bulletin officiel.
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const { data: profil } = await supabase.from('profiles').select('role, etablissement_id').eq('id', user.id).single();
  if (!profil || !ROLES.includes(String(profil.role)))
    return NextResponse.json({ error: "Accès réservé à la direction de l'école." }, { status: 403 });

  const url = new URL(req.url);
  const classeId = url.searchParams.get('classeId') || '';
  const trimestre = Number(url.searchParams.get('trimestre'));
  if (!classeId || ![1, 2, 3].includes(trimestre))
    return NextResponse.json({ error: 'Classe ou trimestre invalide.' }, { status: 400 });

  const { data: classe } = await supabase.from('classes')
    .select('id, nom, niveau, annee_scolaire, etablissement_id').eq('id', classeId).single();
  if (!classe) return NextResponse.json({ error: 'Classe introuvable.' }, { status: 404 });
  if (profil.role !== 'super_admin' && classe.etablissement_id !== profil.etablissement_id)
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });

  const { data: etab } = await supabase.from('etablissements')
    .select('nom, code_etablissement, statut_juridique, dren').eq('id', classe.etablissement_id).single();
  const annee: string = classe.annee_scolaire ?? '';

  // Identité des élèves : on essaie la liste complète des colonnes, puis on retire celles qui n'existent pas
  const CHAMPS = ['id', 'matricule', 'nom', 'prenom', 'sexe', 'date_naissance', 'nationalite', 'redoublant', 'lv2'];
  let elevesBruts: any[] = [];
  let champs = [...CHAMPS];
  for (let essai = 0; essai < CHAMPS.length; essai++) {
    const r = await supabase.from('eleves').select(champs.join(', ')).eq('classe_id', classeId).eq('statut', 'actif');
    if (!r.error) { elevesBruts = (r.data ?? []) as any[]; break; }
    const manquant = champs.find((c) => c !== 'id' && String(r.error?.message ?? '').includes(c));
    if (!manquant) return NextResponse.json({ error: r.error.message }, { status: 500 });
    champs = champs.filter((c) => c !== manquant);
  }

  // Certains élèves n'ont nom/prénom que sur profiles
  const idsSansNom = elevesBruts.filter((e) => !e.nom || !e.prenom).map((e) => e.id as string);
  const secours = new Map<string, { nom: string; prenom: string }>();
  if (idsSansNom.length) {
    const { data: profils } = await supabase.from('profiles').select('id, nom, prenom').in('id', idsSansNom);
    (profils ?? []).forEach((p: any) => secours.set(p.id, { nom: p.nom ?? '', prenom: p.prenom ?? '' }));
  }

  const lignes: any[] = [];
  for (let i = 0; i < elevesBruts.length; i += 8) {
    const lot = await Promise.all(
      elevesBruts.slice(i, i + 8).map(async (e: any) => {
        const { data } = await supabase.rpc('generer_bulletin', {
          p_eleve_id: e.id, p_trimestre: trimestre, p_annee_scolaire: annee,
        });
        const b: any = data ?? null;
        const s = secours.get(e.id);
        return {
          id: e.id as string,
          matricule: (e.matricule ?? '') as string,
          nom: (e.nom || s?.nom || '') as string,
          prenom: (e.prenom || s?.prenom || '') as string,
          sexe: (e.sexe ?? '') as string,
          dateNaissance: (e.date_naissance ?? '') as string,
          nationalite: (e.nationalite ?? '') as string,
          redoublant: e.redoublant === true,
          lv2: (e.lv2 ?? '') as string,
          moyenne: (b?.totaux?.moyenne_generale ?? null) as number | null,
          matieres: ((b?.matieres ?? []) as any[]).map((m) => ({
            matiere: m.matiere as string, moyenne: m.moyenne as number | null,
            coefficient: Number(m.coefficient) || 0,
          })),
        };
      })
    );
    lignes.push(...lot);
  }

  // Colonnes : toutes les matières rencontrées, dans l'ordre du bulletin
  const colonnes: { matiere: string; coefficient: number }[] = [];
  for (const l of lignes)
    for (const m of l.matieres)
      if (!colonnes.some((c) => c.matiere === m.matiere)) colonnes.push({ matiere: m.matiere, coefficient: m.coefficient });

  lignes.sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));

  return NextResponse.json({
    ecole: etab?.nom ?? '',
    code: etab?.code_etablissement ?? '',
    statut: etab?.statut_juridique ?? '',
    dren: etab?.dren ?? '',
    classe: classe.nom, niveau: classe.niveau ?? '', annee, trimestre,
    colonnes, lignes,
  });
}
