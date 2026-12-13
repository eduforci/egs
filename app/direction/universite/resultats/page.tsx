'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { detailSexes, enLettresEtChiffres, type Compte, type ResultatParcours } from '@/lib/univ-resultats';
import { construireDocument, documentsDuSemestre, slug } from '@/lib/univ-export-donnees';
import { exporterExcel, exporterPdf } from '@/lib/univ-export';

type Etab = { nom: string; ville: string | null; adresse: string | null; telephone: string | null };
type Donnees = { annee: string; semestre: number; etablissement: Etab; parcours: ResultatParcours[] };
type Vue = 'valides' | 'generale' | 'disciplines' | 'credits' | 'tranches';

const VUES: { id: Vue; label: string }[] = [
  { id: 'valides', label: 'Liste des validés' },
  { id: 'generale', label: 'Liste générale' },
  { id: 'disciplines', label: 'Statistiques par discipline' },
  { id: 'credits', label: 'Résultats globaux (crédits)' },
  { id: 'tranches', label: 'Résultats globaux (tranches)' },
];
const PAYSAGE: Vue[] = ['disciplines', 'credits', 'tranches'];
const champ = 'w-full border rounded-md px-2 py-1.5 text-sm bg-white';

function anneeCourante(): string {
  const d = new Date();
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

const fmt = (v: number | null) => (v === null ? '—' : v.toFixed(2).replace('.', ','));
const pct = (a: number, b: number) => (b > 0 ? `${((100 * a) / b).toFixed(2).replace('.', ',')}%` : '');
const pad2 = (n: number) => String(n).padStart(2, '0');
const sommeCompte = (l: Compte[]): Compte => ({ t: l.reduce((s, c) => s + c.t, 0), g: l.reduce((s, c) => s + c.g, 0), f: l.reduce((s, c) => s + c.f, 0) });
const joindre = (parts: string[]) => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`);
const etudiants = (n: number) => `étudiant${n > 1 ? 's' : ''}`;

function QrImg({ data, taille = 64 }: { data: string; taille?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(data)}`}
      alt="QR code de vérification" width={taille} height={taille} />
  );
}

function EnTete(props: { etab: Etab; titre: string; parcours?: string; annee: string; semestre: number; sousTitre?: string; qr?: string; refCode?: string }) {
  const { etab, titre, parcours, annee, semestre, sousTitre, qr, refCode } = props;
  return (
    <div>
      <div className="flex justify-between gap-4 text-[11px] leading-tight">
        <div>
          <p className="uppercase">Ministère de l'Enseignement Supérieur et de la Recherche Scientifique</p>
          <p className="font-bold uppercase mt-1">{etab.nom}</p>
          {etab.adresse && <p>{etab.adresse}</p>}
          {etab.telephone && <p>Tél : {etab.telephone}</p>}
        </div>
        <div className="text-right flex flex-col items-end">
          <p className="font-bold uppercase">République de Côte d'Ivoire</p>
          <p>Union – Discipline – Travail</p>
          {qr && <div className="mt-1 flex flex-col items-center"><QrImg data={qr} /><p className="text-[7px]">Réf : {refCode}</p></div>}
        </div>
      </div>
      <p className="text-center text-[10px] uppercase tracking-widest mt-2 border-y py-0.5">Service de la scolarité</p>
      <p className="text-center font-bold text-xl mt-2 uppercase">{titre}</p>
      <div className="flex justify-between text-xs mt-2">
        <p>{parcours ? <>Parcours : <b>{parcours}</b></> : <b>Tous les parcours</b>}</p>
        <p className="text-right">Année universitaire : <b>{annee}</b><br />Session : <b>SEMESTRE {semestre}</b></p>
      </div>
      {sousTitre && <p className="text-center font-bold text-[11px] uppercase mt-3">{sousTitre}</p>}
    </div>
  );
}

function Pied(props: { etab: Etab; phrase: string; qr: string; refCode: string }) {
  const date = new Date().toLocaleDateString('fr-FR');
  return (
    <div className="mt-3">
      <p className="text-[11px]">{props.phrase}</p>
      <div className="flex justify-between items-start mt-4 text-[11px]">
        <p className="font-bold underline">Visa du Président du Jury</p>
        <div className="flex flex-col items-center"><QrImg data={props.qr} taille={72} /><p className="text-[7px]">Réf : {props.refCode}</p></div>
        <div className="text-right">
          <p>Fait à {props.etab.ville || '………'}, le {date}</p>
          <p className="font-bold mt-1">La Direction</p>
        </div>
      </div>
    </div>
  );
}

