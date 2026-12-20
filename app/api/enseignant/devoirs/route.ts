import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { normaliserNb } from '@/lib/periodes';

export const dynamic = 'force-dynamic';

// Les devoirs de niveau envoyés à l'enseignant connecté
export async function GET() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const { data: profil } = await supabase.from('profiles').select('etablissement_id').eq('id', user.id).single();

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: suivis, error } = await admin
    .from('devoirs_suivi')
    .select('id, devoir_id, classe_id, matiere_id, statut, fait_le')
    .eq('enseignant_id', user.id);
  if (error)
    return NextResponse.json({ error: /devoirs_/i.test(error.message) ? "L'espace devoirs n'est pas encore activé par l'administration." : error.message }, { status: 500 });

  const dIds = Array.from(new Set((suivis ?? []).map((s: any) => s.devoir_id)));
  const cIds = Array.from(new Set((suivis ?? []).map((s: any) => s.classe_id)));
  const mIds = Array.from(new Set((suivis ?? []).map((s: any) => s.matiere_id).filter(Boolean)));
  const [d, c, m, p] = await Promise.all([
    dIds.length ? admin.from('devoirs_niveau').select('id, niveau, trimestre, titre, date_devoir, consigne').in('id', dIds) : { data: [] },
    cIds.length ? admin.from('classes').select('id, nom').in('id', cIds) : { data: [] },
    mIds.length ? admin.from('matieres').select('id, nom').in('id', mIds) : { data: [] },
    profil?.etablissement_id
      ? admin.from('parametres_pedagogiques').select('nb_trimestres').eq('etablissement_id', profil.etablissement_id).maybeSingle()
      : { data: null },
  ]);
  const dm: Record<string, any> = {}, cm: Record<string, string> = {}, mm: Record<string, string> = {};
  (d.data ?? []).forEach((x: any) => (dm[x.id] = x));
  (c.data ?? []).forEach((x: any) => (cm[x.id] = x.nom));
  (m.data ?? []).forEach((x: any) => (mm[x.id] = x.nom));

  const liste = (suivis ?? [])
    .filter((s: any) => dm[s.devoir_id])
    .map((s: any) => ({
      id: s.id,
      statut: s.statut,
      fait_le: s.fait_le,
      classe: cm[s.classe_id] ?? '—',
      matiere: s.matiere_id ? mm[s.matiere_id] ?? '—' : '—',
      ...dm[s.devoir_id],
    }));
  return NextResponse.json({ devoirs: liste, nb: normaliserNb((p as any).data?.nb_trimestres) });
}
