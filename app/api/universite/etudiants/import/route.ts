import { NextResponse } from 'next/server';
import { contexteDirection, messageErreur } from '@/lib/univ-serveur';
import { LIMITE_IMPORT, analyserLigne, anneeValide, cleIdentite } from '@/lib/univ-import';

export const dynamic = 'force-dynamic';

// POST { lignes: [{ matricule, nom, prenoms, sexe, date_naissance, lieu_naissance }], parcours_id?, annee_scolaire? }
// Les lignes sont recontrôlées ici. Un étudiant déjà présent (même matricule, ou même nom + prénoms + date) n'est pas recréé.
// Si un parcours et une année sont fournis, tous les étudiants de la liste (nouveaux ou déjà présents) y sont inscrits.
export async function POST(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const body = await req.json().catch(() => ({}));
  const brutes: Record<string, unknown>[] = Array.isArray(body?.lignes) ? body.lignes : [];
  if (brutes.length === 0) return NextResponse.json({ error: 'Aucune ligne à importer.' }, { status: 400 });
  if (brutes.length > LIMITE_IMPORT)
    return NextResponse.json({ error: `Maximum ${LIMITE_IMPORT} étudiants par import. Découpez le fichier.` }, { status: 400 });

  const e = ctx.etablissementId;

  // Inscription facultative : parcours + année
  const parcoursId = String(body?.parcours_id ?? '').trim();
  const annee = String(body?.annee_scolaire ?? '').trim();
  let inscrire = false;
  if (parcoursId || annee) {
    if (!parcoursId || !anneeValide(annee))
      return NextResponse.json({ error: 'Pour inscrire, choisissez un parcours et une année au format 2026-2027.' }, { status: 400 });
    const { data: par } = await ctx.admin.from('univ_parcours').select('id').eq('id', parcoursId).eq('etablissement_id', e).maybeSingle();
    if (!par) return NextResponse.json({ error: 'Parcours introuvable.' }, { status: 404 });
    inscrire = true;
  }

  const { data: existants, error: errLecture } = await ctx.admin.from('univ_etudiants')
    .select('id, matricule, nom, prenoms, date_naissance').eq('etablissement_id', e);
  if (errLecture) return NextResponse.json({ error: messageErreur(errLecture.message) }, { status: 500 });

  const idParMatricule = new Map<string, string>();
  const idParIdentite = new Map<string, string>();
  for (const x of existants ?? []) {
    if (x.matricule) idParMatricule.set(String(x.matricule).toLowerCase(), x.id as string);
    idParIdentite.set(cleIdentite(String(x.nom ?? ''), String(x.prenoms ?? ''), String(x.date_naissance ?? '')), x.id as string);
  }

  const ignores: { ligne: number; nom: string; raison: string }[] = [];
  const aAjouter: Record<string, unknown>[] = [];
  const dejaPresents: string[] = []; // identifiants d'étudiants existants à inscrire
  const vusDansLeLot = new Set<string>();
  brutes.forEach((b, i) => {
    const l = analyserLigne(b as never, i + 1);
    const nomAffiche = `${l.nom} ${l.prenoms}`.trim() || '(sans nom)';
    if (l.erreur) { ignores.push({ ligne: l.ligne, nom: nomAffiche, raison: l.erreur }); return; }
    const mat = l.matricule.toLowerCase();
    const ident = cleIdentite(l.nom, l.prenoms, l.date_naissance);
    const idExistant = (mat && idParMatricule.get(mat)) || idParIdentite.get(ident);
    if (idExistant) {
      if (inscrire) dejaPresents.push(idExistant);
      else ignores.push({ ligne: l.ligne, nom: nomAffiche, raison: 'Étudiant déjà enregistré.' });
      return;
    }
    const cleLot = mat || ident;
    if (vusDansLeLot.has(cleLot)) { ignores.push({ ligne: l.ligne, nom: nomAffiche, raison: 'Doublon dans la liste.' }); return; }
    vusDansLeLot.add(cleLot);
    aAjouter.push({
      etablissement_id: e, matricule: l.matricule || null, nom: l.nom, prenoms: l.prenoms, sexe: l.sexe || null,
      date_naissance: l.date_naissance || null, lieu_naissance: l.lieu_naissance || null,
    });
  });

  let nbAjoutes = 0;
  const idsAInscrire: string[] = [...dejaPresents];
  for (let i = 0; i < aAjouter.length; i += 200) {
    const lot = aAjouter.slice(i, i + 200);
    const { data, error } = await ctx.admin.from('univ_etudiants').insert(lot).select('id');
    if (error) {
      return NextResponse.json({ error: messageErreur(error.message), nbAjoutes, ignores }, { status: 500 });
    }
    nbAjoutes += lot.length;
    for (const x of data ?? []) idsAInscrire.push(x.id as string);
  }

  let nbInscrits = 0;
  if (inscrire && idsAInscrire.length) {
    const uniques = Array.from(new Set(idsAInscrire));
    for (let i = 0; i < uniques.length; i += 200) {
      const lot = uniques.slice(i, i + 200).map((id) => ({ etablissement_id: e, etudiant_id: id, parcours_id: parcoursId, annee_scolaire: annee }));
      const { error } = await ctx.admin.from('univ_inscriptions').upsert(lot, { onConflict: 'etudiant_id,parcours_id,annee_scolaire', ignoreDuplicates: true });
      if (error) return NextResponse.json({ error: messageErreur(error.message), nbAjoutes, ignores }, { status: 500 });
      nbInscrits += lot.length;
    }
  }
  return NextResponse.json({ ok: true, nbAjoutes, nbInscrits, ignores });
}