export default function ResultatsUniversitairesPage() {
  const [annee, setAnnee] = useState(anneeCourante());
  const [semestre, setSemestre] = useState(1);
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const [vue, setVue] = useState<Vue>('valides');
  const [parcoursId, setParcoursId] = useState('');
  const [exportEnCours, setExportEnCours] = useState('');
  const [msgExport, setMsgExport] = useState('');

  useEffect(() => {
    if (!/^\d{4}-\d{4}$/.test(annee)) return;
    let actif = true;
    setChargement(true); setErreur('');
    (async () => {
      try {
        const r = await fetch(`/api/universite/resultats?annee=${annee}&semestre=${semestre}`, { cache: 'no-store' });
        const j = await r.json();
        if (!actif) return;
        if (!r.ok) { setErreur(j.error || 'Erreur.'); setD(null); return; }
        setD(j);
        const liste: ResultatParcours[] = j.parcours;
        setParcoursId((c) => (liste.some((p) => p.parcours_id === c) ? c : (liste.find((p) => p.lignes.length > 0) ?? liste[0])?.parcours_id ?? ''));
      } catch { if (actif) setErreur('Erreur réseau.'); }
      finally { if (actif) setChargement(false); }
    })();
    return () => { actif = false; };
  }, [annee, semestre]);

  const refCode = useMemo(() => {
    const n = new Date();
    return `RES-${n.getFullYear()}${pad2(n.getMonth() + 1)}${pad2(n.getDate())}-${pad2(n.getHours())}${pad2(n.getMinutes())}${pad2(n.getSeconds())}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vue, parcoursId, annee, semestre, d]);

  const p = d?.parcours.find((x) => x.parcours_id === parcoursId);
  const paysage = PAYSAGE.includes(vue);
  const besoinParcours = vue === 'valides' || vue === 'generale' || vue === 'disciplines';

  const toutes = d?.parcours ?? [];
  const sansSexe = toutes.reduce((s, x) => s + x.lignes.filter((l) => l.sexe === null).length, 0);
  const nbIncomplets = toutes.reduce((s, x) => s + x.resume.incomplets.t, 0);

  const qr = (nom: string) => `EGS|RESULTATS|${vue}|${nom}|S${semestre}|${annee}|${refCode}`;

  // Totaux pour les résultats globaux
  const tot = {
    inscrits: sommeCompte(toutes.map((x) => x.resume.inscrits)),
    presents: sommeCompte(toutes.map((x) => x.resume.presents)),
    absents: sommeCompte(toutes.map((x) => x.resume.absents)),
    valides: sommeCompte(toutes.map((x) => x.resume.valides)),
    non_valides: sommeCompte(toutes.map((x) => x.resume.non_valides)),
  };

  const cellulesCompte = (c: Compte) => (<><td className="text-center">{c.t || ''}</td><td className="text-center">{c.g || ''}</td><td className="text-center">{c.f || ''}</td></>);
  const cellulesDecision = (c: Compte, pres: Compte) => (
    <>
      {cellulesCompte(c)}
      <td className="text-center">{pct(c.t, pres.t)}</td>
      <td className="text-center">{pct(c.g, pres.g)}</td>
      <td className="text-center">{pct(c.f, pres.f)}</td>
    </>
  );

  const rendreDocument = () => {
    if (!d) return null;
    const etab = d.etablissement;

    if ((vue === 'valides' || vue === 'generale') && p) {
      const nomQr = qr(p.nom);
      if (vue === 'valides') {
        const lignes = p.lignes.filter((l) => l.resultat === 'Validé');
        const n = lignes.length;
        return (
          <>
            <EnTete etab={etab} titre="Résultat d'examen" parcours={p.nom} annee={d.annee} semestre={d.semestre}
              sousTitre="Les étudiants dont les noms suivent, classés par ordre de mérite, ont validé l'ensemble des crédits" />
            <table className="mt-3">
              <thead><tr><th>Rang</th><th>Matricule</th><th>Nom</th><th>Prénoms</th><th>Moyenne</th><th>Crédits</th><th>Mention</th></tr></thead>
              <tbody>
                {lignes.length === 0 && <tr><td colSpan={7} className="text-center py-3">Aucun étudiant n'a validé ce semestre.</td></tr>}
                {lignes.map((l) => (
                  <tr key={l.etudiant_id}>
                    <td className="text-center">{pad2(l.rang ?? 0)}</td><td>{l.matricule || '—'}</td>
                    <td className="font-bold uppercase">{l.nom}</td><td>{l.prenoms}</td>
                    <td className="text-center">{fmt(l.moyenne)}</td><td className="text-center">{l.credits_acquis}/{l.credits_total}</td><td>{l.mention}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pied etab={etab} qr={nomQr} refCode={refCode}
              phrase={n === 0 ? "Aucun étudiant n'a validé l'ensemble des crédits." : `Arrêtée la présente liste au nombre de ${enLettresEtChiffres(n)} ${etudiants(n)} ayant validé${detailSexes(p.resume.valides)}.`} />
          </>
        );
      }
      const r = p.resume;
      const total = p.lignes.length;
      const parts = [`${r.valides.t} ayant validé`, `${r.non_valides.t} n'ayant pas validé`];
      if (r.incomplets.t > 0) parts.push(`${r.incomplets.t} dossier${r.incomplets.t > 1 ? 's' : ''} incomplet${r.incomplets.t > 1 ? 's' : ''}`);
      if (r.absents.t > 0) parts.push(`${r.absents.t} absent${r.absents.t > 1 ? 's' : ''}`);
      return (
        <>
          <EnTete etab={etab} titre="Résultat d'examen" parcours={p.nom} annee={d.annee} semestre={d.semestre}
            sousTitre="Liste générale des étudiants (validés et non validés) classés par ordre de mérite" />
          <table className="mt-3">
            <thead><tr><th>Rang</th><th>Matricule</th><th>Nom</th><th>Prénoms</th><th>Moyenne</th><th>Crédits</th><th>Mention</th><th>Décision</th></tr></thead>
            <tbody>
              {p.lignes.length === 0 && <tr><td colSpan={8} className="text-center py-3">Aucun étudiant inscrit à ce parcours pour cette année.</td></tr>}
              {p.lignes.map((l) => (
                <tr key={l.etudiant_id}>
                  <td className="text-center">{l.rang ? pad2(l.rang) : '—'}</td><td>{l.matricule || '—'}</td>
                  <td className="font-bold uppercase">{l.nom}</td><td>{l.prenoms}</td>
                  <td className="text-center">{fmt(l.moyenne)}</td>
                  <td className="text-center">{l.resultat === 'Absent' ? '—' : `${l.credits_acquis}/${l.credits_total}`}</td>
                  <td>{l.mention}</td>
                  <td className="font-bold uppercase">{l.resultat}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pied etab={etab} qr={nomQr} refCode={refCode}
            phrase={`Arrêtée la présente liste au nombre de ${enLettresEtChiffres(total)} ${etudiants(total)}, dont ${joindre(parts)}.`} />
        </>
      );
    }

    if (vue === 'disciplines' && p) {
      const entetes: string[] = ['15', '14', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'];
      return (
        <>
          <EnTete etab={etab} titre="Statistiques des résultats par discipline" parcours={p.nom} annee={d.annee} semestre={d.semestre}
            qr={qr(p.nom)} refCode={refCode} />
          <table className="mt-3">
            <thead>
              <tr>
                <th rowSpan={2}>Disciplines</th>
                <th>≥</th><th colSpan={5}>10 à 14</th><th colSpan={5}>5 à 9</th><th colSpan={5}>0 à 4</th>
                <th rowSpan={2}>Nb admis</th><th rowSpan={2}>Nb refusés</th><th rowSpan={2}>1ère note</th><th rowSpan={2}>Dern. note</th><th rowSpan={2}>% admis</th>
              </tr>
              <tr>{entetes.map((h) => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {p.disciplines.length === 0 && <tr><td colSpan={22} className="text-center py-3">Aucune matière définie pour ce parcours à ce semestre.</td></tr>}
              {p.disciplines.map((x) => (
                <tr key={x.ec_id}>
                  <td className="font-bold">{x.intitule}</td>
                  {x.comptes.map((c, i) => <td key={i} className="text-center">{c || ''}</td>)}
                  <td className="text-center">{x.effectif ? x.admis : ''}</td>
                  <td className="text-center">{x.effectif ? x.refuses : ''}</td>
                  <td className="text-center">{x.premiere === null ? '' : fmt(x.premiere)}</td>
                  <td className="text-center">{x.derniere === null ? '' : fmt(x.derniere)}</td>
                  <td className="text-center">{x.pct_admis === null ? '' : `${x.pct_admis.toFixed(2).replace('.', ',')} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[10px] mt-1">Notes ramenées sur 20. Admis = note ≥ 10/20. Note retenue : meilleure des deux sessions si le rattrapage est activé.</p>
        </>
      );
    }

    if (vue === 'credits') {
      return (
        <>
          <EnTete etab={etab} titre="Résultats globaux" annee={d.annee} semestre={d.semestre}
            sousTitre="Validation des crédits — garçons (G) + filles (F) — pourcentages calculés sur les présents" qr={qr('GLOBAL')} refCode={refCode} />
          <table className="mt-3">
            <thead>
              <tr>
                <th rowSpan={2}>Parcours</th><th colSpan={3}>Inscrits</th><th colSpan={3}>Présents</th><th colSpan={3}>Absents</th>
                <th colSpan={6}>Validés</th><th colSpan={6}>Non validés</th>
              </tr>
              <tr>
                {['T', 'G', 'F', 'T', 'G', 'F', 'T', 'G', 'F'].map((h, i) => <th key={`a${i}`}>{h}</th>)}
                {['T', 'G', 'F', '%', '% G', '% F', 'T', 'G', 'F', '%', '% G', '% F'].map((h, i) => <th key={`b${i}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {toutes.map((x) => (
                <tr key={x.parcours_id}>
                  <td>{x.nom}</td>
                  {cellulesCompte(x.resume.inscrits)}{cellulesCompte(x.resume.presents)}{cellulesCompte(x.resume.absents)}
                  {cellulesDecision(x.resume.valides, x.resume.presents)}{cellulesDecision(x.resume.non_valides, x.resume.presents)}
                </tr>
              ))}
              <tr className="font-bold">
                <td>TOTAL</td>
                {cellulesCompte(tot.inscrits)}{cellulesCompte(tot.presents)}{cellulesCompte(tot.absents)}
                {cellulesDecision(tot.valides, tot.presents)}{cellulesDecision(tot.non_valides, tot.presents)}
              </tr>
            </tbody>
          </table>
          {nbIncomplets > 0 && <p className="text-[10px] mt-1">{nbIncomplets} dossier(s) incomplet(s) (notes manquantes) ne sont comptés ni validés ni non validés.</p>}
        </>
      );
    }

    if (vue === 'tranches') {
      const sumArr = (get: (x: ResultatParcours) => number[], n: number) => Array.from({ length: n }, (_, i) => toutes.reduce((s, x) => s + get(x)[i], 0));
      const totAdmis = sumArr((x) => x.tranches_admis, 9);
      const totEchoues = sumArr((x) => x.tranches_echoues, 10);
      const seuils = toutes[0]?.repechables.seuils ?? [9.8, 9.6, 9.4, 9.2, 9];
      const totRep = Array.from({ length: seuils.length }, (_, i) => toutes.reduce((s, x) => s + x.repechables.comptes[i], 0));
      const totRepCompte = sommeCompte(toutes.map((x) => x.repechables.total));
      const lignesTranches = (nom: string, r: ResultatParcours | null) => {
        const res = r ? r.resume : { inscrits: tot.inscrits, presents: tot.presents, absents: tot.absents, valides: tot.valides, non_valides: tot.non_valides };
        const adm = r ? r.tranches_admis : totAdmis;
        const ech = r ? r.tranches_echoues : totEchoues;
        return (
          <tr key={nom} className={r ? '' : 'font-bold'}>
            <td>{nom}</td>
            <td className="text-center">{res.inscrits.t || ''}</td><td className="text-center">{res.inscrits.f || ''}</td>
            <td className="text-center">{res.presents.t || ''}</td><td className="text-center">{res.presents.f || ''}</td>
            <td className="text-center">{res.absents.t || ''}</td><td className="text-center">{res.absents.f || ''}</td>
            {adm.map((c, i) => <td key={`a${i}`} className="text-center">{c || ''}</td>)}
            <td className="text-center">{res.valides.t || ''}</td><td className="text-center">{res.valides.f || ''}</td><td className="text-center">{pct(res.valides.t, res.presents.t)}</td>
            {ech.map((c, i) => <td key={`e${i}`} className="text-center">{c || ''}</td>)}
            <td className="text-center">{res.non_valides.t || ''}</td><td className="text-center">{res.non_valides.f || ''}</td><td className="text-center">{pct(res.non_valides.t, res.presents.t)}</td>
          </tr>
        );
      };
      return (
        <>
          <EnTete etab={etab} titre="Résultats globaux" annee={d.annee} semestre={d.semestre}
            sousTitre="Répartition par tranches de moyennes — garçons + filles" qr={qr('GLOBAL')} refCode={refCode} />
          <table className="mt-3">
            <thead>
              <tr>
                <th rowSpan={2}>Parcours</th><th colSpan={2}>Inscrits</th><th colSpan={2}>Présents</th><th colSpan={2}>Absents</th>
                <th colSpan={12}>Admis</th><th colSpan={13}>Échoués</th>
              </tr>
              <tr>
                {['T', 'DF', 'T', 'DF', 'T', 'DF'].map((h, i) => <th key={`i${i}`}>{h}</th>)}
                {['≥18', '17', '16', '15', '14', '13', '12', '11', '10', 'T', 'DF', '%'].map((h) => <th key={`a${h}`}>{h}</th>)}
                {['≥9', '8', '7', '6', '5', '4', '3', '2', '1', '0', 'T', 'DF', '%'].map((h) => <th key={`e${h}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {toutes.map((x) => lignesTranches(x.nom, x))}
              {lignesTranches('TOTAL', null)}
            </tbody>
          </table>
          <p className="text-[10px] mt-1">DF = dont filles. Pourcentages calculés sur les présents.</p>

          <table className="mt-4" style={{ width: 'auto', minWidth: '55%' }}>
            <thead>
              <tr><th colSpan={9}>Peuvent être repêchés (non validés proches du seuil)</th></tr>
              <tr>
                <th>Parcours</th>
                {seuils.map((s) => <th key={s}>≥ {s.toFixed(2).replace('.', ',')}</th>)}
                <th>T</th><th>DF</th><th>%</th>
              </tr>
            </thead>
            <tbody>
              {toutes.map((x) => (
                <tr key={x.parcours_id}>
                  <td>{x.nom}</td>
                  {x.repechables.comptes.map((c, i) => <td key={i} className="text-center">{c}</td>)}
                  <td className="text-center">{x.repechables.total.t}</td><td className="text-center">{x.repechables.total.f}</td>
                  <td className="text-center">{pct(x.repechables.total.t, x.resume.presents.t)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td>TOTAL</td>
                {totRep.map((c, i) => <td key={i} className="text-center">{c}</td>)}
                <td className="text-center">{totRepCompte.t}</td><td className="text-center">{totRepCompte.f}</td>
                <td className="text-center">{pct(totRepCompte.t, tot.presents.t)}</td>
              </tr>
            </tbody>
          </table>
        </>
      );
    }
    return <p className="text-sm text-gray-600">Aucun parcours à afficher pour cette sélection.</p>;
  };

  // Export du document affiché (« courant ») ou de tous les documents du semestre (« tout »)
  const exporter = async (format: 'excel' | 'pdf', portee: 'courant' | 'tout') => {
    if (!d) return;
    setMsgExport('');
    const docs = portee === 'tout' ? documentsDuSemestre(d) : (() => { const x = construireDocument(vue, d, p); return x ? [x] : []; })();
    if (docs.length === 0) { setMsgExport('Rien à exporter pour cette sélection.'); return; }
    const nom = portee === 'tout' ? `Resultats_S${d.semestre}_${slug(d.annee)}_tous_les_documents` : docs[0].fichier;
    setExportEnCours(`${format}-${portee}`);
    try {
      if (format === 'excel') exporterExcel(docs, d, nom);
      else await exporterPdf(docs, d, refCode, nom);
    } catch { setMsgExport("L'export a échoué. Réessayez."); }
    finally { setExportEnCours(''); }
  };
  const BtnExport = ({ format, portee, label }: { format: 'excel' | 'pdf'; portee: 'courant' | 'tout'; label: string }) => (
    <button onClick={() => exporter(format, portee)} disabled={!d || exportEnCours !== ''}
      className="rounded-md py-2 text-sm border bg-white disabled:opacity-50">
      {exportEnCours === `${format}-${portee}` ? 'Création…' : label}
    </button>
  );

  return (
    <>
      <style>{`
        @page { size: A4 ${paysage ? 'landscape' : 'portrait'}; margin: 10mm; }
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          .zone-doc { overflow: visible !important; padding: 0 !important; }
          .doc { box-shadow: none !important; margin: 0 !important; max-width: none !important; min-width: 0 !important; padding: 0 !important; }
        }
        .doc table { border-collapse: collapse; width: 100%; }
        .doc th, .doc td { border: 1px solid #333; padding: 2px 4px; font-size: 11px; }
        .doc th { background: #eee; }
      `}</style>

      <main className="max-w-3xl mx-auto p-4 pb-16 space-y-3">
        <div className="no-print space-y-3">
          <Link href="/direction/universite" className="text-sm text-blue-700">← Études universitaires</Link>
          <h1 className="text-xl font-bold">Résultats et listes</h1>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-600">Année universitaire
              <input value={annee} onChange={(e) => setAnnee(e.target.value.trim())} placeholder="2026-2027" className={champ} />
            </label>
            <label className="text-xs text-gray-600">Semestre
              <select value={semestre} onChange={(e) => setSemestre(Number(e.target.value))} className={champ}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => <option key={s} value={s}>Semestre {s}</option>)}
              </select>
            </label>
          </div>
          {!/^\d{4}-\d{4}$/.test(annee) && <p className="text-xs text-red-700">Année au format 2026-2027.</p>}

          <div className="flex flex-wrap gap-1.5">
            {VUES.map((v) => (
              <button key={v.id} onClick={() => setVue(v.id)}
                className={`rounded-full px-3 py-1.5 text-xs border ${vue === v.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'}`}>{v.label}</button>
            ))}
          </div>

          {besoinParcours && d && (
            <select value={parcoursId} onChange={(e) => setParcoursId(e.target.value)} className={champ}>
              {d.parcours.length === 0 && <option value="">Aucun parcours</option>}
              {d.parcours.map((x) => <option key={x.parcours_id} value={x.parcours_id}>{x.nom} — {x.resume.inscrits.t} inscrit(s)</option>)}
            </select>
          )}

          {chargement && <p className="text-sm text-gray-500">Calcul en cours…</p>}
          {erreur && <div className="text-sm rounded-md p-3 border bg-red-50 border-red-300 text-red-700">{erreur}</div>}
          {sansSexe > 0 && (
            <div className="text-xs rounded-md p-2 border bg-amber-50 border-amber-300 text-amber-900">
              {sansSexe} étudiant(s) sans sexe renseigné : ils comptent dans les totaux mais ni en G ni en F. Renseignez le sexe dans la liste des étudiants.
            </div>
          )}
          {nbIncomplets > 0 && (
            <div className="text-xs rounded-md p-2 border bg-amber-50 border-amber-300 text-amber-900">
              {nbIncomplets} dossier(s) incomplet(s) : il manque des notes. Ils ne sont ni validés ni non validés tant que toutes les matières ne sont pas notées.
            </div>
          )}
          <button onClick={() => window.print()} disabled={!d} className="w-full rounded-md py-2.5 text-sm bg-blue-600 text-white disabled:opacity-50">🖨️ Imprimer / PDF</button>
          <div className="grid grid-cols-2 gap-2">
            <BtnExport format="excel" portee="courant" label="📗 Excel (ce document)" />
            <BtnExport format="pdf" portee="courant" label="📕 PDF (ce document)" />
            <BtnExport format="excel" portee="tout" label="📗 Excel : tout le semestre" />
            <BtnExport format="pdf" portee="tout" label="📕 PDF : tout le semestre" />
          </div>
          {msgExport && <p className="text-xs text-red-700">{msgExport}</p>}
        </div>

        <div className="zone-doc overflow-x-auto border rounded-lg bg-gray-50 p-2">
          <div className={`doc bg-white text-black p-4 mx-auto ${paysage ? 'min-w-[1000px]' : 'min-w-[640px]'}`}>
            {rendreDocument()}
          </div>
        </div>
      </main>
    </>
  );
}
