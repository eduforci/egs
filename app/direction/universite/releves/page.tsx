'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type Etudiant = { id: string; matricule: string | null; nom: string; prenoms: string; sexe: string | null };
type Inscription = { id: string; etudiant_id: string; parcours_id: string; annee_scolaire: string };
type Parcours = { id: string; nom: string };
const champ = 'w-full border rounded-md px-2 py-1.5 text-sm bg-white';

function anneeCourante(): string {
  const d = new Date();
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

// Notes et relevés de notes, par filière : on choisit la filière et l'année, puis chaque étudiant inscrit.
export default function NotesEtRelevesPage() {
  const [etudiants, setEtudiants] = useState<Etudiant[]>([]);
  const [inscriptions, setInscriptions] = useState<Inscription[]>([]);
  const [parcours, setParcours] = useState<Parcours[]>([]);
  const [parcoursId, setParcoursId] = useState('');
  const [annee, setAnnee] = useState(anneeCourante());
  const [recherche, setRecherche] = useState('');
  const [erreur, setErreur] = useState('');
  const [pret, setPret] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/universite/etudiants', { cache: 'no-store' });
        const j = await r.json();
        if (!r.ok) { setErreur(j.error || 'Erreur.'); return; }
        setEtudiants(j.etudiants); setInscriptions(j.inscriptions); setParcours(j.parcours);
        setParcoursId((c) => c || j.parcours[0]?.id || '');
      } catch { setErreur('Erreur réseau.'); }
      finally { setPret(true); }
    })();
  }, []);

  const liste = useMemo(() => {
    const ids = new Set(inscriptions.filter((i) => i.parcours_id === parcoursId && i.annee_scolaire === annee).map((i) => i.etudiant_id));
    const q = recherche.trim().toLowerCase();
    return etudiants
      .filter((e) => ids.has(e.id))
      .filter((e) => !q || `${e.nom} ${e.prenoms} ${e.matricule ?? ''}`.toLowerCase().includes(q));
  }, [etudiants, inscriptions, parcoursId, annee, recherche]);

  return (
    <main className="max-w-xl mx-auto p-4 pb-16 space-y-4">
      <Link href="/direction/universite" className="text-sm text-blue-700">← Études universitaires</Link>
      <h1 className="text-xl font-bold">Notes et relevés de notes</h1>
      {erreur && <div className="text-sm rounded-md p-3 border bg-red-50 border-red-300 text-red-700">{erreur}</div>}

      <section className="border rounded-lg p-3 space-y-2">
        <label className="block text-xs text-gray-600">Filière
          <select value={parcoursId} onChange={(e) => setParcoursId(e.target.value)} className={champ}>
            {parcours.length === 0 && <option value="">Aucune filière</option>}
            {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-gray-600">Année universitaire
            <input value={annee} onChange={(e) => setAnnee(e.target.value.trim())} placeholder="2026-2027" className={champ} />
          </label>
          <label className="block text-xs text-gray-600">Rechercher
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom ou matricule" className={champ} />
          </label>
        </div>
        <Link href="/direction/universite/resultats" className="block border rounded-md py-2 text-sm text-center bg-white">🏆 Résultats et listes de cette filière</Link>
      </section>

      {pret && parcours.length === 0 && (
        <p className="text-sm text-gray-600">Créez d'abord une filière avec ses UE dans <Link href="/direction/universite" className="underline text-blue-700">Filières, UE et crédits</Link>.</p>
      )}

      <section className="space-y-2">
        {pret && parcours.length > 0 && liste.length === 0 && (
          <p className="text-sm text-gray-500">
            Aucun étudiant inscrit à cette filière en {annee}. Inscrivez-les depuis <Link href="/direction/universite/etudiants" className="underline text-blue-700">Étudiants</Link>.
          </p>
        )}
        {liste.map((e) => (
          <div key={e.id} className="border rounded-lg p-3 flex items-center justify-between gap-2">
            <div className="text-sm">
              <p className="font-medium">{e.nom} {e.prenoms}</p>
              <p className="text-xs text-gray-500">{e.matricule || 'Sans matricule'}{e.sexe ? ` · ${e.sexe}` : ''}</p>
            </div>
            <div className="flex gap-2 text-xs">
              <Link href={`/direction/universite/etudiants/${e.id}`} className="border rounded-md px-2 py-1.5 bg-white">Notes</Link>
              <Link href={`/direction/universite/releve/${e.id}`} className="border rounded-md px-2 py-1.5 bg-white">Relevé</Link>
            </div>
          </div>
        ))}
        {liste.length > 0 && <p className="text-xs text-gray-500">{liste.length} étudiant(s) inscrit(s).</p>}
      </section>
    </main>
  );
}
