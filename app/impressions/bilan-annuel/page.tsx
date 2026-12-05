'use client'

import { useEffect, useState } from 'react'
// ⚠️ Adaptez cet import à votre projet (client Supabase côté navigateur)
import { createClient } from '@/lib/supabase/client'
import { headers, toRow, colonnesMoy, getNbPeriodes, type LigneBilan } from '@/lib/bilan-annuel'
import { exportBilanPdf } from '@/lib/bilan-annuel-pdf'

type Option = { id: string; nom: string }

export default function BilanAnnuelPage() {
  const supabase = createClient()

  const [classes, setClasses] = useState<Option[]>([])
  const [matieres, setMatieres] = useState<Option[]>([])
  const [classeId, setClasseId] = useState('')
  const [matiereId, setMatiereId] = useState('') // '' = Moyenne Gle
  const [lignes, setLignes] = useState<LigneBilan[] | null>(null)
  const [titre, setTitre] = useState('')
  const [loading, setLoading] = useState(false)
  const [erreur, setErreur] = useState('')
  const [nb, setNb] = useState(3) // 3 trimestres ou 2 semestres
  // Enseignant : seulement ses classes et ses matières (toutes celles d'une classe dont il est professeur principal)
  const [restreint, setRestreint] = useState(false)
  const [acces, setAcces] = useState<{ classe_id: string; classe_nom: string; matiere_id: string | null; matiere_nom: string | null; pp: boolean }[]>([])

  useEffect(() => {
    getNbPeriodes(supabase).then((n) => setNb(Number(n) === 2 ? 2 : 3)).catch(() => setNb(3))
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profil } = await supabase.from('profiles').select('role').eq('id', user?.id).single()
      if (profil?.role === 'enseignant') {
        setRestreint(true)
        const { data } = await supabase.rpc('bilan_annuel_acces')
        const lignesAcces = (data ?? []) as typeof acces
        setAcces(lignesAcces)
        const vues = new Map<string, Option>()
        lignesAcces.forEach((a) => vues.set(a.classe_id, { id: a.classe_id, nom: a.classe_nom }))
        setClasses(Array.from(vues.values()))
      } else {
        const { data: cl } = await supabase.from('classes').select('id, nom').order('nom')
        setClasses(cl ?? [])
        const { data: ma } = await supabase.from('matieres').select('id, nom').order('nom')
        setMatieres(ma ?? [])
      }
    })()
  }, [])

  // Pour un enseignant : matières autorisées dans la classe choisie, et droit à la moyenne générale (PP)
  const accesClasse = acces.filter((a) => a.classe_id === classeId)
  const estPP = !restreint || accesClasse.some((a) => a.pp)
  const matieresClasse: Option[] = restreint
    ? accesClasse.filter((a) => a.matiere_id).map((a) => ({ id: a.matiere_id as string, nom: a.matiere_nom ?? '' }))
    : matieres

  function changerClasse(id: string) {
    setClasseId(id)
    setLignes(null)
    if (restreint) {
      const lignesClasse = acces.filter((a) => a.classe_id === id)
      const pp = lignesClasse.some((a) => a.pp)
      const premiere = lignesClasse.find((a) => a.matiere_id)?.matiere_id ?? ''
      setMatiereId(pp ? '' : premiere)
    } else {
      setMatiereId('')
    }
  }

  async function afficher() {
    if (!classeId) return
    setLoading(true)
    setErreur('')
    const { data, error } = await supabase.rpc('bilan_annuel', {
      p_classe_id: classeId,
      p_matiere_id: matiereId || null,
    })
    setLoading(false)
    if (error) {
      setErreur(error.message)
      setLignes(null)
      return
    }
    setLignes(Array.isArray(data) ? (data as LigneBilan[]) : [])
    setTitre(
      matiereId
        ? matieresClasse.find((m) => m.id === matiereId)?.nom ?? ''
        : 'Moyenne Gle'
    )
  }

  const nomClasse = classes.find((c) => c.id === classeId)?.nom ?? ''
  const excelUrl =
    `/api/bilan-annuel/excel?classe=${classeId}` +
    (matiereId ? `&matiere=${matiereId}` : '')

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-2xl font-bold text-[#032855]">
        Bilan annuel par matière
      </h1>

      <div className="space-y-3 rounded-xl border bg-white p-4">
        <label className="block text-sm font-semibold uppercase text-[#032855]">
          Classe
          <select
            value={classeId}
            onChange={(e) => changerClasse(e.target.value)}
            className="mt-1 w-full rounded-lg border p-2 font-normal normal-case"
          >
            <option value="">— Choisir —</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.nom}</option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-semibold uppercase text-[#032855]">
          Matière
          <select
            value={matiereId}
            onChange={(e) => setMatiereId(e.target.value)}
            className="mt-1 w-full rounded-lg border p-2 font-normal normal-case"
          >
            {estPP && <option value="">Moyenne Gle</option>}
            {matieresClasse.map((m) => (
              <option key={m.id} value={m.id}>{m.nom}</option>
            ))}
          </select>
        </label>

        <button
          onClick={afficher}
          disabled={!classeId || loading || (!estPP && !matiereId)}
          className="w-full rounded-lg bg-[#032855] px-4 py-2 font-semibold text-white disabled:opacity-50"
        >
          {loading ? 'Chargement…' : 'Afficher'}
        </button>
      </div>

      {erreur && <p className="text-sm text-red-600">{erreur}</p>}

      {lignes && (
        <div className="space-y-3 rounded-xl border bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-[#032855]">Bilan Annuel : {titre}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => exportBilanPdf(lignes, nomClasse, titre, nb)}
                className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700"
              >
                PDF
              </button>
              <a
                href={excelUrl}
                className="rounded-lg border border-green-300 bg-green-50 px-3 py-1.5 text-sm font-semibold text-green-700"
              >
                Excel
              </a>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm">
              <thead>
                <tr className="border-b-4 border-[#032855] bg-slate-100 text-left text-[#032855]">
                  {headers(nb).map((h) => (
                    <th key={h} className="px-2 py-2">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => {
                  const row = toRow(l, i, nb)
                  return (
                    <tr key={l.eleve_id} className="border-b">
                      {row.map((cell, j) => {
                        const estMoy = colonnesMoy(nb).includes(j)
                        const val = parseFloat(cell.replace(',', '.'))
                        const couleur =
                          estMoy && cell
                            ? val < 10 ? 'font-semibold text-red-600'
                                       : 'font-semibold text-blue-600'
                            : ''
                        return (
                          <td key={j} className={`px-2 py-2 ${couleur}`}>
                            {j === 3 && cell ? (
                              <span className="rounded border border-red-300 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                                {cell}
                              </span>
                            ) : cell}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}