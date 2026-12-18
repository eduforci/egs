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

/* ---------------------------- Page ---------------------------- */

export default function ConseilDeClassePage() {
  const params = useParams()
  const classeId = String(params?.classeId || '')
  const [annee, setAnnee] = useState<string | null>(null)
  const [trimestre, setTrimestre] = useState(1)
  const [onglet, setOnglet] = useState<'pv' | 'fiche'>('pv')
  const [data, setData] = useState<Pv | null>(null)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [export_, setExport] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from('classes')
      .select('annee_scolaire')
      .eq('id', classeId)
      .single()
      .then(({ data: c, error }) => {
        if (error || !c) {
          setErreur('Classe introuvable ou accès refusé.')
          setChargement(false)
          return
        }
        setAnnee(c.annee_scolaire)
      })
  }, [classeId])

  useEffect(() => {
    if (!annee) return
    const supabase = createClient()
    setChargement(true)
    setErreur(null)
    supabase
      .rpc('pv_conseil_classe', { p_classe_id: classeId, p_trimestre: trimestre, p_annee: annee })
      .then(({ data: res, error }) => {
        if (error) {
          setErreur(error.message)
          setData(null)
        } else {
          setData(res as Pv)
        }
        setChargement(false)
      })
  }, [annee, trimestre, classeId])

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

  const vide = data && data.disciplines.length === 0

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
          onClick={exporter}
          disabled={!data || !!vide || export_}
          className="ml-auto rounded px-3 py-1.5 text-sm text-white disabled:opacity-40"
          style={{ background: '#0B3D2E' }}
        >
          {export_ ? 'Génération…' : 'Télécharger PDF'}
        </button>
      </div>

      {chargement && <p className="text-sm text-gray-500">Calcul en cours…</p>}
      {erreur && <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">{erreur}</p>}
      {!chargement && vide && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Aucune note saisie pour ce trimestre dans cette classe : rien à afficher.
        </p>
      )}
      {!chargement && data && !vide && (onglet === 'pv' ? <PvSimple d={data} /> : <FicheStats d={data} />)}
    </div>
  )
}
