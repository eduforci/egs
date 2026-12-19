'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type Disc = {
  discipline: string
  eff: number
  moy: number | null
  mini: number | null
  maxi: number | null
  n_ge10: number
  n_mid: number
  n_lt85: number
  professeur: string | null
  matricule_enseignant: string | null
}

type SousDisc = {
  code: string
  eff: number
  moy: number | null
  n_ge10: number
  n_mid: number
  n_lt85: number
  professeur: string | null
}

type Pv = {
  etablissement: {
    nom: string
    ville: string | null
    code: string | null
    dren: string | null
    statut_juridique: string | null
    telephone: string | null
    email: string | null
    armoirie_url: string | null
    signataire_nom: string | null
    signataire_titre: string | null
  }
  classe: { nom: string; niveau: string; annee_scolaire: string; educateur: string | null }
  professeur_principal: string | null
  trimestre: number
  annee_scolaire: string
  date_edition: string
  generaux: {
    effectif_g: number
    effectif_f: number
    effectif: number
    classes_g: number
    classes_f: number
    classes: number
    absents_g: number
    absents_f: number
    absents: number
    moyenne_classe: number | null
  }
  repartition: {
    g: { ge10: number; mid: number; lt85: number }
    f: { ge10: number; mid: number; lt85: number }
  }
  plus_forte: { matricule: string; nom: string; prenom: string; mg: number } | null
  plus_faible: { matricule: string; nom: string; prenom: string; mg: number } | null
  disciplines: Disc[]
  sous_disciplines?: SousDisc[]
}

const MINISTERE_1 = "MINISTERE DE L'EDUCATION NATIONALE, DE L'ALPHABETISATION"
const MINISTERE_2 = "ET DE L'ENSEIGNEMENT TECHNIQUE"

function periode(t: number) {
  return t === 1 ? '1er Trimestre' : `${t}ème Trimestre`
}

function n2(v: number | null | undefined) {
  return v === null || v === undefined ? '' : Number(v).toFixed(2)
}

function pct(n: number, total: number) {
  if (!total) return '0'
  return String(Number(((n / total) * 100).toFixed(2)))
}

function abrege(nom: string) {
  const k = nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
  if (k.startsWith('education civique')) return 'EDHC'
  if (k === 'eps' || k.startsWith('education physique')) return 'EPS'
  if (k.startsWith('anglais')) return 'ANG'
  if (k.startsWith('francais')) return 'FR'
  if (k.startsWith('physique')) return 'PH-CH'
  if (k.startsWith('tic')) return 'TICE'
  if (k === 'svt' || k.startsWith('sciences de la vie')) return 'SVT'
  if (k.startsWith('mathematique')) return 'MATHS'
  if (k.startsWith('histoire')) return 'H.G'
  if (k.startsWith('conduite')) return 'CDT'
  if (k.startsWith('arts plastiques')) return 'AP'
  if (k.startsWith('musique')) return 'MUS'
  if (k.startsWith('allemand')) return 'ALL'
  if (k.startsWith('espagnol')) return 'ESP'
  if (k.startsWith('philosophie')) return 'PHILO'
  return nom
}

const cell = 'border border-black px-2 py-1 text-xs'
const th = cell + ' bg-gray-100 font-semibold text-center'

function Entete({ d }: { d: Pv }) {
  const e = d.etablissement
  return (
    <div className="mb-4 flex justify-between gap-4 text-[10px] leading-tight">
      <div className="max-w-[55%] text-center font-semibold">
        <div>{MINISTERE_1}</div>
        <div>{MINISTERE_2}</div>
        <div className="mt-1">{e.dren ? `DRENA ${e.dren.replace(/^DRENAET?\s*/i, '')}` : ''}</div>
        {e.armoirie_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.armoirie_url} alt="" className="mx-auto my-1 h-12 w-12 object-contain" />
        ) : null}
        <div>{e.nom}</div>
        <div className="font-normal">
          {e.telephone ? `Tél : ${e.telephone}` : ''}
          {e.email ? ` / ${e.email}` : ''}
        </div>
      </div>
      <div className="text-right font-semibold">
        <div>REPUBLIQUE DE COTE D&apos;IVOIRE</div>
        <div className="font-normal italic">Union - Discipline - Travail</div>
        <div className="mt-3">Année Scolaire : {d.annee_scolaire}</div>
        <div>
          Code : {e.code || '—'} Statut : {e.statut_juridique || '—'}
        </div>
      </div>
    </div>
  )
}

function Signature({ d }: { d: Pv }) {
  const e = d.etablissement
  return (
    <div className="mt-6 text-right text-xs">
      <div>
        Fait à {e.ville || '…………'}, le {d.date_edition}
      </div>
      <div className="mt-2 font-semibold">{e.signataire_titre || 'Le Chef d’établissement'}</div>
      <div className="mt-8 font-semibold uppercase">{e.signataire_nom || ''}</div>
    </div>
  )
}

