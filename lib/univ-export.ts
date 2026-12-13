// Export Excel et PDF des documents de résultats universitaires (téléchargement direct depuis le navigateur).

import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { aplatirEntete, type Cellule, type DocumentExport, type DonneesResultats } from '@/lib/univ-export-donnees';

const MINISTERE = "MINISTÈRE DE L'ENSEIGNEMENT SUPÉRIEUR ET DE LA RECHERCHE SCIENTIFIQUE";

// Helvetica (police des PDF) ne contient pas « ≥ » : on le remplace par « >= ».
const pdfTexte = (s: string) => s.replace(/≥/g, '>=').replace(/≤/g, '<=');
const virgule2 = (v: number) => v.toFixed(2).replace('.', ',');

function lignesAdresse(d: DonneesResultats): string {
  const e = d.etablissement;
  return [e.adresse, e.telephone ? `Tél : ${e.telephone}` : ''].filter(Boolean).join(' — ');
}

// ——— Excel ———

function nomFeuille(brut: string, utilises: Set<string>): string {
  const propre = brut.replace(/[\\/?*[\]:]/g, '-').trim().slice(0, 31) || 'Feuille';
  let nom = propre;
  let i = 2;
  while (utilises.has(nom.toLowerCase())) {
    const suffixe = ` ${i++}`;
    nom = propre.slice(0, 31 - suffixe.length) + suffixe;
  }
  utilises.add(nom.toLowerCase());
  return nom;
}

