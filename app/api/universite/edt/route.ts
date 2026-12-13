import { NextResponse } from 'next/server';
import { contexteDirection, messageErreur } from '@/lib/univ-serveur';
import { anneeValide } from '@/lib/univ-import';
import { analyserConflits, valideHeure, type Creneau } from '@/lib/univ-edt';
import { enMinutes } from '@/lib/planning';

export const dynamic = 'force-dynamic';

type Reponse = { data: unknown[] | null; error: { message: string } | null };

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

const erreurEdt = (message: string): string =>
  /univ_edt/i.test(message) && /(does not exist|schema cache|relation)/i.test(message)
    ? "La table des emplois du temps n'existe pas encore : lancez d'abord le script SQL migration_univ_edt."
    : messageErreur(message);

const texte = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const CHAMPS = 'id, parcours_id, annee_scolaire, semestre, jour, heure_debut, heure_fin, ec_id, intitule, enseignant_id, enseignant_nom, salle';

function lireContexte(url: URL) {
  const annee = String(url.searchParams.get('annee') ?? '').trim();
  const semestre = Math.trunc(Number(url.searchParams.get('semestre')));
  return { annee, semestre, ok: anneeValide(annee) && semestre >= 1 && semestre <= 12 };
}

// GET ?annee=&semestre=&parcours_id=  (emploi du temps d'une filière)
// GET ?annee=&semestre=&enseignant=p:<id> ou n:<nom>  (emploi du temps d'un enseignant, toutes filières)
export async function GET(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const url = new URL(req.url);
  const { annee, semestre, ok } = lireContexte(url);
  if (!ok) return NextResponse.json({ error: 'Année (2026-2027) et semestre (1 à 12) attendus.' }, { status: 400 });
  const e = ctx.etablissementId;
  const parcoursId = String(url.searchParams.get('parcours_id') ?? '').trim();
  const enseignant = String(url.searchParams.get('enseignant') ?? '').trim();

  const [par, ens, tous, salles, etab] = await Promise.all([
    ctx.admin.from('univ_parcours').select('id, nom').eq('etablissement_id', e).order('nom'),
    ctx.admin.from('profiles').select('id, nom, prenom, actif').eq('etablissement_id', e).eq('role', 'enseignant').order('nom'),
    toutLire<Creneau>((de, a) => ctx.admin.from('univ_edt').select(CHAMPS).eq('etablissement_id', e).eq('annee_scolaire', annee).eq('semestre', semestre).order('id').range(de, a)),
    ctx.admin.from('planning_salles').select('nom').eq('etablissement_id', e).order('ordre'),
    ctx.admin.from('etablissements').select('nom, ville, adresse, telephone').eq('id', e).maybeSingle(),
  ]);
  const erreur = par.error?.message || tous.erreur;
  if (erreur) return NextResponse.json({ error: erreurEdt(erreur) }, { status: 500 });

  // Matières (EC) du parcours choisi pour ce semestre
  let ecs: { id: string; intitule: string; ue: string }[] = [];
  if (parcoursId) {
    const { data: ues } = await ctx.admin.from('univ_ue').select('id, code, intitule').eq('etablissement_id', e).eq('parcours_id', parcoursId).eq('semestre', semestre);
    const ueList = (ues ?? []) as { id: string; code: string | null; intitule: string }[];
    if (ueList.length) {
      const { data: ec } = await ctx.admin.from('univ_ec').select('id, ue_id, intitule').eq('etablissement_id', e).in('ue_id', ueList.map((u) => u.id)).order('intitule');
      const ueParId = new Map(ueList.map((u) => [u.id, u]));
      ecs = ((ec ?? []) as { id: string; ue_id: string; intitule: string }[]).map((x) => {
        const u = ueParId.get(x.ue_id);
        return { id: x.id, intitule: x.intitule, ue: u ? (u.code ? `${u.code} · ${u.intitule}` : u.intitule) : '' };
      });
    }
  }

  let creneaux = tous.data;
  if (parcoursId) creneaux = creneaux.filter((c) => c.parcours_id === parcoursId);
  else if (enseignant.startsWith('p:')) creneaux = creneaux.filter((c) => c.enseignant_id === enseignant.slice(2));
  else if (enseignant.startsWith('n:')) {
    const n = enseignant.slice(2).toLowerCase();
    creneaux = creneaux.filter((c) => !c.enseignant_id && (c.enseignant_nom ?? '').toLowerCase() === n);
  } else creneaux = [];
  creneaux.sort((a, b) => a.jour - b.jour || enMinutes(a.heure_debut) - enMinutes(b.heure_debut));

  const libres = Array.from(new Set(tous.data.filter((c) => !c.enseignant_id && c.enseignant_nom).map((c) => c.enseignant_nom as string))).sort();
  const nomsSalles = Array.from(new Set([
    ...((salles.data ?? []) as { nom: string }[]).map((s) => s.nom),
    ...tous.data.map((c) => c.salle).filter((s): s is string => !!s),
  ])).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));

  return NextResponse.json({
    annee, semestre,
    etablissement: etab.data ?? { nom: '', ville: null, adresse: null, telephone: null },
    parcours: par.data ?? [],
    enseignants: ((ens.data ?? []) as { id: string; nom: string | null; prenom: string | null; actif: boolean | null }[])
      .filter((x) => x.actif !== false).map((x) => ({ id: x.id, nom: [x.prenom, x.nom].filter(Boolean).join(' ') || 'Sans nom' })),
    enseignants_libres: libres,
    salles: nomsSalles,
    ecs,
    creneaux: creneaux.map((c) => ({ ...c, heure_debut: String(c.heure_debut).slice(0, 5), heure_fin: String(c.heure_fin).slice(0, 5) })),
  });
}

