'use client';

import { useEffect, useState } from 'react';
import EnseignantNav from '@/components/enseignant-nav';
import { libellePeriode, listePeriodes } from '@/lib/periodes';

type Devoir = {
  id: string; statut: string; fait_le: string | null; classe: string; matiere: string;
  niveau: string; trimestre: number; titre: string; date_devoir: string | null; consigne: string | null;
};

const jour = (d: string | null) => (d ? d.split('-').reverse().join('/') : 'Date à venir');

export default function DevoirsEnseignantPage() {
  const [devoirs, setDevoirs] = useState<Devoir[]>([]);
  const [nb, setNb] = useState(3);
  const [tri, setTri] = useState(0);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  async function charger(premier = false) {
    try {
      const r = await fetch('/api/enseignant/devoirs', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Erreur');
      setDevoirs(j.devoirs); setNb(j.nb);
      if (premier) {
        // période affichée par défaut : la première qui contient un devoir encore en cours
        const enCours = (j.devoirs as Devoir[]).filter((d) => d.statut !== 'fait').map((d) => d.trimestre);
        setTri(enCours.length ? Math.min(...enCours) : 1);
      }
    } catch (e: any) {
      setErreur(e.message);
    }
    setChargement(false);
  }
  useEffect(() => { charger(true); }, []);

  const liste = devoirs
    .filter((d) => d.trimestre === tri)
    .sort((a, b) => (a.statut === b.statut ? (a.date_devoir || '9').localeCompare(b.date_devoir || '9') : a.statut === 'fait' ? 1 : -1));
  const restants = liste.filter((d) => d.statut !== 'fait').length;

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <EnseignantNav />
      <h1 className="text-2xl font-bold">Mes devoirs de niveau</h1>

      <div className="flex gap-2 flex-wrap">
        {listePeriodes(nb).map((n) => (
          <button key={n} onClick={() => setTri(n)}
            className={`px-3 py-1.5 rounded-full text-sm border ${tri === n ? 'bg-gray-800 text-white' : 'bg-white text-gray-700'}`}>
            {libellePeriode(nb, n)}
          </button>
        ))}
      </div>

      {chargement && <p className="text-sm text-gray-500">Chargement…</p>}
      {erreur && <p className="text-sm text-red-600">{erreur}</p>}
      {!chargement && !erreur && (
        <p className="text-sm text-gray-600">
          {liste.length === 0 ? 'Aucun devoir pour cette période.' : `${restants} devoir(s) en cours sur ${liste.length}.`}
        </p>
      )}

      {liste.map((d) => {
        const fait = d.statut === 'fait';
        return (
          <div key={d.id} className={`bg-white border rounded-xl p-4 space-y-2 ${fait ? 'opacity-80' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{d.titre}</p>
                <p className="text-sm text-gray-600">{d.classe} · {d.matiere} · {jour(d.date_devoir)}</p>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 ${fait ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                {fait ? 'Fait' : 'En cours'}
              </span>
            </div>
            {d.consigne && <p className="text-sm bg-gray-50 rounded p-2">{d.consigne}</p>}
            <p className="text-xs text-gray-500">
              {fait ? "Validé par l'administration." : "En attente de validation par l'administration."}
            </p>
          </div>
        );
      })}
    </div>
  );
}
