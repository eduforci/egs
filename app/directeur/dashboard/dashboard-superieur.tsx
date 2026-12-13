'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

type Apercu = {
  annee: string;
  nb: { etudiants: number; inscrits: number; non_inscrits: number; parcours: number; ue: number; matieres: number; notes: number; sans_sexe: number };
  parcours: { id: string; nom: string; inscrits: number }[];
};

function anneeCourante(): string {
  const d = new Date();
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

const RACCOURCIS = [
  { href: '/direction/universite/etudiants', icone: '🎓', label: 'Étudiants et inscriptions' },
  { href: '/direction/universite', icone: '📚', label: 'Filières, UE et crédits' },
  { href: '/direction/universite/releves', icone: '📝', label: 'Notes et relevés de notes' },
  { href: '/direction/universite/emploi-du-temps', icone: '📅', label: 'Emploi du temps par filière' },
  { href: '/direction/universite/resultats', icone: '🏆', label: 'Résultats et listes' },
  { href: '/direction/universite/parametres', icone: '⚙️', label: 'Règles de validation' },
];

export default function DashboardSuperieur() {
  const [prenom, setPrenom] = useState('');
  const [etab, setEtab] = useState('');
  const [annee, setAnnee] = useState(anneeCourante());
  const [d, setD] = useState<Apercu | null>(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: u } = await supabase.auth.getUser();
      if (!u?.user) return;
      const { data: profil } = await supabase.from('profiles').select('prenom, etablissement_id').eq('id', u.user.id).single();
      setPrenom(profil?.prenom || '');
      if (profil?.etablissement_id) {
        const { data: e } = await supabase.from('etablissements').select('nom').eq('id', profil.etablissement_id).single();
        setEtab(e?.nom || '');
      }
    })();
  }, []);

  useEffect(() => {
    if (!/^\d{4}-\d{4}$/.test(annee)) return;
    let actif = true;
    setErreur('');
    (async () => {
      try {
        const r = await fetch(`/api/universite/apercu?annee=${annee}`, { cache: 'no-store' });
        const j = await r.json();
        if (!actif) return;
        if (!r.ok) { setErreur(j.error || 'Erreur.'); setD(null); } else setD(j);
      } catch { if (actif) setErreur('Erreur réseau.'); }
    })();
    return () => { actif = false; };
  }, [annee]);

  const cartes = d ? [
    { v: d.nb.etudiants, l: 'Étudiants' },
    { v: d.nb.inscrits, l: `Inscrits ${d.annee}` },
    { v: d.nb.parcours, l: 'Filières (parcours)' },
    { v: d.nb.ue, l: 'Unités d\'enseignement' },
    { v: d.nb.matieres, l: 'Matières' },
    { v: d.nb.notes, l: `Notes ${d.annee}` },
  ] : [];

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bonjour, {prenom} 👋</h1>
        <p className="text-gray-600">Enseignement supérieur</p>
        <p className="text-sm text-gray-500">{etab}</p>
      </div>

      <label className="block text-xs text-gray-600 max-w-[10rem]">Année universitaire
        <input value={annee} onChange={(e) => setAnnee(e.target.value.trim())} placeholder="2026-2027"
          className="w-full border rounded-md px-2 py-1.5 text-sm bg-white" />
      </label>

      {erreur && <div className="text-sm rounded-md p-3 border bg-red-50 border-red-300 text-red-700">{erreur}</div>}
      {!d && !erreur && <p className="text-sm text-gray-500">Chargement…</p>}

      {d && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {cartes.map((c) => (
              <div key={c.l} className="border rounded-xl p-4 text-center">
                <div className="text-2xl font-bold">{c.v}</div>
                <div className="text-xs text-gray-500 mt-1">{c.l}</div>
              </div>
            ))}
          </div>

          {(d.nb.parcours === 0 || d.nb.non_inscrits > 0 || d.nb.sans_sexe > 0) && (
            <div className="border rounded-xl p-4 space-y-1.5 bg-amber-50 border-amber-300 text-sm text-amber-900">
              <p className="font-semibold">À compléter</p>
              {d.nb.parcours === 0 && <p>• Aucune filière : créez d'abord un parcours avec ses UE (<Link href="/direction/universite" className="underline">Filières, UE et crédits</Link>).</p>}
              {d.nb.non_inscrits > 0 && <p>• {d.nb.non_inscrits} étudiant(s) non inscrit(s) à une filière en {d.annee} (<Link href="/direction/universite/etudiants" className="underline">inscrire</Link>).</p>}
              {d.nb.sans_sexe > 0 && <p>• {d.nb.sans_sexe} étudiant(s) sans sexe renseigné : nécessaire pour les résultats garçons / filles.</p>}
            </div>
          )}

          <div className="border rounded-xl p-4">
            <h2 className="font-semibold mb-2">Inscrits par filière — {d.annee}</h2>
            {d.parcours.length === 0 && <p className="text-sm text-gray-500">Aucune filière pour le moment.</p>}
            {d.parcours.map((p) => (
              <div key={p.id} className="flex justify-between text-sm py-1.5 border-b last:border-0">
                <span>{p.nom}</span>
                <span className="font-medium bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs">{p.inscrits}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="border rounded-xl p-4 space-y-1">
        <h2 className="font-semibold mb-1">Accès rapide</h2>
        {RACCOURCIS.map((r) => (
          <Link key={r.href} href={r.href} className="flex items-center gap-2 text-sm py-2 border-b last:border-0">
            {r.icone} <span>{r.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
