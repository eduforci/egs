import { NextResponse } from 'next/server';
import { contexteDirection, messageErreur } from '@/lib/univ-serveur';
import { anneeValide } from '@/lib/univ-import';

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

function anneeCourante(): string {
  const d = new Date();
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

// GET ?annee=2026-2027 : chiffres clés de l'espace supérieur pour le tableau de bord
export async function GET(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const e = ctx.etablissementId;
  const demandee = String(new URL(req.url).searchParams.get('annee') ?? '').trim();
  const annee = anneeValide(demandee) ? demandee : anneeCourante();

  const compte = { count: 'exact' as const, head: true };
  const [etu, sansSexe, par, ue, ec, notes, ins, parcours] = await Promise.all([
    ctx.admin.from('univ_etudiants').select('id', compte).eq('etablissement_id', e),
    ctx.admin.from('univ_etudiants').select('id', compte).eq('etablissement_id', e).is('sexe', null),
    ctx.admin.from('univ_parcours').select('id', compte).eq('etablissement_id', e),
    ctx.admin.from('univ_ue').select('id', compte).eq('etablissement_id', e),
    ctx.admin.from('univ_ec').select('id', compte).eq('etablissement_id', e),
    ctx.admin.from('univ_notes').select('id', compte).eq('etablissement_id', e).eq('annee_scolaire', annee),
    toutLire<{ etudiant_id: string; parcours_id: string }>((de, a) =>
      ctx.admin.from('univ_inscriptions').select('etudiant_id, parcours_id').eq('etablissement_id', e).eq('annee_scolaire', annee).order('id').range(de, a)),
    ctx.admin.from('univ_parcours').select('id, nom').eq('etablissement_id', e).order('nom'),
  ]);
  const erreur = etu.error || sansSexe.error || par.error || ue.error || ec.error || notes.error || ins.erreur || parcours.error;
  if (erreur) return NextResponse.json({ error: messageErreur(typeof erreur === 'string' ? erreur : erreur.message) }, { status: 500 });

  const inscritsDistincts = new Set(ins.data.map((i) => i.etudiant_id));
  const parParcours = new Map<string, number>();
  for (const i of ins.data) parParcours.set(i.parcours_id, (parParcours.get(i.parcours_id) ?? 0) + 1);

  const total = etu.count ?? 0;
  return NextResponse.json({
    annee,
    nb: {
      etudiants: total,
      inscrits: inscritsDistincts.size,
      non_inscrits: Math.max(0, total - inscritsDistincts.size),
      parcours: par.count ?? 0,
      ue: ue.count ?? 0,
      matieres: ec.count ?? 0,
      notes: notes.count ?? 0,
      sans_sexe: sansSexe.count ?? 0,
    },
    parcours: (parcours.data ?? []).map((p) => ({ id: p.id as string, nom: p.nom as string, inscrits: parParcours.get(p.id as string) ?? 0 })),
  });
}
