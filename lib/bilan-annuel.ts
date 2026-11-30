import type { SupabaseClient } from '@supabase/supabase-js'
import { listePeriodes, normaliserNb, typeDepuisNb } from './periodes'

export type LigneBilan = {
  eleve_id: string
  matricule: string
  nom: string
  prenom: string
  redoublant: boolean
  tr1: number | null; rg1: number | null; ex1: boolean
  tr2: number | null; rg2: number | null; ex2: boolean
  tr3: number | null; rg3: number | null; ex3: boolean
  moy_an: number | null; rg_an: number | null; ex_an: boolean
  dfa: string | null
}

// Lit parametres_pedagogiques.nb_trimestres (3 trimestres par défaut, ou 2 semestres)
export async function getNbPeriodes(supabase: SupabaseClient): Promise<number> {
  const { data } = await supabase
    .from('parametres_pedagogiques')
    .select('nb_trimestres')
    .limit(1)
    .maybeSingle()
  return normaliserNb(data?.nb_trimestres)
}

export function headers(nb: number): string[] {
  const p = typeDepuisNb(nb) === 'semestre' ? 'SEM' : 'TR'
  return [
    'N°', 'Matricule', 'Nom et prénoms', 'RED',
    ...listePeriodes(nb).flatMap((n) => [`${p} ${n}`, `RG ${n}`]),
    'MOY AN.', 'RG AN.', 'DFA',
  ]
}

// Index des colonnes de moyennes (pour la couleur rouge/bleu)
export const colonnesMoy = (nb: number): number[] => [
  ...listePeriodes(nb).map((_, k) => 4 + 2 * k),
  4 + 2 * nb,
]

// Tolère les valeurs renvoyées en texte par Supabase (numeric -> string)
export const fmt = (n: number | string | null | undefined) => {
  if (n === null || n === undefined || n === '') return ''
  const v = Number(n)
  return Number.isNaN(v) ? '' : v.toFixed(2).replace('.', ',')
}

export const rang = (rg: number | null, ex: boolean) =>
  rg === null || rg === undefined ? '' : `${rg}${ex ? 'ex' : 'e'}`

export function toRow(l: LigneBilan, i: number, nb: number): string[] {
  const periodes: [number | null, number | null, boolean][] = [
    [l.tr1, l.rg1, l.ex1],
    [l.tr2, l.rg2, l.ex2],
    [l.tr3, l.rg3, l.ex3],
  ]
  return [
    String(i + 1),
    l.matricule ?? '',
    `${l.nom ?? ''} ${l.prenom ?? ''}`.trim(),
    l.redoublant ? 'Red' : '',
    ...periodes.slice(0, nb).flatMap(([m, r, e]) => [fmt(m), rang(r, e)]),
    fmt(l.moy_an), rang(l.rg_an, l.ex_an),
    l.dfa ?? '',
  ]
}
