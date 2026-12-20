import { NextResponse } from 'next/server';
import { contexteDirection } from '@/lib/univ-serveur';
import { normaliserNb } from '@/lib/periodes';

export const dynamic = 'force-dynamic';

const nomPersonne = (p: any) => (p ? `${p.prenom ?? ''} ${p.nom ?? ''}`.trim() : '—');

function erreurTables(msg: string) {
  return /devoirs_/i.test(msg) && /(does not exist|schema cache|relation)/i.test(msg)
    ? "Les tables des devoirs n'existent pas encore : lancez d'abord le script SQL « devoirs-niveau.sql » dans Supabase."
    : msg;
}

// Liste des devoirs de l'école avec le suivi par enseignant + listes pour le formulaire
export async function GET() {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const { admin, etablissementId } = ctx;

  const [{ data: etab }, { data: param }, { data: matieres }] = await Promise.all([
    admin.from('etablissements').select('annee_scolaire_active').eq('id', etablissementId).single(),
    admin.from('parametres_pedagogiques').select('nb_trimestres').eq('etablissement_id', etablissementId).maybeSingle(),
    admin.from('matieres').select('id, nom').eq('etablissement_id', etablissementId).order('nom'),
  ]);
  const annee = etab?.annee_scolaire_active as string | undefined;
  let rq = admin.from('classes').select('niveau').eq('etablissement_id', etablissementId);
  if (annee) rq = rq.eq('annee_scolaire', annee);
  const { data: classes } = await rq;
  const niveaux = Array.from(new Set((classes ?? []).map((c: any) => c.niveau).filter(Boolean))).sort() as string[];

  const { data: devoirs, error } = await admin
    .from('devoirs_niveau')
    .select('id, niveau, matiere_id, trimestre, titre, date_devoir, consigne, created_at')
    .eq('etablissement_id', etablissementId)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: erreurTables(error.message) }, { status: 500 });

  const ids = (devoirs ?? []).map((d: any) => d.id);
  let suivis: any[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    const { data } = await admin
      .from('devoirs_suivi')
      .select('id, devoir_id, enseignant_id, classe_id, matiere_id, statut, fait_le')
      .in('devoir_id', ids.slice(i, i + 40));
    suivis.push(...(data ?? []));
  }
  const ensIds = Array.from(new Set(suivis.map((s) => s.enseignant_id)));
  const clIds = Array.from(new Set(suivis.map((s) => s.classe_id)));
  const profils: Record<string, string> = {};
  const nomsClasses: Record<string, string> = {};
  for (let i = 0; i < ensIds.length; i += 40) {
    const { data } = await admin.from('profiles').select('id, nom, prenom').in('id', ensIds.slice(i, i + 40));
    (data ?? []).forEach((p: any) => (profils[p.id] = nomPersonne(p)));
  }
  for (let i = 0; i < clIds.length; i += 40) {
    const { data } = await admin.from('classes').select('id, nom').in('id', clIds.slice(i, i + 40));
    (data ?? []).forEach((c: any) => (nomsClasses[c.id] = c.nom));
  }
  const nomMat: Record<string, string> = {};
  (matieres ?? []).forEach((m: any) => (nomMat[m.id] = m.nom));

  const sortie = (devoirs ?? []).map((d: any) => ({
    ...d,
    matiere_nom: d.matiere_id ? nomMat[d.matiere_id] ?? '—' : 'Toutes les matières',
    suivi: suivis
      .filter((s) => s.devoir_id === d.id)
      .map((s) => ({
        id: s.id,
        enseignant: profils[s.enseignant_id] ?? '—',
        classe: nomsClasses[s.classe_id] ?? '—',
        matiere: s.matiere_id ? nomMat[s.matiere_id] ?? '—' : '—',
        statut: s.statut,
        fait_le: s.fait_le,
      }))
      .sort((a: any, b: any) => a.classe.localeCompare(b.classe) || a.enseignant.localeCompare(b.enseignant)),
  }));

  return NextResponse.json({ devoirs: sortie, niveaux, matieres: matieres ?? [], nb: normaliserNb(param?.nb_trimestres) });
}

// Programme un devoir de niveau et l'envoie dans l'espace de chaque enseignant concerné
export async function POST(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const { admin, etablissementId } = ctx;
  const b = await req.json().catch(() => ({}));
  const niveau = String(b.niveau ?? '').trim();
  const titre = String(b.titre ?? '').trim();
  const trimestre = Number(b.trimestre) || 1;
  const matiereId = b.matiere_id ? String(b.matiere_id) : null;
  if (!niveau) return NextResponse.json({ error: 'Choisissez le niveau.' }, { status: 400 });
  if (!titre) return NextResponse.json({ error: 'Donnez un titre au devoir.' }, { status: 400 });

  const { data: etab } = await admin.from('etablissements').select('annee_scolaire_active').eq('id', etablissementId).single();
  let cq = admin.from('classes').select('id').eq('etablissement_id', etablissementId).eq('niveau', niveau);
  if (etab?.annee_scolaire_active) cq = cq.eq('annee_scolaire', etab.annee_scolaire_active);
  const { data: classes } = await cq;
  const classeIds = (classes ?? []).map((c: any) => c.id);
  if (!classeIds.length) return NextResponse.json({ error: `Aucune classe pour le niveau ${niveau}.` }, { status: 400 });

  let aq = admin.from('affectations_enseignant').select('enseignant_id, matiere_id, classe_id').in('classe_id', classeIds);
  if (matiereId) aq = aq.eq('matiere_id', matiereId);
  const { data: affs } = await aq;
  if (!affs?.length)
    return NextResponse.json(
      { error: "Aucun enseignant n'est affecté à ce niveau pour cette matière. Vérifiez les affectations des enseignants." },
      { status: 400 }
    );

  const { data: devoir, error } = await admin
    .from('devoirs_niveau')
    .insert({
      etablissement_id: etablissementId,
      niveau,
      matiere_id: matiereId,
      trimestre,
      titre,
      date_devoir: b.date_devoir || null,
      consigne: String(b.consigne ?? '').trim() || null,
    })
    .select('id')
    .single();
  if (error || !devoir) return NextResponse.json({ error: erreurTables(error?.message ?? 'Erreur.') }, { status: 500 });

  const lignes = affs.map((a: any) => ({
    devoir_id: devoir.id,
    etablissement_id: etablissementId,
    enseignant_id: a.enseignant_id,
    classe_id: a.classe_id,
    matiere_id: a.matiere_id,
    statut: 'en_cours',
  }));
  const { error: e2 } = await admin.from('devoirs_suivi').insert(lignes);
  if (e2) {
    await admin.from('devoirs_niveau').delete().eq('id', devoir.id);
    return NextResponse.json({ error: erreurTables(e2.message) }, { status: 500 });
  }
  const nbEns = new Set(affs.map((a: any) => a.enseignant_id)).size;
  return NextResponse.json({ ok: true, envoyes: lignes.length, enseignants: nbEns });
}

export async function DELETE(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const { id } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: 'Devoir manquant.' }, { status: 400 });
  const { error } = await ctx.admin.from('devoirs_niveau').delete().eq('id', id).eq('etablissement_id', ctx.etablissementId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