// POST { action: 'ajouter' | 'modifier' | 'supprimer', ... }
export async function POST(req: Request) {
  const ctx = await contexteDirection();
  if ('erreur' in ctx) return ctx.erreur;
  const b = await req.json().catch(() => ({}));
  const e = ctx.etablissementId;

  if (b.action === 'supprimer') {
    const { error } = await ctx.admin.from('univ_edt').delete().eq('id', b.id).eq('etablissement_id', e);
    return error ? NextResponse.json({ error: erreurEdt(error.message) }, { status: 500 }) : NextResponse.json({ ok: true });
  }
  if (b.action !== 'ajouter' && b.action !== 'modifier') return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });

  const annee = texte(b.annee_scolaire, 9);
  const semestre = Math.trunc(Number(b.semestre));
  const jour = Math.trunc(Number(b.jour));
  const debut = texte(b.heure_debut, 5);
  const fin = texte(b.heure_fin, 5);
  if (!anneeValide(annee) || !(semestre >= 1 && semestre <= 12)) return NextResponse.json({ error: 'Année et semestre invalides.' }, { status: 400 });
  if (!(jour >= 1 && jour <= 7)) return NextResponse.json({ error: 'Jour invalide.' }, { status: 400 });
  if (!valideHeure(debut) || !valideHeure(fin) || enMinutes(fin) <= enMinutes(debut))
    return NextResponse.json({ error: "Heures invalides : la fin doit être après le début (format HH:MM)." }, { status: 400 });

  const { data: par } = await ctx.admin.from('univ_parcours').select('id, nom').eq('id', b.parcours_id).eq('etablissement_id', e).maybeSingle();
  if (!par) return NextResponse.json({ error: 'Filière introuvable.' }, { status: 404 });

  // Matière : soit une matière de la filière, soit un intitulé libre
  let ecId: string | null = null;
  let intitule = texte(b.intitule, 120);
  if (b.ec_id) {
    const { data: ec } = await ctx.admin.from('univ_ec').select('id, intitule, ue_id').eq('id', b.ec_id).eq('etablissement_id', e).maybeSingle();
    const { data: ue } = ec ? await ctx.admin.from('univ_ue').select('parcours_id, semestre').eq('id', ec.ue_id).maybeSingle() : { data: null };
    if (!ec || !ue || ue.parcours_id !== par.id) return NextResponse.json({ error: "Cette matière n'appartient pas à la filière." }, { status: 400 });
    if (ue.semestre !== semestre) return NextResponse.json({ error: `Cette matière est au semestre ${ue.semestre}, pas au semestre ${semestre}.` }, { status: 400 });
    ecId = ec.id as string;
    intitule = ec.intitule as string;
  }
  if (!intitule) return NextResponse.json({ error: 'Choisissez une matière ou saisissez un intitulé.' }, { status: 400 });

  // Enseignant (facultatif) : compte de l'école, ou nom libre (vacataire sans compte)
  let enseignantId: string | null = null;
  let enseignantNom: string | null = null;
  if (b.enseignant_id) {
    const { data: ens } = await ctx.admin.from('profiles').select('id').eq('id', b.enseignant_id).eq('etablissement_id', e).eq('role', 'enseignant').maybeSingle();
    if (!ens) return NextResponse.json({ error: 'Enseignant introuvable.' }, { status: 404 });
    enseignantId = ens.id as string;
  } else {
    enseignantNom = texte(b.enseignant_nom, 80) || null;
  }
  const salle = texte(b.salle, 40) || null;

  const nouveau = { parcours_id: par.id as string, annee_scolaire: annee, semestre, jour, heure_debut: debut, heure_fin: fin, ec_id: ecId, intitule, enseignant_id: enseignantId, enseignant_nom: enseignantNom, salle };

  const [{ data: parcoursTous }, existants] = await Promise.all([
    ctx.admin.from('univ_parcours').select('id, nom').eq('etablissement_id', e),
    toutLire<Creneau>((de, a) => ctx.admin.from('univ_edt').select(CHAMPS).eq('etablissement_id', e).eq('annee_scolaire', annee).eq('semestre', semestre).eq('jour', jour).order('id').range(de, a)),
  ]);
  if (existants.erreur) return NextResponse.json({ error: erreurEdt(existants.erreur) }, { status: 500 });
  const noms = new Map(((parcoursTous ?? []) as { id: string; nom: string }[]).map((p) => [p.id, p.nom]));
  const { bloquants, avertissements } = analyserConflits({ ...nouveau, id: b.action === 'modifier' ? String(b.id) : undefined }, existants.data, noms);
  if (bloquants.length) return NextResponse.json({ error: bloquants.join(' ') }, { status: 409 });

  if (b.action === 'modifier') {
    const { error } = await ctx.admin.from('univ_edt').update(nouveau).eq('id', b.id).eq('etablissement_id', e);
    if (error) return NextResponse.json({ error: erreurEdt(error.message) }, { status: 500 });
  } else {
    const { error } = await ctx.admin.from('univ_edt').insert({ etablissement_id: e, ...nouveau });
    if (error) return NextResponse.json({ error: erreurEdt(error.message) }, { status: 500 });
  }
  return NextResponse.json({ ok: true, avertissements });
}
