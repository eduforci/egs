'use client';

// Notes transmises directement par les enseignants (mode « direct »).
// Les moyennes ci-dessous sont calculées uniquement à partir de la table verrouillée notes_desps :
// les retouches faites par l'administration sur les bulletins n'y apparaissent pas.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

type Ligne = {
  eleve_id: string;
  classe_id: string;
  matiere_id: string;
  moyenne: number;
  nb_notes: number;
  derniere_transmission: string;
};
type Nom = { id: string; nom: string };
type Eleve = { id: string; matricule: string | null; nom: string | null; prenom: string | null };
type Cellule = string | number;

const lots = <T,>(a: T[], n: number): T[][] => {
  const r: T[][] = [];
  for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n));
  return r;
};

const nombre = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toFixed(2).replace('.', ','));

function telechargerCsv(nom: string, entetes: string[], lignes: Cellule[][]) {
  const esc = (v: Cellule) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const contenu = '\uFEFF' + [entetes, ...lignes].map((l) => l.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function NotesTransmisesPage() {
  const sb = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const [annee, setAnnee] = useState('');
  const [trimestre, setTrimestre] = useState(1);
  const [modeDirect, setModeDirect] = useState<boolean | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [eleves, setEleves] = useState<Map<string, Eleve>>(new Map());
  const [classes, setClasses] = useState<Map<string, string>>(new Map());
  const [matieres, setMatieres] = useState<Map<string, string>>(new Map());
  const [coefMat, setCoefMat] = useState<Map<string, number>>(new Map()); // classe|matiere -> coefficient
  const [coefDef, setCoefDef] = useState<Map<string, number>>(new Map()); // matiere -> coefficient par défaut
  const [filtreClasse, setFiltreClasse] = useState('');

  // Mode et année active
  useEffect(() => {
    (async () => {
      const { data: m } = await sb.rpc('lire_mode_desps');
      setModeDirect(m?.mode === 'direct');
      const { data: u } = await sb.auth.getUser();
      if (!u.user) return;
      const { data: p } = await sb.from('profiles').select('etablissement_id').eq('id', u.user.id).single();
      if (!p?.etablissement_id) return;
      const { data: e } = await sb.from('etablissements').select('annee_scolaire_active').eq('id', p.etablissement_id).single();
      setAnnee(e?.annee_scolaire_active ?? '');
    })();
  }, [sb]);

  const charger = useCallback(async () => {
    if (!annee) return;
    setChargement(true);
    setErreur(null);
    try {
      const { data, error } = await sb.rpc('moyennes_desps', { p_annee: annee, p_trimestre: trimestre });
      if (error) throw new Error(error.message);
      const l = (data || []) as Ligne[];
      setLignes(l);

      const idsEleves = Array.from(new Set(l.map((x) => x.eleve_id)));
      const idsClasses = Array.from(new Set(l.map((x) => x.classe_id)));
      const idsMatieres = Array.from(new Set(l.map((x) => x.matiere_id)));

      const em = new Map<string, Eleve>();
      for (const lot of lots(idsEleves, 100)) {
        const { data: d } = await sb.from('eleves').select('id, matricule, nom, prenom').in('id', lot);
        (d || []).forEach((e: any) => em.set(e.id, e));
      }
      setEleves(em);

      const cm = new Map<string, string>();
      if (idsClasses.length) {
        const { data: d } = await sb.from('classes').select('id, nom').in('id', idsClasses);
        (d || []).forEach((c: Nom) => cm.set(c.id, c.nom));
      }
      setClasses(cm);

      const mm = new Map<string, string>();
      const cd = new Map<string, number>();
      for (const lot of lots(idsMatieres, 100)) {
        const { data: d } = await sb.from('matieres').select('id, nom, coefficient_defaut').in('id', lot);
        (d || []).forEach((m: any) => {
          mm.set(m.id, m.nom);
          if (m.coefficient_defaut !== null && m.coefficient_defaut !== undefined) cd.set(m.id, Number(m.coefficient_defaut));
        });
      }
      setMatieres(mm);
      setCoefDef(cd);

      const co = new Map<string, number>();
      if (idsClasses.length) {
        const { data: d } = await sb.from('classes_matieres').select('classe_id, matiere_id, coefficient').in('classe_id', idsClasses);
        (d || []).forEach((c: any) => {
          if (c.coefficient !== null && c.coefficient !== undefined) co.set(`${c.classe_id}|${c.matiere_id}`, Number(c.coefficient));
        });
      }
      setCoefMat(co);
    } catch (e: any) {
      setErreur(e.message || 'Chargement impossible.');
    } finally {
      setChargement(false);
    }
  }, [sb, annee, trimestre]);

  useEffect(() => {
    charger();
  }, [charger]);

  // Une ligne par élève : moyenne de chaque matière et moyenne générale pondérée par le coefficient de la matière
  const parEleve = useMemo(() => {
    const m = new Map<string, { eleve_id: string; classe_id: string; mat: Map<string, number>; general: number | null }>();
    for (const l of lignes) {
      if (l.moyenne === null || l.moyenne === undefined) continue;
      const cle = l.eleve_id;
      if (!m.has(cle)) m.set(cle, { eleve_id: l.eleve_id, classe_id: l.classe_id, mat: new Map(), general: null });
      m.get(cle)!.mat.set(l.matiere_id, Number(l.moyenne));
    }
    m.forEach((v) => {
      let somme = 0;
      let coefs = 0;
      v.mat.forEach((moy, mid) => {
        const c = coefMat.get(`${v.classe_id}|${mid}`) ?? coefDef.get(mid) ?? 1; // même règle que le bulletin
        somme += moy * c;
        coefs += c;
      });
      v.general = coefs ? somme / coefs : null;
    });
    return Array.from(m.values());
  }, [lignes, coefMat, coefDef]);

  const liste = useMemo(() => {
    const nomE = (id: string) => `${eleves.get(id)?.nom ?? ''} ${eleves.get(id)?.prenom ?? ''}`;
    return parEleve
      .filter((v) => !filtreClasse || v.classe_id === filtreClasse)
      .sort(
        (a, b) =>
          (classes.get(a.classe_id) ?? '').localeCompare(classes.get(b.classe_id) ?? '', 'fr') ||
          (b.general ?? -1) - (a.general ?? -1) ||
          nomE(a.eleve_id).localeCompare(nomE(b.eleve_id), 'fr')
      );
  }, [parEleve, filtreClasse, classes, eleves]);

  const rang = (v: { classe_id: string; general: number | null }) =>
    v.general === null ? '—' : String(parEleve.filter((x) => x.classe_id === v.classe_id && (x.general ?? -1) > v.general!).length + 1);

  const matieresListe = useMemo(
    () => Array.from(matieres.entries()).sort((a, b) => a[1].localeCompare(b[1], 'fr')),
    [matieres]
  );

  function exporterMoyennes() {
    const ent = ['Rang', 'Matricule', 'Nom', 'Prénoms', 'Classe', ...matieresListe.map(([, n]) => n), 'Moyenne générale'];
    const rows: Cellule[][] = liste.map((v) => {
      const e = eleves.get(v.eleve_id);
      return [
        rang(v),
        e?.matricule || '',
        e?.nom || '',
        e?.prenom || '',
        classes.get(v.classe_id) || '',
        ...matieresListe.map(([id]) => (v.mat.has(id) ? nombre(v.mat.get(id)) : '')),
        nombre(v.general),
      ];
    });
    telechargerCsv(`moyennes-transmises-${annee}-T${trimestre}.csv`, ent, rows);
  }

  async function exporterNotes() {
    // Toutes les versions de chaque note transmise, avec leur empreinte
    const rows: any[] = [];
    for (let debut = 0; ; debut += 1000) {
      const { data, error } = await sb
        .from('notes_desps')
        .select('note_id, version, eleve_id, classe_id, matiere_id, type, valeur, bareme_max, coefficient, supprime, empreinte, transmis_le')
        .eq('annee_scolaire', annee)
        .eq('trimestre', trimestre)
        .order('transmis_le')
        .range(debut, debut + 999);
      if (error) return setErreur(error.message);
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    const ent = ['Note', 'Version', 'Matricule', 'Nom', 'Prénoms', 'Classe', 'Matière', 'Type', 'Valeur', 'Barème', 'Coefficient', 'Supprimée', 'Transmise le', 'Empreinte'];
    const lignesCsv: Cellule[][] = rows.map((r) => {
      const e = eleves.get(r.eleve_id);
      return [
        r.note_id,
        r.version,
        e?.matricule || '',
        e?.nom || '',
        e?.prenom || '',
        classes.get(r.classe_id) || '',
        matieres.get(r.matiere_id) || '',
        r.type || '',
        r.valeur ?? '',
        r.bareme_max ?? '',
        r.coefficient ?? '',
        r.supprime ? 'oui' : 'non',
        r.transmis_le,
        r.empreinte,
      ];
    });
    telechargerCsv(`notes-transmises-${annee}-T${trimestre}.csv`, ent, lignesCsv);
  }

  const classesListe = Array.from(classes.entries()).sort((a, b) => a[1].localeCompare(b[1], 'fr'));

  return (
    <main className="p-4 md:p-6 max-w-6xl mx-auto pb-16 space-y-4">
      <div>
        <h1 className="text-xl font-bold">Notes transmises à la DESPS</h1>
        <p className="text-sm text-gray-500">
          Moyennes calculées uniquement à partir des notes saisies par les enseignants et verrouillées. Les retouches de
          l'administration sur les bulletins n'y figurent pas. Année {annee || '—'}.
        </p>
      </div>

      {modeDirect === false && (
        <div className="border border-amber-300 bg-amber-50 text-amber-900 text-sm rounded-lg p-3">
          Votre école n'est pas en mode « transmission directe » : aucune note n'est transmise. Activez-le dans « Transmission DESPS ».
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        {[1, 2, 3].map((t) => (
          <button
            key={t}
            onClick={() => setTrimestre(t)}
            className={`px-3 py-1.5 rounded-full text-xs border ${trimestre === t ? 'bg-black text-white' : 'bg-white'}`}
          >
            Trimestre {t}
          </button>
        ))}
        <select
          value={filtreClasse}
          onChange={(e) => setFiltreClasse(e.target.value)}
          className="border rounded-md px-3 py-1.5 text-sm"
        >
          <option value="">Toutes les classes</option>
          {classesListe.map(([id, nom]) => (
            <option key={id} value={id}>{nom}</option>
          ))}
        </select>
      </div>

      {erreur && <div className="bg-red-50 border border-red-300 text-red-700 text-sm rounded-md p-3">{erreur}</div>}
      {chargement && <p className="text-sm text-gray-500">Chargement…</p>}

      {!chargement && !erreur && (
        <>
          <p className="text-xs text-gray-500">
            {liste.length} élève(s) avec au moins une note transmise ce trimestre.
          </p>

          <div className="overflow-x-auto border rounded-lg bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-100 text-gray-600">
                <tr>
                  <th className="text-left px-3 py-2">Rang</th>
                  <th className="text-left px-3 py-2">Matricule</th>
                  <th className="text-left px-3 py-2">Nom</th>
                  <th className="text-left px-3 py-2">Classe</th>
                  <th className="text-left px-3 py-2">Matières</th>
                  <th className="text-left px-3 py-2">Moyenne</th>
                </tr>
              </thead>
              <tbody>
                {liste.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-gray-400">
                      Aucune note transmise pour ce trimestre.
                    </td>
                  </tr>
                ) : (
                  liste.map((v) => {
                    const e = eleves.get(v.eleve_id);
                    return (
                      <tr key={v.eleve_id} className="border-t">
                        <td className="px-3 py-2">{rang(v)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{e?.matricule || '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{e?.nom} {e?.prenom}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{classes.get(v.classe_id)}</td>
                        <td className="px-3 py-2">{v.mat.size}</td>
                        <td className="px-3 py-2 font-medium">{nombre(v.general)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={exporterMoyennes}
              disabled={liste.length === 0}
              className="bg-black text-white rounded-md py-2.5 text-sm font-medium disabled:opacity-40"
            >
              📤 Moyennes (CSV)
            </button>
            <button
              onClick={exporterNotes}
              disabled={lignes.length === 0}
              className="border rounded-md py-2.5 text-sm font-medium bg-white disabled:opacity-40"
            >
              🔒 Notes détaillées avec empreintes (CSV)
            </button>
          </div>

          <p className="text-[11px] text-gray-500">
            Format interne EGS : l'envoi automatique à la DESPS n'existe pas encore, ce fichier sert au dépôt manuel.
            Mêmes formules que les bulletins : chaque note ramenée sur 20 et pondérée par son coefficient pour la moyenne d'une matière,
            puis moyenne générale pondérée par le coefficient de chaque matière.
          </p>
        </>
      )}
    </main>
  );
}
