'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

type Enfant = {
  id: string;
  nom: string;
  prenom: string;
  classe_nom: string;
  matricule: string;
  absencesNonJustifiees: number;
  moyenneGenerale: number | null;
  frais: Frais | null | undefined;
  notes: NoteRecente[];
};

type Frais = { total: number; paye: number; reste: number };

const francs = (n: number) => `${n.toLocaleString('fr-FR')} F`;

type NoteRecente = {
  matiere: string;
  libelle: string;
  valeur: number;
  sur: number;
  date: string | null;
  saisie_le: string | null;
};

function estRecente(iso: string | null): boolean {
  if (!iso) return false;
  const age = Date.now() - new Date(iso).getTime();
  return age >= 0 && age < 3 * 24 * 3600 * 1000;
}

function formaterDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

function trimestreActuel(): number {
  const mois = new Date().getMonth() + 1; // 1-12
  if (mois >= 9 && mois <= 12) return 1;
  if (mois >= 1 && mois <= 3) return 2;
  return 3;
}

export default function DashboardParent() {
  const supabase = createClient();
  const [prenom, setPrenom] = useState('');
  const [etablissementNom, setEtablissementNom] = useState('');
  const [enfants, setEnfants] = useState<Enfant[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');
  const [nbAnnoncesNonLues, setNbAnnoncesNonLues] = useState(0);
  const [nbResultatsExamens, setNbResultatsExamens] = useState(0);

  useEffect(() => {
    const charger = async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return;

      const { data: profil } = await supabase
        .from('profiles')
        .select('prenom, etablissement_id')
        .eq('id', userData.user.id)
        .single();

      if (!profil?.etablissement_id) {
        setErreur("Établissement introuvable pour ce compte.");
        setLoading(false);
        return;
      }

      setPrenom(profil.prenom || '');

      const { data: etab } = await supabase
        .from('etablissements')
        .select('nom, annee_scolaire_active')
        .eq('id', profil.etablissement_id)
        .single();
      setEtablissementNom(etab?.nom || '');

      const anneeScolaire = etab?.annee_scolaire_active || '';
      const trimestre = trimestreActuel();

      const { data: liens, error: liensError } = await supabase
        .from('parents_eleves')
        .select('eleve_id, eleves(id, matricule, classe_id, classes(nom))')
        .eq('parent_id', userData.user.id);

      if (liensError) {
        setErreur(liensError.message);
        setLoading(false);
        return;
      }

      const idsEleves = (liens || []).map((l: any) => l.eleve_id);
      const { data: profs } = idsEleves.length > 0
        ? await supabase.from('profiles').select('id, nom, prenom').in('id', idsEleves)
        : { data: [] };
      const profsParId = new Map((profs || []).map((p) => [p.id, p]));

      // Noms des enfants et dernières notes : lus côté serveur (un parent ne peut pas
      // lire directement la fiche de son enfant).
      let infosApi = new Map<string, any>();
      try {
        const reponse = await fetch('/api/parent/enfants', { cache: 'no-store' });
        if (reponse.ok) {
          const donnees = await reponse.json();
          infosApi = new Map((donnees.enfants || []).map((x: any) => [x.id, x]));
        }
      } catch {
        /* on garde l'affichage de base si le serveur ne répond pas */
      }

      const { data: absencesData } = idsEleves.length > 0
        ? await supabase
            .from('absences')
            .select('eleve_id, justifie')
            .in('eleve_id', idsEleves)
            .eq('type', 'absence')
            .eq('justifie', false)
        : { data: [] };

      const compteurAbsences = new Map<string, number>();
      (absencesData || []).forEach((a) => {
        compteurAbsences.set(a.eleve_id, (compteurAbsences.get(a.eleve_id) || 0) + 1);
      });

      // Moyenne générale : on réutilise generer_bulletin (même logique que les bulletins officiels)
      const moyenneParEleve = new Map<string, number | null>();
      await Promise.all(
        idsEleves.map(async (eleveId) => {
          try {
            const { data: bulletin } = await supabase.rpc('generer_bulletin', {
              p_eleve_id: eleveId,
              p_trimestre: trimestre,
              p_annee_scolaire: anneeScolaire,
            });
            const moyenne = (bulletin as any)?.moyenne_generale ?? null;
            moyenneParEleve.set(eleveId, typeof moyenne === 'number' ? moyenne : null);
          } catch {
            moyenneParEleve.set(eleveId, null);
          }
        })
      );

      // Annonces de l'école non lues + résultats d'examens publiés (sans jamais bloquer la page)
      try {
        const { data: annoncesData } = await supabase.from('annonces').select('id');
        const idsAnnonces = (annoncesData || []).map((a: any) => a.id);
        if (idsAnnonces.length > 0) {
          const { data: lectures } = await supabase
            .from('annonces_lectures')
            .select('annonce_id')
            .eq('parent_id', userData.user.id)
            .in('annonce_id', idsAnnonces);
          const lues = new Set((lectures || []).map((l: any) => l.annonce_id));
          setNbAnnoncesNonLues(idsAnnonces.filter((id: string) => !lues.has(id)).length);
        } else {
          setNbAnnoncesNonLues(0);
        }
      } catch {
        /* sans importance : le compteur reste à 0 */
      }
      try {
        const reponseExamens = await fetch('/api/parent/examens', { cache: 'no-store' });
        if (reponseExamens.ok) {
          const donneesExamens = await reponseExamens.json();
          setNbResultatsExamens(Number(donneesExamens.total) || 0);
        }
      } catch {
        /* sans importance */
      }

      const liste: Enfant[] = (liens || []).map((l: any) => {
        const p = profsParId.get(l.eleve_id);
        const info = infosApi.get(l.eleve_id);
        return {
          id: l.eleve_id,
          nom: info?.nom || p?.nom || '',
          prenom: info?.prenom || p?.prenom || '',
          matricule: info?.matricule || l.eleves?.matricule || '',
          classe_nom: info?.classe_nom || l.eleves?.classes?.nom || '',
          notes: (info?.notes || []) as NoteRecente[],
          absencesNonJustifiees: compteurAbsences.get(l.eleve_id) || 0,
          moyenneGenerale: moyenneParEleve.get(l.eleve_id) ?? null,
          frais: info ? info.frais : undefined,
        };
      });

      setEnfants(liste);
      setLoading(false);
    };
    charger();

    // Les notes saisies par les enseignants apparaissent sans recharger la page :
    // mise à jour toutes les 60 secondes et dès que le parent revient sur l'application.
    const minuteur = setInterval(charger, 60000);
    const auRetour = () => {
      if (document.visibilityState === 'visible') charger();
    };
    document.addEventListener('visibilitychange', auRetour);
    return () => {
      clearInterval(minuteur);
      document.removeEventListener('visibilitychange', auRetour);
    };
  }, [supabase]);

  if (loading) return <p className="p-4 text-gray-500">Chargement...</p>;

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bonjour, {prenom} 👋</h1>
        <p className="text-gray-600">Espace parent</p>
        <p className="text-sm text-gray-500">{etablissementNom}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/parent/messagerie"
          className="border rounded-xl p-3 text-center text-sm hover:bg-gray-50 relative"
        >
          📢<br />Annonces de l'école
          {nbAnnoncesNonLues > 0 && (
            <span className="absolute top-2 right-2 text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded-full">
              {nbAnnoncesNonLues} nouvelle(s)
            </span>
          )}
        </Link>
        <Link
          href="/parent/examens"
          className="border rounded-xl p-3 text-center text-sm hover:bg-gray-50 relative"
        >
          🎓<br />Résultats d'examens
          {nbResultatsExamens > 0 && (
            <span className="absolute top-2 right-2 text-[10px] bg-green-600 text-white px-1.5 py-0.5 rounded-full">
              {nbResultatsExamens} publié(s)
            </span>
          )}
        </Link>
      </div>

      {erreur && (
        <div className="p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200">
          {erreur}
        </div>
      )}

      {enfants.length === 0 && !erreur && (
        <p className="text-gray-500 text-sm">Aucun enfant associé à votre compte.</p>
      )}

      <div className="space-y-4">
        {enfants.map((e) => (
          <div key={e.id} className="border rounded-xl p-4 space-y-3">
            <div>
              <div className="font-semibold text-lg">
                {e.nom || e.prenom ? `${e.nom} ${e.prenom}`.trim() : 'Élève'}
              </div>
              <div className="text-sm text-gray-500">
                {e.classe_nom}
                {e.matricule ? ` — ${e.matricule}` : ''}
              </div>
              {e.absencesNonJustifiees > 0 && (
                <div className="mt-1 inline-block text-xs bg-red-100 text-red-700 px-2 py-1 rounded-full">
                  {e.absencesNonJustifiees} absence(s) non justifiée(s)
                </div>
              )}
            </div>

            <div>
              <div className="border rounded-lg p-2.5 text-center">
                <p className="text-xs text-gray-500">Moyenne générale</p>
                <p className="text-lg font-semibold">
                  {e.moyenneGenerale !== null ? `${e.moyenneGenerale.toFixed(2)}/20` : '—'}
                </p>
              </div>
            </div>

            <div className="border rounded-lg p-2.5">
              <p className="text-sm font-medium mb-1">Scolarité</p>
              {e.frais ? (
                <div className="grid grid-cols-3 gap-1 text-center">
                  <div>
                    <p className="text-xs text-gray-500">Total</p>
                    <p className="text-sm font-semibold">{francs(e.frais.total)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Payé</p>
                    <p className="text-sm font-semibold text-green-600">{francs(e.frais.paye)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Reste à payer</p>
                    <p className={`text-sm font-semibold ${e.frais.reste > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {francs(e.frais.reste)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-500">
                  {e.frais === null ? 'Frais non renseignés par l\'école.' : 'Montants indisponibles pour le moment.'}
                </p>
              )}
            </div>

            <div className="border rounded-lg p-2.5">
              <p className="text-sm font-medium mb-1">Dernières notes</p>
              {e.notes.length === 0 ? (
                <p className="text-xs text-gray-500">Aucune note enregistrée pour le moment.</p>
              ) : (
                <ul className="divide-y">
                  {e.notes.map((n, i) => (
                    <li key={i} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm truncate">
                          {n.matiere}
                          {estRecente(n.saisie_le) && (
                            <span className="ml-2 text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">
                              Nouveau
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {n.libelle ? `${n.libelle} · ` : ''}
                          {formaterDate(n.date || n.saisie_le)}
                        </p>
                      </div>
                      <p className="text-sm font-semibold whitespace-nowrap">
                        {n.valeur.toString().replace('.', ',')}/{n.sur}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Link
                href="/absences"
                className="text-center text-sm border rounded-lg py-2 hover:bg-gray-50"
              >
                📋<br />Absences
              </Link>
              <Link
                href="/emploi-du-temps"
                className="text-center text-sm border rounded-lg py-2 hover:bg-gray-50"
              >
                📅<br />Emploi du temps
              </Link>
              <Link
                href="/parent/bulletins"
                className="text-center text-sm border rounded-lg py-2 hover:bg-gray-50"
              >
                📄<br />Bulletins
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
        }
      
