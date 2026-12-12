'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type Etudiant = { id: string; matricule: string | null; nom: string; prenoms: string; sexe: string | null; date_naissance: string | null; lieu_naissance: string | null };
type Inscription = { id: string; etudiant_id: string; parcours_id: string; annee_scolaire: string };
type Parcours = { id: string; nom: string };
const champ = 'w-full border rounded-md px-2 py-1.5 text-sm';

// Année universitaire en cours : de septembre à août (ex. décembre 2026 → 2026-2027).
function anneeCourante(): string {
  const d = new Date();
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

const VIDE = { matricule: '', nom: '', prenoms: '', sexe: '', date_naissance: '', lieu_naissance: '' };

export default function EtudiantsPage() {
  const [liste, setListe] = useState<Etudiant[]>([]);
  const [inscriptions, setInscriptions] = useState<Inscription[]>([]);
  const [parcours, setParcours] = useState<Parcours[]>([]);
  const [msg, setMsg] = useState('');
  const [f, setF] = useState(VIDE);
  const [inscParcours, setInscParcours] = useState('');
  const [annee, setAnnee] = useState(anneeCourante());
  const [filtreParcours, setFiltreParcours] = useState('');
  const [aInscrire, setAInscrire] = useState<Record<string, string>>({});

  const charger = useCallback(async () => {
    try {
      const r = await fetch('/api/universite/etudiants', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) { setMsg(j.error || 'Erreur.'); return; }
      setListe(j.etudiants); setInscriptions(j.inscriptions); setParcours(j.parcours);
    } catch { setMsg('Erreur réseau.'); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const envoyer = async (corps: Record<string, unknown>) => {
    setMsg('');
    try {
      const r = await fetch('/api/universite/etudiants', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
      const j = await r.json();
      if (!r.ok) { setMsg(j.error || 'Échec.'); return false; }
      await charger();
      return true;
    } catch { setMsg('Erreur réseau.'); return false; }
  };

  const nomParcours = (id: string) => parcours.find((p) => p.id === id)?.nom ?? '';
  const inscritsDe = (id: string) => inscriptions.filter((i) => i.etudiant_id === id).sort((a, b) => b.annee_scolaire.localeCompare(a.annee_scolaire));

  const affiches = useMemo(() => {
    if (!filtreParcours) return liste;
    const ids = new Set(inscriptions.filter((i) => i.parcours_id === filtreParcours && i.annee_scolaire === annee).map((i) => i.etudiant_id));
    return liste.filter((x) => ids.has(x.id));
  }, [liste, inscriptions, filtreParcours, annee]);

  return (
    <main className="max-w-xl mx-auto p-4 pb-16 space-y-4">
      <Link href="/direction/universite" className="text-sm text-blue-700">← Études universitaires</Link>
      <h1 className="text-xl font-bold">Étudiants</h1>
      <Link href="/direction/universite/etudiants/import" className="block border rounded-md py-2 text-sm text-center bg-white">📥 Importer une liste (Excel, CSV ou texte collé)</Link>
      {msg && <div className="text-sm rounded-md p-3 border bg-red-50 border-red-300 text-red-700">{msg}</div>}

      <section className="border rounded-lg p-3 space-y-2">
        <p className="font-medium text-sm">Nouvel étudiant</p>
        <div className="grid grid-cols-2 gap-2">
          <input value={f.nom} placeholder="Nom" className={champ} onChange={(e) => setF({ ...f, nom: e.target.value })} />
          <input value={f.prenoms} placeholder="Prénoms" className={champ} onChange={(e) => setF({ ...f, prenoms: e.target.value })} />
          <input value={f.matricule} placeholder="Matricule" className={champ} onChange={(e) => setF({ ...f, matricule: e.target.value })} />
          <select value={f.sexe} className={champ} onChange={(e) => setF({ ...f, sexe: e.target.value })}>
            <option value="">Sexe</option>
            <option value="M">Masculin</option>
            <option value="F">Féminin</option>
          </select>
          <input type="date" value={f.date_naissance} className={champ} onChange={(e) => setF({ ...f, date_naissance: e.target.value })} />
          <input value={f.lieu_naissance} placeholder="Lieu de naissance" className={champ} onChange={(e) => setF({ ...f, lieu_naissance: e.target.value })} />
        </div>
        <p className="text-xs text-gray-600">Inscription (facultative) :</p>
        <div className="grid grid-cols-2 gap-2">
          <select value={inscParcours} className={champ} onChange={(e) => setInscParcours(e.target.value)}>
            <option value="">Aucun parcours</option>
            {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
          <input value={annee} placeholder="2026-2027" className={champ} onChange={(e) => setAnnee(e.target.value)} />
        </div>
        <button className="w-full rounded-md py-2 text-sm bg-blue-600 text-white"
          onClick={async () => {
            const ok = await envoyer({ action: 'ajouter', ...f, parcours_id: inscParcours, annee_scolaire: inscParcours ? annee : '' });
            if (ok) setF(VIDE);
          }}>Ajouter</button>
      </section>

      <section className="border rounded-lg p-3 space-y-2">
        <p className="font-medium text-sm">Afficher les inscrits d'un parcours ({annee})</p>
        <select value={filtreParcours} className={champ} onChange={(e) => setFiltreParcours(e.target.value)}>
          <option value="">Tous les étudiants ({liste.length})</option>
          {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
      </section>

      <section className="space-y-2">
        {affiches.length === 0 && <p className="text-sm text-gray-500">Aucun étudiant à afficher.</p>}
        {affiches.map((e) => {
          const ins = inscritsDe(e.id);
          return (
            <div key={e.id} className="border rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm">
                  <p className="font-medium">{e.nom} {e.prenoms}</p>
                  <p className="text-xs text-gray-500">{e.matricule || 'Sans matricule'}</p>
                </div>
                <div className="flex gap-2 text-xs items-center">
                  <select value={e.sexe ?? ''} aria-label="Sexe" className="border rounded-md px-1 py-1.5 bg-white"
                    onChange={(ev) => envoyer({ action: 'modifier', id: e.id, sexe: ev.target.value })}>
                    <option value="">Sexe ?</option>
                    <option value="M">M</option>
                    <option value="F">F</option>
                  </select>
                  <Link href={`/direction/universite/etudiants/${e.id}`} className="border rounded-md px-2 py-1.5 bg-white">Notes</Link>
                  <Link href={`/direction/universite/releve/${e.id}`} className="border rounded-md px-2 py-1.5 bg-white">Relevé</Link>
                  <button className="text-red-700 px-1" onClick={() => { if (window.confirm(`Supprimer ${e.nom} et toutes ses notes ?`)) envoyer({ action: 'supprimer', id: e.id }); }}>✕</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {ins.length === 0 && <span className="text-xs text-amber-700">Non inscrit à un parcours</span>}
                {ins.map((i) => (
                  <span key={i.id} className="text-xs bg-gray-100 rounded-full px-2 py-0.5">
                    {nomParcours(i.parcours_id)} · {i.annee_scolaire}
                    <button className="ml-1 text-red-700" aria-label="Retirer l'inscription"
                      onClick={() => { if (window.confirm('Retirer cette inscription ? Les notes sont conservées.')) envoyer({ action: 'desinscrire', id: i.id }); }}>✕</button>
                  </span>
                ))}
              </div>
              {parcours.length > 0 && (
                <div className="flex gap-2">
                  <select value={aInscrire[e.id] ?? ''} className={champ} onChange={(ev) => setAInscrire({ ...aInscrire, [e.id]: ev.target.value })}>
                    <option value="">Inscrire à un parcours ({annee})…</option>
                    {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                  </select>
                  <button className="border rounded-md px-3 text-sm bg-white disabled:opacity-50" disabled={!aInscrire[e.id]}
                    onClick={async () => { if (await envoyer({ action: 'inscrire', etudiant_id: e.id, parcours_id: aInscrire[e.id], annee_scolaire: annee })) setAInscrire({ ...aInscrire, [e.id]: '' }); }}>OK</button>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </main>
  );
}
