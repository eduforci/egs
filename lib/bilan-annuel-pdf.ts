import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { headers, toRow, type LigneBilan } from './bilan-annuel'

export function exportBilanPdf(
  lignes: LigneBilan[],
  classe: string,
  matiere: string,
  nb: number
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })

  doc.setFontSize(14)
  doc.text(`Bilan annuel : ${matiere}`, 14, 14)
  doc.setFontSize(10)
  doc.text(`Classe : ${classe}`, 14, 21)

  autoTable(doc, {
    startY: 26,
    head: [headers(nb)],
    body: lignes.map((l, i) => toRow(l, i, nb)),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [3, 40, 85] },
    columnStyles: { 2: { cellWidth: 60 } },
  })

  doc.save(`bilan-annuel-${classe}-${matiere}.pdf`.replace(/\s+/g, '_'))
}
