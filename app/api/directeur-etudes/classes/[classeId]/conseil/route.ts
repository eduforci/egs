import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(req: Request, { params }: { params: { classeId: string } }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })

  const trimestre = Number(new URL(req.url).searchParams.get('trimestre') || '1')
  if (![1, 2, 3].includes(trimestre)) {
    return NextResponse.json({ error: 'Trimestre invalide' }, { status: 400 })
  }

  const { data: classe } = await supabase
    .from('classes')
    .select('annee_scolaire')
    .eq('id', params.classeId)
    .single()
  if (!classe) return NextResponse.json({ error: 'Classe introuvable ou accès refusé' }, { status: 404 })

  const { data, error } = await supabase.rpc('pv_conseil_classe', {
    p_classe_id: params.classeId,
    p_trimestre: trimestre,
    p_annee: classe.annee_scolaire,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 403 })

  return NextResponse.json(data)
}
