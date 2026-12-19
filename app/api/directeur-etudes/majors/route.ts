import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ROLES = ['administration', 'chef', 'directeur', 'directeur_etudes', 'super_admin'];

// Major d'une classe, d'un niveau ou de toute l'école pour un trimestre.
// Les moyennes viennent de generer_bulletin (même calcul que le bulletin officiel).
// Les élèves « non classés » sont exclus. Les ex aequo sont tous renvoyés.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const classeId = url.searchParams.get('classeId') || '';
  const trimestre = Number(url.searchParams.get('trimestre'));
  const portee = url.searchParams.get('portee') || '';
  if (!classeId || ![1, 2, 3].includes(trimestre) || !['classe', 'niveau', 'ecole'].includes(portee))
    return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 });

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const { data: profil } = await supabase.from('profiles').select('role, etablissement_id').eq('id', user.id).single();
  if (!profil || !ROLES.includes(String(profil.role)))
    return NextResponse.json({ error: "Accès réservé à la direction de l'école." }, { status: 403 });

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: classe } = await admin.from('classes')
    .select('id, nom, niveau, annee_scolaire, etablissement_id').eq('id', classeId).single();
  if (!classe) return NextResponse.json({ error: 'Classe introuvable.' }, { status: 404 });
  if (profil.role !== 'super_admin' && classe.etablissement_id !== profil.etablissement_id)
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
  const annee: string = classe.annee_scolaire ?? '';

  // Classes concernées
  let classes: { id: string; nom: string }[] = [{ id: classe.id, nom: classe.nom }];
  if (portee !== 'classe') {
    if (portee === 'niveau' && !classe.niveau)
      return NextResponse.json({ error: "Le niveau de cette classe n'est pas renseigné." }, { status: 400 });
    let q = admin.from('classes').select('id, nom').eq('etablissement_id', classe.etablissement_id).eq('annee_scolaire', annee);
    if (portee === 'niveau') q = q.eq('niveau', classe.niveau);
    const { data: cl } = await q;
    classes = (cl ?? []) as { id: string; nom: string }[];
  }
  const nomClasse = new Map(classes.map((c) => [c.id, c.nom]));
  const idsClasses = classes.map((c) => c.id);

  const { data: elevesBruts } = await admin.from('eleves')
    .select('id, matricule, classe_id').in('classe_id', idsClasses).eq('statut', 'actif');
  const eleves = (elevesBruts ?? []) as { id: string; matricule: string | null; classe_id: string }[];
  if (eleves.length > 2500)
    return NextResponse.json({ error: "Trop d'élèves pour un calcul en une fois." }, { status: 400 });

  const { data: nc } = eleves.length
    ? await admin.from('non_classes').select('eleve_id').in('eleve_id', eleves.map((e) => e.id))
        .eq('trimestre', trimestre).eq('annee_scolaire', annee)
    : { data: [] as any[] };
  const nonClasses = new Set((nc ?? []).map((x: any) => x.eleve_id as string));
  const aCalculer = eleves.filter((e) => !nonClasses.has(e.id));

  const notes: { e: (typeof eleves)[number]; moyenne: number }[] = [];
  for (let i = 0; i < aCalculer.length; i += 10) {
    const lot = await Promise.all(aCalculer.slice(i, i + 10).map(async (e) => {
      const { data } = await supabase.rpc('generer_bulletin', {
        p_eleve_id: e.id, p_trimestre: trimestre, p_annee_scolaire: annee,
      });
      const m = (data as any)?.totaux?.moyenne_generale;
      return typeof m === 'number' ? { e, moyenne: m } : null;
    }));
    lot.forEach((x) => { if (x) notes.push(x); });
  }

  const libelle = portee === 'classe' ? classe.nom : portee === 'niveau' ? String(classe.niveau) : 'Toute l\'école';
  if (notes.length === 0)
    return NextResponse.json({ portee, libelle, nbEleves: 0, nbClasses: classes.length, majors: [] });

  const maxi = Math.max(...notes.map((n) => n.moyenne));
  const tops = notes.filter((n) => Math.abs(n.moyenne - maxi) < 0.005).slice(0, 5);
  const ids = tops.map((t) => t.e.id);
  const { data: profils } = await admin.from('profiles').select('id, nom, prenom').in('id', ids);
  const pP = new Map((profils ?? []).map((p: any) => [p.id, p]));
  const infos = new Map<string, { photo?: string; sexe?: string }>();
  const ri = await admin.from('eleves').select('id, photo_url, sexe').in('id', ids);
  if (!ri.error) (ri.data ?? []).forEach((x: any) => infos.set(x.id, { photo: x.photo_url ?? undefined, sexe: x.sexe ?? undefined }));
  else {
    const rp = await admin.from('eleves').select('id, photo_url').in('id', ids);
    (rp.data ?? []).forEach((x: any) => infos.set(x.id, { photo: x.photo_url ?? undefined }));
  }

  return NextResponse.json({
    portee, libelle, nbEleves: notes.length, nbClasses: classes.length,
    majors: tops.map((t) => {
      const p: any = pP.get(t.e.id);
      const inf = infos.get(t.e.id);
      return {
        id: t.e.id, matricule: t.e.matricule ?? '', nom: p?.nom ?? '', prenom: p?.prenom ?? '',
        moyenne: t.moyenne, classe: nomClasse.get(t.e.classe_id) ?? '',
        sexe: inf?.sexe ?? '', photo: inf?.photo ?? null,
      };
    }),
  });
}
