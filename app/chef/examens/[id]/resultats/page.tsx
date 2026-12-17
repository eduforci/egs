'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import EnteteOfficielle from '@/components/examens/EnteteOfficielle';

type Resultat = {
  eleve_id: string;
  nom: string;
  prenom: string;
  matricule: string;
  classe_nom: string;
  serie: string | null;
  points_obtenus: number;
  points_total: number;
  moyenne: number;
  mention: string;
  a_participe: boolean;
  rang: number | null;
  decision: string;
  repeche?: boolean;
  points_reels?: number | null;
};

type Statistiques = {
  inscrits: number;
  presents: number;
  absents: number;
  exclus: number;
  admis: number;
  ajournes: number;
  pourcentage_admis: number;
  moyenne_generale: number;
};

type MoyenneGroupe = { classe_nom?: string; serie?: string; nb_candidats: number; moyenne: number; taux_admission: number };
type MoyenneMatiere = { matiere_nom: string; epreuve_nom: string; moyenne: number; nb_notes: number };

const DECISION_STYLE: Record<string, string> = {
  Admis: 'text-green-600',
  Ajourné: 'text-orange-600',
  Refusé: 'text-red-600',
  Absent: 'text-gray-400',
  Exclu: 'text-red-600',
};

const ONGLETS = [
  { value: 'individuels', label: 'Individuels' },
  { value: 'statistiques', label: 'Statistiques' },
  { value: 'classe', label: 'Par classe' },
  { value: 'serie', label: 'Par série' },
  { value: 'matiere', label: 'Par matière' },
  { value: 'palmares', label: 'Palmarès' },
];

const TITRES_ONGLETS: Record<string, string> = {
  individuels: 'RÉSULTATS INDIVIDUELS',
  statistiques: 'STATISTIQUES DES RÉSULTATS',
  classe: 'RÉSULTATS PAR CLASSE',
  serie: 'RÉSULTATS PAR SÉRIE',
  matiere: 'RÉSULTATS PAR MATIÈRE',
  palmares: 'PALMARÈS',
};

