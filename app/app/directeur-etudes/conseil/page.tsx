'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

type Classe = { id: string; nom: string; niveau: string; serie: string | null };

export default function ChoixClasseConseilPage() {
  const supabase = createClient();
  const [classes, setClasses] = useState<Classe[]>([]);
  const [annee, setAnnee] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const charger = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Non authentifié.');

        const { data: profile, error: e1 } = await supabase
          .from('profiles')
          .select('etablissement_id')
          .eq('id', user.id)
          .single();
        if (e1) throw new Error(`Erreur profil : ${e1.message}`);

        const { data: etab, error: e2 } = await supabase
          .from('etablissements')
          .select('annee_scolaire_active')
          .eq('id', profile.etablissement_id)
          .single();
        if (e2) throw new Error(`Erreur établissement : ${e2.message}`);
        setAnnee(etab.annee_scolaire_active);

        const { data, error: e3 } = await supabase
          .from('classes')
          .select('id, nom, niveau, serie')
          .eq('etablissement_id', profile.etablissement_id)
          .eq('annee_scolaire', etab.annee_scolaire_active)
          .order('niveau');
        if (e3) throw new Error(`Erreur classes : ${e3.message}`);
        setClasses(data ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur inconnue');
      } finally {
        setLoading(false);
      }
    };
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <p className="p-6 text-sm text-gray-500">Chargement...</p>;

  return (
    <main className="p-4 md:p-6 max-w-2xl mx-auto pb-16">
      <h1 className="text-xl font-bold mb-1">PV et conseil de classe</h1>
      <p className="text-sm text-gray-500 mb-4">
        Année scolaire {annee} — choisissez une classe.
      </p>

      {error && (
        <div className="bg-red-50 border border-red-300 text-red-700 text-sm rounded-md p-3 mb-4">
          {error}
        </div>
      )}

      <div className="border rounded-lg overflow-hidden">
        {classes.length === 0 ? (
          <p className="px-3 py-4 text-center text-gray-400 text-sm">Aucune classe.</p>
        ) : (
          classes.map((c) => (
            <Link
              key={c.id}
              href={`/directeur-etudes/classes/${c.id}/conseil`}
              className="flex items-center justify-between px-3 py-3 border-t first:border-t-0 text-sm hover:bg-gray-50"
            >
              <span className="font-medium">
                {c.nom}
                {c.serie && <span className="text-gray-400 text-xs ml-1">({c.serie})</span>}
                <span className="text-gray-400 text-xs ml-2">{c.niveau}</span>
              </span>
              <span className="text-blue-600 text-xs">Ouvrir le conseil →</span>
            </Link>
          ))
        )}
      </div>
    </main>
  );
}