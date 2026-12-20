import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { ROLES_DIRECTION } from '@/lib/univ-serveur';

export const dynamic = 'force-dynamic';

// Marque un devoir « fait » ou « en cours ».
// Seule la direction de l'école valide (ou annule) le « fait ».
export async function PATCH(req: Request) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const { data: profil } = await supabase.from('profiles').select('role, etablissement_id').eq('id', user.id).single();
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? '');
  const statut = b.statut === 'fait' ? 'fait' : 'en_cours';
  if (!id) return NextResponse.json({ error: 'Ligne manquante.' }, { status: 400 });

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: ligne } = await admin.from('devoirs_suivi').select('id, enseignant_id, etablissement_id').eq('id', id).single();
  if (!ligne) return NextResponse.json({ error: 'Introuvable.' }, { status: 404 });
  const direction = !!profil && ROLES_DIRECTION.includes(String(profil.role)) && profil.etablissement_id === ligne.etablissement_id;
  if (!direction)
    return NextResponse.json({ error: "Seule l'administration peut valider un devoir." }, { status: 403 });

  const { error } = await admin
    .from('devoirs_suivi')
    .update({ statut, fait_le: statut === 'fait' ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
