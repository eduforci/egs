'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CRENEAUX_USUELS, JOURS_EDT, construireGrille, heuresSemaine, type Creneau } from '@/lib/univ-edt';

type Donnees = {
  annee: string;
  semestre: number;
  etablissement: { nom: string; ville: string | null; adresse: string | null; telephone: string | null };
  parcours: { id: string; nom: string }[];
  enseignants: { id: string; nom: string }[];
  enseignants_libres: string[];
  salles: string[];
  ecs: { id: string; intitule: string; ue: string }[];
  creneaux: Creneau[];
};
type Mode = 'filiere' | 'enseignant';

const champ = 'w-full border rounded-md px-2 py-1.5 text-sm bg-white';
const LIBRE = '__libre';
const FORM_VIDE = { id: '', jour: '1', debut: '08:00', fin: '10:00', ec_id: '', intitule: '', ens_id: '', ens_nom: '', salle: '' };

function anneeCourante(): string {
  const d = new Date();
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

export default function EmploiDuTempsSuperieurPage() {
  const [mode, setMode] = useState<Mode>('filiere');
  const [annee, setAnnee] = useState(anneeCourante());
  const [semestre, setSemestre] = useState(1);
  const [parcoursId, setParcoursId] = useState('');
  const [ensSel, setEnsSel] = useState('');
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');
  const [avert, setAvert] = useState<string[]>([]);
  const [f, setF] = useState(FORM_VIDE);
  const [occupe, setOccupe] = useState(false);

  const charger = useCallback(async () => {
    if (!/^\d{4}-\d{4}$/.test(annee)) return;
    const q = new URLSearchParams({ annee, semestre: String(semestre) });
    if (mode === 'filiere' && parcoursId) q.set('parcours_id', parcoursId);
    if (mode === 'enseignant' && ensSel) q.set('enseignant', ensSel);
    try {
      const r = await fetch(`/api/universite/edt?${q}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) { setErreur(j.error || 'Erreur.'); setD(null); return; }
      setErreur(''); setD(j);
      if (!parcoursId && j.parcours[0]) setParcoursId(j.parcours[0].id);
    } catch { setErreur('Erreur réseau.'); }
  }, [annee, semestre, parcoursId, ensSel, mode]);
  useEffect(() => { charger(); }, [charger]);

  const nomParcours = (id: string) => d?.parcours.find((p) => p.id === id)?.nom ?? '';
  const nomEns = (c: Creneau) => (c.enseignant_id ? d?.enseignants.find((x) => x.id === c.enseignant_id)?.nom : c.enseignant_nom) ?? '';
  const grille = useMemo(() => construireGrille(d?.creneaux ?? []), [d]);
  const filiere = d?.parcours.find((p) => p.id === parcoursId);
  const ensLabel = ensSel.startsWith('p:') ? d?.enseignants.find((x) => x.id === ensSel.slice(2))?.nom : ensSel.startsWith('n:') ? ensSel.slice(2) : '';

  const envoyer = async (corps: Record<string, unknown>): Promise<boolean> => {
    setOccupe(true); setErreur(''); setAvert([]);
    try {
      const r = await fetch('/api/universite/edt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
      const j = await r.json();
      if (!r.ok) { setErreur(j.error || 'Échec.'); return false; }
      if (Array.isArray(j.avertissements)) setAvert(j.avertissements);
      await charger();
      return true;
    } catch { setErreur('Erreur réseau.'); return false; }
    finally { setOccupe(false); }
  };

  const enregistrer = async () => {
    if (!parcoursId) return;
    const libreMatiere = f.ec_id === LIBRE;
    const libreEns = f.ens_id === LIBRE;
    const ok = await envoyer({
      action: f.id ? 'modifier' : 'ajouter', id: f.id || undefined,
      parcours_id: parcoursId, annee_scolaire: annee, semestre, jour: f.jour, heure_debut: f.debut, heure_fin: f.fin,
      ec_id: f.ec_id && !libreMatiere ? f.ec_id : undefined, intitule: libreMatiere ? f.intitule : undefined,
      enseignant_id: f.ens_id && !libreEns ? f.ens_id : undefined, enseignant_nom: libreEns ? f.ens_nom : undefined,
      salle: f.salle,
    });
    if (ok) setF({ ...FORM_VIDE, jour: f.jour });
  };

  const modifier = (c: Creneau) => setF({
    id: c.id, jour: String(c.jour), debut: c.heure_debut, fin: c.heure_fin,
    ec_id: c.ec_id ?? LIBRE, intitule: c.ec_id ? '' : c.intitule,
    ens_id: c.enseignant_id ?? (c.enseignant_nom ? LIBRE : ''), ens_nom: c.enseignant_nom ?? '', salle: c.salle ?? '',
  });

  const supprimer = (c: Creneau) => {
    if (window.confirm(`Supprimer « ${c.intitule} » (${c.heure_debut}–${c.heure_fin}) ?`)) envoyer({ action: 'supprimer', id: c.id });
  };

  const titre = mode === 'filiere' ? filiere?.nom : ensLabel;
  const etab = d?.etablissement;

  return (
    <>
      <style>{`
        @page { size: A4 landscape; margin: 10mm; }
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          .zone-edt { overflow: visible !important; padding: 0 !important; border: 0 !important; background: #fff !important; }
          .edt { box-shadow: none !important; margin: 0 !important; max-width: none !important; min-width: 0 !important; padding: 0 !important; }
        }
        .edt table { border-collapse: collapse; width: 100%; table-layout: fixed; }
        .edt th, .edt td { border: 1px solid #333; padding: 3px 4px; font-size: 11px; vertical-align: top; }
        .edt th { background: #eee; text-align: center; }
        .edt td.heure { width: 70px; text-align: center; font-weight: 600; vertical-align: middle; }
      `}</style>

      <main className="max-w-4xl mx-auto p-4 pb-16 space-y-3">
        <div className="no-print space-y-3">
          <Link href="/direction/universite" className="text-sm text-blue-700">← Études universitaires</Link>
          <h1 className="text-xl font-bold">Emploi du temps</h1>

          <div className="flex gap-2">
            {([['filiere', 'Par filière'], ['enseignant', 'Par enseignant']] as [Mode, string][]).map(([m, l]) => (
              <button key={m} onClick={() => { setMode(m); setErreur(''); setAvert([]); }}
                className={`rounded-full px-4 py-1.5 text-sm border ${mode === m ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'}`}>{l}</button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-600">Année universitaire
              <input value={annee} onChange={(e) => setAnnee(e.target.value.trim())} placeholder="2026-2027" className={champ} />
            </label>
            <label className="text-xs text-gray-600">Semestre
              <select value={semestre} onChange={(e) => { setSemestre(Number(e.target.value)); setF(FORM_VIDE); }} className={champ}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => <option key={s} value={s}>Semestre {s}</option>)}
              </select>
            </label>
          </div>

          {mode === 'filiere' ? (
            <label className="block text-xs text-gray-600">Filière
              <select value={parcoursId} onChange={(e) => { setParcoursId(e.target.value); setF(FORM_VIDE); }} className={champ}>
                {(d?.parcours.length ?? 0) === 0 && <option value="">Aucune filière</option>}
                {d?.parcours.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
          ) : (
            <label className="block text-xs text-gray-600">Enseignant
              <select value={ensSel} onChange={(e) => setEnsSel(e.target.value)} className={champ}>
                <option value="">Choisir un enseignant…</option>
                {d?.enseignants.map((x) => <option key={x.id} value={`p:${x.id}`}>{x.nom}</option>)}
                {d?.enseignants_libres.map((n) => <option key={n} value={`n:${n}`}>{n} (sans compte)</option>)}
              </select>
            </label>
          )}

          {erreur && <div className="text-sm rounded-md p-3 border bg-red-50 border-red-300 text-red-700">{erreur}</div>}
          {avert.length > 0 && (
            <div className="text-xs rounded-md p-3 border bg-amber-50 border-amber-300 text-amber-900 space-y-1">
              <p className="font-semibold">Cours enregistré, mais attention :</p>
              {avert.map((a, i) => <p key={i}>• {a}</p>)}
            </div>
          )}

          {mode === 'filiere' && parcoursId && (
            <section className="border rounded-lg p-3 space-y-2">
              <p className="font-medium text-sm">{f.id ? 'Modifier le cours' : 'Ajouter un cours'}</p>
              <div className="grid grid-cols-3 gap-2">
                <select value={f.jour} onChange={(e) => setF({ ...f, jour: e.target.value })} className={champ} aria-label="Jour">
                  {JOURS_EDT.map((j) => <option key={j.n} value={j.n}>{j.label}</option>)}
                </select>
                <input type="time" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} className={champ} aria-label="Début" />
                <input type="time" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} className={champ} aria-label="Fin" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CRENEAUX_USUELS.map(([a, b]) => (
                  <button key={a} type="button" onClick={() => setF({ ...f, debut: a, fin: b })}
                    className="text-xs border rounded-full px-2.5 py-1 bg-white">{a.slice(0, 2)}h–{b.slice(0, 2)}h</button>
                ))}
              </div>
              <select value={f.ec_id} onChange={(e) => setF({ ...f, ec_id: e.target.value })} className={champ} aria-label="Matière">
                <option value="">Matière…</option>
                {d?.ecs.map((x) => <option key={x.id} value={x.id}>{x.ue ? `${x.ue} — ` : ''}{x.intitule}</option>)}
                <option value={LIBRE}>Autre matière (saisie libre)</option>
              </select>
              {f.ec_id === LIBRE && <input value={f.intitule} onChange={(e) => setF({ ...f, intitule: e.target.value })} placeholder="Intitulé du cours" className={champ} />}
              <select value={f.ens_id} onChange={(e) => setF({ ...f, ens_id: e.target.value })} className={champ} aria-label="Enseignant">
                <option value="">Enseignant (facultatif)</option>
                {d?.enseignants.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
                <option value={LIBRE}>Autre (vacataire sans compte)</option>
              </select>
              {f.ens_id === LIBRE && <input value={f.ens_nom} onChange={(e) => setF({ ...f, ens_nom: e.target.value })} placeholder="Nom de l'enseignant" className={champ} />}
              <input value={f.salle} onChange={(e) => setF({ ...f, salle: e.target.value })} placeholder="Salle (facultatif)" list="salles-edt" className={champ} />
              <datalist id="salles-edt">{d?.salles.map((s) => <option key={s} value={s} />)}</datalist>
              <div className="flex gap-2">
                <button onClick={enregistrer} disabled={occupe || !f.ec_id || (f.ec_id === LIBRE && !f.intitule.trim())}
                  className="flex-1 rounded-md py-2 text-sm bg-blue-600 text-white disabled:opacity-50">{f.id ? 'Enregistrer' : 'Ajouter'}</button>
                {f.id && <button onClick={() => setF(FORM_VIDE)} className="border rounded-md px-4 text-sm bg-white">Annuler</button>}
              </div>
            </section>
          )}

          <button onClick={() => window.print()} disabled={!d || (d.creneaux.length === 0)}
            className="w-full rounded-md py-2.5 text-sm bg-blue-600 text-white disabled:opacity-50">🖨️ Imprimer / PDF</button>
        </div>

        <div className="zone-edt overflow-x-auto border rounded-lg bg-gray-50 p-2">
          <div className="edt bg-white text-black p-4 mx-auto min-w-[760px]">
            <div className="flex justify-between gap-4 text-[11px] leading-tight">
              <div>
                <p className="uppercase">Ministère de l'Enseignement Supérieur et de la Recherche Scientifique</p>
                <p className="font-bold uppercase mt-1">{etab?.nom}</p>
                {(etab?.adresse || etab?.telephone) && <p>{[etab?.adresse, etab?.telephone ? `Tél : ${etab.telephone}` : ''].filter(Boolean).join(' — ')}</p>}
              </div>
              <div className="text-right">
                <p className="font-bold uppercase">République de Côte d'Ivoire</p>
                <p>Union – Discipline – Travail</p>
              </div>
            </div>
            <p className="text-center font-bold text-xl mt-3 uppercase">Emploi du temps</p>
            <div className="flex justify-between text-xs mt-2 mb-2">
              <p>{mode === 'filiere' ? 'Filière' : 'Enseignant'} : <b>{titre || '—'}</b></p>
              <p className="text-right">Année universitaire : <b>{annee}</b> — <b>SEMESTRE {semestre}</b></p>
            </div>

            {(d?.creneaux.length ?? 0) === 0 ? (
              <p className="text-sm text-gray-600 py-6 text-center">
                {mode === 'filiere' ? 'Aucun cours enregistré pour cette filière à ce semestre.' : ensSel ? 'Aucun cours pour cet enseignant à ce semestre.' : 'Choisissez un enseignant.'}
              </p>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 70 }}>Horaire</th>
                      {grille.jours.map((j) => <th key={j}>{JOURS_EDT.find((x) => x.n === j)?.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {grille.lignes.map((l) => (
                      <tr key={`${l.debut}-${l.fin}`}>
                        <td className="heure">{l.debut}<br />{l.fin}</td>
                        {grille.jours.map((j) => (
                          <td key={j}>
                            {(l.cases[j] ?? []).map((c) => (
                              <div key={c.id} className="mb-1 last:mb-0">
                                <p className="font-bold">{c.intitule}</p>
                                <p>{mode === 'filiere' ? nomEns(c) : nomParcours(c.parcours_id)}</p>
                                {c.salle && <p className="italic">Salle {c.salle}</p>}
                                {mode === 'filiere' && (
                                  <p className="no-print text-[10px]">
                                    <button className="text-blue-700 underline" onClick={() => modifier(c)}>Modifier</button>{' · '}
                                    <button className="text-red-700 underline" onClick={() => supprimer(c)}>Suppr.</button>
                                  </p>
                                )}
                              </div>
                            ))}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-[11px] mt-2">Volume hebdomadaire : <b>{heuresSemaine(d?.creneaux ?? [])} h</b></p>
              </>
            )}

            <div className="flex justify-between items-start mt-6 text-[11px]">
              <p className="font-bold underline">Le Directeur des études</p>
              <div className="text-right">
                <p>Fait à {etab?.ville || '………'}, le {new Date().toLocaleDateString('fr-FR')}</p>
                <p className="font-bold mt-1">La Direction</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
