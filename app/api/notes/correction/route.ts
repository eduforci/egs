import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const ROLES = ['administration', 'chef', 'directeur', 'directeur_etudes', 'super_admin'];
const TITRE = 'Note modifiée par la direction';

async function contexte() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profil } = await supabase
    .from('profiles').select('role, etablissement_id, nom, prenom').eq('id', user.id).single();
  if (!profil) return null;
  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return { user, profil, admin };
}

const echec = (m: string, s: number) => NextResponse.json({ error: m }, { status: s });

// Enseignant : ses notifications non lues.
export async function GET() {
  const c = await contexte();
  if (!c) return echec('Non authentifié.', 401);
  const { data, error } = await c.admin
    .from('notifications')
    .select('id, titre, contenu, created_at')
    .eq('destinataire_id', c.user.id)
    .eq('titre', TITRE)
    .eq('lu', false)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) return echec(error.message, 500);
  return NextResponse.json({ notifications: data ?? [] });
}

// Enseignant : marque ses notifications comme lues.
export async function PATCH(req: Request) {
  const c = await contexte();
  if (!c) return echec('Non authentifié.', 401);
  const b = await req.json().catch(() => ({}));
  const ids = Array.isArray(b.ids) ? b.ids : [];
  const { error } = await c.admin.from('notifications').update({ lu: true }).eq('destinataire_id', c.user.id).in('id', ids);
  if (error) return echec(error.message, 500);
  return NextResponse.json({ ok: true });
}

// Direction : modifie une note et prévient l'enseignant.
export async function POST(req: Request) {
  const c = await contexte();
  if (!c) return echec('Non authentifié.', 401);
  const { user, profil, admin } = c;
  if (!ROLES.includes(String(profil.role)) || !profil.etablissement_id)
    return echec("Accès réservé à la direction de l'école.", 403);

  const b = await req.json().catch(() => ({}));
  const { data: note } = await admin
    .from('notes')
    .select('id, eleve_id, classe_id, matiere_id, enseignant_id, type, valeur, bareme_max, trimestre, annee_scolaire')
    .eq('id', String(b.noteId ?? ''))
    .maybeSingle();
  if (!note) return echec('Note introuvable. Actualisez la page.', 404);

  const { data: classe } = await admin.from('classes').select('nom, etablissement_id').eq('id', note.classe_id).single();
  if (!classe || classe.etablissement_id !== profil.etablissement_id) return echec('Accès refusé.', 403);

  const bareme = Number(note.bareme_max) || 20;
  const texte = String(b.valeur ?? '').trim().replace(',', '.');
  const valeur = Number(texte);
  if (!texte || !Number.isFinite(valeur) || valeur < 0 || valeur > bareme)
    return echec(`La note doit être un nombre entre 0 et ${bareme}.`, 400);

  const { data: cloture } = await admin
    .from('clotures_classes').select('id')
    .eq('classe_id', note.classe_id).eq('trimestre', note.trimestre).eq('annee_scolaire', note.annee_scolaire)
    .limit(1);
  if (cloture && cloture.length > 0) return echec('Cette période est clôturée pour cette classe.', 409);

  const ancienne = Number(note.valeur);
  if (ancienne === valeur) return NextResponse.json({ ok: true, inchangee: true });

  const { error } = await admin.from('notes').update({ valeur }).eq('id', note.id);
  if (error) return echec(error.message, 500);

  await admin.from('notes_historique').insert({
    eleve_id: note.eleve_id,
    matiere_id: note.matiere_id,
    classe_id: note.classe_id,
    trimestre: Number(note.trimestre),
    annee_scolaire: note.annee_scolaire,
    type: note.type,
    ancienne_valeur: ancienne,
    nouvelle_valeur: valeur,
    modifie_par: user.id,
  });

  // Enseignant(s) à prévenir : celui affecté à la matière dans la classe, et l'auteur de la note.
  const [{ data: eleve }, { data: matiere }, { data: affectes }] = await Promise.all([
    admin.from('profiles').select('nom, prenom').eq('id', note.eleve_id).maybeSingle(),
    admin.from('matieres').select('nom').eq('id', note.matiere_id).maybeSingle(),
    admin.from('affectations_enseignant').select('enseignant_id').eq('classe_id', note.classe_id).eq('matiere_id', note.matiere_id),
  ]);
  const ids = Array.from(new Set(
    [...(affectes ?? []).map((a: any) => a.enseignant_id), note.enseignant_id].filter((id) => id && id !== user.id)
  ));
  const { data: enseignants } = ids.length
    ? await admin.from('profiles').select('id').in('id', ids).eq('role', 'enseignant')
    : { data: [] as any[] };

  const contenu = `${classe.nom} — ${matiere?.nom ?? ''} : la note de ${eleve?.nom ?? ''} ${eleve?.prenom ?? ''} `
    + `est passée de ${ancienne} à ${valeur} sur ${bareme} (modifiée par ${profil.prenom ?? ''} ${profil.nom ?? ''}).`;

  let prevenu = false;
  if (enseignants && enseignants.length > 0) {
    const { error: errNotif } = await admin.from('notifications').insert(
      enseignants.map((e: any) => ({
        etablissement_id: profil.etablissement_id,
        destinataire_role: 'enseignant',
        destinataire_id: e.id,
        titre: TITRE,
        contenu,
        lu: false,
      }))
    );
    prevenu = !errNotif;
  }
  return NextResponse.json({ ok: true, prevenu });
}
