import { NextResponse } from 'next/server';
import { contexteDirection, messageErreur } from '@/lib/univ-serveur';
import { anneeValide, lireSexe } from '@/lib/univ-import';

export const dynamic = 'force-dynamic';

const texte = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);

// Liste des étudiants avec leurs inscriptions (parcours + année) et la liste des parcours.
export async function GET() {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const e = ctx.etablissementId;
  const [et, ins, par] = await Promise.all([
    ctx.admin.from('univ_etudiants')
      .select('id, matricule, nom, prenoms, sexe, date_naissance, lieu_naissance')
      .eq('etablissement_id', e).order('nom').order('prenoms'),
    ctx.admin.from('univ_inscriptions').select('id, etudiant_id, parcours_id, annee_scolaire').eq('etablissement_id', e),
    ctx.admin.from('univ_parcours').select('id, nom').eq('etablissement_id', e).order('nom'),
  ]);
  const err = et.error || ins.error || par.error;
  if (err) return NextResponse.json({ error: messageErreur(err.message) }, { status: 500 });
  return NextResponse.json({ etudiants: et.data ?? [], inscriptions: ins.data ?? [], parcours: par.data ?? [] });
}

// Actions : ajouter (avec inscription facultative), modifier (sexe), inscrire, desinscrire, supprimer
export async function POST(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const b = await req.json().catch(() => ({}));
  const e = ctx.etablissementId;
  const fin = (error: { message: string } | null) =>
    error ? NextResponse.json({ error: messageErreur(error.message) }, { status: 500 }) : NextResponse.json({ ok: true });

  if (b.action === 'supprimer') {
    const { error } = await ctx.admin.from('univ_etudiants').delete().eq('id', b.id).eq('etablissement_id', e);
    return fin(error);
  }

  if (b.action === 'modifier') {
    const sexe = lireSexe(b.sexe);
    if (sexe === null) return NextResponse.json({ error: 'Sexe attendu : M ou F.' }, { status: 400 });
    const { error } = await ctx.admin.from('univ_etudiants').update({ sexe: sexe || null }).eq('id', b.id).eq('etablissement_id', e);
    return fin(error);
  }

  if (b.action === 'inscrire') {
    const annee = texte(b.annee_scolaire, 9);
    if (!anneeValide(annee)) return NextResponse.json({ error: 'Année attendue au format 2026-2027.' }, { status: 400 });
    const [{ data: etu }, { data: par }] = await Promise.all([
      ctx.admin.from('univ_etudiants').select('id').eq('id', b.etudiant_id).eq('etablissement_id', e).maybeSingle(),
      ctx.admin.from('univ_parcours').select('id').eq('id', b.parcours_id).eq('etablissement_id', e).maybeSingle(),
    ]);
    if (!etu || !par) return NextResponse.json({ error: 'Étudiant ou parcours introuvable.' }, { status: 404 });
    const { error } = await ctx.admin.from('univ_inscriptions').upsert(
      { etablissement_id: e, etudiant_id: etu.id, parcours_id: par.id, annee_scolaire: annee },
      { onConflict: 'etudiant_id,parcours_id,annee_scolaire', ignoreDuplicates: true },
    );
    return fin(error);
  }

  if (b.action === 'desinscrire') {
    const { error } = await ctx.admin.from('univ_inscriptions').delete().eq('id', b.id).eq('etablissement_id', e);
    return fin(error);
  }

  // ajouter
  const nom = texte(b.nom);
  if (!nom) return NextResponse.json({ error: "Le nom de l'étudiant est obligatoire." }, { status: 400 });
  const sexe = lireSexe(b.sexe);
  if (sexe === null) return NextResponse.json({ error: 'Sexe attendu : M ou F.' }, { status: 400 });
  const naissance = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date_naissance ?? '')) ? String(b.date_naissance) : null;

  const parcoursId = texte(b.parcours_id, 60);
  const annee = texte(b.annee_scolaire, 9);
  let parcoursOk: string | null = null;
  if (parcoursId || annee) {
    if (!parcoursId || !anneeValide(annee))
      return NextResponse.json({ error: 'Pour inscrire, choisissez un parcours et une année au format 2026-2027.' }, { status: 400 });
    const { data: par } = await ctx.admin.from('univ_parcours').select('id').eq('id', parcoursId).eq('etablissement_id', e).maybeSingle();
    if (!par) return NextResponse.json({ error: 'Parcours introuvable.' }, { status: 404 });
    parcoursOk = par.id as string;
  }

  const { data: cree, error } = await ctx.admin.from('univ_etudiants').insert({
    etablissement_id: e, nom, prenoms: texte(b.prenoms), sexe: sexe || null,
    matricule: texte(b.matricule, 30) || null, date_naissance: naissance, lieu_naissance: texte(b.lieu_naissance) || null,
  }).select('id').single();
  if (error) return fin(error);
  if (parcoursOk && cree) {
    const { error: e2 } = await ctx.admin.from('univ_inscriptions').insert({
      etablissement_id: e, etudiant_id: cree.id, parcours_id: parcoursOk, annee_scolaire: annee,
    });
    return fin(e2);
  }
  return NextResponse.json({ ok: true });
}
