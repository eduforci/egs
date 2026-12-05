'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { createClient } from '@/lib/supabase/client';
import { abregerMatiere } from '@/lib/matieres-abrev';
import { OptionsPeriodes, usePeriodes } from '@/components/periodes';

type Classe = { id: string; nom: string; annee_scolaire: string };
type Ligne = {
  id: string; matricule: string; nom: string; prenom: string; sexe: string; dateNaissance: string;
  nationalite: string; redoublant: boolean; lv2: string; moyenne: number | null;
  matieres: { matiere: string; moyenne: number | null; coefficient: number }[];
};
type Donnees = {
  ecole: string; code: string; statut: string; dren: string; classe: string; niveau: string; annee: string;
  trimestre: number; colonnes: { matiere: string; coefficient: number }[]; lignes: Ligne[];
};

// Abréviations du tableau officiel (celles du recueil CIO), à défaut celles des autres tableaux de classe
const CIO: Record<string, string> = {
  mathematiques: 'MATH', maths: 'MATH', anglais: 'ANG', 'physique-chimie': 'PH-CH', 'physique chimie': 'PH-CH',
  'histoire-geographie': 'HG', 'histoire geographie': 'HG', francais: 'FRANC', 'education civique et morale': 'ECM',
  'sciences de la vie et de la terre': 'SVT', 'education physique et sportive': 'EPS',
};
const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const abrev = (nom: string) => CIO[sansAccent(nom)] ?? abregerMatiere(nom);

const fmt = (v: number | null | undefined) =>
  typeof v === 'number' ? String(Math.round(v * 100) / 100) : '';
const dateFr = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : d || '';
};
const natCode = (n: string) => {
  const s = sansAccent(n);
  if (!s) return '';
  if (s.startsWith('ivoir') || s === 'iv') return 'IV';
  return s.slice(0, 3).toUpperCase();
};