function PvSimple({ d }: { d: Pv }) {
  return (
    <div className="bg-white p-3 text-black">
      <Entete d={d} />
      <h2 className="my-4 text-center text-base font-bold underline">PROCÈS VERBAL DU CONSEIL DE CLASSE</h2>
      <div className="mb-3 flex justify-between text-xs">
        <span>
          Classe : <b>{d.classe.nom}</b>
        </span>
        <span>
          Période : <b>{periode(d.trimestre)}</b>
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr>
              <th className={th}>Matricule</th>
              <th className={th}>Enseignants</th>
              <th className={th}>Disciplines</th>
              <th className={th}>MOY. Classe</th>
              <th className={th}>MOY. + Faible</th>
              <th className={th}>MOY. + Forte</th>
              <th className={th}>Appréciations</th>
              <th className={th}>Signature</th>
            </tr>
          </thead>
          <tbody>
            {d.disciplines.map((x, i) => (
              <tr key={i}>
                <td className={cell}>{x.matricule_enseignant || ''}</td>
                <td className={cell}>{x.professeur || ''}</td>
                <td className={cell}>{x.discipline}</td>
                <td className={cell + ' text-center'}>{n2(x.moy)}</td>
                <td className={cell + ' text-center'}>{n2(x.mini)}</td>
                <td className={cell + ' text-center'}>{n2(x.maxi)}</td>
                <td className={cell + ' h-7'}></td>
                <td className={cell}></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 space-y-2 text-xs">
        <div>
          MOY. GEN. CLASSE : <b>{n2(d.generaux.moyenne_classe)}</b>
        </div>
        <div>
          Professeur principal : <b>{d.professeur_principal || ''}</b>
        </div>
        <div>
          Éducateur : <b>{d.classe.educateur || ''}</b>
        </div>
        <div className="pt-2 italic underline">Observations :</div>
        <div className="border-b border-dashed border-black pt-5" />
        <div className="border-b border-dashed border-black pt-5" />
      </div>
      <Signature d={d} />
    </div>
  )
}

function FicheStats({ d }: { d: Pv }) {
  const g = d.generaux
  const r = d.repartition
  const totalClasses = g.classes
  const tot = {
    ge10: r.g.ge10 + r.f.ge10,
    mid: r.g.mid + r.f.mid,
    lt85: r.g.lt85 + r.f.lt85,
  }
  const lignes: [string, { ge10: number; mid: number; lt85: number }, number][] = [
    ['GARÇONS', r.g, g.classes_g],
    ['FILLES', r.f, g.classes_f],
    ['TOTAL', tot, totalClasses],
  ]
  return (
    <div className="bg-white p-3 text-black">
      <Entete d={d} />
      <h2 className="my-3 text-center text-base font-bold">P.V DE CONSEIL DE CLASSE</h2>
      <div className="mb-3 text-center text-xs">
        <b>{d.classe.nom.toUpperCase()}</b> — {periode(d.trimestre)}
      </div>
      <div className="mb-3 flex justify-between text-xs">
        <span>Professeur principal : {d.professeur_principal || ''}</span>
        <span>Éducateur : {d.classe.educateur || ''}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="mb-4 w-full border-collapse">
          <thead>
            <tr>
              <th className={th} colSpan={4}>
                RENSEIGNEMENTS GÉNÉRAUX
              </th>
            </tr>
            <tr>
              <th className={th}></th>
              <th className={th}>GARÇONS</th>
              <th className={th}>FILLES</th>
              <th className={th}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={cell}>EFFECTIF TOTAL</td>
              <td className={cell + ' text-center'}>{g.effectif_g}</td>
              <td className={cell + ' text-center'}>{g.effectif_f}</td>
              <td className={cell + ' text-center'}>{g.effectif}</td>
            </tr>
            <tr>
              <td className={cell}>NBRE ÉLÈVES CLASSÉS</td>
              <td className={cell + ' text-center'}>{g.classes_g}</td>
              <td className={cell + ' text-center'}>{g.classes_f}</td>
              <td className={cell + ' text-center'}>{g.classes}</td>
            </tr>
            <tr>
              <td className={cell}>NBRE ÉLÈVES ABSENTS</td>
              <td className={cell + ' text-center'}>{g.absents_g}</td>
              <td className={cell + ' text-center'}>{g.absents_f}</td>
              <td className={cell + ' text-center'}>{g.absents}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto">
        <table className="mb-3 w-full min-w-[480px] border-collapse">
          <thead>
            <tr>
              <th className={th} rowSpan={2}>
                GENRE
              </th>
              <th className={th} colSpan={2}>
                M ≥ 10
              </th>
              <th className={th} colSpan={2}>
                8,5 ≤ M &lt; 10
              </th>
              <th className={th} colSpan={2}>
                M &lt; 8,5
              </th>
            </tr>
            <tr>
              {[0, 1, 2].flatMap((k) => [
                <th key={`n${k}`} className={th}>
                  Nombre
                </th>,
                <th key={`p${k}`} className={th}>
                  %
                </th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {lignes.map(([nom, v, base]) => (
              <tr key={nom}>
                <td className={cell}>{nom}</td>
                <td className={cell + ' text-center'}>{v.ge10}</td>
                <td className={cell + ' text-center'}>{pct(v.ge10, base)}</td>
                <td className={cell + ' text-center'}>{v.mid}</td>
                <td className={cell + ' text-center'}>{pct(v.mid, base)}</td>
                <td className={cell + ' text-center'}>{v.lt85}</td>
                <td className={cell + ' text-center'}>{pct(v.lt85, base)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mb-4 space-y-1 text-xs">
        <div>
          <b>Moyenne de la classe : {n2(g.moyenne_classe)}</b>
        </div>
        <div>
          Plus forte moyenne : <b>{n2(d.plus_forte?.mg)}</b>
          {d.plus_forte ? ` — ${d.plus_forte.matricule || ''} ${d.plus_forte.nom} ${d.plus_forte.prenom}` : ''}
        </div>
        <div>
          Plus faible moyenne : <b>{n2(d.plus_faible?.mg)}</b>
          {d.plus_faible ? ` — ${d.plus_faible.matricule || ''} ${d.plus_faible.nom} ${d.plus_faible.prenom}` : ''}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="mb-4 w-full min-w-[640px] border-collapse">
          <thead>
            <tr>
              <th className={th} colSpan={11}>
                STATISTIQUES PAR DISCIPLINE
              </th>
            </tr>
            <tr>
              <th className={th}>Discipline</th>
              <th className={th}>Eff.</th>
              <th className={th}>Moy.</th>
              <th className={th}>Professeur</th>
              <th className={th}>M ≥ 10</th>
              <th className={th}>%</th>
              <th className={th}>8,5 ≤ M &lt; 10</th>
              <th className={th}>%</th>
              <th className={th}>M &lt; 8,5</th>
              <th className={th}>%</th>
              <th className={th}>Émarg.</th>
            </tr>
          </thead>
          <tbody>
            {d.disciplines.map((x, i) => (
              <tr key={i}>
                <td className={cell + ' font-semibold'}>{abrege(x.discipline)}</td>
                <td className={cell + ' text-center'}>{x.eff}</td>
                <td className={cell + ' text-center'}>{n2(x.moy)}</td>
                <td className={cell + ' uppercase'}>{x.professeur || ''}</td>
                <td className={cell + ' text-center'}>{x.n_ge10}</td>
                <td className={cell + ' text-center'}>{pct(x.n_ge10, x.eff)}</td>
                <td className={cell + ' text-center'}>{x.n_mid}</td>
                <td className={cell + ' text-center'}>{pct(x.n_mid, x.eff)}</td>
                <td className={cell + ' text-center'}>{x.n_lt85}</td>
                <td className={cell + ' text-center'}>{pct(x.n_lt85, x.eff)}</td>
                <td className={cell}></td>
              </tr>
            ))}
            {(d.sous_disciplines || []).map((x) => (
              <tr key={x.code}>
                <td className={cell + ' font-semibold'}>{x.code}</td>
                <td className={cell + ' text-center'}>{x.eff}</td>
                <td className={cell + ' text-center'}>{n2(x.moy)}</td>
                <td className={cell + ' uppercase'}>{x.professeur || ''}</td>
                <td className={cell + ' text-center'}>{x.n_ge10}</td>
                <td className={cell + ' text-center'}>{pct(x.n_ge10, x.eff)}</td>
                <td className={cell + ' text-center'}>{x.n_mid}</td>
                <td className={cell + ' text-center'}>{pct(x.n_mid, x.eff)}</td>
                <td className={cell + ' text-center'}>{x.n_lt85}</td>
                <td className={cell + ' text-center'}>{pct(x.n_lt85, x.eff)}</td>
                <td className={cell}></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse">
          <thead>
            <tr>
              <th className={th} colSpan={3}>
                PERSONNEL D&apos;ENCADREMENT
              </th>
            </tr>
            <tr>
              <th className={th}>NOM ET PRÉNOMS</th>
              <th className={th}>FONCTION</th>
              <th className={th}>ÉMARGEMENT</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={cell + ' h-7'}>{d.professeur_principal || ''}</td>
              <td className={cell}>{d.professeur_principal ? 'Professeur principal' : ''}</td>
              <td className={cell}></td>
            </tr>
            <tr>
              <td className={cell + ' h-7'}>{d.classe.educateur || ''}</td>
              <td className={cell}>{d.classe.educateur ? 'Éducateur' : ''}</td>
              <td className={cell}></td>
            </tr>
            {[0, 1, 2].map((k) => (
              <tr key={k}>
                <td className={cell + ' h-7'}></td>
                <td className={cell}></td>
                <td className={cell}></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Signature d={d} />
    </div>
  )
}
/* ---------------------------- PDF ---------------------------- */

async function chargerPdf() {
  const { default: jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default
  return { jsPDF, autoTable }
}

const GRID = { lineWidth: 0.2, lineColor: [0, 0, 0] as [number, number, number] }

function entetePdf(doc: any, d: Pv): number {
  const e = d.etablissement
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(0)
  doc.text(MINISTERE_1, 14, 14)
  doc.text(MINISTERE_2, 14, 18)
  if (e.dren) doc.text(`DRENA ${e.dren.replace(/^DRENAET?\s*/i, '')}`, 14, 25)
  doc.text(e.nom, 14, 31)
  doc.setFont('helvetica', 'normal')
  const contact = [e.telephone ? `Tél : ${e.telephone}` : '', e.email ? `Email : ${e.email}` : '']
    .filter(Boolean)
    .join(' / ')
  if (contact) doc.text(contact, 14, 35)

  doc.setFont('helvetica', 'bold')
  doc.text("REPUBLIQUE DE COTE D'IVOIRE", 196, 14, { align: 'right' })
  doc.setFont('helvetica', 'italic')
  doc.text('Union - Discipline - Travail', 196, 18, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.text(`Année Scolaire : ${d.annee_scolaire}`, 196, 28, { align: 'right' })
  doc.text(`Code : ${e.code || '-'}   Statut : ${e.statut_juridique || '-'}`, 196, 32, { align: 'right' })
  return 42
}

function signaturePdf(doc: any, d: Pv, y: number) {
  const e = d.etablissement
  if (y > 262) {
    doc.addPage()
    y = 20
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`Fait à ${e.ville || '............'}, le ${d.date_edition}`, 196, y, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.text(e.signataire_titre || "Le Chef d'établissement", 196, y + 6, { align: 'right' })
  doc.text((e.signataire_nom || '').toUpperCase(), 196, y + 22, { align: 'right' })
}

async function pdfPv(d: Pv) {
  const { jsPDF, autoTable } = await chargerPdf()
  const doc: any = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = entetePdf(doc, d)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('PROCÈS VERBAL DU CONSEIL DE CLASSE', 105, y + 4, { align: 'center' })
  y += 14
  doc.setFontSize(9)
  doc.text(`Classe : ${d.classe.nom}`, 14, y)
  doc.text(`Période : ${periode(d.trimestre)}`, 196, y, { align: 'right' })

  autoTable(doc, {
    startY: y + 4,
    theme: 'grid',
    head: [['Matricule', 'Enseignants', 'Disciplines', 'MOY. Classe', 'MOY. + Faible', 'MOY. + Forte', 'Appréciations', 'Signature']],
    body: d.disciplines.map((x) => [
      x.matricule_enseignant || '',
      x.professeur || '',
      x.discipline,
      n2(x.moy),
      n2(x.mini),
      n2(x.maxi),
      '',
      '',
    ]),
    styles: { fontSize: 8, cellPadding: 2, textColor: 0, minCellHeight: 8, ...GRID },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: 'bold', halign: 'center', ...GRID },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 38 },
      2: { cellWidth: 30 },
      3: { cellWidth: 16, halign: 'center' },
      4: { cellWidth: 16, halign: 'center' },
      5: { cellWidth: 16, halign: 'center' },
      6: { cellWidth: 22 },
      7: { cellWidth: 22 },
    },
    margin: { left: 14, right: 14 },
  })

  let fy = doc.lastAutoTable.finalY + 10
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text('MOY. GEN. CLASSE : ', 14, fy)
  doc.setFont('helvetica', 'bold')
  doc.text(n2(d.generaux.moyenne_classe), 52, fy)
  doc.setFont('helvetica', 'normal')
  doc.text('Professeur principal : ', 14, fy + 7)
  doc.setFont('helvetica', 'bold')
  doc.text(d.professeur_principal || '', 52, fy + 7)
  doc.setFont('helvetica', 'normal')
  doc.text('Éducateur : ', 14, fy + 14)
  doc.setFont('helvetica', 'bold')
  doc.text(d.classe.educateur || '', 52, fy + 14)
  doc.setFont('helvetica', 'italic')
  doc.text('Observations :', 14, fy + 24)
  doc.setLineDashPattern([1, 1], 0)
  doc.line(14, fy + 33, 196, fy + 33)
  doc.line(14, fy + 42, 196, fy + 42)
  doc.setLineDashPattern([], 0)
  signaturePdf(doc, d, fy + 54)
  doc.save(`PV-conseil-${d.classe.nom}-T${d.trimestre}.pdf`)
}

async function pdfFiche(d: Pv) {
  const { jsPDF, autoTable } = await chargerPdf()
  const doc: any = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = entetePdf(doc, d)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('P.V DE CONSEIL DE CLASSE', 105, y + 2, { align: 'center' })
  doc.setFontSize(9)
  doc.text(`${d.classe.nom.toUpperCase()} - ${periode(d.trimestre)}`, 105, y + 8, { align: 'center' })
  doc.setFont('helvetica', 'normal')
  doc.text(`Professeur principal : ${d.professeur_principal || ''}`, 14, y + 15)
  doc.text(`Éducateur : ${d.classe.educateur || ''}`, 196, y + 15, { align: 'right' })

  const g = d.generaux
  const r = d.repartition
  const base = {
    theme: 'grid' as const,
    styles: { fontSize: 8, cellPadding: 1.6, textColor: 0, ...GRID },
    headStyles: { fillColor: [235, 235, 235] as [number, number, number], textColor: 0, fontStyle: 'bold' as const, halign: 'center' as const, ...GRID },
    margin: { left: 14, right: 14 },
  }

  autoTable(doc, {
    ...base,
    startY: y + 20,
    head: [[{ content: 'RENSEIGNEMENTS GÉNÉRAUX', colSpan: 4 }], ['', 'GARÇONS', 'FILLES', 'TOTAL']],
    body: [
      ['EFFECTIF TOTAL', g.effectif_g, g.effectif_f, g.effectif],
      ['NBRE ÉLÈVES CLASSÉS', g.classes_g, g.classes_f, g.classes],
      ['NBRE ÉLÈVES ABSENTS', g.absents_g, g.absents_f, g.absents],
    ],
    columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 40, halign: 'center' }, 2: { cellWidth: 40, halign: 'center' }, 3: { cellWidth: 40, halign: 'center' } },
  })

  const tot = { ge10: r.g.ge10 + r.f.ge10, mid: r.g.mid + r.f.mid, lt85: r.g.lt85 + r.f.lt85 }
  const ligne = (nom: string, v: { ge10: number; mid: number; lt85: number }, b: number) => [
    nom, v.ge10, pct(v.ge10, b), v.mid, pct(v.mid, b), v.lt85, pct(v.lt85, b),
  ]
  autoTable(doc, {
    ...base,
    startY: doc.lastAutoTable.finalY + 5,
    head: [
      [{ content: 'GENRE', rowSpan: 2 }, { content: 'M >= 10', colSpan: 2 }, { content: '8,5 <= M < 10', colSpan: 2 }, { content: 'M < 8,5', colSpan: 2 }],
      ['Nombre', '%', 'Nombre', '%', 'Nombre', '%'],
    ],
    body: [ligne('GARÇONS', r.g, g.classes_g), ligne('FILLES', r.f, g.classes_f), ligne('TOTAL', tot, g.classes)],
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 25, halign: 'center' }, 2: { cellWidth: 25, halign: 'center' },
      3: { cellWidth: 25, halign: 'center' }, 4: { cellWidth: 25, halign: 'center' },
      5: { cellWidth: 25, halign: 'center' }, 6: { cellWidth: 25, halign: 'center' },
    },
  })

  let yy = doc.lastAutoTable.finalY + 7
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text(`Moyenne de la classe : ${n2(g.moyenne_classe)}`, 14, yy)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `Plus forte moyenne : ${n2(d.plus_forte?.mg)}${d.plus_forte ? ` - ${d.plus_forte.matricule || ''} ${d.plus_forte.nom} ${d.plus_forte.prenom}` : ''}`,
    14, yy + 5,
  )
  doc.text(
    `Plus faible moyenne : ${n2(d.plus_faible?.mg)}${d.plus_faible ? ` - ${d.plus_faible.matricule || ''} ${d.plus_faible.nom} ${d.plus_faible.prenom}` : ''}`,
    14, yy + 10,
  )

  autoTable(doc, {
    ...base,
    startY: yy + 14,
    head: [
      [{ content: 'STATISTIQUES PAR DISCIPLINE', colSpan: 11 }],
      ['Discipline', 'Eff.', 'Moy.', 'Professeur', 'M>=10', '%', '8,5<=M<10', '%', 'M<8,5', '%', 'Émarg.'],
    ],
    body: [
      ...d.disciplines.map((x) => [
        abrege(x.discipline), x.eff, n2(x.moy), (x.professeur || '').toUpperCase(),
        x.n_ge10, pct(x.n_ge10, x.eff), x.n_mid, pct(x.n_mid, x.eff), x.n_lt85, pct(x.n_lt85, x.eff), '',
      ]),
      ...(d.sous_disciplines || []).map((x) => [
        x.code, x.eff, n2(x.moy), (x.professeur || '').toUpperCase(),
        x.n_ge10, pct(x.n_ge10, x.eff), x.n_mid, pct(x.n_mid, x.eff), x.n_lt85, pct(x.n_lt85, x.eff), '',
      ]),
    ],
    styles: { ...base.styles, fontSize: 7, minCellHeight: 7 },
    columnStyles: {
      0: { cellWidth: 18 }, 1: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 13, halign: 'center' },
      3: { cellWidth: 50 },
      4: { cellWidth: 13, halign: 'center' }, 5: { cellWidth: 13, halign: 'center' },
      6: { cellWidth: 13, halign: 'center' }, 7: { cellWidth: 13, halign: 'center' },
      8: { cellWidth: 13, halign: 'center' }, 9: { cellWidth: 13, halign: 'center' },
      10: { cellWidth: 12 },
    },
  })

  autoTable(doc, {
    ...base,
    startY: doc.lastAutoTable.finalY + 6,
    head: [[{ content: "PERSONNEL D'ENCADREMENT", colSpan: 3 }], ['NOM ET PRÉNOMS', 'FONCTION', 'ÉMARGEMENT']],
    body: [
      [d.professeur_principal || '', d.professeur_principal ? 'Professeur principal' : '', ''],
      [d.classe.educateur || '', d.classe.educateur ? 'Éducateur' : '', ''],
      ['', '', ''],
      ['', '', ''],
    ],
    styles: { ...base.styles, minCellHeight: 8 },
    columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 56 }, 2: { cellWidth: 56 } },
  })

  signaturePdf(doc, d, doc.lastAutoTable.finalY + 10)
  doc.save(`Fiche-conseil-${d.classe.nom}-T${d.trimestre}.pdf`)
}

/* ---------------------- Tableau d'honneur ---------------------- */

type Laureat = {
  id: string
  matricule: string
  nom: string
  prenom: string
  moyenne: number
  mention: string
  sexe: string
  photo: string | null
  classe?: string
}

type CertCfg = {
  titre: string
  ligne1: (l: Laureat, sf: string) => string
  distinction: string
  fin: string
}

const LIBELLE_MENTION: Record<string, string> = {
  tableau_honneur_felicitations: "Tableau d'Honneur + Félicitations",
  tableau_honneur_encouragements: "Tableau d'Honneur + Encouragements",
  tableau_honneur: "Tableau d'Honneur",
}

function mentionCalculee(m: number) {
  return m >= 16 ? 'tableau_honneur_felicitations' : m >= 14 ? 'tableau_honneur_encouragements' : m >= 12 ? 'tableau_honneur' : ''
}

function virgule(v: number) {
  return v.toFixed(2).replace('.', ',')
}

function rang(t: number) {
  return t === 1 ? '1er' : `${t}e`
}

async function imageEnDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onloadend = () => resolve(typeof r.result === 'string' ? r.result : null)
      r.onerror = () => resolve(null)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}
function formatImage(dataUrl: string) {
  return dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG'
}

async function pdfHonneur(d: Pv, laureats: Laureat[], signataire: { nom: string; titre: string }, cfg?: CertCfg) {
  const { jsPDF } = await chargerPdf()
  const doc: any = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const e = d.etablissement
  const armoirie = e.armoirie_url ? await imageEnDataUrl(e.armoirie_url) : null
  const fin0 = `pour sa bonne conduite et son travail durant le ${rang(d.trimestre)} trimestre de l'année scolaire ${d.annee_scolaire}.`

  for (let i = 0; i < laureats.length; i++) {
    const l = laureats[i]
    if (i > 0) doc.addPage()

    // Cadres orange et vert
    doc.setDrawColor(232, 130, 30)
    doc.setLineWidth(1.6)
    doc.rect(6, 6, 285, 198)
    doc.setDrawColor(27, 127, 91)
    doc.setLineWidth(1.2)
    doc.rect(10, 10, 277, 190)

    // En-tête gauche
    doc.setTextColor(0)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(MINISTERE_1, 16, 19)
    doc.text(MINISTERE_2, 16, 23)
    if (e.dren) doc.text(`DRENA ${e.dren.replace(/^DRENAET?\s*/i, '')}`, 16, 30)
    doc.text(e.nom, 16, 36)

    // En-tête droite
    doc.text("REPUBLIQUE DE COTE D'IVOIRE", 252, 19, { align: 'right' })
    doc.setFont('helvetica', 'italic')
    doc.text('Union - Discipline - Travail', 252, 23, { align: 'right' })
    if (armoirie) {
      try { doc.addImage(armoirie, formatImage(armoirie), 258, 14, 24, 24) } catch { /* image ignorée */ }
    }

    // Photo de l'élève (centre)
    doc.setDrawColor(150)
    doc.setLineWidth(0.3)
    doc.rect(133.5, 15, 30, 36)
    if (l.photo) {
      const img = await imageEnDataUrl(l.photo)
      if (img) {
        try { doc.addImage(img, formatImage(img), 133.5, 15, 30, 36) } catch { /* photo ignorée */ }
      }
    }

    // Titre
    doc.setFont('times', 'bold')
    doc.setFontSize(38)
    doc.setTextColor(184, 144, 43)
    const c: CertCfg = cfg ?? {
      titre: "Tableau d'honneur",
      ligne1: (x, sf) => `ayant obtenu une moyenne de ${virgule(x.moyenne)} est inscrit${sf} au`,
      distinction: LIBELLE_MENTION[l.mention] || "Tableau d'Honneur",
      fin: fin0,
    }
    doc.text(c.titre, 148.5, 74, { align: 'center' })
    doc.setDrawColor(184, 144, 43)
    doc.setLineWidth(0.6)
    doc.line(95, 79, 202, 79)

    // Corps
    doc.setTextColor(0)
    doc.setFont('times', 'normal')
    doc.setFontSize(16)
    doc.text("L'élève", 148.5, 94, { align: 'center' })
    doc.setFont('times', 'bold')
    doc.setFontSize(22)
    doc.text(`${l.nom} ${l.prenom}`.toUpperCase(), 148.5, 104, { align: 'center' })
    doc.setFont('times', 'normal')
    doc.setFontSize(15)
    doc.text(
      [l.matricule ? `Matricule ${l.matricule}` : '', (cfg ? l.classe : l.classe || d.classe.nom) ? `en classe de ${cfg ? l.classe : l.classe || d.classe.nom}` : ''].filter(Boolean).join(', '),
      148.5, 113, { align: 'center' },
    )
    const sf = /^f/i.test(l.sexe.trim()) ? 'e' : /^(m|g)/i.test(l.sexe.trim()) ? '' : '(e)'
    doc.text(c.ligne1(l, sf), 148.5, 122, { align: 'center', maxWidth: 250 })
    doc.setFont('times', 'bold')
    doc.setFontSize(20)
    doc.text(c.distinction, 148.5, 133, { align: 'center' })
    doc.setFont('times', 'normal')
    doc.setFontSize(15)
    doc.text(c.fin, 148.5, 143, { align: 'center', maxWidth: 250 })

    // Signature
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.text(`Fait à ${e.ville || '............'}, le ${d.date_edition}`, 275, 166, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.text((signataire.titre || "Le Chef d'établissement").toUpperCase(), 275, 172, { align: 'right' })
    doc.text(signataire.nom.toUpperCase(), 275, 190, { align: 'right' })
  }

  const nomFichier = cfg ? `Major-${laureats[0].nom}-${laureats[0].prenom}` : laureats.length === 1 ? `${laureats[0].nom}-${laureats[0].prenom}` : d.classe.nom
  doc.save(`${cfg ? '' : 'Tableau-honneur-'}${nomFichier}-T${d.trimestre}.pdf`.replace(/[^A-Za-z0-9._-]+/g, '-'))
}

function PanneauSignataire({
  signataire, setSignataire, armoirie,
}: {
  signataire: { nom: string; titre: string }
  setSignataire: (v: { nom: string; titre: string }) => void
  armoirie: boolean
}) {
  const pret = signataire.nom.trim().length > 0
  return (
    <div className="mb-3 space-y-2 rounded border border-gray-300 bg-gray-50 p-3">
        <p className="text-sm font-semibold">Qui signe les certificats ?</p>
        <input
          value={signataire.titre}
          onChange={(ev) => setSignataire({ ...signataire, titre: ev.target.value })}
          placeholder="Titre (ex. Le Principal, Le Proviseur, Le Directeur)"
          className="w-full rounded border px-2 py-1.5 text-sm"
        />
        <input
          value={signataire.nom}
          onChange={(ev) => setSignataire({ ...signataire, nom: ev.target.value })}
          placeholder="Nom du signataire (obligatoire)"
          className="w-full rounded border px-2 py-1.5 text-sm"
        />
        {!pret && <p className="text-xs text-red-600">Écris le nom du signataire pour pouvoir générer un certificat.</p>}
        {!armoirie && (
          <p className="text-xs text-amber-700">
            Les armoiries ne sont pas enregistrées : ajoute-les dans « Établissement » pour qu'elles s'affichent en haut à droite.
          </p>
        )}
      </div>
  )
}

function ListeHonneur({
  laureats, chargement, signataire, setSignataire, armoirie, enCours, onCertificat,
}: {
  laureats: Laureat[]
  chargement: boolean
  signataire: { nom: string; titre: string }
  setSignataire: (v: { nom: string; titre: string }) => void
  armoirie: boolean
  enCours: string | null
  onCertificat: (l: Laureat) => void
}) {
  if (chargement) return <p className="text-sm text-gray-500">Recherche des élèves méritants…</p>
  if (laureats.length === 0)
    return (
      <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
        Aucun élève n'a une moyenne de 12 ou plus ce trimestre.
      </p>
    )
  const pret = signataire.nom.trim().length > 0
  return (
    <div>
      <PanneauSignataire signataire={signataire} setSignataire={setSignataire} armoirie={armoirie} />
      <p className="mb-2 text-xs text-gray-600">
        {laureats.length} élève(s) au Tableau d'honneur. Touche « Certificat » sur la ligne d'un élève pour obtenir son PDF.
      </p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th}>N°</th>
            <th className={th}>Nom et prénoms</th>
            <th className={th}>Moy.</th>
            <th className={th}>Mention</th>
            <th className={th}></th>
          </tr>
        </thead>
        <tbody>
          {laureats.map((l, i) => (
            <tr key={l.id}>
              <td className={cell + ' text-center'}>{i + 1}</td>
              <td className={cell}>{l.nom} {l.prenom}<div className="text-[10px] text-gray-500">{l.matricule}</div></td>
              <td className={cell + ' text-center'}>{virgule(l.moyenne)}</td>
              <td className={cell}>{LIBELLE_MENTION[l.mention]}</td>
              <td className={cell + ' text-center'}>
                <button
                  onClick={() => onCertificat(l)}
                  disabled={!pret || enCours !== null}
                  className="rounded px-2 py-1 text-xs text-white disabled:opacity-40"
                  style={{ background: '#0B3D2E' }}
                >
                  {enCours === l.id ? '…' : 'Certificat'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type MajorRes = { portee: string; libelle: string; nbEleves: number; nbClasses: number; majors: Laureat[] }

function BlocMajors({
  d, trimestre, signataire, enCours, onCertificat, classeId, setErreurM,
}: {
  d: Pv
  trimestre: number
  signataire: { nom: string; titre: string }
  enCours: string | null
  onCertificat: (l: Laureat, portee: 'classe' | 'niveau' | 'ecole', libelle: string) => void
  classeId: string
  setErreurM: (m: string | null) => void
}) {
  const [res, setRes] = useState<Record<string, MajorRes | null>>({})
  const [calcul, setCalcul] = useState<string | null>(null)
  const [avancement, setAvancement] = useState('')
  const pret = signataire.nom.trim().length > 0

  useEffect(() => { setRes({}) }, [trimestre, classeId])

  async function appel(params: string) {
    const r = await fetch(`/api/directeur-etudes/majors?classeId=${classeId}&trimestre=${trimestre}&${params}`, { cache: 'no-store' })
    const texte = await r.text()
    let j: any
    try { j = JSON.parse(texte) } catch { throw new Error('Le serveur a mis trop de temps à répondre. Réessaie.') }
    if (!r.ok) throw new Error(j.error || 'Calcul impossible.')
    return j
  }

  // Le calcul se fait classe par classe pour rester rapide
  async function calculer(portee: 'classe' | 'niveau' | 'ecole') {
    setCalcul(portee)
    setErreurM(null)
    setAvancement('')
    try {
      const { libelle, classes } = await appel(`portee=${portee}&etape=classes`)
      if (!Array.isArray(classes)) throw new Error("Le fichier route.ts des majors n'est pas à jour sur GitHub. Utilise plutôt « Choisir l'élève moi-même » ci-dessous.")
      let meilleurs: Laureat[] = []
      let maxi = -1
      let nbEleves = 0
      for (let i = 0; i < classes.length; i++) {
        setAvancement(`Classe ${i + 1} sur ${classes.length} : ${classes[i].nom}`)
        let essai = 0
        let j: any
        while (true) {
          try { j = await appel(`portee=${portee}&cible=${classes[i].id}`); break } catch (e) {
            if (++essai >= 2) throw e
          }
        }
        nbEleves += j.nb
        for (const t of j.top as Laureat[]) {
          if (t.moyenne > maxi + 0.005) { maxi = t.moyenne; meilleurs = [t] }
          else if (Math.abs(t.moyenne - maxi) <= 0.005) meilleurs.push(t)
        }
      }
      setRes((x) => ({ ...x, [portee]: { portee, libelle, nbEleves, nbClasses: classes.length, majors: meilleurs.slice(0, 5) } }))
    } catch (e) {
      setErreurM(e instanceof Error ? e.message : 'Erreur inconnue')
    } finally {
      setCalcul(null)
      setAvancement('')
    }
  }

  const blocs: { cle: 'classe' | 'niveau' | 'ecole'; titre: string; aide: string }[] = [
    { cle: 'niveau', titre: 'Major du niveau', aide: `${d.classe.niveau || 'niveau non renseigné'} : toutes les classes du niveau` },
    { cle: 'ecole', titre: "Major de l'école", aide: 'toutes les classes' },
  ]

  return (
    <div className="space-y-3">
      {blocs.map((b) => {
        const r = res[b.cle]
        return (
          <div key={b.cle} className="rounded border border-gray-300 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">{b.titre}</p>
                <p className="text-xs text-gray-500">{b.aide}</p>
              </div>
              <button
                onClick={() => calculer(b.cle)}
                disabled={calcul !== null}
                className="rounded px-3 py-1.5 text-xs text-white disabled:opacity-40"
                style={{ background: '#C9962B' }}
              >
                {calcul === b.cle ? 'Calcul…' : r ? 'Recalculer' : 'Chercher le major'}
              </button>
            </div>
            {calcul === b.cle && b.cle !== 'classe' && (
              <p className="mt-2 text-xs text-gray-500">{avancement || 'Préparation…'}</p>
            )}
            {r && r.majors.length === 0 && <p className="mt-2 text-xs text-amber-700">Aucune moyenne disponible pour ce trimestre.</p>}
            {r && r.majors.map((m) => (
              <div key={m.id} className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-sm">
                <div>
                  <p className="font-medium">{m.nom} {m.prenom}</p>
                  <p className="text-xs text-gray-500">{m.classe} · {m.matricule} · moyenne {virgule(m.moyenne)}</p>
                  <p className="text-[10px] text-gray-400">{r.nbEleves} élèves classés dans {r.nbClasses} classe(s)</p>
                </div>
                <button
                  onClick={() => onCertificat(m, b.cle, r.libelle)}
                  disabled={!pret || enCours !== null}
                  className="rounded px-2 py-1 text-xs text-white disabled:opacity-40"
                  style={{ background: '#0B3D2E' }}
                >
                  {enCours === `${b.cle}-${m.id}` ? '…' : 'Certificat'}
                </button>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function ChoixManuel({
  d, classeId, trimestre, signataire, enCours, onCertificat, setErreurM,
}: {
  d: Pv
  classeId: string
  trimestre: number
  signataire: { nom: string; titre: string }
  enCours: string | null
  onCertificat: (l: Laureat, portee: 'classe' | 'niveau' | 'ecole', libelle: string) => void
  setErreurM: (m: string | null) => void
}) {
  const [type, setType] = useState<'niveau' | 'ecole'>('niveau')
  const [classes, setClasses] = useState<{ id: string; nom: string; niveau: string | null }[]>([])
  const [choix, setChoix] = useState('')
  const [eleves, setEleves] = useState<Laureat[]>([])
  const [chargement, setChargement] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [trouves, setTrouves] = useState<{ id: string; matricule: string; nom: string; prenom: string; classeId: string; classe: string }[]>([])
  const [seul, setSeul] = useState<string | null>(null)
  const pret = signataire.nom.trim().length > 0

  // Recherche par nom, prénom ou matricule (après une courte pause de frappe)
  useEffect(() => {
    const q = recherche.trim()
    if (q.length < 2) { setTrouves([]); return }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/directeur-etudes/eleves-recherche?classeId=${classeId}&q=${encodeURIComponent(q)}`, { cache: 'no-store' })
        const j = await r.json()
        setTrouves(Array.isArray(j.resultats) ? j.resultats : [])
      } catch { setTrouves([]) }
    }, 350)
    return () => clearTimeout(t)
  }, [recherche, classeId])

  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: profil } = await supabase.from('profiles').select('etablissement_id').eq('id', user.id).single()
      if (!profil) return
      const { data } = await supabase.from('classes').select('id, nom, niveau')
        .eq('etablissement_id', profil.etablissement_id).eq('annee_scolaire', d.annee_scolaire).order('nom')
      setClasses((data ?? []) as any[])
    })()
  }, [d.annee_scolaire])

  const visibles = classes.filter((c) => type === 'ecole' || c.niveau === d.classe.niveau)

  useEffect(() => { setChoix(''); setEleves([]); setSeul(null) }, [type, trimestre])

  async function ouvrir(id: string, eleveId: string | null = null) {
    setChoix(id)
    setSeul(eleveId)
    setEleves([])
    if (!id) return
    setChargement(true)
    setErreurM(null)
    try {
      const [rm, re] = await Promise.all([
        fetch(`/api/bulletins/matrice?classeId=${id}&trimestre=${trimestre}`, { cache: 'no-store' }),
        fetch(`/api/cloture/entete?classeId=${id}`, { cache: 'no-store' }),
      ])
      const jm = await rm.json()
      const je = await re.json().catch(() => ({}))
      if (!rm.ok) throw new Error(jm.error || 'Calcul des moyennes impossible.')
      const nom = classes.find((c) => c.id === id)?.nom ?? ''
      const liste: Laureat[] = (jm.lignes ?? [])
        .filter((l: any) => typeof l.moyenne === 'number')
        .map((l: any) => ({
          id: l.id, matricule: l.matricule || '', nom: l.nom || '', prenom: l.prenom || '',
          moyenne: l.moyenne, mention: '', sexe: String(je.sexes?.[l.id] ?? ''), photo: je.photos?.[l.id] ?? null, classe: nom,
        }))
        .sort((a: Laureat, b: Laureat) => b.moyenne - a.moyenne)
      setEleves(liste)
    } catch (e) {
      setErreurM(e instanceof Error ? e.message : 'Erreur inconnue')
    } finally {
      setChargement(false)
    }
  }

  return (
    <div className="mt-4 rounded border border-gray-300 p-3">
      <p className="text-sm font-semibold">Choisir l'élève moi-même</p>
      <p className="mb-2 text-xs text-gray-500">
        Ouvre une classe : les élèves sont classés par moyenne, du meilleur au moins bon. Touche « Certificat » sur l'élève voulu.
      </p>
      <input
        value={recherche}
        onChange={(ev) => setRecherche(ev.target.value)}
        placeholder="Chercher un élève : nom, prénom ou matricule"
        className="mb-2 w-full rounded border px-2 py-2 text-sm"
      />
      {trouves.length > 0 && (
        <div className="mb-2 max-h-56 overflow-y-auto rounded border">
          {trouves.map((t) => (
            <button
              key={t.id}
              onClick={() => { ouvrir(t.classeId, t.id); setTrouves([]); setRecherche('') }}
              className="block w-full border-t px-2 py-2 text-left text-sm first:border-t-0 hover:bg-gray-50"
            >
              {t.nom} {t.prenom}
              <span className="ml-2 text-xs text-gray-500">{t.classe} · {t.matricule}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mb-2 flex gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="radio" checked={type === 'niveau'} onChange={() => setType('niveau')} />
          Major du niveau ({d.classe.niveau || '—'})
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" checked={type === 'ecole'} onChange={() => setType('ecole')} />
          Major de l'école
        </label>
      </div>
      <select value={choix} onChange={(ev) => ouvrir(ev.target.value, null)} className="mb-2 w-full rounded border px-2 py-2 text-sm">
        <option value="">— Choisir une classe —</option>
        {visibles.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        {choix && !visibles.some((c) => c.id === choix) && (
          <option value={choix}>{classes.find((c) => c.id === choix)?.nom ?? 'Classe choisie'}</option>
        )}
      </select>
      {chargement && <p className="text-xs text-gray-500">Calcul des moyennes de la classe…</p>}
      {!chargement && choix && eleves.length === 0 && <p className="text-xs text-amber-700">Aucune moyenne pour cette classe ce trimestre.</p>}
      {seul && eleves.length > 0 && (
        <button onClick={() => setSeul(null)} className="mb-2 text-xs text-blue-600 underline">Voir toute la classe</button>
      )}
      {eleves.length > 0 && (
        <table className="w-full border-collapse">
          <thead>
            <tr><th className={th}>Rang</th><th className={th}>Nom et prénoms</th><th className={th}>Moy.</th><th className={th}></th></tr>
          </thead>
          <tbody>
            {eleves.map((l, i) => ({ l, i })).filter(({ l }) => !seul || l.id === seul).map(({ l, i }) => (
              <tr key={l.id}>
                <td className={cell + ' text-center'}>{i + 1}</td>
                <td className={cell}>{l.nom} {l.prenom}<div className="text-[10px] text-gray-500">{l.matricule}</div></td>
                <td className={cell + ' text-center'}>{virgule(l.moyenne)}</td>
                <td className={cell + ' text-center'}>
                  <button
                    onClick={() => onCertificat(l, type, type === 'niveau' ? (d.classe.niveau || '') : "Toute l'école")}
                    disabled={!pret || enCours !== null}
                    className="rounded px-2 py-1 text-xs text-white disabled:opacity-40"
                    style={{ background: '#0B3D2E' }}
                  >
                    {enCours === `${type}-${l.id}` ? '…' : 'Certificat'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
/* ---------------------------- Page ---------------------------- */

export default function ConseilDeClassePage() {
  const params = useParams()
  const classeId = String(params?.classeId || '')
  const [trimestre, setTrimestre] = useState(1)
  const [onglet, setOnglet] = useState<'pv' | 'fiche' | 'honneur' | 'majors'>('pv')
  const [data, setData] = useState<Pv | null>(null)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [export_, setExport] = useState(false)
  const [laureats, setLaureats] = useState<Laureat[]>([])
  const [chargementH, setChargementH] = useState(true)
  const [signataire, setSignataire] = useState({ nom: '', titre: '' })
  const [enCours, setEnCours] = useState<string | null>(null)
  const [erreurM, setErreurM] = useState<string | null>(null)
  const [avecClasse, setAvecClasse] = useState(false)

  // Pré-remplit le signataire avec celui de l'établissement (modifiable avant chaque certificat)
  useEffect(() => {
    if (data) {
      setSignataire((s) => ({
        nom: s.nom || data.etablissement.signataire_nom || '',
        titre: s.titre || data.etablissement.signataire_titre || 'Le Principal',
      }))
    }
  }, [data])

  async function certificatMajor(l: Laureat, portee: 'classe' | 'niveau' | 'ecole', libelle: string) {
    if (!data || !signataire.nom.trim()) return
    setEnCours(`${portee}-${l.id}`)
    try {
      const nivTxt = portee === 'classe' ? 'de la classe' : portee === 'niveau' ? `du niveau ${libelle}` : "de l'école"
      const dist = portee === 'classe' ? 'MAJOR DE LA CLASSE' : portee === 'niveau' ? `MAJOR DU NIVEAU ${libelle.toUpperCase()}${avecClasse && l.classe ? ` - ${l.classe.toUpperCase()}` : ''}` : "MAJOR DE L'ÉCOLE"
      const eleve = { ...l, classe: avecClasse ? l.classe : '' }
      await pdfHonneur(data, [eleve], signataire, {
        titre: 'Certificat de Major',
        ligne1: (x, sf) => `ayant obtenu la meilleure moyenne ${nivTxt} : ${virgule(x.moyenne)}, est déclaré${sf}`,
        distinction: dist,
        fin: `pour son excellent travail et sa bonne conduite durant le ${rang(data.trimestre)} trimestre de l'année scolaire ${data.annee_scolaire}.`,
      })
    } finally {
      setEnCours(null)
    }
  }

  async function certificat(l: Laureat) {
    if (!data || !signataire.nom.trim()) return
    setEnCours(l.id)
    try {
      await pdfHonneur(data, [l], signataire)
    } finally {
      setEnCours(null)
    }
  }

  // Élèves au Tableau d'honneur : mention enregistrée au conseil, sinon calculée (12 / 14 / 16)
  useEffect(() => {
    setChargementH(true)
    Promise.all([
      fetch(`/api/bulletins/matrice?classeId=${classeId}&trimestre=${trimestre}`, { cache: 'no-store' }).then((r) => r.json()),
      fetch(`/api/cloture?classeId=${classeId}&trimestre=${trimestre}`, { cache: 'no-store' }).then((r) => r.json()),
      fetch(`/api/cloture/entete?classeId=${classeId}`, { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([jm, jc, je]) => {
        const mentions = new Map<string, { mention: string; nonClasse: boolean }>(
          (jc.eleves ?? []).map((x: any) => [x.id, { mention: x.mention || '', nonClasse: !!x.nonClasse }]),
        )
        const liste: Laureat[] = []
        for (const l of jm.lignes ?? []) {
          const info = mentions.get(l.id)
          if (!info || info.nonClasse || typeof l.moyenne !== 'number') continue
          const mention = info.mention || mentionCalculee(l.moyenne)
          if (!mention.startsWith('tableau_honneur')) continue
          liste.push({
            id: l.id, matricule: l.matricule || '', nom: l.nom || '', prenom: l.prenom || '',
            moyenne: l.moyenne, mention,
            sexe: String(je.sexes?.[l.id] ?? ''), photo: je.photos?.[l.id] ?? null,
          })
        }
        liste.sort((a, b) => b.moyenne - a.moyenne)
        setLaureats(liste)
      })
      .catch(() => setLaureats([]))
      .finally(() => setChargementH(false))
  }, [trimestre, classeId])

  useEffect(() => {
    setChargement(true)
    setErreur(null)
    fetch(`/api/directeur-etudes/classes/${classeId}/conseil?trimestre=${trimestre}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.error) throw new Error(json.error)
        setData(json as Pv)
      })
      .catch((e) => {
        setErreur(e.message)
        setData(null)
      })
      .finally(() => setChargement(false))
  }, [trimestre, classeId])

  async function exporter() {
    if (!data) return
    setExport(true)
    try {
      if (onglet === 'pv') await pdfPv(data)
      else await pdfFiche(data)
    } finally {
      setExport(false)
    }
  }

  const vide = onglet === 'honneur' ? false : data && data.disciplines.length === 0

  return (
    <div className="mx-auto max-w-4xl p-3 sm:p-6">
      <h1 className="mb-1 text-lg font-bold" style={{ color: '#0B3D2E' }}>
        Conseil de classe
      </h1>
      <p className="mb-4 text-xs text-gray-600">
        Documents calculés à partir des bulletins : les moyennes sont identiques à celles des bulletins.
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[1, 2, 3].map((t) => (
          <button
            key={t}
            onClick={() => setTrimestre(t)}
            className={`rounded px-3 py-1.5 text-sm ${
              trimestre === t ? 'text-white' : 'border border-gray-300 bg-white text-gray-700'
            }`}
            style={trimestre === t ? { background: '#0B3D2E' } : undefined}
          >
            Trimestre {t}
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setOnglet('pv')}
          className={`rounded px-3 py-1.5 text-sm ${
            onglet === 'pv' ? 'text-white' : 'border border-gray-300 bg-white text-gray-700'
          }`}
          style={onglet === 'pv' ? { background: '#C9962B' } : undefined}
        >
          Procès-verbal
        </button>
        <button
          onClick={() => setOnglet('fiche')}
          className={`rounded px-3 py-1.5 text-sm ${
            onglet === 'fiche' ? 'text-white' : 'border border-gray-300 bg-white text-gray-700'
          }`}
          style={onglet === 'fiche' ? { background: '#C9962B' } : undefined}
        >
          Fiche statistique
        </button>
        <button
          onClick={() => setOnglet('honneur')}
          className={`rounded px-3 py-1.5 text-sm ${
            onglet === 'honneur' ? 'text-white' : 'border border-gray-300 bg-white text-gray-700'
          }`}
          style={onglet === 'honneur' ? { background: '#C9962B' } : undefined}
        >
          Tableau d'honneur
        </button>
        <button
          onClick={() => setOnglet('majors')}
          className={`rounded px-3 py-1.5 text-sm ${
            onglet === 'majors' ? 'text-white' : 'border border-gray-300 bg-white text-gray-700'
          }`}
          style={onglet === 'majors' ? { background: '#C9962B' } : undefined}
        >
          Majors
        </button>
        {onglet !== 'honneur' && onglet !== 'majors' && <button
          onClick={exporter}
          disabled={!data || !!vide || export_}
          className="ml-auto rounded px-3 py-1.5 text-sm text-white disabled:opacity-40"
          style={{ background: '#0B3D2E' }}
        >
          {export_ ? 'Génération…' : 'Télécharger PDF'}
        </button>}
      </div>

      {chargement && <p className="text-sm text-gray-500">Calcul en cours…</p>}
      {erreur && <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">{erreur}</p>}
      {onglet !== 'honneur' && onglet !== 'majors' && !chargement && vide && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Aucune note saisie pour ce trimestre dans cette classe : rien à afficher.
        </p>
      )}
      {onglet === 'honneur' && (
        <ListeHonneur
          laureats={laureats}
          chargement={chargementH || (!data && !erreur)}
          signataire={signataire}
          setSignataire={setSignataire}
          armoirie={!!data?.etablissement.armoirie_url}
          enCours={enCours}
          onCertificat={certificat}
        />
      )}
      {onglet === 'majors' && data && (
        <div>
          <PanneauSignataire signataire={signataire} setSignataire={setSignataire} armoirie={!!data.etablissement.armoirie_url} />
          <label className="mb-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={avecClasse} onChange={(ev) => setAvecClasse(ev.target.checked)} />
            Ajouter aussi la classe de l'élève sur le certificat
          </label>
          {erreurM && <p className="mb-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">{erreurM}</p>}
          <BlocMajors
            d={data} trimestre={trimestre} signataire={signataire} enCours={enCours}
            onCertificat={certificatMajor} classeId={classeId} setErreurM={setErreurM}
          />
          <ChoixManuel
            d={data} classeId={classeId} trimestre={trimestre} signataire={signataire} enCours={enCours}
            onCertificat={certificatMajor} setErreurM={setErreurM}
          />
        </div>
      )}
      {onglet !== 'honneur' && onglet !== 'majors' && !chargement && data && !vide && (onglet === 'pv' ? <PvSimple d={data} /> : <FicheStats d={data} />)}
    </div>
  )
}
