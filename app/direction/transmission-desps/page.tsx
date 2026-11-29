'use client';

import { useEffect, useMemo, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

type Mode = 'administration' | 'direct';

const OPTIONS: { valeur: Mode; titre: string; texte: string }[] = [
  {
    valeur: 'administration',
    titre: 'Via l\'administration',
    texte:
      "Les enseignants saisissent les notes. L'administration peut les retoucher avant l'export vers la DESPS.",
  },
  {
    valeur: 'direct',
    titre: 'Directement par les enseignants',
    texte:
      "Chaque note saisie par un enseignant est transmise telle quelle à la DESPS. L'administration peut toujours corriger les bulletins de l'école, mais sans changer ce que la DESPS reçoit.",
  },
];

export default function TransmissionDespsPage() {
  const sb = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const [mode, setMode] = useState<Mode>('administration');
  const [choisi, setChoisi] = useState<Mode>('administration');
  const [force, setForce] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  useEffect(() => {
    sb.rpc('lire_mode_desps').then(({ data, error }) => {
      if (error) setMessage({ ok: false, texte: error.message });
      else if (data) {
        setMode(data.mode);
        setChoisi(data.mode);
        setForce(!!data.force);
      }
      setChargement(false);
    });
  }, [sb]);

  async function enregistrer() {
    setOccupe(true);
    setMessage(null);
    const { error } = await sb.rpc('definir_mode_desps', { p_mode: choisi });
    setOccupe(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMode(choisi);
    setMessage({ ok: true, texte: 'Réglage enregistré.' });
  }

  if (chargement) return <p className="p-6 text-sm text-gray-500">Chargement...</p>;

  return (
    <main className="p-4 md:p-6 max-w-2xl mx-auto pb-16 space-y-4">
      <h1 className="text-xl font-bold">Transmission des notes à la DESPS</h1>

      {force ? (
        <div className="border rounded-lg p-4 bg-blue-50 border-blue-200 text-sm text-blue-900">
          La transmission directe est obligatoire : chaque note saisie par un enseignant est transmise
          automatiquement à la DESPS, sans passer par l'administration de l'école.
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500">Choisissez comment les notes arrivent à la DESPS.</p>

          <div className="space-y-3">
            {OPTIONS.map((o) => (
              <label
                key={o.valeur}
                className={`block border rounded-lg p-4 cursor-pointer ${
                  choisi === o.valeur ? 'border-black bg-gray-50' : ''
                }`}
              >
                <span className="flex items-center gap-2 font-medium text-sm">
                  <input
                    type="radio"
                    name="mode"
                    checked={choisi === o.valeur}
                    onChange={() => setChoisi(o.valeur)}
                  />
                  {o.titre}
                </span>
                <span className="block text-sm text-gray-600 mt-1 ml-6">{o.texte}</span>
              </label>
            ))}
          </div>

          {choisi === 'direct' && mode !== 'direct' && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              Seules les notes saisies ou modifiées par les enseignants <strong>après</strong> l'activation
              sont transmises. Les notes déjà saisies avant ne sont pas incluses.
            </p>
          )}

          <button
            onClick={enregistrer}
            disabled={occupe || choisi === mode}
            className="w-full bg-black text-white rounded-md py-2.5 text-sm font-medium disabled:opacity-40"
          >
            {occupe ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </>
      )}

      {message && (
        <p
          className={`p-3 rounded-lg text-sm ${
            message.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
          }`}
        >
          {message.texte}
        </p>
      )}
    </main>
  );
}