export default function RecueilMoyennesPage() {
  const supabase = createClient();
  const { libelle } = usePeriodes();
  const [classes, setClasses] = useState<Classe[]>([]);
  const [classeId, setClasseId] = useState('');
  const [trimestre, setTrimestre] = useState(1);
  const [d, setD] = useState<Donnees | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: profil } = await supabase.from('profiles').select('etablissement_id').eq('id', user?.id).single();
      if (!profil?.etablissement_id) return;
      const { data: etab } = await supabase.from('etablissements').select('annee_scolaire_active').eq('id', profil.etablissement_id).single();
      let req = supabase.from('classes').select('id, nom, annee_scolaire').eq('etablissement_id', profil.etablissement_id);
      if (etab?.annee_scolaire_active) req = req.eq('annee_scolaire', etab.annee_scolaire_active);
      const { data } = await req;
      const tri = ((data ?? []) as Classe[]).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
      setClasses(tri);
      if (tri[0]) setClasseId(tri[0].id);
    })();
  }, [supabase]);

  const afficher = useCallback(async () => {
    if (!classeId) return;
    setChargement(true); setErreur(''); setD(null);
    try {
      const r = await fetch(`/api/direction/recueil-moyennes?classeId=${classeId}&trimestre=${trimestre}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Chargement impossible.');
      setD(j as Donnees);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Erreur inconnue');
    } finally {
      setChargement(false);
    }
  }, [classeId, trimestre]);

  const entetes = useMemo(
    () => ['N°', 'Matricule', 'Nom et prénoms', 'Genre', 'Date N.', 'Nat.', 'Red.', 'LV2',
      ...(d?.colonnes ?? []).map((c) => abrev(c.matiere)), `Moy. TRIM${d?.trimestre ?? ''}`],
    [d]
  );

  const ligneTexte = (l: Ligne, i: number) => [
    String(i + 1), l.matricule, `${l.nom} ${l.prenom}`.trim(), l.sexe, dateFr(l.dateNaissance), natCode(l.nationalite),
    l.redoublant ? 'red' : '', l.lv2,
    ...(d?.colonnes ?? []).map((c) => fmt(l.matieres.find((m) => m.matiere === c.matiere)?.moyenne)),
    fmt(l.moyenne),
  ];

  // PDF généré par l'application : l'impression du navigateur du téléphone donne un fichier illisible
  const telechargerPdf = () => {
    if (!d) return;
    const nbCol = entetes.length;
    const doc = new jsPDF({ orientation: nbCol > 17 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
    const largeur = doc.internal.pageSize.getWidth();
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text("REPUBLIQUE DE COTE D'IVOIRE", largeur - 8, 10, { align: 'right' });
    doc.setFont('helvetica', 'italic');
    doc.text('Union - Discipline - Travail', largeur - 8, 14, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(`Annee scolaire : ${d.annee}`, largeur - 8, 20, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Code : ${d.code || '-'}${d.statut ? `   Statut : ${d.statut}` : ''}`, largeur - 8, 24, { align: 'right' });
    doc.setDrawColor(0);
    doc.rect(8, 28, 80, 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('TABLEAU DE RECUEIL DES MOYENNES', 48, 33.5, { align: 'center' });
    doc.text(libelle(d.trimestre).toUpperCase(), 48, 38, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`${d.ecole} - ${d.classe}`, 8, 45);

    autoTable(doc, {
      startY: 48,
      margin: { left: 8, right: 8, bottom: 12 },
      theme: 'grid',
      head: [entetes],
      body: d.lignes.map(ligneTexte),
      styles: { fontSize: 7, cellPadding: 1, lineWidth: 0.1, lineColor: [0, 0, 0], textColor: [0, 0, 0], halign: 'center' },
      headStyles: { fillColor: [235, 235, 235], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: 0.1, lineColor: [0, 0, 0] },
      columnStyles: { 2: { halign: 'left', cellWidth: 'wrap' } },
      didDrawPage: () => {
        doc.setFontSize(7);
        doc.setTextColor(90);
        doc.text(`EGS - ${d.classe} - ${d.annee}`, 8, doc.internal.pageSize.getHeight() - 6);
        doc.setTextColor(0);
      },
    });
    doc.save(`recueil-moyennes-${d.classe}-T${d.trimestre}.pdf`.replace(/\s+/g, '_'));
  };

  const exporterExcel = () => {
    if (!d) return;
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const rows: string[][] = [
      [`${d.ecole} - ${d.classe} - ${libelle(d.trimestre)} - ${d.annee}`],
      entetes,
      ...d.lignes.map(ligneTexte),
    ];
    const csv = '﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `recueil-moyennes-${d.classe}-T${d.trimestre}.csv`.replace(/\s+/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <main className="p-4 max-w-full mx-auto pb-16">
      <style>{`@media print { @page { size: A4 portrait; margin: 8mm; } body { background: #fff; } thead { display: table-header-group; } tr { page-break-inside: avoid; } .recueil td, .recueil th { font-size: 8px; padding: 1px 2px; } }`}</style>

      <div className="print:hidden space-y-3 mb-4">
        <div>
          <h1 className="text-xl font-bold">Tableau de recueil des moyennes (CIO)</h1>
          <p className="text-sm text-gray-500">
            Une ligne par élève : genre, date de naissance, nationalité, redoublant, LV2 et moyenne par matière, à imprimer
            pour le CIO.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="block text-xs text-gray-600 mb-1">Classe</label>
            <select value={classeId} onChange={(e) => setClasseId(e.target.value)} className="border rounded-md px-3 py-2 text-sm">
              {classes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">Période</label>
            <select value={trimestre} onChange={(e) => setTrimestre(Number(e.target.value))} className="border rounded-md px-3 py-2 text-sm">
              <OptionsPeriodes />
            </select>
          </div>
          <button onClick={afficher} disabled={!classeId || chargement} className="border rounded-md px-3 py-2 text-sm bg-blue-900 text-white disabled:opacity-50">
            Afficher le tableau
          </button>
          <button onClick={telechargerPdf} disabled={!d} className="border rounded-md px-3 py-2 text-sm bg-indigo-600 text-white disabled:opacity-50">
            PDF
          </button>
          <button onClick={exporterExcel} disabled={!d} className="border rounded-md px-3 py-2 text-sm bg-green-600 text-white disabled:opacity-50">
            Excel
          </button>
        </div>
        {erreur && <div className="bg-red-50 border border-red-300 text-red-700 text-sm rounded-md p-3">{erreur}</div>}
        {chargement && <p className="text-sm text-gray-500">Calcul des moyennes de la classe…</p>}
      </div>

      {d && (
        <>
          <div className="mb-3">
            <div className="text-right text-[10px] leading-tight">
              <div className="font-bold">RÉPUBLIQUE DE CÔTE D'IVOIRE</div>
              <div className="italic">Union - Discipline - Travail</div>
              <div className="mt-2 font-semibold">Année scolaire : {d.annee}</div>
              <div>Code : {d.code || '—'} {d.statut ? ` Statut : ${d.statut}` : ''}</div>
            </div>
            <div className="border border-black inline-block px-4 py-1 mt-2 text-center font-bold text-sm">
              TABLEAU DE RECUEIL DES MOYENNES<br />{libelle(d.trimestre).toUpperCase()}
            </div>
            <div className="text-xs mt-1">{d.ecole} — {d.classe}</div>
          </div>

          {d.lignes.length === 0 ? (
            <p className="text-sm text-gray-400">Aucun élève dans cette classe.</p>
          ) : (
            <div className="overflow-x-auto print:overflow-visible">
              <table className="recueil w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    {entetes.map((h, i) => (
                      <th key={i} className="border border-black px-1.5 py-1 text-center">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.lignes.map((l, i) => (
                    <tr key={l.id}>
                      {ligneTexte(l, i).map((v, k) => (
                        <td key={k} className={`border border-black px-1.5 py-0.5 ${k === 2 ? 'whitespace-nowrap' : 'text-center'}`}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-[10px] text-gray-500">
            MENAET | DESPS | EGS — {d.classe} — {d.annee}. Légende :{' '}
            {d.colonnes.map((c) => `${abrev(c.matiere)} = ${c.matiere}`).join(' · ')}
          </p>
        </>
      )}
    </main>
  );
}
