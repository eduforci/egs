import { NextRequest, NextResponse } from 'next/server'
import ExcelJS from 'exceljs'
// ⚠️ Adaptez cet import à votre projet (client Supabase côté serveur)
import { createClient } from '@/lib/supabase/server'
import { headers, toRow, getNbPeriodes, type LigneBilan } from '@/lib/bilan-annuel'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const classeId = req.nextUrl.searchParams.get('classe')
  const matiereId = req.nextUrl.searchParams.get('matiere') || null
  if (!classeId) {
    return NextResponse.json({ error: 'Classe manquante' }, { status: 400 })
  }

  const supabase = await createClient()

  const { data, error } = await supabase.rpc('bilan_annuel', {
    p_classe_id: classeId,
    p_matiere_id: matiereId,
  })
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 403 })
  }

  const nb = await getNbPeriodes(supabase)

  const { data: classe } = await supabase
    .from('classes').select('nom').eq('id', classeId).single()
  let matiereNom = 'Moyenne Gle'
  if (matiereId) {
    const { data: m } = await supabase
      .from('matieres').select('nom').eq('id', matiereId).single()
    matiereNom = m?.nom ?? matiereNom
  }

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Bilan annuel')

  ws.addRow([`Bilan annuel : ${matiereNom}`]).font = { bold: true, size: 14 }
  ws.addRow([`Classe : ${classe?.nom ?? ''}`])
  ws.addRow([])

  const head = ws.addRow(headers(nb))
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF032855' } }

  ;(data as LigneBilan[]).forEach((l, i) => ws.addRow(toRow(l, i, nb)))

  ws.columns.forEach((c, i) => { c.width = i === 2 ? 34 : i === 1 ? 14 : 9 })

  const buffer = await wb.xlsx.writeBuffer()
  const fichier = `bilan-annuel-${classe?.nom ?? 'classe'}-${matiereNom}.xlsx`
    .replace(/\s+/g, '_')

  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fichier}"`,
    },
  })
}