function feuilleExcel(dc: DocumentExport, d: DonneesResultats): XLSX.WorkSheet {
  const aoa: (string | number)[][] = [];
  const merges: XLSX.Range[] = [];
  const decimales: { r: number; c: number }[] = [];
  const largeurs: number[] = [];
  const noter = (ligne: (string | number)[]) => ligne.forEach((v, i) => { largeurs[i] = Math.max(largeurs[i] ?? 0, Math.min(String(v).length, 34)); });

  aoa.push(["RÉPUBLIQUE DE CÔTE D'IVOIRE"], ['Union – Discipline – Travail'], [MINISTERE], [d.etablissement.nom.toUpperCase()]);
  const adr = lignesAdresse(d);
  if (adr) aoa.push([adr]);
  aoa.push([], [dc.titre.toUpperCase()]);
  if (dc.parcours) aoa.push([`Parcours : ${dc.parcours}`]);
  aoa.push([`Année universitaire : ${d.annee} — Session : SEMESTRE ${d.semestre}`]);
  if (dc.sousTitre) aoa.push([dc.sousTitre.toUpperCase()]);
  aoa.push([]);

  for (const b of dc.blocs) {
    if (b.titre) aoa.push([b.titre]);
    const h = aplatirEntete(b.head);
    const debutEntete = aoa.length;
    h.aoa.forEach((l) => { aoa.push(l); noter(l); });
    h.merges.forEach((m) => merges.push({ s: { r: debutEntete + m.r1, c: m.c1 }, e: { r: debutEntete + m.r2, c: m.c2 } }));
    const debutCorps = aoa.length;
    b.body.forEach((l, i) => {
      aoa.push(l); noter(l);
      for (const c of b.deci) if (typeof l[c] === 'number') decimales.push({ r: debutCorps + i, c });
    });
    aoa.push([]);
  }
  for (const n of dc.notes) aoa.push([n]);
  aoa.push([`Édité le ${new Date().toLocaleDateString('fr-FR')} avec EGS`]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (const { r, c } of decimales) {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    if (cell && typeof cell.v === 'number') cell.z = '0.00';
  }
  ws['!merges'] = merges;
  ws['!cols'] = largeurs.map((w, i) => ({ wch: Math.max(i === 0 ? 14 : 6, w + 2) }));
  return ws;
}

export function exporterExcel(docs: DocumentExport[], d: DonneesResultats, nomFichier: string) {
  const classeur = XLSX.utils.book_new();
  const utilises = new Set<string>();
  for (const dc of docs) XLSX.utils.book_append_sheet(classeur, feuilleExcel(dc, d), nomFeuille(dc.feuille, utilises));
  XLSX.writeFile(classeur, `${nomFichier}.xlsx`);
}

// ——— PDF ———

async function qrDataUrl(donnee: string): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`https://api.qrserver.com/v1/create-qr-code/?size=160x160&format=png&data=${encodeURIComponent(donnee)}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    const blob = await r.blob();
    return await new Promise<string | null>((res) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = () => res(null);
      fr.readAsDataURL(blob);
    });
  } catch {
    return null; // sans réseau, le PDF est produit sans QR
  }
}

const cellulePdf = (c: Cellule) => {
  if (typeof c === 'string') return pdfTexte(c);
  return { content: pdfTexte(c.c), colSpan: c.cs ?? 1, rowSpan: c.rs ?? 1 };
};

async function dessiner(doc: jsPDF, dc: DocumentExport, d: DonneesResultats, refCode: string, premiere: boolean) {
  if (!premiere) doc.addPage('a4', dc.paysage ? 'landscape' : 'portrait');
  const L = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 10;
  const e = d.etablissement;

  // En-tête officiel
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
  const gauche = doc.splitTextToSize(pdfTexte(MINISTERE), L / 2 - m);
  doc.text(gauche, m, 12);
  let y = 12 + gauche.length * 3.2 + 1;
  doc.setFontSize(9); doc.text(pdfTexte(e.nom.toUpperCase()), m, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  const adr = lignesAdresse(d);
  if (adr) { y += 3.6; doc.text(pdfTexte(adr), m, y); }

  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
  doc.text("RÉPUBLIQUE DE CÔTE D'IVOIRE", L - m, 12, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
  doc.text('Union – Discipline – Travail', L - m, 16, { align: 'right' });
  const qr = await qrDataUrl(`EGS|RESULTATS|${dc.code}|${dc.parcours ?? 'GLOBAL'}|S${d.semestre}|${d.annee}|${refCode}`);
  if (qr) {
    doc.addImage(qr, 'PNG', L - m - 15, 18, 15, 15);
    doc.setFontSize(5.5); doc.text(`Réf : ${refCode}`, L - m - 7.5, 35, { align: 'center' });
  }

  y = Math.max(y, 33) + 5;
  doc.setFontSize(7); doc.setFont('helvetica', 'normal');
  doc.text('SERVICE DE LA SCOLARITÉ', L / 2, y, { align: 'center' });
  doc.setLineWidth(0.15); doc.line(m, y + 1.2, L - m, y + 1.2);

  y += 9;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text(pdfTexte(dc.titre.toUpperCase()), L / 2, y, { align: 'center' });

  y += 6;
  doc.setFontSize(9); doc.setFont('helvetica', 'normal');
  doc.text(pdfTexte(dc.parcours ? `Parcours : ${dc.parcours}` : 'Tous les parcours'), m, y);
  doc.text(pdfTexte(`Année universitaire : ${d.annee}   Session : SEMESTRE ${d.semestre}`), L - m, y, { align: 'right' });

  if (dc.sousTitre) {
    y += 7;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
    const lignes = doc.splitTextToSize(pdfTexte(dc.sousTitre.toUpperCase()), L - 2 * m);
    doc.text(lignes, L / 2, y, { align: 'center' });
    y += (lignes.length - 1) * 3.4;
  }
  y += 4;

  for (const b of dc.blocs) {
    if (b.titre) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      doc.text(pdfTexte(b.titre), m, y + 3);
      y += 5;
    }
    const colonnes = Math.max(...b.head.map((l) => l.reduce((s, c) => s + (typeof c === 'string' ? 1 : c.cs ?? 1), 0)));
    const large = colonnes > 12;
    const styleCol: Record<number, { halign: 'left'; cellWidth?: number }> = {};
    b.gauche.forEach((i) => { styleCol[i] = { halign: 'left' }; });
    if (large) styleCol[0] = { halign: 'left', cellWidth: 40 };
    autoTable(doc, {
      startY: y,
      head: b.head.map((l) => l.map(cellulePdf)) as never,
      body: b.body.map((l) => l.map((v, i) => (typeof v === 'number' ? (b.deci.includes(i) ? virgule2(v) : String(v)) : pdfTexte(v)))),
      theme: 'grid',
      margin: { left: m, right: m },
      styles: { fontSize: large ? 6.5 : 8, cellPadding: large ? 0.8 : 1.1, halign: 'center', valign: 'middle', lineColor: [40, 40, 40], lineWidth: 0.15, textColor: 0 },
      headStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: 'bold', lineColor: [40, 40, 40], lineWidth: 0.15 },
      columnStyles: styleCol,
      didParseCell: (data) => { if (data.section === 'body' && b.gras.includes(data.row.index)) data.cell.styles.fontStyle = 'bold'; },
    });
    y = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? y) + 5;
  }

  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
  for (const n of dc.notes) {
    const lignes = doc.splitTextToSize(pdfTexte(n), L - 2 * m);
    if (y + lignes.length * 4 > H - 15) { doc.addPage('a4', dc.paysage ? 'landscape' : 'portrait'); y = 15; }
    doc.text(lignes, m, y);
    y += lignes.length * 4 + 1;
  }

  if (dc.signatures) {
    if (y + 28 > H - 12) { doc.addPage('a4', 'portrait'); y = 15; }
    y += 8;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Visa du Président du Jury', m, y);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfTexte(`Fait à ${e.ville || '………'}, le ${new Date().toLocaleDateString('fr-FR')}`), L - m, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text('La Direction', L - m, y + 5, { align: 'right' });
  }
}

export async function exporterPdf(docs: DocumentExport[], d: DonneesResultats, refCode: string, nomFichier: string) {
  if (docs.length === 0) return;
  const doc = new jsPDF({ orientation: docs[0].paysage ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  for (let i = 0; i < docs.length; i++) await dessiner(doc, docs[i], d, refCode, i === 0);
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(110);
    doc.text(`Réf : ${refCode} — page ${p}/${total} — édité avec EGS`, 10, doc.internal.pageSize.getHeight() - 6);
    doc.setTextColor(0);
  }
  doc.save(`${nomFichier}.pdf`);
}