export default function ResultatsExamenPage() {
  const params = useParams();
  const examenId = params?.id as string;
  const supabase = createClient();

  const [examenNom, setExamenNom] = useState('');
  const [libelleEchec, setLibelleEchec] = useState('Refusés');
  const [resultats, setResultats] = useState<Resultat[]>([]);
  const [stats, setStats] = useState<Statistiques | null>(null);
  const [parClasse, setParClasse] = useState<MoyenneGroupe[]>([]);
  const [parMatiere, setParMatiere] = useState<MoyenneMatiere[]>([]);
  const [numerosTable, setNumerosTable] = useState<Record<string, string>>({});

  const [publieLe, setPublieLe] = useState<string | null>(null);
  const [publicationEnCours, setPublicationEnCours] = useState(false);
  const [messagePublication, setMessagePublication] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [onglet, setOnglet] = useState('individuels');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data: examen, error: examenError } = await supabase
        .from('examens')
        .select('nom, cycle')
        .eq('id', examenId)
        .single();

      if (examenError) throw new Error(`Erreur examen : ${examenError.message}`);
      setExamenNom(examen.nom);
      // "Ajourné" est réservé au cycle universitaire (pas encore disponible dans EGS) ;
      // primaire, collège et lycée utilisent tous "Refusé", conformément aux normes nationales.
      setLibelleEchec(examen.cycle === 'universite' ? 'Ajournés' : 'Refusés');

      // État de publication aux parents (ne bloque jamais la page si le script SQL n'est pas encore installé)
      const { data: etatPublication } = await supabase
        .from('examens')
        .select('resultats_publies_le')
        .eq('id', examenId)
        .maybeSingle();
      setPublieLe((etatPublication as any)?.resultats_publies_le ?? null);

      const [resResultats, resStats, resClasse, resMatiere] = await Promise.all([
        supabase.rpc('calculer_resultats_examen', { p_examen_id: examenId }),
        supabase.rpc('calculer_statistiques_examen', { p_examen_id: examenId }),
        supabase.rpc('calculer_moyennes_par_classe', { p_examen_id: examenId }),
        supabase.rpc('calculer_moyennes_par_matiere', { p_examen_id: examenId }),
      ]);

      if (resResultats.error) throw new Error(`Erreur résultats : ${resResultats.error.message}`);
      if (resStats.error) throw new Error(`Erreur statistiques : ${resStats.error.message}`);
      if (resClasse.error) throw new Error(`Erreur par classe : ${resClasse.error.message}`);
      if (resMatiere.error) throw new Error(`Erreur par matière : ${resMatiere.error.message}`);

      // Numéros de table : lus chez les candidats de l'examen (par paquets de 1000)
      const numeros: Record<string, string> = {};
      for (let debut = 0; ; debut += 1000) {
        const { data: cands } = await supabase
          .from('examens_candidats')
          .select('eleve_id, numero_table')
          .eq('examen_id', examenId)
          .order('eleve_id')
          .range(debut, debut + 999);
        (cands ?? []).forEach((c: any) => { if (c.numero_table) numeros[c.eleve_id] = c.numero_table; });
        if (!cands || cands.length < 1000) break;
      }
      setNumerosTable(numeros);

      setResultats((resResultats.data as Resultat[]) ?? []);
      setStats(resStats.data as Statistiques);
      setParClasse((resClasse.data as MoyenneGroupe[]) ?? []);
      setParMatiere((resMatiere.data as MoyenneMatiere[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue');
    } finally {
      setLoading(false);
    }
  }, [examenId, supabase]);

  useEffect(() => {
    charger();
  }, [charger]);

  const publierResultats = async (publier: boolean) => {
    const question = publier
      ? "Publier ces résultats ? Les parents verront immédiatement le résultat de leur enfant dans leur espace."
      : 'Retirer la publication ? Les parents ne verront plus ces résultats.';
    if (!window.confirm(question)) return;

    setPublicationEnCours(true);
    setMessagePublication(null);
    try {
      const reponse = await fetch('/api/examens/publier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examenId, publier }),
      });
      const data = await reponse.json();
      if (!reponse.ok) {
        setMessagePublication({ type: 'error', text: data?.error || 'Une erreur est survenue.' });
      } else if (publier) {
        setPublieLe(data.publieLe ?? new Date().toISOString());
        setMessagePublication({
          type: 'success',
          text: `Résultats publiés : ${data.nbResultats} élève(s) peuvent maintenant les consulter.`,
        });
      } else {
        setPublieLe(null);
        setMessagePublication({ type: 'success', text: 'Publication retirée.' });
      }
    } catch {
      setMessagePublication({ type: 'error', text: 'Erreur réseau. Réessayez.' });
    }
    setPublicationEnCours(false);
  };

  const classes = resultats.filter((r) => r.decision === 'Admis' || r.decision === 'Ajourné' || r.decision === 'Refusé');
  const major = classes[0];
  const top10 = classes.slice(0, 10);
  const top20 = classes.slice(0, 20);

  // Résultats par série, calculés à partir des résultats individuels (série de la classe de chaque candidat)
  const groupesSerie = new Map<string, { candidats: number; admis: number; somme: number }>();
  for (const r of classes) {
    const cle = r.serie || 'Non renseignée';
    const g = groupesSerie.get(cle) ?? { candidats: 0, admis: 0, somme: 0 };
    g.candidats += 1;
    if (r.decision === 'Admis') g.admis += 1;
    g.somme += Number(r.moyenne);
    groupesSerie.set(cle, g);
  }
  const lignesSerie = Array.from(groupesSerie.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }))
    .map(([serie, g]) => ({
      serie,
      candidats: g.candidats,
      admis: g.admis,
      refuses: g.candidats - g.admis,
      moyenne: Math.round((g.somme / g.candidats) * 100) / 100,
      taux: Math.round((g.admis / g.candidats) * 1000) / 10,
    }));
  const totalSerie =
    classes.length > 0
      ? {
          candidats: classes.length,
          admis: classes.filter((r) => r.decision === 'Admis').length,
          refuses: classes.filter((r) => r.decision !== 'Admis').length,
          moyenne: Math.round((classes.reduce((s, r) => s + Number(r.moyenne), 0) / classes.length) * 100) / 100,
          taux: Math.round((classes.filter((r) => r.decision === 'Admis').length / classes.length) * 1000) / 10,
        }
      : null;

  if (loading) return <p className="p-6 text-sm text-gray-500">Chargement...</p>;

  return (
    <main className="p-4 md:p-6 max-w-4xl mx-auto pb-16">
      <div className="flex justify-between items-start mb-4 print:hidden">
        <div>
          <h1 className="text-xl font-bold mb-1">Résultats — {examenNom}</h1>
          {stats && (
            <p className="text-sm text-gray-500">
              {stats.inscrits} inscrit(s) · {stats.admis} admis · {stats.pourcentage_admis}% de réussite
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 items-end">
          <button onClick={() => window.print()} className="bg-blue-600 text-white text-sm px-4 py-2 rounded-md">
            Imprimer / PDF
          </button>
          <button
            onClick={() => publierResultats(true)}
            disabled={publicationEnCours}
            className="bg-green-600 text-white text-sm px-4 py-2 rounded-md disabled:opacity-50"
          >
            {publicationEnCours ? 'Publication...' : publieLe ? 'Republier aux parents' : 'Publier aux parents'}
          </button>
          {publieLe && (
            <button
              onClick={() => publierResultats(false)}
              disabled={publicationEnCours}
              className="text-xs text-red-600 underline disabled:opacity-50"
            >
              Retirer la publication
            </button>
          )}
        </div>
      </div>

      {(publieLe || messagePublication) && (
        <div className="mb-4 space-y-2 print:hidden">
          {publieLe && (
            <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-md p-2">
              Publié aux parents le {new Date(publieLe).toLocaleDateString('fr-FR')}. Si vous corrigez des notes,
              appuyez sur « Republier aux parents ».
            </p>
          )}
          {messagePublication && (
            <p
              className={`text-sm p-2 rounded-md border ${
                messagePublication.type === 'success'
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {messagePublication.text}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-300 text-red-700 text-sm rounded-md p-3 mb-4">{error}</div>
      )}

      {/* Onglets */}
      <div className="flex gap-1 mb-4 overflow-x-auto print:hidden">
        {ONGLETS.map((o) => (
          <button
            key={o.value}
            onClick={() => setOnglet(o.value)}
            className={`px-3 py-1.5 rounded-md text-xs whitespace-nowrap ${
              onglet === o.value ? 'bg-black text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {/* En-tête officiel (République, Ministère, DRENAET, école) */}
      <EnteteOfficielle examenId={examenId} titre={`${TITRES_ONGLETS[onglet] ?? 'RÉSULTATS'} — ${examenNom}`} />

      {/* Résultats individuels */}
      {onglet === 'individuels' && (
        <div className="border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="text-left px-3 py-2">Rang</th>
                <th className="text-left px-3 py-2 whitespace-nowrap">N° table</th>
                <th className="text-left px-3 py-2">Candidat</th>
                <th className="text-left px-3 py-2">Classe</th>
                <th className="text-left px-3 py-2">Moyenne</th>
                <th className="text-left px-3 py-2">Mention</th>
                <th className="text-left px-3 py-2">Décision</th>
              </tr>
            </thead>
            <tbody>
              {resultats.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-4 text-center text-gray-400">Aucun résultat.</td></tr>
              ) : (
                resultats.map((r) => (
                  <tr key={r.eleve_id} className="border-t">
                    <td className="px-3 py-2 font-semibold">{r.rang ?? '-'}</td>
                    <td className="px-3 py-2 font-mono whitespace-nowrap">{numerosTable[r.eleve_id] ?? '—'}</td>
                    <td className="px-3 py-2">{r.nom} {r.prenom}</td>
                    <td className="px-3 py-2 text-gray-500">{r.classe_nom}</td>
                    <td className="px-3 py-2">
                      {r.moyenne}/20{' '}
                      <span className="text-gray-400 text-xs">
                        ({r.repeche ? `${r.points_reels} → ${r.points_obtenus}` : r.points_obtenus}/{r.points_total})
                      </span>
                    </td>
                    <td className="px-3 py-2 text-gray-500">{['Admis','Ajourné','Refusé'].includes(r.decision) ? r.mention : '-'}</td>
                    <td className={`px-3 py-2 font-medium ${DECISION_STYLE[r.decision] ?? ''}`}>{r.decision}
                      {r.repeche && (
                        <span className="ml-1 text-[10px] bg-amber-100 text-amber-700 rounded-full px-1.5 py-0.5 font-normal">
                          repêché
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Statistiques */}
      {onglet === 'statistiques' && stats && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Inscrits', valeur: stats.inscrits },
            { label: 'Présents', valeur: stats.presents },
            { label: 'Absents', valeur: stats.absents },
            { label: 'Exclus', valeur: stats.exclus },
            { label: 'Admis', valeur: stats.admis },
            { label: 'dont repêchés', valeur: resultats.filter((r) => r.repeche).length },
            { label: libelleEchec, valeur: stats.ajournes },
            { label: 'Taux de réussite', valeur: `${stats.pourcentage_admis}%` },
            { label: 'Moyenne générale', valeur: `${stats.moyenne_generale}/20` },
          ].map((s) => (
            <div key={s.label} className="border rounded-lg p-3 text-center">
              <p className="text-lg font-bold">{s.valeur}</p>
              <p className="text-[10px] text-gray-500">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Par classe */}
      {onglet === 'classe' && (
        <div className="border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="text-left px-3 py-2">Classe</th>
                <th className="text-left px-3 py-2">Candidats</th>
                <th className="text-left px-3 py-2">Moyenne</th>
                <th className="text-left px-3 py-2">Taux admission</th>
              </tr>
            </thead>
            <tbody>
              {parClasse.length === 0 ? (
                <tr><td colSpan={4} className="px-3 py-4 text-center text-gray-400">Aucune donnée.</td></tr>
              ) : (
                parClasse.map((c, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2">{c.classe_nom}</td>
                    <td className="px-3 py-2">{c.nb_candidats}</td>
                    <td className="px-3 py-2">{c.moyenne}/20</td>
                    <td className="px-3 py-2">{c.taux_admission}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Par série */}
      {onglet === 'serie' && (
        <div className="border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="text-left px-3 py-2">Série</th>
                <th className="text-left px-3 py-2">Candidats</th>
                <th className="text-left px-3 py-2">Admis</th>
                <th className="text-left px-3 py-2">{libelleEchec}</th>
                <th className="text-left px-3 py-2">Moyenne</th>
                <th className="text-left px-3 py-2">Taux de réussite</th>
              </tr>
            </thead>
            <tbody>
              {lignesSerie.length === 0 ? (
                <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-400">Aucune donnée.</td></tr>
              ) : (
                <>
                  {lignesSerie.map((s) => (
                    <tr key={s.serie} className="border-t">
                      <td className="px-3 py-2">{s.serie}</td>
                      <td className="px-3 py-2">{s.candidats}</td>
                      <td className="px-3 py-2">{s.admis}</td>
                      <td className="px-3 py-2">{s.refuses}</td>
                      <td className="px-3 py-2">{s.moyenne}/20</td>
                      <td className="px-3 py-2">{s.taux}%</td>
                    </tr>
                  ))}
                  {totalSerie && lignesSerie.length > 1 && (
                    <tr className="border-t-2 bg-gray-50 font-semibold">
                      <td className="px-3 py-2">Ensemble</td>
                      <td className="px-3 py-2">{totalSerie.candidats}</td>
                      <td className="px-3 py-2">{totalSerie.admis}</td>
                      <td className="px-3 py-2">{totalSerie.refuses}</td>
                      <td className="px-3 py-2">{totalSerie.moyenne}/20</td>
                      <td className="px-3 py-2">{totalSerie.taux}%</td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Par matière */}
      {onglet === 'matiere' && (
        <div className="border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="text-left px-3 py-2">Matière</th>
                <th className="text-left px-3 py-2">Épreuve</th>
                <th className="text-left px-3 py-2">Moyenne</th>
                <th className="text-left px-3 py-2">Notes saisies</th>
              </tr>
            </thead>
            <tbody>
              {parMatiere.length === 0 ? (
                <tr><td colSpan={4} className="px-3 py-4 text-center text-gray-400">Aucune donnée.</td></tr>
              ) : (
                parMatiere.map((m, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2">{m.matiere_nom}</td>
                    <td className="px-3 py-2 text-gray-500">{m.epreuve_nom}</td>
                    <td className="px-3 py-2">{m.moyenne}/20</td>
                    <td className="px-3 py-2 text-gray-500">{m.nb_notes}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Palmarès */}
      {onglet === 'palmares' && (
        <div className="space-y-4">
          {major && (
            <div className="border-2 border-amber-400 bg-amber-50 rounded-lg p-4 text-center">
              <p className="text-xs text-amber-700 font-semibold uppercase mb-1">Major de l'examen</p>
               <p className="text-lg font-bold">{major.nom} {major.prenom}</p>
              <p className="text-sm text-gray-600">{major.classe_nom} · {major.moyenne}/20</p>
            </div>
          )}

          <div>
            <p className="font-semibold text-sm mb-2">Top 10</p>
            <div className="border rounded-lg overflow-hidden">
              {top10.map((r) => (
                <div key={r.eleve_id} className="flex justify-between px-3 py-2 border-t first:border-t-0 text-sm">
                  <span>{r.rang}. {r.nom} {r.prenom}</span>
                  <span className="text-gray-500">{r.moyenne}/20</span>
                </div>
              ))}
              {top10.length === 0 && <p className="px-3 py-3 text-sm text-gray-400">Aucun candidat classé.</p>}
            </div>
          </div>

          <div>
            <p className="font-semibold text-sm mb-2">Top 20</p>
            <div className="border rounded-lg overflow-hidden">
              {top20.map((r) => (
                <div key={r.eleve_id} className="flex justify-between px-3 py-2 border-t first:border-t-0 text-sm">
                  <span>{r.rang}. {r.nom} {r.prenom}</span>
                  <span className="text-gray-500">{r.moyenne}/20</span>
                </div>
              ))}
              {top20.length === 0 && <p className="px-3 py-3 text-sm text-gray-400">Aucun candidat classé.</p>}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}