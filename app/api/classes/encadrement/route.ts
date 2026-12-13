import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const ROLES = ['administration', 'chef', 'directeur', 'directeur_etudes', 'super_admin'];
const CHAMPS = ['ace_niveau', 'assistant_social', 'inspecteur_orientation', 'inspecteur_education', 'educateur', 'delegue', 'lieu'];

async function contexte(classeId: string) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { erreur: 'Non authentifié.', statut: 401 } as const;
  const { data: profil } = await supabase.from('profiles').select('role, etablissement_id').eq('id', user.id).single();
  if (!profil || !ROLES.includes(String(profil.role)) || !profil.etablissement_id)
    return { erreur: "Accès réservé à la direction de l'école.", statut: 403 } as const;
  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: classe } = await admin.from('classes').select('etablissement_id').eq('id', classeId).single();
  if (!classe || classe.etablissement_id !== profil.etablissement_id) return { erreur: 'Classe introuvable.', statut: 404 } as const;
  return { admin } as const;
}

// Encadrement d'une classe, affiché sous l'emploi du temps.
export async function GET(req: Request) {
  const classeId = new URL(req.url).searchParams.get('classeId') || '';
  const c = await contexte(classeId);
  if ('erreur' in c) return NextResponse.json({ error: c.erreur }, { status: c.statut });
  const { data, error } = await c.admin.from('classes').select('encadrement').eq('id', classeId).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ encadrement: data?.encadrement ?? {} });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const classeId = typeof b.classeId === 'string' ? b.classeId : '';
  const c = await contexte(classeId);
  if ('erreur' in c) return NextResponse.json({ error: c.erreur }, { status: c.statut });
  const encadrement = Object.fromEntries(CHAMPS.map((k) => [k, String(b.encadrement?.[k] ?? '').trim().slice(0, 120)]));
  const { error } = await c.admin.from('classes').update({ encadrement }).eq('id', classeId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, encadrement });
}
