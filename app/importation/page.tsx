'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { usePeriodes } from '@/components/periodes';
import {
  genererModele,
  validerFichier,
  importerNotes,
  type ResultatValidation,
} from '@/lib/notes-import';

type Classe = { id: string; nom: string; annee_scolaire: string };
type Matiere = { id: string; nom: string };

export default function ImportationNotesPage() {
  const supabase = createClient();
  const router = useRouter();
  const { numeros, libelle } = usePeriodes();

  const [userId, setUserId] = useState('');
  const [classes, setClasses] = useState<Classe[]>([]);
  const [matieres, setMatieres] = useState<Matiere[]>([]);
  const [classeId, setClasseId] = useState('');
  const [matiereId, setMatiereId] = useState('');
  const [cloturees, setCloturees] = useState<number[]>([]);
  const [trimestre, setTrimestre] = useState<number | null>(null);

  const [validation, setValidation] = useState<ResultatValidation | null>(null);
  const [nomFichier, setNomFichier] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Classes de l'utilisateur (filtrées par RLS)
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u?.user) return;
      setUserId(u.user.id);
      const { data, error } = await supabase
        .from('classes')
        .select('id, nom, annee_scolaire')
        .order('nom');
      if (error) setMessage({ type: 'error', text: error.message });
      else setClasses((data ?? []) as Classe[]);
    })();
  }, [supabase]);

  // Matières de la classe choisie + périodes clôturées
  const chargerClasse = useCallback(
    async (id: string) => {
      setMatieres([]);
      setMatiereId('');
      setCloturees([]);
      setTrimestre(null);
      setValidation(null);
      setNomFichier('');
      if (!id) return;
      const classe = classes.find((c) => c.id === id);

      const { data: cm } = await supabase
        .from('classes_matieres')
        .select('matiere_id, matieres(nom)')
        .eq('classe_id', id);
      const liste: Matiere[] = (cm ?? []).map((r: any) => ({
        id: r.matiere_id as string,
        nom: (r.matieres?.nom as string) ?? '—',
      }));
      liste.sort((a, b) => a.nom.localeCompare(b.nom));
      setMatieres(liste);

      const { data: cl } = await supabase
        .from('clotures_classes')
        .select('trimestre')
        .eq('classe_id', id)
        .eq('annee_scolaire', classe?.annee_scolaire ?? '');
      setCloturees((cl ?? []).map((x: any) => Number(x.trimestre)));
    },
    [supabase, classes]
  );

  const periodesOuvertes = numeros.filter((n) => !cloturees.includes(Number(n)));

  async function telechargerModele() {
    setMessage(null);
    setBusy(true);
    try {
      await genererModele(supabase, classeId, matiereId);
    } catch (e) {
      setMessage({ type: 'error', text: e instanceof Error ? e.message : 'Erreur lors de la création du modèle.' });
    } finally {
      setBusy(false);
    }
  }

  async function choisirFichier(file: File | undefined) {
    setMessage(null);
    setValidation(null);
    if (!file) return;
    setNomFichier(file.name);
    setBusy(true);
    try {
      const v = await validerFichier(file);
      if (!v.erreurs.length && (v.classeId !== classeId || v.matiereId !== matiereId)) {
        v.erreurs.push('Ce fichier ne correspond pas à la classe et à la matière choisies ci-dessus.');
      }
      setValidation(v);
    } catch {
      setMessage({ type: 'error', text: 'Impossible de lire ce fichier. Utilisez le modèle .xlsx téléchargé ici.' });
    } finally {
      setBusy(false);
    }
  }

  async function lancerImport() {
    if (!validation || validation.erreurs.length || trimestre == null) return;
    setBusy(true);
    setMessage(null);
    try {
      const { importees } = await importerNotes(supabase, validation, trimestre, userId);
      setMessage({ type: 'success', text: `${importees} note(s) importée(s).` });
      setValidation(null);
      setNomFichier('');
    } catch (e) {
      setMessage({ type: 'error', text: e instanceof Error ? e.message : "Erreur lors de l'import." });
    } finally {
      setBusy(false);
    }
  }

  const pret = !!classeId && !!matiereId;
  const nbNotes = validation?.lignes.reduce((s, l) => s + l.notes.length, 0) ?? 0;
  const peutImporter =
    !!validation && validation.erreurs.length === 0 && trimestre != null && !busy;

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4">
      <button
        type="button"
        onClick={() => router.back()}
        className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700"
      >
        ← Retour
      </button>
      <h1 className="text-xl font-bold">Importation des notes</h1>

      {message && (
        <div
          className={`rounded-lg p-3 text-sm ${
            message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">1. Classe et matière</h2>
        <select
          className="w-full rounded-lg border p-2"
          value={classeId}
          onChange={(e) => {
            setClasseId(e.target.value);
            chargerClasse(e.target.value);
          }}
        >
          <option value="">Choisir une classe</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
            </option>
          ))}
        </select>
        <select
          className="w-full rounded-lg border p-2"
          value={matiereId}
          disabled={!classeId}
          onChange={(e) => {
            setMatiereId(e.target.value);
            setValidation(null);
            setNomFichier('');
          }}
        >
          <option value="">Choisir une matière</option>
          {matieres.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nom}
            </option>
          ))}
        </select>
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">2. Modèle Excel</h2>
        <p className="text-sm text-gray-600">
          Remplissez Note1 à Note5 et leur Type : 1 = interrogation sur 10, 2 = interrogation sur 20, 3 = devoir sur
          20. Ne modifiez pas la colonne « Ne pas toucher ».
        </p>
        <button
          className="w-full rounded-lg bg-blue-600 p-2 text-white disabled:opacity-40"
          disabled={!pret || busy}
          onClick={telechargerModele}
        >
          Télécharger le modèle
        </button>
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">3. Fichier rempli</h2>
        <input
          type="file"
          accept=".xlsx,.xls"
          disabled={!pret || busy}
          onChange={(e) => choisirFichier(e.target.files?.[0])}
          className="w-full text-sm"
        />
        {nomFichier && <p className="text-xs text-gray-500">{nomFichier}</p>}

        {validation && validation.erreurs.length > 0 && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            <p className="mb-1 font-medium">Fichier refusé ({validation.erreurs.length} erreur(s)) :</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {validation.erreurs.slice(0, 30).map((er, i) => (
                <li key={i}>{er}</li>
              ))}
            </ul>
            {validation.erreurs.length > 30 && <p className="mt-1">… et {validation.erreurs.length - 30} autres.</p>}
          </div>
        )}

        {validation && validation.erreurs.length === 0 && (
          <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
            Fichier valide : {nbNotes} note(s) pour {validation.lignes.length} élève(s).
          </p>
        )}
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">4. Période</h2>
        <select
          className="w-full rounded-lg border p-2"
          value={trimestre ?? ''}
          disabled={!classeId}
          onChange={(e) => setTrimestre(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Choisir la période</option>
          {periodesOuvertes.map((n) => (
            <option key={n} value={n}>
              {libelle(n)}
            </option>
          ))}
        </select>
        {classeId && periodesOuvertes.length === 0 && (
          <p className="text-sm text-red-700">Toutes les périodes de cette classe sont clôturées.</p>
        )}
        <button
          className="w-full rounded-lg bg-green-600 p-2 text-white disabled:opacity-40"
          disabled={!peutImporter}
          onClick={lancerImport}
        >
          {busy ? 'Traitement…' : 'Importer les notes'}
        </button>
        <p className="text-xs text-gray-500">
          Un nouvel import remplace les notes déjà importées pour les mêmes évaluations.
        </p>
      </section>
    </div>
  );
}
